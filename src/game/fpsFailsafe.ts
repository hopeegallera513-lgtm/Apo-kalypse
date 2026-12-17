import { FpsFailsafeHud, FpsFailsafeLevel, MAX_FPS, MIN_FRAME_INTERVAL_MS } from './constants';

export interface FpsFailsafeBudget {
  level: FpsFailsafeLevel;
  label: string;
  fxScale: number;
  allowAmbientParticles: boolean;
  allowTiltShift: boolean;
  bloomScale: number;
  renderScale: number;
}

export interface FpsFailsafeConfig {
  windowSize?: number;
  minSamples?: number;
  downshiftCooldownFrames?: number;
  recoveryCooldownFrames?: number;
  level1ThresholdFps?: number;
  level2ThresholdFps?: number;
  level3ThresholdFps?: number;
  recoveryThresholdFps?: number;
  baseRenderScale?: number;
  minRenderScale?: number;
  renderScaleStep?: number;
}

/**
 * Drift-compensated 60 FPS frame pacing gate.
 * Keeps high-refresh monitors (70/90/120/144 Hz) cleanly paced to <= 60 FPS across all quality tiers
 * while using a 1.5 ms vsync jitter tolerance so native 60 Hz displays never skip frames.
 */
export class FramePacingGate {
  private readonly targetIntervalMs: number;
  private readonly jitterToleranceMs: number;
  private lastRenderedMs: number | null = null;
  private nextTargetMs: number | null = null;
  private lastDeltaSec = 1 / MAX_FPS;

  constructor(maxFps = MAX_FPS, jitterToleranceMs = 1.5) {
    this.targetIntervalMs = maxFps > 0 ? 1000 / maxFps : MIN_FRAME_INTERVAL_MS;
    this.jitterToleranceMs = Math.max(0, jitterToleranceMs);
  }

  public reset(): void {
    this.lastRenderedMs = null;
    this.nextTargetMs = null;
    this.lastDeltaSec = this.targetIntervalMs / 1000;
  }

  public getLastRenderedDeltaSec(): number {
    return this.lastDeltaSec;
  }

  /**
   * Returns true if the current rAF timestamp should render a frame, false if it arrived too early.
   */
  public shouldRender(nowMs: number): boolean {
    if (!Number.isFinite(nowMs)) return true;

    if (this.lastRenderedMs === null || this.nextTargetMs === null || nowMs < this.lastRenderedMs) {
      this.lastRenderedMs = nowMs;
      this.nextTargetMs = nowMs + this.targetIntervalMs;
      this.lastDeltaSec = this.targetIntervalMs / 1000;
      return true;
    }

    if (nowMs + this.jitterToleranceMs < this.nextTargetMs) {
      return false;
    }

    const elapsedMs = Math.max(0, nowMs - this.lastRenderedMs);
    this.lastDeltaSec = elapsedMs / 1000;
    this.lastRenderedMs = nowMs;

    let next = this.nextTargetMs + this.targetIntervalMs;
    if (next < nowMs) {
      next = nowMs + this.targetIntervalMs;
    }
    this.nextTargetMs = next;
    return true;
  }
}

const FAILSAFE_LABELS: Record<FpsFailsafeLevel, string> = {
  0: '30–60 FPS · Optimal',
  1: '30–60 FPS · FX Guard',
  2: '30–60 FPS · Post-FX Guard',
  3: '30–60 FPS · Floor Guard',
};

/**
 * Automatic 30 FPS minimum floor failsafe active across Low, Medium, and High quality presets.
 * Sheds load in a strict particles-first order:
 *   Level 0 (Optimal)       : 100% quality tier FX, post-FX, and render scale
 *   Level 1 (< 34 FPS)      : 50% particles, sparks, afterimages, ribbons, and FX pool
 *   Level 2 (< 32 FPS)      : 25% FX + disable ambient plaza motes & tilt-shift blur
 *   Level 3 (< 30.5 FPS)    : Minimum FX + step-down dynamic resolution floor (down to 0.5x)
 * Recovers gradually one step at a time after sustained >= 45 FPS.
 */
export class FpsFailsafeController {
  private readonly windowSize: number;
  private readonly minSamples: number;
  private readonly downshiftCooldownFrames: number;
  private readonly recoveryCooldownFrames: number;
  private readonly level1ThresholdFps: number;
  private readonly level2ThresholdFps: number;
  private readonly level3ThresholdFps: number;
  private readonly recoveryThresholdFps: number;
  private baseRenderScale: number;
  private readonly minRenderScale: number;
  private readonly renderScaleStep: number;

  private readonly fpsRing: Float32Array;
  private readonly sortScratch: Float32Array;
  private ringWriteIdx = 0;
  private sampleCount = 0;
  private framesSinceTransition = 0;

  private level: FpsFailsafeLevel = 0;
  private renderScale: number;

  private readonly budgetScratch: FpsFailsafeBudget = {
    level: 0,
    label: FAILSAFE_LABELS[0],
    fxScale: 1.0,
    allowAmbientParticles: true,
    allowTiltShift: true,
    bloomScale: 1.0,
    renderScale: 1.0,
  };

  constructor(config: FpsFailsafeConfig = {}) {
    this.windowSize = Math.max(8, config.windowSize ?? 32);
    this.minSamples = Math.min(this.windowSize, Math.max(8, config.minSamples ?? 24));
    this.downshiftCooldownFrames = Math.max(10, config.downshiftCooldownFrames ?? 45);
    this.recoveryCooldownFrames = Math.max(30, config.recoveryCooldownFrames ?? 180);
    this.level1ThresholdFps = config.level1ThresholdFps ?? 34;
    this.level2ThresholdFps = config.level2ThresholdFps ?? 32;
    this.level3ThresholdFps = config.level3ThresholdFps ?? 30.5;
    this.recoveryThresholdFps = config.recoveryThresholdFps ?? 45;
    this.minRenderScale = Math.max(0.5, Math.min(1.0, config.minRenderScale ?? 0.5));
    this.baseRenderScale = Math.max(this.minRenderScale, Math.min(1.0, config.baseRenderScale ?? 1.0));
    this.renderScaleStep = Math.max(0.05, config.renderScaleStep ?? 0.125);
    this.renderScale = this.baseRenderScale;

    this.fpsRing = new Float32Array(this.windowSize);
    this.sortScratch = new Float32Array(this.windowSize);
    this.syncBudgetScratch();
  }

  public setBaseRenderScale(scale: number): void {
    const clamped = Math.max(this.minRenderScale, Math.min(1.0, scale));
    this.baseRenderScale = clamped;
    if (this.level < 3 || this.renderScale > clamped) {
      this.renderScale = clamped;
      this.syncBudgetScratch();
    }
  }

  public getBaseRenderScale(): number {
    return this.baseRenderScale;
  }

  public getLevel(): FpsFailsafeLevel {
    return this.level;
  }

  public getRenderScale(): number {
    return this.renderScale;
  }

  public getBudget(): Readonly<FpsFailsafeBudget> {
    return this.budgetScratch;
  }

  public getHudSnapshot(): FpsFailsafeHud {
    return {
      level: this.level,
      label: this.budgetScratch.label,
      fxScale: this.budgetScratch.fxScale,
      renderScale: this.renderScale,
    };
  }

  /**
   * Clears the FPS sampling ring buffer and cooldown timer without losing current protection level.
   * Call on pause/resume, resize, quality tier switch, or zone transition so stalls never trigger false shifts.
   */
  public resetWindow(): void {
    this.ringWriteIdx = 0;
    this.sampleCount = 0;
    this.framesSinceTransition = 0;
  }

  public resetAll(): void {
    this.level = 0;
    this.renderScale = this.baseRenderScale;
    this.resetWindow();
    this.syncBudgetScratch();
  }

  private computeMedianFps(): number {
    const n = this.sampleCount;
    if (n === 0) return MAX_FPS;
    for (let i = 0; i < n; i++) {
      this.sortScratch[i] = this.fpsRing[i];
    }
    const view = this.sortScratch.subarray(0, n);
    view.sort();
    const mid = n >> 1;
    return (n & 1) === 1 ? view[mid] : (view[mid - 1] + view[mid]) * 0.5;
  }

  private syncBudgetScratch(): void {
    this.budgetScratch.level = this.level;
    this.budgetScratch.label = FAILSAFE_LABELS[this.level];
    if (this.level === 0) {
      this.budgetScratch.fxScale = 1.0;
      this.budgetScratch.allowAmbientParticles = true;
      this.budgetScratch.allowTiltShift = true;
      this.budgetScratch.bloomScale = 1.0;
    } else if (this.level === 1) {
      this.budgetScratch.fxScale = 0.5;
      this.budgetScratch.allowAmbientParticles = true;
      this.budgetScratch.allowTiltShift = true;
      this.budgetScratch.bloomScale = 1.0;
    } else if (this.level === 2) {
      this.budgetScratch.fxScale = 0.25;
      this.budgetScratch.allowAmbientParticles = false;
      this.budgetScratch.allowTiltShift = false;
      this.budgetScratch.bloomScale = 0.85;
    } else {
      this.budgetScratch.fxScale = 0.25;
      this.budgetScratch.allowAmbientParticles = false;
      this.budgetScratch.allowTiltShift = false;
      this.budgetScratch.bloomScale = 0.7;
    }
    this.budgetScratch.renderScale = this.renderScale;
  }

  /**
   * Records a rendered frame's achieved FPS and returns true if budget/level or render scale changed.
   */
  public onFrameEnd(achievedFps: number): boolean {
    if (!Number.isFinite(achievedFps) || achievedFps <= 6) {
      // Ignore pause / tab-switch / debugger stalls
      return false;
    }

    const clampedFps = Math.max(8, Math.min(240, achievedFps));
    this.fpsRing[this.ringWriteIdx] = clampedFps;
    this.ringWriteIdx = (this.ringWriteIdx + 1) % this.windowSize;
    if (this.sampleCount < this.windowSize) {
      this.sampleCount++;
    }
    this.framesSinceTransition++;

    // Emergency fast-path for severe GPU collapse (e.g. 13 FPS on 4GB RAM integrated GPUs):
    // drops directly to Level 3 + double scale step after 8 samples (~0.6s) without waiting 24s+.
    const emergencyMinSamples = Math.min(8, this.minSamples);
    if (this.sampleCount >= emergencyMinSamples && this.framesSinceTransition >= emergencyMinSamples) {
      const fastMedian = this.computeMedianFps();
      if (fastMedian < 20) {
        const nextScale = Math.max(
          this.minRenderScale,
          Math.round((this.renderScale - this.renderScaleStep * 2) * 1000) / 1000
        );
        if (this.level < 3 || nextScale < this.renderScale) {
          this.level = 3;
          this.renderScale = nextScale;
          this.syncBudgetScratch();
          this.resetWindow();
          return true;
        }
      }
    }

    if (this.sampleCount < this.minSamples) {
      return false;
    }

    const medianFps = this.computeMedianFps();

    // Staged particles-first downshift when FPS approaches or drops below 30 FPS
    if (this.framesSinceTransition >= this.downshiftCooldownFrames) {
      if (this.level === 0 && medianFps < this.level1ThresholdFps) {
        this.level = 1;
        this.syncBudgetScratch();
        this.resetWindow();
        return true;
      }
      if (this.level === 1 && medianFps < this.level2ThresholdFps) {
        this.level = 2;
        this.syncBudgetScratch();
        this.resetWindow();
        return true;
      }
      if (this.level === 2 && medianFps < this.level3ThresholdFps) {
        this.level = 3;
        this.renderScale = Math.max(
          this.minRenderScale,
          Math.round((this.renderScale - this.renderScaleStep) * 1000) / 1000
        );
        this.syncBudgetScratch();
        this.resetWindow();
        return true;
      }
      if (this.level === 3 && medianFps < this.level3ThresholdFps && this.renderScale > this.minRenderScale) {
        this.renderScale = Math.max(
          this.minRenderScale,
          Math.round((this.renderScale - this.renderScaleStep) * 1000) / 1000
        );
        this.syncBudgetScratch();
        this.resetWindow();
        return true;
      }
    }

    // Gradual 1-step-at-a-time recovery after sustained >= 45 FPS
    if (
      this.level > 0 &&
      medianFps >= this.recoveryThresholdFps &&
      this.framesSinceTransition >= this.recoveryCooldownFrames
    ) {
      if (this.level === 3 && this.renderScale < this.baseRenderScale) {
        this.renderScale = Math.min(
          this.baseRenderScale,
          Math.round((this.renderScale + this.renderScaleStep) * 1000) / 1000
        );
        this.syncBudgetScratch();
        this.resetWindow();
        return true;
      }
      this.level = (this.level - 1) as FpsFailsafeLevel;
      if (this.level < 3) {
        this.renderScale = this.baseRenderScale;
      }
      this.syncBudgetScratch();
      this.resetWindow();
      return true;
    }

    return false;
  }
}
