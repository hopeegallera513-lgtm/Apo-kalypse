import type {
  ChatMessage,
  ClientMessage,
  EmoteId,
  FriendEntry,
  FriendRequestEntry,
  MAX_PLAZA_PLAYERS,
  PartyInvitePayload,
  PartyState,
  PlayerAnimState,
  PlayerProfileSyncPayload,
  PvpCombatEvent,
  PvpCombatantState,
  PvpMatchPhase,
  PvpMatchResult,
  PvpSessionState,
  RemotePlayerState,
  ServerMessage,
} from './protocol';
import { CoopBossScale, getCoopBossScale } from '../game/coopScaling';

export function getCoopRaidScale(playerCount: number): CoopBossScale {
  const clamped = Math.max(1, Math.min(4, Math.floor(playerCount)));
  return getCoopBossScale(clamped);
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'full' | 'error';

export interface MultiplayerEvents {
  onStatusChange?: (status: ConnectionStatus, detail?: string) => void;
  onWelcome?: (data: {
    selfUid: string;
    onlineCount: number;
    maxPlayers: number;
    players: RemotePlayerState[];
    chatHistory: ChatMessage[];
    friends: FriendEntry[];
    friendRequests: FriendRequestEntry[];
    party: PartyState | null;
    lockedItemIds: string[];
    activePvp: PvpSessionState | null;
  }) => void;
  onPlazaSnapshot?: (onlineCount: number, maxPlayers: number, players: RemotePlayerState[]) => void;
  onPlayerJoined?: (player: RemotePlayerState, onlineCount: number) => void;
  onPlayerLeft?: (uid: string, onlineCount: number) => void;
  onPlayerEmote?: (uid: string, emote: EmoteId, emoteSeq: number) => void;
  onChatMessage?: (msg: ChatMessage) => void;
  onFriendsUpdate?: (friends: FriendEntry[], requests: FriendRequestEntry[]) => void;
  onPlazaInvite?: (fromUid: string, fromName: string) => void;
  onPartyUpdate?: (party: PartyState | null) => void;
  onPartyInvite?: (invite: PartyInvitePayload) => void;
  onLockedItemsUpdate?: (lockedIds: string[]) => void;
  onPvpSessionUpdate?: (session: PvpSessionState | null) => void;
  onPvpArenaTick?: (tick: {
    matchId: string;
    phase: PvpMatchPhase;
    countdownRemaining: number;
    pauseRemaining: number;
    disconnectedUid: string | null;
    combatants: Record<string, PvpCombatantState>;
  }) => void;
  onPvpCombatEvent?: (event: PvpCombatEvent) => void;
  onPvpMatchResult?: (result: PvpMatchResult) => void;
  onNotice?: (level: 'info' | 'warn' | 'error', message: string, code?: string) => void;
  onLatencyUpdate?: (pingMs: number) => void;
}

/**
 * Authoritative WebSocket client for APO-KALYPSE Multiplayer Plaza & 1v1 Sky Arena PvP.
 * Handles authenticated handshake, automatic reconnection with backoff, and throttled movement packets.
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private intentionalClose = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts = 0;

  private getIdTokenFn: (() => Promise<string | null>) | null = null;
  private getProfileFn: (() => PlayerProfileSyncPayload) | null = null;
  private getFriendUidsFn: (() => string[]) | null = null;

  private lastMoveSentAt = 0;
  private lastPvpMoveSentAt = 0;

  constructor(private readonly events: MultiplayerEvents) {}

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public isConnected(): boolean {
    return this.status === 'connected' && this.ws?.readyState === WebSocket.OPEN;
  }

  public connect(
    getIdToken: () => Promise<string | null>,
    getProfile: () => PlayerProfileSyncPayload,
    getFriendUids: () => string[]
  ): void {
    this.getIdTokenFn = getIdToken;
    this.getProfileFn = getProfile;
    this.getFriendUidsFn = getFriendUids;
    this.intentionalClose = false;
    this.reconnectAttempts = 0;
    this.openSocket();
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client left Plaza');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  private openSocket(): void {
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.setStatus('connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/multiplayer`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      this.setStatus('error', 'Failed to open multiplayer socket.');
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = async () => {
      if (this.ws !== ws) return;
      try {
        const token = await this.getIdTokenFn?.();
        if (!token) {
          this.setStatus('error', 'Sign in with Google to join Multiplayer Plaza.');
          this.intentionalClose = true;
          ws.close(4003, 'Not authenticated');
          return;
        }
        const profile = this.getProfileFn?.();
        if (!profile) return;
        this.send({
          type: 'auth_join',
          idToken: token,
          profile,
          friendUids: this.getFriendUidsFn?.() ?? [],
        });
      } catch {
        this.setStatus('error', 'Could not fetch Firebase session token.');
        ws.close();
      }
    };

    ws.onmessage = (evt) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(evt.data)) as ServerMessage;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    };

    ws.onclose = (evt) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopPing();

      // 4001 = PLAZA FULL (15/15) — do NOT spam auto-reconnect; display exact capacity message
      if (evt.code === 4001) {
        this.setStatus('full', 'PLAZA IS FULL (15/15). Please try again later.');
        return;
      }
      if (evt.code === 4003 || evt.code === 4004) {
        this.setStatus('disconnected', evt.reason || undefined);
        return;
      }

      if (!this.intentionalClose) {
        this.setStatus('connecting', 'Reconnecting to Plaza...');
        this.scheduleReconnect();
      } else {
        this.setStatus('disconnected');
      }
    };

    ws.onerror = () => {
      // handled in onclose
    };
  }

  private handleServerMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'welcome': {
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        this.startPing();
        this.events.onWelcome?.(msg);
        break;
      }
      case 'plaza_snapshot': {
        this.events.onPlazaSnapshot?.(msg.onlineCount, msg.maxPlayers, msg.players);
        break;
      }
      case 'player_joined': {
        this.events.onPlayerJoined?.(msg.player, msg.onlineCount);
        break;
      }
      case 'player_left': {
        this.events.onPlayerLeft?.(msg.uid, msg.onlineCount);
        break;
      }
      case 'player_emote': {
        this.events.onPlayerEmote?.(msg.uid, msg.emote, msg.emoteSeq);
        break;
      }
      case 'chat_message': {
        this.events.onChatMessage?.(msg.message);
        break;
      }
      case 'friends_update': {
        this.events.onFriendsUpdate?.(msg.friends, msg.friendRequests);
        break;
      }
      case 'plaza_invite_received': {
        this.events.onPlazaInvite?.(msg.fromUid, msg.fromName);
        break;
      }
      case 'party_update': {
        this.events.onPartyUpdate?.(msg.party);
        break;
      }
      case 'party_invite': {
        this.events.onPartyInvite?.(msg.invite);
        break;
      }
      case 'locked_items_update': {
        this.events.onLockedItemsUpdate?.(msg.lockedItemIds);
        break;
      }
      case 'pvp_session_update': {
        this.events.onPvpSessionUpdate?.(msg.session);
        break;
      }
      case 'pvp_arena_tick': {
        this.events.onPvpArenaTick?.(msg);
        break;
      }
      case 'pvp_combat_event': {
        this.events.onPvpCombatEvent?.(msg.event);
        break;
      }
      case 'pvp_match_result': {
        this.events.onPvpMatchResult?.(msg.result);
        break;
      }
      case 'notice': {
        if (msg.code === 'PLAZA_FULL') {
          this.setStatus('full', msg.message);
        }
        this.events.onNotice?.(msg.level, msg.message, msg.code);
        break;
      }
      case 'pong': {
        this.events.onLatencyUpdate?.(Math.max(1, Date.now() - msg.t));
        break;
      }
    }
  }

  public send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public sendProfileSync(profile: PlayerProfileSyncPayload): void {
    if (!this.isConnected()) return;
    this.send({ type: 'profile_sync', profile });
  }

  public sendZoneStatus(status: 'plaza' | 'combat_zone'): void {
    if (!this.isConnected()) return;
    this.send({ type: 'zone_status', status });
  }

  public sendMoveThrottled(
    x: number,
    y: number,
    z: number,
    rotY: number,
    speed: number,
    isDashing: boolean,
    animState: PlayerAnimState,
    hp: number,
    maxHp: number
  ): void {
    if (!this.isConnected()) return;
    const now = performance.now();
    if (now - this.lastMoveSentAt < 75) return;
    this.lastMoveSentAt = now;
    this.send({ type: 'move', x, y, z, rotY, speed, isDashing, animState, hp, maxHp });
  }

  public sendPvpMoveThrottled(
    matchId: string,
    x: number,
    z: number,
    rotY: number,
    speed: number,
    isDashing: boolean,
    animState: PlayerAnimState
  ): void {
    if (!this.isConnected()) return;
    const now = performance.now();
    if (now - this.lastPvpMoveSentAt < 45) return;
    this.lastPvpMoveSentAt = now;
    this.send({ type: 'pvp_move', matchId, x, z, rotY, speed, isDashing, animState });
  }

  public sendPvpAction(
    matchId: string,
    kind: 'attack' | 'skill' | 'burst' | 'dash',
    facingX: number,
    facingZ: number,
    chainIdx = 0
  ): void {
    if (!this.isConnected()) return;
    this.send({ type: 'pvp_action', matchId, kind, facingX, facingZ, chainIdx });
  }

  public sendEmote(emote: EmoteId): void {
    this.send({ type: 'emote', emote });
  }

  public sendChat(text: string): void {
    this.send({ type: 'chat_send', text });
  }

  private startPing(): void {
    this.stopPing();
    this.pingInterval = setInterval(() => {
      if (this.isConnected()) {
        this.send({ type: 'ping', t: Date.now() });
      }
    }, 6_000);
  }

  private stopPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionalClose || this.reconnectAttempts >= 6) {
      if (this.reconnectAttempts >= 6) {
        this.setStatus('error', 'Lost connection to Plaza server.');
      }
      return;
    }
    const delayMs = Math.min(10_000, 1200 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      if (!this.intentionalClose) this.openSocket();
    }, delayMs);
  }

  private clearTimers(): void {
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setStatus(next: ConnectionStatus, detail?: string): void {
    this.status = next;
    this.events.onStatusChange?.(next, detail);
  }
}

export type { MAX_PLAZA_PLAYERS };
