export const HITSTOP_MIN_SEC = 0.030;
export const HITSTOP_MAX_SEC = 0.095;
export const PARRY_WINDOW_SEC = 0.38;
export const PERFECT_PARRY_WINDOW_SEC = 0.15;
export const PERFECT_DODGE_DEFAULT_WINDOW_SEC = 0.42;
export const POISE_DECAY_DELAY_SEC = 3.5;
export const POISE_DECAY_RATE_PER_SEC = 14;
export const POISE_BROKEN_DAMAGE_MULT = 1.35;

export interface HitStopParams {
  isKill?: boolean;
  isFinisher?: boolean;
  isCrit?: boolean;
  isCounter?: boolean;
  isParry?: boolean;
  isPoiseBreak?: boolean;
  hitCount?: number;
  stepWeight?: number;
}

export function computeHitStopSec(params: HitStopParams): number {
  const count = Number.isFinite(params.hitCount) ? params.hitCount! : 1;
  const extraHits = Math.max(0, Math.min(3, Math.floor(count) - 1));
  const weight = Number.isFinite(params.stepWeight) ? Math.max(0.5, Math.min(2.0, params.stepWeight!)) : 1.0;

  let raw = 0.032 + extraHits * 0.005 + (weight - 1.0) * 0.008;

  if (params.isCrit) {
    raw = Math.max(raw, 0.044 + extraHits * 0.003 + Math.max(0, weight - 1.0) * 0.005);
  }
  if (params.isKill) {
    raw = Math.max(raw, params.isCrit ? 0.058 : 0.052);
  }
  if (params.isFinisher || params.isCounter) {
    const heavyTier = params.isKill ? 0.088 : params.isCrit ? 0.076 : 0.068;
    raw = Math.max(raw, heavyTier);
  }
  if (params.isParry) {
    raw = Math.max(raw, 0.075);
  }
  if (params.isPoiseBreak) {
    raw = Math.max(raw, params.isParry ? 0.092 : 0.082);
  }

  const clamped = Math.min(HITSTOP_MAX_SEC, Math.max(HITSTOP_MIN_SEC, raw));
  return Math.round(clamped * 1e6) / 1e6;
}

export interface PerfectDodgeInput {
  isEnemyWindup: boolean;
  windupRemainingSec: number;
  isEnemyCharge: boolean;
  enemyDistance: number;
  nearestProjectileDistance: number;
  perfectDodgeWindowSec?: number;
  maxEnemyDistance?: number;
  maxProjectileDistance?: number;
  perfectDodgeRank?: number;
}

export interface PerfectDodgeResult {
  triggered: boolean;
  staminaRefund: number;
  energyGain: number;
  slowMoSec: number;
  counterWindowSec: number;
  hitStopSec: number;
}

export function evaluatePerfectDodge(input: PerfectDodgeInput): PerfectDodgeResult {
  const windowSec = Number.isFinite(input.perfectDodgeWindowSec)
    ? input.perfectDodgeWindowSec!
    : PERFECT_DODGE_DEFAULT_WINDOW_SEC;
  const maxEnemyDist = Number.isFinite(input.maxEnemyDistance) ? input.maxEnemyDistance! : 6.8;
  const maxProjDist = Number.isFinite(input.maxProjectileDistance) ? input.maxProjectileDistance! : 3.6;

  const enemyWithinRange =
    Number.isFinite(input.enemyDistance) && input.enemyDistance >= 0 && input.enemyDistance <= maxEnemyDist;

  const windupThreat =
    input.isEnemyWindup &&
    enemyWithinRange &&
    Number.isFinite(input.windupRemainingSec) &&
    input.windupRemainingSec <= windowSec + 0.15;

  const chargeThreat = input.isEnemyCharge && enemyWithinRange;

  const projectileThreat =
    Number.isFinite(input.nearestProjectileDistance) &&
    input.nearestProjectileDistance >= 0 &&
    input.nearestProjectileDistance <= maxProjDist;

  if (!windupThreat && !chargeThreat && !projectileThreat) {
    return {
      triggered: false,
      staminaRefund: 0,
      energyGain: 0,
      slowMoSec: 0,
      counterWindowSec: 0,
      hitStopSec: 0,
    };
  }

  const rank = Number.isFinite(input.perfectDodgeRank) ? Math.max(0, input.perfectDodgeRank!) : 0;
  return {
    triggered: true,
    staminaRefund: 15 + rank * 5,
    energyGain: 10 + rank * 3,
    slowMoSec: rank >= 1 ? 0.35 : 0.18,
    counterWindowSec: rank >= 1 ? 1.6 : 1.0,
    hitStopSec: 0.042,
  };
}

export interface ParryWindowInput {
  parryActiveSec: number;
  parryElapsedSec?: number;
  perfectParryWindowSec?: number;
  attackerInSwingOrWindup: boolean;
  incomingDamage: number;
  attackerPoiseMax: number;
}

export interface ParryResult {
  parried: boolean;
  isPerfectParry: boolean;
  mitigatedDamage: number;
  reflectedPoiseDamage: number;
  counterWindowSec: number;
  hitStopSec: number;
  energyGain: number;
}

export function evaluateParryWindow(input: ParryWindowInput): ParryResult {
  if (!(input.parryActiveSec > 0)) {
    return {
      parried: false,
      isPerfectParry: false,
      mitigatedDamage: input.incomingDamage,
      reflectedPoiseDamage: 0,
      counterWindowSec: 0,
      hitStopSec: 0,
      energyGain: 0,
    };
  }

  const elapsed = Number.isFinite(input.parryElapsedSec) ? input.parryElapsedSec! : 0;
  const perfectWindow = Number.isFinite(input.perfectParryWindowSec)
    ? input.perfectParryWindowSec!
    : PERFECT_PARRY_WINDOW_SEC;
  const isPerfectParry = elapsed <= perfectWindow || input.attackerInSwingOrWindup;
  const safeIncoming = Number.isFinite(input.incomingDamage) ? Math.max(0, input.incomingDamage) : 0;
  const safePoiseMax = Number.isFinite(input.attackerPoiseMax) ? Math.max(0, input.attackerPoiseMax) : 0;

  return {
    parried: true,
    isPerfectParry,
    mitigatedDamage: isPerfectParry ? 0 : safeIncoming > 0 ? Math.max(1, Math.round(safeIncoming * 0.25)) : 0,
    reflectedPoiseDamage: Math.round(safePoiseMax * (isPerfectParry ? 0.45 : 0.22)),
    counterWindowSec: isPerfectParry ? 1.8 : 1.0,
    hitStopSec: isPerfectParry ? 0.065 : 0.045,
    energyGain: isPerfectParry ? 18 : 8,
  };
}

export interface PoiseHitInput {
  currentPoise: number;
  maxPoise: number;
  incomingPoiseDamage: number;
  isHeavyArmored: boolean;
  isHyperArmorState: boolean;
  isAlreadyBroken: boolean;
  phasePoiseResistMult?: number;
}

export interface PoiseHitResult {
  nextPoise: number;
  poiseBroken: boolean;
  interruptedWindup: boolean;
  damageMultiplier: number;
  effectivePoiseDamage: number;
  hitStopSec: number;
}

export function computePoiseHit(input: PoiseHitInput): PoiseHitResult {
  const safeMax = Number.isFinite(input.maxPoise) ? Math.max(0, input.maxPoise) : 0;
  const safeCurrent = Number.isFinite(input.currentPoise) ? Math.min(safeMax, Math.max(0, input.currentPoise)) : 0;
  const safeIncoming = Number.isFinite(input.incomingPoiseDamage) ? input.incomingPoiseDamage : 0;
  const resist = Number.isFinite(input.phasePoiseResistMult) ? Math.max(0.5, input.phasePoiseResistMult!) : 1;

  const effectivePoiseDamage = input.isAlreadyBroken
    ? 0
    : Math.max(0, (safeIncoming * (input.isHyperArmorState && input.isHeavyArmored ? 0.55 : 1.0)) / resist);

  if (input.isAlreadyBroken) {
    return {
      nextPoise: safeCurrent,
      poiseBroken: false,
      interruptedWindup: false,
      damageMultiplier: POISE_BROKEN_DAMAGE_MULT,
      effectivePoiseDamage: 0,
      hitStopSec: 0,
    };
  }

  const rawNext = safeCurrent + effectivePoiseDamage;
  const poiseBroken = rawNext >= safeMax;
  const nextPoise = poiseBroken ? safeMax : rawNext;
  const interruptedWindup = !poiseBroken && !input.isHeavyArmored && input.isHyperArmorState;

  return {
    nextPoise,
    poiseBroken,
    interruptedWindup,
    damageMultiplier: 1.0,
    effectivePoiseDamage,
    hitStopSec: poiseBroken ? 0.066 : 0,
  };
}

export function computePoiseDecay(
  currentPoise: number,
  maxPoise: number,
  timeSinceLastHitSec: number,
  dt: number,
  isBroken: boolean,
  regenMult = 1.0
): number {
  const safeMax = Number.isFinite(maxPoise) ? Math.max(0, maxPoise) : 0;
  const clamped = Number.isFinite(currentPoise) ? Math.min(safeMax, Math.max(0, currentPoise)) : 0;
  if (isBroken || timeSinceLastHitSec < POISE_DECAY_DELAY_SEC) {
    return clamped;
  }

  const safeRegen = Number.isFinite(regenMult) ? Math.max(0, regenMult) : 1.0;
  const safeDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const decay = POISE_DECAY_RATE_PER_SEC * safeRegen * safeDt;
  return Math.max(0, clamped - decay);
}
