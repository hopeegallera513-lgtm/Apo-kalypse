export type ServantClass = 'saber' | 'archer' | 'lancer' | 'rider' | 'caster' | 'assassin' | 'berserker';
export type ElementType = 'pyro' | 'hydro' | 'anemo' | 'electro' | 'dendro' | 'cryo' | 'geo';

export interface Loadout {
  servantClass: ServantClass;
  element: ElementType;
}

/** Multipliers applied on top of the base constants. */
export interface StatMods {
  hp: number;
  speed: number;
  damage: number;
  cooldown: number; // attack cooldown multiplier (lower = faster)
  range: number;
  dashCooldown: number;
  damageTaken: number;
  critChanceBonus?: number;
  critMultBonus?: number;
  elementPotencyBonus?: number;
  killHealBonus?: number;
  magnetRadius?: number;
  shockwaveFinisher?: boolean;
}

export interface ClassDef {
  id: ServantClass;
  name: string;
  role: string;
  description: string;
  weaponName: string;
  playstyle: string;
  traits: string[];
  mods: StatMods;
  /** Cosine of the attack arc; higher = narrower. undefined keeps the default. */
  arcCos?: number;
  critChance?: number;
  critMult?: number;
  killHeal?: number;
  berserk?: boolean; // damage scales up as health drops
  dashInvulnBonus?: number;
  elementPotency?: number; // scales element effects
}

const M = (p: Partial<StatMods>): StatMods => ({
  hp: 1, speed: 1, damage: 1, cooldown: 1, range: 1, dashCooldown: 1, damageTaken: 1, ...p,
});

export const CLASSES: Record<ServantClass, ClassDef> = {
  saber: {
    id: 'saber', name: 'Saber', role: 'Balanced Knight',
    description: 'Well-rounded blade with fluid rhythmic slashes.',
    weaponName: 'Survivor Broadsword',
    playstyle: 'Fluid 4-hit sword dance finishing with a leaping golden cleave.',
    traits: ['+12% HP, -4% DMG taken, +8% ATK', 'Heals 4 HP per kill', 'Balanced reach & Aegis parry'],
    mods: M({ hp: 1.12, damage: 1.08, cooldown: 0.98, damageTaken: 0.96 }), killHeal: 4,
  },
  archer: {
    id: 'archer', name: 'Archer', role: 'Ranged Skirmisher',
    description: 'Strikes from afar with high-velocity arrows and rain of arrows.',
    weaponName: 'Highland Recurve Bow',
    playstyle: 'Shoots fast piercing arrows and finishes with an aerial arrow rain barrage.',
    traits: ['Ranged arrow volleys & +55% range', '+12% crit chance (x1.7), faster cadence', '-8% HP · distance damage bonus'],
    mods: M({ hp: 0.92, range: 1.55, damage: 0.96, cooldown: 0.9 }),
    critChance: 0.12, critMult: 1.7,
  },
  lancer: {
    id: 'lancer', name: 'Lancer', role: 'Piercing Duelist',
    description: 'Long thrusts that penetrate multiple enemies in a line.',
    weaponName: 'Pennant War Spear',
    playstyle: 'Rapid thrusts followed by a high-momentum piercing rush through hordes.',
    traits: ['Pierces through multiple zombies', '+12% ATK, +30% range, +5% HP', '-22% dash CD · mobile thrust bonus'],
    mods: M({ hp: 1.05, damage: 1.12, range: 1.3, cooldown: 0.96, dashCooldown: 0.78 }), arcCos: 0.6,
  },
  rider: {
    id: 'rider', name: 'Rider', role: 'Mobile Charger',
    description: 'Fastest on the streets with sweeping cavalry cuts, agile dashes, and momentum-fueled strikes.',
    weaponName: 'Cavalry Cutlass',
    playstyle: 'High-tempo 4-hit cutlass chain with swift dashes, Skill heal + haste, and unlimited Overdrive Blood Surge.',
    traits: ['+25% move speed, -32% dash CD, -5% DMG taken', '+10% crit (x1.6) · moving momentum bonus', 'Skill heals 12% HP + haste · unlimited Blood Surge'],
    mods: M({ hp: 1.02, speed: 1.25, dashCooldown: 0.68, damage: 1.02, cooldown: 0.92, damageTaken: 0.95 }),
    dashInvulnBonus: 0.18, critChance: 0.1, critMult: 1.6,
  },
  caster: {
    id: 'caster', name: 'Caster', role: 'Elemental Mage',
    description: 'Summons auto-targeting elemental orbs and massive AoE novas.',
    weaponName: 'Crystal Gem Staff',
    playstyle: 'Homing elemental orbs, wide AoE novas, and self-healing runic fields with amplified elemental potency.',
    traits: ['Auto-targeting elemental orbs & +25% range', '+45% elemental potency, -10% base ATK', 'Skill heals 22% HP · Burst heals 25% HP'],
    mods: M({ hp: 0.92, range: 1.25, damage: 0.9 }), elementPotency: 1.45,
  },
  assassin: {
    id: 'assassin', name: 'Assassin', role: 'Critical Striker',
    description: 'Rapid dual-dagger flurry with devastating backstab and critical damage.',
    weaponName: 'Twin Tactical Daggers',
    playstyle: 'Extremely fast 4-hit dagger combo ending in an assassinate shadow flash.',
    traits: ['Dual daggers with rapid strikes & blink i-frames', '+20% crit chance (x2.0) · execute <=30% HP', '+15% speed, -20% dash CD, -5% DMG taken'],
    mods: M({ hp: 0.9, speed: 1.15, damage: 0.88, cooldown: 0.82, dashCooldown: 0.8, damageTaken: 0.95 }),
    critChance: 0.2, critMult: 2.0,
  },
  berserker: {
    id: 'berserker', name: 'Berserker', role: 'Frenzied Bruiser',
    description: 'Wields a colossal battle-axe that shatters the earth.',
    weaponName: 'Double-Bitted War Axe',
    playstyle: 'Heavy sweeping chops that culminate in a seismic screen-shaking Earthshatter slam.',
    traits: ['+30% HP (+5% DMG taken), +4% ATK', 'Hyper-armor poise breaks & seismic fissures', '+0-65% damage as HP drops'],
    mods: M({ hp: 1.3, damage: 1.04, damageTaken: 1.05, speed: 0.95 }), berserk: true,
  },
};

export interface ElementDef {
  id: ElementType;
  name: string;
  color: string; // CSS hex
  hex: number; // three.js color
  affinity: string;
  description: string;
  effects: string[];
  mods: StatMods;
}

export const ELEMENTS: Record<ElementType, ElementDef> = {
  pyro: {
    id: 'pyro', name: 'Pyro', color: '#ef4444', hex: 0xef4444, affinity: 'Strong vs. Dendro, Cryo',
    description: 'Searing flame that burns foes over time.',
    effects: ['+12% damage', 'Hits ignite enemies (burn damage over time)'],
    mods: M({ damage: 1.12 }),
  },
  hydro: {
    id: 'hydro', name: 'Hydro', color: '#38bdf8', hex: 0x38bdf8, affinity: 'Strong vs. Pyro',
    description: 'Flowing resilience and continuous recovery.',
    effects: ['+10% HP', 'Heals 1 HP per hit landed'],
    mods: M({ hp: 1.1 }),
  },
  anemo: {
    id: 'anemo', name: 'Anemo', color: '#5eead4', hex: 0x5eead4, affinity: 'Spreads other elements',
    description: 'Swift winds that scatter and blow foes away.',
    effects: ['+8% move speed', '+80% knockback on all hits'],
    mods: M({ speed: 1.08 }),
  },
  electro: {
    id: 'electro', name: 'Electro', color: '#a78bfa', hex: 0xa78bfa, affinity: 'Strong vs. Hydro',
    description: 'Crackling voltage that arcs between enemies.',
    effects: ['-8% attack cooldown', 'Hits chain lightning to nearby zombies'],
    mods: M({ cooldown: 0.92 }),
  },
  dendro: {
    id: 'dendro', name: 'Dendro', color: '#84cc16', hex: 0x84cc16, affinity: 'Weak vs. Pyro',
    description: 'Living vitality that continuously regenerates health.',
    effects: ['Regenerates 0.8 HP/s outside the plaza', '+5% HP'],
    mods: M({ hp: 1.05 }),
  },
  cryo: {
    id: 'cryo', name: 'Cryo', color: '#bae6fd', hex: 0xbae6fd, affinity: 'Strong vs. Dendro',
    description: 'Freezing frost that slows enemy advance.',
    effects: ['Hits slow enemies by 40% for 2.5s', '+5% damage'],
    mods: M({ damage: 1.05 }),
  },
  geo: {
    id: 'geo', name: 'Geo', color: '#f59e0b', hex: 0xf59e0b, affinity: 'Sturdy against all',
    description: 'Unyielding stone shielding and damage reduction.',
    effects: ['-15% damage taken', '+10% HP'],
    mods: M({ hp: 1.1, damageTaken: 0.85 }),
  },
};

export const CLASS_ORDER = Object.keys(CLASSES) as ServantClass[];
export const ELEMENT_ORDER = Object.keys(ELEMENTS) as ElementType[];
export const DEFAULT_LOADOUT: Loadout = { servantClass: 'saber', element: 'pyro' };

export interface PerkDef {
  id: string;
  name: string;
  category: 'offense' | 'defense' | 'utility' | 'elemental';
  description: string;
  icon: string;
  maxRank: number;
  statBonus: (rank: number) => Partial<StatMods>;
}

export const PERK_DEFINITIONS: Record<string, PerkDef> = {
  heavy_edge: {
    id: 'heavy_edge',
    name: 'Heavy Edge',
    category: 'offense',
    description: '+15% Attack & Projectile Damage per rank',
    icon: 'Sword',
    maxRank: 5,
    statBonus: (r) => ({ damage: 1 + r * 0.15 }),
  },
  wind_stride: {
    id: 'wind_stride',
    name: 'Wind Stride',
    category: 'utility',
    description: '+12% Movement Speed & agile turns',
    icon: 'Footprints',
    maxRank: 4,
    statBonus: (r) => ({ speed: 1 + r * 0.12 }),
  },
  iron_vitality: {
    id: 'iron_vitality',
    name: 'Iron Vitality',
    category: 'defense',
    description: '+25 Max HP & -5% damage taken',
    icon: 'Shield',
    maxRank: 5,
    statBonus: (r) => ({ hp: 1 + r * 0.25, damageTaken: Math.max(0.65, 1 - r * 0.05) }),
  },
  relentless_cadence: {
    id: 'relentless_cadence',
    name: 'Relentless Cadence',
    category: 'offense',
    description: '-14% Attack Cooldown for faster combo strings',
    icon: 'Zap',
    maxRank: 4,
    statBonus: (r) => ({ cooldown: Math.max(0.5, 1 - r * 0.14) }),
  },
  extended_reach: {
    id: 'extended_reach',
    name: 'Extended Reach',
    category: 'offense',
    description: '+25% Melee cleave arc & projectile range',
    icon: 'Maximize2',
    maxRank: 4,
    statBonus: (r) => ({ range: 1 + r * 0.25 }),
  },
  phantom_dash: {
    id: 'phantom_dash',
    name: 'Phantom Dash',
    category: 'defense',
    description: '-20% Dash Cooldown for evasive mobility',
    icon: 'Flame',
    maxRank: 3,
    statBonus: (r) => ({ dashCooldown: Math.max(0.45, 1 - r * 0.2) }),
  },
  critical_strike: {
    id: 'critical_strike',
    name: 'Deadly Precision',
    category: 'offense',
    description: '+14% Critical Chance & +0.4x Crit Damage',
    icon: 'Target',
    maxRank: 4,
    statBonus: (r) => ({ critChanceBonus: r * 0.14, critMultBonus: r * 0.4 }),
  },
  elemental_overcharge: {
    id: 'elemental_overcharge',
    name: 'Elemental Surge',
    category: 'elemental',
    description: '+35% Elemental effect potency & reactions',
    icon: 'Sparkles',
    maxRank: 4,
    statBonus: (r) => ({ elementPotencyBonus: r * 0.35 }),
  },
  blood_siphon: {
    id: 'blood_siphon',
    name: 'Blood Reaper',
    category: 'defense',
    description: 'Heals +3 HP on every street zombie KO',
    icon: 'Heart',
    maxRank: 3,
    statBonus: (r) => ({ killHealBonus: r * 3 }),
  },
  plaza_magnet: {
    id: 'plaza_magnet',
    name: 'Sanctuary Magnet',
    category: 'utility',
    description: '+24m EXP crystal & item attraction radius',
    icon: 'Compass',
    maxRank: 3,
    statBonus: (r) => ({ magnetRadius: 12 + r * 24 }),
  },
  concussive_finisher: {
    id: 'concussive_finisher',
    name: 'Shockwave Finisher',
    category: 'offense',
    description: 'Combo finisher unleashes a 6m expanding concussive blast',
    icon: 'Radio',
    maxRank: 2,
    statBonus: () => ({ shockwaveFinisher: true }),
  },
};

export const PERK_ORDER = Object.keys(PERK_DEFINITIONS);

export function getExpToNextLevel(lvl: number): number {
  return Math.round(80 * Math.pow(1.3, Math.max(0, lvl - 1)));
}

export function getRandomPerkChoices(currentRanks: Record<string, number>): PerkDef[] {
  const eligible = PERK_ORDER.filter((id) => {
    const perk = PERK_DEFINITIONS[id];
    const rank = currentRanks[id] ?? 0;
    return rank < perk.maxRank;
  });

  // Shuffle
  const shuffled = [...eligible].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3).map((id) => PERK_DEFINITIONS[id]);
}

export function combineMods(l: Loadout, perkRanks?: Record<string, number>): StatMods {
  const a = CLASSES[l.servantClass].mods;
  const b = ELEMENTS[l.element].mods;

  let hp = a.hp * b.hp;
  let speed = a.speed * b.speed;
  let damage = a.damage * b.damage;
  let cooldown = a.cooldown * b.cooldown;
  let range = a.range * b.range;
  let dashCooldown = a.dashCooldown * b.dashCooldown;
  let damageTaken = a.damageTaken * b.damageTaken;
  let critChanceBonus = 0;
  let critMultBonus = 0;
  let elementPotencyBonus = 0;
  let killHealBonus = 0;
  let magnetRadius = 13.5;
  let shockwaveFinisher = false;

  if (perkRanks) {
    for (const [id, rank] of Object.entries(perkRanks)) {
      if (rank <= 0 || !PERK_DEFINITIONS[id]) continue;
      const bonus = PERK_DEFINITIONS[id].statBonus(rank);
      if (bonus.hp) hp *= bonus.hp;
      if (bonus.speed) speed *= bonus.speed;
      if (bonus.damage) damage *= bonus.damage;
      if (bonus.cooldown) cooldown *= bonus.cooldown;
      if (bonus.range) range *= bonus.range;
      if (bonus.dashCooldown) dashCooldown *= bonus.dashCooldown;
      if (bonus.damageTaken) damageTaken *= bonus.damageTaken;
      if (bonus.critChanceBonus) critChanceBonus += bonus.critChanceBonus;
      if (bonus.critMultBonus) critMultBonus += bonus.critMultBonus;
      if (bonus.elementPotencyBonus) elementPotencyBonus += bonus.elementPotencyBonus;
      if (bonus.killHealBonus) killHealBonus += bonus.killHealBonus;
      if (bonus.magnetRadius) magnetRadius = Math.max(magnetRadius, bonus.magnetRadius);
      if (bonus.shockwaveFinisher) shockwaveFinisher = true;
    }
  }

  return {
    hp,
    speed,
    damage,
    cooldown,
    range,
    dashCooldown,
    damageTaken,
    critChanceBonus,
    critMultBonus,
    elementPotencyBonus,
    killHealBonus,
    magnetRadius,
    shockwaveFinisher,
  };
}
