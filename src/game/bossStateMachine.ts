export type BossPhase = 1 | 2 | 3;

export type BossFsmState =
  | 'stalk'
  | 'telegraph'
  | 'execute'
  | 'recover'
  | 'phase_transition'
  | 'staggered';

export type BossAttackPattern =
  | 'ground_slam'
  | 'lunge_charge'
  | 'radial_nova'
  | 'triple_slam_combo';

export type BossTelegraphDecalKind = 'slam_ring' | 'charge_lane' | 'cataclysm_nova';

export interface BossPhaseConfig {
  phase: BossPhase;
  label: string;
  hpThresholdMax: number;
  speedMult: number;
  damageMult: number;
  telegraphDurationSec: number;
  recoveryDurationSec: number;
  poiseResistMult: number;
  auraHex: number;
  patterns: readonly BossAttackPattern[];
}

export const BOSS_PHASE_CONFIGS: Record<BossPhase, BossPhaseConfig> = {
  1: {
    phase: 1,
    label: 'Warden Awakening',
    hpThresholdMax: 1.0,
    speedMult: 1.0,
    damageMult: 1.0,
    telegraphDurationSec: 1.05,
    recoveryDurationSec: 0.72,
    poiseResistMult: 1.0,
    auraHex: 0xff0055,
    patterns: ['ground_slam', 'lunge_charge'],
  },
  2: {
    phase: 2,
    label: 'Relentless Assault',
    hpThresholdMax: 0.66,
    speedMult: 1.18,
    damageMult: 1.15,
    telegraphDurationSec: 0.82,
    recoveryDurationSec: 0.58,
    poiseResistMult: 1.15,
    auraHex: 0xf97316,
    patterns: ['lunge_charge', 'ground_slam', 'radial_nova'],
  },
  3: {
    phase: 3,
    label: 'Apo Cataclysm',
    hpThresholdMax: 0.33,
    speedMult: 1.32,
    damageMult: 1.3,
    telegraphDurationSec: 0.68,
    recoveryDurationSec: 0.48,
    poiseResistMult: 1.3,
    auraHex: 0xd946ef,
    patterns: ['triple_slam_combo', 'radial_nova', 'lunge_charge'],
  },
};

export interface BossFsmRuntime {
  phase: BossPhase;
  state: BossFsmState;
  pattern: BossAttackPattern;
  patternIndex: number;
  stateTimer: number;
  stateDuration: number;
  attackCooldown: number;
  comboSlamsRemaining: number;
  phase2Triggered: boolean;
  phase3Triggered: boolean;
  chargeDirX: number;
  chargeDirZ: number;
  chargeHitDealt: boolean;
  telegraphVisible: boolean;
  telegraphProgress: number;
  telegraphRadius: number;
  telegraphDecalKind: BossTelegraphDecalKind;
}

export interface BossStepEvent {
  type: 'phase_transition' | 'ground_slam' | 'charge_hit' | 'radial_nova' | 'summon_adds';
  phase?: BossPhase;
  label?: string;
  radius?: number;
  damageMult?: number;
  projectileCount?: number;
}

export interface BossStepContext {
  runtime: BossFsmRuntime;
  dt: number;
  x: number;
  z: number;
  rotY: number;
  radius: number;
  baseSpeed: number;
  hp: number;
  maxHp: number;
  isStaggered: boolean;
  staggerTimer: number;
  playerX: number;
  playerZ: number;
  playerInvuln: boolean;
}

export interface BossStepResult {
  nextX: number;
  nextZ: number;
  rotY: number;
  moveSpd: number;
  legacyState: 'chase' | 'windup' | 'charge' | 'recovery' | 'staggered';
  events: BossStepEvent[];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function getRecoveryAttackCooldown(phase: BossPhase): number {
  return phase === 3 ? 1.15 : phase === 2 ? 1.45 : 1.75;
}

function getPatternEngageRange(pattern: BossAttackPattern): number {
  switch (pattern) {
    case 'lunge_charge':
    case 'radial_nova':
      return 13.5;
    case 'ground_slam':
    case 'triple_slam_combo':
      return 7.0;
  }
}

function getSlamRadius(phase: BossPhase): number {
  return phase === 3 ? 6.0 : 5.6;
}

function toLegacyState(
  state: BossFsmState
): 'chase' | 'windup' | 'charge' | 'recovery' | 'staggered' {
  switch (state) {
    case 'stalk':
      return 'chase';
    case 'telegraph':
    case 'phase_transition':
      return 'windup';
    case 'execute':
      return 'charge';
    case 'recover':
      return 'recovery';
    case 'staggered':
      return 'staggered';
  }
}

export function createBossFsmRuntime(): BossFsmRuntime {
  return {
    phase: 1,
    state: 'stalk',
    pattern: 'ground_slam',
    patternIndex: 0,
    stateTimer: 0,
    stateDuration: 0,
    attackCooldown: 0.55,
    comboSlamsRemaining: 0,
    phase2Triggered: false,
    phase3Triggered: false,
    chargeDirX: 0,
    chargeDirZ: 1,
    chargeHitDealt: false,
    telegraphVisible: false,
    telegraphProgress: 0,
    telegraphRadius: 5.6,
    telegraphDecalKind: 'slam_ring',
  };
}

export function resolveBossPhase(hp: number, maxHp: number): BossPhase {
  const ratio = maxHp > 0 ? hp / maxHp : 1;
  if (ratio > 0.66) return 1;
  if (ratio > 0.33) return 2;
  return 3;
}

export function stepBossFsm(ctx: BossStepContext): BossStepResult {
  const {
    runtime,
    dt,
    x,
    z,
    radius,
    baseSpeed,
    hp,
    maxHp,
    isStaggered,
    staggerTimer,
    playerX,
    playerZ,
    playerInvuln,
  } = ctx;

  const safeDt = Math.max(0, dt);
  let nextX = x;
  let nextZ = z;
  let rotY = ctx.rotY;
  let moveSpd = 0;
  const events: BossStepEvent[] = [];

  const dx = playerX - x;
  const dz = playerZ - z;
  const dist = Math.hypot(dx, dz);
  const hasDir = dist > 1e-4;
  const dirX = hasDir ? dx / dist : Math.sin(rotY);
  const dirZ = hasDir ? dz / dist : Math.cos(rotY);

  // 1) Stagger handling takes precedence while staggered
  if (isStaggered) {
    runtime.state = 'staggered';
    runtime.stateTimer = Math.max(0, staggerTimer);
    runtime.comboSlamsRemaining = 0;
    runtime.chargeHitDealt = false;
    runtime.telegraphVisible = false;
    runtime.telegraphProgress = 0;
    return {
      nextX,
      nextZ,
      rotY,
      moveSpd: 0,
      legacyState: 'staggered',
      events,
    };
  }

  let justRecoveredFromStagger = false;
  if (runtime.state === 'staggered') {
    runtime.state = 'stalk';
    runtime.stateTimer = 0;
    runtime.stateDuration = 0;
    runtime.attackCooldown = 0.4;
    runtime.telegraphVisible = false;
    runtime.telegraphProgress = 0;
    justRecoveredFromStagger = true;
  }

  // 2) HP ratio phase transition checks
  if (hp > 0) {
    const hpRatio = maxHp > 0 ? hp / maxHp : 1;
    let enteredPhaseTransition = false;

    if (hpRatio <= 0.33 && !runtime.phase3Triggered) {
      const skippedPhase2 = !runtime.phase2Triggered;
      runtime.phase = 3;
      runtime.phase2Triggered = true;
      runtime.phase3Triggered = true;
      events.push({
        type: 'phase_transition',
        phase: 3,
        label: BOSS_PHASE_CONFIGS[3].label,
      });
      if (skippedPhase2) {
        events.push({ type: 'summon_adds', phase: 3 });
      }
      enteredPhaseTransition = true;
    } else if (hpRatio <= 0.66 && !runtime.phase2Triggered) {
      runtime.phase = 2;
      runtime.phase2Triggered = true;
      events.push({
        type: 'phase_transition',
        phase: 2,
        label: BOSS_PHASE_CONFIGS[2].label,
      });
      events.push({ type: 'summon_adds', phase: 2 });
      enteredPhaseTransition = true;
    }

    if (enteredPhaseTransition) {
      runtime.state = 'phase_transition';
      runtime.stateTimer = 0.75;
      runtime.stateDuration = 0.75;
      runtime.patternIndex = 0;
      runtime.comboSlamsRemaining = 0;
      runtime.chargeHitDealt = false;
      runtime.telegraphVisible = true;
      runtime.telegraphDecalKind = 'cataclysm_nova';
      runtime.telegraphRadius = 6.2;
      runtime.telegraphProgress = 0;
      if (hasDir) rotY = Math.atan2(dirX, dirZ);
      return {
        nextX,
        nextZ,
        rotY,
        moveSpd: 0,
        legacyState: toLegacyState(runtime.state),
        events,
      };
    }
  }

  const cfg = BOSS_PHASE_CONFIGS[runtime.phase];

  // 3) Active FSM state update
  switch (runtime.state) {
    case 'phase_transition': {
      runtime.stateTimer -= safeDt;
      runtime.telegraphVisible = true;
      runtime.telegraphDecalKind = 'cataclysm_nova';
      runtime.telegraphRadius = 6.2;
      runtime.telegraphProgress = clamp(
        1 - runtime.stateTimer / Math.max(0.001, runtime.stateDuration),
        0,
        1
      );
      if (hasDir) rotY = Math.atan2(dirX, dirZ);

      if (runtime.stateTimer <= 0) {
        events.push({
          type: 'radial_nova',
          phase: runtime.phase,
          radius: 6.2,
          damageMult: cfg.damageMult,
          projectileCount: runtime.phase === 3 ? 10 : 6,
        });
        runtime.state = 'recover';
        runtime.stateTimer = cfg.recoveryDurationSec;
        runtime.stateDuration = cfg.recoveryDurationSec;
        runtime.telegraphVisible = false;
        runtime.telegraphProgress = 0;
      }
      break;
    }

    case 'telegraph': {
      runtime.stateTimer -= safeDt;
      const progress = clamp(
        1 - runtime.stateTimer / Math.max(0.001, runtime.stateDuration),
        0,
        1
      );
      runtime.telegraphVisible = true;
      runtime.telegraphProgress = progress;

      if (runtime.pattern === 'lunge_charge') {
        if (progress < 0.6 && hasDir) {
          runtime.chargeDirX = dirX;
          runtime.chargeDirZ = dirZ;
        }
        rotY = Math.atan2(runtime.chargeDirX, runtime.chargeDirZ);
      } else if (hasDir) {
        rotY = Math.atan2(dirX, dirZ);
      }

      if (runtime.stateTimer <= 0) {
        if (runtime.pattern === 'lunge_charge') {
          runtime.state = 'execute';
          runtime.stateTimer = 0.62;
          runtime.stateDuration = 0.62;
          runtime.chargeHitDealt = false;
          runtime.telegraphVisible = false;
          runtime.telegraphProgress = 0;
          rotY = Math.atan2(runtime.chargeDirX, runtime.chargeDirZ);
        } else if (runtime.pattern === 'radial_nova') {
          events.push({
            type: 'radial_nova',
            phase: runtime.phase,
            radius: 6.5,
            damageMult: cfg.damageMult,
            projectileCount: runtime.phase === 3 ? 10 : 6,
          });
          runtime.state = 'recover';
          runtime.stateTimer = cfg.recoveryDurationSec;
          runtime.stateDuration = cfg.recoveryDurationSec;
          runtime.telegraphVisible = false;
          runtime.telegraphProgress = 0;
        } else if (runtime.pattern === 'triple_slam_combo') {
          const slamRadius = getSlamRadius(runtime.phase);
          events.push({
            type: 'ground_slam',
            phase: runtime.phase,
            radius: slamRadius,
            damageMult: cfg.damageMult,
          });
          if (runtime.comboSlamsRemaining > 1) {
            runtime.comboSlamsRemaining -= 1;
            runtime.state = 'telegraph';
            runtime.stateTimer = 0.42;
            runtime.stateDuration = 0.42;
            runtime.telegraphVisible = true;
            runtime.telegraphDecalKind = 'slam_ring';
            runtime.telegraphRadius = slamRadius;
            runtime.telegraphProgress = 0;
          } else {
            runtime.comboSlamsRemaining = 0;
            runtime.state = 'recover';
            runtime.stateTimer = cfg.recoveryDurationSec;
            runtime.stateDuration = cfg.recoveryDurationSec;
            runtime.telegraphVisible = false;
            runtime.telegraphProgress = 0;
          }
        } else {
          // ground_slam
          const slamRadius = getSlamRadius(runtime.phase);
          events.push({
            type: 'ground_slam',
            phase: runtime.phase,
            radius: slamRadius,
            damageMult: cfg.damageMult,
          });
          runtime.state = 'recover';
          runtime.stateTimer = cfg.recoveryDurationSec;
          runtime.stateDuration = cfg.recoveryDurationSec;
          runtime.telegraphVisible = false;
          runtime.telegraphProgress = 0;
        }
      }
      break;
    }

    case 'execute': {
      runtime.stateTimer -= safeDt;
      runtime.telegraphVisible = false;
      runtime.telegraphProgress = 0;

      const chargeLen = Math.hypot(runtime.chargeDirX, runtime.chargeDirZ);
      if (chargeLen > 1e-4) {
        runtime.chargeDirX /= chargeLen;
        runtime.chargeDirZ /= chargeLen;
      } else {
        runtime.chargeDirX = dirX;
        runtime.chargeDirZ = dirZ;
      }

      moveSpd = 13.2 * cfg.speedMult;
      nextX = x + runtime.chargeDirX * moveSpd * safeDt;
      nextZ = z + runtime.chargeDirZ * moveSpd * safeDt;
      rotY = Math.atan2(runtime.chargeDirX, runtime.chargeDirZ);

      const postDist = Math.hypot(playerX - nextX, playerZ - nextZ);
      const hitDist = Math.min(dist, postDist);
      if (hitDist <= radius + 1.5 && !playerInvuln && !runtime.chargeHitDealt) {
        runtime.chargeHitDealt = true;
        events.push({
          type: 'charge_hit',
          phase: runtime.phase,
          radius: radius + 1.5,
          damageMult: cfg.damageMult,
        });
        runtime.state = 'recover';
        runtime.stateTimer = cfg.recoveryDurationSec;
        runtime.stateDuration = cfg.recoveryDurationSec;
      } else if (runtime.stateTimer <= 0) {
        runtime.state = 'recover';
        runtime.stateTimer = cfg.recoveryDurationSec;
        runtime.stateDuration = cfg.recoveryDurationSec;
      }
      break;
    }

    case 'recover': {
      runtime.telegraphVisible = false;
      runtime.telegraphProgress = 0;
      runtime.stateTimer -= safeDt;
      if (runtime.stateTimer <= 0) {
        runtime.state = 'stalk';
        runtime.stateTimer = 0;
        runtime.stateDuration = 0;
        runtime.attackCooldown = getRecoveryAttackCooldown(runtime.phase);
      }
      break;
    }

    case 'stalk':
    default: {
      runtime.telegraphVisible = false;
      runtime.telegraphProgress = 0;
      if (!justRecoveredFromStagger && runtime.attackCooldown > 0) {
        runtime.attackCooldown = Math.max(0, runtime.attackCooldown - safeDt);
      }

      let selectedPattern: BossAttackPattern | null = null;
      let nextPatternIndex = runtime.patternIndex;
      if (!justRecoveredFromStagger && runtime.attackCooldown <= 0 && hp > 0) {
        const patterns = cfg.patterns;
        const len = patterns.length;
        for (let offset = 0; offset < len; offset++) {
          const idx = (runtime.patternIndex + offset) % len;
          const candidate = patterns[idx];
          if (dist <= getPatternEngageRange(candidate)) {
            selectedPattern = candidate;
            nextPatternIndex = (idx + 1) % len;
            break;
          }
        }
      }

      if (selectedPattern) {
        runtime.state = 'telegraph';
        runtime.pattern = selectedPattern;
        runtime.patternIndex = nextPatternIndex;
        runtime.stateTimer = cfg.telegraphDurationSec;
        runtime.stateDuration = cfg.telegraphDurationSec;
        runtime.comboSlamsRemaining = selectedPattern === 'triple_slam_combo' ? 3 : 0;
        runtime.chargeHitDealt = false;
        runtime.telegraphVisible = true;
        runtime.telegraphProgress = 0;

        if (selectedPattern === 'lunge_charge') {
          runtime.telegraphDecalKind = 'charge_lane';
          runtime.telegraphRadius = 4.8;
          runtime.chargeDirX = dirX;
          runtime.chargeDirZ = dirZ;
          rotY = Math.atan2(dirX, dirZ);
        } else if (selectedPattern === 'radial_nova') {
          runtime.telegraphDecalKind = 'cataclysm_nova';
          runtime.telegraphRadius = 6.5;
          if (hasDir) rotY = Math.atan2(dirX, dirZ);
        } else {
          runtime.telegraphDecalKind = 'slam_ring';
          runtime.telegraphRadius = getSlamRadius(runtime.phase);
          if (hasDir) rotY = Math.atan2(dirX, dirZ);
        }
      } else {
        if (dist > radius + 2.2) {
          moveSpd = baseSpeed * cfg.speedMult;
          nextX = x + dirX * moveSpd * safeDt;
          nextZ = z + dirZ * moveSpd * safeDt;
        }
        if (hasDir) {
          rotY = Math.atan2(dirX, dirZ);
        }
      }
      break;
    }
  }

  return {
    nextX,
    nextZ,
    rotY,
    moveSpd,
    legacyState: toLegacyState(runtime.state),
    events,
  };
}
