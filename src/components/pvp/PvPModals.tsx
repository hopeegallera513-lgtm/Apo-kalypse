import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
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
  1: 'border-slate-600 text-slate-200',
  2: 'border-emerald-600 text-emerald-300',
  3: 'border-sky-500 text-sky-300',
  4: 'border-purple-500 text-purple-300',
  5: 'border-amber-400 text-amber-300',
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
        confirmed ? 'border-emerald-500 bg-emerald-950/35' : 'border-slate-700 bg-slate-900/90'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
        <span className="truncate text-slate-300">{title}</span>
        {confirmed ? (
          <span className="flex items-center gap-1 text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> CONFIRMED
          </span>
        ) : (
          <span className="text-slate-500">Selecting...</span>
        )}
      </div>
      {wager ? (
        <div className="flex items-center gap-2.5">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded border border-slate-700 bg-slate-950 p-1">
            <ItemArtwork
              kind={wager.kind}
              itemId={wager.id}
              alt={wager.name}
              rarity={wager.rarity}
              sizeClass="h-10 w-10"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-white">{wager.name}</div>
            <div className="text-[11px] text-amber-300">
              {'★'.repeat(wager.rarity)} · Lv.{wager.level} · {wager.kind.toUpperCase()}
            </div>
            <div className="text-[11px] font-semibold text-cyan-300">
              Est. Value: {wager.estimatedValue.toLocaleString()} pts
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-12 items-center justify-center rounded border border-dashed border-slate-700 text-xs text-slate-500">
          No item staked yet
        </div>
      )}
    </div>
  );

  // Phase 1: Invitation popup
  if (session.phase === 'invited') {
    return (
      <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 modal-safe-inset">
        <div className="max-h-[88dvh] w-[min(86vw,380px)] overflow-y-auto rounded-xl border border-rose-500/70 bg-slate-950 p-[clamp(12px,3dvh,20px)] shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-rose-400">
              <Swords className="h-4 w-4" /> 1v1 Betting PvP Challenge
            </span>
            <span className="flex items-center gap-1 text-xs font-bold text-amber-300">
              <Clock className="h-3.5 w-3.5" /> {secondsLeft}s
            </span>
          </div>

          {isChallenger ? (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-slate-200">
                Waiting for <span className="font-bold text-white">{opponentName}</span> to accept your 1v1 Sky Arena wager challenge...
              </p>
              <button
                type="button"
                onClick={() => onCancel(session.matchId)}
                className="w-full rounded-lg bg-slate-800 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Cancel Challenge
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-slate-200">
                <span className="font-bold text-white">{session.challengerName}</span> challenged you to a{' '}
                <span className="font-bold text-amber-300">1v1 Sky Arena Wager Match</span>! Winner takes both staked items.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onRespondInvite(session.matchId, true)}
                  className="flex-1 rounded-lg bg-rose-600 py-2.5 text-xs font-black uppercase text-white hover:bg-rose-500"
                >
                  Accept & Wager
                </button>
                <button
                  type="button"
                  onClick={() => onRespondInvite(session.matchId, false)}
                  className="flex-1 rounded-lg bg-slate-800 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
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
      <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 modal-safe-inset">
        <div className="flex max-h-[88dvh] w-[min(90vw,42rem)] flex-col overflow-y-auto rounded-xl border border-amber-500/70 bg-slate-950 p-[clamp(10px,2.4dvh,16px)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-amber-300">
                <Lock className="h-4 w-4" /> 1v1 Sky Arena Wager Setup
              </h2>
              <p className="text-[11px] text-slate-400">
                Winner takes BOTH staked items. Items lock on dual confirmation.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-amber-300">{secondsLeft}s</span>
              <button
                type="button"
                onClick={() => onCancel(session.matchId)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {renderWagerCard('Your Wager', myWager, myConfirmed)}
            {renderWagerCard(`${opponentName}'s Wager`, oppWager, oppConfirmed)}
          </div>

          {hasDisparity && (
            <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-amber-500/80 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Value Disparity ({session.valueDisparityRatio}x):</strong> One staked item is estimated significantly higher than the other. You may still agree if both players confirm.
              </span>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Select Eligible Unequipped Item</span>
            <span>
              {inventoryEntries.filter((e) => e.check.eligible).length} eligible
            </span>
          </div>

          <div className="mt-1.5 grid max-h-[30dvh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {inventoryEntries.map(({ item, value, check }) => {
              const selected = myWager?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!check.eligible}
                  onClick={() => onSelectWager(session.matchId, item.id)}
                  className={`flex items-center gap-2.5 rounded-lg border p-2 text-left transition ${
                    selected
                      ? 'border-amber-400 bg-amber-950/50'
                      : check.eligible
                      ? `${RARITY_BORDER[item.rarity] ?? 'border-slate-700'} bg-slate-900 hover:bg-slate-800`
                      : 'border-slate-800 bg-slate-900/40 opacity-45 cursor-not-allowed'
                  }`}
                >
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded bg-slate-950 p-0.5">
                    <ItemArtwork
                      kind={item.kind}
                      itemId={item.id}
                      alt={item.name}
                      rarity={item.rarity}
                      sizeClass="h-9 w-9"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-slate-100">{item.name}</div>
                    <div className="text-[10px] text-amber-300">
                      {'★'.repeat(item.rarity)} Lv.{item.level} · ~{value.toLocaleString()} pts
                    </div>
                    {!check.eligible && (
                      <div className="truncate text-[10px] text-rose-400">{check.reason}</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => onCancel(session.matchId)}
              className="rounded-lg bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!myWager || !oppWager}
              onClick={() => onConfirmWager(session.matchId, !myConfirmed)}
              className={`flex-1 rounded-lg py-2.5 text-xs font-black uppercase tracking-wider transition disabled:opacity-40 ${
                myConfirmed
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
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
      <div className="mx-auto mt-[clamp(6px,1.6dvh,12px)] flex w-[min(82vw,680px)] items-center gap-[1.5vw]">
        <div className="flex-1 rounded-lg border border-cyan-500/60 bg-slate-950/90 p-2">
          <div className="flex justify-between text-xs font-black text-cyan-300">
            <span className="truncate">{me?.username ?? 'You'}</span>
            <span>
              {me?.hp ?? 0}/{me?.maxHp ?? 0}
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded bg-slate-800">
            <div className="h-full bg-cyan-400 transition-all" style={{ width: `${myPct}%` }} />
          </div>
        </div>

        <div className="rounded-lg border border-amber-500/80 bg-slate-950/95 px-3 py-1.5 text-center">
          <div className="text-[9px] font-black uppercase tracking-widest text-amber-400">
            SKY ARENA
          </div>
          <div className="text-xs font-black text-white">1v1</div>
        </div>

        <div className="flex-1 rounded-lg border border-rose-500/60 bg-slate-950/90 p-2">
          <div className="flex justify-between text-xs font-black text-rose-300">
            <span className="truncate">{opp?.username ?? 'Opponent'}</span>
            <span>
              {opp?.hp ?? 0}/{opp?.maxHp ?? 0}
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded bg-slate-800">
            <div className="h-full bg-rose-500 transition-all" style={{ width: `${oppPct}%` }} />
          </div>
        </div>
      </div>

      {/* Knock-out boundary edge warning */}
      {me?.nearEdge && session.phase === 'fighting' && (
        <div className="mx-auto mt-3 flex w-fit animate-pulse items-center gap-2 rounded-lg border border-rose-500 bg-rose-950/95 px-4 py-1.5 text-xs font-black uppercase tracking-wider text-rose-200 shadow-lg">
          <ShieldAlert className="h-4 w-4 text-rose-400" />
          NEAR ARENA EDGE — FALLING OFF = IMMEDIATE KNOCKOUT!
        </div>
      )}

      {/* 3-2-1-FIGHT Countdown Overlay */}
      {session.phase === 'countdown' && (
        <div className="fixed inset-0 flex items-center justify-center">
          <div className="rounded-2xl border-2 border-amber-400 bg-slate-950/92 px-10 py-6 text-center shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
              WAGER LOCKED · GET READY
            </div>
            <div className="mt-1 text-6xl font-black text-white">
              {session.countdownRemaining > 0.35
                ? Math.ceil(session.countdownRemaining)
                : 'FIGHT!'}
            </div>
            <div className="mt-2 text-xs text-slate-300">
              Knock your opponent off the Floating Sky Arena or reduce their HP to 0!
            </div>
          </div>
        </div>
      )}

      {/* Disconnect Grace Period Pause Overlay */}
      {session.phase === 'paused_disconnect' && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/50">
          <div className="max-w-sm rounded-xl border border-amber-500 bg-slate-950/95 p-5 text-center shadow-2xl">
            <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" />
            <div className="mt-2 text-base font-black uppercase text-amber-300">
              Match Paused — Opponent Disconnected
            </div>
            <div className="mt-1 text-2xl font-black text-white">
              {Math.ceil(session.pauseRemaining)}s
            </div>
            <p className="mt-1 text-xs text-slate-300">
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
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 modal-safe-inset">
      <div
        className={`max-h-[88dvh] w-[min(86vw,420px)] overflow-y-auto rounded-xl border-2 bg-slate-950 p-[clamp(12px,2.8dvh,20px)] shadow-2xl ${
          isWinner ? 'border-amber-400' : 'border-rose-600'
        }`}
      >
        <div className="text-center">
          <Trophy
            className={`mx-auto h-10 w-10 ${isWinner ? 'text-amber-400' : 'text-rose-500'}`}
          />
          <h2
            className={`mt-2 text-3xl font-black uppercase tracking-wider ${
              isWinner ? 'text-amber-300' : 'text-rose-400'
            }`}
          >
            {isWinner ? 'VICTORY!' : 'DEFEAT'}
          </h2>
          <p className="mt-1 text-xs font-semibold text-slate-300">{reasonLabel}</p>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-900 p-3 text-center text-xs">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Duration</div>
            <div className="mt-0.5 font-black text-white">{result.durationSec}s</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Rating</div>
            <div className={`mt-0.5 font-black ${isWinner ? 'text-emerald-400' : 'text-rose-400'}`}>
              {delta >= 0 ? `+${delta}` : delta} RP
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">New Rank</div>
            <div className="mt-0.5 font-black" style={{ color: rank.color }}>
              {rank.label}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {isWinner ? 'Wagered Items Claimed (Winner Takes All)' : 'Wagered Item Transferred to Winner'}
          </div>
          <div className="mt-1.5 space-y-1.5">
            {result.wonItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-2"
              >
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded bg-slate-950 p-0.5">
                  <ItemArtwork
                    kind={item.kind}
                    itemId={item.id}
                    alt={item.name}
                    rarity={item.rarity}
                    sizeClass="h-8 w-8"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-white">{item.name}</div>
                  <div className="text-[10px] text-amber-300">
                    {'★'.repeat(item.rarity)} Lv.{item.level} · {item.estimatedValue.toLocaleString()} pts
                  </div>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    isWinner ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'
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
          className="mt-5 w-full rounded-lg bg-amber-500 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-amber-400"
        >
          Return to Kidapawan Plaza
        </button>
      </div>
    </div>
  );
};
