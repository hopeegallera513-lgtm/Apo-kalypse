import type { IDynamicResolution } from './gameLoop.interface';

export class DynamicResolutionScaler implements IDynamicResolution {
  private baseWidth: number;
  private baseHeight: number;
  private scale = 1.0;
  private readonly minScale = 0.5;
  private readonly maxScale = 1.0;

  private readonly windowSize = 64;
  private readonly fpsRing = new Float32Array(64);
  private readonly sortScratch = new Float32Array(64);
  private ringWriteIdx = 0;
  private sampleCount = 0;
  private framesSinceChange = 0;
  private readonly downscaleCooldownFrames = 180;
  private readonly upscaleCooldownFrames = 240;

  constructor(width: number, height: number, initialScale = 1.0) {
    this.baseWidth = Math.max(1, width);
    this.baseHeight = Math.max(1, height);
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, initialScale));
  }

  public setBaseResolution(width: number, height: number): void {
    this.baseWidth = Math.max(1, width);
    this.baseHeight = Math.max(1, height);
  }

  public getScale(): number {
    return this.scale;
  }

  public setScale(newScale: number): void {
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, newScale));
    this.resetWindow();
  }

  public resetWindow(): void {
    this.ringWriteIdx = 0;
    this.sampleCount = 0;
    this.framesSinceChange = 0;
  }

  public getTargetResolution(): [number, number] {
    return [
      Math.max(1, Math.round(this.baseWidth * this.scale)),
      Math.max(1, Math.round(this.baseHeight * this.scale)),
    ];
  }

  private computeMedianFps(): number {
    const n = this.sampleCount;
    if (n === 0) return 60;
    for (let i = 0; i < n; i++) {
      this.sortScratch[i] = this.fpsRing[i];
    }
    const view = this.sortScratch.subarray(0, n);
    view.sort();
    const mid = n >> 1;
    return (n & 1) === 1 ? view[mid] : (view[mid - 1] + view[mid]) * 0.5;
  }

  public onFrameEnd(achievedFps: number): void {
    if (!Number.isFinite(achievedFps) || achievedFps <= 6) {
      // Ignore tab-switch / debugger / pause stalls so they never trigger spurious resolution drops
      return;
    }
    const clampedFps = Math.max(10, Math.min(240, achievedFps));
    this.fpsRing[this.ringWriteIdx] = clampedFps;
    this.ringWriteIdx = (this.ringWriteIdx + 1) % this.windowSize;
    if (this.sampleCount < this.windowSize) {
      this.sampleCount++;
    }
    this.framesSinceChange++;

    if (this.sampleCount < 48) {
      return;
    }

    const medianFps = this.computeMedianFps();

    if (medianFps < 44 && this.framesSinceChange >= this.downscaleCooldownFrames && this.scale > this.minScale) {
      this.scale = Math.max(this.minScale, Math.round((this.scale - 0.125) * 1000) / 1000);
      this.resetWindow();
    } else if (
      medianFps >= 57 &&
      this.framesSinceChange >= this.upscaleCooldownFrames &&
      this.scale < this.maxScale
    ) {
      this.scale = Math.min(this.maxScale, Math.round((this.scale + 0.125) * 1000) / 1000);
      this.resetWindow();
    }
  }
}
