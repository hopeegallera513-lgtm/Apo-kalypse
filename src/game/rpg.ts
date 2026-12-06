import { CLASSES, ElementType, Loadout, combineMods } from './loadout';

export type StatKey = 'hp' | 'atk' | 'def' | 'hpPct' | 'atkPct' | 'defPct' | 'critRate' | 'critDmg' | 'er' | 'elemDmg';
export interface StatEntry { stat: StatKey; value: number }

/** Final combat stats (class + element + level + gear combined). */
export interface StatBlock {
  hp: number; atk: number; def: number;
  critRate: number; // 0..1
  critDmg: number; // bonus over 1x (0.5 = 1.5x on crit)
  er: number; // energy recharge multiplier (1 = 100%)
  elemDmg: number; // damage bonus (0.1 = +10%)
}

export type ArtifactSlot = 'flower' | 'feather' | 'sands' | 'goblet' | 'circlet';
export const ARTIFACT_SLOTS: ArtifactSlot[] = ['flower', 'feather', 'sands', 'goblet', 'circlet'];
export const SLOT_LABEL: Record<ArtifactSlot, string> = {
  flower: 'Flower of Life', feather: 'Plume of Death', sands: 'Sands of Eon', goblet: 'Goblet of Eonothem', circlet: 'Circlet of Logos',
};

export interface Weapon {
  kind: 'weapon'; id: string; name: string; rarity: number; level: number;
  baseAtk: number; atkGrowth: number; sub: StatEntry; desc: string;
}
export interface Artifact {
  kind: 'artifact'; id: string; name: string; setId: string; slot: ArtifactSlot; rarity: number; level: number;
  main: StatEntry; mainGrowth: number; subs: StatEntry[];
}
export type Item = Weapon | Artifact;

export interface ArtifactSet {
  id: string; name: string; element?: ElementType;
  two: Partial<Record<StatKey, number>>; four: Partial<Record<StatKey, number>>;
  twoDesc: string; fourDesc: string; affinityDesc?: string;
}

export const ARTIFACT_SETS: Record<string, ArtifactSet> = {
  crimson: {
    id: 'crimson', name: 'Crimson Ember', element: 'pyro',
    two: { elemDmg: 0.12 }, four: { atkPct: 0.18 },
    twoDesc: '+12% damage', fourDesc: '+18% ATK',
    affinityDesc: 'Pyro affinity: +8% damage with 2+ pieces',
  },
  tidal: {
    id: 'tidal', name: 'Tidal Heart', element: 'hydro',
    two: { hpPct: 0.15 }, four: { elemDmg: 0.16 },
    twoDesc: '+15% HP', fourDesc: '+16% damage',
    affinityDesc: 'Hydro affinity: +8% damage with 2+ pieces',
  },
  viridescent: {
    id: 'viridescent', name: 'Viridescent Gale', element: 'anemo',
    two: { er: 0.15 }, four: { critRate: 0.12 },
    twoDesc: '+15% Energy Recharge', fourDesc: '+12% CRIT Rate',
    affinityDesc: 'Anemo affinity: +8% damage with 2+ pieces',
  },
  thundering: {
    id: 'thundering', name: 'Thundering Pulse', element: 'electro',
    two: { elemDmg: 0.12 }, four: { er: 0.2 },
    twoDesc: '+12% damage', fourDesc: '+20% Energy Recharge',
    affinityDesc: 'Electro affinity: +8% damage with 2+ pieces',
  },
  deepwood: {
    id: 'deepwood', name: 'Deepwood Canopy', element: 'dendro',
    two: { hpPct: 0.12 }, four: { atkPct: 0.18 },
    twoDesc: '+12% HP', fourDesc: '+18% ATK',
    affinityDesc: 'Dendro affinity: +8% damage with 2+ pieces',
  },
  blizzard: {
    id: 'blizzard', name: 'Blizzard Strayer', element: 'cryo',
    two: { critRate: 0.1 }, four: { critDmg: 0.24 },
    twoDesc: '+10% CRIT Rate', fourDesc: '+24% CRIT DMG',
    affinityDesc: 'Cryo affinity: +8% damage with 2+ pieces',
  },
  guardian: {
    id: 'guardian', name: 'Guardian Stone', element: 'geo',
    two: { hpPct: 0.15 }, four: { defPct: 0.3 },
    twoDesc: '+15% HP', fourDesc: '+30% DEF',
    affinityDesc: 'Geo affinity: +8% damage with 2+ pieces',
  },
  warrior: {
    id: 'warrior', name: "Warrior's Resolve",
    two: { atkPct: 0.18 }, four: { critRate: 0.12 },
    twoDesc: '+18% ATK', fourDesc: '+12% CRIT Rate',
  },
};

export interface Materials { book: number; ore: number }
export const MATERIAL_INFO: Record<keyof Materials, { name: string; desc: string }> = {
  book: { name: "Wanderer's Advice", desc: 'Character EXP material. Used to level up your character.' },
  ore: { name: 'Enhancement Ore', desc: 'Used to level up weapons and artifacts.' },
};

export interface RpgState {
  charLevel: number;
  materials: Materials;
  weapons: Weapon[];
  artifacts: Artifact[];
  equippedWeapon: string | null;
  equippedArtifacts: Record<ArtifactSlot, string | null>;
}

export const MAX_CHAR_LEVEL = 20;
export const MAX_WEAPON_LEVEL = 20;
export const MAX_ARTIFACT_LEVEL = 12;

const W = (id: string, name: string, rarity: number, baseAtk: number, atkGrowth: number, sub: StatEntry, desc: string): Weapon =>
  ({ kind: 'weapon', id, name, rarity, level: 1, baseAtk, atkGrowth, sub, desc });
const A = (id: string, name: string, setId: string, slot: ArtifactSlot, main: StatEntry, mainGrowth: number, subs: StatEntry[], rarity = 4): Artifact =>
  ({ kind: 'artifact', id, name, setId, slot, rarity, level: 0, main, mainGrowth, subs });

export function createInitialRpg(): RpgState {
  const weapons = [
    W('w_iron', 'Caliburn Broadsword', 4, 13, 1.4, { stat: 'critRate', value: 0.08 }, 'Saber signature: balanced knight blade.'),
    W('w_bow', 'Highland Recurve Bow', 4, 12, 1.35, { stat: 'atkPct', value: 0.12 }, 'Archer signature: swift ranged precision.'),
    W('w_spear', 'Crimson Gae Spear', 4, 15, 1.55, { stat: 'er', value: 0.14 }, 'Lancer signature: high-momentum piercing.'),
    W('w_cutlass', 'Golden Bridle Cutlass', 4, 12, 1.35, { stat: 'er', value: 0.16 }, 'Rider signature: sweeping cavalry charge.'),
    W('w_tome', 'Atlas Crystal Staff', 4, 13, 1.45, { stat: 'elemDmg', value: 0.14 }, 'Caster signature: amplifies elemental potency.'),
    W('w_daggers', 'Dirk of Hundred Faces', 4, 11, 1.3, { stat: 'critDmg', value: 0.22 }, 'Assassin signature: lethal critical strikes.'),
    W('w_axe', 'Herculean Stone Cleaver', 4, 16, 1.65, { stat: 'hpPct', value: 0.14 }, 'Berserker signature: earth-shattering weight.'),
  ];
  const artifacts = [
    A('a_c_flower', 'Ember Bloom', 'crimson', 'flower', { stat: 'hp', value: 40 }, 6, [{ stat: 'atkPct', value: 0.04 }, { stat: 'critRate', value: 0.03 }]),
    A('a_c_feather', 'Ember Plume', 'crimson', 'feather', { stat: 'atk', value: 6 }, 1.2, [{ stat: 'critDmg', value: 0.06 }, { stat: 'def', value: 4 }]),
    A('a_t_sands', 'Tidal Hourglass', 'tidal', 'sands', { stat: 'hpPct', value: 0.08 }, 0.012, [{ stat: 'er', value: 0.05 }]),
    A('a_v_goblet', 'Gale Chalice', 'viridescent', 'goblet', { stat: 'elemDmg', value: 0.08 }, 0.012, [{ stat: 'critRate', value: 0.04 }]),
    A('a_b_circlet', 'Frostweave Crown', 'blizzard', 'circlet', { stat: 'critRate', value: 0.06 }, 0.009, [{ stat: 'critDmg', value: 0.07 }]),
    A('a_g_flower', 'Stone Bloom', 'guardian', 'flower', { stat: 'hp', value: 50 }, 7, [{ stat: 'def', value: 6 }]),
    A('a_th_feather', 'Storm Plume', 'thundering', 'feather', { stat: 'atk', value: 6 }, 1.2, [{ stat: 'er', value: 0.06 }]),
    A('a_d_goblet', 'Canopy Chalice', 'deepwood', 'goblet', { stat: 'elemDmg', value: 0.07 }, 0.012, [{ stat: 'hpPct', value: 0.05 }]),
    A('a_w_sands', "Warrior's Hourglass", 'warrior', 'sands', { stat: 'atkPct', value: 0.08 }, 0.012, [{ stat: 'atk', value: 5 }]),
    A('a_w_circlet', "Warrior's Circlet", 'warrior', 'circlet', { stat: 'critDmg', value: 0.1 }, 0.014, [{ stat: 'hp', value: 20 }]),
  ];
  return {
    charLevel: 1,
    materials: { book: 8, ore: 16 },
    weapons,
    artifacts,
    equippedWeapon: 'w_iron',
    equippedArtifacts: { flower: 'a_c_flower', feather: 'a_c_feather', sands: null, goblet: null, circlet: null },
  };
}

export const weaponAtk = (w: Weapon) => Math.round(w.baseAtk + w.atkGrowth * (w.level - 1));
export const weaponSub = (w: Weapon): StatEntry => ({ stat: w.sub.stat, value: w.sub.value * (1 + 0.05 * (w.level - 1)) });
export const artifactMain = (a: Artifact): StatEntry => ({ stat: a.main.stat, value: a.main.value + a.mainGrowth * a.level });

export const charLevelCost = (lv: number) => lv + 1;
export const itemLevelCost = (i: Item) => (i.kind === 'weapon' ? i.level : Math.ceil((i.level + 1) / 2) + 1);
export const itemMaxLevel = (i: Item) => (i.kind === 'weapon' ? MAX_WEAPON_LEVEL : MAX_ARTIFACT_LEVEL);

export function fmtStat(stat: StatKey, v: number): string {
  const pct = stat !== 'hp' && stat !== 'atk' && stat !== 'def';
  return pct ? `${(v * 100).toFixed(1)}%` : `${Math.round(v)}`;
}
export const STAT_LABEL: Record<StatKey, string> = {
  hp: 'HP', atk: 'ATK', def: 'DEF', hpPct: 'HP%', atkPct: 'ATK%', defPct: 'DEF%',
  critRate: 'CRIT Rate', critDmg: 'CRIT DMG', er: 'Energy Recharge', elemDmg: 'Damage Bonus',
};

export function equippedItems(rpg: RpgState): { weapon: Weapon | null; artifacts: Artifact[] } {
  const weapon = rpg.weapons.find((w) => w.id === rpg.equippedWeapon) ?? null;
  const artifacts = ARTIFACT_SLOTS.map((s) => rpg.artifacts.find((a) => a.id === rpg.equippedArtifacts[s])).filter(Boolean) as Artifact[];
  return { weapon, artifacts };
}

/** Active set bonuses for the equipped artifacts. */
export function activeSetBonuses(rpg: RpgState, element: ElementType): Array<{ set: ArtifactSet; pieces: number; text: string[] }> {
  const { artifacts } = equippedItems(rpg);
  const counts: Record<string, number> = {};
  artifacts.forEach((a) => { counts[a.setId] = (counts[a.setId] ?? 0) + 1; });
  const out: Array<{ set: ArtifactSet; pieces: number; text: string[] }> = [];
  for (const [id, n] of Object.entries(counts)) {
    const set = ARTIFACT_SETS[id];
    const text: string[] = [];
    if (n >= 2) text.push(`2pc: ${set.twoDesc}`);
    if (n >= 4) text.push(`4pc: ${set.fourDesc}`);
    if (n >= 2 && set.element === element && set.affinityDesc) text.push(set.affinityDesc);
    out.push({ set, pieces: n, text });
  }
  return out;
}

export function computeStats(rpg: RpgState, loadout: Loadout): StatBlock {
  const mods = combineMods(loadout);
  const cls = CLASSES[loadout.servantClass];
  const lv = rpg.charLevel - 1;
  const add: Record<StatKey, number> = { hp: 0, atk: 0, def: 0, hpPct: 0, atkPct: 0, defPct: 0, critRate: 0, critDmg: 0, er: 0, elemDmg: 0 };
  const apply = (e: StatEntry) => { add[e.stat] += e.value; };
  const { weapon, artifacts } = equippedItems(rpg);
  if (weapon) { add.atk += weaponAtk(weapon); apply(weaponSub(weapon)); }
  artifacts.forEach((a) => {
    apply(artifactMain(a));
    a.subs.forEach((s) => apply({ stat: s.stat, value: s.value * (1 + 0.04 * a.level) }));
  });
  for (const b of activeSetBonuses(rpg, loadout.element)) {
    const merge = (p: Partial<Record<StatKey, number>>) => (Object.keys(p) as StatKey[]).forEach((k) => { add[k] += p[k] ?? 0; });
    if (b.pieces >= 2) merge(b.set.two);
    if (b.pieces >= 4) merge(b.set.four);
    if (b.pieces >= 2 && b.set.element === loadout.element) add.elemDmg += 0.08;
  }
  const baseHp = 100 + lv * 8;
  const baseAtk = 20 + lv * 1.2;
  const baseDef = 10 + lv * 1.5;
  const classCritDmg = cls.critMult ? cls.critMult - 1.5 : 0;
  return {
    hp: Math.round((baseHp + add.hp) * (1 + add.hpPct) * mods.hp),
    atk: Math.round((baseAtk + add.atk) * (1 + add.atkPct) * mods.damage * 10) / 10,
    def: Math.round((baseDef + add.def) * (1 + add.defPct)),
    critRate: Math.min(1, 0.05 + add.critRate + (cls.critChance ?? 0)),
    critDmg: 0.5 + add.critDmg + classCritDmg,
    er: 1 + add.er,
    elemDmg: add.elemDmg,
  };
}

// ---- Pure state transitions (return null when the action is not possible) ----
export function levelUpCharacter(rpg: RpgState): RpgState | null {
  const cost = charLevelCost(rpg.charLevel);
  if (rpg.charLevel >= MAX_CHAR_LEVEL || rpg.materials.book < cost) return null;
  return { ...rpg, charLevel: rpg.charLevel + 1, materials: { ...rpg.materials, book: rpg.materials.book - cost } };
}

export function levelUpItem(rpg: RpgState, id: string): RpgState | null {
  const item = [...rpg.weapons, ...rpg.artifacts].find((i) => i.id === id);
  if (!item || item.level >= itemMaxLevel(item)) return null;
  const cost = itemLevelCost(item);
  if (rpg.materials.ore < cost) return null;
  const materials = { ...rpg.materials, ore: rpg.materials.ore - cost };
  return item.kind === 'weapon'
    ? { ...rpg, materials, weapons: rpg.weapons.map((w) => (w.id === id ? { ...w, level: w.level + 1 } : w)) }
    : { ...rpg, materials, artifacts: rpg.artifacts.map((a) => (a.id === id ? { ...a, level: a.level + 1 } : a)) };
}

export function equipItem(rpg: RpgState, id: string): RpgState {
  const w = rpg.weapons.find((x) => x.id === id);
  if (w) return { ...rpg, equippedWeapon: w.id };
  const a = rpg.artifacts.find((x) => x.id === id);
  if (a) return { ...rpg, equippedArtifacts: { ...rpg.equippedArtifacts, [a.slot]: a.id } };
  return rpg;
}

export function unequipItem(rpg: RpgState, id: string): RpgState {
  if (rpg.equippedWeapon === id) return { ...rpg, equippedWeapon: null };
  const a = rpg.artifacts.find((x) => x.id === id);
  if (a && rpg.equippedArtifacts[a.slot] === id) return { ...rpg, equippedArtifacts: { ...rpg.equippedArtifacts, [a.slot]: null } };
  return rpg;
}

export const isEquipped = (rpg: RpgState, id: string) =>
  rpg.equippedWeapon === id || Object.values(rpg.equippedArtifacts).includes(id);

export interface LootToastItem {
  id: number;
  name: string;
  rarity: number;
  subtitle: string;
}

let nextToastId = 1;

/** Zombie & Boss kill loot: materials, 3-4* street drops, and guaranteed 4-5* Boss drops. */
export function rollKillLoot(
  rpg: RpgState,
  isBoss = false,
  isElite = false,
  rnd: () => number = Math.random
): { next: RpgState; toast: LootToastItem | null } {
  let next = rpg;
  let toast: LootToastItem | null = null;

  if (isBoss) {
    next = {
      ...next,
      materials: { book: next.materials.book + 4, ore: next.materials.ore + 6 },
    };
    const rarity = rnd() < 0.45 ? 5 : 4;
    const sets = Object.keys(ARTIFACT_SETS);
    const setId = sets[Math.floor(rnd() * sets.length)];
    const slot = ARTIFACT_SLOTS[Math.floor(rnd() * ARTIFACT_SLOTS.length)];
    const mult = rarity === 5 ? 1.45 : 1.18;
    const mains: Record<ArtifactSlot, StatEntry> = {
      flower: { stat: 'hp', value: Math.round(45 * mult) },
      feather: { stat: 'atk', value: Math.round(7 * mult) },
      sands: { stat: 'atkPct', value: +(0.08 * mult).toFixed(3) },
      goblet: { stat: 'elemDmg', value: +(0.09 * mult).toFixed(3) },
      circlet: { stat: 'critRate', value: +(0.06 * mult).toFixed(3) },
    };
    const subs: StatEntry[] = [
      { stat: 'critDmg', value: rarity === 5 ? 0.1 : 0.07 },
      { stat: 'atkPct', value: rarity === 5 ? 0.06 : 0.04 },
      ...(rarity === 5 ? [{ stat: 'er' as StatKey, value: 0.06 }] : []),
    ];
    const artName = `${ARTIFACT_SETS[setId].name} ${SLOT_LABEL[slot].split(' ')[0]}`;
    const art = A(
      `a_boss_${Date.now()}_${Math.floor(rnd() * 1e6)}`,
      artName,
      setId,
      slot,
      mains[slot],
      mains[slot].stat === 'hp' ? 7 : mains[slot].stat === 'atk' ? 1.4 : 0.014,
      subs,
      rarity
    );
    next = { ...next, artifacts: [...next.artifacts, art] };
    toast = {
      id: nextToastId++,
      name: artName,
      rarity,
      subtitle: `${ARTIFACT_SETS[setId].name} · Boss Spoils`,
    };
    return { next, toast };
  }

  const oreChance = isElite ? 0.75 : 0.32;
  const bookChance = isElite ? 0.5 : 0.16;
  const artChance = isElite ? 0.18 : 0.025;

  if (rnd() < oreChance) next = { ...next, materials: { ...next.materials, ore: next.materials.ore + (isElite ? 2 : 1) } };
  if (rnd() < bookChance) next = { ...next, materials: { ...next.materials, book: next.materials.book + 1 } };
  if (rnd() < artChance) {
    const sets = Object.keys(ARTIFACT_SETS);
    const setId = sets[Math.floor(rnd() * sets.length)];
    const slot = ARTIFACT_SLOTS[Math.floor(rnd() * ARTIFACT_SLOTS.length)];
    const rarity = isElite && rnd() < 0.55 ? 4 : 3;
    const mains: Record<ArtifactSlot, StatEntry> = {
      flower: { stat: 'hp', value: rarity === 4 ? 42 : 35 },
      feather: { stat: 'atk', value: rarity === 4 ? 6 : 5 },
      sands: { stat: 'atkPct', value: rarity === 4 ? 0.075 : 0.06 },
      goblet: { stat: 'elemDmg', value: rarity === 4 ? 0.075 : 0.06 },
      circlet: { stat: 'critRate', value: rarity === 4 ? 0.055 : 0.04 },
    };
    const artName = `${ARTIFACT_SETS[setId].name} ${SLOT_LABEL[slot].split(' ')[0]}`;
    const art = A(
      `a_drop_${Date.now()}_${Math.floor(rnd() * 1e6)}`,
      artName,
      setId,
      slot,
      mains[slot],
      mains[slot].stat === 'hp' ? 5.5 : mains[slot].stat === 'atk' ? 1.1 : 0.011,
      [{ stat: 'critDmg', value: rarity === 4 ? 0.06 : 0.04 }],
      rarity
    );
    next = { ...next, artifacts: [...next.artifacts, art] };
    if (rarity >= 4) {
      toast = {
        id: nextToastId++,
        name: artName,
        rarity,
        subtitle: `${ARTIFACT_SETS[setId].name} · Elite Drop`,
      };
    }
  }
  return { next, toast };
}

export function rollDrop(rpg: RpgState, rnd: () => number = Math.random): RpgState {
  return rollKillLoot(rpg, false, false, rnd).next;
}

const CLASS_SIGNATURE_WEAPON: Record<string, string> = {
  saber: 'w_iron',
  archer: 'w_bow',
  lancer: 'w_spear',
  rider: 'w_cutlass',
  caster: 'w_tome',
  assassin: 'w_daggers',
  berserker: 'w_axe',
};

/** Scores and equips the strongest weapon + per-slot artifacts matching the player's element/class. */
export function autoEquipBest(rpg: RpgState, loadout: Loadout): RpgState {
  const sigId = CLASS_SIGNATURE_WEAPON[loadout.servantClass];
  let bestW: Weapon | null = null;
  let bestWScore = -1;
  for (const w of rpg.weapons) {
    const score = weaponAtk(w) * 2 + w.rarity * 12 + w.level * 4 + (w.id === sigId ? 10 : 0);
    if (score > bestWScore) {
      bestWScore = score;
      bestW = w;
    }
  }

  const nextEquipped: Record<ArtifactSlot, string | null> = {
    flower: null,
    feather: null,
    sands: null,
    goblet: null,
    circlet: null,
  };
  for (const slot of ARTIFACT_SLOTS) {
    let bestA: Artifact | null = null;
    let bestAScore = -1;
    for (const a of rpg.artifacts) {
      if (a.slot !== slot) continue;
      const set = ARTIFACT_SETS[a.setId];
      const affinityBonus = set?.element === loadout.element ? 18 : 0;
      const score = a.rarity * 20 + a.level * 6 + a.subs.length * 5 + affinityBonus;
      if (score > bestAScore) {
        bestAScore = score;
        bestA = a;
      }
    }
    nextEquipped[slot] = bestA ? bestA.id : null;
  }

  return {
    ...rpg,
    equippedWeapon: bestW ? bestW.id : rpg.equippedWeapon,
    equippedArtifacts: nextEquipped,
  };
}

export interface SavedProfile {
  version: 1;
  rpg: RpgState;
  bestScore: number;
  bestWave: number;
  shakeStrength: number;
  reducedMotion: boolean;
}

const SAVE_STORAGE_KEY = 'apokalypse_save_v1';

export function loadSavedProfile(): SavedProfile {
  const fallback: SavedProfile = {
    version: 1,
    rpg: createInitialRpg(),
    bestScore: 0,
    bestWave: 1,
    shakeStrength: 1,
    reducedMotion: false,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedProfile>;
    if (!parsed || typeof parsed !== 'object' || !parsed.rpg) return fallback;
    const init = createInitialRpg();
    // Ensure any newly added starter weapons exist in older saves
    const existingWIds = new Set((parsed.rpg.weapons ?? []).map((w) => w.id));
    const mergedWeapons = [
      ...(parsed.rpg.weapons ?? []),
      ...init.weapons.filter((w) => !existingWIds.has(w.id)),
    ];
    return {
      version: 1,
      rpg: {
        ...init,
        ...parsed.rpg,
        weapons: mergedWeapons,
        artifacts: Array.isArray(parsed.rpg.artifacts) ? parsed.rpg.artifacts : init.artifacts,
        equippedArtifacts: { ...init.equippedArtifacts, ...(parsed.rpg.equippedArtifacts ?? {}) },
      },
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 1,
      shakeStrength: typeof parsed.shakeStrength === 'number' ? Math.max(0, Math.min(1, parsed.shakeStrength)) : 1,
      reducedMotion: Boolean(parsed.reducedMotion),
    };
  } catch {
    return fallback;
  }
}

export function saveProfile(profile: SavedProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

export function resetSavedProfile(): SavedProfile {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return {
    version: 1,
    rpg: createInitialRpg(),
    bestScore: 0,
    bestWave: 1,
    shakeStrength: 1,
    reducedMotion: false,
  };
}

export interface MutationDef {
  id: string;
  name: string;
  upside: string;
  tradeOff: string;
  atkMult: number;
  hpMult: number;
  detonateMult: number;
  lifesteal: number;
}

export const MUTATIONS: MutationDef[] = [
  {
    id: 'glass_cannon',
    name: 'Glass Cannon',
    upside: '+35% ATK & +25% Elemental Detonation',
    tradeOff: '-20% Max HP',
    atkMult: 1.35,
    hpMult: 0.8,
    detonateMult: 1.25,
    lifesteal: 0,
  },
  {
    id: 'vampiric_brawl',
    name: 'Vampiric Brawl',
    upside: '6% Lifesteal on 1st-Person Brawl Hits',
    tradeOff: '-15% Base Max HP',
    atkMult: 1.05,
    hpMult: 0.85,
    detonateMult: 1.0,
    lifesteal: 0.06,
  },
  {
    id: 'chain_detonator',
    name: 'Chain Detonator',
    upside: '+45% Elemental Detonation Damage',
    tradeOff: '-10% Base ATK',
    atkMult: 0.9,
    hpMult: 1.0,
    detonateMult: 1.45,
    lifesteal: 0,
  },
  {
    id: 'fortress_guard',
    name: 'Fortress Guard',
    upside: '+35% Max HP & +15% Stagger',
    tradeOff: '-12% Base ATK',
    atkMult: 0.88,
    hpMult: 1.35,
    detonateMult: 1.0,
    lifesteal: 0,
  },
];

