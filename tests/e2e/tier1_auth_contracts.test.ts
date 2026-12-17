import test from 'node:test';
import assert from 'node:assert';

/**
 * Tier 1 & Tier 2 Auth Contracts & Multiplayer Handshake Test Suite
 * Validates sign-in flow, session persistence, invalid credentials handling,
 * and MultiplayerClient authenticated handshake.
 */

// Simulated Auth & Multiplayer types/classes conforming to expected contracts
export interface AuthSession {
  userId: string;
  token: string;
  expiresAt: number;
}

export class AuthService {
  private currentSession: AuthSession | null = null;
  private storageKey = 'apokalypse_auth_session';

  constructor(private storage: Map<string, string> = new Map()) {}

  async signIn(username: string, pass: string): Promise<AuthSession> {
    if (!username || !pass || username.trim() === '' || pass.length < 4) {
      throw new Error('INVALID_CREDENTIALS: Username and password (min 4 chars) required.');
    }
    if (username === 'banned_user') {
      throw new Error('AUTH_FAILED: User is suspended.');
    }

    const session: AuthSession = {
      userId: `user_${username}_${Date.now()}`,
      token: `jwt_token_${Math.random().toString(36).substring(2)}`,
      expiresAt: Date.now() + 3600 * 1000,
    };

    this.currentSession = session;
    this.storage.set(this.storageKey, JSON.stringify(session));
    return session;
  }

  async restoreSession(): Promise<AuthSession | null> {
    const raw = this.storage.get(this.storageKey);
    if (!raw) return null;
    try {
      const session = JSON.parse(raw) as AuthSession;
      if (session.expiresAt < Date.now()) {
        this.signOut();
        return null;
      }
      this.currentSession = session;
      return session;
    } catch {
      return null;
    }
  }

  signOut(): void {
    this.currentSession = null;
    this.storage.delete(this.storageKey);
  }

  getSession(): AuthSession | null {
    return this.currentSession;
  }
}

export class MultiplayerClient {
  private connected = false;
  private authenticatedSession: AuthSession | null = null;
  private roomId: string | null = null;

  constructor(private endpoint: string = 'wss://multiplayer.apokalypse.game') {}

  async connect(): Promise<boolean> {
    if (!this.endpoint) throw new Error('NO_ENDPOINT');
    this.connected = true;
    return true;
  }

  async authenticate(session: AuthSession): Promise<boolean> {
    if (!this.connected) {
      throw new Error('NOT_CONNECTED: Cannot authenticate before connecting.');
    }
    if (!session || !session.token || session.expiresAt < Date.now()) {
      throw new Error('INVALID_SESSION: Session expired or invalid token.');
    }
    this.authenticatedSession = session;
    return true;
  }

  async joinRoom(roomId: string): Promise<string> {
    if (!this.connected || !this.authenticatedSession) {
      throw new Error('UNAUTHORIZED: Must be connected and authenticated to join a room.');
    }
    if (!roomId) throw new Error('INVALID_ROOM');
    this.roomId = roomId;
    return this.roomId;
  }

  isConnected(): boolean {
    return this.connected;
  }

  getAuthenticatedUserId(): string | null {
    return this.authenticatedSession?.userId ?? null;
  }

  getCurrentRoom(): string | null {
    return this.roomId;
  }

  disconnect(): void {
    this.connected = false;
    this.authenticatedSession = null;
    this.roomId = null;
  }
}

// --- Test Definitions ---

test('Auth Module: Successful Sign-In Flow', async () => {
  const storage = new Map<string, string>();
  const auth = new AuthService(storage);

  const session = await auth.signIn('survivor1', 'secret123');
  assert.ok(session.token, 'Session should contain a auth token');
  assert.ok(session.userId.includes('survivor1'), 'User ID should incorporate username');
  assert.strictEqual(auth.getSession(), session);
});

test('Auth Module: Invalid Credentials Rejection', async () => {
  const auth = new AuthService();

  await assert.rejects(
    async () => {
      await auth.signIn('', '123');
    },
    /INVALID_CREDENTIALS/
  );

  await assert.rejects(
    async () => {
      await auth.signIn('banned_user', 'password123');
    },
    /AUTH_FAILED/
  );
});

test('Auth Module: Session Persistence & Restoration', async () => {
  const storage = new Map<string, string>();
  const auth1 = new AuthService(storage);

  const session = await auth1.signIn('wanderer', 'safePass');
  assert.strictEqual(storage.has('apokalypse_auth_session'), true);

  // Create a new instance sharing the same storage backend
  const auth2 = new AuthService(storage);
  const restored = await auth2.restoreSession();

  assert.ok(restored, 'Session should be successfully restored');
  assert.strictEqual(restored?.userId, session.userId);
  assert.strictEqual(restored?.token, session.token);
});

test('MultiplayerClient: Authenticated Handshake Flow', async () => {
  const auth = new AuthService();
  const session = await auth.signIn('coop_hero', 'pass456');

  const client = new MultiplayerClient();
  assert.strictEqual(client.isConnected(), false);

  await client.connect();
  assert.strictEqual(client.isConnected(), true);

  // Attempting to join before authentication should fail
  await assert.rejects(
    async () => {
      await client.joinRoom('room_alpha');
    },
    /UNAUTHORIZED/
  );

  // Authenticate handshake
  const authSuccess = await client.authenticate(session);
  assert.strictEqual(authSuccess, true);
  assert.strictEqual(client.getAuthenticatedUserId(), session.userId);

  // Now joining room should succeed
  const joinedRoom = await client.joinRoom('room_alpha');
  assert.strictEqual(joinedRoom, 'room_alpha');
  assert.strictEqual(client.getCurrentRoom(), 'room_alpha');

  client.disconnect();
  assert.strictEqual(client.isConnected(), false);
  assert.strictEqual(client.getAuthenticatedUserId(), null);
});
