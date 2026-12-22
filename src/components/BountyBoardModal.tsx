import React, { useState } from 'react';
import { ResponsiveGrid } from './ResponsiveGrid';
import {
  BountyCompassIcon,
  CheckMedallionIcon,
  CloseRuneIcon,
  CrownMonarchIcon,
  FlameEssenceIcon,
  RefreshCycleIcon,
  RelicAwardIcon,
  ScrollQuestsIcon,
  SparkleStarIcon,
  TreasureChestIcon,
} from './FantasyIcons';
import { PlayZone } from '../game/fountain';
import {
  MILESTONE_CHAINS,
  RpgState,
  claimAchievement,
  claimAllDailyQuests,
  claimAllReadyMilestones,
  claimDailyChest,
  getActiveMilestoneTrackViews,
  getDailyStreak,
  getMaxMasteryRank,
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

  const maxMasteryRank = getMaxMasteryRank(rpg.fountainStatueLevel);
  const masteryNeed = masteryXpForNext(rpg.masteryRank);
  const masteryPct =
    rpg.masteryRank >= maxMasteryRank
      ? 100
      : Math.min(100, Math.round((rpg.masteryXp / Math.max(1, masteryNeed)) * 100));

  const nextStreakBonus =
    commissionStreak >= 1 ? Math.min(2, Math.max(1, Math.round(commissionStreak * 0.6))) : 0;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset"
    >
      <div className="flex max-h-[90dvh] w-[clamp(480px,82vw,800px)] max-w-[94vw] flex-col overflow-hidden rounded-[calc(16*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 text-[#3a3126] shadow-2xl">
        {/* Compact Sticky Header */}
        <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))] border-b border-[#cbbba0] bg-gradient-to-b from-[#d7cab2]/75 to-transparent px-[calc(16*var(--ui-u))] py-[calc(8*var(--ui-u))]">
          <div className="flex min-w-0 items-center gap-[calc(10*var(--ui-u))]">
            <div className="flex aspect-square h-[max(30px,calc(36*var(--ui-u)))] w-[max(30px,calc(36*var(--ui-u)))] shrink-0 items-center justify-center rounded-[calc(10*var(--ui-u))] border border-[#bfa77c] bg-[#faf6ee] text-[#0891b2] shadow-sm">
              <BountyCompassIcon className="h-[max(15px,calc(18*var(--ui-u)))] w-[max(15px,calc(18*var(--ui-u)))]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-[max(12px,calc(15*var(--ui-u)))] font-extrabold tracking-wide text-[#352c21]">
                Commissions &amp; Milestones
              </h2>
              <div className="flex flex-wrap items-center gap-x-[calc(6*var(--ui-u))] text-[max(9.5px,calc(10.5*var(--ui-u)))] text-[#6e5f4b] font-mono-num">
                <span className="font-bold text-amber-700">
                  Mastery {rpg.masteryRank}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  +{(rpg.masteryRank - 1) * 1.5}% Stats
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-[#0369a1]">
                  {rpg.masteryRank >= maxMasteryRank ? 'MAX' : `${rpg.masteryXp}/${masteryNeed} MXP`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Commissions Board"
            className="ui-square-btn flex h-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] w-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] shrink-0 items-center justify-center rounded-full border border-[#bfb095] bg-[#f5efe2]/85 text-[#5c4f3d] hover:bg-white active:scale-95"
          >
            <CloseRuneIcon className="h-[max(16px,calc(18*var(--ui-u)))] w-[max(16px,calc(18*var(--ui-u)))]" />
          </button>
        </div>

        {/* Hairline Mastery Bar */}
        <div className="h-[max(4px,calc(4*var(--ui-u)))] w-full bg-[#c9bda5]">
          <div className="h-full bg-gradient-to-r from-[#2dd4bf] to-[#06b6d4] transition-all" style={{ width: `${masteryPct}%` }} />
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-[calc(6*var(--ui-u))] overflow-x-auto border-b border-[#cbbba0] bg-[#d5c8b0]/65 px-[calc(16*var(--ui-u))] py-[calc(6*var(--ui-u))]">
          <button
            type="button"
            onClick={() => setTab('bounties')}
            className={`inline-flex min-h-[var(--ui-hit-min)] shrink-0 items-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] px-[calc(12*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold whitespace-nowrap transition ${
              tab === 'bounties'
                ? 'bg-[#faf6ee] text-[#2e261c] shadow-sm'
                : 'text-[#665743] hover:text-[#2e261c]'
            }`}
          >
            <FlameEssenceIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] text-[#0891b2]" />
            <span>W{currentWave} Commissions</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('quests')}
            className={`inline-flex min-h-[var(--ui-hit-min)] shrink-0 items-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] px-[calc(12*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold whitespace-nowrap transition ${
              tab === 'quests'
                ? 'bg-[#faf6ee] text-[#2e261c] shadow-sm'
                : 'text-[#665743] hover:text-[#2e261c]'
            }`}
          >
            <ScrollQuestsIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] text-[#0369a1]" />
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
            className={`inline-flex min-h-[var(--ui-hit-min)] shrink-0 items-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] px-[calc(12*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold whitespace-nowrap transition ${
              tab === 'achievements'
                ? 'bg-[#faf6ee] text-[#2e261c] shadow-sm'
                : 'text-[#665743] hover:text-[#2e261c]'
            }`}
          >
            <RelicAwardIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] text-amber-700" />
            <span>Milestones {readyMilestoneCount > 0 ? `(${readyMilestoneCount})` : ''}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-[calc(16*var(--ui-u))]">
          {/* TAB 1: PER-WAVE COMMISSIONS */}
          {tab === 'bounties' && (
            <div className="space-y-[calc(10*var(--ui-u))]">
              {/* Active Wave Commission Status & Streak Bar */}
              <div className="rounded-[calc(12*var(--ui-u))] border border-[#cbbba0] bg-[#f7f2e7]/92 p-[calc(10*var(--ui-u))]">
                <div className="flex flex-wrap items-center justify-between gap-[calc(8*var(--ui-u))]">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-[calc(6*var(--ui-u))] text-[max(9.5px,calc(10.5*var(--ui-u)))] font-semibold text-[#0369a1]">
                      <span>W{currentWave} Contract</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-amber-700">
                        {commissionStreak > 0
                          ? `Streak ${commissionStreak}x (+${nextStreakBonus} Shards)`
                          : 'Clear wave to streak'}
                      </span>
                    </div>
                    {activeBounty ? (
                      <>
                        <div className="mt-0.5 font-display text-[max(11.5px,calc(13*var(--ui-u)))] font-bold text-[#352c21]">
                          {activeBounty.def.title}
                        </div>
                        <div className="mt-[calc(4*var(--ui-u))] flex items-center gap-[calc(8*var(--ui-u))]">
                          <div className="h-[max(5px,calc(6*var(--ui-u)))] flex-1 overflow-hidden rounded-full bg-[#c9bda5]">
                            <div
                              className={`h-full transition-all duration-150 ${
                                activeBounty.completed
                                  ? 'bg-emerald-600'
                                  : 'bg-gradient-to-r from-[#2dd4bf] to-[#06b6d4]'
                              }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round((activeBounty.progress / Math.max(1, activeBounty.def.targetCount)) * 100)
                                )}%`,
                              }}
                            />
                          </div>
                          <span className="font-mono-num text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold text-[#352c21]">
                            {activeBounty.progress}/{activeBounty.def.targetCount}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-0.5 text-[max(10.5px,calc(11.5*var(--ui-u)))] text-[#6b5c48]">Choose a Wave {currentWave} contract below.</div>
                    )}
                  </div>

                  <div className="flex items-center gap-[calc(6*var(--ui-u))]">
                    {activeBounty?.completed && !activeBounty.claimed ? (
                      <button
                        type="button"
                        onClick={onClaimBounty}
                        className="inline-flex min-h-[var(--ui-hit-min)] items-center gap-[calc(6*var(--ui-u))] rounded-full border border-[#0e7490] bg-[#0891b2] px-[calc(14*var(--ui-u))] font-display text-[max(10.5px,calc(12*var(--ui-u)))] font-extrabold text-white shadow-sm hover:bg-[#0e7490] active:scale-95 whitespace-nowrap"
                      >
                        <CheckMedallionIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                        <span>Claim Reward</span>
                      </button>
                    ) : activeBounty?.completed && activeBounty.claimed ? (
                      <span className="text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold text-emerald-700">
                        W{currentWave} Cleared
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={rerollsRemaining <= 0}
                        onClick={onRerollCommissions}
                        className="inline-flex min-h-[var(--ui-hit-min)] items-center gap-[calc(5*var(--ui-u))] rounded-full border border-[#b49d76] bg-[#faf6ee] px-[calc(12*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white active:scale-95 disabled:opacity-45 whitespace-nowrap"
                      >
                        <RefreshCycleIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] text-[#0891b2]" />
                        <span>Reroll ({rerollsRemaining})</span>
                      </button>
                    )}
                  </div>
                </div>
                {activeZone === 'park_lobby' && !activeBounty?.completed && (
                  <p className="mt-1 text-[max(9.5px,calc(10.5*var(--ui-u)))] text-[#6b5c48]">
                    Deploy through portal to activate contract on Wave {currentWave}.
                  </p>
                )}
              </div>

              {/* 3 Wave-Scoped Contract Offers */}
              <ResponsiveGrid className="!grid-cols-1 sm:!grid-cols-3 !gap-[calc(10*var(--ui-u))]">
                {waveCommissions.map((def) => {
                  const isActive = activeBounty?.def.id === def.id;
                  const lockedCompleted = Boolean(activeBounty?.completed && activeBounty.def.waveNumber === currentWave);
                  const tierLabel =
                    def.tier === 'apex' ? 'Apex Cache' : def.tier === 'veteran' ? 'Tactical' : 'Vanguard';
                  const tierTone =
                    def.tier === 'apex'
                      ? 'text-rose-700'
                      : def.tier === 'veteran'
                      ? 'text-[#0369a1]'
                      : 'text-amber-700';

                  return (
                    <div
                      key={def.id}
                      className={`flex flex-col justify-between rounded-[calc(12*var(--ui-u))] border p-[calc(10*var(--ui-u))] ${
                        isActive ? 'border-[#0891b2] bg-[#faf6ee] shadow-sm' : 'border-[#d6c9b2] bg-[#f7f2e7]/90'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[max(10px,calc(10.5*var(--ui-u)))]">
                          <span className={`font-bold ${tierTone}`}>{tierLabel}</span>
                          <span className="truncate text-[#73644f]">{def.landmark?.split(' ')[0] || 'District'}</span>
                        </div>
                        <div className="mt-[calc(4*var(--ui-u))] font-display text-[max(11.5px,calc(12.5*var(--ui-u)))] font-bold text-[#352c21]">{def.title}</div>
                        <p className="mt-0.5 text-[max(10px,calc(10.5*var(--ui-u)))] leading-tight text-[#685946]">{def.description}</p>

                        <div className="mt-[calc(8*var(--ui-u))] flex flex-wrap items-center gap-x-[calc(6*var(--ui-u))] gap-y-0.5 border-t border-[#e3d8c4] pt-[calc(6*var(--ui-u))] font-mono-num text-[max(9.5px,calc(10*var(--ui-u)))] font-bold text-[#0369a1]">
                          <span className="inline-flex items-center gap-0.5">
                            <ItemArtwork kind="shard" itemId="apo" alt="Apo Shard" sizeClass="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" accentColor="#0891b2" />
                            <span>+{def.rewardApoShards}</span>
                          </span>
                          {def.rewardRadiantShards > 0 && (
                            <span className="text-amber-700">+{def.rewardRadiantShards} Rad</span>
                          )}
                          <span className="text-violet-700">+{def.rewardReforgeCores} Cores</span>
                          {def.rewardAwakeningShards > 0 && (
                            <span className="text-emerald-700">+{def.rewardAwakeningShards} Awk</span>
                          )}
                        </div>
                        {def.hasMysteryCache && (
                          <div className="mt-1 flex items-center gap-1 text-[max(9.5px,calc(10*var(--ui-u)))] font-semibold text-amber-700">
                            <TreasureChestIcon className="h-[max(12px,calc(12*var(--ui-u)))] w-[max(12px,calc(12*var(--ui-u)))] shrink-0" />
                            <span>Bonus Mystery Cache</span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isActive || lockedCompleted}
                        onClick={() => onSelectBounty(def)}
                        className="mt-[calc(8*var(--ui-u))] min-h-[var(--ui-hit-min)] w-full rounded-full border border-[#0e7490] bg-[#0891b2] px-[calc(10*var(--ui-u))] font-display text-[max(10.5px,calc(11.5*var(--ui-u)))] font-extrabold text-white shadow-sm transition hover:bg-[#0e7490] active:scale-95 disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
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
              </ResponsiveGrid>
            </div>
          )}

          {/* TAB 2: DAILY QUESTS & GOAL-GRADIENT BONUS CHEST TRACK */}
          {tab === 'quests' && (
            <div className="space-y-[calc(10*var(--ui-u))]">
              {/* Streak + Catch-Up + Claim All Header */}
              <div className="flex flex-wrap items-center justify-between gap-[calc(8*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-[#cbbba0] bg-[#f7f2e7]/92 p-[calc(10*var(--ui-u))]">
                <div className="text-[max(10.5px,calc(11.5*var(--ui-u)))] text-[#5c4f3d]">
                  <span className="font-bold text-amber-700">Day {dailyStreak} Streak</span>
                  <span className="mx-1 text-[#b4a68d]" aria-hidden="true">·</span>
                  <span className="font-mono-num text-[#352c21]">{rpg.dailyQuestDate}</span>
                  {rpg.catchUpCharges > 0 && (
                    <>
                      <span className="mx-1 text-[#b4a68d]" aria-hidden="true">·</span>
                      <span className="font-bold text-emerald-700">
                        {rpg.catchUpCharges}x Catch-Up
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  disabled={claimableDailyCount === 0}
                  onClick={() => {
                    const { next } = claimAllDailyQuests(rpg);
                    onRpgChange(next);
                  }}
                  className="inline-flex min-h-[var(--ui-hit-min)] items-center gap-[calc(6*var(--ui-u))] rounded-full border border-[#0e7490] bg-[#0891b2] px-[calc(14*var(--ui-u))] font-display text-[max(10.5px,calc(11.5*var(--ui-u)))] font-extrabold text-white shadow-sm hover:bg-[#0e7490] active:scale-95 disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660] whitespace-nowrap"
                >
                  <SparkleStarIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                  <span>Claim Completed ({claimableDailyCount})</span>
                </button>
              </div>

              {/* Daily 2/4 & 4/4 Bonus Chest Track (Goal Gradient) */}
              <div className="rounded-[calc(12*var(--ui-u))] border border-[#cbbba0] bg-[#e5dac4]/70 p-[calc(10*var(--ui-u))]">
                <div className="flex flex-wrap items-center justify-between gap-[calc(8*var(--ui-u))]">
                  <div>
                    <div className="text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#0369a1]">
                      Chest Track ({completedDailyCount}/4)
                    </div>
                    <p className="text-[max(9.5px,calc(10.5*var(--ui-u)))] text-[#6b5c48]">
                      Supply chest at 2/4 · Grand Cache at 4/4.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-[calc(6*var(--ui-u))]">
                    <button
                      type="button"
                      disabled={completedDailyCount < 2 || chest2Claimed}
                      onClick={() => {
                        const res = claimDailyChest(rpg, 2);
                        if (res.ok) {
                          onRpgChange(res.next);
                        }
                      }}
                      className={`inline-flex min-h-[var(--ui-hit-min)] items-center gap-[calc(5*var(--ui-u))] rounded-full px-[calc(12*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] font-extrabold transition active:scale-95 whitespace-nowrap ${
                        chest2Claimed
                          ? 'border border-[#cbbba0] bg-[#ebe2cf] text-emerald-700'
                          : completedDailyCount >= 2
                          ? 'border border-[#0e7490] bg-[#0891b2] text-white shadow-sm'
                          : 'border border-[#c2b59b] bg-[#d5cab4] text-[#847660]'
                      }`}
                    >
                      <TreasureChestIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))]" />
                      <span>{chest2Claimed ? '2/4 Claimed' : '2/4 Chest'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={completedDailyCount < 4 || chest4Claimed}
                      onClick={() => {
                        const res = claimDailyChest(rpg, 4);
                        if (res.ok) {
                          onRpgChange(res.next);
                        }
                      }}
                      className={`inline-flex min-h-[var(--ui-hit-min)] items-center gap-[calc(5*var(--ui-u))] rounded-full px-[calc(12*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] font-extrabold transition active:scale-95 whitespace-nowrap ${
                        chest4Claimed
                          ? 'border border-[#cbbba0] bg-[#ebe2cf] text-emerald-700'
                          : completedDailyCount >= 4
                          ? 'border border-[#0e7490] bg-[#0891b2] text-white shadow-sm'
                          : 'border border-[#c2b59b] bg-[#d5cab4] text-[#847660]'
                      }`}
                    >
                      <CrownMonarchIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))]" />
                      <span>{chest4Claimed ? '4/4 Claimed' : '4/4 Cache'}</span>
                    </button>
                  </div>
                </div>
                <div className="mt-[calc(8*var(--ui-u))] grid grid-cols-4 gap-[calc(6*var(--ui-u))]">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-[max(5px,calc(6*var(--ui-u)))] rounded-full transition-colors ${
                        completedDailyCount >= step ? 'bg-[#0891b2]' : 'bg-[#c9bda5]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* 4 Daily Quest Cards */}
              <div className="grid gap-[calc(8*var(--ui-u))] sm:grid-cols-2">
                {rpg.dailyQuests.map((q) => {
                  const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                  const done = q.progress >= q.target;
                  return (
                    <div
                      key={q.id}
                      className="rounded-[calc(12*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 p-[calc(10*var(--ui-u))]"
                    >
                      <div className="flex items-start justify-between gap-[calc(6*var(--ui-u))]">
                        <div className="font-display text-[max(11px,calc(12.5*var(--ui-u)))] font-bold text-[#352c21]">{q.title}</div>
                        <span className="font-mono-num shrink-0 text-[max(10.5px,calc(11*var(--ui-u)))] font-bold text-[#0369a1]">
                          {q.progress}/{q.target}
                        </span>
                      </div>
                      <div className="mt-[calc(6*var(--ui-u))] h-[max(5px,calc(6*var(--ui-u)))] w-full overflow-hidden rounded-full bg-[#c9bda5]">
                        <div
                          className={`h-full transition-all ${done ? 'bg-emerald-600' : 'bg-gradient-to-r from-[#2dd4bf] to-[#06b6d4]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-[calc(6*var(--ui-u))] flex items-center justify-between gap-1 text-[max(9.5px,calc(10.5*var(--ui-u)))] text-[#6b5c48]">
                        <span className="font-mono-num font-medium">
                          +{q.rewardApoShards} Shards · +{q.rewardCores} Cores · +{q.rewardMasteryXp} MXP
                        </span>
                        {q.claimed ? (
                          <span className="font-bold text-emerald-700">Claimed</span>
                        ) : done ? (
                          <span className="font-bold text-[#0891b2]">Ready</span>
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
            <div className="space-y-[calc(10*var(--ui-u))]">
              <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-[#cbbba0] bg-[#f7f2e7]/92 p-[calc(10*var(--ui-u))]">
                <div className="text-[max(10.5px,calc(11.5*var(--ui-u)))] text-[#5c4f3d]">
                  <span className="font-bold text-amber-700">Milestones</span>
                  <span className="mx-1 text-[#b4a68d]" aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-[#352c21]">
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
                    }
                  }}
                  className="inline-flex min-h-[var(--ui-hit-min)] items-center gap-[calc(6*var(--ui-u))] rounded-full border border-[#0e7490] bg-[#0891b2] px-[calc(14*var(--ui-u))] font-display text-[max(10.5px,calc(11.5*var(--ui-u)))] font-extrabold text-white shadow-sm hover:bg-[#0e7490] active:scale-95 disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660] whitespace-nowrap"
                >
                  <CrownMonarchIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                  <span>Claim All ({readyMilestoneCount})</span>
                </button>
              </div>

              <div className="grid gap-[calc(10*var(--ui-u))] sm:grid-cols-2">
                {milestoneViews.map((view) => {
                  const def = view.currentTier;
                  return (
                    <div
                      key={view.chain.chainId}
                      className={`flex flex-col justify-between rounded-[calc(12*var(--ui-u))] border p-[calc(10*var(--ui-u))] ${
                        view.ready
                          ? 'border-[#0891b2] bg-[#faf6ee] shadow-sm'
                          : 'border-[#d6c9b2] bg-[#f7f2e7]/90'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[max(9.5px,calc(10.5*var(--ui-u)))]">
                          <span className="font-bold text-[#0369a1] truncate">
                            {view.chain.trackName} · T{view.tierIndex + 1}/{view.totalTiers}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0" aria-label="Tier progress">
                            {view.chain.tiers.map((t, idx) => {
                              const claimed = Boolean(rpg.achievements[t.id]?.claimed);
                              const active = idx === view.tierIndex && !view.allClaimed;
                              return (
                                <span
                                  key={t.id}
                                  className={`h-[max(5px,calc(6*var(--ui-u)))] w-[max(9px,calc(10*var(--ui-u)))] rounded-full ${
                                    claimed
                                      ? 'bg-emerald-600'
                                      : active
                                      ? 'bg-[#0891b2]'
                                      : 'bg-[#c9bda5]'
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>

                        <div className="mt-[calc(4*var(--ui-u))] flex items-center justify-between gap-1">
                          <span className="font-display text-[max(11px,calc(12.5*var(--ui-u)))] font-bold text-[#352c21] truncate">{def.title}</span>
                          <span className="font-mono-num text-[max(10px,calc(10.5*var(--ui-u)))] font-bold text-[#5c4f3d] shrink-0">
                            {Math.min(view.progress, def.target)}/{def.target}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[max(9.5px,calc(10.5*var(--ui-u)))] leading-tight text-[#685946]">{def.desc}</p>

                        <div className="mt-[calc(6*var(--ui-u))] h-[max(5px,calc(6*var(--ui-u)))] w-full overflow-hidden rounded-full bg-[#c9bda5]">
                          <div
                            className={`h-full transition-all ${
                              view.allClaimed
                                ? 'bg-emerald-600'
                                : view.ready
                                ? 'bg-[#0891b2]'
                                : 'bg-amber-600/80'
                            }`}
                            style={{ width: `${view.pct}%` }}
                          />
                        </div>

                        <div className="mt-[calc(6*var(--ui-u))] font-mono-num text-[max(9.5px,calc(10*var(--ui-u)))] font-semibold text-amber-700">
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
                        className="mt-[calc(8*var(--ui-u))] min-h-[var(--ui-hit-min)] w-full rounded-full border border-[#0e7490] bg-[#0891b2] px-[calc(10*var(--ui-u))] font-display text-[max(10.5px,calc(11.5*var(--ui-u)))] font-extrabold text-white shadow-sm hover:bg-[#0e7490] active:scale-95 disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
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
