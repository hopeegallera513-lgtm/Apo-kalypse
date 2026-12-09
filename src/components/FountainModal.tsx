import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  FOUNTAIN_CATEGORY_META,
  FOUNTAIN_TIER_LABELS,
  FOUNTAIN_UPGRADES,
  FountainCategory,
  MAX_STATUE_LEVEL,
  PlayZone,
  STATUE_LEVELS,
  computeFountainBonuses,
  getAllowedBlessingRank,
  getFountainUpgradeCost,
  getRequiredStatueLevelForRank,
  getStatueLevelDef,
  purchaseFountainUpgrade,
} from '../game/fountain';
import {
  RpgState,
  StatBlock,
  offerStatueShards,
  recordQuestProgress,
  updateAchievementProgress,
} from '../game/rpg';
import { ItemArtwork } from './ItemArtwork';

interface FountainModalProps {
  rpg: RpgState;
  stats: StatBlock;
  activeZone: PlayZone;
  onRpgChange: (next: RpgState, upgradedVisualPulse: boolean) => void;
  onClose: () => void;
}

type FountainMainTab = 'worship' | 'blessings' | 'stats';
type BlessingFilter = 'all' | FountainCategory;

const BLESSING_FILTERS: { id: BlessingFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'offense', label: 'Offense' },
  { id: 'defense', label: 'Defense' },
  { id: 'survival', label: 'Survival' },
  { id: 'special', label: 'Special' },
];

export const FountainModal: React.FC<FountainModalProps> = ({
  rpg,
  stats,
  activeZone,
  onRpgChange,
  onClose,
}) => {
  const statueLevel = Math.max(1, Math.min(MAX_STATUE_LEVEL, rpg.fountainStatueLevel ?? 1));
  const offeringProgress = Math.max(0, rpg.fountainOfferingProgress ?? 0);

  const [mainTab, setMainTab] = useState<FountainMainTab>('worship');
  const [blessingFilter, setBlessingFilter] = useState<BlessingFilter>('all');
  const [inspectLevel, setInspectLevel] = useState<number>(() =>
    Math.min(MAX_STATUE_LEVEL, statueLevel + 1)
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setInspectLevel((prev) => {
      const targetNext = Math.min(MAX_STATUE_LEVEL, statueLevel + 1);
      return prev <= statueLevel ? targetNext : prev;
    });
  }, [statueLevel]);

  const bonuses = computeFountainBonuses(rpg.fountainRanks, statueLevel);
  const inLobby = activeZone === 'park_lobby';
  const currentStatueDef = getStatueLevelDef(statueLevel);
  const isMaxLevel = statueLevel >= MAX_STATUE_LEVEL;
  const shardsNeededForNext = isMaxLevel ? 0 : currentStatueDef.shardsToNext;
  const progressPct = isMaxLevel
    ? 100
    : Math.min(100, Math.round((offeringProgress / Math.max(1, shardsNeededForNext)) * 100));

  const inspectDef = getStatueLevelDef(inspectLevel);
  const prevInspectDef = getStatueLevelDef(Math.max(1, inspectLevel - 1));
  const inspectUnlocked = statueLevel >= inspectLevel;

  const handleOfferShards = (amount: 1 | 'all') => {
    const { next, result } = offerStatueShards(rpg, amount, activeZone);
    if (!result.ok) {
      setFeedback(result.reason);
      return;
    }

    if (result.levelsGained > 0) {
      const newDef = getStatueLevelDef(result.nextStatueLevel);
      setFeedback(
        `Fountain elevated to Lv. ${result.nextStatueLevel} (${newDef.name})! +${result.rewardRadiant} Radiant, +${result.rewardMasteryXp} Mastery XP`
      );
    } else {
      const curDef = getStatueLevelDef(result.nextStatueLevel);
      setFeedback(
        `Offered ${result.shardsSpent} Apo Shard${result.shardsSpent > 1 ? 's' : ''} (${result.nextOfferingProgress}/${curDef.shardsToNext} to Lv. ${result.nextStatueLevel + 1}).`
      );
    }
    onRpgChange(next, true);
  };

  const handleBuyUpgrade = (upgradeId: string) => {
    const res = purchaseFountainUpgrade({
      upgradeId,
      activeZone,
      bankedExp: rpg.bankedExp,
      apoShards: rpg.apoShards,
      radiantShards: rpg.radiantShards,
      fountainRanks: rpg.fountainRanks,
      statueLevel,
    });
    if (!res.ok) {
      setFeedback(res.reason);
      return;
    }

    let next: RpgState = {
      ...rpg,
      bankedExp: res.nextBankedExp,
      apoShards: res.nextApoShards,
      radiantShards: res.nextRadiantShards,
      fountainRanks: res.nextRanks,
      updatedAtMs: Date.now(),
    };
    const totalFountain =
      Object.values(res.nextRanks).reduce((a, b) => a + b, 0) + Math.max(0, statueLevel - 1) * 2;
    next = updateAchievementProgress(next, 'fountainRanks', totalFountain, true);
    next = recordQuestProgress(next, 'fountain', 1);

    setFeedback(
      res.milestoneReached
        ? `Fountain Resonated to ${FOUNTAIN_TIER_LABELS[res.newTier]}!`
        : `Blessing empowered to Rank ${res.newRank}.`
    );
    onRpgChange(next, true);
  };

  const filteredUpgrades =
    blessingFilter === 'all'
      ? FOUNTAIN_UPGRADES
      : FOUNTAIN_UPGRADES.filter((u) => u.category === blessingFilter);

  const canOffer = inLobby && !isMaxLevel && rpg.apoShards > 0;
  const remainingForNext = isMaxLevel ? 0 : Math.max(0, shardsNeededForNext - offeringProgress);

  const statRows: Array<{ label: string; value: string; fromFountain: string }> = [
    { label: 'Max HP', value: `${stats.hp}`, fromFountain: `+${bonuses.hpFlat} HP` },
    {
      label: 'ATK',
      value: stats.atk.toFixed(0),
      fromFountain: `+${Math.round((bonuses.atkMult - 1) * 100)}% ATK`,
    },
    { label: 'DEF', value: `${stats.def}`, fromFountain: `+${bonuses.defFlat} DEF` },
    {
      label: 'CRIT Rate',
      value: `${(stats.critRate * 100).toFixed(1)}%`,
      fromFountain: `+${(bonuses.critRateBonus * 100).toFixed(1)}%`,
    },
    {
      label: 'CRIT DMG',
      value: `${((1 + stats.critDmg) * 100).toFixed(0)}%`,
      fromFountain: `+${Math.round(bonuses.critDmgBonus * 100)}%`,
    },
    {
      label: 'Max Stamina',
      value: `${stats.maxStamina}`,
      fromFountain: `+${bonuses.maxStaminaBonus} STM`,
    },
    {
      label: 'Move Speed',
      value: `${Math.round(stats.moveSpeedMult * 100)}%`,
      fromFountain: `+${Math.round((bonuses.moveSpeedMult - 1) * 100)}%`,
    },
    {
      label: 'Attack Speed',
      value: `${Math.round((1 / stats.attackSpeedMult) * 100)}%`,
      fromFountain: `${Math.round((1 / bonuses.attackSpeedMult - 1) * 100)}% faster`,
    },
    {
      label: 'Damage Resist',
      value: `${Math.round((1 - stats.damageTakenMult) * 100)}%`,
      fromFountain: `-${Math.round((1 - bonuses.damageTakenMult) * 100)}% taken`,
    },
    {
      label: 'Combat Regen',
      value: `${stats.combatHpRegen.toFixed(1)}/s`,
      fromFountain: `+${bonuses.combatHpRegen.toFixed(1)} HP/s`,
    },
    {
      label: 'Healing Bonus',
      value: `${Math.round(stats.healingMult * 100)}%`,
      fromFountain: `+${Math.round((bonuses.healingMult - 1) * 100)}%`,
    },
    {
      label: 'Skill Rune Tier',
      value: `Tier ${bonuses.runeTierUnlocked}`,
      fromFountain: `Max T${bonuses.runeTierUnlocked}`,
    },
  ];

  const getCategoryIcon = (cat: FountainCategory) => {
    switch (cat) {
      case 'offense':
        return <Swords className="h-3.5 w-3.5" />;
      case 'defense':
        return <Shield className="h-3.5 w-3.5" />;
      case 'survival':
        return <Wind className="h-3.5 w-3.5" />;
      case 'special':
        return <Zap className="h-3.5 w-3.5" />;
    }
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label="Worship Spring Water Sanctuary"
      className="pointer-events-none fixed inset-0 z-50 flex justify-end"
    >
      {/* Right-Docked Sanctuary Parchment Drawer (46% width band so 3D Fountain & Hero stay clear on left) */}
      <aside
        className="pointer-events-auto flex h-full w-[clamp(270px,46vw,440px)] max-w-[92vw] flex-col border-l border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/96 via-[#e9dfcc]/96 to-[#dfd3bc]/96 text-[#3a3126] shadow-[-16px_0_48px_rgba(0,0,0,0.45)] backdrop-blur-md"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        {/* Compact Horizontal-Crest Header & Progress Bar */}
        <header className="relative shrink-0 border-b border-[#cbbba0] bg-gradient-to-b from-[#d7cab2]/75 to-transparent px-[clamp(10px,2.5%,16px)] pt-[clamp(8px,2dvh,14px)] pb-[clamp(6px,1.6dvh,10px)]">
          <div className="flex items-center gap-[clamp(8px,2.2%,12px)]">
            {/* Circular Statue Level Crest */}
            <div className="flex h-[clamp(38px,10.5dvh,56px)] w-[clamp(38px,10.5dvh,56px)] shrink-0 flex-col items-center justify-center rounded-full border-2 border-[#bfa77c] bg-[#faf6ee] shadow-sm">
              <span className="text-[clamp(8px,2dvh,10px)] leading-none font-semibold tracking-wide text-[#75654f]">
                Lv.
              </span>
              <span className="font-display text-[clamp(14px,4dvh,22px)] leading-none font-extrabold text-[#3c3226]">
                {statueLevel}
              </span>
            </div>

            {/* Title, Tier & Worship Progress Bar */}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="font-display truncate text-[clamp(11px,3dvh,15px)] leading-tight font-bold text-[#352c21]">
                    {currentStatueDef.name}
                  </h1>
                  <div className="truncate text-[clamp(9.5px,2.2dvh,11px)] font-medium text-[#6e5f4b]">
                    {FOUNTAIN_TIER_LABELS[bonuses.visualTier]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Leave Fountain"
                  className="flex h-[clamp(28px,7.8dvh,38px)] w-[clamp(28px,7.8dvh,38px)] shrink-0 items-center justify-center rounded-full border border-[#bfb095] bg-[#f5efe2]/85 text-[#5c4f3d] transition-colors hover:bg-white active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Worship Progress Bar */}
              <div className="mt-[clamp(3px,0.9dvh,6px)]">
                <div className="flex items-center justify-between gap-2 text-[clamp(9px,2.1dvh,11px)] font-semibold text-[#5a4d3c]">
                  <span className="truncate">Worship Sanctuary</span>
                  <span className="font-mono-num shrink-0">
                    {isMaxLevel
                      ? `Max (${MAX_STATUE_LEVEL}/${MAX_STATUE_LEVEL})`
                      : `Shards ${offeringProgress}/${shardsNeededForNext}`}
                  </span>
                </div>
                <div className="mt-0.5 h-[clamp(5px,1.4dvh,8px)] w-full overflow-hidden rounded-full bg-[#c9bda5] shadow-inner">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#06b6d4] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Clean 3-Tab Switcher */}
          <nav
            aria-label="Fountain Sections"
            className="mt-[clamp(6px,1.6dvh,10px)] grid grid-cols-3 gap-1 rounded-lg bg-[#d5c8b0]/75 p-0.5"
          >
            {(
              [
                { id: 'worship', label: 'Worship' },
                { id: 'blessings', label: 'Blessings' },
                { id: 'stats', label: 'Stats' },
              ] as const
            ).map((t) => {
              const active = mainTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setMainTab(t.id);
                    setFeedback(null);
                  }}
                  className={`min-h-[clamp(28px,7.4dvh,36px)] rounded-md px-2 py-0.5 text-[clamp(10px,2.5dvh,12px)] font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#faf6ee] text-[#2e261c] shadow-sm'
                      : 'text-[#665743] hover:text-[#2e261c]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Feedback Notice */}
        {feedback && (
          <div className="mx-[clamp(10px,2.5%,16px)] mt-[clamp(4px,1.2dvh,8px)] shrink-0 rounded-lg border border-[#38bdf8]/60 bg-[#e0f2fe]/95 px-2.5 py-1 text-[clamp(10px,2.3dvh,12px)] font-semibold text-[#0c4a6e]">
            {feedback}
          </div>
        )}

        {/* Scrollable Content Area */}
        <div className="min-h-0 flex-1 overflow-y-auto px-[clamp(10px,2.5%,16px)] py-[clamp(6px,1.6dvh,10px)] [-webkit-overflow-scrolling:touch]">
          {mainTab === 'worship' && (
            <div className="space-y-[clamp(6px,1.5dvh,10px)]">
              {/* Centered Section Header + Level Inspector */}
              <div className="flex items-center justify-between border-b border-[#d4c7af] pb-1">
                <button
                  type="button"
                  disabled={inspectLevel <= 2}
                  onClick={() => setInspectLevel((v) => Math.max(2, v - 1))}
                  aria-label="Previous Statue Level"
                  className="flex h-[clamp(26px,7dvh,32px)] w-[clamp(26px,7dvh,32px)] items-center justify-center rounded-md text-[#5c4f3d] hover:bg-[#ded3bd] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="text-center">
                  <div className="font-display text-[clamp(10.5px,2.6dvh,13.5px)] font-bold text-[#3f3528]">
                    Fountain&apos;s Rewards · Lv. {inspectLevel}
                  </div>
                  <div className="text-[clamp(9px,2.2dvh,11px)] text-[#73644f]">{inspectDef.name}</div>
                </div>
                <button
                  type="button"
                  disabled={inspectLevel >= MAX_STATUE_LEVEL}
                  onClick={() => setInspectLevel((v) => Math.min(MAX_STATUE_LEVEL, v + 1))}
                  aria-label="Next Statue Level"
                  className="flex h-[clamp(26px,7dvh,32px)] w-[clamp(26px,7dvh,32px)] items-center justify-center rounded-md text-[#5c4f3d] hover:bg-[#ded3bd] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {/* Statue's Rewards List */}
              <div className="space-y-[clamp(4px,1.2dvh,6px)]">
                {/* 1. Empowered Sanctuary Stats & Blessing Cap */}
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[clamp(8px,2%,12px)] py-[clamp(5px,1.4dvh,8px)]">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-[clamp(28px,7.5dvh,36px)] w-[clamp(28px,7.5dvh,36px)] shrink-0 items-center justify-center rounded-md border border-[#cbbba0] bg-[#ebe2cf] text-[#0284c7]">
                      <Droplets className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[clamp(10.5px,2.5dvh,12px)] font-bold text-[#352c21]">
                        Sanctuary Power &amp; Cap {Math.round(inspectDef.blessingCapRatio * 100)}%
                      </div>
                      <div className="text-[11px] leading-snug text-[#6b5c48]">
                        {inspectDef.statDeltaLabel}
                      </div>
                    </div>
                  </div>
                  {inspectUnlocked ? (
                    <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Lock className="h-4 w-4 shrink-0 text-[#b4a68d]" />
                  )}
                </div>

                {/* 2. Radiant Apo Shards */}
                {inspectDef.rewardRadiant > 0 && (
                  <div className="flex items-center justify-between gap-2.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#cbbba0] bg-[#ebe2cf] text-amber-600">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono-num text-xs font-bold text-[#352c21]">
                          Radiant Apo Shard × {inspectDef.rewardRadiant}
                        </div>
                        <div className="text-[11px] text-[#6b5c48]">
                          Empowers high-tier Special Arts
                        </div>
                      </div>
                    </div>
                    {inspectUnlocked ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 text-[#b4a68d]" />
                    )}
                  </div>
                )}

                {/* 3. Mastery XP */}
                {inspectDef.rewardMastery > 0 && (
                  <div className="flex items-center justify-between gap-2.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#cbbba0] bg-[#ebe2cf] text-amber-700">
                        <Award className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono-num text-xs font-bold text-[#352c21]">
                          Mastery XP × {inspectDef.rewardMastery}
                        </div>
                        <div className="text-[11px] text-[#6b5c48]">
                          Raises account-wide ATK &amp; HP
                        </div>
                      </div>
                    </div>
                    {inspectUnlocked ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 text-[#b4a68d]" />
                    )}
                  </div>
                )}

                {/* 4. Reforge Cores / Awakening Shards / Rune Tier */}
                {(inspectDef.rewardReforgeCores > 0 ||
                  inspectDef.rewardAwakeningShards > 0 ||
                  inspectDef.stats.runeTier > prevInspectDef.stats.runeTier) && (
                  <div className="flex items-center justify-between gap-2.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#cbbba0] bg-[#ebe2cf] text-violet-700">
                        <Zap className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono-num text-xs font-bold text-[#352c21]">
                          {[
                            inspectDef.rewardReforgeCores > 0
                              ? `Reforge Core × ${inspectDef.rewardReforgeCores}`
                              : null,
                            inspectDef.rewardAwakeningShards > 0
                              ? `Awakening Shard × ${inspectDef.rewardAwakeningShards}`
                              : null,
                            inspectDef.stats.runeTier > prevInspectDef.stats.runeTier
                              ? `Skill Rune Tier ${inspectDef.stats.runeTier}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        <div className="text-[11px] text-[#6b5c48]">
                          Sanctuary Ascension Milestone
                        </div>
                      </div>
                    </div>
                    {inspectUnlocked ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Lock className="h-4 w-4 shrink-0 text-[#b4a68d]" />
                    )}
                  </div>
                )}
              </div>

              {/* Compact Current Active Sanctuary Summary */}
              <div className="rounded-lg border border-[#cbbba0] bg-[#e5dac4]/70 px-3 py-2 text-[11px] text-[#4c4031]">
                <div className="font-bold text-[#352c21]">
                  Active Lv. {statueLevel} Empowerment
                </div>
                <div className="mt-0.5 leading-snug">
                  {currentStatueDef.summary} · +{bonuses.harmonyPct}% Blessing Harmony
                </div>
              </div>
            </div>
          )}

          {mainTab === 'blessings' && (
            <div className="space-y-2.5">
              {/* Resource & Harmony Readout */}
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#d4c7af] pb-2 text-xs">
                <div className="font-mono-num font-bold text-[#0369a1]">
                  EXP {rpg.bankedExp.toLocaleString()}
                </div>
                <div className="font-mono-num font-bold text-amber-700">
                  Radiant {rpg.radiantShards}
                </div>
                <div className="text-[11px] font-semibold text-[#5c4f3d]">
                  Harmony +{bonuses.harmonyPct}%
                </div>
              </div>

              {/* Category Filter Strip */}
              <div className="flex gap-1 overflow-x-auto pb-0.5">
                {BLESSING_FILTERS.map((f) => {
                  const active = blessingFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBlessingFilter(f.id)}
                      className={`min-h-[clamp(26px,7dvh,34px)] shrink-0 rounded-md border px-2.5 py-0.5 text-[clamp(10px,2.3dvh,11.5px)] font-bold whitespace-nowrap transition-colors ${
                        active
                          ? 'border-[#0891b2] bg-[#0891b2] text-white'
                          : 'border-[#cbbba0] bg-[#f7f2e7]/80 text-[#5c4f3d] hover:bg-[#faf6ee]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {/* Blessing Upgrade List */}
              <div className="space-y-[clamp(5px,1.4dvh,8px)]">
                {filteredUpgrades.map((def) => {
                  const rank = Math.max(0, Math.floor(rpg.fountainRanks[def.id] ?? 0));
                  const allowedMax = getAllowedBlessingRank(def, statueLevel);
                  const maxed = rank >= def.maxRank;
                  const cappedByStatue = !maxed && rank >= allowedMax;
                  const reqStatueLv = cappedByStatue
                    ? getRequiredStatueLevelForRank(def, rank + 1)
                    : statueLevel;
                  const cost = getFountainUpgradeCost(def, rank, statueLevel);
                  const meta = FOUNTAIN_CATEGORY_META[def.category];

                  const canAfford =
                    inLobby &&
                    !maxed &&
                    !cappedByStatue &&
                    rpg.bankedExp >= cost.exp &&
                    rpg.radiantShards >= cost.radiantShards;

                  return (
                    <div
                      key={def.id}
                      className="rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/92 p-[clamp(7px,1.8dvh,10px)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span style={{ color: meta.accent }}>
                            {getCategoryIcon(def.category)}
                          </span>
                          <span className="font-display truncate text-[clamp(10.5px,2.5dvh,12px)] font-extrabold text-[#352c21]">
                            {def.name}
                          </span>
                        </div>
                        <span className="font-mono-num shrink-0 text-[clamp(10px,2.3dvh,11px)] font-bold text-[#5c4f3d]">
                          R{rank}/{def.maxRank}
                        </span>
                      </div>

                      <p className="mt-0.5 text-[clamp(9.5px,2.2dvh,11px)] leading-snug text-[#685946]">
                        {def.description}
                      </p>

                      <div className="mt-1 text-[clamp(10px,2.3dvh,11px)] font-bold" style={{ color: meta.accent }}>
                        {def.perRankSummary(rank === 0 && def.category === 'special' ? 0 : rank || 1)}
                        {!maxed && rank > 0 && (
                          <span className="ml-1.5 font-normal text-[#73644f]">
                            → {def.perRankSummary(rank + 1)}
                          </span>
                        )}
                      </div>

                      <div className="mt-[clamp(4px,1.2dvh,8px)] flex items-center justify-between gap-2 border-t border-[#e3d8c4] pt-[clamp(4px,1.2dvh,8px)]">
                        {maxed ? (
                          <span className="text-[11px] font-bold text-emerald-700">
                            Max Blessing Empowered
                          </span>
                        ) : cappedByStatue ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                            <Lock className="h-3 w-3" />
                            <span>Requires Statue Lv. {reqStatueLv}</span>
                          </span>
                        ) : (
                          <div className="font-mono-num flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span
                              className={
                                rpg.bankedExp >= cost.exp ? 'text-[#0369a1]' : 'text-red-600'
                              }
                            >
                              {cost.exp} EXP
                            </span>
                            {cost.radiantShards > 0 && (
                              <>
                                <span className="text-[#b4a68d]" aria-hidden="true">
                                  ·
                                </span>
                                <span
                                  className={
                                    rpg.radiantShards >= cost.radiantShards
                                      ? 'text-amber-700'
                                      : 'text-red-600'
                                  }
                                >
                                  {cost.radiantShards} Radiant
                                </span>
                              </>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => handleBuyUpgrade(def.id)}
                          className="inline-flex min-h-[clamp(30px,7.8dvh,38px)] shrink-0 items-center gap-1 rounded-md px-3 py-1 text-[clamp(10px,2.4dvh,12px)] font-bold whitespace-nowrap text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-[#cfc3ad] disabled:text-[#7c6d58]"
                          style={canAfford ? { backgroundColor: meta.accent } : undefined}
                        >
                          {maxed ? (
                            <span>Maxed</span>
                          ) : cappedByStatue ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>Lv. {reqStatueLv}</span>
                            </>
                          ) : (
                            <>
                              <span>
                                {rank === 0 && def.category === 'special' ? 'Unlock' : 'Empower'}
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {mainTab === 'stats' && (
            <div className="space-y-2.5">
              <div className="border-b border-[#d4c7af] pb-1.5">
                <div className="font-display text-xs font-bold text-[#352c21] sm:text-sm">
                  Empowered Combat Stats
                </div>
                <div className="text-[11px] text-[#6b5c48]">
                  Combined Statue Lv. {statueLevel} + {bonuses.totalRanks} Blessing Ranks (+
                  {bonuses.harmonyPct}% Harmony)
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-1.5">
                {statRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-3 py-1.5 text-xs"
                  >
                    <div>
                      <dt className="font-semibold text-[#4a3e30]">{row.label}</dt>
                      <div className="text-[10px] text-[#75654f]">Fountain: {row.fromFountain}</div>
                    </div>
                    <dd className="font-mono-num text-sm font-extrabold text-[#0369a1]">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        {/* Pinned Compact Bottom Offering & Action Bar */}
        <footer className="shrink-0 border-t border-[#cbbba0] bg-[#dfd3bc]/95 px-[clamp(10px,2.5%,16px)] py-[clamp(6px,1.6dvh,10px)]">
          {mainTab === 'worship' ? (
            <>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#cbbba0] bg-[#f5efe2]/90 px-[clamp(8px,2%,10px)] py-[clamp(4px,1.1dvh,6px)]">
                <div className="flex items-center gap-2">
                  <div className="flex h-[clamp(26px,7dvh,36px)] w-[clamp(26px,7dvh,36px)] shrink-0 items-center justify-center rounded-md border border-[#cbbba0] bg-[#e5dac4]">
                    <ItemArtwork
                      kind="shard"
                      itemId="apo"
                      alt="Apo Shard"
                      sizeClass="h-[clamp(18px,5dvh,26px)] w-[clamp(18px,5dvh,26px)]"
                      accentColor="#0891b2"
                    />
                  </div>
                  <div className="font-mono-num text-[clamp(11px,2.8dvh,14px)] leading-tight font-extrabold text-[#352c21]">
                    Owned × {rpg.apoShards}
                  </div>
                </div>
                <div className="text-right text-[clamp(9.5px,2.3dvh,11px)] font-semibold text-[#5a4d3c]">
                  {isMaxLevel ? (
                    <span className="text-emerald-700">Sanctuary Maxed</span>
                  ) : (
                    <span className="font-mono-num">
                      {remainingForNext} needed for Lv. {statueLevel + 1}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-[clamp(6px,1.5dvh,10px)] grid grid-cols-3 gap-[1.5%]">
                <button
                  type="button"
                  disabled={!canOffer}
                  onClick={() => handleOfferShards(1)}
                  className="min-h-[clamp(34px,8.8dvh,44px)] rounded-full border border-[#0e7490] bg-[#0891b2] px-2 text-[clamp(10.5px,2.5dvh,12px)] font-bold whitespace-nowrap text-white shadow-sm transition-transform hover:bg-[#0e7490] active:scale-95 disabled:cursor-not-allowed disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
                >
                  Offer
                </button>
                <button
                  type="button"
                  disabled={!canOffer}
                  onClick={() => handleOfferShards('all')}
                  className="min-h-[clamp(34px,8.8dvh,44px)] rounded-full border border-[#b49d76] bg-[#faf6ee] px-2 text-[clamp(10.5px,2.5dvh,12px)] font-bold whitespace-nowrap text-[#3a3126] shadow-sm transition-transform hover:bg-white active:scale-95 disabled:cursor-not-allowed disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
                >
                  Offer All
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[clamp(34px,8.8dvh,44px)] rounded-full border border-[#b49d76] bg-[#faf6ee] px-2 text-[clamp(10.5px,2.5dvh,12px)] font-bold whitespace-nowrap text-[#3a3126] shadow-sm transition-transform hover:bg-white active:scale-95"
                >
                  Leave
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono-num text-[clamp(10px,2.4dvh,11.5px)] font-semibold text-[#5c4f3d]">
                <span>EXP {rpg.bankedExp.toLocaleString()}</span>
                <span className="mx-1.5 text-[#a89a81]" aria-hidden="true">
                  ·
                </span>
                <span>Shards {rpg.apoShards}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[clamp(32px,8.5dvh,42px)] rounded-full border border-[#b49d76] bg-[#faf6ee] px-4 text-[clamp(10.5px,2.5dvh,12px)] font-bold whitespace-nowrap text-[#3a3126] shadow-sm transition-transform hover:bg-white active:scale-95"
              >
                Leave
              </button>
            </div>
          )}
        </footer>
      </aside>
    </div>
  );
};
