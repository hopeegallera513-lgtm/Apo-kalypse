import { CHARACTER_MOVESETS } from './characterMovesets';
import { computeHitStopSec } from './combatMath';
import { ServantClass } from './loadout';

export * from './combatMath';

/** One hit of an attack chain: skeletal clip ID, slash VFX shape, and gameplay multipliers. */
export interface AttackStep {
  name: string;
  animClip: string;
  dur: number; // swing animation seconds
  cd: number; // multiplier on attack cooldown after this step
  dmg: number;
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

const S = (p: Partial<AttackStep> & { name: string; animClip: string }): AttackStep => ({
  dur: 0.25,
  cd: 1,
  dmg: 1,
  range: 1,
  lunge: 0,
  hop: 0,
  slash: { sx: 1, sz: 1, rot: [0, 0], opacity: 0.78 },
  shake: 0.2,
  elementalAction: 'none',
  ...p,
  poiseDmg: p.poiseDmg ?? (p.isFinisher ? 46 : 18),
  hitStopWeight: p.hitStopWeight ?? (p.isFinisher ? 1.35 : 1.0),
});

export const ATTACK_CHAIN_WINDOW = 0.85; // seconds after cooldown to continue a chain

export const ATTACK_CHAINS: Record<ServantClass, AttackStep[]> = {
  saber: [
    S({
      name: CHARACTER_MOVESETS.saber.steps.saber_l1.name,
      animClip: CHARACTER_MOVESETS.saber.steps.saber_l1.animClip,
      dur: 0.37,
      cd: 1.43,
      dmg: 1.0,
      lunge: 0.5,
      slash: { sx: 1.05, sz: 1.0, rot: [-0.35, 0.35], opacity: 0.8, tilt: [0.12, 0.32] },
    }),
    S({
      name: CHARACTER_MOVESETS.saber.steps.saber_l2.name,
      animClip: CHARACTER_MOVESETS.saber.steps.saber_l2.animClip,
      dur: 0.37,
      cd: 1.43,
      dmg: 1.15,
      lunge: 0.65,
      elementalAction: 'prime',
      slash: { sx: 1.1, sz: 1.08, rot: [0.45, -0.45], opacity: 0.85, tilt: [-0.14, -0.38] },
    }),
    S({
      name: CHARACTER_MOVESETS.saber.steps.saber_lunge_thrust.name,
      animClip: CHARACTER_MOVESETS.saber.steps.saber_lunge_thrust.animClip,
      dur: 0.40,
      cd: 1.43,
      dmg: 1.45,
      range: 1.2,
      lunge: 1.1,
      elementalAction: 'detonate',
      slash: { sx: 0.65, sz: 1.35, rot: [0, 0], opacity: 0.9, tilt: [0, 0.1] },
    }),
    S({
      name: CHARACTER_MOVESETS.saber.steps.saber_judgment_cleave.name,
      animClip: CHARACTER_MOVESETS.saber.steps.saber_judgment_cleave.animClip,
      dur: 0.54,
      cd: 2.22,
      dmg: 2.25,
      range: 1.35,
      lunge: 1.6,
      hop: 0.34,
      isFinisher: true,
      elementalAction: 'detonate',
      spawnProjectile: 'pierce_wave',
      projectileCount: 1,
      slash: { sx: 1.65, sz: 1.45, rot: [0, 0], opacity: 1.0, tilt: [0.18, 1.22] },
      shake: 0.65,
    }),
  ],

  archer: [
    S({
      name: CHARACTER_MOVESETS.archer.steps.archer_l1.name,
      animClip: CHARACTER_MOVESETS.archer.steps.archer_l1.animClip,
      dur: 0.31,
      cd: 1.11,
      dmg: 0.95,
      range: 1.2,
      arcCos: 0.45,
      slash: { sx: 0.35, sz: 1.15, rot: [0, 0], opacity: 0.68 },
      spawnProjectile: 'arrow',
      projectileCount: 1,
    }),
    S({
      name: CHARACTER_MOVESETS.archer.steps.archer_l2.name,
      animClip: CHARACTER_MOVESETS.archer.steps.archer_l2.animClip,
      dur: 0.34,
      cd: 1.20,
      dmg: 1.05,
      range: 1.25,
      arcCos: 0.4,
      elementalAction: 'prime',
      slash: { sx: 0.42, sz: 1.25, rot: [0.25, -0.25], opacity: 0.74 },
      spawnProjectile: 'arrow',
      projectileCount: 2,
      projectileSpread: 0.18,
    }),
    S({
      name: CHARACTER_MOVESETS.archer.steps.archer_l3.name,
      animClip: CHARACTER_MOVESETS.archer.steps.archer_l3.animClip,
      dur: 0.37,
      cd: 1.37,
      dmg: 1.25,
      range: 1.4,
      arcCos: 0.3,
      hop: 0.22,
      lunge: -1.15,
      slash: { sx: 0.5, sz: 1.4, rot: [0, 0], opacity: 0.85 },
      spawnProjectile: 'arrow',
      projectileCount: 3,
      projectileSpread: 0.24,
      shake: 0.28,
    }),
    S({
      name: CHARACTER_MOVESETS.archer.steps.archer_piercing_shot.name,
      animClip: CHARACTER_MOVESETS.archer.steps.archer_piercing_shot.animClip,
      dur: 0.51,
      cd: 2.22,
      dmg: 1.85,
      range: 1.6,
      arcCos: -0.2,
      isFinisher: true,
      elementalAction: 'detonate',
      slash: { sx: 1.45, sz: 1.6, rot: [0, 0], opacity: 0.95 },
      spawnProjectile: 'arrow',
      projectileCount: 5,
      projectileSpread: 0.48,
      shake: 0.55,
    }),
  ],

  lancer: [
    S({
      name: CHARACTER_MOVESETS.lancer.steps.lancer_l1.name,
      animClip: CHARACTER_MOVESETS.lancer.steps.lancer_l1.animClip,
      dur: 0.33,
      cd: 1.43,
      dmg: 1.0,
      range: 1.2,
      lunge: 0.95,
      slash: { sx: 0.45, sz: 1.35, rot: [0, 0], opacity: 0.85, tilt: [0.06, 0.14] },
    }),
    S({
      name: CHARACTER_MOVESETS.lancer.steps.lancer_l2.name,
      animClip: CHARACTER_MOVESETS.lancer.steps.lancer_l2.animClip,
      dur: 0.36,
      cd: 1.43,
      dmg: 1.12,
      range: 1.22,
      lunge: 0.85,
      elementalAction: 'prime',
      slash: { sx: 1.2, sz: 1.18, rot: [-0.45, 0.45], opacity: 0.88, tilt: [-0.12, 0.36] },
    }),
    S({
      name: CHARACTER_MOVESETS.lancer.steps.lancer_l3.name,
      animClip: CHARACTER_MOVESETS.lancer.steps.lancer_l3.animClip,
      dur: 0.39,
      cd: 1.43,
      dmg: 1.35,
      range: 1.3,
      lunge: 1.35,
      hop: 0.2,
      slash: { sx: 0.55, sz: 1.5, rot: [0, 0], opacity: 0.92, tilt: [0.1, -0.22] },
    }),
    S({
      name: CHARACTER_MOVESETS.lancer.steps.lancer_crimson_spiral.name,
      animClip: CHARACTER_MOVESETS.lancer.steps.lancer_crimson_spiral.animClip,
      dur: 0.54,
      cd: 2.22,
      dmg: 2.15,
      range: 1.55,
      lunge: 3.4,
      isFinisher: true,
      elementalAction: 'detonate',
      slash: { sx: 0.9, sz: 1.85, rot: [0, 0], opacity: 1.0, tilt: [0.14, 0.48] },
      spawnProjectile: 'pierce_wave',
      projectileCount: 1,
      shake: 0.65,
    }),
  ],

  rider: [
    S({
      name: CHARACTER_MOVESETS.rider.steps.rider_l1.name,
      animClip: CHARACTER_MOVESETS.rider.steps.rider_l1.animClip,
      dur: 0.31,
      cd: 1.43,
      dmg: 0.95,
      lunge: 1.6,
      slash: { sx: 1.0, sz: 1.0, rot: [-0.35, 0.35], opacity: 0.8, tilt: [0.1, 0.34] },
    }),
    S({
      name: CHARACTER_MOVESETS.rider.steps.rider_l2.name,
      animClip: CHARACTER_MOVESETS.rider.steps.rider_l2.animClip,
      dur: 0.34,
      cd: 1.43,
      dmg: 1.12,
      lunge: 1.75,
      elementalAction: 'prime',
      slash: { sx: 1.15, sz: 1.1, rot: [0.45, -0.45], opacity: 0.85, tilt: [-0.1, -0.36] },
    }),
    S({
      name: CHARACTER_MOVESETS.rider.steps.rider_slide_sweep.name,
      animClip: CHARACTER_MOVESETS.rider.steps.rider_slide_sweep.animClip,
      dur: 0.39,
      cd: 1.43,
      dmg: 1.38,
      lunge: 2.2,
      hop: 0.16,
      slash: { sx: 1.2, sz: 1.18, rot: [-0.4, 0.4], opacity: 0.9, tilt: [0.05, 0.18] },
    }),
    S({
      name: CHARACTER_MOVESETS.rider.steps.rider_pouch_bomb_slam.name,
      animClip: CHARACTER_MOVESETS.rider.steps.rider_pouch_bomb_slam.animClip,
      dur: 0.54,
      cd: 2.14,
      dmg: 2.1,
      arcCos: -1,
      lunge: 2.6,
      hop: 0.28,
      isFinisher: true,
      elementalAction: 'prime_and_detonate',
      slash: { sx: 1.45, sz: 1.45, rot: [0, Math.PI * 2], opacity: 0.96, tilt: [0.18, 0] },
      shake: 0.6,
    }),
  ],

  caster: [
    S({
      name: CHARACTER_MOVESETS.caster.steps.caster_l1.name,
      animClip: CHARACTER_MOVESETS.caster.steps.caster_l1.animClip,
      dur: 0.34,
      cd: 1.43,
      dmg: 1.05,
      arcCos: 0.3,
      elementalAction: 'prime',
      slash: { sx: 0.8, sz: 0.9, rot: [0, 0], opacity: 0.7, tilt: [0.08, 0.36] },
      spawnProjectile: 'magic_orb',
      projectileCount: 1,
    }),
    S({
      name: CHARACTER_MOVESETS.caster.steps.caster_l2.name,
      animClip: CHARACTER_MOVESETS.caster.steps.caster_l2.animClip,
      dur: 0.37,
      cd: 1.43,
      dmg: 0.8,
      arcCos: 0.2,
      elementalAction: 'prime',
      slash: { sx: 0.92, sz: 1.0, rot: [0.4, -0.4], opacity: 0.76, tilt: [-0.08, -0.38] },
      spawnProjectile: 'magic_orb',
      projectileCount: 2,
      projectileSpread: 0.24,
    }),
    S({
      name: CHARACTER_MOVESETS.caster.steps.caster_l3.name,
      animClip: CHARACTER_MOVESETS.caster.steps.caster_l3.animClip,
      dur: 0.41,
      cd: 1.43,
      dmg: 0.75,
      range: 1.3,
      lunge: -0.45,
      slash: { sx: 1.2, sz: 1.2, rot: [0, 0], opacity: 0.86, tilt: [0.16, 0.14] },
      spawnProjectile: 'magic_orb',
      projectileCount: 3,
      projectileSpread: 0.32,
      shake: 0.32,
    }),
    S({
      name: CHARACTER_MOVESETS.caster.steps.caster_crystal_detonation.name,
      animClip: CHARACTER_MOVESETS.caster.steps.caster_crystal_detonation.animClip,
      dur: 0.60,
      cd: 2.36,
      dmg: 0.8,
      range: 1.45,
      arcCos: -1,
      hop: 0.25,
      isFinisher: true,
      elementalAction: 'detonate',
      slash: { sx: 1.75, sz: 1.75, rot: [0, Math.PI * 2], opacity: 1.0 },
      spawnProjectile: 'nova',
      projectileCount: 4,
      projectileSpread: 0.42,
      shake: 0.72,
    }),
  ],

  assassin: [
    S({
      name: CHARACTER_MOVESETS.assassin.steps.assassin_l1.name,
      animClip: CHARACTER_MOVESETS.assassin.steps.assassin_l1.animClip,
      dur: 0.26,
      cd: 1.06,
      dmg: 0.72,
      lunge: 0.8,
      slash: { sx: 0.88, sz: 0.92, rot: [-0.35, 0.35], opacity: 0.76, tilt: [0.1, 0.36] },
    }),
    S({
      name: CHARACTER_MOVESETS.assassin.steps.assassin_l2.name,
      animClip: CHARACTER_MOVESETS.assassin.steps.assassin_l2.animClip,
      dur: 0.27,
      cd: 1.11,
      dmg: 0.84,
      lunge: 1.0,
      elementalAction: 'prime',
      slash: { sx: 0.95, sz: 1.0, rot: [0.35, -0.35], opacity: 0.82, tilt: [-0.1, -0.42] },
    }),
    S({
      name: CHARACTER_MOVESETS.assassin.steps.assassin_l3.name,
      animClip: CHARACTER_MOVESETS.assassin.steps.assassin_l3.animClip,
      dur: 0.31,
      cd: 1.26,
      dmg: 1.02,
      lunge: 1.35,
      slash: { sx: 1.05, sz: 1.12, rot: [-0.4, 0.4], opacity: 0.88, tilt: [0.16, 0.22] },
    }),
    S({
      name: CHARACTER_MOVESETS.assassin.steps.assassin_shadow_eviscerate.name,
      animClip: CHARACTER_MOVESETS.assassin.steps.assassin_shadow_eviscerate.animClip,
      dur: 0.46,
      cd: 2.0,
      dmg: 1.85,
      lunge: 3.2,
      isFinisher: true,
      elementalAction: 'detonate',
      slash: { sx: 1.35, sz: 1.45, rot: [0, 0], opacity: 1.0, tilt: [0.12, -0.58] },
      shake: 0.62,
    }),
  ],

  berserker: [
    S({
      name: CHARACTER_MOVESETS.berserker.steps.berserker_l1.name,
      animClip: CHARACTER_MOVESETS.berserker.steps.berserker_l1.animClip,
      dur: 0.43,
      cd: 1.69,
      dmg: 1.25,
      range: 1.12,
      lunge: 0.8,
      slash: { sx: 1.3, sz: 1.18, rot: [-0.45, 0.45], opacity: 0.88, tilt: [0.1, 0.28] },
      shake: 0.4,
    }),
    S({
      name: CHARACTER_MOVESETS.berserker.steps.berserker_l2.name,
      animClip: CHARACTER_MOVESETS.berserker.steps.berserker_l2.animClip,
      dur: 0.43,
      cd: 1.69,
      dmg: 1.4,
      range: 1.18,
      lunge: 1.0,
      elementalAction: 'prime',
      slash: { sx: 1.35, sz: 1.22, rot: [0.45, -0.45], opacity: 0.9, tilt: [-0.24, -0.78] },
      shake: 0.45,
    }),
    S({
      name: CHARACTER_MOVESETS.berserker.steps.berserker_whirlwind.name,
      animClip: CHARACTER_MOVESETS.berserker.steps.berserker_whirlwind.animClip,
      dur: 0.49,
      cd: 1.83,
      dmg: 1.7,
      range: 1.25,
      arcCos: -0.75,
      lunge: 1.5,
      elementalAction: 'detonate',
      slash: { sx: 1.5, sz: 1.45, rot: [0, Math.PI * 1.5], opacity: 0.92 },
      shake: 0.55,
    }),
    S({
      name: CHARACTER_MOVESETS.berserker.steps.berserker_seismic_slam.name,
      animClip: CHARACTER_MOVESETS.berserker.steps.berserker_seismic_slam.animClip,
      dur: 0.63,
      cd: 2.50,
      dmg: 2.5,
      range: 1.42,
      arcCos: -1,
      hop: 0.42,
      lunge: 2.3,
      isFinisher: true,
      elementalAction: 'detonate',
      slash: { sx: 1.85, sz: 1.75, rot: [0, Math.PI * 2], opacity: 1.0, tilt: [0.06, 1.36] },
      spawnProjectile: 'earth_crack',
      projectileCount: 1,
      shake: 0.9,
    }),
  ],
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
  const classMult = opts.servantClass === 'berserker' ? 1.35 : 1.0;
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

