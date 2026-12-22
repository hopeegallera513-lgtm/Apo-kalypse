export type PlayZone = 'park_lobby' | 'combat_zone' | 'pvp_arena';

export type FountainCategory = 'offense' | 'defense' | 'survival' | 'special';

export const MAX_STATUE_LEVEL = 30;

export interface FountainUpgradeDef {
  id: string;
  category: FountainCategory;
  name: string;
  description: string;
  maxRank: number;
  baseExpCost: number;
  expGrowth: number;
  radiantStartRank?: number;
  perRankSummary: (rank: number) => string;
}

export const FOUNTAIN_CATEGORY_META: Record<
  FountainCategory,
  { label: string; subtitle: string; accent: string }
> = {
  offense: {
    label: 'Offense',
    subtitle: 'Weapon power, critical strikes, and attack cadence',
    accent: '#c2410c',
  },
  defense: {
    label: 'Defense',
    subtitle: 'Vitality reserves, armor plating, and damage mitigation',
    accent: '#0284c7',
  },
  survival: {
    label: 'Survival',
    subtitle: 'Mobility, stamina capacity, and combat recovery',
    accent: '#059669',
  },
  special: {
    label: 'Special Arts',
    subtitle: 'Unlock tactical combat arts, Poise finishers, and Rune sockets',
    accent: '#7c3aed',
  },
};

export const FOUNTAIN_UPGRADES: FountainUpgradeDef[] = [
  // OFFENSE
  {
    id: 'off_might',
    category: 'offense',
    name: 'Weapon Might',
    description: 'Infuses your Servant weapon with Apo energy for higher strike damage.',
    maxRank: 10,
    baseExpCost: 42,
    expGrowth: 1.24,
    perRankSummary: (r) => `+${r * 8}% Attack & Weapon Damage`,
  },
  {
    id: 'off_crit_rate',
    category: 'offense',
    name: 'Keen Edge',
    description: 'Sharpens precision to land critical hits more consistently.',
    maxRank: 8,
    baseExpCost: 50,
    expGrowth: 1.26,
    perRankSummary: (r) => `+${(r * 3).toFixed(1)}% Critical Hit Chance`,
  },
  {
    id: 'off_crit_dmg',
    category: 'offense',
    name: 'Executioner Verdict',
    description: 'Amplifies critical strike multipliers against tough elites.',
    maxRank: 8,
    baseExpCost: 55,
    expGrowth: 1.26,
    perRankSummary: (r) => `+${r * 16}% Critical Damage`,
  },
  {
    id: 'off_speed',
    category: 'offense',
    name: 'Swift Cadence',
    description: 'Shortens attack recovery for faster combo chains.',
    maxRank: 6,
    baseExpCost: 60,
    expGrowth: 1.28,
    perRankSummary: (r) => `+${r * 5}% Attack Speed`,
  },

  // DEFENSE
  {
    id: 'def_hp',
    category: 'defense',
    name: 'Vitality Well',
    description: 'Expands your Servant life pool with Fountain spring blessings.',
    maxRank: 10,
    baseExpCost: 38,
    expGrowth: 1.22,
    perRankSummary: (r) => `+${r * 20} Maximum HP`,
  },
  {
    id: 'def_resist',
    category: 'defense',
    name: 'Dusk Aegis',
    description: 'Reduces all incoming zombie and hazard damage.',
    maxRank: 8,
    baseExpCost: 58,
    expGrowth: 1.27,
    perRankSummary: (r) => `-${r * 3.5}% Damage Taken`,
  },
  {
    id: 'def_armor',
    category: 'defense',
    name: 'Iron Guard',
    description: 'Reinforces armor DEF against heavy husk slams and boss hits.',
    maxRank: 8,
    baseExpCost: 48,
    expGrowth: 1.24,
    perRankSummary: (r) => `+${r * 8} Defense`,
  },

  // SURVIVAL
  {
    id: 'sur_move',
    category: 'survival',
    name: 'Windstep Stride',
    description: 'Increases sprint, kiting, and traversal speed across Kidapawan.',
    maxRank: 6,
    baseExpCost: 50,
    expGrowth: 1.25,
    perRankSummary: (r) => `+${r * 4}% Movement Speed`,
  },
  {
    id: 'sur_stamina',
    category: 'survival',
    name: 'Endurance Spring',
    description: 'Increases Stamina pool and speeds up recovery after dodges.',
    maxRank: 6,
    baseExpCost: 53,
    expGrowth: 1.25,
    perRankSummary: (r) => `+${r * 12} Max Stamina · +${r * 10}% Regen`,
  },
  {
    id: 'sur_regen',
    category: 'survival',
    name: 'Sanctuary Pulse',
    description: 'Passively regenerates HP even while battling inside the Combat Zone.',
    maxRank: 6,
    baseExpCost: 62,
    expGrowth: 1.28,
    perRankSummary: (r) => `+${(r * 1.0).toFixed(1)} HP/sec Combat Regen`,
  },
  {
    id: 'sur_heal',
    category: 'survival',
    name: 'Mending Grace',
    description: 'Boosts healing from medkits, class skills, and kill siphons.',
    maxRank: 6,
    baseExpCost: 53,
    expGrowth: 1.25,
    perRankSummary: (r) => `+${r * 14}% Healing Effectiveness`,
  },

  // SPECIAL ABILITIES (Unlock R1 early with EXP; pinnacle ranks use Radiant Shards earned from Statue)
  {
    id: 'spc_perfect_dodge',
    category: 'special',
    name: 'Twilight Reflex',
    description:
      'Unlocks & empowers Perfect Dodge Slow-Mo Counter: dodging near enemy strikes dilates time, refunds Stamina, and primes a lethal Counter.',
    maxRank: 4,
    baseExpCost: 84,
    expGrowth: 1.38,
    radiantStartRank: 3,
    perRankSummary: (r) =>
      r === 0
        ? 'Locked — Empower R1 to unlock Counter Strike'
        : `Counter DMG ${160 + r * 35}% · +${20 + r * 5} Stamina Refund`,
  },
  {
    id: 'spc_poise_breaker',
    category: 'special',
    name: 'Poise Shatter Arts',
    description:
      'Unlocks Execution Finishers on Poise-Broken enemies and multiplies stagger damage against Elites and Bosses.',
    maxRank: 4,
    baseExpCost: 90,
    expGrowth: 1.38,
    radiantStartRank: 3,
    perRankSummary: (r) =>
      r === 0
        ? 'Locked — Empower R1 to unlock Break Finishers'
        : `+${25 + r * 15}% Poise Shred · +${45 + r * 20}% Break Finisher DMG`,
  },
  {
    id: 'spc_overdrive',
    category: 'special',
    name: 'Overdrive Resonance',
    description:
      'Harmonizes with your 7-Sigil Overdrive (10s: +60% Atk Spd, +10% Move Spd, +40% CDR, Full Burst) by amplifying Burst Energy gain.',
    maxRank: 4,
    baseExpCost: 102,
    expGrowth: 1.4,
    radiantStartRank: 3,
    perRankSummary: (r) =>
      r === 0
        ? '7 Sigils trigger 10s Overdrive — empower for bonus Burst Energy gain'
        : `+${r * 15}% Burst Energy from Skills & Charged Attacks`,
  },
  {
    id: 'spc_rune_attune',
    category: 'special',
    name: 'Rune Attunement',
    description:
      'Awakens your Skill Rune sockets and unlocks higher-tier Skill, Charge, and Burst runes earlier.',
    maxRank: 3,
    baseExpCost: 96,
    expGrowth: 1.45,
    radiantStartRank: 3,
    perRankSummary: (r) =>
      r === 0
        ? 'Starter Runes only — Empower R1–R3 (or raise Statue Lv.) for advanced Runes'
        : `Tier ${r} Skill Runes Attuned`,
  },
];

export const FOUNTAIN_UPGRADE_MAP: Record<string, FountainUpgradeDef> = Object.fromEntries(
  FOUNTAIN_UPGRADES.map((u) => [u.id, u])
);

export interface StatueLevelStatBlock {
  hpFlat: number;
  atkPct: number;
  defFlat: number;
  maxStamina: number;
  critRate: number;
  critDmg: number;
  combatHpRegen: number;
  dmgResist: number;
  moveSpeedPct: number;
  runeTier: number;
}

export interface StatueLevelDef {
  level: number;
  name: string;
  shardsToNext: number; // Apo Shards needed to advance from `level` to `level + 1` (0 at max level)
  rewardRadiant: number;
  rewardReforgeCores: number;
  rewardAwakeningShards: number;
  rewardMastery: number;
  blessingCapRatio: number;
  stats: StatueLevelStatBlock;
  statDeltaLabel: string;
  summary: string;
}

export const STATUE_LEVELS: StatueLevelDef[] = [
  {
    level: 1,
    name: 'Spring Water Sanctuary',
    shardsToNext: 2,
    rewardRadiant: 0,
    rewardReforgeCores: 0,
    rewardAwakeningShards: 0,
    rewardMastery: 0,
    blessingCapRatio: 0.3,
    stats: { hpFlat: 0, atkPct: 0, defFlat: 0, maxStamina: 0, critRate: 0, critDmg: 0, combatHpRegen: 0, dmgResist: 0, moveSpeedPct: 0, runeTier: 0 },
    statDeltaLabel: 'Base Sanctuary Awakening',
    summary: 'Blessing Rank Cap 30% · Starter Runes Attuned',
  },
  {
    level: 2,
    name: 'Spring Water Sanctuary',
    shardsToNext: 3,
    rewardRadiant: 1,
    rewardReforgeCores: 1,
    rewardAwakeningShards: 0,
    rewardMastery: 100,
    blessingCapRatio: 0.4,
    stats: { hpFlat: 25, atkPct: 0.05, defFlat: 6, maxStamina: 8, critRate: 0, critDmg: 0, combatHpRegen: 0, dmgResist: 0, moveSpeedPct: 0, runeTier: 1 },
    statDeltaLabel: '+25 HP · +5% ATK · +6 DEF · +8 STM · Tier 1 Runes',
    summary: '+25 Max HP, +5% ATK, +6 DEF, +8 Stamina, Tier 1 Runes',
  },
  {
    level: 3,
    name: 'Spring Water Sanctuary',
    shardsToNext: 4,
    rewardRadiant: 1,
    rewardReforgeCores: 0,
    rewardAwakeningShards: 1,
    rewardMastery: 150,
    blessingCapRatio: 0.5,
    stats: { hpFlat: 50, atkPct: 0.1, defFlat: 12, maxStamina: 16, critRate: 0.02, critDmg: 0, combatHpRegen: 0, dmgResist: 0, moveSpeedPct: 0, runeTier: 1 },
    statDeltaLabel: '+25 HP · +5% ATK · +6 DEF · +8 STM · +2% CRIT',
    summary: '+50 Max HP, +10% ATK, +12 DEF, +16 Stamina, +2% Crit Rate',
  },
  {
    level: 4,
    name: 'Spring Water Sanctuary',
    shardsToNext: 5,
    rewardRadiant: 2,
    rewardReforgeCores: 2,
    rewardAwakeningShards: 0,
    rewardMastery: 200,
    blessingCapRatio: 0.6,
    stats: { hpFlat: 80, atkPct: 0.15, defFlat: 20, maxStamina: 24, critRate: 0.04, critDmg: 0.1, combatHpRegen: 0, dmgResist: 0, moveSpeedPct: 0, runeTier: 2 },
    statDeltaLabel: '+30 HP · +5% ATK · +8 DEF · +10% CDMG · Tier 2 Runes',
    summary: '+80 Max HP, +15% ATK, +20 DEF, +24 Stamina, +4% Crit, +10% CDMG',
  },
  {
    level: 5,
    name: 'Spring Water Sanctuary',
    shardsToNext: 6,
    rewardRadiant: 2,
    rewardReforgeCores: 0,
    rewardAwakeningShards: 1,
    rewardMastery: 260,
    blessingCapRatio: 0.7,
    stats: { hpFlat: 115, atkPct: 0.2, defFlat: 28, maxStamina: 32, critRate: 0.06, critDmg: 0.18, combatHpRegen: 1.0, dmgResist: 0, moveSpeedPct: 0, runeTier: 2 },
    statDeltaLabel: '+35 HP · +5% ATK · +8 DEF · +1.0 HP/s Combat Regen',
    summary: '+115 Max HP, +20% ATK, +28 DEF, +6% Crit, +18% CDMG, +1.0/s Regen',
  },
  {
    level: 6,
    name: 'Spring Water Sanctuary',
    shardsToNext: 8,
    rewardRadiant: 2,
    rewardReforgeCores: 2,
    rewardAwakeningShards: 0,
    rewardMastery: 320,
    blessingCapRatio: 0.8,
    stats: { hpFlat: 155, atkPct: 0.26, defFlat: 38, maxStamina: 40, critRate: 0.08, critDmg: 0.26, combatHpRegen: 1.5, dmgResist: 0.05, moveSpeedPct: 0, runeTier: 3 },
    statDeltaLabel: '+40 HP · +6% ATK · +5% Dmg Resist · Tier 3 Runes',
    summary: '+155 HP, +26% ATK, +38 DEF, +8% Crit, 5% Dmg Resist, Tier 3 Runes',
  },
  {
    level: 7,
    name: 'Spring Water Sanctuary',
    shardsToNext: 10,
    rewardRadiant: 3,
    rewardReforgeCores: 0,
    rewardAwakeningShards: 2,
    rewardMastery: 400,
    blessingCapRatio: 0.9,
    stats: { hpFlat: 200, atkPct: 0.32, defFlat: 48, maxStamina: 48, critRate: 0.1, critDmg: 0.34, combatHpRegen: 2.0, dmgResist: 0.08, moveSpeedPct: 0, runeTier: 3 },
    statDeltaLabel: '+45 HP · +6% ATK · +10 DEF · +3% Dmg Resist · +0.5/s Regen',
    summary: '+200 HP, +32% ATK, +48 DEF, +10% Crit, +34% CDMG, 8% Resist',
  },
  {
    level: 8,
    name: 'Spring Water Sanctuary',
    shardsToNext: 12,
    rewardRadiant: 3,
    rewardReforgeCores: 3,
    rewardAwakeningShards: 0,
    rewardMastery: 480,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 250, atkPct: 0.38, defFlat: 58, maxStamina: 56, critRate: 0.12, critDmg: 0.42, combatHpRegen: 2.5, dmgResist: 0.1, moveSpeedPct: 0.05, runeTier: 3 },
    statDeltaLabel: '+50 HP · +6% ATK · +5% Move Spd · Full Blessing Cap Unlocked',
    summary: '+250 HP, +38% ATK, +58 DEF, +12% Crit, +5% SPD, Full Blessing Caps',
  },
  {
    level: 9,
    name: 'Spring Water Sanctuary',
    shardsToNext: 15,
    rewardRadiant: 4,
    rewardReforgeCores: 0,
    rewardAwakeningShards: 2,
    rewardMastery: 580,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 305, atkPct: 0.45, defFlat: 70, maxStamina: 64, critRate: 0.14, critDmg: 0.5, combatHpRegen: 3.0, dmgResist: 0.12, moveSpeedPct: 0.08, runeTier: 3 },
    statDeltaLabel: '+55 HP · +7% ATK · +12 DEF · +8% CDMG · +3% Move Spd',
    summary: '+305 HP, +45% ATK, +70 DEF, +14% Crit, +50% CDMG, 12% Resist',
  },
  {
    level: 10,
    name: 'Spring Water Sanctuary',
    shardsToNext: 18,
    rewardRadiant: 5,
    rewardReforgeCores: 4,
    rewardAwakeningShards: 3,
    rewardMastery: 750,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 370, atkPct: 0.52, defFlat: 84, maxStamina: 75, critRate: 0.16, critDmg: 0.6, combatHpRegen: 4.0, dmgResist: 0.15, moveSpeedPct: 0.1, runeTier: 3 },
    statDeltaLabel: '+65 HP · +7% ATK · +14 DEF · +10% CDMG · +1.0/s Regen',
    summary: '+370 HP, +52% ATK, +84 DEF, +16% Crit, +60% CDMG, 15% Resist, +10% SPD',
  },
  {
    level: 11,
    name: 'Spring Water Sanctuary',
    shardsToNext: 20,
    rewardRadiant: 5,
    rewardReforgeCores: 2,
    rewardAwakeningShards: 2,
    rewardMastery: 850,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 440, atkPct: 0.60, defFlat: 98, maxStamina: 85, critRate: 0.18, critDmg: 0.7, combatHpRegen: 4.8, dmgResist: 0.17, moveSpeedPct: 0.12, runeTier: 3 },
    statDeltaLabel: '+70 HP · +8% ATK · +14 DEF · +10% CDMG',
    summary: '+440 HP, +60% ATK, +98 DEF, +18% Crit, +70% CDMG, 17% Resist',
  },
  {
    level: 12,
    name: 'Spring Water Sanctuary',
    shardsToNext: 22,
    rewardRadiant: 6,
    rewardReforgeCores: 3,
    rewardAwakeningShards: 2,
    rewardMastery: 960,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 515, atkPct: 0.68, defFlat: 113, maxStamina: 95, critRate: 0.20, critDmg: 0.8, combatHpRegen: 5.6, dmgResist: 0.19, moveSpeedPct: 0.14, runeTier: 3 },
    statDeltaLabel: '+75 HP · +8% ATK · +15 DEF · +10% CDMG',
    summary: '+515 HP, +68% ATK, +113 DEF, +20% Crit, +80% CDMG, 19% Resist',
  },
  {
    level: 13,
    name: 'Spring Water Sanctuary',
    shardsToNext: 25,
    rewardRadiant: 6,
    rewardReforgeCores: 3,
    rewardAwakeningShards: 3,
    rewardMastery: 1080,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 595, atkPct: 0.77, defFlat: 129, maxStamina: 106, critRate: 0.22, critDmg: 0.9, combatHpRegen: 6.5, dmgResist: 0.21, moveSpeedPct: 0.16, runeTier: 3 },
    statDeltaLabel: '+80 HP · +9% ATK · +16 DEF · +10% CDMG',
    summary: '+595 HP, +77% ATK, +129 DEF, +22% Crit, +90% CDMG, 21% Resist',
  },
  {
    level: 14,
    name: 'Spring Water Sanctuary',
    shardsToNext: 28,
    rewardRadiant: 7,
    rewardReforgeCores: 4,
    rewardAwakeningShards: 3,
    rewardMastery: 1210,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 680, atkPct: 0.87, defFlat: 146, maxStamina: 118, critRate: 0.24, critDmg: 1.0, combatHpRegen: 7.5, dmgResist: 0.23, moveSpeedPct: 0.18, runeTier: 3 },
    statDeltaLabel: '+85 HP · +10% ATK · +17 DEF · +10% CDMG',
    summary: '+680 HP, +87% ATK, +146 DEF, +24% Crit, +100% CDMG, 23% Resist',
  },
  {
    level: 15,
    name: 'Spring Water Sanctuary',
    shardsToNext: 32,
    rewardRadiant: 8,
    rewardReforgeCores: 5,
    rewardAwakeningShards: 4,
    rewardMastery: 1350,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 770, atkPct: 0.98, defFlat: 164, maxStamina: 130, critRate: 0.26, critDmg: 1.12, combatHpRegen: 8.6, dmgResist: 0.25, moveSpeedPct: 0.20, runeTier: 3 },
    statDeltaLabel: '+90 HP · +11% ATK · +18 DEF · +12% CDMG',
    summary: '+770 HP, +98% ATK, +164 DEF, +26% Crit, +112% CDMG, 25% Resist',
  },
  {
    level: 16,
    name: 'Spring Water Sanctuary',
    shardsToNext: 36,
    rewardRadiant: 8,
    rewardReforgeCores: 5,
    rewardAwakeningShards: 4,
    rewardMastery: 1500,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 865, atkPct: 1.10, defFlat: 183, maxStamina: 143, critRate: 0.28, critDmg: 1.25, combatHpRegen: 9.8, dmgResist: 0.27, moveSpeedPct: 0.22, runeTier: 3 },
    statDeltaLabel: '+95 HP · +12% ATK · +19 DEF · +13% CDMG',
    summary: '+865 HP, +110% ATK, +183 DEF, +28% Crit, +125% CDMG, 27% Resist',
  },
  {
    level: 17,
    name: 'Spring Water Sanctuary',
    shardsToNext: 40,
    rewardRadiant: 9,
    rewardReforgeCores: 6,
    rewardAwakeningShards: 5,
    rewardMastery: 1660,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 965, atkPct: 1.23, defFlat: 203, maxStamina: 156, critRate: 0.30, critDmg: 1.38, combatHpRegen: 11.1, dmgResist: 0.29, moveSpeedPct: 0.24, runeTier: 3 },
    statDeltaLabel: '+100 HP · +13% ATK · +20 DEF · +13% CDMG',
    summary: '+965 HP, +123% ATK, +203 DEF, +30% Crit, +138% CDMG, 29% Resist',
  },
  {
    level: 18,
    name: 'Spring Water Sanctuary',
    shardsToNext: 45,
    rewardRadiant: 10,
    rewardReforgeCores: 6,
    rewardAwakeningShards: 5,
    rewardMastery: 1830,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 1070, atkPct: 1.37, defFlat: 224, maxStamina: 170, critRate: 0.32, critDmg: 1.52, combatHpRegen: 12.5, dmgResist: 0.31, moveSpeedPct: 0.26, runeTier: 3 },
    statDeltaLabel: '+105 HP · +14% ATK · +21 DEF · +14% CDMG',
    summary: '+1070 HP, +137% ATK, +224 DEF, +32% Crit, +152% CDMG, 31% Resist',
  },
  {
    level: 19,
    name: 'Spring Water Sanctuary',
    shardsToNext: 50,
    rewardRadiant: 11,
    rewardReforgeCores: 7,
    rewardAwakeningShards: 6,
    rewardMastery: 2010,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 1180, atkPct: 1.52, defFlat: 246, maxStamina: 185, critRate: 0.34, critDmg: 1.66, combatHpRegen: 14.0, dmgResist: 0.33, moveSpeedPct: 0.28, runeTier: 3 },
    statDeltaLabel: '+110 HP · +15% ATK · +22 DEF · +14% CDMG',
    summary: '+1180 HP, +152% ATK, +246 DEF, +34% Crit, +166% CDMG, 33% Resist',
  },
  {
    level: 20,
    name: 'Spring Water Sanctuary',
    shardsToNext: 56,
    rewardRadiant: 12,
    rewardReforgeCores: 8,
    rewardAwakeningShards: 7,
    rewardMastery: 2200,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 1300, atkPct: 1.68, defFlat: 270, maxStamina: 200, critRate: 0.36, critDmg: 1.82, combatHpRegen: 15.6, dmgResist: 0.35, moveSpeedPct: 0.30, runeTier: 3 },
    statDeltaLabel: '+120 HP · +16% ATK · +24 DEF · +16% CDMG',
    summary: '+1300 HP, +168% ATK, +270 DEF, +36% Crit, +182% CDMG, 35% Resist',
  },
  {
    level: 21,
    name: 'Spring Water Sanctuary',
    shardsToNext: 62,
    rewardRadiant: 13,
    rewardReforgeCores: 8,
    rewardAwakeningShards: 7,
    rewardMastery: 2400,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 1430, atkPct: 1.85, defFlat: 295, maxStamina: 216, critRate: 0.38, critDmg: 1.98, combatHpRegen: 17.3, dmgResist: 0.37, moveSpeedPct: 0.32, runeTier: 3 },
    statDeltaLabel: '+130 HP · +17% ATK · +25 DEF · +16% CDMG',
    summary: '+1430 HP, +185% ATK, +295 DEF, +38% Crit, +198% CDMG, 37% Resist',
  },
  {
    level: 22,
    name: 'Spring Water Sanctuary',
    shardsToNext: 68,
    rewardRadiant: 14,
    rewardReforgeCores: 9,
    rewardAwakeningShards: 8,
    rewardMastery: 2620,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 1570, atkPct: 2.03, defFlat: 321, maxStamina: 233, critRate: 0.40, critDmg: 2.15, combatHpRegen: 19.1, dmgResist: 0.39, moveSpeedPct: 0.34, runeTier: 3 },
    statDeltaLabel: '+140 HP · +18% ATK · +26 DEF · +17% CDMG',
    summary: '+1570 HP, +203% ATK, +321 DEF, +40% Crit, +215% CDMG, 39% Resist',
  },
  {
    level: 23,
    name: 'Spring Water Sanctuary',
    shardsToNext: 75,
    rewardRadiant: 15,
    rewardReforgeCores: 10,
    rewardAwakeningShards: 8,
    rewardMastery: 2850,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 1720, atkPct: 2.22, defFlat: 348, maxStamina: 251, critRate: 0.42, critDmg: 2.33, combatHpRegen: 21.0, dmgResist: 0.41, moveSpeedPct: 0.36, runeTier: 3 },
    statDeltaLabel: '+150 HP · +19% ATK · +27 DEF · +18% CDMG',
    summary: '+1720 HP, +222% ATK, +348 DEF, +42% Crit, +233% CDMG, 41% Resist',
  },
  {
    level: 24,
    name: 'Spring Water Sanctuary',
    shardsToNext: 82,
    rewardRadiant: 16,
    rewardReforgeCores: 10,
    rewardAwakeningShards: 9,
    rewardMastery: 3100,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 1880, atkPct: 2.42, defFlat: 376, maxStamina: 270, critRate: 0.44, critDmg: 2.52, combatHpRegen: 23.0, dmgResist: 0.43, moveSpeedPct: 0.38, runeTier: 3 },
    statDeltaLabel: '+160 HP · +20% ATK · +28 DEF · +19% CDMG',
    summary: '+1880 HP, +242% ATK, +376 DEF, +44% Crit, +252% CDMG, 43% Resist',
  },
  {
    level: 25,
    name: 'Spring Water Sanctuary',
    shardsToNext: 90,
    rewardRadiant: 18,
    rewardReforgeCores: 12,
    rewardAwakeningShards: 10,
    rewardMastery: 3400,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 2050, atkPct: 2.64, defFlat: 405, maxStamina: 290, critRate: 0.46, critDmg: 2.72, combatHpRegen: 25.1, dmgResist: 0.45, moveSpeedPct: 0.40, runeTier: 3 },
    statDeltaLabel: '+170 HP · +22% ATK · +29 DEF · +20% CDMG',
    summary: '+2050 HP, +264% ATK, +405 DEF, +46% Crit, +272% CDMG, 45% Resist',
  },
  {
    level: 26,
    name: 'Spring Water Sanctuary',
    shardsToNext: 98,
    rewardRadiant: 19,
    rewardReforgeCores: 13,
    rewardAwakeningShards: 11,
    rewardMastery: 3720,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 2230, atkPct: 2.87, defFlat: 435, maxStamina: 311, critRate: 0.48, critDmg: 2.93, combatHpRegen: 27.3, dmgResist: 0.47, moveSpeedPct: 0.42, runeTier: 3 },
    statDeltaLabel: '+180 HP · +23% ATK · +30 DEF · +21% CDMG',
    summary: '+2230 HP, +287% ATK, +435 DEF, +48% Crit, +293% CDMG, 47% Resist',
  },
  {
    level: 27,
    name: 'Spring Water Sanctuary',
    shardsToNext: 106,
    rewardRadiant: 20,
    rewardReforgeCores: 14,
    rewardAwakeningShards: 12,
    rewardMastery: 4060,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 2420, atkPct: 3.11, defFlat: 466, maxStamina: 333, critRate: 0.50, critDmg: 3.15, combatHpRegen: 29.6, dmgResist: 0.49, moveSpeedPct: 0.44, runeTier: 3 },
    statDeltaLabel: '+190 HP · +24% ATK · +31 DEF · +22% CDMG',
    summary: '+2420 HP, +311% ATK, +466 DEF, +50% Crit, +315% CDMG, 49% Resist',
  },
  {
    level: 28,
    name: 'Spring Water Sanctuary',
    shardsToNext: 115,
    rewardRadiant: 22,
    rewardReforgeCores: 15,
    rewardAwakeningShards: 13,
    rewardMastery: 4420,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 2620, atkPct: 3.36, defFlat: 498, maxStamina: 356, critRate: 0.53, critDmg: 3.38, combatHpRegen: 32.0, dmgResist: 0.51, moveSpeedPct: 0.46, runeTier: 3 },
    statDeltaLabel: '+200 HP · +25% ATK · +32 DEF · +23% CDMG',
    summary: '+2620 HP, +336% ATK, +498 DEF, +53% Crit, +338% CDMG, 51% Resist',
  },
  {
    level: 29,
    name: 'Spring Water Sanctuary',
    shardsToNext: 125,
    rewardRadiant: 24,
    rewardReforgeCores: 16,
    rewardAwakeningShards: 14,
    rewardMastery: 4800,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 2830, atkPct: 3.62, defFlat: 531, maxStamina: 380, critRate: 0.56, critDmg: 3.62, combatHpRegen: 34.5, dmgResist: 0.53, moveSpeedPct: 0.48, runeTier: 3 },
    statDeltaLabel: '+210 HP · +26% ATK · +33 DEF · +24% CDMG',
    summary: '+2830 HP, +362% ATK, +531 DEF, +56% Crit, +362% CDMG, 53% Resist',
  },
  {
    level: 30,
    name: 'Spring Water Sanctuary',
    shardsToNext: 0,
    rewardRadiant: 30,
    rewardReforgeCores: 20,
    rewardAwakeningShards: 18,
    rewardMastery: 5500,
    blessingCapRatio: 1.0,
    stats: { hpFlat: 3100, atkPct: 4.0, defFlat: 580, maxStamina: 420, critRate: 0.60, critDmg: 4.0, combatHpRegen: 40.0, dmgResist: 0.58, moveSpeedPct: 0.55, runeTier: 3 },
    statDeltaLabel: 'Ultimate Apex Awakening · Max Sanctuary Power',
    summary: '+3100 HP, +400% ATK, +580 DEF, +60% Crit, +400% CDMG, 58% Resist, +55% SPD',
  },
];

export function isFountainMaxed(statueLevel?: number): boolean {
  return Math.max(1, Math.floor(statueLevel || 1)) >= MAX_STATUE_LEVEL;
}

export function getCapMultiplier(statueLevel?: number): 1 | 2 {
  return isFountainMaxed(statueLevel) ? 2 : 1;
}

export function getEffectiveBlessingMaxRank(def: FountainUpgradeDef, statueLevel: number): number {
  return def.maxRank * getCapMultiplier(statueLevel);
}

export function getStatueLevelDef(level: number): StatueLevelDef {
  const clamped = Math.max(1, Math.min(MAX_STATUE_LEVEL, Math.floor(level || 1)));
  return STATUE_LEVELS[clamped - 1] ?? STATUE_LEVELS[0];
}

/**
 * Returns the maximum rank a player can empower for a given Blessing at their current Statue Level.
 * Special Arts always allow at least Rank 1 at Statue Lv. 1 so tactical combat moves remain accessible early.
 * Once the Fountain Statue reaches maximum level, all Blessing caps double.
 */
export function getAllowedBlessingRank(def: FountainUpgradeDef, statueLevel: number): number {
  if (isFountainMaxed(statueLevel)) {
    return getEffectiveBlessingMaxRank(def, statueLevel);
  }
  const stDef = getStatueLevelDef(statueLevel);
  const scaled = Math.ceil(def.maxRank * stDef.blessingCapRatio);
  const minAllowed = def.category === 'special' ? 1 : 2;
  return Math.min(def.maxRank, Math.max(minAllowed, scaled));
}

/**
 * Returns the minimum Statue Level required to unlock the next rank of a Blessing if currently capped.
 */
export function getRequiredStatueLevelForRank(def: FountainUpgradeDef, targetRank: number): number {
  for (const s of STATUE_LEVELS) {
    if (getAllowedBlessingRank(def, s.level) >= targetRank) {
      return s.level;
    }
  }
  return MAX_STATUE_LEVEL;
}

export interface FountainCost {
  exp: number;
  apoShards: number;
  radiantShards: number;
}

export function getFountainUpgradeCost(
  def: FountainUpgradeDef,
  currentRank: number,
  statueLevel = 1
): FountainCost {
  const stLv = Math.max(1, Math.min(MAX_STATUE_LEVEL, Math.floor(statueLevel || 1)));
  // Higher Statue Harmony grants up to 18% Combat EXP efficiency on Blessings
  const harmonyDiscount = 1 - (stLv - 1) * 0.02;
  const exp = Math.max(15, Math.round(def.baseExpCost * Math.pow(def.expGrowth, currentRank) * harmonyDiscount));
  const radiantShards =
    def.radiantStartRank && currentRank + 1 >= def.radiantStartRank
      ? 1
      : 0;
  return { exp, apoShards: 0, radiantShards };
}

export interface FountainBonusBlock {
  atkMult: number;
  critRateBonus: number;
  critDmgBonus: number;
  attackSpeedMult: number; // < 1 means faster cooldown
  hpFlat: number;
  damageTakenMult: number;
  defFlat: number;
  moveSpeedMult: number;
  maxStaminaBonus: number;
  staminaRegenMult: number;
  combatHpRegen: number;
  healingMult: number;
  perfectDodgeRank: number;
  poiseBreakerRank: number;
  overdriveRank: number;
  runeTierUnlocked: number;
  statueLevel: number;
  harmonyPct: number;
  totalRanks: number;
  visualTier: number; // 0..4
}

export function getTotalFountainRanks(ranks: Record<string, number>): number {
  return Object.entries(ranks).reduce((acc, [key, v]) => {
    if (key.startsWith('__')) return acc;
    return acc + Math.max(0, Math.floor(v || 0));
  }, 0);
}

export function getFountainVisualTier(ranks: Record<string, number>, statueLevel = 1): number {
  const stLv = Math.max(1, Math.min(MAX_STATUE_LEVEL, Math.floor(statueLevel || 1)));
  const totalRanks = getTotalFountainRanks(ranks);
  const maxTierIdx = FOUNTAIN_TIER_LABELS.length - 1;
  const statueTier = Math.min(maxTierIdx, Math.floor((stLv - 1) / 7));
  const rankTier = totalRanks >= 36 ? maxTierIdx : totalRanks >= 20 ? 2 : totalRanks >= 8 ? 1 : 0;
  return Math.max(0, Math.min(maxTierIdx, Math.floor((statueTier + rankTier + 1) / 2)));
}

export const FOUNTAIN_TIER_LABELS = [
  'Tier 0 · Dormant Basin',
  'Tier I · Awakened Spring',
  'Tier II · Resonant Well',
  'Tier III · Ascendant Font',
] as const;

export function computeFountainBonuses(ranks: Record<string, number>, statueLevel = 1): FountainBonusBlock {
  const r = (id: string) => Math.max(0, Math.floor(ranks[id] ?? 0));
  const totalRanks = getTotalFountainRanks(ranks);
  const stDef = getStatueLevelDef(statueLevel);
  const st = stDef.stats;

  // Statue Harmony boosts all Blessing stat yields by +4% per Statue Level above 1 (up to +36% at Lv.10)
  const harmonyMult = 1 + (stDef.level - 1) * 0.04;

  return {
    atkMult: 1 + st.atkPct + r('off_might') * 0.08 * harmonyMult,
    critRateBonus: st.critRate + r('off_crit_rate') * 0.03 * harmonyMult,
    critDmgBonus: st.critDmg + r('off_crit_dmg') * 0.16 * harmonyMult,
    attackSpeedMult: Math.max(0.38, 1 - r('off_speed') * 0.05 * harmonyMult),
    hpFlat: Math.round(st.hpFlat + r('def_hp') * 20 * harmonyMult),
    damageTakenMult: Math.max(0.25, 1 - st.dmgResist - r('def_resist') * 0.035 * harmonyMult),
    defFlat: Math.round(st.defFlat + r('def_armor') * 8 * harmonyMult),
    moveSpeedMult: 1 + st.moveSpeedPct + r('sur_move') * 0.04 * harmonyMult,
    maxStaminaBonus: Math.round(st.maxStamina + r('sur_stamina') * 12 * harmonyMult),
    staminaRegenMult: 1 + r('sur_stamina') * 0.1 * harmonyMult,
    combatHpRegen: Number((st.combatHpRegen + r('sur_regen') * 1.0 * harmonyMult).toFixed(2)),
    healingMult: 1 + r('sur_heal') * 0.14 * harmonyMult,
    perfectDodgeRank: r('spc_perfect_dodge'),
    poiseBreakerRank: r('spc_poise_breaker'),
    overdriveRank: r('spc_overdrive'),
    runeTierUnlocked: Math.min(3, Math.max(r('spc_rune_attune'), st.runeTier)),
    statueLevel: stDef.level,
    harmonyPct: Math.round((harmonyMult - 1) * 100),
    totalRanks,
    visualTier: getFountainVisualTier(ranks, stDef.level),
  };
}

export interface FountainPurchaseInput {
  upgradeId: string;
  activeZone: PlayZone;
  bankedExp: number;
  apoShards: number;
  radiantShards: number;
  fountainRanks: Record<string, number>;
  statueLevel: number;
}

export type FountainPurchaseResult =
  | {
      ok: true;
      nextBankedExp: number;
      nextApoShards: number;
      nextRadiantShards: number;
      nextRanks: Record<string, number>;
      newRank: number;
      previousTier: number;
      newTier: number;
      milestoneReached: boolean;
    }
  | {
      ok: false;
      reason: string;
    };

/**
 * Fountain Blessing Manager: strictly enforces that upgrades can ONLY be purchased
 * inside the Kidapawan Park Lobby ('park_lobby') and never during active combat.
 */
export function purchaseFountainUpgrade(input: FountainPurchaseInput): FountainPurchaseResult {
  if (input.activeZone !== 'park_lobby') {
    return {
      ok: false,
      reason: 'Return to the Kidapawan Park Fountain to empower blessings.',
    };
  }
  const def = FOUNTAIN_UPGRADE_MAP[input.upgradeId];
  if (!def) {
    return { ok: false, reason: 'Unknown fountain blessing.' };
  }
  const curRank = Math.max(0, Math.floor(input.fountainRanks[def.id] ?? 0));
  const effectiveMax = getEffectiveBlessingMaxRank(def, input.statueLevel);
  if (curRank >= effectiveMax) {
    return { ok: false, reason: `${def.name} is already at maximum rank.` };
  }
  const allowedMax = getAllowedBlessingRank(def, input.statueLevel);
  if (curRank >= allowedMax) {
    const reqLv = getRequiredStatueLevelForRank(def, curRank + 1);
    return {
      ok: false,
      reason: `Elevate Fountain Statue to Lv. ${reqLv} to unlock Rank ${curRank + 1}.`,
    };
  }

  const cost = getFountainUpgradeCost(def, curRank, input.statueLevel);
  if (input.bankedExp < cost.exp) {
    return { ok: false, reason: `Need ${cost.exp - input.bankedExp} more Combat EXP.` };
  }
  if (input.radiantShards < cost.radiantShards) {
    return {
      ok: false,
      reason: `Need ${cost.radiantShards - input.radiantShards} more Radiant Apo Shard.`,
    };
  }

  const prevTier = getFountainVisualTier(input.fountainRanks, input.statueLevel);
  const nextRanks = { ...input.fountainRanks, [def.id]: curRank + 1 };
  const newTier = getFountainVisualTier(nextRanks, input.statueLevel);

  return {
    ok: true,
    nextBankedExp: input.bankedExp - cost.exp,
    nextApoShards: input.apoShards,
    nextRadiantShards: input.radiantShards - cost.radiantShards,
    nextRanks,
    newRank: curRank + 1,
    previousTier: prevTier,
    newTier,
    milestoneReached: newTier > prevTier,
  };
}

export interface FountainOfferInput {
  activeZone: PlayZone;
  apoShards: number;
  statueLevel: number;
  offeringProgress: number;
  amount: 1 | 'all';
}

export type FountainOfferResult =
  | {
      ok: true;
      shardsSpent: number;
      nextApoShards: number;
      nextStatueLevel: number;
      nextOfferingProgress: number;
      levelsGained: number;
      rewardRadiant: number;
      rewardReforgeCores: number;
      rewardAwakeningShards: number;
      rewardMasteryXp: number;
    }
  | {
      ok: false;
      reason: string;
    };

/**
 * Incremental Statue Worship Offering (1 Shard or Offer All).
 * Every shard offered fills the Statue's progress gauge toward the next level and grants
 * accumulated level-up rewards whenever thresholds are crossed.
 */
export function offerFountainShards(input: FountainOfferInput): FountainOfferResult {
  if (input.activeZone !== 'park_lobby') {
    return { ok: false, reason: 'Return to Kidapawan Park Fountain to offer Apo Shards.' };
  }
  let level = Math.max(1, Math.min(MAX_STATUE_LEVEL, Math.floor(input.statueLevel || 1)));
  if (level >= MAX_STATUE_LEVEL) {
    return { ok: false, reason: `Fountain Statue is already at maximum Level ${MAX_STATUE_LEVEL}.` };
  }
  if (input.apoShards <= 0) {
    return { ok: false, reason: 'No Apo Shards owned. Clear waves or commissions to earn Apo Shards.' };
  }

  let progress = Math.max(0, Math.floor(input.offeringProgress || 0));
  let remainingOwned = Math.max(0, Math.floor(input.apoShards));
  let shardsSpent = 0;
  let levelsGained = 0;
  let rewardRadiant = 0;
  let rewardReforgeCores = 0;
  let rewardAwakeningShards = 0;
  let rewardMasteryXp = 0;

  const maxToSpend = input.amount === 1 ? 1 : remainingOwned;

  while (shardsSpent < maxToSpend && level < MAX_STATUE_LEVEL && remainingOwned > 0) {
    const def = getStatueLevelDef(level);
    const needed = Math.max(1, def.shardsToNext - progress);
    const budget = maxToSpend - shardsSpent;
    const spendNow = Math.min(budget, remainingOwned, needed);

    shardsSpent += spendNow;
    remainingOwned -= spendNow;
    progress += spendNow;

    if (progress >= def.shardsToNext) {
      progress = 0;
      level += 1;
      levelsGained += 1;
      const unlockedDef = getStatueLevelDef(level);
      rewardRadiant += unlockedDef.rewardRadiant;
      rewardReforgeCores += unlockedDef.rewardReforgeCores;
      rewardAwakeningShards += unlockedDef.rewardAwakeningShards;
      rewardMasteryXp += unlockedDef.rewardMastery;
    }
  }

  if (shardsSpent === 0) {
    return { ok: false, reason: 'Unable to offer Apo Shards right now.' };
  }

  return {
    ok: true,
    shardsSpent,
    nextApoShards: remainingOwned,
    nextStatueLevel: level,
    nextOfferingProgress: level >= MAX_STATUE_LEVEL ? 0 : progress,
    levelsGained,
    rewardRadiant,
    rewardReforgeCores,
    rewardAwakeningShards,
    rewardMasteryXp,
  };
}

// ---- PvE-Only Fountain Run Buffs (Aether Dust Sink) ----
export type RunBuffId =
  | 'ember_surge'
  | 'vanguard_edge'
  | 'aegis_ward'
  | 'zephyr_cadence'
  | 'quicksilver_tonic'
  | 'fortunes_dew';

export interface ActiveRunBuff {
  id: RunBuffId;
  wavesRemaining: number;
  extendsUsed?: number; // 0 to 4
}

export interface RunBuffDef {
  id: RunBuffId;
  name: string;
  effectSummary: string;
  description: string;
  costDust: number;
  durationWaves: number;
  category: FountainCategory;
}

export const MAX_ACTIVE_RUN_BUFFS = 2;
export const RUN_BUFF_DURATION_WAVES = 1;

export const FOUNTAIN_RUN_BUFFS: RunBuffDef[] = [
  {
    id: 'ember_surge',
    name: 'Ember Surge Draught',
    effectSummary: '+12% Skill & Burst DMG',
    description: 'Channels spring embers into your Servant arts inside the Combat Zone.',
    costDust: 35,
    durationWaves: RUN_BUFF_DURATION_WAVES,
    category: 'offense',
  },
  {
    id: 'vanguard_edge',
    name: 'Vanguard Edge Elixir',
    effectSummary: '+18% Normal & Charged Attack DMG',
    description: 'Sharpens basic combos and heavy charged attacks across Combat Zone waves.',
    costDust: 35,
    durationWaves: RUN_BUFF_DURATION_WAVES,
    category: 'offense',
  },
  {
    id: 'aegis_ward',
    name: 'Aegis Spring Ward',
    effectSummary: '+15% Max HP & +10% DEF',
    description: 'Fortifies vitality and armor plating against infected surges in the streets.',
    costDust: 30,
    durationWaves: RUN_BUFF_DURATION_WAVES,
    category: 'defense',
  },
  {
    id: 'zephyr_cadence',
    name: 'Zephyr Cadence Tonic',
    effectSummary: '+10% Energy Recharge & +8% Move Speed',
    description: 'Quickens footwork and Noble Phantasm energy flow across Combat Zone waves.',
    costDust: 35,
    durationWaves: RUN_BUFF_DURATION_WAVES,
    category: 'survival',
  },
  {
    id: 'quicksilver_tonic',
    name: 'Quicksilver Tonic',
    effectSummary: '-25% Stamina Consumption & +15% Attack Speed',
    description: 'Lightens stamina drain on strikes and dodges while accelerating attack speed.',
    costDust: 40,
    durationWaves: RUN_BUFF_DURATION_WAVES,
    category: 'survival',
  },
  {
    id: 'fortunes_dew',
    name: "Fortune's Dew",
    effectSummary: '+25% EXP & +20% Aether Dust Drops',
    description: 'Blesses field spoils for richer EXP orbs, wave bonuses, and Aether Dust drops.',
    costDust: 45,
    durationWaves: RUN_BUFF_DURATION_WAVES,
    category: 'special',
  },
];

export const FOUNTAIN_RUN_BUFF_MAP: Record<RunBuffId, RunBuffDef> = Object.fromEntries(
  FOUNTAIN_RUN_BUFFS.map((b) => [b.id, b])
) as Record<RunBuffId, RunBuffDef>;

