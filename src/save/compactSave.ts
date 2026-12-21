import { ActiveRunBuff } from '../game/fountain';
import {
  ARTIFACT_SLOTS,
  Artifact,
  ArtifactSlot,
  BuildPreset,
  DailyQuestProgress,
  RuneSocket,
  StatEntry,
  StatKey,
  Weapon,
  createInitialRpg,
  generateDailyQuests,
} from '../game/rpg';
import {
  TALENT_SLOTS,
  createEmptyElementalStones,
  createEmptyEquippedStones,
  createEmptyTalentLevels,
} from '../game/talents';
import {
  ALL_ELEMENTS,
  ALL_SERVANT_CLASSES,
  OfflineSaveState,
  SAVE_VERSION,
  SaveAudioSettings,
  SaveGraphicsSettings,
  createDefaultAudioSettings,
  createDefaultGraphicsSettings,
} from './saveTypes';

const STAT_KEYS: readonly StatKey[] = [
  'hp',
  'atk',
  'def',
  'hpPct',
  'atkPct',
  'defPct',
  'critRate',
  'critDmg',
  'er',
  'elemDmg',
] as const;

const RUNE_SOCKETS: readonly RuneSocket[] = ['skill', 'charge', 'burst'] as const;

const ARTIFACT_SET_IDS: readonly string[] = [
  'crimson',
  'tidal',
  'viridescent',
  'thundering',
  'deepwood',
  'blizzard',
  'guardian',
  'warrior',
] as const;

const INITIAL_RPG = createInitialRpg();
const STARTER_WEAPON_MAP = new Map<string, Weapon>(INITIAL_RPG.weapons.map((w) => [w.id, w]));
const STARTER_ARTIFACT_MAP = new Map<string, Artifact>(INITIAL_RPG.artifacts.map((a) => [a.id, a]));
const STARTER_RUNES = new Set<string>(INITIAL_RPG.unlockedRunes);
const DEFAULT_DAILY_TEMPLATE_MAP = new Map<string, DailyQuestProgress>(
  generateDailyQuests().map((q) => [q.id, q])
);
const ALL_SERVANTS_MASK = (1 << ALL_SERVANT_CLASSES.length) - 1;

function encodeStatKey(stat: StatKey): number | string {
  const idx = STAT_KEYS.indexOf(stat);
  return idx >= 0 ? idx : stat;
}

function decodeStatKey(raw: unknown): StatKey {
  if (typeof raw === 'number' && STAT_KEYS[raw]) {
    return STAT_KEYS[raw];
  }
  if (typeof raw === 'string' && (STAT_KEYS as readonly string[]).includes(raw)) {
    return raw as StatKey;
  }
  return 'atk';
}

function encodeStatEntry(entry: StatEntry): [number | string, number] {
  return [encodeStatKey(entry.stat), entry.value];
}

function decodeStatEntry(raw: [number | string, number]): StatEntry {
  return {
    stat: decodeStatKey(raw[0]),
    value: Number(raw[1]) || 0,
  };
}

function isStarterWeaponUnmodifiedTemplate(w: Weapon, tpl: Weapon): boolean {
  return (
    w.name === tpl.name &&
    w.rarity === tpl.rarity &&
    w.baseAtk === tpl.baseAtk &&
    w.atkGrowth === tpl.atkGrowth &&
    w.sub.stat === tpl.sub.stat &&
    w.sub.value === tpl.sub.value &&
    w.desc === tpl.desc
  );
}

function sameSubs(a: StatEntry[], b: StatEntry[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].stat !== b[i].stat || a[i].value !== b[i].value) return false;
  }
  return true;
}

function isStarterArtifactExactDefault(a: Artifact, tpl: Artifact): boolean {
  return (
    a.name === tpl.name &&
    a.setId === tpl.setId &&
    a.slot === tpl.slot &&
    a.rarity === tpl.rarity &&
    a.level === tpl.level &&
    a.main.stat === tpl.main.stat &&
    a.main.value === tpl.main.value &&
    a.mainGrowth === tpl.mainGrowth &&
    (a.reforgeCount ?? 0) === (tpl.reforgeCount ?? 0) &&
    (a.pityCounter ?? 0) === (tpl.pityCounter ?? 0) &&
    sameSubs(a.subs, tpl.subs)
  );
}

type CompactWeapon =
  | string // starter weapon at level 1, R1
  | [string, number, number] // starter weapon [id, level, awakeningRank]
  | [string, string, number, number, number, number, number, number | string, number, string]; // full custom weapon

type CompactArtifact =
  | string // unmodified starter artifact
  | [
      string,
      string,
      number | string,
      number,
      number,
      number,
      number | string,
      number,
      number,
      Array<[number | string, number]>,
      number,
      number,
    ];

type CompactPreset = [
  number,
  string,
  number,
  number,
  string,
  [string, string, string, string, string],
  [string, string, string],
];

type CompactDailyQuest =
  | [string, number, 0 | 1]
  | DailyQuestProgress;

export interface CompactOfflineSavePayload {
  /** Schema marker (compact v2) */
  v: 2;
  /** Epoch seconds of lastUpdated */
  t: number;
  /** Device ID */
  d?: string;
  /** Bitmask of unlockedServants (omitted when all 7 unlocked) */
  us?: number;
  /** selectedServantClass index (omitted when 0 = saber) */
  sc?: number;
  /** selectedElement index (omitted when 0 = pyro) */
  el?: number;
  /** bestScore (omitted when 0) */
  bs?: number;
  /** bestWave (omitted when 1) */
  bw?: number;
  /** currentWave (omitted when 1) */
  cw?: number;
  /** defeatedBosses (omitted when empty) */
  db?: Record<string, number>;
  /** Compact RPG state */
  r: {
    cl?: number;
    be?: number;
    as?: number;
    rs?: number;
    hw?: number;
    tk?: number;
    bc?: number;
    fr?: Record<string, number>;
    fsl?: number;
    fop?: number;
    m: [number, number, number, number, number];
    w: CompactWeapon[];
    a: CompactArtifact[];
    ew?: string;
    ea: [string, string, string, string, string];
    ur?: string[];
    rr?: Record<string, number>;
    er: [string, string, string];
    arb?: Array<[string, number, number]>;
    p: CompactPreset[];
    mx?: number;
    mr?: number;
    dqd: string;
    dq: CompactDailyQuest[];
    cc?: number;
    ach?: Record<string, [number, 0 | 1]>;
    sk?: string[];
    /** Gold wallet */
    g?: number;
    /** Talent levels [normal, charge, skill, parry, burst] */
    tl?: [number, number, number, number, number];
    /** Owned Elemental Stones by element index */
    es?: Record<string, number>;
    /** Equipped Elemental Stone per talent slot (-1 = empty) */
    eqs?: [number, number, number, number, number];
    u: number;
  };
}

/**
 * Compacts an OfflineSaveState for APO2- encoding:
 * - Omits local device audio & graphics preferences
 * - Delta-encodes starter weapons, unmodified starter artifacts, runes, and achievements
 * - Strips empty/default values and duplicates
 */
export function compactSaveState(state: OfflineSaveState): CompactOfflineSavePayload {
  const rpg = state.rpg;
  const parsedLastUpdated = Date.parse(state.lastUpdated);
  const t = Number.isFinite(parsedLastUpdated) ? Math.floor(parsedLastUpdated / 1000) : Math.floor(Date.now() / 1000);

  let usMask = 0;
  for (let i = 0; i < ALL_SERVANT_CLASSES.length; i++) {
    if (state.unlockedServants.includes(ALL_SERVANT_CLASSES[i])) {
      usMask |= 1 << i;
    }
  }
  const scIdx = Math.max(0, ALL_SERVANT_CLASSES.indexOf(state.selectedServantClass));
  const elIdx = Math.max(0, ALL_ELEMENTS.indexOf(state.selectedElement));

  const compactWeapons: CompactWeapon[] = rpg.weapons.map((w) => {
    const tpl = STARTER_WEAPON_MAP.get(w.id);
    const rank = w.awakeningRank ?? 1;
    if (tpl && isStarterWeaponUnmodifiedTemplate(w, tpl)) {
      if (w.level === 1 && rank === 1) {
        return w.id;
      }
      return [w.id, w.level, rank];
    }
    return [
      w.id,
      w.name,
      w.rarity,
      w.level,
      rank,
      w.baseAtk,
      w.atkGrowth,
      encodeStatKey(w.sub.stat),
      w.sub.value,
      w.desc,
    ];
  });

  const compactArtifacts: CompactArtifact[] = rpg.artifacts.map((a) => {
    const tpl = STARTER_ARTIFACT_MAP.get(a.id);
    if (tpl && isStarterArtifactExactDefault(a, tpl)) {
      return a.id;
    }
    const setIdx = ARTIFACT_SET_IDS.indexOf(a.setId);
    const slotIdx = Math.max(0, ARTIFACT_SLOTS.indexOf(a.slot));
    return [
      a.id,
      a.name,
      setIdx >= 0 ? setIdx : a.setId,
      slotIdx,
      a.rarity,
      a.level,
      encodeStatKey(a.main.stat),
      a.main.value,
      a.mainGrowth,
      a.subs.map(encodeStatEntry),
      a.reforgeCount ?? 0,
      a.pityCounter ?? 0,
    ];
  });

  const compactAchievements: Record<string, [number, 0 | 1]> = {};
  for (const [id, val] of Object.entries(rpg.achievements ?? {})) {
    if (val && (val.progress > 0 || val.claimed)) {
      compactAchievements[id] = [val.progress, val.claimed ? 1 : 0];
    }
  }

  const extraRunes = (rpg.unlockedRunes ?? []).filter((id) => !STARTER_RUNES.has(id));
  const nonOneRuneRanks: Record<string, number> = {};
  for (const [id, rank] of Object.entries(rpg.runeRanks ?? {})) {
    if (typeof rank === 'number' && rank > 1) {
      nonOneRuneRanks[id] = rank;
    }
  }

  const compactPresets: CompactPreset[] = (rpg.presets ?? []).map((p) => [
    p.slotId,
    p.name,
    Math.max(0, ALL_SERVANT_CLASSES.indexOf(p.servantClass)),
    Math.max(0, ALL_ELEMENTS.indexOf(p.element)),
    p.weaponId ?? '',
    [
      p.artifacts.flower ?? '',
      p.artifacts.feather ?? '',
      p.artifacts.sands ?? '',
      p.artifacts.goblet ?? '',
      p.artifacts.circlet ?? '',
    ],
    [p.runes.skill ?? '', p.runes.charge ?? '', p.runes.burst ?? ''],
  ]);

  const compactDailies: CompactDailyQuest[] = (rpg.dailyQuests ?? []).map((q) => {
    const tpl = DEFAULT_DAILY_TEMPLATE_MAP.get(q.id);
    if (
      tpl &&
      q.title === tpl.title &&
      q.metric === tpl.metric &&
      q.target === tpl.target &&
      q.rewardCores === tpl.rewardCores &&
      q.rewardMasteryXp === tpl.rewardMasteryXp
    ) {
      return [q.id, q.progress, q.claimed ? 1 : 0];
    }
    return q;
  });

  const payload: CompactOfflineSavePayload = {
    v: 2,
    t,
    r: {
      m: [
        rpg.materials.book,
        rpg.materials.ore,
        rpg.materials.aetherDust,
        rpg.materials.reforgeCore,
        rpg.materials.awakeningShard,
      ],
      w: compactWeapons,
      a: compactArtifacts,
      ea: [
        rpg.equippedArtifacts.flower ?? '',
        rpg.equippedArtifacts.feather ?? '',
        rpg.equippedArtifacts.sands ?? '',
        rpg.equippedArtifacts.goblet ?? '',
        rpg.equippedArtifacts.circlet ?? '',
      ],
      er: [
        rpg.equippedRunes.skill ?? '',
        rpg.equippedRunes.charge ?? '',
        rpg.equippedRunes.burst ?? '',
      ],
      p: compactPresets,
      dqd: rpg.dailyQuestDate,
      dq: compactDailies,
      u: rpg.updatedAtMs,
    },
  };

  if (state.deviceId) payload.d = state.deviceId;
  if (usMask !== ALL_SERVANTS_MASK && usMask > 0) payload.us = usMask;
  if (scIdx > 0) payload.sc = scIdx;
  if (elIdx > 0) payload.el = elIdx;
  if (state.bestScore > 0) payload.bs = state.bestScore;
  if (state.bestWave > 1) payload.bw = state.bestWave;
  if (state.currentWave > 1) payload.cw = state.currentWave;
  if (Object.keys(state.defeatedBosses ?? {}).length > 0) payload.db = state.defeatedBosses;

  if (rpg.charLevel > 1) payload.r.cl = rpg.charLevel;
  if (rpg.bankedExp > 0) payload.r.be = rpg.bankedExp;
  if (rpg.apoShards !== 0) payload.r.as = rpg.apoShards;
  else payload.r.as = 0; // Explicitly preserve 0 shards vs default 2!
  if (rpg.radiantShards > 0) payload.r.rs = rpg.radiantShards;
  if (rpg.highestWave > 1) payload.r.hw = rpg.highestWave;
  if (rpg.totalKills > 0) payload.r.tk = rpg.totalKills;
  if (rpg.bountiesCompleted > 0) payload.r.bc = rpg.bountiesCompleted;
  if (Object.keys(rpg.fountainRanks ?? {}).length > 0) payload.r.fr = rpg.fountainRanks;
  if (rpg.fountainStatueLevel > 1) payload.r.fsl = rpg.fountainStatueLevel;
  if (rpg.fountainOfferingProgress > 0) payload.r.fop = rpg.fountainOfferingProgress;
  if (rpg.equippedWeapon) payload.r.ew = rpg.equippedWeapon;
  if (extraRunes.length > 0) payload.r.ur = extraRunes;
  if (Object.keys(nonOneRuneRanks).length > 0) payload.r.rr = nonOneRuneRanks;
  if (rpg.activeRunBuffs && rpg.activeRunBuffs.length > 0) {
    payload.r.arb = rpg.activeRunBuffs.map((b) => [b.id, b.wavesRemaining, b.extendsUsed ?? 0]);
  }
  if (rpg.masteryXp > 0) payload.r.mx = rpg.masteryXp;
  if (rpg.masteryRank > 1) payload.r.mr = rpg.masteryRank;
  if (rpg.catchUpCharges > 0) payload.r.cc = rpg.catchUpCharges;
  if (Object.keys(compactAchievements).length > 0) payload.r.ach = compactAchievements;
  if (rpg.unlockedSkills && rpg.unlockedSkills.length > 0) payload.r.sk = rpg.unlockedSkills;
  payload.r.g = Math.max(0, Math.floor(rpg.gold ?? 0));
  const tlTuple: [number, number, number, number, number] = [
    rpg.talentLevels?.normal ?? 1,
    rpg.talentLevels?.charge ?? 1,
    rpg.talentLevels?.skill ?? 1,
    rpg.talentLevels?.parry ?? 1,
    rpg.talentLevels?.burst ?? 1,
  ];
  if (tlTuple.some((n) => n > 1)) payload.r.tl = tlTuple;
  const esClean: Record<string, number> = {};
  for (const elKey of ALL_ELEMENTS) {
    const cnt = Math.max(0, Math.floor(rpg.elementalStones?.[elKey] ?? 0));
    if (cnt > 0) esClean[elKey] = cnt;
  }
  if (Object.keys(esClean).length > 0) payload.r.es = esClean;
  const eqsTuple: [number, number, number, number, number] = [
    rpg.equippedStones?.normal ? ALL_ELEMENTS.indexOf(rpg.equippedStones.normal) : -1,
    rpg.equippedStones?.charge ? ALL_ELEMENTS.indexOf(rpg.equippedStones.charge) : -1,
    rpg.equippedStones?.skill ? ALL_ELEMENTS.indexOf(rpg.equippedStones.skill) : -1,
    rpg.equippedStones?.parry ? ALL_ELEMENTS.indexOf(rpg.equippedStones.parry) : -1,
    rpg.equippedStones?.burst ? ALL_ELEMENTS.indexOf(rpg.equippedStones.burst) : -1,
  ];
  if (eqsTuple.some((idx) => idx >= 0)) payload.r.eqs = eqsTuple;

  return payload;
}

export interface PreserveLocalPreferences {
  audioSettings?: SaveAudioSettings;
  graphicsSettings?: SaveGraphicsSettings;
}

/**
 * Expands a compact APO2- payload back into a standard raw save record ready for
 * validateAndMigrateSave, preserving target device audio/graphics preferences when supplied.
 */
export function expandCompactSavePayload(
  raw: unknown,
  fallbackDeviceId = '',
  preservePreferences?: PreserveLocalPreferences
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Compact save payload must be an object.');
  }
  const c = raw as CompactOfflineSavePayload;
  if (c.v !== 2 || !c.r || typeof c.r !== 'object') {
    throw new Error('Invalid compact save payload structure.');
  }

  const r = c.r;
  const unlockedServants =
    typeof c.us === 'number'
      ? ALL_SERVANT_CLASSES.filter((_, idx) => (c.us! & (1 << idx)) !== 0)
      : [...ALL_SERVANT_CLASSES];

  const weapons: Weapon[] = (Array.isArray(r.w) ? r.w : []).map((entry) => {
    if (typeof entry === 'string') {
      const tpl = STARTER_WEAPON_MAP.get(entry);
      if (tpl) return { ...tpl, sub: { ...tpl.sub } };
      throw new Error(`Unknown starter weapon template "${entry}".`);
    }
    if (Array.isArray(entry) && entry.length === 3 && typeof entry[0] === 'string') {
      const tpl = STARTER_WEAPON_MAP.get(entry[0]);
      if (tpl) {
        return {
          ...tpl,
          sub: { ...tpl.sub },
          level: Number(entry[1]) || 1,
          awakeningRank: Number(entry[2]) || 1,
        };
      }
    }
    if (Array.isArray(entry) && entry.length >= 10) {
      return {
        kind: 'weapon',
        id: String(entry[0]),
        name: String(entry[1]),
        rarity: Number(entry[2]) || 4,
        level: Number(entry[3]) || 1,
        awakeningRank: Number(entry[4]) || 1,
        baseAtk: Number(entry[5]) || 10,
        atkGrowth: Number(entry[6]) || 1,
        sub: { stat: decodeStatKey(entry[7]), value: Number(entry[8]) || 0 },
        desc: String(entry[9] ?? ''),
      };
    }
    throw new Error('Malformed compact weapon entry.');
  });

  const artifacts: Artifact[] = (Array.isArray(r.a) ? r.a : []).map((entry) => {
    if (typeof entry === 'string') {
      const tpl = STARTER_ARTIFACT_MAP.get(entry);
      if (tpl) {
        return {
          ...tpl,
          main: { ...tpl.main },
          subs: tpl.subs.map((s) => ({ ...s })),
        };
      }
      throw new Error(`Unknown starter artifact template "${entry}".`);
    }
    if (Array.isArray(entry) && entry.length >= 10) {
      const setRaw = entry[2];
      const setId =
        typeof setRaw === 'number' && ARTIFACT_SET_IDS[setRaw] ? ARTIFACT_SET_IDS[setRaw] : String(setRaw);
      const slotRaw = Number(entry[3]);
      const slot: ArtifactSlot = ARTIFACT_SLOTS[slotRaw] ?? 'flower';
      return {
        kind: 'artifact',
        id: String(entry[0]),
        name: String(entry[1]),
        setId,
        slot,
        rarity: Number(entry[4]) || 4,
        level: Number(entry[5]) || 0,
        main: { stat: decodeStatKey(entry[6]), value: Number(entry[7]) || 0 },
        mainGrowth: Number(entry[8]) || 0,
        subs: Array.isArray(entry[9]) ? entry[9].map(decodeStatEntry) : [],
        reforgeCount: Number(entry[10]) || 0,
        pityCounter: Number(entry[11]) || 0,
      };
    }
    throw new Error('Malformed compact artifact entry.');
  });

  const presets: BuildPreset[] = (Array.isArray(r.p) ? r.p : []).map((entry) => ({
    slotId: Number(entry[0]) || 0,
    name: String(entry[1] ?? 'Preset'),
    servantClass: ALL_SERVANT_CLASSES[Number(entry[2])] ?? 'saber',
    element: ALL_ELEMENTS[Number(entry[3])] ?? 'pyro',
    weaponId: entry[4] ? String(entry[4]) : null,
    artifacts: {
      flower: entry[5]?.[0] || null,
      feather: entry[5]?.[1] || null,
      sands: entry[5]?.[2] || null,
      goblet: entry[5]?.[3] || null,
      circlet: entry[5]?.[4] || null,
    },
    runes: {
      skill: entry[6]?.[0] || null,
      charge: entry[6]?.[1] || null,
      burst: entry[6]?.[2] || null,
    },
  }));

  const dailyQuests: DailyQuestProgress[] = (Array.isArray(r.dq) ? r.dq : []).map((entry) => {
    if (Array.isArray(entry)) {
      const id = String(entry[0]);
      const tpl = DEFAULT_DAILY_TEMPLATE_MAP.get(id);
      if (tpl) {
        return {
          ...tpl,
          progress: Number(entry[1]) || 0,
          claimed: Boolean(entry[2]),
        };
      }
      return {
        id,
        title: id,
        metric: 'kills',
        target: 1,
        progress: Number(entry[1]) || 0,
        rewardApoShards: 2,
        rewardCores: 2,
        rewardMasteryXp: 50,
        claimed: Boolean(entry[2]),
      };
    }
    return entry as DailyQuestProgress;
  });

  const achievements: Record<string, { progress: number; claimed: boolean }> = {};
  for (const [id, tuple] of Object.entries(r.ach ?? {})) {
    if (Array.isArray(tuple)) {
      achievements[id] = {
        progress: Number(tuple[0]) || 0,
        claimed: Boolean(tuple[1]),
      };
    }
  }

  const activeRunBuffs: ActiveRunBuff[] = Array.isArray(r.arb)
    ? r.arb.map((b) => ({
        id: b[0] as ActiveRunBuff['id'],
        wavesRemaining: Number(b[1]) || 1,
        extendsUsed: Number(b[2]) || 0,
      }))
    : [];

  const unlockedRunes = Array.from(new Set([...STARTER_RUNES, ...(Array.isArray(r.ur) ? r.ur : [])]));
  const runeRanks: Record<string, number> = {};
  for (const runeId of unlockedRunes) {
    runeRanks[runeId] = r.rr?.[runeId] ?? 1;
  }

  const mat = Array.isArray(r.m) ? r.m : [8, 16, 20, 2, 1];
  const currentWave = c.cw ?? 1;

  const audio = preservePreferences?.audioSettings ?? createDefaultAudioSettings();
  const graphics = preservePreferences?.graphicsSettings ?? createDefaultGraphicsSettings();

  return {
    version: 1,
    saveVersion: SAVE_VERSION,
    lastUpdated: new Date((Number(c.t) || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    deviceId: c.d || fallbackDeviceId,
    unlockedServants: unlockedServants.length > 0 ? unlockedServants : [...ALL_SERVANT_CLASSES],
    selectedServantClass: ALL_SERVANT_CLASSES[c.sc ?? 0] ?? 'saber',
    selectedElement: ALL_ELEMENTS[c.el ?? 0] ?? 'pyro',
    bestScore: c.bs ?? 0,
    bestWave: c.bw ?? 1,
    currentWave,
    defeatedBosses: c.db ?? {},
    audioSettings: audio,
    graphicsSettings: graphics,
    shakeStrength: graphics.shakeStrength,
    reducedMotion: graphics.reducedMotion,
    bloomStrength: graphics.bloomStrength,
    bloomRadius: graphics.bloomRadius,
    safeZoneThirdPerson: graphics.safeZoneThirdPerson ?? true,
    rpg: {
      charLevel: r.cl ?? 1,
      bankedExp: r.be ?? 0,
      apoShards: typeof r.as === 'number' ? r.as : 2,
      radiantShards: r.rs ?? 0,
      currentWave,
      highestWave: r.hw ?? 1,
      totalKills: r.tk ?? 0,
      bountiesCompleted: r.bc ?? 0,
      fountainRanks: r.fr ?? {},
      fountainStatueLevel: r.fsl ?? 1,
      fountainOfferingProgress: r.fop ?? 0,
      materials: {
        book: Number(mat[0]) || 0,
        ore: Number(mat[1]) || 0,
        aetherDust: Number(mat[2]) || 0,
        reforgeCore: Number(mat[3]) || 0,
        awakeningShard: Number(mat[4]) || 0,
      },
      weapons,
      artifacts,
      equippedWeapon: r.ew ?? null,
      equippedArtifacts: {
        flower: r.ea?.[0] || null,
        feather: r.ea?.[1] || null,
        sands: r.ea?.[2] || null,
        goblet: r.ea?.[3] || null,
        circlet: r.ea?.[4] || null,
      },
      unlockedRunes,
      runeRanks,
      equippedRunes: {
        skill: r.er?.[0] || null,
        charge: r.er?.[1] || null,
        burst: r.er?.[2] || null,
      },
      activeRunBuffs,
      presets,
      masteryXp: r.mx ?? 0,
      masteryRank: r.mr ?? 1,
      dailyQuestDate: r.dqd,
      dailyQuests,
      catchUpCharges: r.cc ?? 0,
      achievements,
      unlockedSkills: r.sk ?? [],
      gold: typeof r.g === 'number' ? Math.max(0, Math.floor(r.g)) : 200,
      talentLevels: (() => {
        const base = createEmptyTalentLevels();
        if (Array.isArray(r.tl)) {
          TALENT_SLOTS.forEach((slot, idx) => {
            const v = Number(r.tl?.[idx]);
            if (Number.isFinite(v) && v >= 1) base[slot] = Math.min(10, Math.floor(v));
          });
        }
        return base;
      })(),
      elementalStones: (() => {
        const base = createEmptyElementalStones();
        if (r.es && typeof r.es === 'object') {
          for (const elKey of ALL_ELEMENTS) {
            const v = Number(r.es[elKey]);
            if (Number.isFinite(v) && v > 0) base[elKey] = Math.floor(v);
          }
        }
        return base;
      })(),
      equippedStones: (() => {
        const base = createEmptyEquippedStones();
        if (Array.isArray(r.eqs)) {
          TALENT_SLOTS.forEach((slot, idx) => {
            const elIdx = Number(r.eqs?.[idx]);
            if (Number.isInteger(elIdx) && elIdx >= 0 && ALL_ELEMENTS[elIdx]) {
              base[slot] = ALL_ELEMENTS[elIdx];
            }
          });
        }
        return base;
      })(),
      updatedAtMs: Number(r.u) || (Number(c.t) || Math.floor(Date.now() / 1000)) * 1000,
    },
  };
}

export { RUNE_SOCKETS };
