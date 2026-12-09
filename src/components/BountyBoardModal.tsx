import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  Gift,
  RefreshCw,
  ScrollText,
  Sparkles,
  X,
} from 'lucide-react';
import { PlayZone } from '../game/fountain';
import {
  LootToastItem,
  MASTERY_MAX_RANK,
  MILESTONE_CHAINS,
  RpgState,
  allocToastId,
  claimAchievement,
  claimAllDailyQuests,
  claimAllReadyMilestones,
  claimDailyChest,
  getActiveMilestoneTrackViews,
  getDailyStreak,
  isDailyChestClaimed,
  masteryXpForNext,
} from '../game/rpg';
import { ActiveBountyState, DistrictBountyDef } from '../game/waves';
import { ItemArtwork } from './ItemArtwork';

interface BountyBoardModalProps {
  rpg: RpgState;
  activeZone: PlayZone;
  currentWave: number;
  waveCommissions: DistrictBountyDef[];
  commissionStreak: number;
  rerollsRemaining: number;
  activeBounty: ActiveBountyState | null;
  onSelectBounty: (def: DistrictBountyDef) => void;
  onRerollCommissions: () => void;
  onClaimBounty: () => void;
  onPushToast: (toast: LootToastItem) => void;
  onRpgChange: (next: RpgState) => void;
  onClose: () => void;
}

type BoardTab = 'bounties' | 'quests' | 'achievements';

export const BountyBoardModal: React.FC<BountyBoardModalProps> = ({
  rpg,
  activeZone,
  currentWave,
  waveCommissions,
  commissionStreak,
  rerollsRemaining,
  activeBounty,
  onSelectBounty,
  onRerollCommissions,
  onClaimBounty,
  onPushToast,
  onRpgChange,
  onClose,
}) => {
  const [tab, setTab] = useState<BoardTab>('bounties');

  const claimableDailyCount = rpg.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length;
  const completedDailyCount = rpg.dailyQuests.filter((q) => q.progress >= q.target).length;
  const chest2Claimed = isDailyChestClaimed(rpg, 2);
  const chest4Claimed = isDailyChestClaimed(rpg, 4);
  const dailyStreak = getDailyStreak(rpg);

  const milestoneViews = getActiveMilestoneTrackViews(rpg);
  const readyMilestoneCount = milestoneViews.filter((m) => m.ready).length;
  const totalTiersCount = MILESTONE_CHAINS.reduce((acc, c) => acc + c.tiers.length, 0);
  const claimedTiersCount = MILESTONE_CHAINS.reduce(
    (acc, c) => acc + c.tiers.filter((t) => rpg.achievements[t.id]?.claimed).length,
    0
  );

  const masteryNeed = masteryXpForNext(rpg.masteryRank);
  const masteryPct =
    rpg.masteryRank >= MASTERY_MAX_RANK
      ? 100
      : Math.min(100, Math.round((rpg.masteryXp / Math.max(1, masteryNeed)) * 100));

  const nextStreakBonus = commissionStreak >= 1 ? Math.min(3, commissionStreak) : 0;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/82 modal-safe-inset"
    >
      <div className="flex max-h-[88dvh] w-[min(90vw,52rem)] flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-stone-950/96 text-stone-100 shadow-2xl">
        {/* Compact Sticky Header */}
        <div className="flex items-center justify-between gap-2 border-b border-stone-800 px-[clamp(10px,2.4%,20px)] py-[clamp(5px,1.3dvh,8px)]">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-[clamp(28px,7dvh,34px)] w-[clamp(28px,7dvh,34px)] shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <Compass className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-[clamp(11px,2.5dvh,14px)] font-extrabold tracking-wide text-stone-50">
                Commissions &amp; Milestones
              </h2>
              <div className="flex flex-wrap items-center gap-x-1.5 text-[clamp(9px,1.9dvh,10.5px)] text-stone-400 font-mono-num">
                <span className="font-bold text-amber-300">
                  Mastery {rpg.masteryRank}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  +{(rpg.masteryRank - 1) * 1.5}% Stats
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-sky-300">
                  {rpg.masteryRank >= MASTERY_MAX_RANK ? 'MAX' : `${rpg.masteryXp}/${masteryNeed} MXP`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Commissions Board"
            className="flex h-[clamp(28px,7.5dvh,38px)] w-[clamp(28px,7.5dvh,38px)] shrink-0 items-center justify-center rounded-xl border border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800 active:scale-95"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Hairline Mastery Bar */}
        <div className="h-1 w-full bg-stone-900">
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${masteryPct}%` }} />
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-[clamp(4px,1vw,8px)] overflow-x-auto border-b border-stone-800 px-[clamp(10px,2.4%,20px)] py-[clamp(4px,1.2dvh,6px)]">
          <button
            type="button"
            onClick={() => setTab('bounties')}
            className={`inline-flex min-h-[clamp(28px,7dvh,36px)] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[clamp(9.5px,2.1dvh,11px)] font-bold whitespace-nowrap transition ${
              tab === 'bounties'
                ? 'bg-amber-400 text-stone-950'
                : 'border border-stone-800 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Flame className="h-3 w-3" />
            <span>W{currentWave} Commissions</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('quests')}
            className={`inline-flex min-h-[clamp(28px,7dvh,36px)] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[clamp(9.5px,2.1dvh,11px)] font-bold whitespace-nowrap transition ${
              tab === 'quests'
                ? 'bg-sky-400 text-stone-950'
                : 'border border-stone-800 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <ScrollText className="h-3 w-3" />
            <span>
              Quests{' '}
              {claimableDailyCount + (completedDailyCount >= 2 && !chest2Claimed ? 1 : 0) + (completedDailyCount >= 4 && !chest4Claimed ? 1 : 0) > 0
                ? `(${claimableDailyCount + (completedDailyCount >= 2 && !chest2Claimed ? 1 : 0) + (completedDailyCount >= 4 && !chest4Claimed ? 1 : 0)})`
                : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('achievements')}
            className={`inline-flex min-h-[clamp(28px,7dvh,36px)] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[clamp(9.5px,2.1dvh,11px)] font-bold whitespace-nowrap transition ${
              tab === 'achievements'
                ? 'bg-purple-400 text-stone-950'
                : 'border border-stone-800 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Award className="h-3 w-3" />
            <span>Milestones {readyMilestoneCount > 0 ? `(${readyMilestoneCount})` : ''}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-[clamp(10px,2.4dvh,20px)]">
          {/* TAB 1: PER-WAVE COMMISSIONS */}
          {tab === 'bounties' && (
            <div className="space-y-[clamp(6px,1.6dvh,12px)]">
              {/* Active Wave Commission Status & Streak Bar */}
              <div className="rounded-xl border border-amber-400/45 bg-stone-900/90 p-[clamp(7px,1.6dvh,11px)]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[clamp(9px,1.9dvh,10.5px)] font-semibold text-amber-300">
                      <span>W{currentWave} Contract</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {commissionStreak > 0
                          ? `Streak ${commissionStreak}x (+${nextStreakBonus} Shards)`
                          : 'Clear wave to streak'}
                      </span>
                    </div>
                    {activeBounty ? (
                      <>
                        <div className="mt-0.5 font-display text-[clamp(11.5px,2.2dvh,13px)] font-bold text-white">
                          {activeBounty.def.title}
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-800">
                            <div
                              className={`h-full transition-all duration-150 ${
                                activeBounty.completed ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round((activeBounty.progress / Math.max(1, activeBounty.def.targetCount)) * 100)
                                )}%`,
                              }}
                            />
                          </div>
                          <span className="font-mono-num text-[11px] font-bold text-amber-200">
                            {activeBounty.progress}/{activeBounty.def.targetCount}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-0.5 text-[11px] text-stone-300">Choose a Wave {currentWave} contract below.</div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {activeBounty?.completed && !activeBounty.claimed ? (
                      <button
                        type="button"
                        onClick={onClaimBounty}
                        className="inline-flex min-h-[clamp(32px,7.5dvh,38px)] items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-1 font-display text-[clamp(10px,2.1dvh,11.5px)] font-extrabold text-stone-950 shadow-md active:scale-95 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Claim Reward</span>
                      </button>
                    ) : activeBounty?.completed && activeBounty.claimed ? (
                      <span className="text-[11px] font-bold text-emerald-400">
                        W{currentWave} Cleared
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={rerollsRemaining <= 0}
                        onClick={onRerollCommissions}
                        className="inline-flex min-h-[clamp(30px,7dvh,36px)] items-center gap-1 rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1 text-[clamp(9.5px,2dvh,11px)] font-bold text-stone-200 hover:border-amber-400/60 hover:bg-stone-800 active:scale-95 disabled:opacity-45 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3 w-3 text-amber-300" />
                        <span>Reroll ({rerollsRemaining})</span>
                      </button>
                    )}
                  </div>
                </div>
                {activeZone === 'park_lobby' && !activeBounty?.completed && (
                  <p className="mt-1 text-[clamp(9px,1.8dvh,10px)] text-stone-400">
                    Deploy through portal to activate contract on Wave {currentWave}.
                  </p>
                )}
              </div>

              {/* 3 Wave-Scoped Contract Offers */}
              <div className="grid gap-2.5 sm:grid-cols-3">
                {waveCommissions.map((def) => {
                  const isActive = activeBounty?.def.id === def.id;
                  const lockedCompleted = Boolean(activeBounty?.completed && activeBounty.def.waveNumber === currentWave);
                  const tierLabel =
                    def.tier === 'apex' ? 'Apex Cache' : def.tier === 'veteran' ? 'Tactical' : 'Vanguard';
                  const tierTone =
                    def.tier === 'apex'
                      ? 'text-rose-300'
                      : def.tier === 'veteran'
                      ? 'text-sky-300'
                      : 'text-amber-300';

                  return (
                    <div
                      key={def.id}
                      className={`flex flex-col justify-between rounded-xl border p-2.5 ${
                        isActive ? 'border-amber-400 bg-stone-900' : 'border-stone-800 bg-stone-900/70'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[10.5px]">
                          <span className={`font-bold ${tierTone}`}>{tierLabel}</span>
                          <span className="truncate text-stone-400">{def.landmark?.split(' ')[0] || 'District'}</span>
                        </div>
                        <div className="mt-1 font-display text-[clamp(11px,2.1dvh,12.5px)] font-bold text-stone-100">{def.title}</div>
                        <p className="mt-0.5 text-[clamp(9.5px,1.8dvh,10.5px)] leading-tight text-stone-400">{def.description}</p>

                        <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 border-t border-stone-800/80 pt-1.5 font-mono-num text-[10px] text-cyan-200">
                          <span className="inline-flex items-center gap-0.5">
                            <ItemArtwork kind="shard" itemId="apo" alt="Apo Shard" sizeClass="h-3.5 w-3.5" accentColor="#22d3ee" />
                            <span>+{def.rewardApoShards}</span>
                          </span>
                          {def.rewardRadiantShards > 0 && (
                            <span className="text-amber-300">+{def.rewardRadiantShards} Rad</span>
                          )}
                          <span className="text-purple-300">+{def.rewardReforgeCores} Cores</span>
                          {def.rewardAwakeningShards > 0 && (
                            <span className="text-emerald-300">+{def.rewardAwakeningShards} Awk</span>
                          )}
                        </div>
                        {def.hasMysteryCache && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                            <Gift className="h-3 w-3 shrink-0" />
                            <span>Bonus Mystery Cache</span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isActive || lockedCompleted}
                        onClick={() => onSelectBounty(def)}
                        className="mt-2 min-h-[clamp(30px,7dvh,36px)] w-full rounded-lg bg-amber-400 px-2 py-1 font-display text-[clamp(10px,2.1dvh,11.5px)] font-extrabold text-stone-950 transition active:scale-95 disabled:bg-stone-800 disabled:text-stone-400"
                      >
                        {isActive && activeBounty?.completed
                          ? 'Completed'
                          : isActive
                          ? 'Active'
                          : lockedCompleted
                          ? 'Wave Cleared'
                          : 'Select'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: DAILY QUESTS & GOAL-GRADIENT BONUS CHEST TRACK */}
          {tab === 'quests' && (
            <div className="space-y-[clamp(6px,1.6dvh,12px)]">
              {/* Streak + Catch-Up + Claim All Header */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-stone-800 bg-stone-900/90 p-[clamp(7px,1.5dvh,10px)]">
                <div className="text-[clamp(10px,2.1dvh,11.5px)] text-stone-300">
                  <span className="font-bold text-amber-300">Day {dailyStreak} Streak</span>
                  <span className="mx-1 text-stone-600" aria-hidden="true">·</span>
                  <span className="font-mono-num text-stone-200">{rpg.dailyQuestDate}</span>
                  {rpg.catchUpCharges > 0 && (
                    <>
                      <span className="mx-1 text-stone-600" aria-hidden="true">·</span>
                      <span className="font-bold text-emerald-300">
                        {rpg.catchUpCharges}x Catch-Up
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  disabled={claimableDailyCount === 0}
                  onClick={() => {
                    const { next, claimedCount, catchUpUsed } = claimAllDailyQuests(rpg);
                    onRpgChange(next);
                    if (claimedCount > 0) {
                      onPushToast({
                        id: allocToastId(),
                        name: `${claimedCount} Daily Quest${claimedCount > 1 ? 's' : ''} Claimed`,
                        rarity: 4,
                        subtitle:
                          catchUpUsed > 0
                            ? `Catch-Up 2x MXP applied (${catchUpUsed} charge${catchUpUsed > 1 ? 's' : ''})`
                            : 'Progress added to Daily Chest Track',
                      });
                    }
                  }}
                  className="inline-flex min-h-[clamp(32px,7.5dvh,38px)] items-center gap-1.5 rounded-lg bg-sky-400 px-3 py-1 font-display text-[clamp(10px,2.1dvh,11.5px)] font-extrabold text-stone-950 active:scale-95 disabled:bg-stone-800 disabled:text-stone-500 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Claim Completed ({claimableDailyCount})</span>
                </button>
              </div>

              {/* Daily 2/4 & 4/4 Bonus Chest Track (Goal Gradient) */}
              <div className="rounded-xl border border-sky-400/35 bg-stone-900/80 p-[clamp(7px,1.6dvh,11px)]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div>
                    <div className="text-[clamp(10.5px,2.2dvh,12px)] font-bold text-sky-200">
                      Chest Track ({completedDailyCount}/4)
                    </div>
                    <p className="text-[clamp(9px,1.8dvh,10px)] text-stone-400">
                      Supply chest at 2/4 · Grand Cache at 4/4.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={completedDailyCount < 2 || chest2Claimed}
                      onClick={() => {
                        const res = claimDailyChest(rpg, 2);
                        if (res.ok) {
                          onRpgChange(res.next);
                          if (res.toast) onPushToast(res.toast);
                        }
                      }}
                      className={`inline-flex min-h-[clamp(30px,7dvh,36px)] items-center gap-1 rounded-lg px-2.5 py-1 text-[clamp(9.5px,2dvh,11px)] font-extrabold transition active:scale-95 whitespace-nowrap ${
                        chest2Claimed
                          ? 'border border-stone-800 bg-stone-950 text-emerald-400'
                          : completedDailyCount >= 2
                          ? 'bg-sky-400 text-stone-950 shadow-md'
                          : 'border border-stone-800 bg-stone-950 text-stone-500'
                      }`}
                    >
                      <Gift className="h-3 w-3" />
                      <span>{chest2Claimed ? '2/4 Claimed' : '2/4 Chest'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={completedDailyCount < 4 || chest4Claimed}
                      onClick={() => {
                        const res = claimDailyChest(rpg, 4);
                        if (res.ok) {
                          onRpgChange(res.next);
                          if (res.toast) onPushToast(res.toast);
                        }
                      }}
                      className={`inline-flex min-h-[clamp(30px,7dvh,36px)] items-center gap-1 rounded-lg px-2.5 py-1 text-[clamp(9.5px,2dvh,11px)] font-extrabold transition active:scale-95 whitespace-nowrap ${
                        chest4Claimed
                          ? 'border border-stone-800 bg-stone-950 text-emerald-400'
                          : completedDailyCount >= 4
                          ? 'bg-amber-400 text-stone-950 shadow-md'
                          : 'border border-stone-800 bg-stone-950 text-stone-500'
                      }`}
                    >
                      <Crown className="h-3 w-3" />
                      <span>{chest4Claimed ? '4/4 Claimed' : '4/4 Cache'}</span>
                    </button>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        completedDailyCount >= step ? 'bg-sky-400' : 'bg-stone-800'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* 4 Daily Quest Cards */}
              <div className="grid gap-2 sm:grid-cols-2">
                {rpg.dailyQuests.map((q) => {
                  const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                  const done = q.progress >= q.target;
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-stone-800 bg-stone-900/85 p-2.5"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="font-display text-[clamp(11px,2.1dvh,12.5px)] font-bold text-stone-100">{q.title}</div>
                        <span className="font-mono-num shrink-0 text-[11px] font-bold text-sky-300">
                          {q.progress}/{q.target}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                        <div
                          className={`h-full transition-all ${done ? 'bg-emerald-400' : 'bg-sky-400'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] text-stone-400">
                        <span className="font-mono-num">
                          +{q.rewardApoShards} Shards · +{q.rewardCores} Cores · +{q.rewardMasteryXp} MXP
                        </span>
                        {q.claimed ? (
                          <span className="font-bold text-emerald-400">Claimed</span>
                        ) : done ? (
                          <span className="font-bold text-sky-300">Ready</span>
                        ) : (
                          <span>{pct}%</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: PROGRESSIVE MULTI-TIER MILESTONE CHAINS */}
          {tab === 'achievements' && (
            <div className="space-y-[clamp(6px,1.6dvh,12px)]">
              <div className="flex items-center justify-between gap-1.5 rounded-xl border border-stone-800 bg-stone-900/90 p-[clamp(7px,1.5dvh,10px)]">
                <div className="text-[clamp(10px,2.1dvh,11.5px)] text-stone-300">
                  <span className="font-bold text-purple-300">Milestones</span>
                  <span className="mx-1 text-stone-600" aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {claimedTiersCount}/{totalTiersCount} Claimed
                  </span>
                </div>
                <button
                  type="button"
                  disabled={readyMilestoneCount === 0}
                  onClick={() => {
                    const { next, claimedCount } = claimAllReadyMilestones(rpg);
                    if (claimedCount > 0) {
                      onRpgChange(next);
                      onPushToast({
                        id: allocToastId(),
                        name: `${claimedCount} Milestone${claimedCount > 1 ? 's' : ''} Claimed`,
                        rarity: 5,
                        subtitle: 'Next Milestone Tiers unlocked with carried progress',
                      });
                    }
                  }}
                  className="inline-flex min-h-[clamp(32px,7.5dvh,38px)] items-center gap-1.5 rounded-lg bg-purple-400 px-3 py-1 font-display text-[clamp(10px,2.1dvh,11.5px)] font-extrabold text-stone-950 active:scale-95 disabled:bg-stone-800 disabled:text-stone-500 whitespace-nowrap"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>Claim All ({readyMilestoneCount})</span>
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {milestoneViews.map((view) => {
                  const def = view.currentTier;
                  return (
                    <div
                      key={view.chain.chainId}
                      className={`flex flex-col justify-between rounded-xl border p-2.5 ${
                        view.ready
                          ? 'border-purple-400/70 bg-stone-900'
                          : 'border-stone-800 bg-stone-900/80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="font-bold text-purple-300 truncate">
                            {view.chain.trackName} · T{view.tierIndex + 1}/{view.totalTiers}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0" aria-label="Tier progress">
                            {view.chain.tiers.map((t, idx) => {
                              const claimed = Boolean(rpg.achievements[t.id]?.claimed);
                              const active = idx === view.tierIndex && !view.allClaimed;
                              return (
                                <span
                                  key={t.id}
                                  className={`h-1.5 w-2.5 rounded-full ${
                                    claimed
                                      ? 'bg-emerald-400'
                                      : active
                                      ? 'bg-purple-400'
                                      : 'bg-stone-800'
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>

                        <div className="mt-1 flex items-center justify-between gap-1">
                          <span className="font-display text-[clamp(11px,2.1dvh,12.5px)] font-bold text-stone-100 truncate">{def.title}</span>
                          <span className="font-mono-num text-[10.5px] font-bold text-stone-200 shrink-0">
                            {Math.min(view.progress, def.target)}/{def.target}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[clamp(9.5px,1.8dvh,10.5px)] leading-tight text-stone-400">{def.desc}</p>

                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                          <div
                            className={`h-full transition-all ${
                              view.allClaimed
                                ? 'bg-emerald-400'
                                : view.ready
                                ? 'bg-purple-400'
                                : 'bg-amber-400/80'
                            }`}
                            style={{ width: `${view.pct}%` }}
                          />
                        </div>

                        <div className="mt-1.5 font-mono-num text-[10px] text-amber-300">
                          +{def.rewardRadiantShards} Rad · +{def.rewardAwakeningShards} Awk · +{def.rewardMasteryXp} MXP
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!view.ready}
                        onClick={() => {
                          const next = claimAchievement(rpg, def.id);
                          if (next) onRpgChange(next);
                        }}
                        className="mt-2 min-h-[clamp(30px,7dvh,36px)] w-full rounded-lg bg-purple-400 px-2.5 py-1 font-display text-[clamp(10px,2.1dvh,11.5px)] font-extrabold text-stone-950 active:scale-95 disabled:bg-stone-800 disabled:text-stone-400"
                      >
                        {view.allClaimed
                          ? 'Claimed'
                          : view.ready
                          ? `Claim Tier ${view.tierIndex + 1}`
                          : `${view.pct}%`}
                      </button>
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
