export type PlayZone = 'park_lobby' | 'combat_zone';

export type FountainCategory = 'offense' | 'defense' | 'survival' | 'special';

export interface FountainUpgradeDef {
  id: string;
  category: FountainCategory;
  name: string;
  description: string;
  maxRank: number;
  baseExpCost: number;
  expGrowth: number;
  baseShardCost: number;
  shardStepEvery: number;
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
    accent: '#f97316',
  },
  defense: {
    label: 'Defense',
    subtitle: 'Vitality reserves, armor plating, and damage mitigation',
    accent: '#38bdf8',
  },
  survival: {
    label: 'Survival',
    subtitle: 'Mobility, stamina capacity, and combat recovery',
    accent: '#34d399',
  },
  special: {
    label: 'Special Abilities',
    subtitle: 'Unlock tactical combat arts, Poise finishers, and Rune sockets',
    accent: '#a78bfa',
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
    baseExpCost: 45,
    expGrowth: 1.38,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 10}% Attack & Weapon Damage`,
  },
  {
    id: 'off_crit_rate',
    category: 'offense',
    name: 'Keen Edge',
    description: 'Sharpens precision to land critical hits more consistently.',
    maxRank: 8,
    baseExpCost: 55,
    expGrowth: 1.42,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${(r * 3.5).toFixed(1)}% Critical Hit Chance`,
  },
  {
    id: 'off_crit_dmg',
    category: 'offense',
    name: 'Executioner Verdict',
    description: 'Amplifies critical strike multipliers against tough elites.',
    maxRank: 8,
    baseExpCost: 60,
    expGrowth: 1.42,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 18}% Critical Damage`,
  },
  {
    id: 'off_speed',
    category: 'offense',
    name: 'Swift Cadence',
    description: 'Shortens attack recovery for faster combo chains.',
    maxRank: 6,
    baseExpCost: 65,
    expGrowth: 1.45,
    baseShardCost: 2,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 6}% Attack Speed`,
  },

  // DEFENSE
  {
    id: 'def_hp',
    category: 'defense',
    name: 'Vitality Well',
    description: 'Expands your Servant life pool with Fountain spring blessings.',
    maxRank: 10,
    baseExpCost: 40,
    expGrowth: 1.35,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 22} Maximum HP`,
  },
  {
    id: 'def_resist',
    category: 'defense',
    name: 'Dusk Aegis',
    description: 'Reduces all incoming zombie and hazard damage.',
    maxRank: 8,
    baseExpCost: 60,
    expGrowth: 1.44,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `-${r * 4}% Damage Taken`,
  },
  {
    id: 'def_armor',
    category: 'defense',
    name: 'Iron Guard',
    description: 'Reinforces armor DEF against heavy husk slams and boss hits.',
    maxRank: 8,
    baseExpCost: 50,
    expGrowth: 1.38,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 9} Defense`,
  },

  // SURVIVAL
  {
    id: 'sur_move',
    category: 'survival',
    name: 'Windstep Stride',
    description: 'Increases sprint, kiting, and traversal speed across Kidapawan.',
    maxRank: 6,
    baseExpCost: 50,
    expGrowth: 1.4,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 5}% Movement Speed`,
  },
  {
    id: 'sur_stamina',
    category: 'survival',
    name: 'Endurance Spring',
    description: 'Increases Stamina pool and speeds up recovery after dodges.',
    maxRank: 6,
    baseExpCost: 55,
    expGrowth: 1.42,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 15} Max Stamina · +${r * 12}% Regen`,
  },
  {
    id: 'sur_regen',
    category: 'survival',
    name: 'Sanctuary Pulse',
    description: 'Passively regenerates HP even while battling inside the Combat Zone.',
    maxRank: 6,
    baseExpCost: 65,
    expGrowth: 1.45,
    baseShardCost: 2,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${(r * 1.2).toFixed(1)} HP/sec Combat Regen`,
  },
  {
    id: 'sur_heal',
    category: 'survival',
    name: 'Mending Grace',
    description: 'Boosts healing from medkits, class skills, and kill siphons.',
    maxRank: 6,
    baseExpCost: 55,
    expGrowth: 1.4,
    baseShardCost: 1,
    shardStepEvery: 2,
    perRankSummary: (r) => `+${r * 16}% Healing Effectiveness`,
  },

  // SPECIAL ABILITIES (Manual Fountain Unlocks — Never Auto-Unlocked)
  {
    id: 'spc_perfect_dodge',
    category: 'special',
    name: 'Twilight Reflex',
    description:
      'Unlocks & empowers Perfect Dodge Slow-Mo Counter: dodging near enemy strikes dilates time, refunds Stamina, and primes a lethal Counter.',
    maxRank: 4,
    baseExpCost: 90,
    expGrowth: 1.55,
    baseShardCost: 2,
    shardStepEvery: 1,
    radiantStartRank: 3,
    perRankSummary: (r) =>
      r === 0
        ? 'Locked — Purchase R1 to unlock Counter Strike'
        : `Counter DMG ${160 + r * 35}% · +${20 + r * 5} Stamina Refund`,
  },
  {
    id: 'spc_poise_breaker',
    category: 'special',
    name: 'Poise Shatter Arts',
    description:
      'Unlocks Execution Finishers on Poise-Broken enemies and multiplies stagger damage against Elites and Bosses.',
    maxRank: 4,
    baseExpCost: 95,
    expGrowth: 1.55,
    baseShardCost: 2,
    shardStepEvery: 1,
    radiantStartRank: 3,
    perRankSummary: (r) =>
      r === 0
        ? 'Locked — Purchase R1 to unlock Break Finishers'
        : `+${25 + r * 15}% Poise Shred · +${45 + r * 20}% Break Finisher DMG`,
  },
  {
    id: 'spc_overdrive',
    category: 'special',
    name: 'Overdrive Resonance',
    description:
      'Unlocks Overdrive Surge when unleashing your Elemental Burst (+35% Speed, Super-Armor, and amplified elemental output).',
    maxRank: 4,
    baseExpCost: 110,
    expGrowth: 1.6,
    baseShardCost: 3,
    shardStepEvery: 1,
    radiantStartRank: 3,
    perRankSummary: (r) =>
      r === 0
        ? 'Locked — Purchase R1 to unlock Overdrive Surge'
        : `${4 + r * 1.5}s Overdrive · +${15 + r * 10}% Class Gauge Gain`,
  },
  {
    id: 'spc_rune_attune',
    category: 'special',
    name: 'Rune Attunement',
    description:
      'Awakens your Skill Rune sockets and unlocks higher-tier Skill, Charge, and Burst runes.',
    maxRank: 3,
    baseExpCost: 100,
    expGrowth: 1.65,
    baseShardCost: 3,
    shardStepEvery: 1,
    radiantStartRank: 2,
    perRankSummary: (r) =>
      r === 0
        ? 'Starter Runes only — Purchase R1–R3 to unlock advanced Runes'
        : `Tier ${r} Skill Runes Attuned`,
  },
];

export const FOUNTAIN_UPGRADE_MAP: Record<string, FountainUpgradeDef> = Object.fromEntries(
  FOUNTAIN_UPGRADES.map((u) => [u.id, u])
);

export interface FountainCost {
  exp: number;
  apoShards: number;
  radiantShards: number;
}

export function getFountainUpgradeCost(def: FountainUpgradeDef, currentRank: number): FountainCost {
  const exp = Math.round(def.baseExpCost * Math.pow(def.expGrowth, currentRank));
  const apoShards = def.baseShardCost + Math.floor(currentRank / Math.max(1, def.shardStepEvery));
  const radiantShards =
    def.radiantStartRank && currentRank + 1 >= def.radiantStartRank
      ? currentRank + 2 - def.radiantStartRank
      : 0;
  return { exp, apoShards, radiantShards };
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
  totalRanks: number;
  visualTier: number; // 0..4
}

export function getTotalFountainRanks(ranks: Record<string, number>): number {
  return Object.values(ranks).reduce((acc, v) => acc + Math.max(0, Math.floor(v || 0)), 0);
}

export function getFountainVisualTier(ranks: Record<string, number>): number {
  const total = getTotalFountainRanks(ranks);
  if (total >= 25) return 4;
  if (total >= 15) return 3;
  if (total >= 8) return 2;
  if (total >= 3) return 1;
  return 0;
}

export const FOUNTAIN_TIER_LABELS = [
  'Tier 0 · Dormant Basin',
  'Tier I · Awakened Spring',
  'Tier II · Resonant Well',
  'Tier III · Ascendant Font',
  'Tier IV · Apo Sovereign Spire',
] as const;

export function computeFountainBonuses(ranks: Record<string, number>): FountainBonusBlock {
  const r = (id: string) => Math.max(0, Math.floor(ranks[id] ?? 0));
  const totalRanks = getTotalFountainRanks(ranks);
  return {
    atkMult: 1 + r('off_might') * 0.1,
    critRateBonus: r('off_crit_rate') * 0.035,
    critDmgBonus: r('off_crit_dmg') * 0.18,
    attackSpeedMult: Math.max(0.62, 1 - r('off_speed') * 0.055),
    hpFlat: r('def_hp') * 22,
    damageTakenMult: Math.max(0.55, 1 - r('def_resist') * 0.04),
    defFlat: r('def_armor') * 9,
    moveSpeedMult: 1 + r('sur_move') * 0.05,
    maxStaminaBonus: r('sur_stamina') * 15,
    staminaRegenMult: 1 + r('sur_stamina') * 0.12,
    combatHpRegen: r('sur_regen') * 1.2,
    healingMult: 1 + r('sur_heal') * 0.16,
    perfectDodgeRank: r('spc_perfect_dodge'),
    poiseBreakerRank: r('spc_poise_breaker'),
    overdriveRank: r('spc_overdrive'),
    runeTierUnlocked: r('spc_rune_attune'),
    totalRanks,
    visualTier: getFountainVisualTier(ranks),
  };
}

export interface FountainPurchaseInput {
  upgradeId: string;
  activeZone: PlayZone;
  bankedExp: number;
  apoShards: number;
  radiantShards: number;
  fountainRanks: Record<string, number>;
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
 * Fountain Upgrade Manager: strictly enforces that upgrades can ONLY be purchased
 * inside the Kidapawan Park Lobby ('park_lobby') and never during active combat.
 */
export function purchaseFountainUpgrade(input: FountainPurchaseInput): FountainPurchaseResult {
  if (input.activeZone !== 'park_lobby') {
    return {
      ok: false,
      reason: 'Return to the Kidapawan Park Fountain to purchase character upgrades.',
    };
  }
  const def = FOUNTAIN_UPGRADE_MAP[input.upgradeId];
  if (!def) {
    return { ok: false, reason: 'Unknown fountain blessing.' };
  }
  const curRank = Math.max(0, Math.floor(input.fountainRanks[def.id] ?? 0));
  if (curRank >= def.maxRank) {
    return { ok: false, reason: `${def.name} is already at maximum rank.` };
  }
  const cost = getFountainUpgradeCost(def, curRank);
  if (input.bankedExp < cost.exp) {
    return { ok: false, reason: `Need ${cost.exp - input.bankedExp} more EXP.` };
  }
  if (input.apoShards < cost.apoShards) {
    return { ok: false, reason: `Need ${cost.apoShards - input.apoShards} more Apo Shards.` };
  }
  if (input.radiantShards < cost.radiantShards) {
    return {
      ok: false,
      reason: `Need ${cost.radiantShards - input.radiantShards} more Radiant Apo Shards.`,
    };
  }

  const prevTier = getFountainVisualTier(input.fountainRanks);
  const nextRanks = { ...input.fountainRanks, [def.id]: curRank + 1 };
  const newTier = getFountainVisualTier(nextRanks);

  return {
    ok: true,
    nextBankedExp: input.bankedExp - cost.exp,
    nextApoShards: input.apoShards - cost.apoShards,
    nextRadiantShards: input.radiantShards - cost.radiantShards,
    nextRanks,
    newRank: curRank + 1,
    previousTier: prevTier,
    newTier,
    milestoneReached: newTier > prevTier,
  };
}
