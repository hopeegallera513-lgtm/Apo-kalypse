import { ServantClass } from './loadout';

export type SkillKind = 'line' | 'aoeAhead' | 'dashStrike' | 'blink' | 'nova';

export interface SkillDef {
  name: string; desc: string; cd: number; kind: SkillKind;
  mult: number; // multiplier on ATK
  len?: number; width?: number; radius?: number; dist?: number;
  knock: number;
  heal?: number; haste?: number; rage?: number; invuln?: number;
}

/** Skill 1: one distinct active ability per class. */
export const SKILLS: Record<ServantClass, SkillDef> = {
  saber: { name: 'Aegis Riposte Slash', desc: '150° crescent blade wave that knocks back foes.', cd: 6, kind: 'line', mult: 1.95, len: 14, width: 3.4, knock: 3 },
  archer: { name: 'Gale Arrow Volley', desc: 'Rains wind-charged arrows over a targeted circle.', cd: 6.5, kind: 'aoeAhead', mult: 2.15, dist: 11, radius: 6.5, knock: 2 },
  lancer: { name: 'Crimson Flurry', desc: 'Dashes forward in a rapid crimson thrust barrage (invulnerable).', cd: 6, kind: 'dashStrike', mult: 2.15, dist: 14, width: 3.2, knock: 2, invuln: 0.5 },
  rider: { name: 'Slipstream Hook', desc: 'Snaps a gale hook tether forward, restoring 12% HP and granting haste.', cd: 6.5, kind: 'line', mult: 2.15, len: 13, width: 3.0, knock: 4, heal: 0.12, haste: 4 },
  caster: { name: 'Runic Hex Field', desc: 'Conjures a runic hex circle around you and restores 22% HP.', cd: 7.5, kind: 'nova', mult: 2.3, radius: 9, knock: 3, heal: 0.22 },
  assassin: { name: 'Veiled Fan', desc: 'Blinks and unleashes a wide fan of throwing dirks.', cd: 6.5, kind: 'blink', mult: 2.35, radius: 5.0, knock: 1, invuln: 0.6 },
  berserker: { name: 'Bloodlust Warcry', desc: 'Roars for +50% damage (6s) with a crimson shockwave.', cd: 8.5, kind: 'nova', mult: 2.15, radius: 6.5, knock: 3, rage: 6 },
};

export interface ChargeDef {
  name: string;
  desc: string;
  holdSec: number;
  kind: SkillKind;
  mult: number;
  len?: number;
  width?: number;
  radius?: number;
  dist?: number;
  knock: number;
  color: number;
}

/** Long-Press Charge Attack: hold Attack to charge and release. */
export const CHARGE_ATTACKS: Record<ServantClass, ChargeDef> = {
  saber: { name: 'Lionheart Piercer', desc: 'Golden piercing lance thrust.', holdSec: 0.55, kind: 'line', mult: 2.35, len: 13, width: 2.6, knock: 3.5, color: 0xfbbf24 },
  archer: { name: 'Verdant Rail-Arrow', desc: 'High-velocity emerald piercing arrow.', holdSec: 0.55, kind: 'line', mult: 2.4, len: 18, width: 2.2, knock: 3.0, color: 0x34d399 },
  lancer: { name: 'Crimson Drill Spiral', desc: 'Spiraling crimson lance surge.', holdSec: 0.55, kind: 'dashStrike', mult: 2.25, dist: 11, width: 2.8, knock: 3.2, color: 0xf43f5e },
  rider: { name: 'Trailblazer Low Slide', desc: 'Gale-swept low slide slash.', holdSec: 0.5, kind: 'dashStrike', mult: 2.3, dist: 10, width: 3.0, knock: 3.0, color: 0x38bdf8 },
  caster: { name: 'Astral Prism Beam', desc: 'Focused amethyst prism laser.', holdSec: 0.6, kind: 'line', mult: 2.75, len: 16, width: 2.8, knock: 2.8, color: 0xc084fc },
  assassin: { name: 'Heartstop Eviscerate', desc: 'Shadow-step blink and lethal twin stab.', holdSec: 0.5, kind: 'blink', mult: 2.4, radius: 4.5, knock: 2.0, color: 0xa855f7 },
  berserker: { name: 'Execution Guillotine', desc: 'Crimson overhead guillotine beam cleave.', holdSec: 0.65, kind: 'line', mult: 2.75, len: 11, width: 3.6, knock: 5.0, color: 0xef4444 },
};

export interface BurstDef {
  name: string; desc: string; radius: number; mult: number; knock: number; potency: number;
  heal?: number; haste?: number; rage?: number; invuln?: number;
}

/** Elemental Burst (Noble Phantasm): unlocked when the energy gauge is full. */
export const BURSTS: Record<ServantClass, BurstDef> = {
  saber: { name: 'Sovereign Radiant Wave', desc: 'Golden ground-hugging energy wave; brief invulnerability.', radius: 17, mult: 3.65, knock: 5, potency: 1.5, invuln: 1.5 },
  archer: { name: 'Canopy Starfall Barrage', desc: 'Leaps and saturates the zone with streaking light-arrows.', radius: 22, mult: 3.65, knock: 3, potency: 1.5 },
  lancer: { name: 'Heartseeker Meteor', desc: 'Leaping crimson meteor plunge with extreme knockback.', radius: 15, mult: 3.55, knock: 8, potency: 1.5 },
  rider: { name: 'Zephyr Vanguard Stampede', desc: 'Summons spectral steeds in a sweeping charge with long haste.', radius: 17, mult: 3.65, knock: 5, potency: 1.5, haste: 6 },
  caster: { name: 'Astral Convergence Nova', desc: 'Giant amethyst convergence nova; heals 25% HP; strongest elemental status.', radius: 20, mult: 4.05, knock: 4, potency: 2.4, heal: 0.25 },
  assassin: { name: 'Phantom Guillotine', desc: 'Multi-angle shadow slash barrage; invulnerable during cast.', radius: 14, mult: 3.85, knock: 2, potency: 1.5, invuln: 1.2 },
  berserker: { name: 'Cataclysmic Earthshatter', desc: 'Volcanic greataxe earthshatter; 8s of rage.', radius: 16, mult: 3.85, knock: 6, potency: 1.5, rage: 8 },
};
