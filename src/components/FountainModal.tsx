import React, { useState } from 'react';
import { ArrowUpRight, Droplets, Lock, Shield, Sparkles, Swords, Wind, X, Zap } from 'lucide-react';
import {
  FOUNTAIN_CATEGORY_META,
  FOUNTAIN_TIER_LABELS,
  FOUNTAIN_UPGRADES,
  FountainCategory,
  PlayZone,
  computeFountainBonuses,
  getFountainUpgradeCost,
  purchaseFountainUpgrade,
} from '../game/fountain';
import { RpgState, StatBlock, recordQuestProgress, updateAchievementProgress } from '../game/rpg';

interface FountainModalProps {
  rpg: RpgState;
  stats: StatBlock;
  activeZone: PlayZone;
  onRpgChange: (next: RpgState, upgradedVisualPulse: boolean) => void;
  onClose: () => void;
}

const CATEGORIES: FountainCategory[] = ['offense', 'defense', 'survival', 'special'];

function CategoryIcon({ category, className }: { category: FountainCategory; className?: string }) {
  if (category === 'offense') return <Swords className={className} />;
  if (category === 'defense') return <Shield className={className} />;
  if (category === 'survival') return <Wind className={className} />;
  return <Zap className={className} />;
}

export const FountainModal: React.FC<FountainModalProps> = ({
  rpg,
  stats,
  activeZone,
  onRpgChange,
  onClose,
}) => {
  const [category, setCategory] = useState<FountainCategory>('offense');
  const [feedback, setFeedback] = useState<string | null>(null);

  const bonuses = computeFountainBonuses(rpg.fountainRanks);
  const inLobby = activeZone === 'park_lobby';
  const list = FOUNTAIN_UPGRADES.filter((u) => u.category === category);
  const catMeta = FOUNTAIN_CATEGORY_META[category];

  const handleBuy = (upgradeId: string) => {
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

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-none fixed inset-0 z-50 flex flex-col justify-between p-3 sm:p-5"
    >
      {/* Top Fountain Resource Header (keeps center 3D Sacred Fountain unobscured) */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/40 bg-stone-950/92 px-4 py-2.5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/15 text-sky-300">
            <Droplets className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-extrabold tracking-wide text-stone-50 sm:text-lg">
                Sacred Apo Fountain
              </h2>
              <span className="rounded bg-sky-500/20 px-2 py-0.5 font-mono-num text-[10px] font-bold text-sky-200 border border-sky-400/35">
                {FOUNTAIN_TIER_LABELS[bonuses.visualTier]}
              </span>
            </div>
            <p className="text-[11px] text-stone-400">
              Sacrifice Combat EXP &amp; Apo Shards at Kidapawan Park to empower your Servant ({bonuses.totalRanks} Total Ranks)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5">
            <span className="text-[10px] font-bold uppercase text-sky-400">EXP</span>
            <span className="font-mono-num text-sm font-extrabold text-stone-100">
              {rpg.bankedExp.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-3 py-1.5">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            <span className="text-[10px] font-bold uppercase text-cyan-300">Apo Shards</span>
            <span className="font-mono-num text-sm font-extrabold text-cyan-100">
              {rpg.apoShards}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/45 px-3 py-1.5">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span className="text-[10px] font-bold uppercase text-amber-300">Radiant</span>
            <span className="font-mono-num text-sm font-extrabold text-amber-100">
              {rpg.radiantShards}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Fountain Menu"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-stone-600 bg-stone-900 text-stone-200 transition-colors hover:bg-stone-800 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Left & Right Split Docked Panels — Center stays open for 3D Fountain visual */}
      <div className="my-2 flex min-h-0 flex-1 flex-col justify-between gap-3 md:flex-row md:items-stretch">
        {/* Left Navigation + Live Servant Stat Sheet */}
        <div className="pointer-events-auto flex w-full flex-col justify-between gap-3 rounded-2xl border border-stone-700/80 bg-stone-950/92 p-3 shadow-2xl md:w-72">
          <div className="flex flex-col gap-1.5">
            <div className="px-1 text-[10px] font-bold tracking-wider text-stone-400 uppercase">
              Blessing Categories
            </div>
            <div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
              {CATEGORIES.map((cat) => {
                const meta = FOUNTAIN_CATEGORY_META[cat];
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setFeedback(null);
                    }}
                    className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all active:scale-98 ${
                      active
                        ? 'bg-stone-900 text-white shadow-md'
                        : 'border-stone-800 bg-stone-950/70 text-stone-400 hover:border-stone-700 hover:text-stone-200'
                    }`}
                    style={active ? { borderColor: meta.accent, boxShadow: `0 0 14px ${meta.accent}33` } : undefined}
                  >
                    <span style={{ color: active ? meta.accent : '#78716c' }}>
                      <CategoryIcon category={cat} className="h-4 w-4" />
                    </span>
                    <div>
                      <div>{meta.label}</div>
                      <div className="hidden text-[10px] font-normal text-stone-400 md:block">
                        {FOUNTAIN_UPGRADES.filter((u) => u.category === cat).reduce(
                          (acc, u) => acc + (rpg.fountainRanks[u.id] ?? 0),
                          0
                        )}{' '}
                        / {FOUNTAIN_UPGRADES.filter((u) => u.category === cat).reduce((acc, u) => acc + u.maxRank, 0)} Ranks
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Stat Preview */}
          <div className="rounded-xl border border-stone-800 bg-stone-900/90 p-3">
            <div className="mb-1.5 text-[10px] font-bold tracking-wider text-stone-400 uppercase">
              Live Character Stats
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
              <div className="flex justify-between">
                <dt className="text-stone-400">HP</dt>
                <dd className="font-mono-num font-bold text-emerald-300">{stats.hp}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">ATK</dt>
                <dd className="font-mono-num font-bold text-orange-300">{stats.atk.toFixed(0)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">DEF</dt>
                <dd className="font-mono-num font-bold text-sky-300">{stats.def}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">CRIT</dt>
                <dd className="font-mono-num font-bold text-amber-300">
                  {(stats.critRate * 100).toFixed(1)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">CRIT DMG</dt>
                <dd className="font-mono-num font-bold text-amber-200">
                  {((1 + stats.critDmg) * 100).toFixed(0)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">Stamina</dt>
                <dd className="font-mono-num font-bold text-teal-300">{stats.maxStamina}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">Move Spd</dt>
                <dd className="font-mono-num font-bold text-stone-100">
                  {Math.round(stats.moveSpeedMult * 100)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-400">Atk Spd</dt>
                <dd className="font-mono-num font-bold text-stone-100">
                  {Math.round((1 / stats.attackSpeedMult) * 100)}%
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Right Upgrade List Panel */}
        <div className="pointer-events-auto flex min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-stone-700/80 bg-stone-950/92 p-3 shadow-2xl md:w-[440px]">
          <div className="mb-2 flex items-center justify-between border-b border-stone-800 pb-2">
            <div>
              <div className="font-display text-sm font-bold text-stone-100" style={{ color: catMeta.accent }}>
                {catMeta.label} Blessings
              </div>
              <div className="text-[11px] text-stone-400">{catMeta.subtitle}</div>
            </div>
            {!inLobby && (
              <span className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-950/70 px-2 py-1 text-[10px] font-bold text-red-200">
                <Lock className="h-3 w-3" /> Park Only
              </span>
            )}
          </div>

          {feedback && (
            <div className="mb-2 rounded-lg border border-sky-400/40 bg-sky-950/60 px-3 py-1.5 text-xs font-semibold text-sky-200">
              {feedback}
            </div>
          )}

          <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
            {list.map((def) => {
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
                  className="rounded-xl border border-stone-800 bg-stone-900/90 p-3 transition-colors hover:border-stone-600"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-stone-100">{def.name}</span>
                        <span className="font-mono-num rounded bg-stone-800 px-1.5 py-0.5 text-[10px] font-bold text-stone-300">
                          R{rank}/{def.maxRank}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-stone-400">{def.description}</p>
                      <div className="mt-1.5 text-[11px] font-semibold" style={{ color: catMeta.accent }}>
                        {def.perRankSummary(rank === 0 && def.category === 'special' ? 0 : rank || 1)}
                        {!maxed && rank > 0 && (
                          <span className="ml-1.5 text-stone-400">→ Next: {def.perRankSummary(rank + 1)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-800/80 pt-2">
                    {maxed ? (
                      <span className="text-xs font-bold text-emerald-400">Maximum Blessing Reached</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px]">
                        <span className={rpg.bankedExp >= cost.exp ? 'text-sky-300' : 'text-red-400'}>
                          {cost.exp} EXP
                        </span>
                        <span className="text-stone-600">·</span>
                        <span className={rpg.apoShards >= cost.apoShards ? 'text-cyan-300' : 'text-red-400'}>
                          {cost.apoShards} Shards
                        </span>
                        {cost.radiantShards > 0 && (
                          <>
                            <span className="text-stone-600">·</span>
                            <span className={rpg.radiantShards >= cost.radiantShards ? 'text-amber-300' : 'text-red-400'}>
                              {cost.radiantShards} Radiant
                            </span>
                          </>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!canAfford || maxed}
                      onClick={() => handleBuy(def.id)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3.5 py-1.5 font-display text-xs font-extrabold text-stone-950 transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500"
                      style={canAfford && !maxed ? { backgroundColor: catMeta.accent } : undefined}
                    >
                      {maxed ? (
                        <span>MAXED</span>
                      ) : !inLobby ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Park Only</span>
                        </>
                      ) : (
                        <>
                          <span>{rank === 0 && def.category === 'special' ? 'Unlock' : 'Empower'}</span>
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
      </div>
    </div>
  );
};
