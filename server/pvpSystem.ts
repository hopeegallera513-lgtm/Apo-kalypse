import crypto from 'node:crypto';
import type { ElementType, ServantClass } from '../src/game/loadout';
import type { Artifact, Item, Weapon } from '../src/game/rpg';
import {
  computeItemEstimatedValue,
  isItemStarterOrBound,
  PlayerAnimState,
  PVP_ARENA_HALF_SIZE,
  PVP_ARENA_KNOCKOUT_LIMIT,
  PVP_ARENA_SPAWN_OFFSET,
  PVP_ARENA_WARNING_DIST,
  PVP_COUNTDOWN_SEC,
  PVP_INVITE_EXPIRY_MS,
  PVP_RECONNECT_GRACE_MS,
  PvpCombatantState,
  PvpCombatEvent,
  PvpMatchPhase,
  PvpMatchResult,
  PvpSessionState,
  toWagerPayload,
  WagerItemPayload,
} from '../src/multiplayer/protocol';

export interface ServerPlayerRecord {
  uid: string;
  username: string;
  servantClass: ServantClass;
  element: ElementType;
  level: number;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  atk: number;
  hp: number;
  def: number;
  critRate: number;
  equippedItemIds: Set<string>;
  inventory: Map<string, Weapon | Artifact>;
  online: boolean;
}

interface InternalCombatant extends PvpCombatantState {
  atkPower: number;
  defRating: number;
  critRate: number;
  attackCd: number;
  skillCd: number;
  dashCd: number;
  dashTimer: number;
  invulnTimer: number;
  lastMoveAt: number;
}

interface InternalPvpMatch {
  matchId: string;
  phase: PvpMatchPhase;
  challengerUid: string;
  challengerName: string;
  targetUid: string;
  targetName: string;
  createdAt: number;
  expiresAt: number;
  startedAt: number | null;
  challengerWager: WagerItemPayload | null;
  targetWager: WagerItemPayload | null;
  challengerConfirmed: boolean;
  targetConfirmed: boolean;
  countdownRemaining: number;
  pauseRemaining: number;
  disconnectedUid: string | null;
  combatants: Record<string, InternalCombatant>;
}

interface PvpCallbacks {
  getPlayer: (uid: string) => ServerPlayerRecord | undefined;
  sendToUser: (uid: string, payload: unknown) => void;
  onPlayerPvpStateChanged: (uid: string, inPvp: boolean) => void;
  onBroadcastNotice: (uids: string[], level: 'info' | 'warn' | 'error', message: string) => void;
}

const CLASS_PVP_RANGE: Record<ServantClass, { attack: number; skill: number; burst: number }> = {
  saber: { attack: 4.3, skill: 6.2, burst: 8.5 },
  archer: { attack: 11.0, skill: 13.5, burst: 10.0 },
  lancer: { attack: 5.4, skill: 8.0, burst: 8.8 },
  caster: { attack: 10.5, skill: 9.5, burst: 10.5 },
  rider: { attack: 5.0, skill: 7.5, burst: 9.2 },
  assassin: { attack: 4.1, skill: 6.5, burst: 7.8 },
  berserker: { attack: 4.8, skill: 6.8, burst: 9.0 },
};

/**
 * Authoritative 1v1 Invitation-Based Betting PvP Engine.
 * - Strictly 1v1 (no FFA, TDM, matchmaking, bots, or spectators).
 * - Plaza is permanently a SAFE ZONE; combat actions only run inside an isolated Sky Arena match.
 * - Atomic server-side item validation, locking, and winner-takes-all transfer.
 */
export class AuthoritativePvpSystem {
  private matches = new Map<string, InternalPvpMatch>();
  private userToMatch = new Map<string, string>();
  // itemId -> { ownerUid, matchId }
  private lockedItems = new Map<string, { ownerUid: string; matchId: string }>();

  constructor(private readonly cb: PvpCallbacks) {}

  public isUserInAnyMatch(uid: string): boolean {
    return this.userToMatch.has(uid);
  }

  public isUserInActiveArena(uid: string): boolean {
    const m = this.getMatchForUser(uid);
    return (
      !!m &&
      (m.phase === 'countdown' || m.phase === 'fighting' || m.phase === 'paused_disconnect')
    );
  }

  public getLockedItemIdsForUser(uid: string): string[] {
    const out: string[] = [];
    for (const [itemId, lock] of this.lockedItems.entries()) {
      if (lock.ownerUid === uid) out.push(itemId);
    }
    return out;
  }

  public isItemLocked(itemId: string): boolean {
    return this.lockedItems.has(itemId);
  }

  public getMatchForUser(uid: string): InternalPvpMatch | undefined {
    const id = this.userToMatch.get(uid);
    return id ? this.matches.get(id) : undefined;
  }

  public getSessionSnapshotForUser(uid: string): PvpSessionState | null {
    const m = this.getMatchForUser(uid);
    return m ? this.serializeSession(m) : null;
  }

  public createChallenge(challengerUid: string, targetUid: string): void {
    if (challengerUid === targetUid) {
      this.cb.onBroadcastNotice([challengerUid], 'warn', 'You cannot challenge yourself to PvP.');
      return;
    }
    const challenger = this.cb.getPlayer(challengerUid);
    const target = this.cb.getPlayer(targetUid);
    if (!challenger || !challenger.online) return;
    if (!target || !target.online) {
      this.cb.onBroadcastNotice([challengerUid], 'warn', 'Target player is offline.');
      return;
    }
    if (this.userToMatch.has(challengerUid)) {
      this.cb.onBroadcastNotice(
        [challengerUid],
        'warn',
        'You already have an active PvP challenge or match.'
      );
      return;
    }
    if (this.userToMatch.has(targetUid)) {
      this.cb.onBroadcastNotice(
        [challengerUid],
        'warn',
        `${target.username} is already busy in a PvP challenge or match.`
      );
      return;
    }

    const matchId = `pvp_${crypto.randomBytes(6).toString('hex')}`;
    const now = Date.now();
    const match: InternalPvpMatch = {
      matchId,
      phase: 'invited',
      challengerUid,
      challengerName: challenger.username,
      targetUid,
      targetName: target.username,
      createdAt: now,
      expiresAt: now + PVP_INVITE_EXPIRY_MS,
      startedAt: null,
      challengerWager: null,
      targetWager: null,
      challengerConfirmed: false,
      targetConfirmed: false,
      countdownRemaining: PVP_COUNTDOWN_SEC,
      pauseRemaining: 0,
      disconnectedUid: null,
      combatants: {},
    };

    this.matches.set(matchId, match);
    this.userToMatch.set(challengerUid, matchId);
    this.userToMatch.set(targetUid, matchId);
    this.emitSessionUpdate(match);
  }

  public respondToInvite(uid: string, matchId: string, accept: boolean): void {
    const match = this.matches.get(matchId);
    if (!match || match.phase !== 'invited' || match.targetUid !== uid) {
      return;
    }
    if (!accept) {
      this.cb.onBroadcastNotice(
        [match.challengerUid],
        'info',
        `${match.targetName} declined your 1v1 PvP challenge.`
      );
      this.destroyMatch(match);
      return;
    }

    match.phase = 'wagering';
    match.expiresAt = Date.now() + 90_000;
    this.emitSessionUpdate(match);
  }

  public selectWager(uid: string, matchId: string, itemId: string): void {
    const match = this.matches.get(matchId);
    if (!match || match.phase !== 'wagering') return;
    if (uid !== match.challengerUid && uid !== match.targetUid) return;

    const player = this.cb.getPlayer(uid);
    if (!player) return;

    const item = player.inventory.get(itemId);
    if (!item) {
      this.cb.onBroadcastNotice([uid], 'error', 'Selected item is not in your verified inventory.');
      return;
    }
    if (this.lockedItems.has(itemId)) {
      this.cb.onBroadcastNotice([uid], 'error', 'This item is already locked in another wager.');
      return;
    }
    if (player.equippedItemIds.has(itemId)) {
      this.cb.onBroadcastNotice([uid], 'warn', 'Unequip an item before wagering it.');
      return;
    }
    if (isItemStarterOrBound(item)) {
      this.cb.onBroadcastNotice([uid], 'warn', 'Starter or soulbound items cannot be wagered.');
      return;
    }

    const payload = toWagerPayload(item);
    if (uid === match.challengerUid) {
      match.challengerWager = payload;
    } else {
      match.targetWager = payload;
    }
    // Reset both confirmations whenever either wager changes (anti-scam protection)
    match.challengerConfirmed = false;
    match.targetConfirmed = false;
    this.emitSessionUpdate(match);
  }

  public confirmWager(uid: string, matchId: string, confirmed: boolean): void {
    const match = this.matches.get(matchId);
    if (!match || match.phase !== 'wagering') return;
    if (uid !== match.challengerUid && uid !== match.targetUid) return;

    if (confirmed && (!match.challengerWager || !match.targetWager)) {
      this.cb.onBroadcastNotice([uid], 'warn', 'Both players must select an eligible item first.');
      return;
    }

    if (uid === match.challengerUid) {
      match.challengerConfirmed = confirmed;
    } else {
      match.targetConfirmed = confirmed;
    }

    if (match.challengerConfirmed && match.targetConfirmed) {
      this.lockAndStartArena(match);
    } else {
      this.emitSessionUpdate(match);
    }
  }

  public cancelPreMatch(uid: string, matchId: string): void {
    const match = this.matches.get(matchId);
    if (!match) return;
    if (uid !== match.challengerUid && uid !== match.targetUid) return;
    if (match.phase !== 'invited' && match.phase !== 'wagering') {
      this.cb.onBroadcastNotice([uid], 'warn', 'Cannot cancel after items are locked in the Sky Arena.');
      return;
    }
    const otherUid = uid === match.challengerUid ? match.targetUid : match.challengerUid;
    const actor = this.cb.getPlayer(uid);
    this.cb.onBroadcastNotice(
      [otherUid],
      'info',
      `${actor?.username ?? 'Opponent'} cancelled the PvP wager.`
    );
    this.destroyMatch(match);
  }

  private lockAndStartArena(match: InternalPvpMatch): void {
    const pA = this.cb.getPlayer(match.challengerUid);
    const pB = this.cb.getPlayer(match.targetUid);
    if (!pA || !pB || !pA.online || !pB.online || !match.challengerWager || !match.targetWager) {
      this.destroyMatch(match);
      return;
    }

    const itemA = pA.inventory.get(match.challengerWager.id);
    const itemB = pB.inventory.get(match.targetWager.id);
    if (
      !itemA ||
      !itemB ||
      pA.equippedItemIds.has(itemA.id) ||
      pB.equippedItemIds.has(itemB.id) ||
      isItemStarterOrBound(itemA) ||
      isItemStarterOrBound(itemB) ||
      this.lockedItems.has(itemA.id) ||
      this.lockedItems.has(itemB.id)
    ) {
      this.cb.onBroadcastNotice(
        [match.challengerUid, match.targetUid],
        'error',
        'Wager validation failed — items unlocked and match cancelled.'
      );
      this.destroyMatch(match);
      return;
    }

    // Atomic server-side item lock
    this.lockedItems.set(itemA.id, { ownerUid: pA.uid, matchId: match.matchId });
    this.lockedItems.set(itemB.id, { ownerUid: pB.uid, matchId: match.matchId });
    this.emitLockedItems(pA.uid);
    this.emitLockedItems(pB.uid);

    // Build normalized Sky Arena combatants (both use their weapons/classes with fair PvP HP scaling)
    const makeCombatant = (p: ServerPlayerRecord, side: -1 | 1): InternalCombatant => {
      const normalizedMaxHp = Math.max(900, Math.min(2400, Math.round(900 + p.hp * 0.45)));
      return {
        uid: p.uid,
        username: p.username,
        servantClass: p.servantClass,
        element: p.element,
        x: side * PVP_ARENA_SPAWN_OFFSET,
        y: 0,
        z: 0,
        rotY: side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        vx: 0,
        vz: 0,
        hp: normalizedMaxHp,
        maxHp: normalizedMaxHp,
        stamina: 100,
        maxStamina: 100,
        energy: 25,
        isDashing: false,
        animState: 'idle',
        disconnectedAt: null,
        nearEdge: false,
        atkPower: Math.max(45, Math.min(220, Math.round(52 + p.atk * 0.32))),
        defRating: Math.max(10, Math.min(140, Math.round(p.def * 0.5))),
        critRate: Math.max(0.05, Math.min(0.55, p.critRate)),
        attackCd: 0,
        skillCd: 0,
        dashCd: 0,
        dashTimer: 0,
        invulnTimer: 0,
        lastMoveAt: Date.now(),
      };
    };

    match.combatants = {
      [pA.uid]: makeCombatant(pA, -1),
      [pB.uid]: makeCombatant(pB, 1),
    };
    match.phase = 'countdown';
    match.countdownRemaining = PVP_COUNTDOWN_SEC;
    match.startedAt = Date.now();

    this.cb.onPlayerPvpStateChanged(pA.uid, true);
    this.cb.onPlayerPvpStateChanged(pB.uid, true);
    this.emitSessionUpdate(match);
  }

  public handleArenaMove(
    uid: string,
    matchId: string,
    x: number,
    z: number,
    rotY: number,
    speed: number,
    isDashing: boolean,
    animState: PlayerAnimState
  ): void {
    const match = this.matches.get(matchId);
    if (!match || match.phase !== 'fighting') return;
    const c = match.combatants[uid];
    if (!c || c.disconnectedAt !== null) return;

    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(rotY)) return;

    const now = Date.now();
    const dt = Math.max(0.016, Math.min(0.25, (now - c.lastMoveAt) / 1000));
    c.lastMoveAt = now;

    // Server-authoritative speed cap validation (prevents speedhacks / teleportation)
    const maxAllowedStep = (isDashing || c.dashTimer > 0 ? 32 : 17.5) * dt + 1.1;
    const dx = x - c.x;
    const dz = z - c.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxAllowedStep && dist > 0.001) {
      const scale = maxAllowedStep / dist;
      c.x += dx * scale;
      c.z += dz * scale;
    } else {
      c.x = x;
      c.z = z;
    }

    c.rotY = rotY;
    c.isDashing = isDashing || c.dashTimer > 0;
    c.animState = animState;
    c.nearEdge =
      Math.abs(c.x) >= PVP_ARENA_WARNING_DIST || Math.abs(c.z) >= PVP_ARENA_WARNING_DIST;

    this.checkKnockoutBoundary(match);
  }

  public handleArenaAction(
    uid: string,
    matchId: string,
    kind: 'attack' | 'skill' | 'burst' | 'dash',
    facingX: number,
    facingZ: number,
    chainIdx = 0
  ): void {
    const match = this.matches.get(matchId);
    // Strict SAFE ZONE & phase check: never allow combat outside 'fighting'
    if (!match || match.phase !== 'fighting') {
      this.cb.onBroadcastNotice([uid], 'warn', 'PvP combat is only permitted inside an active Arena match.');
      return;
    }

    const attacker = match.combatants[uid];
    const targetUid = uid === match.challengerUid ? match.targetUid : match.challengerUid;
    const defender = match.combatants[targetUid];
    if (!attacker || !defender || attacker.disconnectedAt !== null) return;

    const flen = Math.hypot(facingX, facingZ) || 1;
    const fx = facingX / flen;
    const fz = facingZ / flen;
    attacker.rotY = Math.atan2(fx, fz);

    if (kind === 'dash') {
      if (attacker.dashCd > 0 || attacker.stamina < 16) return;
      attacker.stamina = Math.max(0, attacker.stamina - 22);
      attacker.dashCd = 0.7;
      attacker.dashTimer = 0.24;
      attacker.invulnTimer = 0.28;
      attacker.vx += fx * 15;
      attacker.vz += fz * 15;
      attacker.animState = 'dash';
      this.emitCombatEvent(match, {
        matchId,
        attackerUid: uid,
        targetUid,
        kind: 'dash',
        damage: 0,
        knockbackX: 0,
        knockbackZ: 0,
        targetHp: defender.hp,
        hit: false,
        crit: false,
        x: attacker.x,
        z: attacker.z,
      });
      return;
    }

    const rangeProfile = CLASS_PVP_RANGE[attacker.servantClass] ?? CLASS_PVP_RANGE.saber;
    let range = rangeProfile.attack;
    let dmgMult = 1.0 + Math.min(3, Math.max(0, chainIdx)) * 0.12;
    let baseKnock = 11.5;
    let minDot = 0.22;

    if (kind === 'attack') {
      if (attacker.attackCd > 0 || attacker.stamina < 6) return;
      attacker.attackCd = 0.34;
      attacker.stamina = Math.max(0, attacker.stamina - 8);
      attacker.animState = 'attack';
    } else if (kind === 'skill') {
      if (attacker.skillCd > 0) return;
      attacker.skillCd = 4.2;
      range = rangeProfile.skill;
      dmgMult = 1.68;
      baseKnock = 19.5;
      minDot = -0.15;
      attacker.animState = 'skill';
    } else if (kind === 'burst') {
      if (attacker.energy < 100) return;
      attacker.energy = 0;
      range = rangeProfile.burst;
      dmgMult = 2.45;
      baseKnock = 28.0;
      minDot = -1.0; // Radial AoE burst
      attacker.animState = 'burst';
    }

    const dx = defender.x - attacker.x;
    const dz = defender.z - attacker.z;
    const dist = Math.hypot(dx, dz);
    const dirX = dist > 0.001 ? dx / dist : fx;
    const dirZ = dist > 0.001 ? dz / dist : fz;
    const dot = dirX * fx + dirZ * fz;

    const hit = dist <= range && dot >= minDot && defender.invulnTimer <= 0;
    let damage = 0;
    let crit = false;
    let kbX = 0;
    let kbZ = 0;

    if (hit) {
      crit = Math.random() < attacker.critRate;
      const mitigation = 100 / (100 + defender.defRating * 0.65);
      damage = Math.max(
        14,
        Math.round(attacker.atkPower * dmgMult * mitigation * (crit ? 1.48 : 1.0))
      );
      defender.hp = Math.max(0, defender.hp - damage);
      defender.animState = 'hit';

      // Knockback scales up as defender HP drops (super satisfying ring-out mechanics!)
      const missingHpRatio = 1 - defender.hp / Math.max(1, defender.maxHp);
      const knockStrength = baseKnock * (1 + missingHpRatio * 1.15);
      kbX = dirX * knockStrength;
      kbZ = dirZ * knockStrength;
      defender.vx += kbX;
      defender.vz += kbZ;

      attacker.energy = Math.min(100, attacker.energy + (kind === 'attack' ? 14 : 24));
      defender.energy = Math.min(100, defender.energy + 8);
    }

    this.emitCombatEvent(match, {
      matchId,
      attackerUid: uid,
      targetUid,
      kind,
      damage,
      knockbackX: kbX,
      knockbackZ: kbZ,
      targetHp: defender.hp,
      hit,
      crit,
      x: hit ? defender.x : attacker.x + fx * Math.min(range, 3),
      z: hit ? defender.z : attacker.z + fz * Math.min(range, 3),
    });

    if (hit && defender.hp <= 0) {
      this.finishMatch(match, uid, targetUid, 'knockout_hp');
    }
  }

  public handlePlayerDisconnect(uid: string): void {
    const match = this.getMatchForUser(uid);
    if (!match) return;

    if (match.phase === 'invited' || match.phase === 'wagering') {
      const otherUid = uid === match.challengerUid ? match.targetUid : match.challengerUid;
      this.cb.onBroadcastNotice(
        [otherUid],
        'warn',
        'Opponent disconnected before match start — wager cancelled and items unlocked.'
      );
      this.destroyMatch(match);
      return;
    }

    if (match.phase === 'countdown' || match.phase === 'fighting') {
      const c = match.combatants[uid];
      if (c) c.disconnectedAt = Date.now();
      match.phase = 'paused_disconnect';
      match.disconnectedUid = uid;
      match.pauseRemaining = PVP_RECONNECT_GRACE_MS / 1000;
      const otherUid = uid === match.challengerUid ? match.targetUid : match.challengerUid;
      this.cb.onBroadcastNotice(
        [otherUid],
        'warn',
        'Opponent disconnected. Match paused for 30s reconnection grace period.'
      );
      this.emitSessionUpdate(match);
    }
  }

  public handlePlayerReconnect(uid: string): void {
    const match = this.getMatchForUser(uid);
    if (!match) return;
    if (match.phase === 'paused_disconnect' && match.disconnectedUid === uid) {
      const c = match.combatants[uid];
      if (c) c.disconnectedAt = null;
      match.disconnectedUid = null;
      match.pauseRemaining = 0;
      match.phase = 'countdown';
      match.countdownRemaining = 2;
      this.cb.onBroadcastNotice(
        [match.challengerUid, match.targetUid],
        'info',
        'Player reconnected! Resuming Sky Arena match...'
      );
      this.emitSessionUpdate(match);
    }
  }

  public tick(dt: number): void {
    const now = Date.now();
    for (const match of Array.from(this.matches.values())) {
      if (match.phase === 'invited' || match.phase === 'wagering') {
        if (now >= match.expiresAt) {
          this.cb.onBroadcastNotice(
            [match.challengerUid, match.targetUid],
            'info',
            match.phase === 'invited'
              ? 'PvP challenge expired after 30 seconds.'
              : 'Wager window expired — cancelled safely.'
          );
          this.destroyMatch(match);
        }
        continue;
      }

      if (match.phase === 'paused_disconnect') {
        match.pauseRemaining = Math.max(0, match.pauseRemaining - dt);
        this.emitArenaTick(match);
        if (match.pauseRemaining <= 0 && match.disconnectedUid) {
          const loserUid = match.disconnectedUid;
          const winnerUid =
            loserUid === match.challengerUid ? match.targetUid : match.challengerUid;
          this.finishMatch(match, winnerUid, loserUid, 'forfeit_disconnect');
        }
        continue;
      }

      if (match.phase === 'countdown') {
        match.countdownRemaining = Math.max(0, match.countdownRemaining - dt);
        if (match.countdownRemaining <= 0) {
          match.phase = 'fighting';
          this.emitSessionUpdate(match);
        }
        this.emitArenaTick(match);
        continue;
      }

      if (match.phase === 'fighting') {
        for (const c of Object.values(match.combatants)) {
          c.attackCd = Math.max(0, c.attackCd - dt);
          c.skillCd = Math.max(0, c.skillCd - dt);
          c.dashCd = Math.max(0, c.dashCd - dt);
          c.dashTimer = Math.max(0, c.dashTimer - dt);
          c.invulnTimer = Math.max(0, c.invulnTimer - dt);
          c.stamina = Math.min(c.maxStamina, c.stamina + 24 * dt);

          // Step knockback velocity & friction
          if (Math.hypot(c.vx, c.vz) > 0.08) {
            c.x += c.vx * dt;
            c.z += c.vz * dt;
            const damping = Math.exp(-5.4 * dt);
            c.vx *= damping;
            c.vz *= damping;
          } else {
            c.vx = 0;
            c.vz = 0;
          }

          c.nearEdge =
            Math.abs(c.x) >= PVP_ARENA_WARNING_DIST || Math.abs(c.z) >= PVP_ARENA_WARNING_DIST;
        }

        if (!this.checkKnockoutBoundary(match)) {
          this.emitArenaTick(match);
        }
      }
    }
  }

  private checkKnockoutBoundary(match: InternalPvpMatch): boolean {
    if (match.phase !== 'fighting') return false;
    const cA = match.combatants[match.challengerUid];
    const cB = match.combatants[match.targetUid];
    if (!cA || !cB) return false;

    const aOut =
      Math.abs(cA.x) > PVP_ARENA_KNOCKOUT_LIMIT || Math.abs(cA.z) > PVP_ARENA_KNOCKOUT_LIMIT;
    const bOut =
      Math.abs(cB.x) > PVP_ARENA_KNOCKOUT_LIMIT || Math.abs(cB.z) > PVP_ARENA_KNOCKOUT_LIMIT;

    if (aOut && !bOut) {
      this.finishMatch(match, match.targetUid, match.challengerUid, 'knockout_boundary');
      return true;
    }
    if (bOut && !aOut) {
      this.finishMatch(match, match.challengerUid, match.targetUid, 'knockout_boundary');
      return true;
    }
    if (aOut && bOut) {
      // Tie-break by higher remaining HP
      const winner = cA.hp >= cB.hp ? match.challengerUid : match.targetUid;
      const loser = winner === match.challengerUid ? match.targetUid : match.challengerUid;
      this.finishMatch(match, winner, loser, 'knockout_boundary');
      return true;
    }
    return false;
  }

  private finishMatch(
    match: InternalPvpMatch,
    winnerUid: string,
    loserUid: string,
    reason: PvpMatchResult['reason']
  ): void {
    if (match.phase === 'finished') return;
    match.phase = 'finished';

    const winner = this.cb.getPlayer(winnerUid);
    const loser = this.cb.getPlayer(loserUid);

    const challengerItem = match.challengerWager;
    const targetItem = match.targetWager;
    const loserWager = loserUid === match.challengerUid ? challengerItem : targetItem;
    const winnerWager = winnerUid === match.challengerUid ? challengerItem : targetItem;

    // Atomic server-side wager transfer: winner keeps own item AND takes loser's wagered item
    const wonItems: WagerItemPayload[] = [];
    if (winnerWager) wonItems.push(winnerWager);
    if (loserWager) {
      wonItems.push(loserWager);
      if (loser) {
        loser.inventory.delete(loserWager.id);
      }
      if (winner) {
        winner.inventory.set(loserWager.id, loserWager.rawItem as Weapon | Artifact);
      }
    }

    // Unlock both items immediately after atomic transfer
    if (challengerItem) this.lockedItems.delete(challengerItem.id);
    if (targetItem) this.lockedItems.delete(targetItem.id);
    this.emitLockedItems(match.challengerUid);
    this.emitLockedItems(match.targetUid);

    // ELO-based rating update
    const wRating = winner?.pvpRating ?? 400;
    const lRating = loser?.pvpRating ?? 400;
    const expectedW = 1 / (1 + Math.pow(10, (lRating - wRating) / 400));
    const winnerDelta = Math.max(12, Math.round(36 * (1 - expectedW)));
    const loserDelta = -Math.max(8, Math.round(28 * (1 - expectedW)));

    const winnerNewRating = Math.max(0, wRating + winnerDelta);
    const loserNewRating = Math.max(0, lRating + loserDelta);
    if (winner) {
      winner.pvpRating = winnerNewRating;
      winner.pvpWins += 1;
    }
    if (loser) {
      loser.pvpRating = loserNewRating;
      loser.pvpLosses += 1;
    }

    const durationSec = Math.max(
      1,
      Math.round((Date.now() - (match.startedAt ?? match.createdAt)) / 1000)
    );

    const result: PvpMatchResult = {
      matchId: match.matchId,
      winnerUid,
      winnerName: winner?.username ?? (winnerUid === match.challengerUid ? match.challengerName : match.targetName),
      loserUid,
      loserName: loser?.username ?? (loserUid === match.challengerUid ? match.challengerName : match.targetName),
      reason,
      durationSec,
      wonItems,
      lostItemId: loserWager?.id ?? null,
      winnerNewRating,
      loserNewRating,
      winnerDelta,
      loserDelta,
      timestamp: Date.now(),
    };

    this.cb.sendToUser(match.challengerUid, { type: 'pvp_match_result', result });
    this.cb.sendToUser(match.targetUid, { type: 'pvp_match_result', result });

    this.cleanupMatchRecords(match);
  }

  private destroyMatch(match: InternalPvpMatch): void {
    if (match.challengerWager) this.lockedItems.delete(match.challengerWager.id);
    if (match.targetWager) this.lockedItems.delete(match.targetWager.id);
    this.emitLockedItems(match.challengerUid);
    this.emitLockedItems(match.targetUid);
    this.cleanupMatchRecords(match);
  }

  private cleanupMatchRecords(match: InternalPvpMatch): void {
    this.matches.delete(match.matchId);
    this.userToMatch.delete(match.challengerUid);
    this.userToMatch.delete(match.targetUid);
    this.cb.onPlayerPvpStateChanged(match.challengerUid, false);
    this.cb.onPlayerPvpStateChanged(match.targetUid, false);
    this.cb.sendToUser(match.challengerUid, { type: 'pvp_session_update', session: null });
    this.cb.sendToUser(match.targetUid, { type: 'pvp_session_update', session: null });
  }

  private emitLockedItems(uid: string): void {
    this.cb.sendToUser(uid, {
      type: 'locked_items_update',
      lockedItemIds: this.getLockedItemIdsForUser(uid),
    });
  }

  private emitSessionUpdate(match: InternalPvpMatch): void {
    const session = this.serializeSession(match);
    this.cb.sendToUser(match.challengerUid, { type: 'pvp_session_update', session });
    this.cb.sendToUser(match.targetUid, { type: 'pvp_session_update', session });
  }

  private emitArenaTick(match: InternalPvpMatch): void {
    const combatants: Record<string, PvpCombatantState> = {};
    for (const [uid, c] of Object.entries(match.combatants)) {
      combatants[uid] = this.stripCombatant(c);
    }
    const payload = {
      type: 'pvp_arena_tick',
      matchId: match.matchId,
      phase: match.phase,
      countdownRemaining: Number(match.countdownRemaining.toFixed(2)),
      pauseRemaining: Number(match.pauseRemaining.toFixed(1)),
      disconnectedUid: match.disconnectedUid,
      combatants,
    };
    this.cb.sendToUser(match.challengerUid, payload);
    this.cb.sendToUser(match.targetUid, payload);
  }

  private emitCombatEvent(match: InternalPvpMatch, event: PvpCombatEvent): void {
    const msg = { type: 'pvp_combat_event', event };
    this.cb.sendToUser(match.challengerUid, msg);
    this.cb.sendToUser(match.targetUid, msg);
  }

  private stripCombatant(c: InternalCombatant): PvpCombatantState {
    return {
      uid: c.uid,
      username: c.username,
      servantClass: c.servantClass,
      element: c.element,
      x: Number(c.x.toFixed(2)),
      y: c.y,
      z: Number(c.z.toFixed(2)),
      rotY: Number(c.rotY.toFixed(3)),
      vx: Number(c.vx.toFixed(2)),
      vz: Number(c.vz.toFixed(2)),
      hp: Math.round(c.hp),
      maxHp: Math.round(c.maxHp),
      stamina: Math.round(c.stamina),
      maxStamina: Math.round(c.maxStamina),
      energy: Math.round(c.energy),
      isDashing: c.isDashing,
      animState: c.animState,
      disconnectedAt: c.disconnectedAt,
      nearEdge: c.nearEdge,
    };
  }

  private serializeSession(match: InternalPvpMatch): PvpSessionState {
    const valA = match.challengerWager ? computeItemEstimatedValue(match.challengerWager.rawItem) : 0;
    const valB = match.targetWager ? computeItemEstimatedValue(match.targetWager.rawItem) : 0;
    const disparity =
      valA > 0 && valB > 0 ? Math.max(valA, valB) / Math.max(1, Math.min(valA, valB)) : 1;

    const combatants: Record<string, PvpCombatantState> = {};
    for (const [uid, c] of Object.entries(match.combatants)) {
      combatants[uid] = this.stripCombatant(c);
    }

    return {
      matchId: match.matchId,
      phase: match.phase,
      challengerUid: match.challengerUid,
      challengerName: match.challengerName,
      targetUid: match.targetUid,
      targetName: match.targetName,
      createdAt: match.createdAt,
      expiresAt: match.expiresAt,
      challengerWager: match.challengerWager,
      targetWager: match.targetWager,
      challengerConfirmed: match.challengerConfirmed,
      targetConfirmed: match.targetConfirmed,
      valueDisparityRatio: Number(disparity.toFixed(2)),
      countdownRemaining: Number(match.countdownRemaining.toFixed(2)),
      pauseRemaining: Number(match.pauseRemaining.toFixed(1)),
      disconnectedUid: match.disconnectedUid,
      combatants,
    };
  }
}
