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
        className="pointer-events-auto fixed z-30 flex max-w-[92vw] flex-col gap-1.5"
        style={{
          left: 'max(1.2vw, env(safe-area-inset-left, 0px))',
          top: 'max(52px, calc(env(safe-area-inset-top, 0px) + 14.5dvh))',
        }}
      >
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-1.5 text-[#3a3126] shadow-lg"
          style={{ width: '146.425px' }}
        >
          {status === 'connected' ? (
            <>
              <div className="flex w-full items-center justify-between text-[10px] font-bold tracking-wide text-emerald-700">
                <span className="flex items-center gap-1 truncate">
                  <SignalOnIcon className="h-3 w-3 shrink-0" />
                  <span className="font-mono-num">{onlineCount}/{maxPlayers || MAX_PLAZA_PLAYERS}</span>
                </span>
                <span className="rounded border border-emerald-600/40 bg-emerald-500/15 px-1 py-0.5 text-[8.5px] font-semibold text-emerald-700">
                  SAFE
                </span>
              </div>
              <div className="flex w-full flex-wrap items-center gap-1 border-t border-[#cbbba0] pt-1">
                <button
                  type="button"
                  onClick={() => toggleDrawer('players')}
                  className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    drawer === 'players'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Online Players"
                >
                  <HeroesBannerIcon className="h-3 w-3" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('chat')}
                  className={`relative flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    drawer === 'chat'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Global Chat"
                >
                  <ChatScrollIcon className="h-3 w-3" />
                  <span>Chat</span>
                  {unreadChat > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-rose-600 px-0.5 text-[8.5px] font-bold text-white">
                      {unreadChat > 9 ? '9+' : unreadChat}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('friends')}
                  className={`relative flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    drawer === 'friends'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Friends"
                >
                  <FriendAcceptIcon className="h-3 w-3" />
                  {incomingRequests.length > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-600 px-0.5 text-[8.5px] font-bold text-white">
                      {incomingRequests.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('party')}
                  className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    drawer === 'party'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Party"
                >
                  <ShieldCrestIcon className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('emotes')}
                  className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    drawer === 'emotes'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-[#3a3126] hover:bg-white'
                  }`}
                  title="Emotes"
                >
                  <EmoteMaskIcon className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleDrawer('pvp_rank')}
                  className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    drawer === 'pvp_rank'
                      ? 'border-[#0e7490] bg-[#0891b2] text-white'
                      : 'border-[#cbbba0] bg-[#faf6ee] text-amber-700 hover:bg-white'
                  }`}
                  title="PvP Ranking & History"
                >
                  <TrophyGobletIcon className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={onDisconnectPlaza}
                  className="rounded border border-[#cbbba0] bg-[#ebe2cf] px-1 py-0.5 text-[9px] font-semibold text-[#5c4f3d] hover:border-rose-600/50 hover:bg-rose-50 hover:text-rose-700"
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
                className="flex w-full items-center justify-center gap-1.5 rounded border border-[#0e7490] bg-[#0891b2] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#0e7490] disabled:cursor-wait disabled:opacity-75"
              >
                <SignInGateIcon className="h-3 w-3 shrink-0" />
                <span className="truncate">{isSigningIn ? 'Signing in...' : 'Sign In · Plaza'}</span>
              </button>
              {authError && (
                <p className="text-[9px] leading-tight text-rose-700" role="alert">
                  {authError}
                </p>
              )}
            </div>
          ) : (
            <div className="flex w-full items-center justify-between gap-1">
              <span className="flex items-center gap-1 truncate text-[10px] font-semibold text-[#4a3e30]">
                <SignalOffIcon className="h-3 w-3 shrink-0 text-[#73644f]" />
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
                className="shrink-0 rounded border border-[#0e7490] bg-[#0891b2] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#0e7490] disabled:opacity-50"
              >
                {status === 'full' ? 'Retry' : 'Join'}
              </button>
            </div>
          )}
        </div>

        {/* Exact Capacity Rejection Banner when 15/15 */}
        {status === 'full' && (
          <div className="flex max-w-sm items-center gap-2 rounded-lg border border-rose-600/60 bg-rose-50/95 px-3 py-2 text-xs font-bold text-rose-900 shadow-lg">
            <AlertTriangleIcon className="h-4 w-4 shrink-0 text-rose-700" />
            <span>{statusDetail || PLAZA_FULL_MESSAGE}</span>
          </div>
        )}

        {/* Server Notice Toast */}
        {notice && status !== 'full' && (
          <div
            className={`max-w-sm rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-lg ${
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
          <div className="w-[clamp(170px,24vw,220px)] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2 text-[#3a3126] shadow-lg">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#0369a1]">
              <span>Party ({party.members.length}/{MAX_PARTY_SIZE})</span>
              <button
                type="button"
                onClick={onPartyLeave}
                className="text-rose-700 hover:text-rose-800"
              >
                Leave
              </button>
            </div>
            <div className="space-y-1">
              {party.members.map((m) => {
                const hpPct = Math.max(0, Math.min(100, Math.round((m.hp / Math.max(1, m.maxHp)) * 100)));
                return (
                  <div key={m.uid} className="text-[11px]">
                    <div className="flex items-center justify-between text-[#352c21]">
                      <span className="flex items-center gap-1 truncate font-semibold">
                        {party.leaderUid === m.uid && (
                          <CrownMonarchIcon className="h-3 w-3 shrink-0 text-amber-600" />
                        )}
                        <span className="truncate">{m.username}</span>
                      </span>
                      <span className="text-[10px] text-[#73644f]">Lv.{m.level}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded bg-[#c9bda5]">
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
          <div className="w-[clamp(210px,30vw,270px)] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2.5 text-[#3a3126] shadow-xl">
            <div className="text-xs font-bold text-[#0369a1]">Party Invitation</div>
            <div className="mt-0.5 text-[11px] text-[#4a3e30]">
              <span className="font-semibold text-[#2e261c]">{pendingPartyInvite.fromName}</span> invited you ({pendingPartyInvite.memberCount}/{MAX_PARTY_SIZE}).
            </div>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                onClick={() => onPartyRespond(pendingPartyInvite.partyId, true)}
                className="flex-1 rounded border border-[#0e7490] bg-[#0891b2] py-1 text-[11px] font-bold text-white hover:bg-[#0e7490]"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => onPartyRespond(pendingPartyInvite.partyId, false)}
                className="flex-1 rounded border border-[#b49d76] bg-[#faf6ee] py-1 text-[11px] font-semibold text-[#3a3126] hover:bg-white"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {/* Incoming Plaza Invite Banner */}
        {pendingPlazaInvite && (
          <div className="w-[clamp(210px,30vw,270px)] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2.5 text-[#3a3126] shadow-xl">
            <div className="flex items-center justify-between text-xs font-bold text-amber-800">
              <span>Plaza Invitation</span>
              <button type="button" onClick={onDismissPlazaInvite} className="text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-0.5 text-[11px] text-[#4a3e30]">
              <span className="font-semibold text-[#2e261c]">{pendingPlazaInvite.fromName}</span> is waving at you in Kidapawan Plaza!
            </div>
          </div>
        )}

        {/* Active Social Drawer */}
        {status === 'connected' && drawer === 'emotes' && (
          <div className="w-[clamp(230px,34vw,300px)] max-w-[90vw] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Plaza Emotes
              </span>
              <button type="button" onClick={() => setDrawer('none')} className="text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {EMOTE_LIST.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    onSendEmote(em);
                    setDrawer('none');
                  }}
                  className="rounded border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2 py-2 text-[11px] font-semibold text-[#352c21] hover:border-[#0891b2] hover:bg-[#faf6ee]"
                >
                  {EMOTE_LABELS[em]}
                </button>
              ))}
            </div>
          </div>
        )}

        {status === 'connected' && drawer === 'players' && (
          <div className="w-[clamp(230px,34vw,300px)] max-w-[90vw] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0369a1]">
                Plaza Players ({onlineCount}/{maxPlayers || MAX_PLAZA_PLAYERS})
              </span>
              <button type="button" onClick={() => setDrawer('none')} className="text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[38dvh] space-y-1 overflow-y-auto pr-1">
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
                    className={`flex w-full items-center justify-between rounded border px-2.5 py-1.5 text-left transition ${
                      isSelf
                        ? 'border-amber-600/50 bg-[#faf6ee] cursor-default'
                        : 'border-[#d6c9b2] bg-[#f7f2e7]/90 hover:border-[#0891b2] hover:bg-[#faf6ee]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#352c21]">
                        <span className="truncate">{p.username}</span>
                        {isSelf && <span className="text-[10px] text-amber-700">(You)</span>}
                      </div>
                      <div className="text-[10px] text-[#6b5c48]">
                        Lv.{p.level} {CLASSES[p.servantClass]?.name ?? p.servantClass} ·{' '}
                        <span className="inline-block rounded bg-[#352c21] px-1 py-0.5 font-semibold" style={{ color: rank.color }}>
                          {rank.label}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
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
                <div className="py-4 text-center text-xs text-[#73644f]">No players connected yet.</div>
              )}
            </div>
            <div className="mt-2 text-[10px] text-[#6b5c48]">
              Tap any player here or click their character in the Plaza to inspect or challenge to 1v1 PvP.
            </div>
          </div>
        )}

        {status === 'connected' && drawer === 'chat' && (
          <div className="flex w-[clamp(240px,36vw,340px)] max-w-[92vw] flex-col rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Global Plaza Chat
              </span>
              <button type="button" onClick={() => setDrawer('none')} className="text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="h-[34dvh] max-h-56 space-y-1.5 overflow-y-auto rounded border border-[#cbbba0] bg-[#f7f2e7]/90 p-2 text-xs">
              {visibleMessages.map((m) => (
                <div key={m.id} className="leading-snug">
                  <span className="mr-1.5 text-[10px] text-[#847660]">{formatClock(m.timestamp)}</span>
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
                <div className="py-8 text-center text-[11px] text-[#73644f]">
                  Say hello to Kidapawan Plaza!
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={submitChat} className="mt-2 flex gap-1.5">
              <input
                type="text"
                value={chatInput}
                maxLength={200}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Type message (max 200 chars)..."
                className="min-w-0 flex-1 rounded border border-[#cbbba0] bg-[#faf6ee] px-2.5 py-1.5 text-xs text-[#352c21] placeholder:text-[#847660] focus:border-[#0891b2] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded border border-[#0e7490] bg-[#0891b2] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0e7490]"
              >
                Send
              </button>
            </form>
          </div>
        )}

        {status === 'connected' && drawer === 'friends' && (
          <div className="w-[clamp(230px,34vw,320px)] max-w-[92vw] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Friends ({friends.length})
              </span>
              <button type="button" onClick={() => setDrawer('none')} className="text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-4 w-4" />
              </button>
            </div>

            {incomingRequests.length > 0 && (
              <div className="mb-2.5 space-y-1.5 border-b border-[#cbbba0] pb-2">
                <div className="text-[10px] font-bold uppercase text-amber-800">
                  Pending Requests ({incomingRequests.length})
                </div>
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between rounded border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2 py-1.5 text-xs"
                  >
                    <span className="truncate font-semibold text-[#352c21]">{req.fromName}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => onFriendRespond(req.id, true)}
                        className="rounded border border-[#0e7490] bg-[#0891b2] px-2 py-0.5 text-[10px] font-bold text-white"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => onFriendRespond(req.id, false)}
                        className="rounded border border-[#b49d76] bg-[#faf6ee] px-2 py-0.5 text-[10px] font-semibold text-[#4a3e30]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="max-h-[36dvh] space-y-1.5 overflow-y-auto">
              {friends.map((f) => (
                <div
                  key={f.uid}
                  className="flex items-center justify-between rounded border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-[#352c21]">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          f.online ? 'bg-emerald-600' : 'bg-[#a8987c]'
                        }`}
                      />
                      <span className="truncate">{f.username}</span>
                    </div>
                    <div className="text-[10px] text-[#6b5c48]">
                      {f.online ? `Online · ${f.status}` : 'Offline'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {f.online && (
                      <>
                        <button
                          type="button"
                          onClick={() => onInviteFriendPlaza(f.uid)}
                          className="rounded border border-[#0e7490]/40 bg-[#e0f2fe] px-1.5 py-1 text-[10px] font-semibold text-[#0369a1] hover:bg-[#bae6fd]"
                        >
                          Invite
                        </button>
                        <button
                          type="button"
                          onClick={() => onChallengePvp(f.uid)}
                          className="rounded border border-rose-600/40 bg-rose-50 px-1.5 py-1 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                          title="Challenge to 1v1 PvP"
                        >
                          PvP
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onFriendRemove(f.uid)}
                      className="rounded p-1 text-[#73644f] hover:text-rose-700"
                      title="Remove Friend"
                    >
                      <FriendRemoveIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {friends.length === 0 && (
                <div className="py-4 text-center text-[11px] text-[#73644f]">
                  Select a player in the Plaza to add them as a friend.
                </div>
              )}
            </div>
          </div>
        )}

        {status === 'connected' && drawer === 'party' && (
          <div className="w-[clamp(230px,34vw,300px)] max-w-[90vw] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-2.5 text-[#3a3126] shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0369a1]">
                Party Management
              </span>
              <button type="button" onClick={() => setDrawer('none')} className="text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-4 w-4" />
              </button>
            </div>
            {!party ? (
              <div className="space-y-2 text-xs text-[#4a3e30]">
                <p>Form a squad of up to {MAX_PARTY_SIZE} players in Kidapawan Plaza.</p>
                <button
                  type="button"
                  onClick={onPartyCreate}
                  className="w-full rounded border border-[#0e7490] bg-[#0891b2] py-1.5 font-bold text-white hover:bg-[#0e7490]"
                >
                  Create Party
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {party.members.map((m) => (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between rounded border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-bold text-[#352c21]">
                        {party.leaderUid === m.uid && <CrownMonarchIcon className="h-3.5 w-3.5 text-amber-600" />}
                        <span className="truncate">{m.username}</span>
                      </div>
                      <div className="text-[10px] text-[#6b5c48]">
                        HP {m.hp}/{m.maxHp} · Lv.{m.level}
                      </div>
                    </div>
                    {party.leaderUid === selfUid && m.uid !== selfUid && (
                      <button
                        type="button"
                        onClick={() => onPartyKick(m.uid)}
                        className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-rose-700"
                      >
                        Kick
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={onPartyLeave}
                  className="w-full rounded border border-rose-600/40 bg-[#faf6ee] py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  Leave Party
                </button>
              </div>
            )}
          </div>
        )}

        {status === 'connected' && drawer === 'pvp_rank' && (
          <div className="w-[clamp(240px,36vw,340px)] max-w-[92vw] rounded-lg border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-3 text-[#3a3126] shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
                <TrophyGobletIcon className="h-3.5 w-3.5" /> 1v1 Sky Arena Ranking
              </span>
              <button type="button" onClick={() => setDrawer('none')} className="text-[#5c4f3d] hover:text-[#2e261c]">
                <CloseRuneIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded border border-[#d6c9b2] bg-[#f7f2e7]/90 p-2.5">
              <div className="flex items-baseline justify-between">
                <span className="rounded bg-[#352c21] px-2 py-0.5 text-base font-black" style={{ color: selfRank.color }}>
                  {selfRank.label}
                </span>
                <span className="text-xs font-bold text-[#352c21]">{selfRank.rating} RP</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-[#6b5c48]">
                <span>Record: {pvpWins}W - {pvpLosses}L</span>
                <span>
                  Win Rate:{' '}
                  {pvpWins + pvpLosses > 0
                    ? `${Math.round((pvpWins / (pvpWins + pvpLosses)) * 100)}%`
                    : '—'}
                </span>
              </div>
            </div>
            <div className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-[#6b5c48]">
              Recent Matches
            </div>
            <div className="mt-1 max-h-[30dvh] space-y-1 overflow-y-auto">
              {pvpHistory.map((m) => {
                const won = m.winnerUid === selfUid;
                return (
                  <div
                    key={m.matchId}
                    className="flex items-center justify-between rounded border border-[#d6c9b2] bg-[#f7f2e7]/90 px-2 py-1 text-[11px]"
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
                <div className="py-3 text-center text-[11px] text-[#73644f]">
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
          <div className="max-h-[88dvh] w-[min(86vw,380px)] overflow-y-auto rounded-xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/92 via-[#e9dfcc]/92 to-[#dfd3bc]/90 p-[clamp(10px,2.8dvh,16px)] text-[#3a3126] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#cbbba0] pb-3">
              <div>
                <h3 className="text-base font-black text-[#352c21]">{selectedPlayer.username}</h3>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-[#6b5c48]">
                  <span>Lv.{selectedPlayer.level}</span>
                  <span>{CLASSES[selectedPlayer.servantClass]?.name}</span>
                  <span className="rounded bg-[#352c21] px-1.5 py-0.5 text-[10px] font-semibold" style={{ color: ELEMENTS[selectedPlayer.element]?.color }}>
                    {ELEMENTS[selectedPlayer.element]?.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectPlayer(null)}
                className="rounded border border-[#bfb095] bg-[#f5efe2]/85 p-1 text-[#5c4f3d] hover:bg-white hover:text-[#2e261c]"
              >
                <CloseRuneIcon className="h-4 w-4" />
              </button>
            </div>

            {/* Sub-tabs */}
            <div className="mt-3 flex gap-1 text-[11px] font-bold">
              {(['actions', 'profile', 'equipment', 'report'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setInspectTab(t)}
                  className={`flex-1 rounded border py-1.5 capitalize ${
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
              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  disabled={selectedPlayer.status === 'in_pvp'}
                  onClick={() => {
                    onChallengePvp(selectedPlayer.uid);
                    onSelectPlayer(null);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-rose-700 disabled:opacity-45"
                >
                  <CombatSwordsIcon className="h-4 w-4" />
                  {selectedPlayer.status === 'in_pvp'
                    ? 'Currently in PvP Match'
                    : 'Challenge to 1v1 Wager PvP'}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  {isSelectedFriend ? (
                    <button
                      type="button"
                      onClick={() => {
                        onFriendRemove(selectedPlayer.uid);
                        onSelectPlayer(null);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-[#b49d76] bg-[#faf6ee] py-2 text-xs font-semibold text-[#3a3126] hover:bg-white"
                    >
                      <FriendRemoveIcon className="h-3.5 w-3.5 text-rose-700" /> Remove Friend
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onFriendRequest(selectedPlayer.uid);
                        onSelectPlayer(null);
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-[#0e7490] bg-[#0891b2] py-2 text-xs font-semibold text-white hover:bg-[#0e7490]"
                    >
                      <FriendAddIcon className="h-3.5 w-3.5" /> Add Friend
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onPartyInvite(selectedPlayer.uid);
                      onSelectPlayer(null);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#b49d76] bg-[#faf6ee] py-2 text-xs font-semibold text-[#0369a1] hover:bg-white"
                  >
                    <ShieldCrestIcon className="h-3.5 w-3.5" /> Invite to Party
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onToggleMute(selectedPlayer.uid)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7] py-1.5 text-[11px] font-semibold text-[#4a3e30] hover:bg-white"
                  >
                    {mutedUids.has(selectedPlayer.uid) ? (
                      <>
                        <VolumeOnIcon className="h-3.5 w-3.5 text-emerald-700" /> Unmute Chat
                      </>
                    ) : (
                      <>
                        <VolumeMutedIcon className="h-3.5 w-3.5 text-[#73644f]" /> Mute Chat
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBlock(selectedPlayer.uid)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7] py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    {blockedUids.has(selectedPlayer.uid) ? 'Unblock Player' : 'Block Player'}
                  </button>
                </div>
              </div>
            )}

            {inspectTab === 'profile' && (() => {
              const rank = computePvpRank(selectedPlayer.pvpRating);
              return (
                <div className="mt-3 space-y-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-3 text-xs">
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
              <div className="mt-3 space-y-2 rounded-lg border border-[#d6c9b2] bg-[#f7f2e7]/90 p-3 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase text-[#6b5c48]">Equipped Weapon</div>
                  <div className="mt-0.5 flex items-center justify-between font-bold text-amber-700">
                    <span>{selectedPlayer.equipment.weaponName}</span>
                    <span>
                      {'★'.repeat(selectedPlayer.equipment.weaponRarity)} Lv.
                      {selectedPlayer.equipment.weaponLevel}
                    </span>
                  </div>
                </div>
                <div className="border-t border-[#cbbba0] pt-2">
                  <div className="text-[10px] font-bold uppercase text-[#6b5c48]">
                    Equipped Artifacts ({selectedPlayer.equipment.artifactCount}/5)
                  </div>
                  <div className="mt-1 space-y-1">
                    {selectedPlayer.equipment.artifactSummary.map((a, idx) => (
                      <div key={idx} className="flex justify-between text-[11px] text-[#352c21]">
                        <span className="capitalize text-[#6b5c48]">{a.slot}:</span>
                        <span className="truncate font-semibold">
                          {a.name} ({'★'.repeat(a.rarity)} +{a.level})
                        </span>
                      </div>
                    ))}
                    {selectedPlayer.equipment.artifactSummary.length === 0 && (
                      <div className="text-[11px] text-[#73644f]">No artifacts equipped.</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {inspectTab === 'report' && (
              <div className="mt-3 space-y-2 text-xs">
                <label className="block text-[11px] font-semibold text-[#4a3e30]">
                  Report Reason
                </label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full rounded border border-[#cbbba0] bg-[#faf6ee] px-2.5 py-2 text-xs text-[#352c21]"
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
                  className="flex w-full items-center justify-center gap-1.5 rounded bg-rose-600 py-2 font-bold text-white hover:bg-rose-700"
                >
                  <FlagBannerIcon className="h-3.5 w-3.5" /> Submit Report
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
