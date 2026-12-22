import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangleIcon,
  CheckMedallionIcon,
  ClockSandIcon,
  CloseRuneIcon,
  CombatSwordsIcon,
  PadlockLockedIcon,
  TrophyGobletIcon,
  WarningShieldIcon,
} from '../FantasyIcons';
import { Item, RpgState } from '../../game/rpg';
import {
  computeItemEstimatedValue,
  computePvpRank,
  isItemWagerEligible,
  PvpMatchResult,
  PvpSessionState,
  WagerItemPayload,
} from '../../multiplayer/protocol';
import { ItemArtwork } from '../ItemArtwork';

const RARITY_BORDER: Record<number, string> = {
  1: 'border-[#c8b99c] text-[#4a3e30]',
  2: 'border-emerald-600/60 text-emerald-700',
  3: 'border-[#0891b2]/65 text-[#0369a1]',
  4: 'border-purple-600/65 text-purple-700',
  5: 'border-amber-600/75 text-amber-700',
};

interface WagerModalProps {
  session: PvpSessionState;
  selfUid: string;
  rpg: RpgState;
  lockedItemIds: ReadonlySet<string>;
  onRespondInvite: (matchId: string, accept: boolean) => void;
  onSelectWager: (matchId: string, itemId: string) => void;
  onConfirmWager: (matchId: string, confirmed: boolean) => void;
  onCancel: (matchId: string) => void;
}

export const PvPWagerModal: React.FC<WagerModalProps> = ({
  session,
  selfUid,
  rpg,
  lockedItemIds,
  onRespondInvite,
  onSelectWager,
  onConfirmWager,
  onCancel,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  const isChallenger = session.challengerUid === selfUid;
  const opponentName = isChallenger ? session.targetName : session.challengerName;
  const myWager = isChallenger ? session.challengerWager : session.targetWager;
  const oppWager = isChallenger ? session.targetWager : session.challengerWager;
  const myConfirmed = isChallenger ? session.challengerConfirmed : session.targetConfirmed;
  const oppConfirmed = isChallenger ? session.targetConfirmed : session.challengerConfirmed;
  const secondsLeft = Math.max(0, Math.ceil((session.expiresAt - nowMs) / 1000));

  const inventoryEntries = useMemo(() => {
    const all: Item[] = [...rpg.weapons, ...rpg.artifacts];
    return all
      .map((item) => ({
        item,
        value: computeItemEstimatedValue(item),
        check: isItemWagerEligible(item, rpg, lockedItemIds),
      }))
      .sort((a, b) => Number(b.check.eligible) - Number(a.check.eligible) || b.value - a.value);
  }, [rpg, lockedItemIds]);

  const renderWagerCard = (title: string, wager: WagerItemPayload | null, confirmed: boolean) => (
    <div
      className={`rounded-lg border p-3 ${
        confirmed ? 'border-emerald-600/60 bg-emerald-50/90' : 'border-[#d6c9b2] bg-[#f7f2e7]/90'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
        <span className="truncate text-[#5c4f3d]">{title}</span>
        {confirmed ? (
          <span className="flex items-center gap-1 text-emerald-700">
            <CheckMedallionIcon className="h-3.5 w-3.5" /> CONFIRMED
          </span>
        ) : (
          <span className="text-[#73644f]">Selecting...</span>
        )}
      </div>
      {wager ? (
        <div className="flex items-center gap-2.5">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded border border-[#cbbba0] bg-[#ebe2cf] p-1">
            <ItemArtwork
              kind={wager.kind}
              itemId={wager.id}
              alt={wager.name}
              rarity={wager.rarity}
              sizeClass="h-10 w-10"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-[#352c21]">{wager.name}</div>
            <div className="text-[11px] text-amber-700">
              {'★'.repeat(wager.rarity)} · Lv.{wager.level} · {wager.kind.toUpperCase()}
            </div>
            <div className="text-[11px] font-semibold text-[#0369a1]">
              Est. Value: {wager.estimatedValue.toLocaleString()} pts
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-12 items-center justify-center rounded border border-dashed border-[#cbbba0] text-xs text-[#73644f]">
          No item staked yet
        </div>
      )}
    </div>
  );

  // Phase 1: Invitation popup
  if (session.phase === 'invited') {
    return (
      <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset">
        <div className="max-h-[90dvh] w-[clamp(320px,54vw,440px)] max-w-[92vw] overflow-y-auto rounded-[calc(14*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-4 text-[#3a3126] shadow-2xl">
          <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))]">
            <span className="flex items-center gap-[calc(6*var(--ui-u))] text-[max(12px,calc(13.5*var(--ui-u)))] font-black uppercase tracking-wider text-rose-700">
              <CombatSwordsIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" /> 1v1 Betting PvP Challenge
            </span>
            <span className="flex items-center gap-1 text-[max(11px,calc(12*var(--ui-u)))] font-bold text-amber-800 shrink-0">
              <ClockSandIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" /> {secondsLeft}s
            </span>
          </div>

          {isChallenger ? (
            <div className="mt-[calc(14*var(--ui-u))] space-y-[calc(14*var(--ui-u))]">
              <p className="text-[max(12px,calc(13.5*var(--ui-u)))] text-[#4a3e30]">
                Waiting for <span className="font-bold text-[#2e261c]">{opponentName}</span> to accept your 1v1 Sky Arena wager challenge...
              </p>
              <button
                type="button"
                onClick={() => onCancel(session.matchId)}
                className="min-h-[var(--ui-hit-min)] w-full rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(12*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white"
              >
                Cancel Challenge
              </button>
            </div>
          ) : (
            <div className="mt-[calc(14*var(--ui-u))] space-y-[calc(14*var(--ui-u))]">
              <p className="text-[max(12px,calc(13.5*var(--ui-u)))] text-[#4a3e30]">
                <span className="font-bold text-[#2e261c]">{session.challengerName}</span> challenged you to a{' '}
                <span className="font-bold text-amber-800">1v1 Sky Arena Wager Match</span>! Winner takes both staked items.
              </p>
              <div className="flex gap-[calc(8*var(--ui-u))]">
                <button
                  type="button"
                  onClick={() => onRespondInvite(session.matchId, true)}
                  className="min-h-[var(--ui-hit-min)] flex-1 rounded-[calc(8*var(--ui-u))] bg-rose-600 px-[calc(10*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-black uppercase text-white hover:bg-rose-700"
                >
                  Accept &amp; Wager
                </button>
                <button
                  type="button"
                  onClick={() => onRespondInvite(session.matchId, false)}
                  className="min-h-[var(--ui-hit-min)] flex-1 rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(10*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white"
                >
                  Decline
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Phase 2: Wager selection & dual confirmation
  if (session.phase === 'wagering') {
    const hasDisparity =
      session.challengerWager && session.targetWager && session.valueDisparityRatio >= 1.5;

    return (
      <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset">
        <div className="flex max-h-[90dvh] w-[clamp(460px,78vw,720px)] max-w-[94vw] flex-col overflow-y-auto rounded-[calc(14*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-3.5 text-[#3a3126] shadow-2xl">
          <div className="flex items-center justify-between gap-[calc(8*var(--ui-u))] border-b border-[#cbbba0] pb-[calc(10*var(--ui-u))]">
            <div className="min-w-0">
              <h2 className="flex items-center gap-[calc(6*var(--ui-u))] text-[max(12px,calc(14*var(--ui-u)))] font-black uppercase tracking-wider text-[#352c21]">
                <PadlockLockedIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] text-[#0891b2] shrink-0" />
                <span className="truncate">1v1 Sky Arena Wager Setup</span>
              </h2>
              <p className="text-[max(10px,calc(11*var(--ui-u)))] text-[#6b5c48]">
                Winner takes BOTH staked items. Items lock on dual confirmation.
              </p>
            </div>
            <div className="flex items-center gap-[calc(10*var(--ui-u))] shrink-0">
              <span className="text-[max(11px,calc(12*var(--ui-u)))] font-bold text-amber-800">{secondsLeft}s</span>
              <button
                type="button"
                aria-label="Cancel Wager Setup"
                onClick={() => onCancel(session.matchId)}
                className="ui-square-btn flex h-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] w-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] items-center justify-center rounded-[calc(8*var(--ui-u))] border border-[#bfb095] bg-[#f5efe2]/85 text-[#5c4f3d] hover:bg-white hover:text-[#2e261c]"
              >
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>
          </div>

          <div className="mt-[calc(10*var(--ui-u))] grid grid-cols-1 gap-[calc(10*var(--ui-u))] sm:grid-cols-2">
            {renderWagerCard('Your Wager', myWager, myConfirmed)}
            {renderWagerCard(`${opponentName}'s Wager`, oppWager, oppConfirmed)}
          </div>

          {hasDisparity && (
            <div className="mt-[calc(10*var(--ui-u))] flex items-center gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-amber-600/60 bg-amber-50/95 px-[calc(10*var(--ui-u))] py-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] text-amber-900">
              <AlertTriangleIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-amber-700" />
              <span>
                <strong>Value Disparity ({session.valueDisparityRatio}x):</strong> One staked item is estimated significantly higher than the other. You may still agree if both players confirm.
              </span>
            </div>
          )}

          <div className="mt-[calc(10*var(--ui-u))] flex items-center justify-between text-[max(10px,calc(11*var(--ui-u)))] font-bold uppercase tracking-wider text-[#5c4f3d]">
            <span>Select Eligible Unequipped Item</span>
            <span>
              {inventoryEntries.filter((e) => e.check.eligible).length} eligible
            </span>
          </div>

          <div className="mt-[calc(6*var(--ui-u))] grid max-h-[30dvh] grid-cols-1 gap-[calc(6*var(--ui-u))] overflow-y-auto pr-1 sm:grid-cols-2">
            {inventoryEntries.map(({ item, value, check }) => {
              const selected = myWager?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!check.eligible}
                  onClick={() => onSelectWager(session.matchId, item.id)}
                  className={`flex min-h-[var(--ui-hit-min)] items-center gap-[calc(10*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border p-[calc(8*var(--ui-u))] text-left transition ${
                    selected
                      ? 'border-[#0891b2] bg-[#e0f2fe]/85'
                      : check.eligible
                      ? `${RARITY_BORDER[item.rarity] ?? 'border-[#d6c9b2]'} bg-[#f7f2e7]/90 hover:bg-[#faf6ee]`
                      : 'border-[#d6c9b2] bg-[#e5dac4]/60 opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="aspect-square h-[max(36px,calc(40*var(--ui-u)))] w-[max(36px,calc(40*var(--ui-u)))] shrink-0 overflow-hidden rounded border border-[#cbbba0] bg-[#ebe2cf] p-0.5">
                    <ItemArtwork
                      kind={item.kind}
                      itemId={item.id}
                      alt={item.name}
                      rarity={item.rarity}
                      sizeClass="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#352c21]">{item.name}</div>
                    <div className="text-[max(9.5px,calc(10.5*var(--ui-u)))] text-amber-700">
                      {'★'.repeat(item.rarity)} Lv.{item.level} · ~{value.toLocaleString()} pts
                    </div>
                    {!check.eligible && (
                      <div className="truncate text-[max(9.5px,calc(10*var(--ui-u)))] text-rose-700">{check.reason}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-[calc(12*var(--ui-u))] flex gap-[calc(8*var(--ui-u))] border-t border-[#cbbba0] pt-[calc(10*var(--ui-u))]">
            <button
              type="button"
              onClick={() => onCancel(session.matchId)}
              className="min-h-[var(--ui-hit-min)] rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(16*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!myWager || !oppWager}
              onClick={() => onConfirmWager(session.matchId, !myConfirmed)}
              className={`min-h-[var(--ui-hit-min)] flex-1 rounded-[calc(8*var(--ui-u))] border px-[calc(10*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-black uppercase tracking-wider transition disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660] ${
                myConfirmed
                  ? 'border-emerald-700 bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border-[#0e7490] bg-[#0891b2] text-white hover:bg-[#0e7490]'
              }`}
            >
              {myConfirmed
                ? 'Confirmed — Waiting for Opponent (Click to Unconfirm)'
                : !myWager || !oppWager
                ? 'Waiting for Both Players to Stake an Item'
                : 'Confirm Wager & Enter Sky Arena'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

interface ArenaHudProps {
  session: PvpSessionState;
  selfUid: string;
}

export const PvPArenaHUD: React.FC<ArenaHudProps> = ({ session, selfUid }) => {
  const isChallenger = session.challengerUid === selfUid;
  const oppUid = isChallenger ? session.targetUid : session.challengerUid;
  const me = session.combatants[selfUid];
  const opp = session.combatants[oppUid];

  const myPct = me ? Math.max(0, Math.min(100, (me.hp / Math.max(1, me.maxHp)) * 100)) : 100;
  const oppPct = opp ? Math.max(0, Math.min(100, (opp.hp / Math.max(1, opp.maxHp)) * 100)) : 100;

  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      {/* Top 1v1 Head-to-Head Bar */}
      <div className="mx-auto mt-[calc(10*var(--ui-u))] flex w-[clamp(360px,68vw,700px)] max-w-[90vw] items-center gap-[calc(10*var(--ui-u))]">
        <div className="flex-1 rounded-[calc(8*var(--ui-u))] border border-cyan-500/60 bg-slate-950/90 p-[calc(8*var(--ui-u))]">
          <div className="flex justify-between text-[max(10.5px,calc(12*var(--ui-u)))] font-black text-cyan-300">
            <span className="truncate">{me?.username ?? 'You'}</span>
            <span className="font-mono-num shrink-0">
              {me?.hp ?? 0}/{me?.maxHp ?? 0}
            </span>
          </div>
          <div className="mt-1 h-[max(8px,calc(10*var(--ui-u)))] overflow-hidden rounded bg-slate-800">
            <div className="h-full bg-cyan-400 transition-all" style={{ width: `${myPct}%` }} />
          </div>
        </div>

        <div className="shrink-0 rounded-[calc(8*var(--ui-u))] border border-amber-500/80 bg-slate-950/95 px-[calc(12*var(--ui-u))] py-[calc(6*var(--ui-u))] text-center">
          <div className="text-[max(8.5px,calc(9*var(--ui-u)))] font-black uppercase tracking-widest text-amber-400">
            SKY ARENA
          </div>
          <div className="text-[max(11px,calc(12*var(--ui-u)))] font-black text-white">1v1</div>
        </div>

        <div className="flex-1 rounded-[calc(8*var(--ui-u))] border border-rose-500/60 bg-slate-950/90 p-[calc(8*var(--ui-u))]">
          <div className="flex justify-between text-[max(10.5px,calc(12*var(--ui-u)))] font-black text-rose-300">
            <span className="truncate">{opp?.username ?? 'Opponent'}</span>
            <span className="font-mono-num shrink-0">
              {opp?.hp ?? 0}/{opp?.maxHp ?? 0}
            </span>
          </div>
          <div className="mt-1 h-[max(8px,calc(10*var(--ui-u)))] overflow-hidden rounded bg-slate-800">
            <div className="h-full bg-rose-500 transition-all" style={{ width: `${oppPct}%` }} />
          </div>
        </div>
      </div>

      {/* Knock-out boundary edge warning */}
      {me?.nearEdge && session.phase === 'fighting' && (
        <div className="mx-auto mt-[calc(10*var(--ui-u))] flex w-fit max-w-[92vw] animate-pulse items-center gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-rose-500 bg-rose-950/95 px-[calc(14*var(--ui-u))] py-[calc(6*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-black uppercase tracking-wider text-rose-200 shadow-lg">
          <WarningShieldIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-rose-400" />
          <span>NEAR ARENA EDGE — FALLING OFF = IMMEDIATE KNOCKOUT!</span>
        </div>
      )}

      {/* 3-2-1-FIGHT Countdown Overlay */}
      {session.phase === 'countdown' && (
        <div className="fixed inset-0 flex items-center justify-center p-[calc(16*var(--ui-u))]">
          <div className="max-w-[90vw] rounded-[calc(16*var(--ui-u))] border-2 border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 px-[calc(36*var(--ui-u))] py-[calc(22*var(--ui-u))] text-center text-[#3a3126] shadow-2xl">
            <div className="text-[max(10.5px,calc(12*var(--ui-u)))] font-bold uppercase tracking-widest text-[#0369a1]">
              WAGER LOCKED · GET READY
            </div>
            <div className="mt-1 text-[max(38px,calc(58*var(--ui-u)))] font-black leading-none text-[#352c21]">
              {session.countdownRemaining > 0.35
                ? Math.ceil(session.countdownRemaining)
                : 'FIGHT!'}
            </div>
            <div className="mt-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] text-[#5c4f3d]">
              Knock your opponent off the Floating Sky Arena or reduce their HP to 0!
            </div>
          </div>
        </div>
      )}

      {/* Disconnect Grace Period Pause Overlay */}
      {session.phase === 'paused_disconnect' && (
        <div className="fixed inset-0 flex items-center justify-center bg-[#241d15]/75 p-[calc(16*var(--ui-u))]">
          <div className="w-[clamp(300px,50vw,420px)] max-w-[92vw] rounded-[calc(14*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-4 text-center text-[#3a3126] shadow-2xl">
            <AlertTriangleIcon className="mx-auto h-[max(28px,calc(32*var(--ui-u)))] w-[max(28px,calc(32*var(--ui-u)))] text-amber-700" />
            <div className="mt-[calc(8*var(--ui-u))] text-[max(13px,calc(16*var(--ui-u)))] font-black uppercase text-amber-800">
              Match Paused — Opponent Disconnected
            </div>
            <div className="mt-1 text-[max(20px,calc(24*var(--ui-u)))] font-black text-[#352c21]">
              {Math.ceil(session.pauseRemaining)}s
            </div>
            <p className="mt-1 text-[max(10.5px,calc(12*var(--ui-u)))] text-[#5c4f3d]">
              Waiting for reconnection grace period. Automatic forfeit victory if they do not return.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

interface ResultsModalProps {
  result: PvpMatchResult;
  selfUid: string;
  onReturnPlaza: () => void;
}

export const PvPMatchResultsModal: React.FC<ResultsModalProps> = ({
  result,
  selfUid,
  onReturnPlaza,
}) => {
  const isWinner = result.winnerUid === selfUid;
  const newRating = isWinner ? result.winnerNewRating : result.loserNewRating;
  const delta = isWinner ? result.winnerDelta : result.loserDelta;
  const rank = computePvpRank(newRating);

  const reasonLabel =
    result.reason === 'knockout_boundary'
      ? 'Floating Sky Arena Ring-Out Knockout'
      : result.reason === 'forfeit_disconnect'
      ? 'Opponent Disconnected (Forfeit)'
      : 'Combat Knockout (0 HP)';

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset">
      <div
        className={`max-h-[90dvh] w-[clamp(320px,54vw,460px)] max-w-[92vw] overflow-y-auto rounded-[calc(14*var(--ui-u))] border-2 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-4 text-[#3a3126] shadow-2xl ${
          isWinner ? 'border-[#0891b2]' : 'border-rose-600/80'
        }`}
      >
        <div className="text-center">
          <TrophyGobletIcon
            className={`mx-auto h-[max(34px,calc(40*var(--ui-u)))] w-[max(34px,calc(40*var(--ui-u)))] ${isWinner ? 'text-amber-700' : 'text-rose-700'}`}
          />
          <h2
            className={`mt-[calc(8*var(--ui-u))] text-[max(22px,calc(28*var(--ui-u)))] font-black uppercase tracking-wider ${
              isWinner ? 'text-amber-800' : 'text-rose-700'
            }`}
          >
            {isWinner ? 'VICTORY!' : 'DEFEAT'}
          </h2>
          <p className="mt-1 text-[max(11px,calc(12*var(--ui-u)))] font-semibold text-[#5c4f3d]">{reasonLabel}</p>
        </div>

        <div className="mt-[calc(14*var(--ui-u))] grid grid-cols-3 gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 p-[calc(10*var(--ui-u))] text-center text-[max(11px,calc(12*var(--ui-u)))]">
          <div>
            <div className="text-[max(9.5px,calc(10*var(--ui-u)))] uppercase text-[#6b5c48]">Duration</div>
            <div className="mt-0.5 font-black text-[#352c21]">{result.durationSec}s</div>
          </div>
          <div>
            <div className="text-[max(9.5px,calc(10*var(--ui-u)))] uppercase text-[#6b5c48]">Rating</div>
            <div className={`mt-0.5 font-black ${isWinner ? 'text-emerald-700' : 'text-rose-700'}`}>
              {delta >= 0 ? `+${delta}` : delta} RP
            </div>
          </div>
          <div>
            <div className="text-[max(9.5px,calc(10*var(--ui-u)))] uppercase text-[#6b5c48]">New Rank</div>
            <div className="mt-0.5 inline-block rounded bg-[#352c21] px-[calc(8*var(--ui-u))] py-0.5 font-black" style={{ color: rank.color }}>
              {rank.label}
            </div>
          </div>
        </div>

        <div className="mt-[calc(14*var(--ui-u))]">
          <div className="text-[max(10px,calc(11*var(--ui-u)))] font-bold uppercase tracking-wider text-[#5c4f3d]">
            {isWinner ? 'Wagered Items Claimed (Winner Takes All)' : 'Wagered Item Transferred to Winner'}
          </div>
          <div className="mt-[calc(6*var(--ui-u))] space-y-[calc(6*var(--ui-u))]">
            {result.wonItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-[calc(10*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(10*var(--ui-u))] py-[calc(8*var(--ui-u))]"
              >
                <div className="aspect-square h-[max(34px,calc(36*var(--ui-u)))] w-[max(34px,calc(36*var(--ui-u)))] shrink-0 overflow-hidden rounded border border-[#cbbba0] bg-[#ebe2cf] p-0.5">
                  <ItemArtwork
                    kind={item.kind}
                    itemId={item.id}
                    alt={item.name}
                    rarity={item.rarity}
                    sizeClass="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#352c21]">{item.name}</div>
                  <div className="text-[max(9.5px,calc(10*var(--ui-u)))] text-amber-700">
                    {'★'.repeat(item.rarity)} Lv.{item.level} · {item.estimatedValue.toLocaleString()} pts
                  </div>
                </div>
                <span
                  className={`rounded px-[calc(8*var(--ui-u))] py-0.5 text-[max(9.5px,calc(10*var(--ui-u)))] font-bold shrink-0 ${
                    isWinner ? 'bg-emerald-500/15 text-emerald-700' : 'bg-rose-500/15 text-rose-700'
                  }`}
                >
                  {isWinner ? 'CLAIMED' : item.id === result.lostItemId ? 'LOST' : 'OPPONENT'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onReturnPlaza}
          className="mt-[calc(18*var(--ui-u))] min-h-[var(--ui-hit-min)] w-full rounded-[calc(8*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(14*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-black uppercase tracking-wider text-white hover:bg-[#0e7490]"
        >
          Return to Kidapawan Plaza
        </button>
      </div>
    </div>
  );
};
