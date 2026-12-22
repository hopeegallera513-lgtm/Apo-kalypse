import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  ChatScrollIcon,
  CloseRuneIcon,
  CombatSwordsIcon,
  CrownMonarchIcon,
  EmoteMaskIcon,
  FlagBannerIcon,
  FriendAcceptIcon,
  FriendAddIcon,
  FriendRemoveIcon,
  HeroesBannerIcon,
  ShieldCrestIcon,
  SignalOffIcon,
  SignalOnIcon,
  SignInGateIcon,
  TrophyGobletIcon,
  VolumeMutedIcon,
  VolumeOnIcon,
} from '../FantasyIcons';
import { StoredPvpMatchRecord } from '../../firebase';
import { CLASSES, ELEMENTS } from '../../game/loadout';
import { ConnectionStatus } from '../../multiplayer/MultiplayerClient';
import {
  ChatMessage,
  computePvpRank,
  EMOTE_LABELS,
  EMOTE_LIST,
  EmoteId,
  FriendEntry,
  FriendRequestEntry,
  MAX_PARTY_SIZE,
  MAX_PLAZA_PLAYERS,
  PartyInvitePayload,
  PartyState,
  PLAZA_FULL_MESSAGE,
  RemotePlayerState,
} from '../../multiplayer/protocol';

type SocialDrawer = 'none' | 'players' | 'chat' | 'friends' | 'party' | 'emotes' | 'pvp_rank';

interface Props {
  isSignedIn: boolean;
  selfUid: string | null;
  status: ConnectionStatus;
  statusDetail: string | null;
  onlineCount: number;
  maxPlayers: number;
  players: RemotePlayerState[];
  chatMessages: ChatMessage[];
  friends: FriendEntry[];
  friendRequests: FriendRequestEntry[];
  party: PartyState | null;
  pendingPartyInvite: PartyInvitePayload | null;
  pendingPlazaInvite: { fromUid: string; fromName: string } | null;
  selectedPlayerUid: string | null;
  blockedUids: ReadonlySet<string>;
  mutedUids: ReadonlySet<string>;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  pvpHistory: StoredPvpMatchRecord[];
  notice: { level: 'info' | 'warn' | 'error'; message: string } | null;
  isSigningIn?: boolean;
  authError?: string | null;
  onSignInGoogle: () => void;
  onConnectPlaza: () => void;
  onDisconnectPlaza: () => void;
  onSelectPlayer: (uid: string | null) => void;
  onSendChat: (text: string) => void;
  onSendEmote: (emote: EmoteId) => void;
  onFriendRequest: (targetUid: string) => void;
  onFriendRespond: (requestId: string, accept: boolean) => void;
  onFriendRemove: (targetUid: string) => void;
  onInviteFriendPlaza: (targetUid: string) => void;
  onPartyCreate: () => void;
  onPartyInvite: (targetUid: string) => void;
  onPartyRespond: (partyId: string, accept: boolean) => void;
  onPartyLeave: () => void;
  onPartyKick: (targetUid: string) => void;
  onDismissPlazaInvite: () => void;
  onChallengePvp: (targetUid: string) => void;
  onToggleBlock: (uid: string) => void;
  onToggleMute: (uid: string) => void;
  onReportPlayer: (uid: string, reason: string) => void;
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const PlazaOverlay: React.FC<Props> = ({
  isSignedIn,
  selfUid,
  status,
  statusDetail,
  onlineCount,
  maxPlayers,
  players,
  chatMessages,
  friends,
  friendRequests,
  party,
  pendingPartyInvite,
  pendingPlazaInvite,
  selectedPlayerUid,
  blockedUids,
  mutedUids,
  pvpRating,
  pvpWins,
  pvpLosses,
  pvpHistory,
  notice,
  isSigningIn = false,
  authError = null,
  onSignInGoogle,
  onConnectPlaza,
  onDisconnectPlaza,
  onSelectPlayer,
  onSendChat,
  onSendEmote,
  onFriendRequest,
  onFriendRespond,
  onFriendRemove,
  onInviteFriendPlaza,
  onPartyCreate,
  onPartyInvite,
  onPartyRespond,
  onPartyLeave,
  onPartyKick,
  onDismissPlazaInvite,
  onChallengePvp,
  onToggleBlock,
  onToggleMute,
  onReportPlayer,
}) => {
  const [drawer, setDrawer] = useState<SocialDrawer>('none');
  const [chatInput, setChatInput] = useState('');
  const [inspectTab, setInspectTab] = useState<'actions' | 'profile' | 'equipment' | 'report'>('actions');
  const [reportReason, setReportReason] = useState('Abusive chat / harassment');
  const [lastSeenChatCount, setLastSeenChatCount] = useState(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = chatMessages.filter(
    (m) => m.system || (!blockedUids.has(m.senderUid) && !mutedUids.has(m.senderUid))
  );

  useEffect(() => {
    if (drawer === 'chat') {
      setLastSeenChatCount(visibleMessages.length);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [drawer, visibleMessages.length]);

  useEffect(() => {
    setInspectTab('actions');
  }, [selectedPlayerUid]);

  const unreadChat = drawer === 'chat' ? 0 : Math.max(0, visibleMessages.length - lastSeenChatCount);
  const incomingRequests = friendRequests.filter((r) => r.toUid === selfUid);
  const selectedPlayer = selectedPlayerUid
    ? players.find((p) => p.uid === selectedPlayerUid) ?? null
    : null;

  const isSelectedFriend = selectedPlayer ? friends.some((f) => f.uid === selectedPlayer.uid) : false;
  const selfRank = computePvpRank(pvpRating);

  const toggleDrawer = (target: SocialDrawer) => {
    setDrawer((prev) => (prev === target ? 'none' : target));
  };

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = chatInput.trim();
    if (!cleaned) return;
    onSendChat(cleaned);
    setChatInput('');
  };

  return (
    <>
      {/* Top-Left Compact Multiplayer Plaza Control Bar */}
      <div
        className="pointer-events-auto fixed z-30 flex max-w-[92vw] flex-col gap-[calc(6*var(--ui-u))]"
        style={{
          left: 'max(calc(10 * var(--ui-u)), env(safe-area-inset-left, 0px))',
          top: 'calc(max(calc(10 * var(--ui-u)), env(safe-area-inset-top, 0px)) + max(58px, calc(72 * var(--ui-u))))',
        }}
      >
        <div
          className="flex w-[clamp(172px,calc(226*var(--ui-u)),38vw)] flex-wrap items-center gap-[calc(4*var(--ui-u))] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-[calc(6*var(--ui-u))] text-[#3a3126] shadow-lg"
        >
          {status === 'connected' ? (
            <>
              <div className="flex w-full items-center justify-between text-[max(10px,calc(10.5*var(--ui-u)))] font-bold tracking-wide text-emerald-700">
                <span className="flex items-center gap-1 truncate">
                  <SignalOnIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] shrink-0" />
                  <span className="font-mono-num">{onlineCount}/{maxPlayers || MAX_PLAZA_PLAYERS}</span>
                </span>
                <span className="rounded border border-emerald-600/40 bg-emerald-500/15 px-[calc(5*var(--ui-u))] py-0.5 text-[max(8.5px,calc(9*var(--ui-u)))] font-semibold text-emerald-700">
                  SAFE
                </span>
              </div>
              <div className="flex w-full flex-wrap items-center gap-[calc(4*var(--ui-u))] border-t border-[#cbbba0] pt-[calc(4*var(--ui-u))]">
                <button
                  type="button"
                  onClick={() => toggleDrawer('players')}
                  className={`ui-hit-floor flex min-h-[max(30px,calc(32*var(--ui-u)))] items-center gap-1 rounded-[calc(6*var(--ui-u))] border px-[calc(7*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold transition ${
                    drawer === 'players'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Online Players"
                >
                  <HeroesBannerIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))]" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('chat')}
                  className={`ui-hit-floor relative flex min-h-[max(30px,calc(32*var(--ui-u)))] items-center gap-1 rounded-[calc(6*var(--ui-u))] border px-[calc(7*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold transition ${
                    drawer === 'chat'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Global Chat"
                >
                  <ChatScrollIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))]" />
                  <span>Chat</span>
                  {unreadChat > 0 && (
                    <span className="absolute -right-1 -top-1 flex aspect-square h-[max(14px,calc(15*var(--ui-u)))] min-w-[max(14px,calc(15*var(--ui-u)))] items-center justify-center rounded-full bg-rose-600 px-0.5 text-[max(8.5px,calc(9*var(--ui-u)))] font-bold text-white">
                      {unreadChat > 9 ? '9+' : unreadChat}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('friends')}
                  className={`ui-hit-floor relative flex min-h-[max(30px,calc(32*var(--ui-u)))] min-w-[max(30px,calc(32*var(--ui-u)))] items-center justify-center rounded-[calc(6*var(--ui-u))] border px-[calc(6*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold transition ${
                    drawer === 'friends'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Friends"
                  aria-label="Friends"
                >
                  <FriendAcceptIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                  {incomingRequests.length > 0 && (
                    <span className="absolute -right-1 -top-1 flex aspect-square h-[max(14px,calc(15*var(--ui-u)))] min-w-[max(14px,calc(15*var(--ui-u)))] items-center justify-center rounded-full bg-amber-600 px-0.5 text-[max(8.5px,calc(9*var(--ui-u)))] font-bold text-white">
                      {incomingRequests.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('party')}
                  className={`ui-hit-floor flex min-h-[max(30px,calc(32*var(--ui-u)))] min-w-[max(30px,calc(32*var(--ui-u)))] items-center justify-center rounded-[calc(6*var(--ui-u))] border px-[calc(6*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold transition ${
                    drawer === 'party'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Party"
                  aria-label="Party"
                >
                  <ShieldCrestIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('emotes')}
                  className={`ui-hit-floor flex min-h-[max(30px,calc(32*var(--ui-u)))] min-w-[max(30px,calc(32*var(--ui-u)))] items-center justify-center rounded-[calc(6*var(--ui-u))] border px-[calc(6*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold transition ${
                    drawer === 'emotes'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Emotes"
                  aria-label="Emotes"
                >
                  <EmoteMaskIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('pvp_rank')}
                  className={`ui-hit-floor flex min-h-[max(30px,calc(32*var(--ui-u)))] min-w-[max(30px,calc(32*var(--ui-u)))] items-center justify-center rounded-[calc(6*var(--ui-u))] border px-[calc(6*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold transition ${
                    drawer === 'pvp_rank'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-amber-700 hover:bg-white'
                  }`}
                  title="PvP Ranking & History"
                  aria-label="PvP Ranking and History"
                >
                  <TrophyGobletIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" />
                </button>
                <button
                  type="button"
                  onClick={onDisconnectPlaza}
                  className="ui-hit-floor min-h-[max(30px,calc(32*var(--ui-u)))] rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#ebe2cf] px-[calc(7*var(--ui-u))] text-[max(9.5px,calc(10*var(--ui-u)))] font-semibold text-[#5c4f3d] hover:border-rose-600/50 hover:bg-rose-50 hover:text-rose-700"
                  title="Leave Multiplayer Plaza"
                >
                  Exit
                </button>
              </div>
            </>
          ) : !isSignedIn ? (
            <div className="w-full space-y-1">
              <button
                type="button"
                onClick={onSignInGoogle}
                disabled={isSigningIn}
                className="flex min-h-[var(--ui-hit-min)] w-full items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11*var(--ui-u)))] font-bold text-white hover:bg-[#0e7490] disabled:cursor-wait disabled:opacity-75"
              >
                <SignInGateIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] shrink-0" />
                <span className="truncate">{isSigningIn ? 'Signing in...' : 'Sign In · Plaza'}</span>
              </button>
              {authError && (
                <p className="text-[max(9.5px,calc(10*var(--ui-u)))] leading-tight text-rose-700" role="alert">
                  {authError}
                </p>
              )}
            </div>
          ) : (
            <div className="flex w-full items-center justify-between gap-[calc(6*var(--ui-u))]">
              <span className="flex items-center gap-1 truncate text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold text-[#4a3e30]">
                <SignalOffIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] shrink-0 text-[#73644f]" />
                <span className="truncate">
                  {status === 'connecting'
                    ? 'Connecting...'
                    : status === 'full'
                    ? 'Plaza Full'
                    : 'Plaza Off'}
                </span>
              </span>
              <button
                type="button"
                onClick={onConnectPlaza}
                disabled={status === 'connecting'}
                className="ui-hit-floor min-h-[max(34px,calc(36*var(--ui-u)))] shrink-0 rounded-[calc(6*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(10*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] font-bold text-white hover:bg-[#0e7490] disabled:opacity-50"
              >
                {status === 'full' ? 'Retry' : 'Join'}
              </button>
            </div>
          )}
        </div>

        {/* Exact Capacity Rejection Banner when 15/15 */}
        {status === 'full' && (
          <div className="flex max-w-[min(88vw,calc(360*var(--ui-u)))] items-center gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-rose-600/60 bg-rose-50/95 px-[calc(12*var(--ui-u))] py-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-bold text-rose-900 shadow-lg">
            <AlertTriangleIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))] shrink-0 text-rose-700" />
            <span>{statusDetail || PLAZA_FULL_MESSAGE}</span>
          </div>
        )}

        {/* Server Notice Toast */}
        {notice && status !== 'full' && (
          <div
            className={`max-w-[min(88vw,calc(360*var(--ui-u)))] rounded-[calc(8*var(--ui-u))] border px-[calc(12*var(--ui-u))] py-[calc(6*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-semibold shadow-lg ${
              notice.level === 'error'
                ? 'border-rose-600/60 bg-rose-50/95 text-rose-900'
                : notice.level === 'warn'
                ? 'border-amber-600/60 bg-amber-50/95 text-amber-900'
                : 'border-[#38bdf8]/70 bg-[#e0f2fe]/95 text-[#0c4a6e]'
            }`}
          >
            {notice.message}
          </div>
        )}

        {/* Compact Live Party Strip (max 4 members + HP bars) */}
        {party && status === 'connected' && (
          <div className="w-[min(calc(220*var(--ui-u)),46vw)] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-[calc(8*var(--ui-u))] text-[#3a3126] shadow-lg">
            <div className="mb-1 flex items-center justify-between text-[max(10px,calc(10.5*var(--ui-u)))] font-bold uppercase tracking-wider text-[#0369a1]">
              <span>Party ({party.members.length}/{MAX_PARTY_SIZE})</span>
              <button
                type="button"
                onClick={onPartyLeave}
                className="ui-hit-floor text-rose-700 hover:text-rose-800"
              >
                Leave
              </button>
            </div>
            <div className="space-y-1">
              {party.members.map((m) => {
                const hpPct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
                return (
                  <div key={m.uid} className="text-[max(10.5px,calc(11*var(--ui-u)))]">
                    <div className="flex items-center justify-between text-[#352c21]">
                      <span className="flex items-center gap-1 truncate font-semibold">
                        {party.leaderUid === m.uid && (
                          <CrownMonarchIcon className="h-[max(12px,calc(12*var(--ui-u)))] w-[max(12px,calc(12*var(--ui-u)))] shrink-0 text-amber-600" />
                        )}
                        <span className="truncate">{m.username}</span>
                      </span>
                      <span className="text-[max(9.5px,calc(10*var(--ui-u)))] text-[#73644f]">Lv.{m.level}</span>
                    </div>
                    <div className="mt-0.5 h-[max(5px,calc(6*var(--ui-u)))] w-full overflow-hidden rounded bg-[#c9bda5]">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Incoming Party Invite Banner */}
        {pendingPartyInvite && (
          <div className="w-[clamp(240px,38vw,300px)] max-w-[88vw] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-2.5 text-[#3a3126] shadow-xl">
            <div className="text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#0369a1]">Party Invitation</div>
            <div className="mt-0.5 text-[max(10.5px,calc(11*var(--ui-u)))] text-[#4a3e30]">
              <span className="font-semibold text-[#2e261c]">{pendingPartyInvite.fromName}</span> invited you ({pendingPartyInvite.memberCount}/{MAX_PARTY_SIZE}).
            </div>
            <div className="mt-[calc(8*var(--ui-u))] flex gap-[calc(6*var(--ui-u))]">
              <button
                type="button"
                onClick={() => onPartyRespond(pendingPartyInvite.partyId, true)}
                className="min-h-[var(--ui-hit-min)] flex-1 rounded-[calc(6*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold text-white hover:bg-[#0e7490]"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => onPartyRespond(pendingPartyInvite.partyId, false)}
                className="min-h-[var(--ui-hit-min)] flex-1 rounded-[calc(6*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-semibold text-[#3a3126] hover:bg-white"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {/* Incoming Plaza Invite Banner */}
        {pendingPlazaInvite && (
          <div className="w-[clamp(240px,38vw,300px)] max-w-[88vw] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-2.5 text-[#3a3126] shadow-xl">
            <div className="flex items-center justify-between text-[max(11px,calc(12*var(--ui-u)))] font-bold text-amber-800">
              <span>Plaza Invitation</span>
              <button type="button" onClick={onDismissPlazaInvite} aria-label="Dismiss Plaza Invitation" className="ui-hit-floor text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-[max(14px,calc(15*var(--ui-u)))] w-[max(14px,calc(15*var(--ui-u)))]" />
              </button>
            </div>
            <div className="mt-0.5 text-[max(10.5px,calc(11*var(--ui-u)))] text-[#4a3e30]">
              <span className="font-semibold text-[#2e261c]">{pendingPlazaInvite.fromName}</span> is waving at you in Kidapawan Plaza!
            </div>
          </div>
        )}

        {/* Active Social Drawer */}
        {status === 'connected' && drawer === 'emotes' && (
          <div className="w-[clamp(280px,42vw,340px)] max-w-[90vw] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-[calc(8*var(--ui-u))] flex items-center justify-between">
              <span className="text-[max(10.5px,calc(12*var(--ui-u)))] font-bold uppercase tracking-wider text-amber-800">
                Plaza Emotes
              </span>
              <button type="button" onClick={() => setDrawer('none')} aria-label="Close Emotes" className="ui-hit-floor text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-[calc(6*var(--ui-u))]">
              {EMOTE_LIST.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    onSendEmote(em);
                    setDrawer('none');
                  }}
                  className="min-h-[var(--ui-hit-min)] rounded-[calc(6*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(6*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] font-semibold text-[#352c21] hover:border-[#0891b2] hover:bg-[#faf6ee]"
                >
                  {EMOTE_LABELS[em]}
                </button>
              ))}
            </div>
          </div>
        )}

        {status === 'connected' && drawer === 'players' && (
          <div className="w-[clamp(280px,42vw,340px)] max-w-[90vw] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-[calc(8*var(--ui-u))] flex items-center justify-between">
              <span className="text-[max(10.5px,calc(12*var(--ui-u)))] font-bold uppercase tracking-wider text-[#0369a1]">
                Plaza Players ({onlineCount}/{maxPlayers || MAX_PLAZA_PLAYERS})
              </span>
              <button type="button" onClick={() => setDrawer('none')} aria-label="Close Players List" className="ui-hit-floor text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>
            <div className="max-h-[42dvh] space-y-[calc(5*var(--ui-u))] overflow-y-auto pr-1">
              {players.map((p) => {
                const isSelf = p.uid === selfUid;
                const rank = computePvpRank(p.pvpRating);
                return (
                  <button
                    key={p.uid}
                    type="button"
                    disabled={isSelf}
                    onClick={() => {
                      if (!isSelf) onSelectPlayer(p.uid);
                    }}
                    className={`flex min-h-[var(--ui-hit-min)] w-full items-center justify-between rounded-[calc(6*var(--ui-u))] border px-[calc(10*var(--ui-u))] py-[calc(6*var(--ui-u))] text-left transition ${
                      isSelf
                        ? 'border-amber-600/50 bg-[#faf6ee] cursor-default'
                        : 'border-[#d6c9b2] bg-[#f7f2e7]/90 hover:border-[#0891b2] hover:bg-[#faf6ee]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#352c21]">
                        <span className="truncate">{p.username}</span>
                        {isSelf && <span className="text-[max(9.5px,calc(10*var(--ui-u)))] text-amber-700">(You)</span>}
                      </div>
                      <div className="text-[max(9.5px,calc(10*var(--ui-u)))] text-[#6b5c48]">
                        Lv.{p.level} {CLASSES[p.servantClass]?.name ?? p.servantClass} ·{' '}
                        <span className="inline-block rounded bg-[#352c21] px-1 py-0.5 font-semibold" style={{ color: rank.color }}>
                          {rank.label}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`rounded px-[calc(6*var(--ui-u))] py-0.5 text-[max(9px,calc(9.5*var(--ui-u)))] font-bold uppercase shrink-0 ${
                        p.status === 'in_pvp'
                          ? 'bg-rose-500/15 text-rose-700'
                          : p.status === 'combat_zone'
                          ? 'bg-amber-500/15 text-amber-800'
                          : 'bg-emerald-500/15 text-emerald-700'
                      }`}
                    >
                      {p.status === 'in_pvp' ? 'In PvP' : p.status === 'combat_zone' ? 'Hunt' : 'Plaza'}
                    </span>
                  </button>
                );
              })}
              {players.length === 0 && (
                <div className="py-4 text-center text-[max(10.5px,calc(12*var(--ui-u)))] text-[#73644f]">No players connected yet.</div>
              )}
            </div>
            <div className="mt-[calc(8*var(--ui-u))] text-[max(9.5px,calc(10.5*var(--ui-u)))] text-[#6b5c48]">
              Tap any player here or click their character in the Plaza to inspect or challenge to 1v1 PvP.
            </div>
          </div>
        )}

        {status === 'connected' && drawer === 'chat' && (
          <div className="flex w-[clamp(300px,46vw,380px)] max-w-[92vw] flex-col rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-[calc(8*var(--ui-u))] flex items-center justify-between">
              <span className="text-[max(10.5px,calc(12*var(--ui-u)))] font-bold uppercase tracking-wider text-amber-800">
                Global Plaza Chat
              </span>
              <button type="button" onClick={() => setDrawer('none')} aria-label="Close Chat" className="ui-hit-floor text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>
            <div className="h-[min(36dvh,calc(220*var(--ui-u)))] space-y-[calc(5*var(--ui-u))] overflow-y-auto rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#f7f2e7]/90 p-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))]">
              {visibleMessages.map((m) => (
                <div key={m.id} className="leading-snug">
                  <span className="mr-1.5 text-[max(9px,calc(10*var(--ui-u)))] text-[#847660]">{formatClock(m.timestamp)}</span>
                  {m.system ? (
                    <span className="italic text-[#0369a1]">{m.text}</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (m.senderUid !== selfUid) onSelectPlayer(m.senderUid);
                        }}
                        className="mr-1 font-bold text-[#0369a1] hover:underline"
                      >
                        {m.senderName}:
                      </button>
                      <span className="break-words text-[#352c21]">{m.text}</span>
                    </>
                  )}
                </div>
              ))}
              {visibleMessages.length === 0 && (
                <div className="py-8 text-center text-[max(10.5px,calc(11*var(--ui-u)))] text-[#73644f]">
                  Say hello to Kidapawan Plaza!
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={submitChat} className="mt-[calc(8*var(--ui-u))] flex gap-[calc(6*var(--ui-u))]">
              <input
                type="text"
                value={chatInput}
                maxLength={200}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Type message (max 200 chars)..."
                className="min-h-[var(--ui-hit-min)] min-w-0 flex-1 rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#faf6ee] px-[calc(10*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] text-[#352c21] placeholder:text-[#847660] focus:border-[#0891b2] focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[var(--ui-hit-min)] shrink-0 rounded-[calc(6*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(12*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-bold text-white hover:bg-[#0e7490]"
              >
                Send
              </button>
            </form>
          </div>
        )}

        {status === 'connected' && drawer === 'friends' && (
          <div className="w-[clamp(290px,44vw,360px)] max-w-[92vw] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-[calc(8*var(--ui-u))] flex items-center justify-between">
              <span className="text-[max(10.5px,calc(12*var(--ui-u)))] font-bold uppercase tracking-wider text-emerald-800">
                Friends ({friends.length})
              </span>
              <button type="button" onClick={() => setDrawer('none')} aria-label="Close Friends" className="ui-hit-floor text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>

            {incomingRequests.length > 0 && (
              <div className="mb-[calc(10*var(--ui-u))] space-y-[calc(6*var(--ui-u))] border-b border-[#cbbba0] pb-[calc(8*var(--ui-u))]">
                <div className="text-[max(9.5px,calc(10.5*var(--ui-u)))] font-bold uppercase text-amber-800">
                  Pending Requests ({incomingRequests.length})
                </div>
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-[calc(6*var(--ui-u))] rounded-[calc(6*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(8*var(--ui-u))] py-[calc(6*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))]"
                  >
                    <span className="truncate font-semibold text-[#352c21]">{req.fromName}</span>
                    <div className="flex gap-[calc(4*var(--ui-u))] shrink-0">
                      <button
                        type="button"
                        onClick={() => onFriendRespond(req.id, true)}
                        className="ui-hit-floor min-h-[max(32px,calc(34*var(--ui-u)))] rounded-[calc(6*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(8*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-bold text-white"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => onFriendRespond(req.id, false)}
                        className="ui-hit-floor min-h-[max(32px,calc(34*var(--ui-u)))] rounded-[calc(6*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(8*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold text-[#4a3e30]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="max-h-[38dvh] space-y-[calc(6*var(--ui-u))] overflow-y-auto">
              {friends.map((f) => (
                <div
                  key={f.uid}
                  className="flex items-center justify-between gap-[calc(6*var(--ui-u))] rounded-[calc(6*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(10*var(--ui-u))] py-[calc(6*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-[#352c21]">
                      <span
                        className={`aspect-square h-2 w-2 rounded-full ${
                          f.online ? 'bg-emerald-600' : 'bg-[#a8987c]'
                        }`}
                      />
                      <span className="truncate">{f.username}</span>
                    </div>
                    <div className="text-[max(9.5px,calc(10*var(--ui-u)))] text-[#6b5c48]">
                      {f.online ? `Online · ${f.status}` : 'Offline'}
                    </div>
                  </div>
                  <div className="flex items-center gap-[calc(4*var(--ui-u))] shrink-0">
                    {f.online && (
                      <>
                        <button
                          type="button"
                          onClick={() => onInviteFriendPlaza(f.uid)}
                          className="ui-hit-floor min-h-[max(32px,calc(34*var(--ui-u)))] rounded-[calc(6*var(--ui-u))] border border-[#0e7490]/40 bg-[#e0f2fe] px-[calc(8*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold text-[#0369a1] hover:bg-[#bae6fd]"
                        >
                          Invite
                        </button>
                        <button
                          type="button"
                          onClick={() => onChallengePvp(f.uid)}
                          className="ui-hit-floor min-h-[max(32px,calc(34*var(--ui-u)))] rounded-[calc(6*var(--ui-u))] border border-rose-600/40 bg-rose-50 px-[calc(8*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-semibold text-rose-700 hover:bg-rose-100"
                          title="Challenge to 1v1 PvP"
                        >
                          PvP
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onFriendRemove(f.uid)}
                      className="ui-hit-floor rounded p-1.5 text-[#73644f] hover:text-rose-700"
                      title="Remove Friend"
                      aria-label="Remove Friend"
                    >
                      <FriendRemoveIcon className="h-[max(14px,calc(15*var(--ui-u)))] w-[max(14px,calc(15*var(--ui-u)))]" />
                    </button>
                  </div>
                </div>
              ))}
              {friends.length === 0 && (
                <div className="py-4 text-center text-[max(10.5px,calc(11.5*var(--ui-u)))] text-[#73644f]">
                  Select a player in the Plaza to add them as a friend.
                </div>
              )}
            </div>
          </div>
        )}

        {status === 'connected' && drawer === 'party' && (
          <div className="w-[clamp(280px,42vw,340px)] max-w-[90vw] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-[calc(8*var(--ui-u))] flex items-center justify-between">
              <span className="text-[max(10.5px,calc(12*var(--ui-u)))] font-bold uppercase tracking-wider text-[#0369a1]">
                Party Management
              </span>
              <button type="button" onClick={() => setDrawer('none')} aria-label="Close Party" className="ui-hit-floor text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>
            {!party ? (
              <div className="space-y-[calc(8*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] text-[#4a3e30]">
                <p>Form a squad of up to {MAX_PARTY_SIZE} players in Kidapawan Plaza.</p>
                <button
                  type="button"
                  onClick={onPartyCreate}
                  className="min-h-[var(--ui-hit-min)] w-full rounded-[calc(6*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] font-bold text-white hover:bg-[#0e7490]"
                >
                  Create Party
                </button>
              </div>
            ) : (
              <div className="space-y-[calc(8*var(--ui-u))]">
                {party.members.map((m) => (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between gap-[calc(6*var(--ui-u))] rounded-[calc(6*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(10*var(--ui-u))] py-[calc(6*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-bold text-[#352c21]">
                        {party.leaderUid === m.uid && <CrownMonarchIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-amber-600" />}
                        <span className="truncate">{m.username}</span>
                      </div>
                      <div className="text-[max(9.5px,calc(10*var(--ui-u)))] text-[#6b5c48]">
                        HP {m.hp}/{m.maxHp} · Lv.{m.level}
                      </div>
                    </div>
                    {party.leaderUid === selfUid && m.uid !== selfUid && (
                      <button
                        type="button"
                        onClick={() => onPartyKick(m.uid)}
                        className="ui-hit-floor min-h-[max(32px,calc(34*var(--ui-u)))] rounded-[calc(6*var(--ui-u))] bg-rose-600 px-[calc(8*var(--ui-u))] text-[max(10px,calc(10.5*var(--ui-u)))] font-bold text-white hover:bg-rose-700"
                      >
                        Kick
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={onPartyLeave}
                  className="min-h-[var(--ui-hit-min)] w-full rounded-[calc(6*var(--ui-u))] border border-rose-600/40 bg-[#faf6ee] text-[max(11px,calc(12*var(--ui-u)))] font-semibold text-rose-700 hover:bg-rose-50"
                >
                  Leave Party
                </button>
              </div>
            )}
          </div>
        )}

        {status === 'connected' && drawer === 'pvp_rank' && (
          <div className="w-[clamp(300px,46vw,380px)] max-w-[92vw] rounded-[calc(10*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-3 text-[#3a3126] shadow-2xl">
            <div className="mb-[calc(8*var(--ui-u))] flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[max(10.5px,calc(12*var(--ui-u)))] font-bold uppercase tracking-wider text-amber-800">
                <TrophyGobletIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" /> 1v1 Sky Arena Ranking
              </span>
              <button type="button" onClick={() => setDrawer('none')} aria-label="Close PvP Ranking" className="ui-hit-floor text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>
            <div className="rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 p-[calc(10*var(--ui-u))]">
              <div className="flex items-baseline justify-between">
                <span className="rounded bg-[#352c21] px-[calc(8*var(--ui-u))] py-0.5 text-[max(13px,calc(16*var(--ui-u)))] font-black" style={{ color: selfRank.color }}>
                  {selfRank.label}
                </span>
                <span className="text-[max(11px,calc(12*var(--ui-u)))] font-bold text-[#352c21]">{selfRank.rating} RP</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[max(10px,calc(11*var(--ui-u)))] text-[#6b5c48]">
                <span>Record: {pvpWins}W - {pvpLosses}L</span>
                <span>
                  Win Rate:{' '}
                  {pvpWins + pvpLosses > 0
                    ? `${Math.round((pvpWins / (pvpWins + pvpLosses)) * 100)}%`
                    : '—'}
                </span>
              </div>
            </div>
            <div className="mt-[calc(10*var(--ui-u))] text-[max(9.5px,calc(10.5*var(--ui-u)))] font-bold uppercase tracking-wider text-[#6b5c48]">
              Recent Matches
            </div>
            <div className="mt-1 max-h-[30dvh] space-y-1 overflow-y-auto">
              {pvpHistory.map((m) => {
                const won = m.winnerUid === selfUid;
                return (
                  <div
                    key={m.matchId}
                    className="flex items-center justify-between rounded-[calc(6*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 px-[calc(8*var(--ui-u))] py-[calc(5*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))]"
                  >
                    <span className={won ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
                      {won ? 'WIN' : 'LOSS'} vs {won ? m.loserName : m.winnerName}
                    </span>
                    <span className="text-[#6b5c48]">
                      {won ? `+${m.winnerDelta}` : m.loserDelta} RP · {m.durationSec}s
                    </span>
                  </div>
                );
              })}
              {pvpHistory.length === 0 && (
                <div className="py-3 text-center text-[max(10.5px,calc(11*var(--ui-u)))] text-[#73644f]">
                  No 1v1 Sky Arena matches yet. Challenge a player in the Plaza!
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Player Interaction Menu Modal (3D click OR Player List tap) */}
      {selectedPlayer && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#241d15]/75 modal-safe-inset">
          <div className="max-h-[90dvh] w-[clamp(320px,54vw,440px)] max-w-[92vw] overflow-y-auto rounded-[calc(14*var(--ui-u))] border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/95 via-[#e9dfcc]/95 to-[#dfd3bc]/94 p-3.5 text-[#3a3126] shadow-2xl">
            <div className="flex items-start justify-between gap-[calc(8*var(--ui-u))] border-b border-[#cbbba0] pb-[calc(10*var(--ui-u))]">
              <div className="min-w-0">
                <h3 className="truncate text-[max(13px,calc(16*var(--ui-u)))] font-black text-[#352c21]">{selectedPlayer.username}</h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-[calc(6*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] text-[#6b5c48]">
                  <span>Lv.{selectedPlayer.level}</span>
                  <span>{CLASSES[selectedPlayer.servantClass]?.name}</span>
                  <span className="rounded bg-[#352c21] px-[calc(6*var(--ui-u))] py-0.5 text-[max(9.5px,calc(10*var(--ui-u)))] font-semibold" style={{ color: ELEMENTS[selectedPlayer.element]?.color }}>
                    {ELEMENTS[selectedPlayer.element]?.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Player Menu"
                onClick={() => onSelectPlayer(null)}
                className="ui-square-btn flex h-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] w-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] shrink-0 items-center justify-center rounded-[calc(8*var(--ui-u))] border border-[#bfb095] bg-[#f5efe2]/85 text-[#5c4f3d] hover:bg-white hover:text-[#2e261c]"
              >
                <CloseRuneIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
              </button>
            </div>

            {/* Sub-tabs */}
            <div className="mt-[calc(10*var(--ui-u))] flex gap-[calc(4*var(--ui-u))] text-[max(10.5px,calc(11*var(--ui-u)))] font-bold">
              {(['actions', 'profile', 'equipment', 'report'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setInspectTab(t)}
                  className={`min-h-[var(--ui-hit-min)] flex-1 rounded-[calc(6*var(--ui-u))] border capitalize ${
                    inspectTab === t
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#4a3e30] hover:bg-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {inspectTab === 'actions' && (
              <div className="mt-[calc(10*var(--ui-u))] space-y-[calc(8*var(--ui-u))]">
                <button
                  type="button"
                  disabled={selectedPlayer.status === 'in_pvp'}
                  onClick={() => {
                    onChallengePvp(selectedPlayer.uid);
                    onSelectPlayer(null);
                  }}
                  className="flex min-h-[var(--ui-hit-min)] w-full items-center justify-center gap-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] bg-rose-600 px-[calc(12*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] font-black uppercase tracking-wider text-white hover:bg-rose-700 disabled:opacity-45"
                >
                  <CombatSwordsIcon className="h-[max(15px,calc(16*var(--ui-u)))] w-[max(15px,calc(16*var(--ui-u)))]" />
                  <span>
                    {selectedPlayer.status === 'in_pvp'
                      ? 'Currently in PvP Match'
                      : 'Challenge to 1v1 Wager PvP'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-[calc(8*var(--ui-u))]">
                  {isSelectedFriend ? (
                    <button
                      type="button"
                      onClick={() => {
                        onFriendRemove(selectedPlayer.uid);
                        onSelectPlayer(null);
                      }}
                      className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-semibold text-[#3a3126] hover:bg-white"
                    >
                      <FriendRemoveIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-rose-700" /> Remove Friend
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onFriendRequest(selectedPlayer.uid);
                        onSelectPlayer(null);
                      }}
                      className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-semibold text-white hover:bg-[#0e7490]"
                    >
                      <FriendAddIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" /> Add Friend
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onPartyInvite(selectedPlayer.uid);
                      onSelectPlayer(null);
                    }}
                    className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(12*var(--ui-u)))] font-semibold text-[#0369a1] hover:bg-white"
                  >
                    <ShieldCrestIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" /> Invite to Party
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-[calc(8*var(--ui-u))] pt-1">
                  <button
                    type="button"
                    onClick={() => onToggleMute(selectedPlayer.uid)}
                    className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11*var(--ui-u)))] font-semibold text-[#4a3e30] hover:bg-white"
                  >
                    {mutedUids.has(selectedPlayer.uid) ? (
                      <>
                        <VolumeOnIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-emerald-700" /> Unmute Chat
                      </>
                    ) : (
                      <>
                        <VolumeMutedIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] text-[#73644f]" /> Mute Chat
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBlock(selectedPlayer.uid)}
                    className="flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11*var(--ui-u)))] font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    {blockedUids.has(selectedPlayer.uid) ? 'Unblock Player' : 'Block Player'}
                  </button>
                </div>
              </div>
            )}

            {inspectTab === 'profile' && (() => {
              const rank = computePvpRank(selectedPlayer.pvpRating);
              return (
                <div className="mt-[calc(10*var(--ui-u))] space-y-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 p-[calc(12*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))]">
                  <div className="flex justify-between">
                    <span className="text-[#6b5c48]">PvP Rank</span>
                    <span className="rounded bg-[#352c21] px-1.5 py-0.5 font-bold" style={{ color: rank.color }}>
                      {rank.label} ({rank.rating} RP)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b5c48]">PvP Record</span>
                    <span className="font-bold text-[#352c21]">
                      {selectedPlayer.pvpWins}W - {selectedPlayer.pvpLosses}L
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b5c48]">Combat Power (ATK / HP)</span>
                    <span className="font-bold text-amber-700">
                      {selectedPlayer.equipment.atk} / {selectedPlayer.equipment.hp}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6b5c48]">Status</span>
                    <span className="font-bold uppercase text-emerald-700">{selectedPlayer.status}</span>
                  </div>
                </div>
              );
            })()}

            {inspectTab === 'equipment' && (
              <div className="mt-[calc(10*var(--ui-u))] space-y-[calc(8*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#d6c9b2] bg-[#f7f2e7]/90 p-[calc(12*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))]">
                <div>
                  <div className="text-[max(9.5px,calc(10*var(--ui-u)))] font-bold uppercase text-[#6b5c48]">Equipped Weapon</div>
                  <div className="mt-0.5 flex items-center justify-between font-bold text-amber-700">
                    <span className="truncate">{selectedPlayer.equipment.weaponName}</span>
                    <span className="shrink-0">
                      {'★'.repeat(selectedPlayer.equipment.weaponRarity)} Lv.
                      {selectedPlayer.equipment.weaponLevel}
                    </span>
                  </div>
                </div>
                <div className="border-t border-[#cbbba0] pt-[calc(8*var(--ui-u))]">
                  <div className="text-[max(9.5px,calc(10*var(--ui-u)))] font-bold uppercase text-[#6b5c48]">
                    Equipped Artifacts ({selectedPlayer.equipment.artifactCount}/5)
                  </div>
                  <div className="mt-1 space-y-1">
                    {selectedPlayer.equipment.artifactSummary.map((a, idx) => (
                      <div key={idx} className="flex justify-between gap-2 text-[max(10.5px,calc(11*var(--ui-u)))] text-[#352c21]">
                        <span className="capitalize text-[#6b5c48]">{a.slot}:</span>
                        <span className="truncate font-semibold">
                          {a.name} ({'★'.repeat(a.rarity)} +{a.level})
                        </span>
                      </div>
                    ))}
                    {selectedPlayer.equipment.artifactSummary.length === 0 && (
                      <div className="text-[max(10.5px,calc(11*var(--ui-u)))] text-[#73644f]">No artifacts equipped.</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {inspectTab === 'report' && (
              <div className="mt-[calc(10*var(--ui-u))] space-y-[calc(8*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))]">
                <label className="block text-[max(10.5px,calc(11*var(--ui-u)))] font-semibold text-[#4a3e30]">
                  Report Reason
                </label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="min-h-[var(--ui-hit-min)] w-full rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#faf6ee] px-[calc(10*var(--ui-u))] text-[max(11px,calc(12*var(--ui-u)))] text-[#352c21]"
                >
                  <option>Abusive chat / harassment</option>
                  <option>Suspected cheating / speedhack</option>
                  <option>Wager scam / griefing</option>
                  <option>Inappropriate username</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    onReportPlayer(selectedPlayer.uid, reportReason);
                    onSelectPlayer(null);
                  }}
                  className="flex min-h-[var(--ui-hit-min)] w-full items-center justify-center gap-[calc(6*var(--ui-u))] rounded-[calc(6*var(--ui-u))] bg-rose-600 font-bold text-white hover:bg-rose-700"
                >
                  <FlagBannerIcon className="h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))]" /> Submit Report
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
