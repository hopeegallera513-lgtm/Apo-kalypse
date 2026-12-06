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
  saber: { name: 'Aegis Riposte Slash', desc: '150° crescent blade wave that knocks back foes.', cd: 6, kind: 'line', mult: 1.8, len: 14, width: 3.4, knock: 3 },
  archer: { name: 'Gale Arrow Volley', desc: 'Rains wind-charged arrows over a targeted circle.', cd: 7, kind: 'aoeAhead', mult: 2.1, dist: 11, radius: 6.5, knock: 2 },
  lancer: { name: 'Crimson Phantom Flurry', desc: 'Dashes forward, impaling all in the path (invulnerable).', cd: 6, kind: 'dashStrike', mult: 2.4, dist: 14, width: 3.2, knock: 2, invuln: 0.5 },
  rider: { name: 'Chariot Stampede', desc: 'Shockwave and a burst of speed.', cd: 7.5, kind: 'nova', mult: 2.0, radius: 7, knock: 4, haste: 4 },
  caster: { name: 'Runic Mystic Ward', desc: 'Arcane blast around you and restore 25% HP.', cd: 8, kind: 'nova', mult: 2.0, radius: 9, knock: 3, heal: 0.25 },
  assassin: { name: 'Shadow Blink Strike', desc: 'Blink behind the nearest foe for a heavy strike.', cd: 6, kind: 'blink', mult: 2.8, radius: 4.5, knock: 1, invuln: 0.6 },
  berserker: { name: 'Bloodlust Frenzy', desc: 'Rage: +50% damage for 6s with a seismic shockwave.', cd: 9, kind: 'nova', mult: 1.9, radius: 6, knock: 3, rage: 6 },
};

export interface BurstDef {
  name: string; desc: string; radius: number; mult: number; knock: number; potency: number;
  heal?: number; haste?: number; rage?: number; invuln?: number;
}

/** Elemental Burst (Noble Phantasm): unlocked when the energy gauge is full. */
export const BURSTS: Record<ServantClass, BurstDef> = {
  saber: { name: 'Sovereign Radiant Wave', desc: 'Golden ground-hugging energy wave; brief invulnerability.', radius: 17, mult: 3.6, knock: 5, potency: 1.5, invuln: 1.5 },
  archer: { name: 'Canopy Starfall Barrage', desc: 'Leaps and saturates the zone with streaking light-arrows.', radius: 22, mult: 3.4, knock: 3, potency: 1.5 },
  lancer: { name: 'Gae Bolg: Barbed Skewer', desc: 'Heavy impact with extreme knockback.', radius: 15, mult: 3.8, knock: 8, potency: 1.5 },
  rider: { name: 'Bellerophon: Tempest Charge', desc: 'Sweeping charge with a long haste buff.', radius: 17, mult: 3.5, knock: 5, potency: 1.5, haste: 6 },
  caster: { name: 'Astral Elemental Nova', desc: 'Giant nova; heals 30% HP; strongest elemental status.', radius: 20, mult: 3.6, knock: 4, potency: 2.4, heal: 0.3 },
  assassin: { name: 'Zabaniya: Phantom Execute', desc: 'Lethal strike; invulnerable during the cast.', radius: 14, mult: 4.2, knock: 2, potency: 1.5, invuln: 1.2 },
  berserker: { name: 'Seismic Cataclysm', desc: 'Frenzied blast; 8s of rage.', radius: 16, mult: 4.0, knock: 6, potency: 1.5, rage: 8 },
};
