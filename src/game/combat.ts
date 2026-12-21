import { CHARACTER_MOVESETS } from './characterMovesets';
import { computeHitStopSec } from './combatMath';
import { ATTACK_COOLDOWN } from './constants';
import { ServantClass } from './loadout';
import { MOVESETS_V2 } from './movesetsV2';

export * from './combatMath';

/** One hit of an attack chain: skeletal clip ID, slash VFX shape, and gameplay multipliers. */
export interface AttackStep {
  id: string;
  name: string;
  animClip: string;
  dur: number; // swing animation seconds
  cd: number; // multiplier on attack cooldown after this step
  dmg: number;
  hitSplits?: number[]; // normalized per-hit splits summing to dmg
  windupMs: number;
  activeMs: number;
  recoveryMs: number;
  cancelWindowStartMs: number;
  energyGain: number;
  range: number;
  arcCos?: number; // overrides class arc (-1 = full circle)
  lunge: number; // forward distance moved during the swing
  hop?: number; // vertical jump or recoil
  slash: { sx: number; sz: number; rot: [number, number]; opacity: number; tilt?: [number, number] };
  shake: number;
  isFinisher?: boolean;
  poiseDmg?: number;
  hitStopWeight?: number;
  elementalAction?: 'none' | 'prime' | 'detonate' | 'prime_and_detonate';
  spawnProjectile?: 'arrow' | 'magic_orb' | 'pierce_wave' | 'nova' | 'earth_crack';
  projectileCount?: number;
  projectileSpread?: number;
}

interface StepAttackVisualMeta {
  range?: number;
  arcCos?: number;
  lunge?: number;
  hop?: number;
  slash: { sx: number; sz: number; rot: [number, number]; opacity: number; tilt?: [number, number] };
  shake?: number;
  isFinisher?: boolean;
  hitStopWeight?: number;
  elementalAction?: 'none' | 'prime' | 'detonate' | 'prime_and_detonate';
  spawnProjectile?: 'arrow' | 'magic_orb' | 'pierce_wave' | 'nova' | 'earth_crack';
  projectileCount?: number;
  projectileSpread?: number;
}

const STEP_VISUAL_META: Record<string, StepAttackVisualMeta> = {
  // Saber (4-hit)
  saber_l1: {
    range: 1.05,
    lunge: 0.55,
    slash: { sx: 1.05, sz: 1.0, rot: [-0.35, 0.35], opacity: 0.8, tilt: [0.12, 0.34] },
  },
  saber_l2: {
    range: 1.05,
    lunge: 0.65,
    elementalAction: 'prime',
    slash: { sx: 1.12, sz: 1.08, rot: [0.45, -0.45], opacity: 0.85, tilt: [-0.14, -0.42] },
  },
  saber_l3: {
    range: 1.25,
    lunge: 1.25,
    elementalAction: 'detonate',
    slash: { sx: 0.72, sz: 1.35, rot: [0, 0], opacity: 0.9, tilt: [0.06, 0.14] },
    shake: 0.32,
  },
  saber_l4: {
    range: 1.35,
    lunge: 0.34,
    hop: 0.34,
    isFinisher: true,
    hitStopWeight: 1.35,
    elementalAction: 'detonate',
    spawnProjectile: 'pierce_wave',
    projectileCount: 1,
    slash: { sx: 1.65, sz: 1.48, rot: [0, 0], opacity: 1.0, tilt: [0.18, 1.18] },
    shake: 0.65,
  },

  // Archer (4-hit)
  archer_l1: {
    range: 1.2,
    arcCos: 0.45,
    slash: { sx: 0.35, sz: 1.15, rot: [0, 0], opacity: 0.68 },
    spawnProjectile: 'arrow',
    projectileCount: 1,
  },
  archer_l2: {
    range: 1.28,
    arcCos: 0.4,
    elementalAction: 'prime',
    slash: { sx: 0.44, sz: 1.28, rot: [0.25, -0.25], opacity: 0.76 },
    spawnProjectile: 'arrow',
    projectileCount: 2,
    projectileSpread: 0.18,
  },
  archer_l3: {
    range: 1.36,
    arcCos: 0.3,
    hop: 0.28,
    lunge: -1.45,
    slash: { sx: 0.54, sz: 1.38, rot: [0, 0], opacity: 0.84 },
    spawnProjectile: 'arrow',
    projectileCount: 3,
    projectileSpread: 0.24,
    shake: 0.32,
  },
  archer_l4: {
    range: 1.48,
    arcCos: 0.25,
    isFinisher: true,
    hitStopWeight: 1.28,
    elementalAction: 'detonate',
    slash: { sx: 0.68, sz: 1.56, rot: [0, 0], opacity: 0.94 },
    spawnProjectile: 'arrow',
    projectileCount: 5,
    projectileSpread: 0.44,
    shake: 0.52,
  },

  // Lancer (5-hit) — total forward displacement: 0.95+1.0+1.35+1.1+3.4 = 7.8m
  lancer_l1: {
    range: 1.2,
    lunge: 0.95,
    slash: { sx: 0.45, sz: 1.35, rot: [0, 0], opacity: 0.85, tilt: [0.06, 0.14] },
  },
  lancer_l2: {
    range: 1.22,
    lunge: 1.0,
    elementalAction: 'prime',
    slash: { sx: 1.22, sz: 1.18, rot: [-0.45, 0.45], opacity: 0.88, tilt: [-0.12, 0.36] },
  },
  lancer_l3: {
    range: 1.3,
    lunge: 1.35,
    hop: 0.2,
    slash: { sx: 0.56, sz: 1.5, rot: [0, 0], opacity: 0.92, tilt: [0.1, -0.22] },
    shake: 0.28,
  },
  lancer_l4: {
    range: 1.3,
    lunge: 1.1,
    elementalAction: 'prime',
    slash: { sx: 1.28, sz: 1.24, rot: [0.42, -0.42], opacity: 0.92, tilt: [-0.16, -0.34] },
    shake: 0.34,
  },
  lancer_l5: {
    range: 1.55,
    lunge: 3.4,
    hop: 0.24,
    isFinisher: true,
    hitStopWeight: 1.35,
    elementalAction: 'detonate',
    slash: { sx: 0.92, sz: 1.85, rot: [0, 0], opacity: 1.0, tilt: [0.14, 0.48] },
    spawnProjectile: 'pierce_wave',
    projectileCount: 1,
    shake: 0.65,
  },

  // Rider (4-hit) — total travel: 1.6+1.75+2.2+2.6 = 8.15m
  rider_l1: {
    range: 1.0,
    lunge: 1.6,
    slash: { sx: 1.0, sz: 1.0, rot: [-0.35, 0.35], opacity: 0.8, tilt: [0.1, 0.34] },
  },
  rider_l2: {
    range: 1.0,
    lunge: 1.75,
    elementalAction: 'prime',
    slash: { sx: 1.16, sz: 1.12, rot: [0.45, -0.45], opacity: 0.86, tilt: [-0.1, -0.36] },
  },
  rider_l3: {
    lunge: 2.2,
    hop: 0.16,
    slash: { sx: 1.22, sz: 1.2, rot: [-0.4, 0.4], opacity: 0.9, tilt: [0.05, 0.18] },
    shake: 0.3,
  },
  rider_l4: {
    arcCos: -1,
    lunge: 2.6,
    hop: 0.28,
    isFinisher: true,
    hitStopWeight: 1.3,
    elementalAction: 'prime_and_detonate',
    slash: { sx: 1.45, sz: 1.45, rot: [0, Math.PI * 2], opacity: 0.96, tilt: [0.18, 0] },
    shake: 0.6,
  },

  // Caster (3-hit)
  caster_l1: {
    arcCos: 0.3,
    elementalAction: 'prime',
    slash: { sx: 0.82, sz: 0.92, rot: [0, 0], opacity: 0.72, tilt: [0.08, 0.36] },
    spawnProjectile: 'magic_orb',
    projectileCount: 1,
  },
  caster_l2: {
    arcCos: 0.2,
    lunge: -0.45,
    elementalAction: 'prime',
    slash: { sx: 0.96, sz: 1.04, rot: [0.4, -0.4], opacity: 0.8, tilt: [-0.08, -0.38] },
    spawnProjectile: 'magic_orb',
    projectileCount: 3,
    projectileSpread: 0.24,
  },
  caster_l3: {
    range: 1.45,
    arcCos: -1,
    hop: 0.25,
    isFinisher: true,
    hitStopWeight: 1.3,
    elementalAction: 'detonate',
    slash: { sx: 1.75, sz: 1.75, rot: [0, Math.PI * 2], opacity: 1.0 },
    spawnProjectile: 'nova',
    projectileCount: 4,
    projectileSpread: 0.36,
    shake: 0.7,
  },

  // Assassin (5-hit)
  assassin_l1: {
    lunge: 0.8,
    slash: { sx: 0.9, sz: 0.94, rot: [-0.35, 0.35], opacity: 0.76, tilt: [0.1, 0.38] },
  },
  assassin_l2: {
    lunge: 1.0,
    elementalAction: 'prime',
    slash: { sx: 0.95, sz: 1.0, rot: [0.35, -0.35], opacity: 0.82, tilt: [-0.1, -0.42] },
  },
  assassin_l3: {
    lunge: 1.35,
    slash: { sx: 1.08, sz: 1.14, rot: [-0.4, 0.4], opacity: 0.88, tilt: [0.16, 0.24] },
    shake: 0.26,
  },
  assassin_l4: {
    arcCos: -0.5,
    lunge: 1.1,
    slash: { sx: 1.18, sz: 1.18, rot: [0, Math.PI * 1.15], opacity: 0.9, tilt: [0.06, 0.14] },
    shake: 0.3,
  },
  assassin_l5: {
    lunge: 3.2,
    isFinisher: true,
    hitStopWeight: 1.35,
    elementalAction: 'detonate',
    slash: { sx: 1.38, sz: 1.48, rot: [0, 0], opacity: 1.0, tilt: [0.12, -0.58] },
    shake: 0.62,
  },

  // Berserker (3-hit)
  berserker_l1: {
    range: 1.15,
    lunge: 0.9,
    slash: { sx: 1.32, sz: 1.2, rot: [-0.45, 0.45], opacity: 0.88, tilt: [0.1, 0.28] },
    shake: 0.42,
  },
  berserker_l2: {
    range: 1.22,
    arcCos: -0.75,
    lunge: 1.35,
    elementalAction: 'prime',
    slash: { sx: 1.5, sz: 1.45, rot: [-Math.PI * 0.78, Math.PI * 0.78], opacity: 0.94, tilt: [0.06, 0.16] },
    shake: 0.56,
  },
  berserker_l3: {
    range: 1.44,
    arcCos: -1,
    hop: 0.42,
    lunge: 2.0,
    isFinisher: true,
    hitStopWeight: 1.45,
    elementalAction: 'detonate',
    slash: { sx: 1.85, sz: 1.75, rot: [0, Math.PI * 2], opacity: 1.0, tilt: [0.06, 1.36] },
    spawnProjectile: 'earth_crack',
    projectileCount: 1,
    shake: 0.92,
  },
};

function buildChainFromV2(cls: ServantClass): AttackStep[] {
  const v2 = MOVESETS_V2[cls];
  const ms = CHARACTER_MOVESETS[cls];
  return v2.lightChain.map((s) => {
    const def = ms.steps[s.id];
    const meta = STEP_VISUAL_META[s.id];
    const totalSec = s.totalMs / 1000;
    return {
      id: s.id,
      name: def.name,
      animClip: s.clip,
      dur: totalSec,
      cd: totalSec / ATTACK_COOLDOWN,
      dmg: s.mvPercent / 100,
      hitSplits: s.hitSplits?.map((v) => v / 100),
      windupMs: s.windupMs,
      activeMs: s.activeMs,
      recoveryMs: s.recoveryMs,
      cancelWindowStartMs: s.cancelWindowStartMs,
      energyGain: s.energyGain,
      range: meta.range ?? 1,
      arcCos: meta.arcCos,
      lunge: meta.lunge ?? 0,
      hop: meta.hop ?? 0,
      slash: meta.slash,
      shake: meta.shake ?? 0.2,
      isFinisher: meta.isFinisher,
      poiseDmg: s.poise,
      hitStopWeight: meta.hitStopWeight ?? (meta.isFinisher ? 1.35 : 1.0),
      elementalAction: meta.elementalAction ?? 'none',
      spawnProjectile: meta.spawnProjectile,
      projectileCount: meta.projectileCount,
      projectileSpread: meta.projectileSpread,
    };
  });
}

export const ATTACK_CHAIN_WINDOW = 0.85; // seconds after cooldown to continue a chain

export const ATTACK_CHAINS: Record<ServantClass, AttackStep[]> = {
  saber: buildChainFromV2('saber'),
  archer: buildChainFromV2('archer'),
  lancer: buildChainFromV2('lancer'),
  rider: buildChainFromV2('rider'),
  caster: buildChainFromV2('caster'),
  assassin: buildChainFromV2('assassin'),
  berserker: buildChainFromV2('berserker'),
};

export function resolveAttackStepHitStopSec(
  step: AttackStep,
  opts: { isKill: boolean; isCrit: boolean; isCounter: boolean; isPoiseBreak: boolean; hitCount: number }
): number {
  return computeHitStopSec({
    isKill: opts.isKill,
    isFinisher: Boolean(step.isFinisher),
    isCrit: opts.isCrit,
    isCounter: opts.isCounter,
    isPoiseBreak: opts.isPoiseBreak,
    hitCount: opts.hitCount,
    stepWeight: step.hitStopWeight ?? (step.isFinisher ? 1.35 : 1.0),
  });
}

export function resolveAttackStepPoiseDamage(
  step: AttackStep,
  opts: { servantClass: ServantClass; isCounter: boolean; poiseBreakerMult: number }
): number {
  const stepBase = step.poiseDmg ?? (step.isFinisher ? 46 : 18);
  const basePoise = opts.isCounter ? Math.max(46, stepBase) : stepBase;
  const classMult = MOVESETS_V2[opts.servantClass].poiseMult ?? 1.0;
  const breakerMult = Number.isFinite(opts.poiseBreakerMult) ? Math.max(0, opts.poiseBreakerMult) : 1.0;
  return basePoise * classMult * breakerMult;
}

export type ElementalReactionType =
  | 'vaporize'
  | 'overload'
  | 'superconduct'
  | 'shatter'
  | 'bloom'
  | 'wildfire'
  | 'electro_charged'
  | 'swirl';

function normalizeElementKey(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (!key) return '';
  if (key === 'volt') return 'electro';
  if (key === 'terra') return 'geo';
  if (key === 'flora') return 'dendro';
  return key;
}

export function resolveElementalReaction(
  primer: string,
  trigger: string
): { reaction: ElementalReactionType; multiplier: number } | null {
  const a = normalizeElementKey(primer);
  const b = normalizeElementKey(trigger);
  if (!a || !b || a === b) return null;
  const pair = a < b ? `${a}+${b}` : `${b}+${a}`;
  switch (pair) {
    case 'hydro+pyro':
      return { reaction: 'vaporize', multiplier: 2.0 };
    case 'electro+pyro':
      return { reaction: 'overload', multiplier: 1.5 };
    case 'cryo+electro':
      return { reaction: 'superconduct', multiplier: 1.25 };
    case 'cryo+geo':
      return { reaction: 'shatter', multiplier: 2.0 };
    case 'dendro+hydro':
      return { reaction: 'bloom', multiplier: 1.4 };
    case 'dendro+pyro':
      return { reaction: 'wildfire', multiplier: 2.0 };
    case 'electro+hydro':
      return { reaction: 'electro_charged', multiplier: 1.5 };
    case 'anemo+cryo':
    case 'anemo+electro':
    case 'anemo+hydro':
    case 'anemo+pyro':
      return { reaction: 'swirl', multiplier: 1.35 };
    default:
      return null;
  }
}

export function advanceComboChain(
  currentIdx: number,
  chainLength: number,
  chainTimerSec: number
): { stepIndex: number; nextIdx: number; wrapped: boolean } {
  const safeLen = Number.isFinite(chainLength) ? Math.max(1, Math.floor(chainLength)) : 1;
  const safeCur = Number.isFinite(currentIdx) ? Math.floor(currentIdx) : 0;
  const reset = !(chainTimerSec > 0) || safeCur < 0 || safeCur >= safeLen;
  const stepIndex = reset ? 0 : safeCur;
  const rawNext = stepIndex + 1;
  const wrapped = rawNext >= safeLen;
  const nextIdx = wrapped ? 0 : rawNext;
  return { stepIndex, nextIdx, wrapped };
}
