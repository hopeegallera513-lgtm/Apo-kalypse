import type { ElementType, ServantClass } from '../game/loadout';
import type { Artifact, Item, RpgState, Weapon } from '../game/rpg';

export const MAX_PLAZA_PLAYERS = 15;
export const PLAZA_FULL_MESSAGE = 'PLAZA IS FULL (15/15). Please try again later.';

export const MAX_PARTY_SIZE = 4;
export const PVP_INVITE_EXPIRY_MS = 30_000;
export const PVP_RECONNECT_GRACE_MS = 30_000;
export const PVP_COUNTDOWN_SEC = 3;

// Symmetrical Floating Sky Arena dimensions (server-authoritative)
export const PVP_ARENA_HALF_SIZE = 16;
export const PVP_ARENA_WARNING_DIST = 13.0;
export const PVP_ARENA_KNOCKOUT_LIMIT = 16.45;
export const PVP_ARENA_SPAWN_OFFSET = 9.5;

export const EMOTE_LIST = [
  'wave',
  'dance',
  'sit',
  'laugh',
  'clap',
  'cheer',
  'bow',
  'point',
] as const;

export type EmoteId = (typeof EMOTE_LIST)[number];

export const EMOTE_LABELS: Record<EmoteId, string> = {
  wave: 'Wave',
  dance: 'Dance',
  sit: 'Sit',
  laugh: 'Laugh',
  clap: 'Clap',
  cheer: 'Cheer',
  bow: 'Bow',
  point: 'Point',
};

export type PlayerAnimState = 'idle' | 'walk' | 'run' | 'dash' | 'attack' | 'skill' | 'burst' | 'hit';

export type PlayerZoneStatus = 'plaza' | 'in_pvp' | 'combat_zone';

export type PvpRankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Apocalypse';

export interface PvpRankInfo {
  tier: PvpRankTier;
  division: 'III' | 'II' | 'I';
  rating: number;
  label: string;
  color: string;
}

const RANK_BANDS: Array<{ tier: PvpRankTier; min: number; step: number; color: string }> = [
  { tier: 'Bronze', min: 0, step: 100, color: '#cd7f32' },
  { tier: 'Silver', min: 300, step: 100, color: '#cbd5e1' },
  { tier: 'Gold', min: 600, step: 120, color: '#fbbf24' },
  { tier: 'Platinum', min: 960, step: 140, color: '#38bdf8' },
  { tier: 'Diamond', min: 1380, step: 160, color: '#a78bfa' },
  { tier: 'Apocalypse', min: 1860, step: 200, color: '#fb7185' },
];

export function computePvpRank(ratingRaw: number): PvpRankInfo {
  const rating = Math.max(0, Math.round(ratingRaw));
  let band = RANK_BANDS[0];
  for (const b of RANK_BANDS) {
    if (rating >= b.min) band = b;
  }
  const offset = rating - band.min;
  const divIdx = Math.min(2, Math.floor(offset / band.step));
  const division: 'III' | 'II' | 'I' = divIdx === 0 ? 'III' : divIdx === 1 ? 'II' : 'I';
  return {
    tier: band.tier,
    division,
    rating,
    label: `${band.tier} ${division}`,
    color: band.color,
  };
}

export function computeItemEstimatedValue(item: Item): number {
  const rarityBase: Record<number, number> = {
    1: 45,
    2: 120,
    3: 320,
    4: 950,
    5: 2800,
  };
  const base = rarityBase[item.rarity] ?? 100;
  const levelMult = 1 + item.level * 0.09;
  const awakenMult = item.kind === 'weapon' ? 1 + ((item.awakeningRank ?? 1) - 1) * 0.25 : 1;
  return Math.round(base * levelMult * awakenMult);
}

export function isItemStarterOrBound(item: Item): boolean {
  if (item.id.startsWith('w_starter_')) return true;
  if (item.kind === 'weapon' && item.rarity <= 1 && item.level === 1 && item.id.includes('starter')) {
    return true;
  }
  return false;
}

export function isItemWagerEligible(
  item: Item,
  rpg: RpgState,
  lockedIds: ReadonlySet<string>
): { eligible: boolean; reason?: string } {
  if (lockedIds.has(item.id)) {
    return { eligible: false, reason: 'Locked in an active wager' };
  }
  if (isItemStarterOrBound(item)) {
    return { eligible: false, reason: 'Starter / Soulbound item cannot be wagered' };
  }
  if (item.kind === 'weapon') {
    if (rpg.equippedWeapon === item.id) {
      return { eligible: false, reason: 'Unequip before wagering' };
    }
  } else {
    for (const eqId of Object.values(rpg.equippedArtifacts)) {
      if (eqId === item.id) {
        return { eligible: false, reason: 'Unequip before wagering' };
      }
    }
  }
  return { eligible: true };
}

export interface WagerItemPayload {
  id: string;
  kind: 'weapon' | 'artifact';
  name: string;
  rarity: number;
  level: number;
  estimatedValue: number;
  slot?: Artifact['slot'];
  setId?: Artifact['setId'];
  awakeningRank?: number;
  rawItem: Item;
}

export function toWagerPayload(item: Item): WagerItemPayload {
  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    rarity: item.rarity,
    level: item.level,
    estimatedValue: computeItemEstimatedValue(item),
    slot: item.kind === 'artifact' ? item.slot : undefined,
    setId: item.kind === 'artifact' ? item.setId : undefined,
    awakeningRank: item.kind === 'weapon' ? item.awakeningRank ?? 1 : undefined,
    rawItem: item,
  };
}

export interface PlayerEquipmentSummary {
  weaponName: string;
  weaponRarity: number;
  weaponLevel: number;
  artifactCount: number;
  artifactSummary: Array<{ slot: string; name: string; rarity: number; level: number }>;
  atk: number;
  hp: number;
  def: number;
  critRate: number;
}

export interface RemotePlayerState {
  uid: string;
  username: string;
  servantClass: ServantClass;
  element: ElementType;
  level: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  isDashing: boolean;
  animState: PlayerAnimState;
  emote: EmoteId | null;
  emoteSeq: number;
  hp: number;
  maxHp: number;
  status: PlayerZoneStatus;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  partyId: string | null;
  equipment: PlayerEquipmentSummary;
  online: boolean;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export interface FriendEntry {
  uid: string;
  username: string;
  online: boolean;
  status: PlayerZoneStatus | 'offline';
  servantClass: ServantClass;
  level: number;
  pvpRating: number;
}

export interface FriendRequestEntry {
  id: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  createdAt: number;
}

export interface PartyMemberState {
  uid: string;
  username: string;
  servantClass: ServantClass;
  element: ElementType;
  level: number;
  hp: number;
  maxHp: number;
  online: boolean;
}

export interface PartyState {
  id: string;
  leaderUid: string;
  members: PartyMemberState[];
}

export interface PartyInvitePayload {
  partyId: string;
  fromUid: string;
  fromName: string;
  memberCount: number;
}

export type PvpMatchPhase =
  | 'invited'
  | 'wagering'
  | 'countdown'
  | 'fighting'
  | 'paused_disconnect'
  | 'finished';

export interface PvpCombatantState {
  uid: string;
  username: string;
  servantClass: ServantClass;
  element: ElementType;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  energy: number;
  isDashing: boolean;
  animState: PlayerAnimState;
  disconnectedAt: number | null;
  nearEdge: boolean;
}

export interface PvpSessionState {
  matchId: string;
  phase: PvpMatchPhase;
  challengerUid: string;
  challengerName: string;
  targetUid: string;
  targetName: string;
  createdAt: number;
  expiresAt: number;
  challengerWager: WagerItemPayload | null;
  targetWager: WagerItemPayload | null;
  challengerConfirmed: boolean;
  targetConfirmed: boolean;
  valueDisparityRatio: number;
  countdownRemaining: number;
  pauseRemaining: number;
  disconnectedUid: string | null;
  combatants: Record<string, PvpCombatantState>;
}

export interface PvpCombatEvent {
  matchId: string;
  attackerUid: string;
  targetUid: string;
  kind: 'attack' | 'skill' | 'burst' | 'dash';
  damage: number;
  knockbackX: number;
  knockbackZ: number;
  targetHp: number;
  hit: boolean;
  crit: boolean;
  x: number;
  z: number;
}

export interface PvpMatchResult {
  matchId: string;
  winnerUid: string;
  winnerName: string;
  loserUid: string;
  loserName: string;
  reason: 'knockout_boundary' | 'knockout_hp' | 'forfeit_disconnect';
  durationSec: number;
  wonItems: WagerItemPayload[];
  lostItemId: string | null;
  winnerNewRating: number;
  loserNewRating: number;
  winnerDelta: number;
  loserDelta: number;
  timestamp: number;
}

export interface PlayerProfileSyncPayload {
  username: string;
  servantClass: ServantClass;
  element: ElementType;
  level: number;
  hp: number;
  maxHp: number;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  equipment: PlayerEquipmentSummary;
  equippedItemIds: string[];
  inventoryItems: Array<Weapon | Artifact>;
}

// ---------------- Client -> Server Messages ----------------

export type ClientMessage =
  | {
      type: 'auth_join';
      idToken: string;
      profile: PlayerProfileSyncPayload;
      friendUids?: string[];
    }
  | {
      type: 'profile_sync';
      profile: PlayerProfileSyncPayload;
    }
  | {
      type: 'move';
      x: number;
      y: number;
      z: number;
      rotY: number;
      speed: number;
      isDashing: boolean;
      animState: PlayerAnimState;
      hp: number;
      maxHp: number;
    }
  | {
      type: 'zone_status';
      status: 'plaza' | 'combat_zone';
    }
  | {
      type: 'emote';
      emote: EmoteId;
    }
  | {
      type: 'chat_send';
      text: string;
    }
  | {
      type: 'friend_request';
      targetUid: string;
    }
  | {
      type: 'friend_respond';
      requestId: string;
      accept: boolean;
    }
  | {
      type: 'friend_remove';
      targetUid: string;
    }
  | {
      type: 'friend_invite_plaza';
      targetUid: string;
    }
  | {
      type: 'party_create';
    }
  | {
      type: 'party_invite';
      targetUid: string;
    }
  | {
      type: 'party_respond';
      partyId: string;
      accept: boolean;
    }
  | {
      type: 'party_leave';
    }
  | {
      type: 'party_kick';
      targetUid: string;
    }
  | {
      type: 'pvp_challenge';
      targetUid: string;
    }
  | {
      type: 'pvp_invite_respond';
      matchId: string;
      accept: boolean;
    }
  | {
      type: 'pvp_select_wager';
      matchId: string;
      itemId: string;
    }
  | {
      type: 'pvp_confirm_wager';
      matchId: string;
      confirmed: boolean;
    }
  | {
      type: 'pvp_cancel';
      matchId: string;
    }
  | {
      type: 'pvp_move';
      matchId: string;
      x: number;
      z: number;
      rotY: number;
      speed: number;
      isDashing: boolean;
      animState: PlayerAnimState;
    }
  | {
      type: 'pvp_action';
      matchId: string;
      kind: 'attack' | 'skill' | 'burst' | 'dash';
      facingX: number;
      facingZ: number;
      chainIdx?: number;
    }
  | {
      type: 'report_player';
      targetUid: string;
      reason: string;
    }
  | {
      type: 'ping';
      t: number;
    };

// ---------------- Server -> Client Messages ----------------

export type ServerMessage =
  | {
      type: 'welcome';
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
    }
  | {
      type: 'plaza_snapshot';
      onlineCount: number;
      maxPlayers: number;
      players: RemotePlayerState[];
    }
  | {
      type: 'player_joined';
      player: RemotePlayerState;
      onlineCount: number;
    }
  | {
      type: 'player_left';
      uid: string;
      onlineCount: number;
    }
  | {
      type: 'player_emote';
      uid: string;
      emote: EmoteId;
      emoteSeq: number;
    }
  | {
      type: 'chat_message';
      message: ChatMessage;
    }
  | {
      type: 'friends_update';
      friends: FriendEntry[];
      friendRequests: FriendRequestEntry[];
    }
  | {
      type: 'plaza_invite_received';
      fromUid: string;
      fromName: string;
    }
  | {
      type: 'party_update';
      party: PartyState | null;
    }
  | {
      type: 'party_invite';
      invite: PartyInvitePayload;
    }
  | {
      type: 'locked_items_update';
      lockedItemIds: string[];
    }
  | {
      type: 'pvp_session_update';
      session: PvpSessionState | null;
    }
  | {
      type: 'pvp_arena_tick';
      matchId: string;
      phase: PvpMatchPhase;
      countdownRemaining: number;
      pauseRemaining: number;
      disconnectedUid: string | null;
      combatants: Record<string, PvpCombatantState>;
    }
  | {
      type: 'pvp_combat_event';
      event: PvpCombatEvent;
    }
  | {
      type: 'pvp_match_result';
      result: PvpMatchResult;
    }
  | {
      type: 'notice';
      level: 'info' | 'warn' | 'error';
      code?: string;
      message: string;
    }
  | {
      type: 'pong';
      t: number;
      serverTime: number;
    };
