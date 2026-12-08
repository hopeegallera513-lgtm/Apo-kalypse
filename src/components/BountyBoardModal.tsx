import React, { useState } from 'react';
import { Award, CheckCircle2, Compass, Crown, MapPin, ScrollText, Sparkles, X } from 'lucide-react';
import { PlayZone } from '../game/fountain';
import {
  ACHIEVEMENTS,
  MASTERY_MAX_RANK,
  RpgState,
  claimAchievement,
  claimAllDailyQuests,
  masteryXpForNext,
} from '../game/rpg';
import { ActiveBountyState, DISTRICT_BOUNTIES, DistrictBountyDef } from '../game/waves';
import { ItemArtwork } from './ItemArtwork';

interface BountyBoardModalProps {
  rpg: RpgState;
  activeZone: PlayZone;
  activeBounty: ActiveBountyState | null;
  onSelectBounty: (def: DistrictBountyDef) => void;
  onClaimBounty: () => void;
  onRpgChange: (next: RpgState) => void;
  onClose: () => void;
}

type BoardTab = 'bounties' | 'quests' | 'achievements';

export const BountyBoardModal: React.FC<BountyBoardModalProps> = ({
  rpg,
  activeZone,
  activeBounty,
  onSelectBounty,
  onClaimBounty,
  onRpgChange,
  onClose,
}) => {
  const [tab, setTab] = useState<BoardTab>('bounties');

  const claimableDailyCount = rpg.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length;
  const masteryNeed = masteryXpForNext(rpg.masteryRank);
  const masteryPct =
    rpg.masteryRank >= MASTERY_MAX_RANK
      ? 100
      : Math.min(100, Math.round((rpg.masteryXp / Math.max(1, masteryNeed)) * 100));

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/82 p-3 sm:p-5"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-stone-950/96 text-stone-100 shadow-2xl">
        {/* Header + Mastery Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-300">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold tracking-wide text-stone-50 sm:text-lg">
                Kidapawan Operations &amp; Mastery
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-400">
                <span className="font-mono-num font-bold text-amber-300">
                  Mastery Rank {rpg.masteryRank}/{MASTERY_MAX_RANK}
                </span>
                <span>·</span>
                <span className="font-mono-num">
                  +{(rpg.masteryRank - 1) * 1.5}% ATK/HP · +{(rpg.masteryRank - 1) * 2}% EXP Gain
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Operations Board"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mastery Progress Bar */}
        <div className="border-b border-stone-800 bg-stone-900/60 px-4 py-2 sm:px-5">
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-stone-300">
            <span>ACCOUNT MASTERY PROGRESS</span>
            <span className="font-mono-num text-amber-300">
              {rpg.masteryRank >= MASTERY_MAX_RANK ? 'MAX RANK' : `${rpg.masteryXp} / ${masteryNeed} MXP`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-800">
            <div className="h-full bg-amber-400 transition-all" style={{ width: `${masteryPct}%` }} />
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex gap-2 border-b border-stone-800 px-4 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={() => setTab('bounties')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition ${
              tab === 'bounties'
                ? 'bg-amber-400 text-stone-950'
                : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <MapPin className="h-4 w-4" />
            <span>District Bounties</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('quests')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition ${
              tab === 'quests'
                ? 'bg-sky-400 text-stone-950'
                : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <ScrollText className="h-4 w-4" />
            <span>Daily Quests {claimableDailyCount > 0 ? `(${claimableDailyCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('achievements')}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition ${
              tab === 'achievements'
                ? 'bg-purple-400 text-stone-950'
                : 'border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>Milestones</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'bounties' && (
            <div className="space-y-3">
              {activeBounty && (
                <div className="rounded-xl border border-amber-400/60 bg-amber-950/35 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                        Active Contract · {activeBounty.def.landmark}
                      </div>
                      <div className="font-display text-sm font-bold text-white">
                        {activeBounty.def.title}
                      </div>
                      <p className="mt-0.5 text-xs text-stone-300">
                        Progress:{' '}
                        <span className="font-mono-num font-bold text-amber-200">
                          {activeBounty.progress} / {activeBounty.def.targetCount}
                        </span>
                      </p>
                    </div>
                    {activeBounty.completed && !activeBounty.claimed ? (
                      <button
                        type="button"
                        onClick={onClaimBounty}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 font-display text-xs font-extrabold text-stone-950 shadow-lg active:scale-95"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Claim Contract Rewards</span>
                      </button>
                    ) : (
                      <span className="rounded-lg border border-amber-400/35 bg-stone-900 px-3 py-1.5 text-[11px] font-semibold text-amber-200">
                        {activeZone === 'park_lobby' ? 'Exit Park to Hunt' : 'Follow Compass Beacon'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                {DISTRICT_BOUNTIES.map((def) => {
                  const isActive = activeBounty?.def.id === def.id && !activeBounty.claimed;
                  const tierBadge =
                    def.tier === 'apex'
                      ? 'border-rose-400/50 bg-rose-950/60 text-rose-200'
                      : def.tier === 'veteran'
                      ? 'border-purple-400/50 bg-purple-950/60 text-purple-200'
                      : 'border-sky-400/40 bg-sky-950/50 text-sky-200';

                  return (
                    <div
                      key={def.id}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                        isActive ? 'border-amber-400 bg-stone-900' : 'border-stone-800 bg-stone-900/80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${tierBadge}`}>
                            {def.tier}
                          </span>
                          <span className="text-[11px] font-medium text-stone-400">{def.landmark}</span>
                        </div>
                        <div className="mt-2 font-display text-sm font-bold text-stone-100">{def.title}</div>
                        <p className="mt-1 text-xs text-stone-400">{def.description}</p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-cyan-200">
                          <span className="inline-flex items-center gap-1.5">
                            <ItemArtwork kind="shard" itemId="apo" alt="Apo Shard" sizeClass="h-5 w-5" accentColor="#22d3ee" />
                            <span>+{def.rewardApoShards} Shards</span>
                          </span>
                          {def.rewardRadiantShards > 0 && (
                            <span className="text-amber-300">+{def.rewardRadiantShards} Radiant</span>
                          )}
                          <span className="inline-flex items-center gap-1.5 text-purple-300">
                            <ItemArtwork kind="material" itemId="reforgeCore" alt="Reforge Core" sizeClass="h-5 w-5" />
                            <span>+{def.rewardReforgeCores} Cores</span>
                          </span>
                          <span className="text-emerald-300">+{def.rewardAwakeningShards} Awaken</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => onSelectBounty(def)}
                        className="mt-3 min-h-[44px] w-full rounded-xl bg-amber-400 px-3 py-2 font-display text-xs font-extrabold text-stone-950 transition active:scale-95 disabled:bg-stone-800 disabled:text-stone-400"
                      >
                        {isActive ? 'Contract Active' : 'Accept Bounty Contract'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'quests' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-900/90 p-3">
                <div className="text-xs text-stone-300">
                  Daily Resets: <b className="font-mono-num text-stone-100">{rpg.dailyQuestDate}</b>
                  {rpg.catchUpCharges > 0 && (
                    <span className="ml-2 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      {rpg.catchUpCharges} Catch-Up Bonus Charges Active
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={claimableDailyCount === 0}
                  onClick={() => {
                    const { next } = claimAllDailyQuests(rpg);
                    onRpgChange(next);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 font-display text-xs font-extrabold text-stone-950 active:scale-95 disabled:bg-stone-800 disabled:text-stone-500"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Claim All Completed ({claimableDailyCount})</span>
                </button>
              </div>

              {rpg.dailyQuests.map((q) => {
                const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                const done = q.progress >= q.target;
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-stone-800 bg-stone-900/85 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display text-sm font-bold text-stone-100">{q.title}</div>
                      <span className="font-mono-num text-xs font-bold text-sky-300">
                        {q.progress} / {q.target}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-800">
                      <div
                        className={`h-full transition-all ${done ? 'bg-emerald-400' : 'bg-sky-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-stone-400">
                      <span className="font-mono-num">
                        +{q.rewardApoShards} Apo Shards · +{q.rewardCores} Reforge Cores · +{q.rewardMasteryXp} MXP
                      </span>
                      {q.claimed ? (
                        <span className="font-bold text-emerald-400">Claimed</span>
                      ) : done ? (
                        <span className="font-bold text-sky-300">Ready to Claim</span>
                      ) : (
                        <span>In Progress</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {ACHIEVEMENTS.map((def) => {
                const st = rpg.achievements[def.id] ?? { progress: 0, claimed: false };
                const ready = !st.claimed && st.progress >= def.target;
                return (
                  <div
                    key={def.id}
                    className="flex flex-col justify-between rounded-xl border border-stone-800 bg-stone-900/85 p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Crown className="h-4 w-4 text-purple-300" />
                          <span className="font-display text-sm font-bold text-stone-100">{def.title}</span>
                        </div>
                        <span className="font-mono-num text-xs text-stone-300">
                          {Math.min(st.progress, def.target)}/{def.target}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-400">{def.desc}</p>
                      <div className="mt-2 font-mono-num text-[11px] text-amber-300">
                        +{def.rewardRadiantShards} Radiant · +{def.rewardAwakeningShards} Awaken Shards · +{def.rewardMasteryXp} MXP
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => {
                        const next = claimAchievement(rpg, def.id);
                        if (next) onRpgChange(next);
                      }}
                      className="mt-3 min-h-[44px] w-full rounded-xl bg-purple-400 px-3 py-2 font-display text-xs font-extrabold text-stone-950 active:scale-95 disabled:bg-stone-800 disabled:text-stone-400"
                    >
                      {st.claimed ? 'Milestone Claimed' : ready ? 'Claim Milestone' : 'In Progress'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
