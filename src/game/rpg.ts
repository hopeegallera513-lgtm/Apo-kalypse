import { CLASSES, ELEMENT_ORDER, ELEMENTS, ElementType, Loadout, ServantClass, combineMods } from './loadout';
import {
  MAX_TALENT_LEVEL,
  TALENT_SLOTS,
  TalentSlot,
  clampTalentLevel,
  createEmptyElementalStones,
  createEmptyEquippedStones,
  createEmptyTalentLevels,
  getTalentUpgradeCost,
  pickRandomElementStone,
} from './talents';
import {
  ActiveRunBuff,
  FOUNTAIN_RUN_BUFF_MAP,
  FountainOfferResult,
  MAX_ACTIVE_RUN_BUFFS,
  MAX_STATUE_LEVEL,
  PlayZone,
  RUN_BUFF_DURATION_WAVES,
  RunBuffId,
  computeFountainBonuses,
  getCapMultiplier,
  getTotalFountainRanks,
  offerFountainShards,
} from './fountain';

export type StatKey = 'hp' | 'atk' | 'def' | 'hpPct' | 'atkPct' | 'defPct' | 'critRate' | 'critDmg' | 'er' | 'elemDmg';
export interface StatEntry { stat: StatKey; value: number }

/** Final combat stats (class + element + gear + fountain + mastery combined). */
export interface StatBlock {
  hp: number;
  atk: number;
  def: number;
  critRate: number; // 0..1
  critDmg: number; // bonus over 1x (0.5 = 1.5x on crit)
  er: number; // energy recharge multiplier (1 = 100%)
  elemDmg: number; // damage bonus (0.1 = +10%)
  moveSpeedMult: number;
  attackSpeedMult: number;
  damageTakenMult: number;
  maxStamina: number;
  staminaRegenMult: number;
  combatHpRegen: number;
  healingMult: number;
}

export type ArtifactSlot = 'flower' | 'feather' | 'sands' | 'goblet' | 'circlet';
export const ARTIFACT_SLOTS: ArtifactSlot[] = ['flower', 'feather', 'sands', 'goblet', 'circlet'];
export const SLOT_LABEL: Record<ArtifactSlot, string> = {
  flower: 'Flower of Life',
  feather: 'Plume of Death',
  sands: 'Sands of Eon',
  goblet: 'Goblet of Eonothem',
  circlet: 'Circlet of Logos',
};

export interface Weapon {
  kind: 'weapon';
  id: string;
  name: string;
  rarity: number;
  level: number;
  awakeningRank?: number; // 1..5
  baseAtk: number;
  atkGrowth: number;
  sub: StatEntry;
  desc: string;
}

export interface Artifact {
  kind: 'artifact';
  id: string;
  name: string;
  setId: string;
  slot: ArtifactSlot;
  rarity: number;
  level: number;
  main: StatEntry;
  mainGrowth: number;
  subs: StatEntry[];
  reforgeCount?: number;
  pityCounter?: number; // 0..5
}
export type Item = Weapon | Artifact;

export interface ArtifactSet {
  id: string;
  name: string;
  element?: ElementType;
  two: Partial<Record<StatKey, number>>;
  four: Partial<Record<StatKey, number>>;
  twoDesc: string;
  fourDesc: string;
  affinityDesc?: string;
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

export interface Materials {
  book: number;
  ore: number;
  aetherDust: number;
  reforgeCore: number;
  awakeningShard: number;
}

export const MATERIAL_INFO: Record<keyof Materials, { name: string; desc: string }> = {
  book: { name: "Wanderer's Tome", desc: 'Legacy tome material convertible or stored in your satchel.' },
  ore: { name: 'Enhancement Ore', desc: 'Paired with EXP at the Park Forge to reinforce weapons and artifacts.' },
  aetherDust: {
    name: 'Aether Dust',
    desc: 'Spent on Skill Tree nodes, Skill Rune empowerment, Dust Artifact reforging, and PvE Fountain Run Buffs.',
  },
  reforgeCore: { name: 'Reforge Core', desc: 'Earned from waves & bounties. Cuts Artifact reforge Dust cost to 8 with free Stat-Lock.' },
  awakeningShard: { name: 'Awakening Shard', desc: 'Forged into Weapons to elevate Awakening Rank (R1 → R5).' },
};

// ---- Skill Runes ----
export type RuneSocket = 'skill' | 'charge' | 'burst';

export interface SkillRuneDef {
  id: string;
  socket: RuneSocket;
  name: string;
  tier: 0 | 1 | 2 | 3; // corresponds to Fountain 'spc_rune_attune' rank required
  costDust: number;
  desc: string;
  dmgMult: number;
  cdMult: number;
  poiseMult: number;
  radiusMult: number;
  healRatioBonus: number;
  energyGainBonus: number;
}

export const SKILL_RUNES: SkillRuneDef[] = [
  // SKILL SOCKET
  {
    id: 'rune_sk_haste',
    socket: 'skill',
    name: 'Chrono Sigil',
    tier: 0,
    costDust: 0,
    desc: '-18% Skill Cooldown and +4 Bonus Burst Energy per cast.',
    dmgMult: 1.0,
    cdMult: 0.82,
    poiseMult: 1.0,
    radiusMult: 1.0,
    healRatioBonus: 0,
    energyGainBonus: 4,
  },
  {
    id: 'rune_sk_shatter',
    socket: 'skill',
    name: 'Ruinous Cleave',
    tier: 1,
    costDust: 25,
    desc: '+22% Skill Damage and +40% Poise Shred against Elites.',
    dmgMult: 1.22,
    cdMult: 1.0,
    poiseMult: 1.4,
    radiusMult: 1.0,
    healRatioBonus: 0,
    energyGainBonus: 0,
  },
  {
    id: 'rune_sk_siphon',
    socket: 'skill',
    name: 'Mending Gale',
    tier: 2,
    costDust: 45,
    desc: 'Skill casts restore 8% Max HP and widen AoE radius by +18%.',
    dmgMult: 1.08,
    cdMult: 0.94,
    poiseMult: 1.1,
    radiusMult: 1.18,
    healRatioBonus: 0.08,
    energyGainBonus: 2,
  },

  // CHARGE SOCKET
  {
    id: 'rune_ch_heavy',
    socket: 'charge',
    name: 'Colossus Edge',
    tier: 0,
    costDust: 0,
    desc: '+24% Charge Attack Damage and +35% Poise Break force.',
    dmgMult: 1.24,
    cdMult: 1.0,
    poiseMult: 1.35,
    radiusMult: 1.0,
    healRatioBonus: 0,
    energyGainBonus: 0,
  },
  {
    id: 'rune_ch_swift',
    socket: 'charge',
    name: 'Quick-Draw Focus',
    tier: 1,
    costDust: 25,
    desc: 'Reduces Charge hold time by 25% and refunds 8 Stamina on hit.',
    dmgMult: 1.08,
    cdMult: 0.75,
    poiseMult: 1.15,
    radiusMult: 1.0,
    healRatioBonus: 0,
    energyGainBonus: 5,
  },
  {
    id: 'rune_ch_vortex',
    socket: 'charge',
    name: 'Astral Surge',
    tier: 2,
    costDust: 45,
    desc: '+25% Charge Radius & +10 Bonus Burst Energy on Charge release.',
    dmgMult: 1.16,
    cdMult: 0.9,
    poiseMult: 1.25,
    radiusMult: 1.25,
    healRatioBonus: 0,
    energyGainBonus: 10,
  },

  // BURST SOCKET
  {
    id: 'rune_bu_nova',
    socket: 'burst',
    name: 'Supernova Seal',
    tier: 0,
    costDust: 0,
    desc: '+25% Elemental Burst Damage & +15% Blast Radius.',
    dmgMult: 1.25,
    cdMult: 1.0,
    poiseMult: 1.2,
    radiusMult: 1.15,
    healRatioBonus: 0,
    energyGainBonus: 0,
  },
  {
    id: 'rune_bu_sanctum',
    socket: 'burst',
    name: 'Sanctuary Anthem',
    tier: 1,
    costDust: 30,
    desc: 'Burst restores 20% Max HP and shreds +55% Boss Poise.',
    dmgMult: 1.1,
    cdMult: 1.0,
    poiseMult: 1.55,
    radiusMult: 1.1,
    healRatioBonus: 0.2,
    energyGainBonus: 0,
  },
  {
    id: 'rune_bu_apollo',
    socket: 'burst',
    name: 'Apo Sovereign Crest',
    tier: 3,
    costDust: 65,
    desc: '+42% Burst Damage, +30% Radius, and extends Overdrive Surge.',
    dmgMult: 1.42,
    cdMult: 1.0,
    poiseMult: 1.45,
    radiusMult: 1.3,
    healRatioBonus: 0.1,
    energyGainBonus: 15,
  },
];

export const SKILL_RUNE_MAP: Record<string, SkillRuneDef> = Object.fromEntries(
  SKILL_RUNES.map((r) => [r.id, r])
);

export interface BuildPreset {
  slotId: number; // 0 | 1 | 2
  name: string;
  servantClass: ServantClass;
  element: ElementType;
  weaponId: string | null;
  artifacts: Record<ArtifactSlot, string | null>;
  runes: Record<RuneSocket, string | null>;
}

export interface DailyQuestProgress {
  id: string;
  title: string;
  metric: 'kills' | 'waves' | 'dodges' | 'bounties' | 'fountain';
  target: number;
  progress: number;
  endowedStart?: number;
  rewardApoShards: number;
  rewardCores: number;
  rewardMasteryXp: number;
  claimed: boolean;
}

export type MilestoneMetric = 'kills' | 'highestWave' | 'bounties' | 'fountainRanks' | 'awakenMax' | 'dodges';

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  metric: MilestoneMetric;
  target: number;
  rewardRadiantShards: number;
  rewardAwakeningShards: number;
  rewardMasteryXp: number;
}

export interface MilestoneChainDef {
  chainId: string;
  trackName: string;
  metric: MilestoneMetric;
  tiers: AchievementDef[];
}

export const MILESTONE_CHAINS: MilestoneChainDef[] = [
  {
    chainId: 'chain_wave',
    trackName: 'Wave Vanguard',
    metric: 'highestWave',
    tiers: [
      { id: 'ms_wave_2', title: 'First Breach', desc: 'Clear Wave 2 in Kidapawan Streets.', metric: 'highestWave', target: 2, rewardRadiantShards: 1, rewardAwakeningShards: 1, rewardMasteryXp: 70 },
      { id: 'ach_first_blood', title: 'Plaza Defender', desc: 'Defeat the Wave 5 Quezon Blvd Warden.', metric: 'highestWave', target: 5, rewardRadiantShards: 1, rewardAwakeningShards: 2, rewardMasteryXp: 120 },
      { id: 'ach_wave10', title: 'Twilight Vanguard', desc: 'Survive through Wave 10 Combat Surge.', metric: 'highestWave', target: 10, rewardRadiantShards: 2, rewardAwakeningShards: 3, rewardMasteryXp: 240 },
      { id: 'ach_wave16', title: 'Apo Cataclysm Survivor', desc: 'Reach Wave 16+ endless Cataclysm.', metric: 'highestWave', target: 16, rewardRadiantShards: 4, rewardAwakeningShards: 5, rewardMasteryXp: 420 },
      { id: 'ms_wave_25', title: 'Eternal Sentinel', desc: 'Conquer Wave 25 Cataclysm.', metric: 'highestWave', target: 25, rewardRadiantShards: 6, rewardAwakeningShards: 6, rewardMasteryXp: 650 },
    ],
  },
  {
    chainId: 'chain_commissions',
    trackName: 'Commission Hunter',
    metric: 'bounties',
    tiers: [
      { id: 'ms_comm_1', title: 'First Contract', desc: 'Complete 1 Per-Wave Commission.', metric: 'bounties', target: 1, rewardRadiantShards: 1, rewardAwakeningShards: 1, rewardMasteryXp: 65 },
      { id: 'ach_bounty_5', title: 'District Warden', desc: 'Complete 5 Per-Wave Commissions.', metric: 'bounties', target: 5, rewardRadiantShards: 2, rewardAwakeningShards: 2, rewardMasteryXp: 180 },
      { id: 'ms_comm_12', title: 'Plaza Enforcer', desc: 'Complete 12 Per-Wave Commissions.', metric: 'bounties', target: 12, rewardRadiantShards: 3, rewardAwakeningShards: 3, rewardMasteryXp: 300 },
      { id: 'ms_comm_25', title: 'Sovereign Contractor', desc: 'Complete 25 Per-Wave Commissions.', metric: 'bounties', target: 25, rewardRadiantShards: 4, rewardAwakeningShards: 4, rewardMasteryXp: 480 },
    ],
  },
  {
    chainId: 'chain_kills',
    trackName: 'Street Reaper',
    metric: 'kills',
    tiers: [
      { id: 'ms_kill_25', title: 'Street Sweeper', desc: 'Purge 25 infected across Kidapawan.', metric: 'kills', target: 25, rewardRadiantShards: 1, rewardAwakeningShards: 1, rewardMasteryXp: 70 },
      { id: 'ms_kill_100', title: 'Dawn Purger', desc: 'Purge 100 infected across Kidapawan.', metric: 'kills', target: 100, rewardRadiantShards: 2, rewardAwakeningShards: 2, rewardMasteryXp: 150 },
      { id: 'ms_kill_300', title: 'Dusk Executioner', desc: 'Purge 300 infected across Kidapawan.', metric: 'kills', target: 300, rewardRadiantShards: 3, rewardAwakeningShards: 3, rewardMasteryXp: 280 },
      { id: 'ms_kill_750', title: 'Plague Bane', desc: 'Purge 750 infected across Kidapawan.', metric: 'kills', target: 750, rewardRadiantShards: 5, rewardAwakeningShards: 4, rewardMasteryXp: 450 },
    ],
  },
  {
    chainId: 'chain_dodges',
    trackName: 'Phantom Reflex',
    metric: 'dodges',
    tiers: [
      { id: 'ms_dodge_3', title: 'Quickstep Novice', desc: 'Trigger 3 Perfect Dashes in combat.', metric: 'dodges', target: 3, rewardRadiantShards: 1, rewardAwakeningShards: 1, rewardMasteryXp: 70 },
      { id: 'ms_dodge_12', title: 'Shadow Dancer', desc: 'Trigger 12 Perfect Dashes in combat.', metric: 'dodges', target: 12, rewardRadiantShards: 2, rewardAwakeningShards: 2, rewardMasteryXp: 160 },
      { id: 'ms_dodge_30', title: 'Time-Slip Master', desc: 'Trigger 30 Perfect Dashes in combat.', metric: 'dodges', target: 30, rewardRadiantShards: 3, rewardAwakeningShards: 3, rewardMasteryXp: 290 },
      { id: 'ms_dodge_60', title: 'Untouchable Legend', desc: 'Trigger 60 Perfect Dashes in combat.', metric: 'dodges', target: 60, rewardRadiantShards: 4, rewardAwakeningShards: 5, rewardMasteryXp: 450 },
    ],
  },
  {
    chainId: 'chain_fountain',
    trackName: 'Sanctuary Devotee',
    metric: 'fountainRanks',
    tiers: [
      { id: 'ms_fount_3', title: 'First Offering', desc: 'Reach 3 total Fountain Blessing ranks.', metric: 'fountainRanks', target: 3, rewardRadiantShards: 1, rewardAwakeningShards: 1, rewardMasteryXp: 75 },
      { id: 'ms_fount_8', title: 'Blessing Keeper', desc: 'Reach 8 total Fountain Blessing ranks.', metric: 'fountainRanks', target: 8, rewardRadiantShards: 2, rewardAwakeningShards: 2, rewardMasteryXp: 140 },
      { id: 'ach_fountain_15', title: 'Ascendant Devotee', desc: 'Reach 15 total Fountain Blessing ranks.', metric: 'fountainRanks', target: 15, rewardRadiantShards: 2, rewardAwakeningShards: 3, rewardMasteryXp: 220 },
      { id: 'ms_fount_28', title: 'Apo Shrine Exemplar', desc: 'Reach 28 total Fountain Blessing ranks.', metric: 'fountainRanks', target: 28, rewardRadiantShards: 4, rewardAwakeningShards: 4, rewardMasteryXp: 380 },
    ],
  },
  {
    chainId: 'chain_awaken',
    trackName: 'Relic Forgemaster',
    metric: 'awakenMax',
    tiers: [
      { id: 'ms_awaken_2', title: 'Tempered Edge', desc: 'Awaken any Servant weapon to Rank 2 (R2).', metric: 'awakenMax', target: 2, rewardRadiantShards: 1, rewardAwakeningShards: 1, rewardMasteryXp: 80 },
      { id: 'ms_awaken_3', title: 'Forged Resonance', desc: 'Awaken any Servant weapon to Rank 3 (R3).', metric: 'awakenMax', target: 3, rewardRadiantShards: 2, rewardAwakeningShards: 2, rewardMasteryXp: 150 },
      { id: 'ms_awaken_4', title: 'Mythic Infusion', desc: 'Awaken any Servant weapon to Rank 4 (R4).', metric: 'awakenMax', target: 4, rewardRadiantShards: 2, rewardAwakeningShards: 3, rewardMasteryXp: 230 },
      { id: 'ach_awaken_5', title: 'Sovereign Relic', desc: 'Awaken any Servant weapon to Rank 5 (R5).', metric: 'awakenMax', target: 5, rewardRadiantShards: 4, rewardAwakeningShards: 4, rewardMasteryXp: 340 },
    ],
  },
];

export const ACHIEVEMENTS: AchievementDef[] = MILESTONE_CHAINS.flatMap((c) => c.tiers);

export const DAILY_STREAK_KEY = '__dq_streak';
export const DAILY_CHEST2_KEY = '__dq_chest2';
export const DAILY_CHEST4_KEY = '__dq_chest4';

export const MASTERY_MAX_RANK = 50;
export const getMaxMasteryRank = (statueLevel?: number) => MASTERY_MAX_RANK * getCapMultiplier(statueLevel);
export const masteryXpForNext = (rank: number) => 80 + (rank - 1) * 35;

export function getMasteryBonuses(rank: number, statueLevel?: number): { atkPct: number; hpPct: number; expPct: number } {
  const maxRank = getMaxMasteryRank(statueLevel);
  const r = Math.max(0, Math.min(maxRank, rank - 1));
  return {
    atkPct: r * 0.015,
    hpPct: r * 0.015,
    expPct: r * 0.02,
  };
}

export function todayDateString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Generates 4 bite-sized Daily Quests with Endowed Progress head-starts on Patrol & Purge
 * so players immediately feel forward momentum (Endowed Progress + Zeigarnik Effect).
 */
export function generateDailyQuests(): DailyQuestProgress[] {
  return [
    {
      id: 'dq_commissions',
      title: 'Clear 4 Wave Commissions (+1 Daily Check-In)',
      metric: 'bounties',
      target: 4,
      progress: 1, // Endowed Progress head-start
      endowedStart: 1,
      rewardApoShards: 2,
      rewardCores: 2,
      rewardMasteryXp: 70,
      claimed: false,
    },
    {
      id: 'dq_kills',
      title: 'Purge 30 Infected (+5 Vanguard Head-Start)',
      metric: 'kills',
      target: 30,
      progress: 5, // Endowed Progress head-start
      endowedStart: 5,
      rewardApoShards: 2,
      rewardCores: 2,
      rewardMasteryXp: 55,
      claimed: false,
    },
    {
      id: 'dq_dodges',
      title: 'Trigger 3 Perfect Dashes in Combat',
      metric: 'dodges',
      target: 3,
      progress: 0,
      rewardApoShards: 2,
      rewardCores: 2,
      rewardMasteryXp: 60,
      claimed: false,
    },
    {
      id: 'dq_fountain',
      title: 'Offer 1 Blessing at the Park Fountain',
      metric: 'fountain',
      target: 1,
      progress: 0,
      rewardApoShards: 2,
      rewardCores: 2,
      rewardMasteryXp: 55,
      claimed: false,
    },
  ];
}

export interface RpgState {
  charLevel: number; // character level persisted & used for skill points
  bankedExp: number;
  apoShards: number;
  radiantShards: number;
  currentWave: number;
  highestWave: number;
  totalKills: number;
  bountiesCompleted: number;
  fountainRanks: Record<string, number>;
  fountainStatueLevel: number;
  fountainOfferingProgress: number;
  materials: Materials;
  weapons: Weapon[];
  artifacts: Artifact[];
  equippedWeapon: string | null;
  equippedArtifacts: Record<ArtifactSlot, string | null>;
  unlockedRunes: string[];
  runeRanks?: Record<string, number>;
  equippedRunes: Record<RuneSocket, string | null>;
  activeRunBuffs?: ActiveRunBuff[];
  presets: BuildPreset[];
  masteryXp: number;
  masteryRank: number;
  dailyQuestDate: string;
  dailyQuests: DailyQuestProgress[];
  catchUpCharges: number;
  achievements: Record<string, { progress: number; claimed: boolean }>;
  unlockedSkills?: string[];
  talentLevels: Record<TalentSlot, number>;
  elementalStones: Record<ElementType, number>;
  equippedStones: Record<TalentSlot, ElementType | null>;
  updatedAtMs: number;
}

export const MAX_CHAR_LEVEL = 20;
export const MAX_WEAPON_LEVEL = 20;
export const MAX_ARTIFACT_LEVEL = 12;
export const MAX_WEAPON_AWAKEN_RANK = 5;
export const getMaxCharLevel = (statueLevel?: number) => MAX_CHAR_LEVEL * getCapMultiplier(statueLevel);
export const getMaxWeaponAwakenRank = (statueLevel?: number) => MAX_WEAPON_AWAKEN_RANK * getCapMultiplier(statueLevel);
export const getMaxTalentLevel = (statueLevel?: number) => MAX_TALENT_LEVEL * getCapMultiplier(statueLevel);

const W = (id: string, name: string, rarity: number, baseAtk: number, atkGrowth: number, sub: StatEntry, desc: string): Weapon =>
  ({ kind: 'weapon', id, name, rarity, level: 1, awakeningRank: 1, baseAtk, atkGrowth, sub, desc });
const A = (id: string, name: string, setId: string, slot: ArtifactSlot, main: StatEntry, mainGrowth: number, subs: StatEntry[], rarity = 4): Artifact =>
  ({ kind: 'artifact', id, name, setId, slot, rarity, level: 0, main, mainGrowth, subs, reforgeCount: 0, pityCounter: 0 });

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
  const achState: Record<string, { progress: number; claimed: boolean }> = {};
  ACHIEVEMENTS.forEach((a) => {
    achState[a.id] = { progress: 0, claimed: false };
  });

  return {
    charLevel: 1,
    bankedExp: 0,
    apoShards: 2,
    radiantShards: 0,
    currentWave: 1,
    highestWave: 1,
    totalKills: 0,
    bountiesCompleted: 0,
    fountainRanks: {},
    fountainStatueLevel: 1,
    fountainOfferingProgress: 0,
    materials: { book: 8, ore: 16, aetherDust: 20, reforgeCore: 2, awakeningShard: 1 },
    weapons,
    artifacts,
    equippedWeapon: 'w_iron',
    equippedArtifacts: { flower: 'a_c_flower', feather: 'a_c_feather', sands: null, goblet: null, circlet: null },
    unlockedRunes: ['rune_sk_haste', 'rune_ch_heavy', 'rune_bu_nova'],
    runeRanks: { rune_sk_haste: 1, rune_ch_heavy: 1, rune_bu_nova: 1 },
    unlockedSkills: [],
    equippedRunes: { skill: null, charge: null, burst: null },
    talentLevels: createEmptyTalentLevels(),
    elementalStones: createEmptyElementalStones(),
    equippedStones: createEmptyEquippedStones(),
    activeRunBuffs: [],
    presets: [
      {
        slotId: 0,
        name: 'Vanguard Preset',
        servantClass: 'saber',
        element: 'pyro',
        weaponId: 'w_iron',
        artifacts: { flower: 'a_c_flower', feather: 'a_c_feather', sands: null, goblet: null, circlet: null },
        runes: { skill: 'rune_sk_haste', charge: 'rune_ch_heavy', burst: 'rune_bu_nova' },
      },
      {
        slotId: 1,
        name: 'Preset II',
        servantClass: 'archer',
        element: 'anemo',
        weaponId: 'w_bow',
        artifacts: { flower: 'a_c_flower', feather: 'a_c_feather', sands: null, goblet: 'a_v_goblet', circlet: null },
        runes: { skill: 'rune_sk_haste', charge: 'rune_ch_heavy', burst: 'rune_bu_nova' },
      },
      {
        slotId: 2,
        name: 'Preset III',
        servantClass: 'berserker',
        element: 'geo',
        weaponId: 'w_axe',
        artifacts: { flower: 'a_g_flower', feather: 'a_th_feather', sands: 'a_w_sands', goblet: null, circlet: 'a_w_circlet' },
        runes: { skill: 'rune_sk_haste', charge: 'rune_ch_heavy', burst: 'rune_bu_nova' },
      },
    ],
    masteryXp: 0,
    masteryRank: 1,
    dailyQuestDate: todayDateString(),
    dailyQuests: generateDailyQuests(),
    catchUpCharges: 0,
    achievements: achState,
    updatedAtMs: Date.now(),
  };
}

export const weaponAwakenMult = (w: Weapon) => 1 + ((w.awakeningRank ?? 1) - 1) * 0.14;
export const weaponAtk = (w: Weapon) => Math.round((w.baseAtk + w.atkGrowth * (w.level - 1)) * weaponAwakenMult(w));
export const weaponSub = (w: Weapon): StatEntry => ({
  stat: w.sub.stat,
  value: w.sub.value * (1 + 0.05 * (w.level - 1)) * (1 + ((w.awakeningRank ?? 1) - 1) * 0.1),
});
export const artifactMain = (a: Artifact): StatEntry => ({ stat: a.main.stat, value: a.main.value + a.mainGrowth * a.level });

export const charLevelCost = (lv: number) => lv + 1;
export const itemLevelCost = (i: Item) => (i.kind === 'weapon' ? i.level : Math.ceil((i.level + 1) / 2) + 1);
export const itemLevelExpCost = (i: Item) =>
  i.kind === 'weapon'
    ? Math.round(35 * Math.pow(1.16, Math.max(0, i.level - 1)))
    : Math.round(25 * Math.pow(1.18, Math.max(0, i.level)));
export const itemMaxLevel = (i: Item, statueLevel?: number) =>
  (i.kind === 'weapon' ? MAX_WEAPON_LEVEL : MAX_ARTIFACT_LEVEL) * getCapMultiplier(statueLevel);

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

export function sortArtifacts(artifacts: Artifact[]): Artifact[] {
  return [...artifacts].sort((a, b) => {
    if (b.rarity !== a.rarity) return b.rarity - a.rarity;
    if (b.level !== a.level) return b.level - a.level;
    const setCmp = a.setId.localeCompare(b.setId);
    if (setCmp !== 0) return setCmp;
    return a.slot.localeCompare(b.slot);
  });
}

/** Active set bonuses for the equipped artifacts. */
export function activeSetBonuses(rpg: RpgState, element: ElementType): Array<{ set: ArtifactSet; pieces: number; text: string[] }> {
  const { artifacts } = equippedItems(rpg);
  const counts: Record<string, number> = {};
  artifacts.forEach((a) => { counts[a.setId] = (counts[a.setId] ?? 0) + 1; });
  const out: Array<{ set: ArtifactSet; pieces: number; text: string[] }> = [];
  for (const [id, n] of Object.entries(counts)) {
    const set = ARTIFACT_SETS[id];
    if (!set) continue;
    const text: string[] = [];
    if (n >= 2) text.push(`2pc: ${set.twoDesc}`);
    if (n >= 4) text.push(`4pc: ${set.fourDesc}`);
    if (n >= 2 && set.element === element && set.affinityDesc) text.push(set.affinityDesc);
    out.push({ set, pieces: n, text });
  }
  return out;
}

export interface SkillNodeDef {
  id: string;
  branch: 'Melee' | 'Ranged' | 'Mage';
  label: string;
  tier: 1 | 2 | 3 | 4;
  keystone: boolean;
  bonusText: string;
}

export const SKILL_TREE_NODES: SkillNodeDef[] = [
  { id: 'm1', branch: 'Melee', label: 'Power Strike', tier: 1, keystone: false, bonusText: '+6% ATK' },
  { id: 'm2', branch: 'Melee', label: 'Cleave', tier: 2, keystone: false, bonusText: '+8% HP' },
  { id: 'm3', branch: 'Melee', label: 'Whirlwind', tier: 3, keystone: false, bonusText: '+6% Crit Rate' },
  { id: 'm4', branch: 'Melee', label: 'Keystone: Overpower', tier: 4, keystone: true, bonusText: '+15% ATK, +25% Crit DMG' },
  { id: 'r1', branch: 'Ranged', label: 'Steady Aim', tier: 1, keystone: false, bonusText: '+5% Crit Rate' },
  { id: 'r2', branch: 'Ranged', label: 'Rapid Fire', tier: 2, keystone: false, bonusText: '+8% Attack Speed' },
  { id: 'r3', branch: 'Ranged', label: 'Eagle Eye', tier: 3, keystone: false, bonusText: '+15% Crit DMG' },
  { id: 'r4', branch: 'Ranged', label: 'Keystone: Barrage', tier: 4, keystone: true, bonusText: '+12% ATK, +10% Move Speed' },
  { id: 'g1', branch: 'Mage', label: 'Arcane Bolt', tier: 1, keystone: false, bonusText: '+8% Elem DMG' },
  { id: 'g2', branch: 'Mage', label: 'Mana Flow', tier: 2, keystone: false, bonusText: '+12% Energy Recharge' },
  { id: 'g3', branch: 'Mage', label: 'Spellweave', tier: 3, keystone: false, bonusText: '+10% Elem DMG' },
  { id: 'g4', branch: 'Mage', label: 'Keystone: Archmage', tier: 4, keystone: true, bonusText: '+18% Elem DMG, +15% ER' },
];

export const SKILL_NODE_DUST_COST = 100;

export function getSkillNodeDustCost(skillId: string): number {
  const node = SKILL_TREE_NODES.find((n) => n.id === skillId);
  if (!node) return SKILL_NODE_DUST_COST;
  if (node.tier === 1) return 40;
  if (node.tier === 2) return 60;
  return SKILL_NODE_DUST_COST;
}

export function getSkillNodeMaxLevel(skillId: string): number {
  const node = SKILL_TREE_NODES.find((n) => n.id === skillId);
  return node && node.tier >= 2 ? 3 : 1;
}

export function getSkillNodeLevel(rpg: RpgState, skillId: string): number {
  const unlocked = rpg.unlockedSkills ?? [];
  let level = 0;
  for (let i = 0; i < unlocked.length; i++) {
    if (unlocked[i] === skillId) level++;
  }
  return level;
}

export function getAvailableSkillPoints(rpg: RpgState): number {
  const unlockedCount = rpg.unlockedSkills?.length ?? 0;
  const totalEarned = Math.max(1, rpg.charLevel + Math.floor(rpg.masteryRank / 2));
  return Math.max(0, totalEarned - unlockedCount);
}

export function hasSkillBranchPrereq(rpg: RpgState, skillId: string): boolean {
  const unlocked = rpg.unlockedSkills ?? [];
  const node = SKILL_TREE_NODES.find((n) => n.id === skillId);
  if (!node) return false;
  if (node.tier === 1) return true;
  const prevNode = SKILL_TREE_NODES.find((n) => n.branch === node.branch && n.tier === node.tier - 1);
  return prevNode ? unlocked.includes(prevNode.id) : false;
}

export function canUnlockSkill(rpg: RpgState, skillId: string): boolean {
  if (getSkillNodeLevel(rpg, skillId) >= getSkillNodeMaxLevel(skillId)) return false;
  if (getAvailableSkillPoints(rpg) <= 0) return false;
  if (rpg.materials.aetherDust < getSkillNodeDustCost(skillId)) return false;
  return hasSkillBranchPrereq(rpg, skillId);
}

export function unlockSkillNode(rpg: RpgState, skillId: string): RpgState | null {
  if (!canUnlockSkill(rpg, skillId)) return null;
  const unlocked = rpg.unlockedSkills ?? [];
  const dustCost = getSkillNodeDustCost(skillId);
  return {
    ...rpg,
    materials: {
      ...rpg.materials,
      aetherDust: rpg.materials.aetherDust - dustCost,
    },
    unlockedSkills: [...unlocked, skillId],
    updatedAtMs: Date.now(),
  };
}

export interface PvERunBuffMods {
  skillBurstDmgMult: number;
  normalChargeDmgMult: number;
  hpPctBonus: number;
  defPctBonus: number;
  erBonus: number;
  moveSpeedBonus: number;
  attackSpeedBonus: number;
  staminaCostMult: number;
  expMult: number;
  dustDropMult: number;
}

const NEUTRAL_RUN_BUFF_MODS: PvERunBuffMods = {
  skillBurstDmgMult: 1,
  normalChargeDmgMult: 1,
  hpPctBonus: 0,
  defPctBonus: 0,
  erBonus: 0,
  moveSpeedBonus: 0,
  attackSpeedBonus: 0,
  staminaCostMult: 1,
  expMult: 1,
  dustDropMult: 1,
};

/**
 * Resolves active Fountain Run Buff modifiers strictly for PvE Combat Zone ('combat_zone').
 * Always returns neutral modifiers in Park Lobby and PvP Arena to preserve 1v1 PvP balance.
 */
export function getActivePvERunBuffMods(rpg: RpgState, activeZone: PlayZone): PvERunBuffMods {
  if (activeZone !== 'combat_zone') return NEUTRAL_RUN_BUFF_MODS;
  const active = rpg.activeRunBuffs ?? [];
  if (active.length === 0) return NEUTRAL_RUN_BUFF_MODS;

  let skillBurstDmgMult = 1;
  let normalChargeDmgMult = 1;
  let hpPctBonus = 0;
  let defPctBonus = 0;
  let erBonus = 0;
  let moveSpeedBonus = 0;
  let attackSpeedBonus = 0;
  let staminaCostMult = 1;
  let expMult = 1;
  let dustDropMult = 1;

  for (const entry of active) {
    if (entry.wavesRemaining <= 0) continue;
    switch (entry.id) {
      case 'ember_surge':
        skillBurstDmgMult += 0.12;
        break;
      case 'vanguard_edge':
        normalChargeDmgMult += 0.18;
        break;
      case 'aegis_ward':
        hpPctBonus += 0.15;
        defPctBonus += 0.1;
        break;
      case 'zephyr_cadence':
        erBonus += 0.1;
        moveSpeedBonus += 0.08;
        break;
      case 'quicksilver_tonic':
        staminaCostMult *= 0.75;
        attackSpeedBonus += 0.15;
        break;
      case 'fortunes_dew':
        expMult += 0.25;
        dustDropMult += 0.2;
        break;
    }
  }

  return {
    skillBurstDmgMult,
    normalChargeDmgMult,
    hpPctBonus,
    defPctBonus,
    erBonus,
    moveSpeedBonus,
    attackSpeedBonus,
    staminaCostMult,
    expMult,
    dustDropMult,
  };
}

export function computeStats(rpg: RpgState, loadout: Loadout, activeZone: PlayZone = 'park_lobby'): StatBlock {
  const mods = combineMods(loadout);
  const cls = CLASSES[loadout.servantClass];
  const fountain = computeFountainBonuses(rpg.fountainRanks, rpg.fountainStatueLevel);
  const mastery = getMasteryBonuses(rpg.masteryRank, rpg.fountainStatueLevel);
  const unlockedSkills = new Set(rpg.unlockedSkills ?? []);
  const runBuffs = getActivePvERunBuffMods(rpg, activeZone);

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

  // Apply unlocked Skill Tree bonuses
  if (unlockedSkills.has('m1')) add.atkPct += 0.06;
  if (unlockedSkills.has('m2')) add.hpPct += 0.08;
  if (unlockedSkills.has('m3')) add.critRate += 0.06;
  if (unlockedSkills.has('m4')) { add.atkPct += 0.15; add.critDmg += 0.25; }
  if (unlockedSkills.has('r1')) add.critRate += 0.05;
  if (unlockedSkills.has('r3')) add.critDmg += 0.15;
  if (unlockedSkills.has('r4')) add.atkPct += 0.12;
  if (unlockedSkills.has('g1')) add.elemDmg += 0.08;
  if (unlockedSkills.has('g2')) add.er += 0.12;
  if (unlockedSkills.has('g3')) add.elemDmg += 0.10;
  if (unlockedSkills.has('g4')) { add.elemDmg += 0.18; add.er += 0.15; }

  const skillAttackSpeedBonus = unlockedSkills.has('r2') ? 0.08 : 0;
  const skillMoveSpeedBonus = unlockedSkills.has('r4') ? 0.10 : 0;

  const baseHp = 100 + fountain.hpFlat;
  const baseAtk = 20;
  const baseDef = 10 + fountain.defFlat;
  const classCritDmg = cls.critMult ? cls.critMult - 1.5 : 0;

  return {
    hp: Math.round((baseHp + add.hp) * (1 + add.hpPct + mastery.hpPct + runBuffs.hpPctBonus) * mods.hp),
    atk: Math.round((baseAtk + add.atk) * (1 + add.atkPct + mastery.atkPct) * mods.damage * fountain.atkMult * 10) / 10,
    def: Math.round((baseDef + add.def) * (1 + add.defPct + runBuffs.defPctBonus)),
    critRate: Math.min(1, 0.05 + add.critRate + (cls.critChance ?? 0) + fountain.critRateBonus),
    critDmg: 0.5 + add.critDmg + classCritDmg + fountain.critDmgBonus,
    er: 1 + add.er + runBuffs.erBonus,
    elemDmg: add.elemDmg,
    moveSpeedMult: fountain.moveSpeedMult + skillMoveSpeedBonus + runBuffs.moveSpeedBonus,
    attackSpeedMult: Math.max(0.45, (fountain.attackSpeedMult + skillAttackSpeedBonus) / (1 + runBuffs.attackSpeedBonus)),
    damageTakenMult: fountain.damageTakenMult,
    maxStamina: 100 + fountain.maxStaminaBonus,
    staminaRegenMult: fountain.staminaRegenMult,
    combatHpRegen: fountain.combatHpRegen,
    healingMult: fountain.healingMult,
  };
}

// ---- Pure state transitions ----
export function levelUpCharacter(rpg: RpgState): RpgState | null {
  const cost = charLevelCost(rpg.charLevel);
  if (rpg.charLevel >= getMaxCharLevel(rpg.fountainStatueLevel) || rpg.materials.book < cost) return null;
  return { ...rpg, charLevel: rpg.charLevel + 1, materials: { ...rpg.materials, book: rpg.materials.book - cost }, updatedAtMs: Date.now() };
}

export function levelUpItem(rpg: RpgState, id: string, activeZone: PlayZone = 'park_lobby'): RpgState | null {
  if (activeZone !== 'park_lobby') return null;
  const item = [...rpg.weapons, ...rpg.artifacts].find((i) => i.id === id);
  if (!item || item.level >= itemMaxLevel(item, rpg.fountainStatueLevel)) return null;
  const oreCost = itemLevelCost(item);
  const expCost = itemLevelExpCost(item);
  if (rpg.materials.ore < oreCost || rpg.bankedExp < expCost) return null;
  const materials = { ...rpg.materials, ore: rpg.materials.ore - oreCost };
  const bankedExp = rpg.bankedExp - expCost;
  return item.kind === 'weapon'
    ? { ...rpg, bankedExp, materials, weapons: rpg.weapons.map((w) => (w.id === id ? { ...w, level: w.level + 1 } : w)), updatedAtMs: Date.now() }
    : { ...rpg, bankedExp, materials, artifacts: rpg.artifacts.map((a) => (a.id === id ? { ...a, level: a.level + 1 } : a)), updatedAtMs: Date.now() };
}

export function equipItem(rpg: RpgState, id: string): RpgState {
  const w = rpg.weapons.find((x) => x.id === id);
  if (w) return { ...rpg, equippedWeapon: w.id, updatedAtMs: Date.now() };
  const a = rpg.artifacts.find((x) => x.id === id);
  if (a) return { ...rpg, equippedArtifacts: { ...rpg.equippedArtifacts, [a.slot]: a.id }, updatedAtMs: Date.now() };
  return rpg;
}

export function unequipItem(rpg: RpgState, id: string): RpgState {
  if (rpg.equippedWeapon === id) return { ...rpg, equippedWeapon: null, updatedAtMs: Date.now() };
  const a = rpg.artifacts.find((x) => x.id === id);
  if (a && rpg.equippedArtifacts[a.slot] === id) return { ...rpg, equippedArtifacts: { ...rpg.equippedArtifacts, [a.slot]: null }, updatedAtMs: Date.now() };
  return rpg;
}

export const isEquipped = (rpg: RpgState, id: string) =>
  rpg.equippedWeapon === id || Object.values(rpg.equippedArtifacts).includes(id);

// ---- Forge Operations (Lobby-guarded) ----
export function salvageArtifact(rpg: RpgState, id: string, activeZone: PlayZone = 'park_lobby'): RpgState | null {
  if (activeZone !== 'park_lobby' || isEquipped(rpg, id)) return null;
  const art = rpg.artifacts.find((a) => a.id === id);
  if (!art) return null;
  const dustGain = 4 + art.rarity * 4 + art.level * 2;
  const coreGain = art.rarity >= 4 ? 1 : 0;
  return {
    ...rpg,
    artifacts: rpg.artifacts.filter((a) => a.id !== id),
    materials: {
      ...rpg.materials,
      aetherDust: rpg.materials.aetherDust + dustGain,
      reforgeCore: rpg.materials.reforgeCore + coreGain,
    },
    updatedAtMs: Date.now(),
  };
}

export function bulkSalvageByRarity(rpg: RpgState, maxRarity: number, activeZone: PlayZone = 'park_lobby'): { next: RpgState; count: number; dust: number } {
  if (activeZone !== 'park_lobby') return { next: rpg, count: 0, dust: 0 };
  let count = 0;
  let dust = 0;
  let cores = 0;
  const kept: Artifact[] = [];
  for (const a of rpg.artifacts) {
    if (!isEquipped(rpg, a.id) && a.rarity <= maxRarity) {
      count++;
      dust += 4 + a.rarity * 4 + a.level * 2;
      if (a.rarity >= 4) cores++;
    } else {
      kept.push(a);
    }
  }
  if (count === 0) return { next: rpg, count: 0, dust: 0 };
  return {
    next: {
      ...rpg,
      artifacts: kept,
      materials: {
        ...rpg.materials,
        aetherDust: rpg.materials.aetherDust + dust,
        reforgeCore: rpg.materials.reforgeCore + cores,
      },
      updatedAtMs: Date.now(),
    },
    count,
    dust,
  };
}

const SUB_POOL: Array<{ stat: StatKey; min: number; max: number }> = [
  { stat: 'critRate', min: 0.025, max: 0.055 },
  { stat: 'critDmg', min: 0.05, max: 0.11 },
  { stat: 'atkPct', min: 0.035, max: 0.08 },
  { stat: 'hpPct', min: 0.04, max: 0.09 },
  { stat: 'er', min: 0.04, max: 0.09 },
  { stat: 'elemDmg', min: 0.035, max: 0.075 },
];

export const DUST_REFORGE_COST = 45;
export const DUST_REFORGE_LOCKED_COST = 65;

export function getDustReforgeCost(lockedSubIndex: number | null): number {
  return lockedSubIndex !== null ? DUST_REFORGE_LOCKED_COST : DUST_REFORGE_COST;
}

export function reforgeArtifact(
  rpg: RpgState,
  artifactId: string,
  lockedSubIndex: number | null,
  activeZone: PlayZone = 'park_lobby',
  rnd: () => number = Math.random,
  mode: 'core' | 'dust' = 'core'
): RpgState | null {
  if (activeZone !== 'park_lobby') return null;
  const art = rpg.artifacts.find((a) => a.id === artifactId);
  if (!art) return null;

  const hasValidLock = lockedSubIndex !== null && Boolean(art.subs[lockedSubIndex]);
  const dustCost = mode === 'dust' ? getDustReforgeCost(hasValidLock ? lockedSubIndex : null) : 8;
  const coreCost = mode === 'core' ? 1 : 0;

  if (rpg.materials.reforgeCore < coreCost || rpg.materials.aetherDust < dustCost) return null;

  const nextPity = (art.pityCounter ?? 0) + 1;
  const isPityMax = nextPity >= 5;
  const subCount = Math.max(2, Math.min(3, art.rarity - 1));
  const newSubs: StatEntry[] = [];

  for (let i = 0; i < subCount; i++) {
    if (lockedSubIndex === i && art.subs[i]) {
      newSubs.push({ ...art.subs[i] });
      continue;
    }
    const tpl = SUB_POOL[Math.floor(rnd() * SUB_POOL.length)];
    const val = isPityMax ? tpl.max : tpl.min + rnd() * (tpl.max - tpl.min);
    newSubs.push({ stat: tpl.stat, value: Number(val.toFixed(3)) });
  }

  return {
    ...rpg,
    materials: {
      ...rpg.materials,
      reforgeCore: rpg.materials.reforgeCore - coreCost,
      aetherDust: rpg.materials.aetherDust - dustCost,
    },
    artifacts: rpg.artifacts.map((a) =>
      a.id === artifactId
        ? {
            ...a,
            subs: newSubs,
            reforgeCount: (a.reforgeCount ?? 0) + 1,
            pityCounter: isPityMax ? 0 : nextPity,
          }
        : a
    ),
    updatedAtMs: Date.now(),
  };
}

export function awakenWeapon(rpg: RpgState, weaponId: string, activeZone: PlayZone = 'park_lobby'): RpgState | null {
  if (activeZone !== 'park_lobby') return null;
  const w = rpg.weapons.find((x) => x.id === weaponId);
  if (!w) return null;
  const rank = w.awakeningRank ?? 1;
  if (rank >= getMaxWeaponAwakenRank(rpg.fountainStatueLevel)) return null;
  const shardCost = rank;
  const oreCost = rank * 4;
  if (rpg.materials.awakeningShard < shardCost || rpg.materials.ore < oreCost) return null;

  const updated = rpg.weapons.map((item) =>
    item.id === weaponId ? { ...item, awakeningRank: rank + 1 } : item
  );
  const maxAwaken = Math.max(...updated.map((x) => x.awakeningRank ?? 1));
  let next: RpgState = {
    ...rpg,
    weapons: updated,
    materials: {
      ...rpg.materials,
      awakeningShard: rpg.materials.awakeningShard - shardCost,
      ore: rpg.materials.ore - oreCost,
    },
    updatedAtMs: Date.now(),
  };
  next = updateAchievementProgress(next, 'awakenMax', maxAwaken, true);
  return next;
}

// ---- Skill Runes, Empowerment Ranks & Build Presets ----
export const MAX_RUNE_RANK = 5;
export const getMaxRuneRank = (statueLevel?: number) => MAX_RUNE_RANK * getCapMultiplier(statueLevel);
export const RUNE_EMPOWER_COSTS: readonly number[] = [60, 110, 180, 280];

export function getRuneRank(rpg: RpgState, runeId: string): number {
  if (!rpg.unlockedRunes.includes(runeId)) return 0;
  const raw = rpg.runeRanks?.[runeId];
  const maxRank = getMaxRuneRank(rpg.fountainStatueLevel);
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(1, Math.min(maxRank, Math.floor(raw)))
    : 1;
}

export function getRuneEmpowerCost(currentRank: number, statueLevel?: number): number | null {
  const maxRank = getMaxRuneRank(statueLevel);
  if (currentRank < 1 || currentRank >= maxRank) return null;
  if (currentRank <= RUNE_EMPOWER_COSTS.length) {
    return RUNE_EMPOWER_COSTS[currentRank - 1] ?? null;
  }
  return Math.round(280 * Math.pow(1.42, currentRank - RUNE_EMPOWER_COSTS.length));
}

export function getScaledRuneStats(
  def: SkillRuneDef,
  rank: number,
  activeZone: PlayZone = 'park_lobby',
  statueLevel?: number
): {
  dmgMult: number;
  cdMult: number;
  poiseMult: number;
  radiusMult: number;
  healRatioBonus: number;
  energyGainBonus: number;
  effectiveRank: number;
} {
  // Clamp Rune empowerment to baseline Rank 1 in 1v1 PvP Arena for strict PvP balance parity
  const maxRank = getMaxRuneRank(statueLevel);
  const effectiveRank =
    activeZone === 'pvp_arena'
      ? 1
      : Math.max(1, Math.min(maxRank, Math.floor(rank || 1)));
  const potencyMult = 1 + (effectiveRank - 1) * 0.06;

  return {
    dmgMult: def.dmgMult > 1 ? 1 + (def.dmgMult - 1) * potencyMult : def.dmgMult,
    cdMult: def.cdMult < 1 ? Math.max(0.68, 1 - (1 - def.cdMult) * potencyMult) : def.cdMult,
    poiseMult: def.poiseMult > 1 ? 1 + (def.poiseMult - 1) * potencyMult : def.poiseMult,
    radiusMult: def.radiusMult > 1 ? 1 + (def.radiusMult - 1) * potencyMult : def.radiusMult,
    healRatioBonus: def.healRatioBonus > 0 ? Number((def.healRatioBonus * potencyMult).toFixed(4)) : 0,
    energyGainBonus: def.energyGainBonus > 0 ? Number((def.energyGainBonus * potencyMult).toFixed(2)) : 0,
    effectiveRank,
  };
}

export function unlockAndEquipRune(rpg: RpgState, runeId: string, activeZone: PlayZone = 'park_lobby'): RpgState | null {
  if (activeZone !== 'park_lobby') return null;
  const def = SKILL_RUNE_MAP[runeId];
  if (!def) return null;
  const bonuses = computeFountainBonuses(rpg.fountainRanks, rpg.fountainStatueLevel);
  if (def.tier > bonuses.runeTierUnlocked) return null;

  const alreadyUnlocked = rpg.unlockedRunes.includes(runeId);
  if (!alreadyUnlocked && rpg.materials.aetherDust < def.costDust) return null;

  const maxRank = getMaxRuneRank(rpg.fountainStatueLevel);
  const prevRank = rpg.runeRanks?.[runeId];
  const nextRuneRanks: Record<string, number> = {
    ...(rpg.runeRanks ?? {}),
    [runeId]: typeof prevRank === 'number' && Number.isFinite(prevRank) ? Math.max(1, Math.min(maxRank, Math.floor(prevRank))) : 1,
  };

  return {
    ...rpg,
    materials: alreadyUnlocked
      ? rpg.materials
      : { ...rpg.materials, aetherDust: rpg.materials.aetherDust - def.costDust },
    unlockedRunes: alreadyUnlocked ? rpg.unlockedRunes : [...rpg.unlockedRunes, runeId],
    runeRanks: nextRuneRanks,
    equippedRunes: { ...rpg.equippedRunes, [def.socket]: runeId },
    updatedAtMs: Date.now(),
  };
}

export function empowerRune(rpg: RpgState, runeId: string, activeZone: PlayZone = 'park_lobby'): RpgState | null {
  if (activeZone !== 'park_lobby') return null;
  if (!rpg.unlockedRunes.includes(runeId)) return null;
  const curRank = getRuneRank(rpg, runeId);
  const cost = getRuneEmpowerCost(curRank, rpg.fountainStatueLevel);
  if (cost === null || rpg.materials.aetherDust < cost) return null;

  return {
    ...rpg,
    materials: {
      ...rpg.materials,
      aetherDust: rpg.materials.aetherDust - cost,
    },
    runeRanks: {
      ...(rpg.runeRanks ?? {}),
      [runeId]: curRank + 1,
    },
    updatedAtMs: Date.now(),
  };
}

// ---- Fountain Run Buff Transitions (PvE Combat Zone Only) ----
export function purchaseFountainRunBuff(
  rpg: RpgState,
  buffId: RunBuffId,
  activeZone: PlayZone = 'park_lobby'
): { ok: true; next: RpgState; refreshed: boolean } | { ok: false; reason: string } {
  if (activeZone !== 'park_lobby') {
    return { ok: false, reason: 'Return to the Kidapawan Park Fountain to imbue Run Buffs.' };
  }
  const def = FOUNTAIN_RUN_BUFF_MAP[buffId];
  if (!def) {
    return { ok: false, reason: 'Unknown Fountain draught.' };
  }
  const current = rpg.activeRunBuffs ?? [];
  const existingIdx = current.findIndex((b) => b.id === buffId);
  if (existingIdx === -1 && current.length >= MAX_ACTIVE_RUN_BUFFS) {
    return {
      ok: false,
      reason: `Max ${MAX_ACTIVE_RUN_BUFFS} Run Buffs active. Refresh an active buff or clear waves first.`,
    };
  }
  if (rpg.materials.aetherDust < def.costDust) {
    return {
      ok: false,
      reason: `Need ${def.costDust - rpg.materials.aetherDust} more Aether Dust.`,
    };
  }

  const refreshed = existingIdx >= 0;
  const nextBuffs: ActiveRunBuff[] = refreshed
    ? current.map((b) => (b.id === buffId ? { ...b, wavesRemaining: RUN_BUFF_DURATION_WAVES, extendsUsed: 0 } : b))
    : [...current, { id: buffId, wavesRemaining: RUN_BUFF_DURATION_WAVES, extendsUsed: 0 }];

  return {
    ok: true,
    refreshed,
    next: {
      ...rpg,
      materials: {
        ...rpg.materials,
        aetherDust: rpg.materials.aetherDust - def.costDust,
      },
      activeRunBuffs: nextBuffs,
      updatedAtMs: Date.now(),
    },
  };
}

export function extendRunBuffWave(
  rpg: RpgState,
  buffId: RunBuffId,
  activeZone: PlayZone = 'park_lobby'
): { ok: true; next: RpgState } | { ok: false; reason: string } {
  if (activeZone !== 'park_lobby') {
    return { ok: false, reason: 'Return to the Kidapawan Park Fountain to extend Run Buffs.' };
  }
  const current = rpg.activeRunBuffs ?? [];
  const entry = current.find((b) => b.id === buffId);
  if (!entry) {
    return { ok: false, reason: 'Run Buff is not active.' };
  }
  const extendsUsed = entry.extendsUsed ?? 0;
  if (extendsUsed >= 4) {
    return { ok: false, reason: 'Max wave extensions (4 times) reached.' };
  }
  if (rpg.radiantShards < 2) {
    return { ok: false, reason: 'Need 2 Radiant Shards to extend wave.' };
  }

  const nextBuffs = current.map((b) =>
    b.id === buffId
      ? { ...b, wavesRemaining: b.wavesRemaining + 1, extendsUsed: extendsUsed + 1 }
      : b
  );

  return {
    ok: true,
    next: {
      ...rpg,
      radiantShards: rpg.radiantShards - 2,
      activeRunBuffs: nextBuffs,
      updatedAtMs: Date.now(),
    },
  };
}

export function tickRunBuffsOnWaveClear(rpg: RpgState): RpgState {
  const current = rpg.activeRunBuffs ?? [];
  if (current.length === 0) return rpg;
  const nextBuffs = current
    .map((b) => ({ ...b, wavesRemaining: b.wavesRemaining - 1 }))
    .filter((b) => b.wavesRemaining > 0);
  return {
    ...rpg,
    activeRunBuffs: nextBuffs,
  };
}

// ---- Daily Quests, Bonus Chests, Milestone Chains & Mastery ----
export function addMasteryXp(rpg: RpgState, xpGain: number): RpgState {
  if (xpGain <= 0) return rpg;
  let xp = rpg.masteryXp + xpGain;
  let rank = rpg.masteryRank;
  const maxMastery = getMaxMasteryRank(rpg.fountainStatueLevel);
  while (rank < maxMastery && xp >= masteryXpForNext(rank)) {
    xp -= masteryXpForNext(rank);
    rank++;
  }
  return { ...rpg, masteryXp: xp, masteryRank: rank, updatedAtMs: Date.now() };
}

export function getDailyStreak(rpg: RpgState): number {
  return Math.max(1, rpg.achievements[DAILY_STREAK_KEY]?.progress ?? 1);
}

export function refreshDailyQuestsIfNeeded(rpg: RpgState): RpgState {
  const today = todayDateString();
  if (rpg.dailyQuestDate === today) return rpg;
  const prevIncomplete = rpg.dailyQuests.filter((q) => !q.claimed).length;
  const prevCompleted = rpg.dailyQuests.filter((q) => q.progress >= q.target).length;
  const prevStreak = getDailyStreak(rpg);
  const nextStreak = prevCompleted > 0 ? Math.min(30, prevStreak + 1) : 1;

  const nextAch = {
    ...rpg.achievements,
    [DAILY_STREAK_KEY]: { progress: nextStreak, claimed: false },
    [DAILY_CHEST2_KEY]: { progress: 0, claimed: false },
    [DAILY_CHEST4_KEY]: { progress: 0, claimed: false },
  };

  return {
    ...rpg,
    dailyQuestDate: today,
    dailyQuests: generateDailyQuests(),
    catchUpCharges: Math.min(3, rpg.catchUpCharges + (prevIncomplete > 0 ? 1 : 0)),
    achievements: nextAch,
    updatedAtMs: Date.now(),
  };
}

export function updateAchievementProgress(
  rpg: RpgState,
  metric: AchievementDef['metric'],
  value: number,
  absolute = false
): RpgState {
  const nextAch = { ...rpg.achievements };
  for (const def of ACHIEVEMENTS) {
    if (def.metric !== metric) continue;
    const prev = nextAch[def.id] ?? { progress: 0, claimed: false };
    nextAch[def.id] = {
      ...prev,
      progress: absolute ? Math.max(prev.progress, value) : prev.progress + value,
    };
  }
  return { ...rpg, achievements: nextAch };
}

export function recordQuestProgress(
  rpg: RpgState,
  metric: DailyQuestProgress['metric'],
  delta: number
): RpgState {
  let next = refreshDailyQuestsIfNeeded(rpg);
  next = {
    ...next,
    dailyQuests: next.dailyQuests.map((q) =>
      q.metric === metric ? { ...q, progress: Math.min(q.target, q.progress + delta) } : q
    ),
    updatedAtMs: Date.now(),
  };
  return next;
}

export function claimAllDailyQuests(rpg: RpgState): { next: RpgState; claimedCount: number; catchUpUsed: number } {
  let apo = 0;
  let cores = 0;
  let mxp = 0;
  let claimedCount = 0;
  let catchUpCharges = rpg.catchUpCharges;
  let catchUpUsed = 0;

  const updated = rpg.dailyQuests.map((q) => {
    if (!q.claimed && q.progress >= q.target) {
      claimedCount++;
      const hasCatchUp = catchUpCharges > 0;
      if (hasCatchUp) {
        catchUpCharges--;
        catchUpUsed++;
      }
      apo += q.rewardApoShards + (hasCatchUp ? 1 : 0);
      cores += q.rewardCores;
      mxp += q.rewardMasteryXp * (hasCatchUp ? 2 : 1);
      return { ...q, claimed: true };
    }
    return q;
  });
  if (claimedCount === 0) return { next: rpg, claimedCount: 0, catchUpUsed: 0 };
  let next: RpgState = {
    ...rpg,
    apoShards: rpg.apoShards + apo,
    catchUpCharges,
    materials: { ...rpg.materials, reforgeCore: rpg.materials.reforgeCore + cores },
    dailyQuests: updated,
  };
  next = addMasteryXp(next, mxp);
  return { next, claimedCount, catchUpUsed };
}

/**
 * Variable Ratio Mystery Cache (Skinner variable-reward dopamine trigger)
 * used by Apex Wave Commissions and the 4/4 Daily Grand Cache.
 */
export function rollMysteryCache(
  rpg: RpgState,
  sourceTitle: string,
  rnd: () => number = Math.random
): { next: RpgState; rewardLabel: string; toast: LootToastItem } {
  const roll = rnd();
  if (roll < 0.22) {
    // 22%: Bonus 4★ or 5★ Artifact Drop!
    const rarity = rnd() < 0.35 ? 5 : 4;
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
    ];
    const artName = `${ARTIFACT_SETS[setId].name} ${SLOT_LABEL[slot].split(' ')[0]}`;
    const art = A(
      `a_cache_${Date.now()}_${nextToastId++}_${Math.floor(rnd() * 1e6)}`,
      artName,
      setId,
      slot,
      mains[slot],
      mains[slot].stat === 'hp' ? 7 : mains[slot].stat === 'atk' ? 1.4 : 0.014,
      subs,
      rarity
    );
    return {
      next: { ...rpg, artifacts: [...rpg.artifacts, art], updatedAtMs: Date.now() },
      rewardLabel: `${'★'.repeat(rarity)} ${artName}`,
      toast: { id: nextToastId++, name: artName, rarity, subtitle: `${sourceTitle} · Rare Relic Jackpot` },
    };
  }
  if (roll < 0.56) {
    // 34%: Jackpot Shard Surge
    return {
      next: {
        ...rpg,
        apoShards: rpg.apoShards + 2,
        materials: { ...rpg.materials, reforgeCore: rpg.materials.reforgeCore + 1 },
        updatedAtMs: Date.now(),
      },
      rewardLabel: '+2 Apo Shards & +1 Reforge Core',
      toast: {
        id: nextToastId++,
        name: 'Shard Jackpot Cache',
        rarity: 5,
        subtitle: `${sourceTitle} · +2 Apo Shards & +1 Core`,
      },
    };
  }
  // 44%: Forge Supply Surge
  return {
    next: {
      ...rpg,
      materials: {
        ...rpg.materials,
        ore: rpg.materials.ore + 12,
        aetherDust: rpg.materials.aetherDust + 20,
      },
      updatedAtMs: Date.now(),
    },
    rewardLabel: '+12 Ore & +20 Aether Dust',
    toast: {
      id: nextToastId++,
      name: 'Forge Supply Cache',
      rarity: 4,
      subtitle: `${sourceTitle} · +12 Ore & +20 Dust`,
    },
  };
}

export function isDailyChestClaimed(rpg: RpgState, tier: 2 | 4): boolean {
  const key = tier === 2 ? DAILY_CHEST2_KEY : DAILY_CHEST4_KEY;
  return Boolean(rpg.achievements[key]?.claimed);
}

export function claimDailyChest(
  rpg: RpgState,
  tier: 2 | 4
): { next: RpgState; ok: boolean; toast?: LootToastItem } {
  const completedCount = rpg.dailyQuests.filter((q) => q.progress >= q.target).length;
  if (completedCount < tier || isDailyChestClaimed(rpg, tier)) {
    return { next: rpg, ok: false };
  }
  const key = tier === 2 ? DAILY_CHEST2_KEY : DAILY_CHEST4_KEY;
  if (tier === 2) {
    let next: RpgState = {
      ...rpg,
      apoShards: rpg.apoShards + 2,
      materials: { ...rpg.materials, reforgeCore: rpg.materials.reforgeCore + 2 },
      achievements: { ...rpg.achievements, [key]: { progress: 2, claimed: true } },
    };
    next = addMasteryXp(next, 65);
    return {
      next,
      ok: true,
      toast: {
        id: nextToastId++,
        name: 'Halfway Supply Chest',
        rarity: 4,
        subtitle: '+2 Apo Shards · +2 Cores · +65 MXP',
      },
    };
  }

  let next: RpgState = {
    ...rpg,
    radiantShards: rpg.radiantShards + 1,
    materials: { ...rpg.materials, awakeningShard: rpg.materials.awakeningShard + 1 },
    achievements: { ...rpg.achievements, [key]: { progress: 4, claimed: true } },
  };
  next = addMasteryXp(next, 120);
  const rolled = rollMysteryCache(next, '4/4 Grand Vanguard Cache');
  return { next: rolled.next, ok: true, toast: rolled.toast };
}

export function claimAchievement(rpg: RpgState, achId: string): RpgState | null {
  const def = ACHIEVEMENTS.find((a) => a.id === achId);
  const st = rpg.achievements[achId];
  if (!def || !st || st.claimed || st.progress < def.target) return null;
  let next: RpgState = {
    ...rpg,
    radiantShards: rpg.radiantShards + def.rewardRadiantShards,
    materials: {
      ...rpg.materials,
      awakeningShard: rpg.materials.awakeningShard + def.rewardAwakeningShards,
    },
    achievements: { ...rpg.achievements, [achId]: { ...st, claimed: true } },
  };
  next = addMasteryXp(next, def.rewardMasteryXp);
  return next;
}

export interface MilestoneTrackView {
  chain: MilestoneChainDef;
  tierIndex: number; // 0-based active tier
  totalTiers: number;
  currentTier: AchievementDef;
  progress: number;
  ready: boolean;
  allClaimed: boolean;
  pct: number;
}

export function getActiveMilestoneTrackViews(rpg: RpgState): MilestoneTrackView[] {
  const views = MILESTONE_CHAINS.map((chain) => {
    let activeIdx = chain.tiers.findIndex((t) => !rpg.achievements[t.id]?.claimed);
    const allClaimed = activeIdx === -1;
    if (allClaimed) activeIdx = chain.tiers.length - 1;
    const currentTier = chain.tiers[activeIdx];
    const progress = rpg.achievements[currentTier.id]?.progress ?? 0;
    const ready = !allClaimed && progress >= currentTier.target;
    const pct = allClaimed ? 100 : Math.min(100, Math.round((progress / Math.max(1, currentTier.target)) * 100));
    return {
      chain,
      tierIndex: activeIdx,
      totalTiers: chain.tiers.length,
      currentTier,
      progress,
      ready,
      allClaimed,
      pct,
    };
  });

  // Goal-Gradient Sorting: Ready first -> Closest to completion % -> Already maxed
  return views.sort((a, b) => {
    if (a.ready !== b.ready) return a.ready ? -1 : 1;
    if (a.allClaimed !== b.allClaimed) return a.allClaimed ? 1 : -1;
    return b.pct - a.pct;
  });
}

export function claimAllReadyMilestones(rpg: RpgState): { next: RpgState; claimedCount: number } {
  let cur = rpg;
  let claimedCount = 0;
  // Loop so cascading already-earned tiers in a chain can also be claimed if desired, or claim current ready tier per pass
  let progressMade = true;
  while (progressMade) {
    progressMade = false;
    for (const view of getActiveMilestoneTrackViews(cur)) {
      if (view.ready) {
        const res = claimAchievement(cur, view.currentTier.id);
        if (res) {
          cur = res;
          claimedCount++;
          progressMade = true;
        }
      }
    }
  }
  return { next: cur, claimedCount };
}

// ---- Loot Drops ----
export interface LootToastItem {
  id: number;
  name: string;
  rarity: number;
  subtitle: string;
}

let nextToastId = 1;

export function allocToastId(): number {
  return nextToastId++;
}

/** Zombie & Boss kill loot: materials, 3-4* street drops, and guaranteed 4-5* Boss drops. */
export function rollKillLoot(
  rpg: RpgState,
  isBoss = false,
  isElite = false,
  rnd: () => number = Math.random,
  activeZone: PlayZone = 'combat_zone'
): { next: RpgState; toast: LootToastItem | null } {
  let next = rpg;
  let toast: LootToastItem | null = null;
  const dustMult = getActivePvERunBuffMods(rpg, activeZone).dustDropMult;

  if (isBoss) {
    const stoneEl = pickRandomElementStone(rnd);
    const prevCount = rpg.elementalStones?.[stoneEl] ?? 0;
    const nextStoneCount = prevCount + 1;
    const bossExpGain = 120;
    const bossDustGain = Math.ceil(12 * dustMult);
    next = {
      ...next,
      bankedExp: (next.bankedExp ?? 0) + bossExpGain,
      elementalStones: {
        ...createEmptyElementalStones(),
        ...(next.elementalStones ?? {}),
        [stoneEl]: nextStoneCount,
      },
      materials: {
        ...next.materials,
        book: next.materials.book + 4,
        ore: next.materials.ore + 6,
        aetherDust: next.materials.aetherDust + bossDustGain,
        awakeningShard: next.materials.awakeningShard + 1,
        reforgeCore: next.materials.reforgeCore + 1,
      },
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
      `a_boss_${Date.now()}_${nextToastId++}_${Math.floor(rnd() * 1e6)}`,
      artName,
      setId,
      slot,
      mains[slot],
      mains[slot].stat === 'hp' ? 7 : mains[slot].stat === 'atk' ? 1.4 : 0.014,
      subs,
      rarity
    );
    next = { ...next, artifacts: [...next.artifacts, art], updatedAtMs: Date.now() };
    toast = {
      id: nextToastId++,
      name: `${ELEMENTS[stoneEl].name} Elemental Stone`,
      rarity: 5,
      subtitle: `Owned ×${nextStoneCount} · +${bossExpGain} EXP · +${bossDustGain} Dust · ${artName}`,
    };
    return { next, toast };
  }

  const oreChance = isElite ? 0.75 : 0.34;
  const dustChance = Math.min(0.95, (isElite ? 0.6 : 0.25) * dustMult);
  const artChance = isElite ? 0.2 : 0.03;
  const killExp = isElite ? 20 : 6;
  next = { ...next, bankedExp: (next.bankedExp ?? 0) + killExp };

  if (rnd() < oreChance) next = { ...next, materials: { ...next.materials, ore: next.materials.ore + (isElite ? 2 : 1) } };
  if (rnd() < dustChance) {
    const baseDust = isElite ? 5 : 2;
    const dustGain = dustMult > 1 ? Math.ceil(baseDust * dustMult) : baseDust;
    next = { ...next, materials: { ...next.materials, aetherDust: next.materials.aetherDust + dustGain } };
  }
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
      `a_drop_${Date.now()}_${nextToastId++}_${Math.floor(rnd() * 1e6)}`,
      artName,
      setId,
      slot,
      mains[slot],
      mains[slot].stat === 'hp' ? 5.5 : mains[slot].stat === 'atk' ? 1.1 : 0.011,
      [{ stat: 'critDmg', value: rarity === 4 ? 0.06 : 0.04 }],
      rarity
    );
    next = { ...next, artifacts: [...next.artifacts, art], updatedAtMs: Date.now() };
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
    updatedAtMs: Date.now(),
  };
}

export interface SavedProfile {
  version: 1;
  rpg: RpgState;
  bestScore: number;
  bestWave: number;
  currentWave?: number;
  shakeStrength: number;
  reducedMotion: boolean;
  bloomStrength: number;
  bloomRadius: number;
  safeZoneThirdPerson?: boolean;
}

const SAVE_STORAGE_KEY = 'apokalypse_save_v1';

export function mergeRpgWithDefaults(partial?: Partial<RpgState>): RpgState {
  const init = createInitialRpg();
  if (!partial) return init;
  const existingWIds = new Set((partial.weapons ?? []).map((w) => w.id));
  const mergedWeapons = [
    ...(partial.weapons ?? []).map((w) => ({ ...w, awakeningRank: w.awakeningRank ?? 1 })),
    ...init.weapons.filter((w) => !existingWIds.has(w.id)),
  ];
  const mergedAch = { ...init.achievements, ...(partial.achievements ?? {}) };
  const defaultDailyMap = new Map(init.dailyQuests.map((q) => [q.id, q]));
  const hasNewDailies =
    Array.isArray(partial.dailyQuests) && partial.dailyQuests.some((q) => q.id === 'dq_commissions');
  const migratedDailies = hasNewDailies
    ? (partial.dailyQuests as DailyQuestProgress[]).map((q) => {
        const def = defaultDailyMap.get(q.id);
        return def ? { ...q, rewardApoShards: def.rewardApoShards } : q;
      })
    : init.dailyQuests.map((q) => {
        const legacy = (partial.dailyQuests ?? []).find((old) => old.metric === q.metric);
        return legacy
          ? {
              ...q,
              progress: Math.min(q.target, Math.max(q.progress, legacy.progress)),
              claimed: Boolean(legacy.claimed),
            }
          : q;
      });

  const rawRanks = { ...(partial.fountainRanks ?? {}) };
  const embeddedLevel = typeof rawRanks.__statueLevel === 'number' ? rawRanks.__statueLevel : undefined;
  const embeddedProgress = typeof rawRanks.__offeringProgress === 'number' ? rawRanks.__offeringProgress : undefined;
  delete rawRanks.__statueLevel;
  delete rawRanks.__offeringProgress;

  const resolvedStatueLv =
    typeof partial.fountainStatueLevel === 'number'
      ? Math.max(1, Math.min(MAX_STATUE_LEVEL, Math.floor(partial.fountainStatueLevel)))
      : typeof embeddedLevel === 'number'
      ? Math.max(1, Math.min(MAX_STATUE_LEVEL, Math.floor(embeddedLevel)))
      : 1;
  const resolvedOfferingProgress =
    typeof partial.fountainOfferingProgress === 'number'
      ? Math.max(0, Math.floor(partial.fountainOfferingProgress))
      : typeof embeddedProgress === 'number'
      ? Math.max(0, Math.floor(embeddedProgress))
      : 0;

  const resolvedCharLevel =
    typeof partial.charLevel === 'number' && Number.isFinite(partial.charLevel)
      ? Math.max(1, Math.min(getMaxCharLevel(resolvedStatueLv), Math.floor(partial.charLevel)))
      : init.charLevel;
  const resolvedCurrentWave =
    typeof partial.currentWave === 'number' && Number.isFinite(partial.currentWave)
      ? Math.max(1, Math.floor(partial.currentWave))
      : init.currentWave;
  const resolvedUnlockedSkills = Array.isArray(partial.unlockedSkills)
    ? Array.from(new Set(partial.unlockedSkills.filter((id): id is string => typeof id === 'string')))
    : init.unlockedSkills;
  const resolvedUnlockedRunes = Array.isArray(partial.unlockedRunes)
    ? Array.from(new Set([...init.unlockedRunes, ...partial.unlockedRunes.filter((id): id is string => typeof id === 'string')]))
    : init.unlockedRunes;

  const rawRuneRanks = partial.runeRanks && typeof partial.runeRanks === 'object' ? partial.runeRanks : {};
  const resolvedRuneRanks: Record<string, number> = {};
  const maxRuneRankResolved = getMaxRuneRank(resolvedStatueLv);
  for (const rId of resolvedUnlockedRunes) {
    const rawRank = (rawRuneRanks as Record<string, unknown>)[rId];
    resolvedRuneRanks[rId] =
      typeof rawRank === 'number' && Number.isFinite(rawRank)
        ? Math.max(1, Math.min(maxRuneRankResolved, Math.floor(rawRank)))
        : 1;
  }

  const resolvedRunBuffs: ActiveRunBuff[] = Array.isArray(partial.activeRunBuffs)
    ? partial.activeRunBuffs
        .filter(
          (b): b is ActiveRunBuff =>
            Boolean(b) &&
            typeof b === 'object' &&
            typeof b.id === 'string' &&
            b.id in FOUNTAIN_RUN_BUFF_MAP &&
            typeof b.wavesRemaining === 'number' &&
            Number.isFinite(b.wavesRemaining) &&
            b.wavesRemaining > 0
        )
        .map((b) => ({ id: b.id, wavesRemaining: Math.min(RUN_BUFF_DURATION_WAVES, Math.floor(b.wavesRemaining)) }))
        .slice(0, MAX_ACTIVE_RUN_BUFFS)
    : [];

  const resolvedTalentLevels = createEmptyTalentLevels();
  const maxTalentLvResolved = getMaxTalentLevel(resolvedStatueLv);
  if (partial.talentLevels && typeof partial.talentLevels === 'object') {
    for (const s of TALENT_SLOTS) {
      const val = (partial.talentLevels as Record<string, unknown>)[s];
      if (typeof val === 'number') resolvedTalentLevels[s] = clampTalentLevel(val, maxTalentLvResolved);
    }
  }
  const resolvedElementalStones = createEmptyElementalStones();
  if (partial.elementalStones && typeof partial.elementalStones === 'object') {
    for (const el of ELEMENT_ORDER) {
      const val = (partial.elementalStones as Record<string, unknown>)[el];
      if (typeof val === 'number' && Number.isFinite(val)) {
        resolvedElementalStones[el] = Math.max(0, Math.floor(val));
      }
    }
  }
  const resolvedEquippedStones = createEmptyEquippedStones();
  if (partial.equippedStones && typeof partial.equippedStones === 'object') {
    for (const s of TALENT_SLOTS) {
      const raw = (partial.equippedStones as Record<string, unknown>)[s];
      if (typeof raw === 'string' && ELEMENT_ORDER.includes(raw as ElementType)) {
        resolvedEquippedStones[s] = raw as ElementType;
      }
    }
  }

  let merged = refreshDailyQuestsIfNeeded({
    ...init,
    ...partial,
    charLevel: resolvedCharLevel,
    currentWave: resolvedCurrentWave,
    talentLevels: resolvedTalentLevels,
    elementalStones: resolvedElementalStones,
    equippedStones: resolvedEquippedStones,
    materials: { ...init.materials, ...(partial.materials ?? {}) },
    fountainRanks: rawRanks,
    fountainStatueLevel: resolvedStatueLv,
    fountainOfferingProgress: resolvedStatueLv >= MAX_STATUE_LEVEL ? 0 : resolvedOfferingProgress,
    weapons: mergedWeapons,
    artifacts: Array.isArray(partial.artifacts) ? partial.artifacts : init.artifacts,
    equippedArtifacts: { ...init.equippedArtifacts, ...(partial.equippedArtifacts ?? {}) },
    unlockedRunes: resolvedUnlockedRunes,
    runeRanks: resolvedRuneRanks,
    unlockedSkills: resolvedUnlockedSkills,
    equippedRunes: partial.equippedRunes
      ? { skill: partial.equippedRunes.skill ?? null, charge: partial.equippedRunes.charge ?? null, burst: partial.equippedRunes.burst ?? null }
      : init.equippedRunes,
    activeRunBuffs: resolvedRunBuffs,
    presets: Array.isArray(partial.presets) && partial.presets.length > 0 ? partial.presets : init.presets,
    dailyQuests: migratedDailies,
    achievements: mergedAch,
  });

  // Backfill lifetime stats across multi-tier Milestone Chains so Endowed Progress carries over
  const totalFountain =
    getTotalFountainRanks(merged.fountainRanks) + Math.max(0, (merged.fountainStatueLevel ?? 1) - 1) * 2;
  const maxAwaken = Math.max(1, ...merged.weapons.map((w) => w.awakeningRank ?? 1));
  merged = updateAchievementProgress(merged, 'highestWave', merged.highestWave, true);
  merged = updateAchievementProgress(merged, 'bounties', merged.bountiesCompleted, true);
  merged = updateAchievementProgress(merged, 'kills', merged.totalKills, true);
  merged = updateAchievementProgress(merged, 'fountainRanks', totalFountain, true);
  merged = updateAchievementProgress(merged, 'awakenMax', maxAwaken, true);
  return merged;
}

export function offerStatueShards(
  rpg: RpgState,
  amount: 1 | 'all',
  activeZone: PlayZone = 'park_lobby'
): { next: RpgState; result: FountainOfferResult } {
  const result = offerFountainShards({
    activeZone,
    apoShards: rpg.apoShards,
    statueLevel: rpg.fountainStatueLevel ?? 1,
    offeringProgress: rpg.fountainOfferingProgress ?? 0,
    amount,
  });
  if (!result.ok) {
    return { next: rpg, result };
  }

  let next: RpgState = {
    ...rpg,
    apoShards: result.nextApoShards,
    radiantShards: rpg.radiantShards + result.rewardRadiant,
    fountainStatueLevel: result.nextStatueLevel,
    fountainOfferingProgress: result.nextOfferingProgress,
    materials: {
      ...rpg.materials,
      reforgeCore: rpg.materials.reforgeCore + result.rewardReforgeCores,
      awakeningShard: rpg.materials.awakeningShard + result.rewardAwakeningShards,
    },
    updatedAtMs: Date.now(),
  };

  if (result.rewardMasteryXp > 0) {
    next = addMasteryXp(next, result.rewardMasteryXp);
  }
  const totalFountain =
    getTotalFountainRanks(next.fountainRanks) + Math.max(0, next.fountainStatueLevel - 1) * 2;
  next = updateAchievementProgress(next, 'fountainRanks', totalFountain, true);
  next = recordQuestProgress(next, 'fountain', result.shardsSpent);

  return { next, result };
}

export function loadSavedProfile(): SavedProfile {
  const fallback: SavedProfile = {
    version: 1,
    rpg: createInitialRpg(),
    bestScore: 0,
    bestWave: 1,
    currentWave: 1,
    shakeStrength: 1,
    reducedMotion: false,
    bloomStrength: 0.85,
    bloomRadius: 1.2,
    safeZoneThirdPerson: true,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedProfile>;
    if (!parsed || typeof parsed !== 'object' || !parsed.rpg) return fallback;
    const mergedRpg = mergeRpgWithDefaults(parsed.rpg);
    const currentWave =
      typeof parsed.currentWave === 'number' && Number.isFinite(parsed.currentWave)
        ? Math.max(1, Math.floor(parsed.currentWave))
        : mergedRpg.currentWave;
    mergedRpg.currentWave = currentWave;
    return {
      version: 1,
      rpg: mergedRpg,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 1,
      currentWave,
      shakeStrength: typeof parsed.shakeStrength === 'number' ? Math.max(0, Math.min(1, parsed.shakeStrength)) : 1,
      reducedMotion: Boolean(parsed.reducedMotion),
      bloomStrength: typeof parsed.bloomStrength === 'number' ? Math.max(0, Math.min(2, parsed.bloomStrength)) : 0.85,
      bloomRadius: typeof parsed.bloomRadius === 'number' ? Math.max(0.1, Math.min(2, parsed.bloomRadius)) : 1.2,
      safeZoneThirdPerson: typeof parsed.safeZoneThirdPerson === 'boolean' ? parsed.safeZoneThirdPerson : true,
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
    currentWave: 1,
    shakeStrength: 1,
    reducedMotion: false,
    bloomStrength: 0.85,
    bloomRadius: 1.2,
    safeZoneThirdPerson: true,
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

// ---- Combat Talents (Lv. 1–10; Lv. 1–20 when Fountain maxed) & Per-Skill Elemental Stones ----
export function getTalentLevel(rpg: RpgState, slot: TalentSlot): number {
  return clampTalentLevel(rpg.talentLevels?.[slot] ?? 1, getMaxTalentLevel(rpg.fountainStatueLevel));
}

export function levelUpTalent(rpg: RpgState, slot: TalentSlot): RpgState | null {
  const maxLv = getMaxTalentLevel(rpg.fountainStatueLevel);
  const curLv = getTalentLevel(rpg, slot);
  if (curLv >= maxLv) return null;
  const cost = getTalentUpgradeCost(curLv, maxLv);
  if (!cost) return null;
  const curExp = rpg.bankedExp ?? 0;
  const curDust = rpg.materials?.aetherDust ?? 0;
  const curShards = rpg.apoShards ?? 0;
  if (curExp < cost.exp || curDust < cost.dust || curShards < cost.shards) return null;
  return {
    ...rpg,
    bankedExp: curExp - cost.exp,
    materials: {
      ...rpg.materials,
      aetherDust: curDust - cost.dust,
    },
    apoShards: curShards - cost.shards,
    talentLevels: {
      ...createEmptyTalentLevels(),
      ...(rpg.talentLevels ?? {}),
      [slot]: curLv + 1,
    },
    updatedAtMs: Date.now(),
  };
}

export function getEquippedStoneCount(rpg: RpgState, element: ElementType): number {
  const eq = rpg.equippedStones;
  if (!eq) return 0;
  let count = 0;
  for (const s of TALENT_SLOTS) {
    if (eq[s] === element) count++;
  }
  return count;
}

export function getAvailableStoneCount(rpg: RpgState, element: ElementType): number {
  const owned = Math.max(0, Math.floor(rpg.elementalStones?.[element] ?? 0));
  return Math.max(0, owned - getEquippedStoneCount(rpg, element));
}

export function equipElementalStone(
  rpg: RpgState,
  slot: TalentSlot,
  element: ElementType | null
): RpgState | null {
  const curEq = rpg.equippedStones?.[slot] ?? null;
  if (curEq === element) return rpg;
  if (element !== null) {
    const avail = getAvailableStoneCount(rpg, element);
    if (avail <= 0) return null;
  }
  return {
    ...rpg,
    equippedStones: {
      ...createEmptyEquippedStones(),
      ...(rpg.equippedStones ?? {}),
      [slot]: element,
    },
    updatedAtMs: Date.now(),
  };
}

export function grantRandomElementalStone(
  rpg: RpgState,
  rnd: () => number = Math.random
): { next: RpgState; element: ElementType; count: number } {
  const element = pickRandomElementStone(rnd);
  const count = Math.max(0, Math.floor(rpg.elementalStones?.[element] ?? 0)) + 1;
  return {
    next: {
      ...rpg,
      elementalStones: {
        ...createEmptyElementalStones(),
        ...(rpg.elementalStones ?? {}),
        [element]: count,
      },
      updatedAtMs: Date.now(),
    },
    element,
    count,
  };
}

