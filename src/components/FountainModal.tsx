import React, { useState } from 'react';
import { ArrowUpRight, Droplets, Lock, Shield, Sparkles, Swords, Wind, X, Zap, Award, Compass } from 'lucide-react';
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
import { RpgState, StatBlock, elevateFountainStatue, recordQuestProgress, updateAchievementProgress } from '../game/rpg';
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
  { id: 'statue', label: 'Statue Offering', icon: <Droplets className="h-4 w-4" />, accent: '#38bdf8' },
  { id: 'offense', label: 'Offense', icon: <Swords className="h-4 w-4" />, accent: '#f97316' },
  { id: 'defense', label: 'Defense', icon: <Shield className="h-4 w-4" />, accent: '#38bdf8' },
  { id: 'survival', label: 'Survival', icon: <Wind className="h-4 w-4" />, accent: '#34d399' },
  { id: 'special', label: 'Special Arts', icon: <Zap className="h-4 w-4" />, accent: '#a78bfa' },
];

export const FountainModal: React.FC<FountainModalProps> = ({
  rpg,
  stats,
  activeZone,
  onRpgChange,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<FountainTab>('statue');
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
    next = updateAchievementProgress(next, 'fountainRanks', Object.values(next.fountainRanks).reduce((a, b) => a + b, 0) + newLv * 2, true);
    next = recordQuestProgress(next, 'fountain', 1);

    setFeedback(`Kidapawan Sanctuary Statue elevated to Level ${newLv} (${STATUE_LEVELS.find(s => s.level === newLv)?.name ?? ''})!`);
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

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-none fixed inset-0 z-50 flex flex-col justify-between p-3 sm:p-6"
    >
      {/* Top Genshin Statue Header Bar */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/50 bg-stone-950/94 px-5 py-3.5 shadow-2xl backdrop-blur-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/60 bg-sky-500/20 text-sky-300 shadow-[0_0_20px_rgba(56,189,248,0.3)]">
            <Droplets className="h-6 w-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-lg font-extrabold tracking-wide text-stone-50 sm:text-xl">
                Statue of the Seven · Kidapawan Sanctuary
              </h1>
              <span className="rounded-lg bg-sky-500/25 px-2.5 py-0.5 font-mono-num text-xs font-extrabold text-sky-200 border border-sky-400/40">
                Level {statueLevel} · {currentStatueDef?.name ?? 'Sanctuary'}
              </span>
            </div>
            <p className="text-xs text-stone-400">
              Sacrifice Apo Shards and Combat EXP at the Park Fountain to bestow divine blessings upon your Servant.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Resource counters */}
          <div className="flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3.5 py-2">
            <span className="text-[11px] font-bold uppercase text-sky-400">EXP</span>
            <span className="font-mono-num text-sm font-extrabold text-stone-100">
              {rpg.bankedExp.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-950/60 px-3 py-1.5">
            <ItemArtwork kind="shard" itemId="apo" alt="Apo Shard" sizeClass="h-6 w-6" accentColor="#22d3ee" />
            <span className="text-[11px] font-bold uppercase text-cyan-300">Apo Shards</span>
            <span className="font-mono-num text-sm font-extrabold text-cyan-100">
              {rpg.apoShards}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/50 px-3 py-1.5">
            <Sparkles className="h-4 w-4 text-amber-300" />
            <span className="text-[11px] font-bold uppercase text-amber-300">Radiant</span>
            <span className="font-mono-num text-sm font-extrabold text-amber-100">
              {rpg.radiantShards}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Fountain"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-stone-600 bg-stone-900 text-stone-200 transition-colors hover:bg-stone-800 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Spacious Content Grid */}
      <div className="my-3 flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        {/* Left Column: Spacious Tab Navigation & Live Servant Stat Sheet */}
        <div className="pointer-events-auto flex flex-col justify-between gap-4 rounded-2xl border border-stone-700/80 bg-stone-950/94 p-4 shadow-2xl lg:w-80">
          <div>
            <div className="mb-2 text-[11px] font-bold tracking-wider text-stone-400 uppercase">
              Sanctuary Shrine Hub
            </div>
            <div className="flex flex-col gap-2">
              {TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(t.id);
                      setFeedback(null);
                    }}
                    className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-xs font-bold transition-all active:scale-98 ${
                      active
                        ? 'bg-stone-900 text-white shadow-lg'
                        : 'border-stone-800 bg-stone-950/80 text-stone-400 hover:border-stone-700 hover:text-stone-200'
                    }`}
                    style={active ? { borderColor: t.accent, boxShadow: `0 0 16px ${t.accent}33` } : undefined}
                  >
                    <span style={{ color: active ? t.accent : '#78716c' }}>{t.icon}</span>
                    <span className="flex-1 text-sm font-display">{t.label}</span>
                    {t.id !== 'statue' && (
                      <span className="font-mono-num rounded bg-stone-800 px-2 py-0.5 text-[11px] text-stone-300">
                        {FOUNTAIN_UPGRADES.filter((u) => u.category === t.id).reduce(
                          (acc, u) => acc + (rpg.fountainRanks[u.id] ?? 0),
                          0
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Servant Stats Card */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/95 p-3.5 shadow-inner">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-wider text-stone-400 uppercase">
              <span>Sanctuary Empowered Stats</span>
              <span className="text-sky-400">{bonuses.totalRanks} Ranks</span>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-stone-400">HP</dt>
                <dd className="font-mono-num font-extrabold text-emerald-300">{stats.hp}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">ATK</dt>
                <dd className="font-mono-num font-extrabold text-orange-300">{stats.atk.toFixed(0)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">DEF</dt>
                <dd className="font-mono-num font-extrabold text-sky-300">{stats.def}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">CRIT Rate</dt>
                <dd className="font-mono-num font-extrabold text-amber-300">
                  {(stats.critRate * 100).toFixed(1)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">CRIT DMG</dt>
                <dd className="font-mono-num font-extrabold text-amber-200">
                  {((1 + stats.critDmg) * 100).toFixed(0)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">Max Stamina</dt>
                <dd className="font-mono-num font-extrabold text-teal-300">{stats.maxStamina}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">Move Spd</dt>
                <dd className="font-mono-num font-extrabold text-stone-100">
                  {Math.round(stats.moveSpeedMult * 100)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">Atk Cadence</dt>
                <dd className="font-mono-num font-extrabold text-stone-100">
                  {Math.round((1 / stats.attackSpeedMult) * 100)}%
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right Column: Spacious Interactive Panel (Statue Offering or Category Blessings) */}
        <div className="pointer-events-auto flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-stone-700/80 bg-stone-950/94 p-5 shadow-2xl">
          {feedback && (
            <div className="mb-3 rounded-xl border border-sky-400/50 bg-sky-950/70 px-4 py-2.5 text-sm font-semibold text-sky-200 shadow-md">
              {feedback}
            </div>
          )}

          {activeTab === 'statue' ? (
            /* --- STATUE OF THE SEVEN OFFERING VIEW --- */
            <div className="flex-1 space-y-4 overflow-y-auto pr-2">
              <div className="flex items-center justify-between border-b border-stone-800 pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-stone-100">
                    Statue of the Seven Elevation
                  </h2>
                  <p className="text-xs text-stone-400">
                    Offer accumulated Apo Shards to raise the Sanctuary Statue Rank and unlock global blessings.
                  </p>
                </div>
                {!inLobby && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/80 px-3 py-1.5 text-xs font-bold text-red-200">
                    <Lock className="h-3.5 w-3.5" /> Park Sanctuary Only
                  </span>
                )}
              </div>

              {/* Current Statue Progress Card */}
              <div className="rounded-2xl border border-sky-500/40 bg-gradient-to-br from-stone-900 to-sky-950/40 p-5 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase text-sky-400">Current Sanctuary Rank</span>
                    <div className="font-display text-xl font-extrabold text-stone-50">
                      Level {statueLevel} · {currentStatueDef?.name}
                    </div>
                    <p className="mt-1 text-xs text-stone-300">
                      Active Blessings: {currentStatueDef?.summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Award className="h-8 w-8 text-sky-400" />
                  </div>
                </div>

                {nextStatueDef ? (
                  <div className="mt-5 border-t border-stone-800/80 pt-4">
                    <div className="mb-2 flex items-center justify-between text-xs font-bold text-stone-300">
                      <span>Next Rank: Level {nextStatueDef.level} ({nextStatueDef.name})</span>
                      <span className="text-sky-300">{nextStatueDef.summary}</span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 font-mono-num text-xs">
                        <span className={rpg.apoShards >= nextStatueDef.apoShardsRequired ? 'text-cyan-300 font-bold' : 'text-red-400 font-bold'}>
                          {rpg.apoShards} / {nextStatueDef.apoShardsRequired} Apo Shards
                        </span>
                        <span className="text-stone-600">·</span>
                        <span className={rpg.bankedExp >= nextStatueDef.expRequired ? 'text-sky-300 font-bold' : 'text-red-400 font-bold'}>
                          {rpg.bankedExp.toLocaleString()} / {nextStatueDef.expRequired.toLocaleString()} EXP
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!inLobby || rpg.apoShards < nextStatueDef.apoShardsRequired || rpg.bankedExp < nextStatueDef.expRequired}
                        onClick={handleElevateStatue}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 font-display text-xs font-extrabold text-stone-950 shadow-lg transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500"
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
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 border-t border-stone-800 pt-3 text-xs font-bold text-emerald-400">
                    Maximum Sanctuary Rank Achieved (Level 6 Divine Sanctuary)
                  </div>
                )}
              </div>

              {/* All Statue Ranks Roadmap */}
              <div className="space-y-2.5 pt-2">
                <div className="text-xs font-bold tracking-wider text-stone-400 uppercase">
                  Sanctuary Ranks Roadmap
                </div>
                {STATUE_LEVELS.map((s) => {
                  const unlocked = statueLevel >= s.level;
                  const current = statueLevel === s.level;
                  return (
                    <div
                      key={s.level}
                      className={`flex items-center justify-between rounded-xl border p-3.5 transition-colors ${
                        current
                          ? 'border-sky-400/60 bg-sky-950/30'
                          : unlocked
                          ? 'border-stone-800 bg-stone-900/80'
                          : 'border-stone-900 bg-stone-950/50 opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                            current
                              ? 'bg-sky-500 text-stone-950'
                              : unlocked
                              ? 'bg-stone-800 text-sky-300'
                              : 'bg-stone-900 text-stone-600'
                          }`}
                        >
                          {s.level}
                        </div>
                        <div>
                          <div className="font-display text-sm font-bold text-stone-100">
                            {s.name}
                          </div>
                          <div className="text-[11px] text-stone-400">{s.summary}</div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num text-xs">
                        {unlocked ? (
                          <span className="text-emerald-400 font-bold">Unlocked</span>
                        ) : (
                          <span className="text-stone-400">{s.apoShardsRequired} Shards</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* --- CATEGORY BLESSINGS VIEW --- */
            <div className="flex-1 space-y-3.5 overflow-y-auto pr-2">
              <div className="mb-2 flex items-center justify-between border-b border-stone-800 pb-3">
                <div>
                  <div className="font-display text-base font-bold text-stone-100" style={{ color: activeCategoryMeta?.accent }}>
                    {activeCategoryMeta?.label} Blessings
                  </div>
                  <div className="text-xs text-stone-400">{activeCategoryMeta?.subtitle}</div>
                </div>
                {!inLobby && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/80 px-3 py-1.5 text-xs font-bold text-red-200">
                    <Lock className="h-3.5 w-3.5" /> Park Lobby Only
                  </span>
                )}
              </div>

              <div className="space-y-3">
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
                      className="rounded-2xl border border-stone-800 bg-stone-900/95 p-4 transition-all hover:border-stone-600 shadow-lg"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-display text-base font-extrabold text-stone-50">{def.name}</span>
                            <span className="font-mono-num rounded-lg bg-stone-800 px-2 py-0.5 text-xs font-bold text-stone-200">
                              Rank {rank}/{def.maxRank}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-stone-300">{def.description}</p>
                          <div className="mt-2 text-xs font-semibold" style={{ color: activeCategoryMeta?.accent }}>
                            {def.perRankSummary(rank === 0 && def.category === 'special' ? 0 : rank || 1)}
                            {!maxed && rank > 0 && (
                              <span className="ml-2 text-stone-400 font-normal">→ Next: {def.perRankSummary(rank + 1)}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800 pt-3">
                        {maxed ? (
                          <span className="text-xs font-bold text-emerald-400">Maximum Blessing Reached</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2.5 font-mono-num text-xs">
                            <span className={rpg.bankedExp >= cost.exp ? 'text-sky-300 font-bold' : 'text-red-400 font-bold'}>
                              {cost.exp} EXP
                            </span>
                            <span className="text-stone-600">·</span>
                            <span className={rpg.apoShards >= cost.apoShards ? 'text-cyan-300 font-bold' : 'text-red-400 font-bold'}>
                              {cost.apoShards} Shards
                            </span>
                            {cost.radiantShards > 0 && (
                              <>
                                <span className="text-stone-600">·</span>
                                <span className={rpg.radiantShards >= cost.radiantShards ? 'text-amber-300 font-bold' : 'text-red-400 font-bold'}>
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
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 font-display text-xs font-extrabold text-stone-950 transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500 shadow-md"
                          style={canAfford && !maxed ? { backgroundColor: activeCategoryMeta?.accent } : undefined}
                        >
                          {maxed ? (
                            <span>MAXED</span>
                          ) : !inLobby ? (
                            <>
                              <Lock className="h-4 w-4" />
                              <span>Park Only</span>
                            </>
                          ) : (
                            <>
                              <span>{rank === 0 && def.category === 'special' ? 'Unlock Art' : 'Empower'}</span>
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
      </div>
    </div>
  );
};
