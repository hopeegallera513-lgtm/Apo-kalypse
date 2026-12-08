import crypto from 'node:crypto';
import type { WebSocket, WebSocketServer } from 'ws';
import type { ElementType, ServantClass } from '../src/game/loadout';
import type { Artifact, Weapon } from '../src/game/rpg';
import {
  ChatMessage,
  ClientMessage,
  EMOTE_LIST,
  EmoteId,
  FriendEntry,
  FriendRequestEntry,
  MAX_PARTY_SIZE,
  MAX_PLAZA_PLAYERS,
  PartyMemberState,
  PartyState,
  PLAZA_FULL_MESSAGE,
  PlayerAnimState,
  PlayerEquipmentSummary,
  PlayerProfileSyncPayload,
  PlayerZoneStatus,
  PVP_RECONNECT_GRACE_MS,
  RemotePlayerState,
  ServerMessage,
} from '../src/multiplayer/protocol';
import { verifyFirebaseIdToken } from './auth';
import { AuthoritativePvpSystem, ServerPlayerRecord } from './pvpSystem';

const PLAZA_RECONNECT_GRACE_MS = 18_000;
const CHAT_HISTORY_LIMIT = 80;
const CHAT_MAX_LENGTH = 200;
const CHAT_RATE_WINDOW_MS = 10_000;
const CHAT_RATE_MAX_MSGS = 5;

const PROFANITY_REGEX = /\b(fuck|shit|bitch|asshole|bastard|cunt|dick|slut|whore|nigger|faggot)\b/gi;

interface ConnectedClient extends ServerPlayerRecord {
  ws: WebSocket | null;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  isDashing: boolean;
  animState: PlayerAnimState;
  emote: EmoteId | null;
  emoteSeq: number;
  status: PlayerZoneStatus;
  maxHp: number;
  equipment: PlayerEquipmentSummary;
  partyId: string | null;
  disconnectedAt: number | null;
  lastMoveAt: number;
  chatTimestamps: number[];
  reportTimestamps: number[];
}

interface InternalParty {
  id: string;
  leaderUid: string;
  memberUids: string[];
}

/**
 * Single Shared Authoritative Multiplayer Plaza Server.
 * Strictly enforces MAX_PLAZA_PLAYERS = 15 with zero overflow lobbies or bots.
 */
export class MultiplayerPlazaServer {
  private clients = new Map<string, ConnectedClient>();
  private socketToUid = new Map<WebSocket, string>();
  private chatHistory: ChatMessage[] = [];
  // uid -> Set<friendUid>
  private friendships = new Map<string, Set<string>>();
  // requestId -> FriendRequestEntry
  private friendRequests = new Map<string, FriendRequestEntry>();
  private parties = new Map<string, InternalParty>();
  private reports: Array<{ reporterUid: string; targetUid: string; reason: string; at: number }> = [];

  private pvp: AuthoritativePvpSystem;
  private tickHandle: ReturnType<typeof setInterval>;
  private snapshotTickCount = 0;

  constructor(private readonly wss: WebSocketServer) {
    this.pvp = new AuthoritativePvpSystem({
      getPlayer: (uid) => this.clients.get(uid),
      sendToUser: (uid, payload) => this.sendToUid(uid, payload as ServerMessage),
      onPlayerPvpStateChanged: (uid, inPvp) => {
        const c = this.clients.get(uid);
        if (!c) return;
        c.status = inPvp ? 'in_pvp' : 'plaza';
        if (!inPvp) {
          c.x = 4 + (Math.random() - 0.5) * 4;
          c.z = 12 + (Math.random() - 0.5) * 4;
        }
        this.broadcastPlazaSnapshot();
        this.notifyFriendsOfUser(uid);
      },
      onBroadcastNotice: (uids, level, message) => {
        for (const uid of uids) {
          this.sendToUid(uid, { type: 'notice', level, message });
        }
      },
    });

    this.wss.on('connection', (ws) => this.handleConnection(ws));

    // Authoritative 20Hz simulation loop (50ms)
    this.tickHandle = setInterval(() => this.tick(0.05), 50);
  }

  public getStatusSummary(): { onlineCount: number; maxPlayers: number } {
    return {
      onlineCount: this.clients.size,
      maxPlayers: MAX_PLAZA_PLAYERS,
    };
  }

  public dispose(): void {
    clearInterval(this.tickHandle);
  }

  private handleConnection(ws: WebSocket): void {
    const authTimeout = setTimeout(() => {
      if (!this.socketToUid.has(ws)) {
        this.sendRaw(ws, {
          type: 'notice',
          level: 'error',
          code: 'AUTH_TIMEOUT',
          message: 'Authentication timed out.',
        });
        ws.close(4002, 'Auth timeout');
      }
    }, 10_000);

    ws.on('message', (data) => {
      let msg: ClientMessage;
      try {
        const text = typeof data === 'string' ? data : data.toString('utf-8');
        if (text.length > 131_072) return;
        msg = JSON.parse(text) as ClientMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'auth_join') {
        clearTimeout(authTimeout);
        void this.handleAuthJoin(ws, msg);
        return;
      }

      const uid = this.socketToUid.get(ws);
      if (!uid) return;
      this.handleAuthenticatedMessage(uid, msg);
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      const uid = this.socketToUid.get(ws);
      if (uid) {
        this.socketToUid.delete(ws);
        this.handleDisconnect(uid, ws);
      }
    });

    ws.on('error', () => {
      clearTimeout(authTimeout);
    });
  }

  private async handleAuthJoin(
    ws: WebSocket,
    msg: Extract<ClientMessage, { type: 'auth_join' }>
  ): Promise<void> {
    let verified;
    try {
      verified = await verifyFirebaseIdToken(msg.idToken);
    } catch (err) {
      this.sendRaw(ws, {
        type: 'notice',
        level: 'error',
        code: 'AUTH_FAILED',
        message: err instanceof Error ? err.message : 'Firebase authentication required to enter Multiplayer Plaza.',
      });
      ws.close(4003, 'Unauthorized');
      return;
    }

    const uid = verified.uid;
    const existing = this.clients.get(uid);

    // STRICT SERVER-SIDE 15-PLAYER CAPACITY CHECK (single shared Plaza, no overflow instances)
    if (!existing && this.clients.size >= MAX_PLAZA_PLAYERS) {
      this.sendRaw(ws, {
        type: 'notice',
        level: 'error',
        code: 'PLAZA_FULL',
        message: PLAZA_FULL_MESSAGE,
      });
      ws.close(4001, 'Plaza full');
      return;
    }

    // Prevent duplicate sessions from same user occupying multiple slots
    if (existing && existing.ws && existing.ws !== ws) {
      this.socketToUid.delete(existing.ws);
      try {
        existing.ws.close(4004, 'Replaced by newer session');
      } catch {
        // ignore
      }
    }

    const sanitizedName = this.sanitizeUsername(msg.profile?.username || verified.name);
    const client = existing ?? this.createClientRecord(uid, sanitizedName, msg.profile);
    client.ws = ws;
    client.online = true;
    client.disconnectedAt = null;
    this.applyProfileSnapshot(client, msg.profile, sanitizedName);

    if (Array.isArray(msg.friendUids)) {
      const fSet = this.getFriendSet(uid);
      for (const fUid of msg.friendUids.slice(0, 100)) {
        if (typeof fUid === 'string' && fUid !== uid) {
          fSet.add(fUid);
        }
      }
    }

    this.clients.set(uid, client);
    this.socketToUid.set(ws, uid);

    // Reconnect into active PvP match if disconnected during grace window
    this.pvp.handlePlayerReconnect(uid);

    const welcome: ServerMessage = {
      type: 'welcome',
      selfUid: uid,
      onlineCount: this.clients.size,
      maxPlayers: MAX_PLAZA_PLAYERS,
      players: this.getPublicPlayersList(),
      chatHistory: this.chatHistory.slice(-CHAT_HISTORY_LIMIT),
      friends: this.buildFriendListFor(uid),
      friendRequests: this.buildFriendRequestsFor(uid),
      party: this.serializePartyForUser(uid),
      lockedItemIds: this.pvp.getLockedItemIdsForUser(uid),
      activePvp: this.pvp.getSessionSnapshotForUser(uid),
    };
    this.sendRaw(ws, welcome);

    if (!existing) {
      this.broadcastExcept(uid, {
        type: 'player_joined',
        player: this.serializePlayer(client),
        onlineCount: this.clients.size,
      });
      this.pushSystemChat(`${client.username} entered Kidapawan Plaza (${this.clients.size}/${MAX_PLAZA_PLAYERS}).`);
    } else {
      this.broadcastPlazaSnapshot();
    }

    this.notifyFriendsOfUser(uid);
    if (client.partyId) this.emitPartyUpdate(client.partyId);
  }

  private createClientRecord(
    uid: string,
    username: string,
    profile: PlayerProfileSyncPayload
  ): ConnectedClient {
    const angle = (this.clients.size * 1.15) % (Math.PI * 2);
    const radius = 5.5 + (this.clients.size % 3) * 1.6;
    return {
      uid,
      username,
      ws: null,
      servantClass: profile?.servantClass ?? 'saber',
      element: profile?.element ?? 'pyro',
      level: Math.max(1, Math.min(999, Math.round(profile?.level ?? 1))),
      x: Number((Math.cos(angle) * radius).toFixed(2)),
      y: 0,
      z: Number((10 + Math.sin(angle) * radius).toFixed(2)),
      rotY: 0,
      speed: 0,
      isDashing: false,
      animState: 'idle',
      emote: null,
      emoteSeq: 0,
      hp: Math.max(1, Math.round(profile?.hp ?? 1000)),
      maxHp: Math.max(1, Math.round(profile?.maxHp ?? 1000)),
      status: 'plaza',
      pvpRating: Math.max(0, Math.round(profile?.pvpRating ?? 400)),
      pvpWins: Math.max(0, Math.round(profile?.pvpWins ?? 0)),
      pvpLosses: Math.max(0, Math.round(profile?.pvpLosses ?? 0)),
      atk: Math.max(10, Math.round(profile?.equipment?.atk ?? 80)),
      def: Math.max(5, Math.round(profile?.equipment?.def ?? 30)),
      critRate: Math.max(0.05, Math.min(0.85, profile?.equipment?.critRate ?? 0.1)),
      equipment: profile?.equipment ?? {
        weaponName: 'Iron Blade',
        weaponRarity: 1,
        weaponLevel: 1,
        artifactCount: 0,
        artifactSummary: [],
        atk: 80,
        hp: 1000,
        def: 30,
        critRate: 0.1,
      },
      equippedItemIds: new Set<string>(),
      inventory: new Map<string, Weapon | Artifact>(),
      partyId: null,
      online: true,
      disconnectedAt: null,
      lastMoveAt: Date.now(),
      chatTimestamps: [],
      reportTimestamps: [],
    };
  }

  private applyProfileSnapshot(
    client: ConnectedClient,
    profile: PlayerProfileSyncPayload | undefined,
    fallbackName?: string
  ): void {
    if (!profile) return;
    client.username = this.sanitizeUsername(profile.username || fallbackName || client.username);
    client.servantClass = profile.servantClass ?? client.servantClass;
    client.element = profile.element ?? client.element;
    client.level = Math.max(1, Math.min(999, Math.round(profile.level ?? client.level)));
    client.hp = Math.max(1, Math.round(profile.hp ?? client.hp));
    client.maxHp = Math.max(1, Math.round(profile.maxHp ?? client.maxHp));
    if (profile.equipment) {
      client.equipment = profile.equipment;
      client.atk = Math.max(10, Math.round(profile.equipment.atk ?? client.atk));
      client.def = Math.max(5, Math.round(profile.equipment.def ?? client.def));
      client.critRate = Math.max(0.05, Math.min(0.85, profile.equipment.critRate ?? client.critRate));
    }

    // Do not allow client profile sync to mutate locked wager items or alter active PvP inventory
    if (!this.pvp.isUserInAnyMatch(client.uid)) {
      if (Array.isArray(profile.equippedItemIds)) {
        client.equippedItemIds = new Set(profile.equippedItemIds.filter((id) => typeof id === 'string'));
      }
      if (Array.isArray(profile.inventoryItems)) {
        const nextInv = new Map<string, Weapon | Artifact>();
        for (const item of profile.inventoryItems.slice(0, 250)) {
          if (item && typeof item.id === 'string' && (item.kind === 'weapon' || item.kind === 'artifact')) {
            nextInv.set(item.id, item);
          }
        }
        client.inventory = nextInv;
      }
    }
  }

  private handleAuthenticatedMessage(uid: string, msg: ClientMessage): void {
    const client = this.clients.get(uid);
    if (!client) return;

    switch (msg.type) {
      case 'ping': {
        this.sendToUid(uid, { type: 'pong', t: msg.t, serverTime: Date.now() });
        break;
      }
      case 'profile_sync': {
        this.applyProfileSnapshot(client, msg.profile);
        if (client.partyId) this.emitPartyUpdate(client.partyId);
        break;
      }
      case 'zone_status': {
        if (this.pvp.isUserInActiveArena(uid)) return;
        client.status = msg.status === 'combat_zone' ? 'combat_zone' : 'plaza';
        this.notifyFriendsOfUser(uid);
        break;
      }
      case 'move': {
        if (this.pvp.isUserInActiveArena(uid)) return;
        if (!Number.isFinite(msg.x) || !Number.isFinite(msg.z) || !Number.isFinite(msg.rotY)) return;

        const now = Date.now();
        const dt = Math.max(0.016, Math.min(0.35, (now - client.lastMoveAt) / 1000));
        client.lastMoveAt = now;

        // Server-authoritative Plaza boundary & movement speed validation
        const clampedX = Math.max(-72, Math.min(72, msg.x));
        const clampedZ = Math.max(-72, Math.min(72, msg.z));
        const maxStep = (msg.isDashing ? 34 : 19) * dt + 2.5;
        const dx = clampedX - client.x;
        const dz = clampedZ - client.z;
        const dist = Math.hypot(dx, dz);
        if (dist > maxStep && dist > 0.001) {
          client.x += (dx / dist) * maxStep;
          client.z += (dz / dist) * maxStep;
        } else {
          client.x = clampedX;
          client.z = clampedZ;
        }
        client.y = Number.isFinite(msg.y) ? Math.max(-2, Math.min(12, msg.y)) : 0;
        client.rotY = msg.rotY;
        client.speed = Math.max(0, Math.min(40, Number.isFinite(msg.speed) ? msg.speed : 0));
        client.isDashing = !!msg.isDashing;
        client.animState = msg.animState ?? 'idle';
        if (Number.isFinite(msg.hp) && Number.isFinite(msg.maxHp)) {
          client.hp = Math.max(0, Math.round(msg.hp));
          client.maxHp = Math.max(1, Math.round(msg.maxHp));
        }
        // Moving cancels sitting/emote smoothly
        if (client.speed > 0.6 && client.emote) {
          client.emote = null;
        }
        break;
      }
      case 'emote': {
        if (!EMOTE_LIST.includes(msg.emote)) return;
        client.emote = msg.emote;
        client.emoteSeq += 1;
        this.broadcastAll({
          type: 'player_emote',
          uid,
          emote: msg.emote,
          emoteSeq: client.emoteSeq,
        });
        break;
      }
      case 'chat_send': {
        this.handleChatSend(client, msg.text);
        break;
      }
      case 'friend_request': {
        this.handleFriendRequest(client, msg.targetUid);
        break;
      }
      case 'friend_respond': {
        this.handleFriendRespond(client, msg.requestId, msg.accept);
        break;
      }
      case 'friend_remove': {
        this.handleFriendRemove(client, msg.targetUid);
        break;
      }
      case 'friend_invite_plaza': {
        const target = this.clients.get(msg.targetUid);
        if (target && target.online) {
          this.sendToUid(target.uid, {
            type: 'plaza_invite_received',
            fromUid: uid,
            fromName: client.username,
          });
          this.sendToUid(uid, {
            type: 'notice',
            level: 'info',
            message: `Sent Plaza invite to ${target.username}.`,
          });
        }
        break;
      }
      case 'party_create': {
        this.createParty(client);
        break;
      }
      case 'party_invite': {
        this.inviteToParty(client, msg.targetUid);
        break;
      }
      case 'party_respond': {
        this.respondToPartyInvite(client, msg.partyId, msg.accept);
        break;
      }
      case 'party_leave': {
        this.leaveParty(client);
        break;
      }
      case 'party_kick': {
        this.kickFromParty(client, msg.targetUid);
        break;
      }
      case 'pvp_challenge': {
        this.pvp.createChallenge(uid, msg.targetUid);
        break;
      }
      case 'pvp_invite_respond': {
        this.pvp.respondToInvite(uid, msg.matchId, msg.accept);
        break;
      }
      case 'pvp_select_wager': {
        this.pvp.selectWager(uid, msg.matchId, msg.itemId);
        break;
      }
      case 'pvp_confirm_wager': {
        this.pvp.confirmWager(uid, msg.matchId, msg.confirmed);
        break;
      }
      case 'pvp_cancel': {
        this.pvp.cancelPreMatch(uid, msg.matchId);
        break;
      }
      case 'pvp_move': {
        this.pvp.handleArenaMove(
          uid,
          msg.matchId,
          msg.x,
          msg.z,
          msg.rotY,
          msg.speed,
          msg.isDashing,
          msg.animState
        );
        break;
      }
      case 'pvp_action': {
        this.pvp.handleArenaAction(
          uid,
          msg.matchId,
          msg.kind,
          msg.facingX,
          msg.facingZ,
          msg.chainIdx
        );
        break;
      }
      case 'report_player': {
        const now = Date.now();
        client.reportTimestamps = client.reportTimestamps.filter((t) => now - t < 60_000);
        if (client.reportTimestamps.length >= 3) {
          this.sendToUid(uid, {
            type: 'notice',
            level: 'warn',
            message: 'Please wait before submitting another report.',
          });
          return;
        }
        client.reportTimestamps.push(now);
        const cleanReason = String(msg.reason || 'Unsportsmanlike conduct').slice(0, 140);
        this.reports.push({ reporterUid: uid, targetUid: msg.targetUid, reason: cleanReason, at: now });
        if (this.reports.length > 500) this.reports.shift();
        this.sendToUid(uid, {
          type: 'notice',
          level: 'info',
          message: 'Player report submitted for moderation review.',
        });
        break;
      }
    }
  }

  private handleChatSend(client: ConnectedClient, rawText: string): void {
    const now = Date.now();
    client.chatTimestamps = client.chatTimestamps.filter((t) => now - t < CHAT_RATE_WINDOW_MS);
    if (client.chatTimestamps.length >= CHAT_RATE_MAX_MSGS) {
      this.sendToUid(client.uid, {
        type: 'notice',
        level: 'warn',
        message: 'Slow down — chat rate limit reached (5 messages / 10s).',
      });
      return;
    }

    const trimmed = String(rawText ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, CHAT_MAX_LENGTH);
    if (!trimmed) return;

    const moderated = trimmed.replace(PROFANITY_REGEX, (m) => '*'.repeat(m.length));
    client.chatTimestamps.push(now);

    const chatMsg: ChatMessage = {
      id: `m_${crypto.randomBytes(4).toString('hex')}`,
      senderUid: client.uid,
      senderName: client.username,
      text: moderated,
      timestamp: now,
    };
    this.chatHistory.push(chatMsg);
    if (this.chatHistory.length > CHAT_HISTORY_LIMIT) {
      this.chatHistory.shift();
    }
    this.broadcastAll({ type: 'chat_message', message: chatMsg });
  }

  private pushSystemChat(text: string): void {
    const chatMsg: ChatMessage = {
      id: `sys_${crypto.randomBytes(4).toString('hex')}`,
      senderUid: 'system',
      senderName: 'PLAZA',
      text,
      timestamp: Date.now(),
      system: true,
    };
    this.chatHistory.push(chatMsg);
    if (this.chatHistory.length > CHAT_HISTORY_LIMIT) this.chatHistory.shift();
    this.broadcastAll({ type: 'chat_message', message: chatMsg });
  }

  // ---------------- Friends System ----------------

  private getFriendSet(uid: string): Set<string> {
    let set = this.friendships.get(uid);
    if (!set) {
      set = new Set<string>();
      this.friendships.set(uid, set);
    }
    return set;
  }

  private handleFriendRequest(sender: ConnectedClient, targetUid: string): void {
    if (sender.uid === targetUid) return;
    const target = this.clients.get(targetUid);
    if (!target) {
      this.sendToUid(sender.uid, { type: 'notice', level: 'warn', message: 'Player is not in Plaza.' });
      return;
    }
    if (this.getFriendSet(sender.uid).has(targetUid)) {
      this.sendToUid(sender.uid, { type: 'notice', level: 'info', message: 'Already friends!' });
      return;
    }
    for (const existing of this.friendRequests.values()) {
      if (
        (existing.fromUid === sender.uid && existing.toUid === targetUid) ||
        (existing.fromUid === targetUid && existing.toUid === sender.uid)
      ) {
        this.sendToUid(sender.uid, {
          type: 'notice',
          level: 'info',
          message: 'A friend request is already pending.',
        });
        return;
      }
    }

    const req: FriendRequestEntry = {
      id: `fr_${crypto.randomBytes(4).toString('hex')}`,
      fromUid: sender.uid,
      fromName: sender.username,
      toUid: targetUid,
      createdAt: Date.now(),
    };
    this.friendRequests.set(req.id, req);
    this.emitFriendsTo(sender.uid);
    this.emitFriendsTo(targetUid);
    this.sendToUid(sender.uid, {
      type: 'notice',
      level: 'info',
      message: `Friend request sent to ${target.username}.`,
    });
  }

  private handleFriendRespond(receiver: ConnectedClient, requestId: string, accept: boolean): void {
    const req = this.friendRequests.get(requestId);
    if (!req || req.toUid !== receiver.uid) return;
    this.friendRequests.delete(requestId);

    if (accept) {
      this.getFriendSet(req.fromUid).add(req.toUid);
      this.getFriendSet(req.toUid).add(req.fromUid);
      this.sendToUid(req.fromUid, {
        type: 'notice',
        level: 'info',
        message: `${receiver.username} accepted your friend request!`,
      });
    }
    this.emitFriendsTo(req.fromUid);
    this.emitFriendsTo(req.toUid);
  }

  private handleFriendRemove(actor: ConnectedClient, targetUid: string): void {
    this.getFriendSet(actor.uid).delete(targetUid);
    this.getFriendSet(targetUid).delete(actor.uid);
    this.emitFriendsTo(actor.uid);
    this.emitFriendsTo(targetUid);
  }

  private buildFriendListFor(uid: string): FriendEntry[] {
    const fSet = this.friendships.get(uid);
    if (!fSet) return [];
    const list: FriendEntry[] = [];
    for (const fUid of fSet) {
      const c = this.clients.get(fUid);
      list.push({
        uid: fUid,
        username: c?.username ?? `Hunter-${fUid.slice(0, 5)}`,
        online: !!c?.online,
        status: c?.online ? c.status : 'offline',
        servantClass: c?.servantClass ?? 'saber',
        level: c?.level ?? 1,
        pvpRating: c?.pvpRating ?? 400,
      });
    }
    return list;
  }

  private buildFriendRequestsFor(uid: string): FriendRequestEntry[] {
    const out: FriendRequestEntry[] = [];
    for (const r of this.friendRequests.values()) {
      if (r.toUid === uid || r.fromUid === uid) out.push(r);
    }
    return out;
  }

  private emitFriendsTo(uid: string): void {
    this.sendToUid(uid, {
      type: 'friends_update',
      friends: this.buildFriendListFor(uid),
      friendRequests: this.buildFriendRequestsFor(uid),
    });
  }

  private notifyFriendsOfUser(uid: string): void {
    const fSet = this.friendships.get(uid);
    if (!fSet) return;
    for (const fUid of fSet) {
      if (this.clients.has(fUid)) this.emitFriendsTo(fUid);
    }
  }

  // ---------------- Party System (max 4 players) ----------------

  private createParty(leader: ConnectedClient): InternalParty {
    if (leader.partyId) {
      const existing = this.parties.get(leader.partyId);
      if (existing) return existing;
    }
    const party: InternalParty = {
      id: `pty_${crypto.randomBytes(4).toString('hex')}`,
      leaderUid: leader.uid,
      memberUids: [leader.uid],
    };
    this.parties.set(party.id, party);
    leader.partyId = party.id;
    this.emitPartyUpdate(party.id);
    return party;
  }

  private inviteToParty(sender: ConnectedClient, targetUid: string): void {
    if (sender.uid === targetUid) return;
    const target = this.clients.get(targetUid);
    if (!target || !target.online) {
      this.sendToUid(sender.uid, { type: 'notice', level: 'warn', message: 'Player is offline.' });
      return;
    }
    const party = this.createParty(sender);
    if (party.leaderUid !== sender.uid) {
      this.sendToUid(sender.uid, {
        type: 'notice',
        level: 'warn',
        message: 'Only the party leader can invite players.',
      });
      return;
    }
    if (party.memberUids.length >= MAX_PARTY_SIZE) {
      this.sendToUid(sender.uid, {
        type: 'notice',
        level: 'warn',
        message: `Party is full (${MAX_PARTY_SIZE}/${MAX_PARTY_SIZE}).`,
      });
      return;
    }
    if (target.partyId) {
      this.sendToUid(sender.uid, {
        type: 'notice',
        level: 'warn',
        message: `${target.username} is already in a party.`,
      });
      return;
    }
    this.sendToUid(targetUid, {
      type: 'party_invite',
      invite: {
        partyId: party.id,
        fromUid: sender.uid,
        fromName: sender.username,
        memberCount: party.memberUids.length,
      },
    });
    this.sendToUid(sender.uid, {
      type: 'notice',
      level: 'info',
      message: `Party invite sent to ${target.username}.`,
    });
  }

  private respondToPartyInvite(user: ConnectedClient, partyId: string, accept: boolean): void {
    const party = this.parties.get(partyId);
    if (!party) {
      this.sendToUid(user.uid, { type: 'notice', level: 'warn', message: 'Party no longer exists.' });
      return;
    }
    if (!accept) return;
    if (party.memberUids.length >= MAX_PARTY_SIZE) {
      this.sendToUid(user.uid, { type: 'notice', level: 'warn', message: 'Party is already full.' });
      return;
    }
    if (user.partyId && user.partyId !== partyId) {
      this.leaveParty(user);
    }
    if (!party.memberUids.includes(user.uid)) {
      party.memberUids.push(user.uid);
    }
    user.partyId = party.id;
    this.emitPartyUpdate(party.id);
  }

  private leaveParty(user: ConnectedClient): void {
    if (!user.partyId) return;
    const party = this.parties.get(user.partyId);
    user.partyId = null;
    this.sendToUid(user.uid, { type: 'party_update', party: null });
    if (!party) return;

    party.memberUids = party.memberUids.filter((id) => id !== user.uid);
    if (party.memberUids.length === 0) {
      this.parties.delete(party.id);
      return;
    }
    if (party.leaderUid === user.uid) {
      party.leaderUid = party.memberUids[0];
    }
    this.emitPartyUpdate(party.id);
  }

  private kickFromParty(leader: ConnectedClient, targetUid: string): void {
    if (!leader.partyId || leader.uid === targetUid) return;
    const party = this.parties.get(leader.partyId);
    if (!party || party.leaderUid !== leader.uid) return;
    const target = this.clients.get(targetUid);
    if (target) {
      this.leaveParty(target);
      this.sendToUid(targetUid, {
        type: 'notice',
        level: 'warn',
        message: 'You were removed from the party.',
      });
    }
  }

  private serializeParty(party: InternalParty): PartyState {
    const members: PartyMemberState[] = [];
    for (const mUid of party.memberUids) {
      const c = this.clients.get(mUid);
      if (!c) continue;
      members.push({
        uid: c.uid,
        username: c.username,
        servantClass: c.servantClass,
        element: c.element,
        level: c.level,
        hp: c.hp,
        maxHp: c.maxHp,
        online: c.online,
      });
    }
    return {
      id: party.id,
      leaderUid: party.leaderUid,
      members,
    };
  }

  private serializePartyForUser(uid: string): PartyState | null {
    const c = this.clients.get(uid);
    if (!c?.partyId) return null;
    const p = this.parties.get(c.partyId);
    return p ? this.serializeParty(p) : null;
  }

  private emitPartyUpdate(partyId: string): void {
    const party = this.parties.get(partyId);
    if (!party) return;
    const payload = this.serializeParty(party);
    for (const mUid of party.memberUids) {
      this.sendToUid(mUid, { type: 'party_update', party: payload });
    }
  }

  // ---------------- Disconnect & Tick Loop ----------------

  private handleDisconnect(uid: string, closedWs: WebSocket): void {
    const client = this.clients.get(uid);
    if (!client || client.ws !== closedWs) return;
    client.ws = null;
    client.online = false;
    client.disconnectedAt = Date.now();
    this.pvp.handlePlayerDisconnect(uid);
    this.notifyFriendsOfUser(uid);
    if (client.partyId) this.emitPartyUpdate(client.partyId);
  }

  private tick(dt: number): void {
    const now = Date.now();

    // Release slots of disconnected players once grace period expires
    for (const [uid, client] of Array.from(this.clients.entries())) {
      if (!client.online && client.disconnectedAt !== null) {
        const graceMs = this.pvp.isUserInActiveArena(uid)
          ? PVP_RECONNECT_GRACE_MS + 2_000
          : PLAZA_RECONNECT_GRACE_MS;
        if (now - client.disconnectedAt >= graceMs) {
          this.leaveParty(client);
          this.clients.delete(uid);
          this.broadcastAll({
            type: 'player_left',
            uid,
            onlineCount: this.clients.size,
          });
          this.pushSystemChat(
            `${client.username} left Plaza (${this.clients.size}/${MAX_PLAZA_PLAYERS}).`
          );
          this.notifyFriendsOfUser(uid);
        }
      }
    }

    this.pvp.tick(dt);

    // Broadcast Plaza movement & state snapshot at 10Hz (every 2nd 50ms tick) for crisp, bandwidth-light mobile sync
    this.snapshotTickCount++;
    if (this.snapshotTickCount % 2 === 0 && this.clients.size > 0) {
      this.broadcastPlazaSnapshot();
    }
    // Refresh party health bars at 2Hz
    if (this.snapshotTickCount % 10 === 0 && this.parties.size > 0) {
      for (const partyId of this.parties.keys()) {
        this.emitPartyUpdate(partyId);
      }
    }
  }

  private serializePlayer(c: ConnectedClient): RemotePlayerState {
    return {
      uid: c.uid,
      username: c.username,
      servantClass: c.servantClass,
      element: c.element,
      level: c.level,
      x: Number(c.x.toFixed(2)),
      y: Number(c.y.toFixed(2)),
      z: Number(c.z.toFixed(2)),
      rotY: Number(c.rotY.toFixed(3)),
      speed: Number(c.speed.toFixed(2)),
      isDashing: c.isDashing,
      animState: c.animState,
      emote: c.emote,
      emoteSeq: c.emoteSeq,
      hp: c.hp,
      maxHp: c.maxHp,
      status: c.status,
      pvpRating: c.pvpRating,
      pvpWins: c.pvpWins,
      pvpLosses: c.pvpLosses,
      partyId: c.partyId,
      equipment: c.equipment,
      online: c.online,
    };
  }

  private getPublicPlayersList(): RemotePlayerState[] {
    const list: RemotePlayerState[] = [];
    for (const c of this.clients.values()) {
      list.push(this.serializePlayer(c));
    }
    return list;
  }

  private broadcastPlazaSnapshot(): void {
    const msg: ServerMessage = {
      type: 'plaza_snapshot',
      onlineCount: this.clients.size,
      maxPlayers: MAX_PLAZA_PLAYERS,
      players: this.getPublicPlayersList(),
    };
    const encoded = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      if (c.ws && c.ws.readyState === 1) {
        c.ws.send(encoded);
      }
    }
  }

  private broadcastAll(msg: ServerMessage): void {
    const encoded = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      if (c.ws && c.ws.readyState === 1) {
        c.ws.send(encoded);
      }
    }
  }

  private broadcastExcept(excludeUid: string, msg: ServerMessage): void {
    const encoded = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      if (c.uid !== excludeUid && c.ws && c.ws.readyState === 1) {
        c.ws.send(encoded);
      }
    }
  }

  private sendToUid(uid: string, msg: ServerMessage): void {
    const c = this.clients.get(uid);
    if (c?.ws && c.ws.readyState === 1) {
      c.ws.send(JSON.stringify(msg));
    }
  }

  private sendRaw(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  }

  private sanitizeUsername(raw: string): string {
    const cleaned = String(raw || 'Hunter')
      .replace(/[^a-zA-Z0-9 _\-.]/g, '')
      .trim()
      .slice(0, 20);
    return cleaned || 'Hunter';
  }
}
