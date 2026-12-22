import React, { useEffect, useState } from 'react';
import {
  CheckSealIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseRuneIcon,
  CombatSwordsIcon,
  ExternalArrowIcon,
  FountainChaliceIcon,
  GaleWindIcon,
  LightningSurgeIcon,
  PadlockLockedIcon,
  RelicAwardIcon,
  ShieldCrestIcon,
  SparkleStarIcon,
} from './FantasyIcons';
import {
  FOUNTAIN_CATEGORY_META,
  FOUNTAIN_RUN_BUFFS,
  FOUNTAIN_TIER_LABELS,
  FOUNTAIN_UPGRADES,
  FountainCategory,
  MAX_ACTIVE_RUN_BUFFS,
  MAX_STATUE_LEVEL,
  PlayZone,
  RunBuffId,
  STATUE_LEVELS,
  computeFountainBonuses,
  getAllowedBlessingRank,
  getEffectiveBlessingMaxRank,
  getFountainUpgradeCost,
  getRequiredStatueLevelForRank,
  getStatueLevelDef,
  purchaseFountainUpgrade,
} from '../game/fountain';
import {
  RpgState,
  StatBlock,
  extendRunBuffWave,
  offerStatueShards,
  purchaseFountainRunBuff,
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

type FountainMainTab = 'offerings' | 'blessings' | 'runbuffs';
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
  stats: _stats,
  activeZone,
  onRpgChange,
  onClose,
}) => {
  const statueLevel = Math.max(1, Math.min(MAX_STATUE_LEVEL, rpg.fountainStatueLevel ?? 1));
  const offeringProgress = Math.max(0, rpg.fountainOfferingProgress ?? 0);

  const [mainTab, setMainTab] = useState<FountainMainTab>('offerings');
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

  const handleBuyRunBuff = (buffId: RunBuffId) => {
    const res = purchaseFountainRunBuff(rpg, buffId, activeZone);
    if (!res.ok) {
      setFeedback(res.reason);
      return;
    }
    const def = FOUNTAIN_RUN_BUFFS.find((b) => b.id === buffId);
    setFeedback(
      res.refreshed
        ? `Refreshed ${def?.name ?? 'Run Buff'} to 1 Combat Zone wave.`
        : `Imbued ${def?.name ?? 'Run Buff'} for 1 Combat Zone wave.`
    );
    onRpgChange(res.next, true);
  };

  const handleExtendRunBuff = (buffId: RunBuffId) => {
    const res = extendRunBuffWave(rpg, buffId, activeZone);
    if (!res.ok) {
      setFeedback(res.reason);
      return;
    }
    const def = FOUNTAIN_RUN_BUFFS.find((b) => b.id === buffId);
    setFeedback(`Extended ${def?.name ?? 'Run Buff'} by +1 wave (Cost: 2 Radiant Shards).`);
    onRpgChange(res.next, true);
  };

  const activeRunBuffs = rpg.activeRunBuffs ?? [];

  const filteredUpgrades =
    blessingFilter === 'all'
      ? FOUNTAIN_UPGRADES
      : FOUNTAIN_UPGRADES.filter((u) => u.category === blessingFilter);

  const canOffer = inLobby && !isMaxLevel && rpg.apoShards > 0;
  const remainingForNext = isMaxLevel ? 0 : Math.max(0, shardsNeededForNext - offeringProgress);

  const getCategoryIcon = (cat: FountainCategory) => {
    switch (cat) {
      case 'offense':
        return <CombatSwordsIcon className="h-3.5 w-3.5" />;
      case 'defense':
        return <ShieldCrestIcon className="h-3.5 w-3.5" />;
      case 'survival':
        return <GaleWindIcon className="h-3.5 w-3.5" />;
      case 'special':
        return <LightningSurgeIcon className="h-3.5 w-3.5" />;
    }
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label="Offerings Spring Water Sanctuary"
      className="pointer-events-none fixed inset-0 z-50 flex justify-end"
    >
      {/* Right-Docked Sanctuary Parchment Drawer (46% width band so 3D Fountain & Hero stay clear on left) */}
      <aside
        className="pointer-events-auto flex h-full w-[clamp(300px,42vw,440px)] max-w-[92vw] flex-col border-l border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 text-[#3a3126] shadow-[-16px_0_48px_rgba(0,0,0,0.45)]"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        }}
      >
        {/* Compact Horizontal-Crest Header & Progress Bar */}
        <header className="relative shrink-0 border-b border-[#cbbba0] bg-gradient-to-b from-[#d7cab2]/75 to-transparent px-3.5 pt-2.5 pb-2">
          <div className="flex items-center gap-2.5">
            {/* Circular Statue Level Crest */}
            <div className="flex aspect-square h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-full border-2 border-[#bfa77c] bg-[#faf6ee] shadow-sm">
              <span className="text-[9px] leading-none font-semibold tracking-wide text-[#75654f]">
                Lv.
              </span>
              <span className="font-display text-[17px] leading-none font-extrabold text-[#3c3226]">
                {statueLevel}
              </span>
            </div>

            {/* Title, Tier & Offerings Progress Bar */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="font-display truncate text-[13.5px] leading-tight font-bold text-[#352c21]">
                    {currentStatueDef.name}
                  </h1>
                  <div className="truncate text-[10.5px] font-medium text-[#6e5f4b]">
                    {FOUNTAIN_TIER_LABELS[bonuses.visualTier]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Leave Fountain"
                  className="ui-square-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-[#bfb095] bg-[#f5efe2]/90 text-[#5c4f3d] transition-colors hover:bg-white active:scale-95"
                >
                  <CloseRuneIcon className="h-4 w-4" />
                </button>
              </div>

              {/* Offerings Progress Bar */}
              <div className="mt-1">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold text-[#5a4d3c]">
                  <span className="whitespace-nowrap">Sanctuary Offerings</span>
                  <span className="font-mono-num shrink-0 whitespace-nowrap">
                    {isMaxLevel
                      ? `Max (${MAX_STATUE_LEVEL}/${MAX_STATUE_LEVEL}) · 2× Caps`
                      : `Shards ${offeringProgress}/${shardsNeededForNext}`}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#c9bda5] shadow-inner">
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
            className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-[#d5c8b0]/75 p-0.5"
          >
            {(
              [
                { id: 'offerings', label: 'Offerings' },
                { id: 'blessings', label: 'Blessings' },
                { id: 'runbuffs', label: 'Run Buffs' },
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
                  className={`ui-hit-floor min-h-[36px] rounded-md px-2 text-[11.5px] font-bold whitespace-nowrap transition-colors ${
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
          <div className="mx-[calc(14*var(--ui-u))] mt-[calc(6*var(--ui-u))] shrink-0 rounded-[calc(8*var(--ui-u))] border border-[#38bdf8]/60 bg-[#e0f2fe]/95 px-[calc(10*var(--ui-u))] py-[calc(5*var(--ui-u))] text-[max(10px,calc(11.5*var(--ui-u)))] font-semibold text-[#0c4a6e]">
            {feedback}
          </div>
        )}

        {/* Scrollable Content Area */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-2.5 [-webkit-overflow-scrolling:touch]">
          {mainTab === 'offerings' && (
            <div className="space-y-2">
              {/* Centered Section Header + Level Inspector */}
              <div className="flex items-center justify-between border-b border-[#d4c7af] pb-1.5">
                <button
                  type="button"
                  disabled={inspectLevel <= 2}
                  onClick={() => setInspectLevel((v) => Math.max(2, v - 1))}
                  aria-label="Previous Statue Level"
                  className="ui-square-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-[#5c4f3d] hover:bg-[#ded3bd] disabled:opacity-35"
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                </button>
                <div className="min-w-0 px-1 text-center">
                  <div className="font-display text-[12.5px] font-bold text-[#3f3528]">
                    Fountain&apos;s Rewards · Lv. {inspectLevel}
                  </div>
                  <div className="truncate text-[10.5px] text-[#73644f]">{inspectDef.name}</div>
                </div>
                <button
                  type="button"
                  disabled={inspectLevel >= MAX_STATUE_LEVEL}
                  onClick={() => setInspectLevel((v) => Math.min(MAX_STATUE_LEVEL, v + 1))}
                  aria-label="Next Statue Level"
                  className="ui-square-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-[#5c4f3d] hover:bg-[#ded3bd] disabled:opacity-35"
                >
                  <ChevronRightIcon className="h-4 w-4" />
                </button>
              </div>

              {/* Statue's Rewards List */}
              <div className="space-y-1.5">
                {/* 1. Empowered Sanctuary Stats & Blessing Cap */}
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex aspect-square h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#cbbba0] bg-[#ebe2cf] text-[#0284c7]">
                      <FountainChaliceIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] leading-tight font-bold text-[#352c21]">
                        Sanctuary Power &amp; Cap {Math.round(inspectDef.blessingCapRatio * 100)}%
                      </div>
                      <div className="text-[10.5px] leading-snug text-[#6b5c48]">
                        {inspectDef.statDeltaLabel}
                      </div>
                    </div>
                  </div>
                  {inspectUnlocked ? (
                    <CheckSealIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-emerald-600" />
                  ) : (
                    <PadlockLockedIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-[#b4a68d]" />
                  )}
                </div>

                {/* 2. Radiant Apo Shards */}
                {inspectDef.rewardRadiant > 0 && (
                  <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(10*var(--ui-u))] py-[calc(8*var(--ui-u))]">
                    <div className="flex min-w-0 items-center gap-[calc(10*var(--ui-u))]">
                      <div className="flex aspect-square h-[max(32px,calc(36*var(--ui-u)))] w-[max(32px,calc(36*var(--ui-u)))] shrink-0 items-center justify-center rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#ebe2cf] text-amber-600">
                        <SparkleStarIcon className="h-[max(15px,calc(17*var(--ui-u)))] w-[max(15px,calc(17*var(--ui-u)))]" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono-num text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#352c21]">
                          Radiant Apo Shard × {inspectDef.rewardRadiant}
                        </div>
                        <div className="text-[max(10px,calc(11*var(--ui-u)))] text-[#6b5c48]">
                          Empowers high-tier Special Arts
                        </div>
                      </div>
                    </div>
                    {inspectUnlocked ? (
                      <CheckSealIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-emerald-600" />
                    ) : (
                      <PadlockLockedIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-[#b4a68d]" />
                    )}
                  </div>
                )}

                {/* 3. Mastery XP */}
                {inspectDef.rewardMastery > 0 && (
                  <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(10*var(--ui-u))] py-[calc(8*var(--ui-u))]">
                    <div className="flex min-w-0 items-center gap-[calc(10*var(--ui-u))]">
                      <div className="flex aspect-square h-[max(32px,calc(36*var(--ui-u)))] w-[max(32px,calc(36*var(--ui-u)))] shrink-0 items-center justify-center rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#ebe2cf] text-amber-700">
                        <RelicAwardIcon className="h-[max(15px,calc(17*var(--ui-u)))] w-[max(15px,calc(17*var(--ui-u)))]" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono-num text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#352c21]">
                          Mastery XP × {inspectDef.rewardMastery}
                        </div>
                        <div className="text-[max(10px,calc(11*var(--ui-u)))] text-[#6b5c48]">
                          Raises account-wide ATK &amp; HP
                        </div>
                      </div>
                    </div>
                    {inspectUnlocked ? (
                      <CheckSealIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-emerald-600" />
                    ) : (
                      <PadlockLockedIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-[#b4a68d]" />
                    )}
                  </div>
                )}

                {/* 4. Reforge Cores / Awakening Shards / Rune Tier */}
                {(inspectDef.rewardReforgeCores > 0 ||
                  inspectDef.rewardAwakeningShards > 0 ||
                  inspectDef.stats.runeTier > prevInspectDef.stats.runeTier) && (
                  <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(10*var(--ui-u))] py-[calc(8*var(--ui-u))]">
                    <div className="flex min-w-0 items-center gap-[calc(10*var(--ui-u))]">
                      <div className="flex aspect-square h-[max(32px,calc(36*var(--ui-u)))] w-[max(32px,calc(36*var(--ui-u)))] shrink-0 items-center justify-center rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#ebe2cf] text-violet-700">
                        <LightningSurgeIcon className="h-[max(15px,calc(17*var(--ui-u)))] w-[max(15px,calc(17*var(--ui-u)))]" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono-num text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#352c21]">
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
                        <div className="text-[max(10px,calc(11*var(--ui-u)))] text-[#6b5c48]">
                          Sanctuary Ascension Milestone
                        </div>
                      </div>
                    </div>
                    {inspectUnlocked ? (
                      <CheckSealIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-emerald-600" />
                    ) : (
                      <PadlockLockedIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-[#b4a68d]" />
                    )}
                  </div>
                )}
              </div>

              {/* Compact Current Active Sanctuary Summary */}
              <div className="rounded-[calc(8*var(--ui-u))] border border-[#cbbba0] bg-[#e5dac4]/70 px-[calc(12*var(--ui-u))] py-[calc(8*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] text-[#4c4031]">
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
            <div className="space-y-[calc(10*var(--ui-u))]">
              {/* Resource & Harmony Readout */}
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#d4c7af] pb-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))]">
                <div className="font-mono-num font-bold text-[#0369a1]">
                  EXP {rpg.bankedExp.toLocaleString()}
                </div>
                <div className="font-mono-num font-bold text-amber-700">
                  Radiant {rpg.radiantShards}
                </div>
                <div className="text-[max(10px,calc(11*var(--ui-u)))] font-semibold text-[#5c4f3d]">
                  Harmony +{bonuses.harmonyPct}%
                </div>
              </div>

              {/* Category Filter Strip */}
              <div className="flex gap-[calc(4*var(--ui-u))] overflow-x-auto pb-0.5">
                {BLESSING_FILTERS.map((f) => {
                  const active = blessingFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBlessingFilter(f.id)}
                      className={`ui-hit-floor min-h-[max(34px,calc(36*var(--ui-u)))] shrink-0 rounded-[calc(6*var(--ui-u))] border px-[calc(10*var(--ui-u))] text-[max(10px,calc(11.5*var(--ui-u)))] font-bold whitespace-nowrap transition-colors ${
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
              <div className="space-y-[calc(8*var(--ui-u))]">
                {filteredUpgrades.map((def) => {
                  const rank = Math.max(0, Math.floor(rpg.fountainRanks[def.id] ?? 0));
                  const effectiveMax = getEffectiveBlessingMaxRank(def, statueLevel);
                  const allowedMax = getAllowedBlessingRank(def, statueLevel);
                  const maxed = rank >= effectiveMax;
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
                      className="rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/92 p-[calc(10*var(--ui-u))]"
                    >
                      <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))]">
                        <div className="flex min-w-0 items-center gap-[calc(6*var(--ui-u))]">
                          <span style={{ color: meta.accent }}>
                            {getCategoryIcon(def.category)}
                          </span>
                          <span className="font-display truncate text-[max(11px,calc(12.5*var(--ui-u)))] font-extrabold text-[#352c21]">
                            {def.name}
                          </span>
                        </div>
                        <span className="font-mono-num shrink-0 text-[max(10px,calc(11*var(--ui-u)))] font-bold text-[#5c4f3d]">
                          R{rank}/{effectiveMax}
                        </span>
                      </div>

                      <p className="mt-0.5 text-[max(10px,calc(11*var(--ui-u)))] leading-snug text-[#685946]">
                        {def.description}
                      </p>

                      <div className="mt-1 text-[max(10px,calc(11*var(--ui-u)))] font-bold" style={{ color: meta.accent }}>
                        {def.perRankSummary(rank === 0 && def.category === 'special' ? 0 : rank || 1)}
                        {!maxed && rank > 0 && (
                          <span className="ml-1.5 font-normal text-[#73644f]">
                            → {def.perRankSummary(rank + 1)}
                          </span>
                        )}
                      </div>

                      <div className="mt-[calc(8*var(--ui-u))] flex items-center justify-between gap-[calc(8*var(--ui-u))] border-t border-[#e3d8c4] pt-[calc(8*var(--ui-u))]">
                        {maxed ? (
                          <span className="text-[max(10px,calc(11*var(--ui-u)))] font-bold text-emerald-700">
                            Max Blessing Empowered
                          </span>
                        ) : cappedByStatue ? (
                          <span className="inline-flex items-center gap-1 text-[max(10px,calc(11*var(--ui-u)))] font-semibold text-amber-800">
                            <PadlockLockedIcon className="h-[max(12px,calc(12*var(--ui-u)))] w-[max(12px,calc(12*var(--ui-u)))]" />
                            <span>Requires Statue Lv. {reqStatueLv}</span>
                          </span>
                        ) : (
                          <div className="font-mono-num flex flex-wrap items-center gap-[calc(6*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] font-bold">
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
                          className="inline-flex min-h-[var(--ui-hit-min)] shrink-0 items-center gap-[calc(4*var(--ui-u))] rounded-[calc(8*var(--ui-u))] px-[calc(12*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-bold whitespace-nowrap text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-[#cfc3ad] disabled:text-[#7c6d58]"
                          style={canAfford ? { backgroundColor: meta.accent } : undefined}
                        >
                          {maxed ? (
                            <span>Maxed</span>
                          ) : cappedByStatue ? (
                            <>
                              <PadlockLockedIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                              <span>Lv. {reqStatueLv}</span>
                            </>
                          ) : (
                            <>
                              <span>
                                {rank === 0 && def.category === 'special' ? 'Unlock' : 'Empower'}
                              </span>
                              <ExternalArrowIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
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

          {mainTab === 'runbuffs' && (
            <div className="space-y-[calc(10*var(--ui-u))]">
              <div className="flex flex-wrap items-center justify-between gap-1 border-b border-[#d4c7af] pb-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))]">
                <div className="font-mono-num font-bold text-violet-700">
                  Dust {rpg.materials.aetherDust.toLocaleString()}
                </div>
                <div className="font-mono-num font-bold text-[#0369a1]">
                  Active {activeRunBuffs.length}/{MAX_ACTIVE_RUN_BUFFS}
                </div>
                <div className="text-[max(10px,calc(11*var(--ui-u)))] font-semibold text-emerald-700">
                  Combat Zone Only
                </div>
              </div>

              <div className="rounded-[calc(8*var(--ui-u))] border border-[#cbbba0] bg-[#e5dac4]/70 px-[calc(12*var(--ui-u))] py-[calc(8*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] leading-snug text-[#4c4031]">
                Imbue temporary draughts with Aether Dust before venturing out. Buffs last{' '}
                <strong className="font-bold text-[#352c21]">1 Combat Zone wave</strong> (extendable up to 4 times with Radiant Shards) and are disabled in 1v1 PvP duels.
              </div>

              <div className="space-y-[calc(8*var(--ui-u))]">
                {FOUNTAIN_RUN_BUFFS.map((def) => {
                  const meta = FOUNTAIN_CATEGORY_META[def.category];
                  const activeEntry = activeRunBuffs.find((b) => b.id === def.id);
                  const slotsFull = !activeEntry && activeRunBuffs.length >= MAX_ACTIVE_RUN_BUFFS;
                  const canAfford = rpg.materials.aetherDust >= def.costDust;
                  const canBuy = inLobby && !slotsFull && canAfford;

                  const extendsUsed = activeEntry?.extendsUsed ?? 0;
                  const maxExtends = 4;
                  const canExtend = Boolean(activeEntry) && inLobby && extendsUsed < maxExtends && rpg.radiantShards >= 2;

                  return (
                    <div
                      key={def.id}
                      className={`rounded-[calc(8*var(--ui-u))] border p-[calc(10*var(--ui-u))] ${
                        activeEntry
                          ? 'border-[#0891b2] bg-[#faf6ee] shadow-sm'
                          : 'border-[#d6c9b2] bg-[#f7f2e7]/92'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))]">
                        <div className="flex min-w-0 items-center gap-[calc(6*var(--ui-u))]">
                          <span style={{ color: meta.accent }}>
                            {getCategoryIcon(def.category)}
                          </span>
                          <span className="font-display truncate text-[max(11px,calc(12.5*var(--ui-u)))] font-extrabold text-[#352c21]">
                            {def.name}
                          </span>
                        </div>
                        {activeEntry ? (
                          <span className="font-mono-num shrink-0 text-[max(10px,calc(10.5*var(--ui-u)))] font-bold text-[#0891b2]">
                            Active · {activeEntry.wavesRemaining}w left
                          </span>
                        ) : (
                          <span className="font-mono-num shrink-0 text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold text-[#5c4f3d]">
                            {def.durationWaves} Wave
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 text-[max(10px,calc(11*var(--ui-u)))] leading-snug text-[#685946]">
                        {def.description}
                      </p>

                      <div className="mt-1 text-[max(10px,calc(11*var(--ui-u)))] font-bold" style={{ color: meta.accent }}>
                        {def.effectSummary}
                      </div>

                      <div className="mt-[calc(8*var(--ui-u))] flex items-center justify-between gap-[calc(8*var(--ui-u))] border-t border-[#e3d8c4] pt-[calc(8*var(--ui-u))]">
                        <span
                          className={`font-mono-num text-[max(10px,calc(11*var(--ui-u)))] font-bold ${
                            activeEntry
                              ? rpg.radiantShards >= 2 && extendsUsed < maxExtends
                                ? 'text-amber-700'
                                : 'text-[#8c7a5b]'
                              : canAfford
                              ? 'text-violet-700'
                              : 'text-red-600'
                          }`}
                        >
                          {activeEntry
                            ? extendsUsed >= maxExtends
                              ? 'Max Extended (4/4)'
                              : '2 Radiant / Extend'
                            : `${def.costDust} Aether Dust`}
                        </span>

                        <div className="flex flex-col items-end gap-1">
                          <button
                            type="button"
                            disabled={activeEntry ? !canExtend : !canBuy}
                            onClick={() => (activeEntry ? handleExtendRunBuff(def.id) : handleBuyRunBuff(def.id))}
                            className="inline-flex min-h-[var(--ui-hit-min)] shrink-0 items-center gap-1 rounded-[calc(8*var(--ui-u))] px-[calc(12*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-bold whitespace-nowrap text-white shadow-sm transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-[#cfc3ad] disabled:text-[#7c6d58]"
                            style={
                              (activeEntry ? canExtend : canBuy)
                                ? { backgroundColor: activeEntry ? '#0891b2' : meta.accent }
                                : undefined
                            }
                          >
                            <span>
                              {slotsFull && !activeEntry
                                ? 'Slots Full'
                                : activeEntry
                                ? extendsUsed >= maxExtends
                                  ? 'Max Extended'
                                  : 'Extend'
                                : 'Imbue'}
                            </span>
                          </button>

                          {activeEntry && (
                            <div className="flex w-full items-center gap-0.5 pt-0.5" title={`Wave Extensions: ${extendsUsed}/4`}>
                              {Array.from({ length: maxExtends }).map((_, idx) => (
                                <div
                                  key={idx}
                                  className={`h-1 flex-1 rounded-full transition-colors ${
                                    idx < extendsUsed ? 'bg-[#0891b2]' : 'bg-[#d4c7af]'
                                  }`}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Pinned Compact Bottom Offering & Action Bar */}
        <footer className="shrink-0 border-t border-[#cbbba0] bg-[#dfd3bc]/95 px-3.5 py-2">
          {mainTab === 'offerings' ? (
            <>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#cbbba0] bg-[#f5efe2]/90 px-2.5 py-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex aspect-square h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#cbbba0] bg-[#e5dac4]">
                    <ItemArtwork
                      kind="shard"
                      itemId="apo"
                      alt="Apo Shard"
                      sizeClass="h-6 w-6"
                      accentColor="#0891b2"
                    />
                  </div>
                  <div className="font-mono-num text-[13px] leading-tight font-extrabold text-[#352c21] whitespace-nowrap">
                    Owned × {rpg.apoShards}
                  </div>
                </div>
                <div className="shrink-0 text-right text-[10.5px] font-semibold text-[#5a4d3c] whitespace-nowrap">
                  {isMaxLevel ? (
                    <span className="text-emerald-700">Sanctuary Maxed</span>
                  ) : (
                    <span className="font-mono-num">
                      {remainingForNext} needed for Lv. {statueLevel + 1}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!canOffer}
                  onClick={() => handleOfferShards(1)}
                  className="ui-hit-floor min-h-[40px] rounded-full border border-[#0e7490] bg-[#0891b2] px-2 text-[12px] font-bold whitespace-nowrap text-white shadow-sm transition-transform hover:bg-[#0e7490] active:scale-95 disabled:cursor-not-allowed disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
                >
                  Offer
                </button>
                <button
                  type="button"
                  disabled={!canOffer}
                  onClick={() => handleOfferShards('all')}
                  className="ui-hit-floor min-h-[40px] rounded-full border border-[#b49d76] bg-[#faf6ee] px-2 text-[12px] font-bold whitespace-nowrap text-[#3a3126] shadow-sm transition-transform hover:bg-white active:scale-95 disabled:cursor-not-allowed disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
                >
                  Offer All
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="ui-hit-floor min-h-[40px] rounded-full border border-[#b49d76] bg-[#faf6ee] px-2 text-[12px] font-bold whitespace-nowrap text-[#3a3126] shadow-sm transition-transform hover:bg-white active:scale-95"
                >
                  Leave
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))]">
              <div className="font-mono-num text-[max(10px,calc(11.5*var(--ui-u)))] font-semibold text-[#5c4f3d]">
                <span>EXP {rpg.bankedExp.toLocaleString()}</span>
                <span className="mx-1.5 text-[#a89a81]" aria-hidden="true">
                  ·
                </span>
                <span className="text-violet-700">Dust {rpg.materials.aetherDust.toLocaleString()}</span>
                <span className="mx-1.5 text-[#a89a81]" aria-hidden="true">
                  ·
                </span>
                <span>Shards {rpg.apoShards}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[var(--ui-hit-min)] rounded-full border border-[#b49d76] bg-[#faf6ee] px-[calc(16*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-bold whitespace-nowrap text-[#3a3126] shadow-sm transition-transform hover:bg-white active:scale-95"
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
