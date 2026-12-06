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
  saber: { name: 'Excalibur Wave', desc: 'Fires a piercing wave of light in a line.', cd: 7, kind: 'line', mult: 2.6, len: 22, width: 3.2, knock: 3 },
  archer: { name: 'Arrow Rain', desc: 'Rains arrows on an area ahead.', cd: 8, kind: 'aoeAhead', mult: 2.0, dist: 11, radius: 7.5, knock: 2 },
  lancer: { name: 'Piercing Dash', desc: 'Dashes forward, impaling all in the path (invulnerable).', cd: 6, kind: 'dashStrike', mult: 2.4, dist: 14, width: 3.2, knock: 2, invuln: 0.5 },
  rider: { name: 'Charging Stampede', desc: 'Shockwave and a burst of speed.', cd: 8, kind: 'nova', mult: 1.8, radius: 7, knock: 4, haste: 4 },
  caster: { name: 'Mystic Ward', desc: 'Blast around you and restore 25% HP.', cd: 9, kind: 'nova', mult: 1.8, radius: 9, knock: 3, heal: 0.25 },
  assassin: { name: 'Shadow Strike', desc: 'Blink behind the nearest foe for a heavy strike.', cd: 6, kind: 'blink', mult: 3.4, radius: 4.5, knock: 1, invuln: 0.6 },
  berserker: { name: 'Mad Enhancement', desc: 'Rage: +50% damage for 6s with a shockwave.', cd: 10, kind: 'nova', mult: 1.5, radius: 6, knock: 3, rage: 6 },
};

export interface BurstDef {
  name: string; desc: string; radius: number; mult: number; knock: number; potency: number;
  heal?: number; haste?: number; rage?: number; invuln?: number;
}

/** Elemental Burst (Noble Phantasm): unlocked when the energy gauge is full. */
export const BURSTS: Record<ServantClass, BurstDef> = {
  saber: { name: 'Noble Phantasm: Excalibur', desc: 'Massive blast; brief invulnerability.', radius: 17, mult: 5.5, knock: 5, potency: 1.5, invuln: 1.5 },
  archer: { name: 'Noble Phantasm: Unlimited Blade Works', desc: 'Huge-radius barrage.', radius: 22, mult: 4.8, knock: 3, potency: 1.5 },
  lancer: { name: 'Noble Phantasm: Gae Bolg', desc: 'Heavy impact with extreme knockback.', radius: 15, mult: 6, knock: 8, potency: 1.5 },
  rider: { name: 'Noble Phantasm: Bellerophon', desc: 'Sweeping charge with a long haste buff.', radius: 17, mult: 5, knock: 5, potency: 1.5, haste: 6 },
  caster: { name: 'Noble Phantasm: Elemental Nova', desc: 'Giant nova; heals 30% HP; strongest elemental status.', radius: 20, mult: 4.6, knock: 4, potency: 2.4, heal: 0.3 },
  assassin: { name: 'Noble Phantasm: Zabaniya', desc: 'Lethal strike; invulnerable during the cast.', radius: 14, mult: 6.5, knock: 2, potency: 1.5, invuln: 1.2 },
  berserker: { name: 'Noble Phantasm: God Hand', desc: 'Frenzied blast; 8s of rage.', radius: 16, mult: 5.5, knock: 6, potency: 1.5, rage: 8 },
};
