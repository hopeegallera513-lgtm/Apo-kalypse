import React, { useState } from 'react';
import {
  ArrowUpRight,
  Award,
  ChevronDown,
  ChevronUp,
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
  STATUE_LEVELS,
  FountainCategory,
  PlayZone,
  computeFountainBonuses,
  getFountainUpgradeCost,
  purchaseFountainUpgrade,
} from '../game/fountain';
import {
  RpgState,
  StatBlock,
  elevateFountainStatue,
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

type FountainTab = 'statue' | FountainCategory;

const TABS: { id: FountainTab; label: string; icon: React.ReactNode; accent: string }[] = [
  { id: 'statue', label: 'Statue Offering', icon: <Droplets className="h-4 w-4 shrink-0" />, accent: '#38bdf8' },
  { id: 'offense', label: 'Offense', icon: <Swords className="h-4 w-4 shrink-0" />, accent: '#f97316' },
  { id: 'defense', label: 'Defense', icon: <Shield className="h-4 w-4 shrink-0" />, accent: '#38bdf8' },
  { id: 'survival', label: 'Survival', icon: <Wind className="h-4 w-4 shrink-0" />, accent: '#34d399' },
  { id: 'special', label: 'Special Arts', icon: <Zap className="h-4 w-4 shrink-0" />, accent: '#a78bfa' },
];

export const FountainModal: React.FC<FountainModalProps> = ({
  rpg,
  stats,
  activeZone,
  onRpgChange,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<FountainTab>('statue');
  const [roadmapOpen, setRoadmapOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const statueLevel = Math.max(1, Math.min(6, rpg.fountainStatueLevel ?? 1));
  const bonuses = computeFountainBonuses(rpg.fountainRanks, statueLevel);
  const inLobby = activeZone === 'park_lobby';
  const currentStatueDef = STATUE_LEVELS.find((s) => s.level === statueLevel);
  const nextStatueDef = STATUE_LEVELS.find((s) => s.level === statueLevel + 1);

  const handleElevateStatue = () => {
    const res = elevateFountainStatue(rpg, activeZone);
    if (!res.ok) {
      setFeedback(res.reason ?? 'Cannot elevate Statue.');
      return;
    }
    let next = res.next;
    const newLv = next.fountainStatueLevel ?? 1;
    next = updateAchievementProgress(
      next,
      'fountainRanks',
      Object.values(next.fountainRanks).reduce((a, b) => a + b, 0) + newLv * 2,
      true
    );
    next = recordQuestProgress(next, 'fountain', 1);

    setFeedback(
      `Kidapawan Sanctuary Statue elevated to Level ${newLv} (${
        STATUE_LEVELS.find((s) => s.level === newLv)?.name ?? ''
      })!`
    );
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
    const totalRanks = Object.values(res.nextRanks).reduce((a, b) => a + b, 0);
    next = updateAchievementProgress(next, 'fountainRanks', totalRanks, true);
    next = recordQuestProgress(next, 'fountain', 1);

    setFeedback(
      res.milestoneReached
        ? `Fountain Ascended to ${FOUNTAIN_TIER_LABELS[res.newTier]}!`
        : `Blessing empowered to Rank ${res.newRank}.`
    );
    onRpgChange(next, true);
  };

  const activeCategoryMeta = activeTab !== 'statue' ? FOUNTAIN_CATEGORY_META[activeTab] : null;
  const upgradeList = activeTab !== 'statue' ? FOUNTAIN_UPGRADES.filter((u) => u.category === activeTab) : [];

  const canElevate =
    Boolean(nextStatueDef) &&
    inLobby &&
    rpg.apoShards >= (nextStatueDef?.apoShardsRequired ?? 0) &&
    rpg.bankedExp >= (nextStatueDef?.expRequired ?? 0);

  const statCells: Array<{ label: string; value: string; tone: string }> = [
    { label: 'HP', value: `${stats.hp}`, tone: 'text-emerald-300' },
    { label: 'ATK', value: stats.atk.toFixed(0), tone: 'text-orange-300' },
    { label: 'DEF', value: `${stats.def}`, tone: 'text-sky-300' },
    { label: 'CRIT', value: `${(stats.critRate * 100).toFixed(1)}%`, tone: 'text-amber-300' },
    { label: 'CDMG', value: `${((1 + stats.critDmg) * 100).toFixed(0)}%`, tone: 'text-amber-200' },
    { label: 'STM', value: `${stats.maxStamina}`, tone: 'text-teal-300' },
    { label: 'SPD', value: `${Math.round(stats.moveSpeedMult * 100)}%`, tone: 'text-stone-100' },
    { label: 'ATKS', value: `${Math.round((1 / stats.attackSpeedMult) * 100)}%`, tone: 'text-stone-100' },
  ];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label="Statue of the Seven · Kidapawan Sanctuary"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm"
      style={{
        paddingTop: 'max(8px, env(safe-area-inset-top, 0px))',
        paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
        paddingBottom: 'max(8px, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
      }}
    >
      {/* Constrained Modal Frame (max 92vw x 88dvh) */}
      <div className="flex h-full max-h-[88dvh] w-full max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-sky-400/45 bg-stone-950/96 text-stone-100 shadow-2xl lg:max-w-5xl">
        {/* Pinned Sticky Compact Header & Currency Row */}
        <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-2 border-b border-stone-800 bg-stone-950/98 px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/15 text-sky-300">
              <Droplets className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display truncate text-xs font-extrabold tracking-wide text-stone-50 sm:text-sm">
                Statue of the Seven · Kidapawan Sanctuary
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-tight text-stone-300">
                <span className="font-mono-num font-bold text-sky-300">
                  Level {statueLevel} · {currentStatueDef?.name ?? 'Sanctuary'}
                </span>
                <span className="text-stone-600" aria-hidden="true">
                  /
                </span>
                <span className="font-mono-num text-sky-200">
                  EXP <b className="text-stone-50">{rpg.bankedExp.toLocaleString()}</b>
                </span>
                <span className="text-stone-600" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num text-cyan-300">
                  <ItemArtwork kind="shard" itemId="apo" alt="Apo Shard" sizeClass="h-3.5 w-3.5" accentColor="#22d3ee" />
                  <span>
                    Apo Shards <b className="text-cyan-100">{rpg.apoShards}</b>
                  </span>
                </span>
                <span className="text-stone-600" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num text-amber-300">
                  <Sparkles className="h-3 w-3 text-amber-300" />
                  <span>
                    Radiant <b className="text-amber-100">{rpg.radiantShards}</b>
                  </span>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Fountain"
            className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-stone-700 bg-stone-900 text-stone-200 transition-colors hover:bg-stone-800 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Responsive 2-Column Split Body (35% / 65% in Landscape & Desktop; Stacked in Portrait) */}
        <div className="flex min-h-0 flex-1 flex-col landscape:flex-row md:flex-row">
          {/* Left Column (35% in Landscape/Desktop): Category Tabs + Compact Stats Grid */}
          <aside className="flex shrink-0 flex-col justify-between gap-2 border-b border-stone-800 bg-stone-950/70 p-2.5 landscape:h-full landscape:w-[35%] landscape:overflow-y-auto landscape:border-r landscape:border-b-0 landscape:[-webkit-overflow-scrolling:touch] md:h-full md:w-[35%] md:overflow-y-auto md:border-r md:border-b-0 sm:p-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-wider text-stone-400">
                <span>Sanctuary Shrine Hub</span>
                <span className="font-mono-num text-sky-400">{bonuses.totalRanks} Ranks</span>
              </div>

              <nav
                aria-label="Sanctuary Shrine Categories"
                className="flex gap-1.5 overflow-x-auto pb-1 landscape:flex-col landscape:overflow-visible landscape:pb-0 md:flex-col md:overflow-visible md:pb-0"
              >
                {TABS.map((t) => {
                  const active = activeTab === t.id;
                  const catRanks =
                    t.id !== 'statue'
                      ? FOUNTAIN_UPGRADES.filter((u) => u.category === t.id).reduce(
                          (acc, u) => acc + (rpg.fountainRanks[u.id] ?? 0),
                          0
                        )
                      : null;

                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(t.id);
                        setFeedback(null);
                      }}
                      className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs font-bold whitespace-nowrap transition-colors active:scale-98 ${
                        active
                          ? 'bg-stone-900 text-white shadow-md'
                          : 'border-stone-800 bg-stone-950/85 text-stone-400 hover:border-stone-700 hover:text-stone-200'
                      }`}
                      style={
                        active
                          ? { borderColor: t.accent, boxShadow: `0 0 12px ${t.accent}28` }
                          : undefined
                      }
                    >
                      <span style={{ color: active ? t.accent : '#78716c' }}>{t.icon}</span>
                      <span className="font-display flex-1 text-xs sm:text-[13px]">{t.label}</span>
                      {catRanks !== null && (
                        <span className="font-mono-num text-[11px] text-stone-300">
                          {catRanks}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Compact 2-Column / 4-Column Empowered Stats Grid */}
            <div className="border-t border-stone-800/80 pt-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold tracking-wider text-stone-400">
                <span>Sanctuary Empowered Stats</span>
              </div>
              <dl className="grid grid-cols-4 gap-1.5 landscape:grid-cols-2 md:grid-cols-2">
                {statCells.map((cell) => (
                  <div
                    key={cell.label}
                    className="flex items-center justify-between rounded-lg border border-stone-800/90 bg-stone-900/80 px-2 py-1 text-[11px]"
                  >
                    <dt className="text-stone-400">{cell.label}</dt>
                    <dd className={`font-mono-num font-extrabold ${cell.tone}`}>{cell.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </aside>

          {/* Right Column (65% in Landscape/Desktop): Independently Scrollable Content + Pinned CTA Bar */}
          <section className="flex min-h-0 flex-1 flex-col landscape:w-[65%] md:w-[65%]">
            {feedback && (
              <div className="mx-3 mt-2 shrink-0 rounded-xl border border-sky-400/50 bg-sky-950/75 px-3 py-1.5 text-xs font-semibold text-sky-200 sm:mx-4">
                {feedback}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto p-3 [-webkit-overflow-scrolling:touch] sm:p-4">
              {activeTab === 'statue' ? (
                <div className="space-y-3">
                  {/* Compact Current & Next Statue Rank Summary */}
                  <div className="rounded-xl border border-sky-500/40 bg-gradient-to-br from-stone-900 to-sky-950/35 p-3.5 shadow-lg">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-sky-300">
                          Current Sanctuary Rank
                        </div>
                        <h2 className="font-display text-base font-extrabold text-stone-50 sm:text-lg">
                          Level {statueLevel} · {currentStatueDef?.name}
                        </h2>
                        <p className="mt-1 text-xs leading-snug text-stone-300">
                          Active Blessing: {currentStatueDef?.summary}
                        </p>
                      </div>
                      <Award className="h-6 w-6 shrink-0 text-sky-400" />
                    </div>

                    {!inLobby && (
                      <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-red-300">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Park Sanctuary Only — return to Kidapawan Park to elevate.</span>
                      </div>
                    )}

                    {nextStatueDef ? (
                      <div className="mt-3 border-t border-stone-800/80 pt-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-stone-300">
                          <span className="font-bold text-stone-100">
                            Next: Level {nextStatueDef.level} ({nextStatueDef.name})
                          </span>
                          <span className="font-semibold text-sky-300">{nextStatueDef.summary}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 border-t border-stone-800/80 pt-2.5 text-xs font-bold text-emerald-400">
                        Maximum Sanctuary Rank Achieved (Level 6 Divine Sanctuary)
                      </div>
                    )}
                  </div>

                  {/* Collapsible + Horizontal-Scrollable Sanctuary Ranks Roadmap (Levels 1-6) */}
                  <div className="rounded-xl border border-stone-800 bg-stone-900/65">
                    <button
                      type="button"
                      onClick={() => setRoadmapOpen((prev) => !prev)}
                      aria-expanded={roadmapOpen}
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-bold text-stone-200 transition-colors hover:bg-stone-900"
                    >
                      <span>
                        Sanctuary Ranks Roadmap{' '}
                        <span className="font-mono-num text-sky-300">({statueLevel}/6)</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-400">
                        <span>{roadmapOpen ? 'Hide' : 'Inspect Levels 1–6'}</span>
                        {roadmapOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </button>

                    {roadmapOpen && (
                      <div className="border-t border-stone-800/80 p-2.5">
                        <div className="flex snap-x gap-2 overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch]">
                          {STATUE_LEVELS.map((s) => {
                            const unlocked = statueLevel >= s.level;
                            const current = statueLevel === s.level;
                            return (
                              <div
                                key={s.level}
                                className={`w-48 shrink-0 snap-start rounded-xl border p-2.5 ${
                                  current
                                    ? 'border-sky-400/70 bg-sky-950/35'
                                    : unlocked
                                    ? 'border-stone-700 bg-stone-900/90'
                                    : 'border-stone-800/80 bg-stone-950/70 opacity-70'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`font-mono-num text-xs font-bold ${
                                      current
                                        ? 'text-sky-300'
                                        : unlocked
                                        ? 'text-emerald-300'
                                        : 'text-stone-400'
                                    }`}
                                  >
                                    Lv.{s.level}
                                  </span>
                                  <span className="font-mono-num text-[11px] text-stone-400">
                                    {unlocked ? 'Unlocked' : `${s.apoShardsRequired} Shards`}
                                  </span>
                                </div>
                                <div className="mt-1 truncate font-display text-xs font-bold text-stone-100">
                                  {s.name}
                                </div>
                                <div className="mt-0.5 text-[11px] leading-snug text-stone-400">
                                  {s.summary}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Category Blessings List */
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-2">
                    <div>
                      <h2
                        className="font-display text-sm font-bold sm:text-base"
                        style={{ color: activeCategoryMeta?.accent }}
                      >
                        {activeCategoryMeta?.label} Blessings
                      </h2>
                      <p className="text-[11px] text-stone-400">{activeCategoryMeta?.subtitle}</p>
                    </div>
                    {!inLobby && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-300">
                        <Lock className="h-3.5 w-3.5" /> Park Lobby Only
                      </span>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {upgradeList.map((def) => {
                      const rank = Math.max(0, Math.floor(rpg.fountainRanks[def.id] ?? 0));
                      const maxed = rank >= def.maxRank;
                      const cost = getFountainUpgradeCost(def, rank);
                      const canAfford =
                        inLobby &&
                        !maxed &&
                        rpg.bankedExp >= cost.exp &&
                        rpg.apoShards >= cost.apoShards &&
                        rpg.radiantShards >= cost.radiantShards;

                      return (
                        <div
                          key={def.id}
                          className="rounded-xl border border-stone-800 bg-stone-900/90 p-3 shadow-md"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-display text-sm font-extrabold text-stone-50">
                              {def.name}
                            </span>
                            <span className="font-mono-num text-xs font-bold text-stone-300">
                              Rank {rank}/{def.maxRank}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-snug text-stone-300">{def.description}</p>
                          <div
                            className="mt-1.5 text-xs font-semibold"
                            style={{ color: activeCategoryMeta?.accent }}
                          >
                            {def.perRankSummary(rank === 0 && def.category === 'special' ? 0 : rank || 1)}
                            {!maxed && rank > 0 && (
                              <span className="ml-2 font-normal text-stone-400">
                                → Next: {def.perRankSummary(rank + 1)}
                              </span>
                            )}
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-800/80 pt-2">
                            {maxed ? (
                              <span className="text-xs font-bold text-emerald-400">
                                Maximum Blessing Reached
                              </span>
                            ) : (
                              <div className="font-mono-num flex flex-wrap items-center gap-2 text-xs">
                                <span
                                  className={
                                    rpg.bankedExp >= cost.exp
                                      ? 'font-bold text-sky-300'
                                      : 'font-bold text-red-400'
                                  }
                                >
                                  {cost.exp} EXP
                                </span>
                                <span className="text-stone-600" aria-hidden="true">
                                  ·
                                </span>
                                <span
                                  className={
                                    rpg.apoShards >= cost.apoShards
                                      ? 'font-bold text-cyan-300'
                                      : 'font-bold text-red-400'
                                  }
                                >
                                  {cost.apoShards} Shards
                                </span>
                                {cost.radiantShards > 0 && (
                                  <>
                                    <span className="text-stone-600" aria-hidden="true">
                                      ·
                                    </span>
                                    <span
                                      className={
                                        rpg.radiantShards >= cost.radiantShards
                                          ? 'font-bold text-amber-300'
                                          : 'font-bold text-red-400'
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
                              disabled={!canAfford || maxed}
                              onClick={() => handleBuyUpgrade(def.id)}
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 font-display text-xs font-extrabold text-stone-950 shadow-md transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500"
                              style={
                                canAfford && !maxed
                                  ? { backgroundColor: activeCategoryMeta?.accent }
                                  : undefined
                              }
                            >
                              {maxed ? (
                                <span>Maxed</span>
                              ) : !inLobby ? (
                                <>
                                  <Lock className="h-4 w-4" />
                                  <span>Park Only</span>
                                </>
                              ) : (
                                <>
                                  <span>
                                    {rank === 0 && def.category === 'special' ? 'Unlock Art' : 'Empower'}
                                  </span>
                                  <ArrowUpRight className="h-4 w-4" />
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
            </div>

            {/* Pinned Bottom Action Bar for Statue Elevation */}
            {activeTab === 'statue' && (
              <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-stone-800 bg-stone-950/98 px-3 py-2 sm:px-4">
                {nextStatueDef ? (
                  <>
                    <div className="font-mono-num flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={
                          rpg.apoShards >= nextStatueDef.apoShardsRequired
                            ? 'font-bold text-cyan-300'
                            : 'font-bold text-red-400'
                        }
                      >
                        {rpg.apoShards}/{nextStatueDef.apoShardsRequired} Apo Shards
                      </span>
                      <span className="text-stone-600" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          rpg.bankedExp >= nextStatueDef.expRequired
                            ? 'font-bold text-sky-300'
                            : 'font-bold text-red-400'
                        }
                      >
                        {rpg.bankedExp.toLocaleString()}/{nextStatueDef.expRequired.toLocaleString()} EXP
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!canElevate}
                      onClick={handleElevateStatue}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 font-display text-xs font-extrabold whitespace-nowrap text-stone-950 shadow-lg transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500"
                    >
                      {!inLobby ? (
                        <>
                          <Lock className="h-4 w-4" />
                          <span>Return to Park Lobby</span>
                        </>
                      ) : (
                        <>
                          <span>Offer &amp; Elevate Statue</span>
                          <ArrowUpRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <div className="flex min-h-[44px] w-full items-center justify-between text-xs font-bold text-emerald-400">
                    <span>Level 6 Divine Sanctuary Fully Awakened</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('offense')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-stone-700 bg-stone-900 px-3.5 text-xs font-bold text-stone-200 hover:bg-stone-800"
                    >
                      <span>Browse Blessings</span>
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </footer>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
