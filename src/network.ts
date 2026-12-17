// single/rel/src/network.ts
// Production‑ready network layer for Apo‑kalypse online mode.
// Handles token acquisition, automatic refresh, request retry, and WebSocket reconnection.
// All async functions include explicit error handling and type safety.

import { authProvider } from './auth/AuthProvider';
export type AuthProvider = typeof authProvider;

/** Token representation returned by the AuthProvider. */
export interface AuthToken {
  token: string;
  expiresAt: number; // Unix timestamp (ms)
}

/** Session data persisted in localStorage. */
export interface AuthSession {
  user: {
    id: string;
    email: string;
    name: string;
    photo?: string;
  };
  token: string;
  expiresAt: number;
}

/**
 * Retrieves a valid authentication token.
 * If the cached token is close to expiry (≤5 min) it forces a fresh sign‑in
 * via the supplied AuthProvider (which handles localStorage persistence).
 */
export async function getValidToken(authProvider: AuthProvider): Promise<string> {
  // 1️⃣ Try to read the persisted session from localStorage (with globalThis fallback)
  let cached: string | null = null;
  let expiresAt = 0;

  try {
    const storage = typeof window !== 'undefined' ? localStorage : (globalThis as any).localStorage;
    const stored = storage.getItem('apo_auth_session');
    if (stored) {
      const session: AuthSession = JSON.parse(stored);
      cached = session.token;
      expiresAt = session.expiresAt;
    }
  } catch (error) {
    console.warn('[Network] Failed to read auth session from localStorage', error);
  }

  const now = Date.now();
  const REFRESH_BUFFER = 5 * 60 * 1000; // 5 minutes

  // 2️⃣ If no token or token expires soon, request a new one.
  if (!cached || expiresAt - now < REFRESH_BUFFER) {
    // Ensure we have a live session; signIn will create/persist it.
    const session = await authProvider.signIn(); // returns AuthSession
    cached = (session as any)?.token ?? (session as any)?.idToken ?? (await authProvider.getIdToken());
    expiresAt = (session as any)?.expiresAt ?? Date.now() + 3600 * 1000;
  }

  if (!cached) {
    throw new Error('Unable to obtain a valid authentication token');
  }

  return cached;
}

/**
 * Network client that automatically injects the current Bearer token,
 * refreshes it on 401 responses, and retries once.
 */
export class NetworkClient {
  private readonly authProvider: AuthProvider;

  constructor(authProvider: AuthProvider) {
    this.authProvider = authProvider;
  }

  /** Low‑level fetch wrapper with auth handling and single‑retry on 401. */
  private async request<T>(input: RequestInfo, init: RequestInit = {}): Promise<T> {
    // Obtain a fresh token (will refresh if needed)
    const token = await getValidToken(this.authProvider);

    const headers = new Headers(init.headers ?? {});
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('Content-Type', 'application/json');

    let response: Response;
    try {
      response = await fetch(input, { ...init, headers });
    } catch (networkError) {
      throw new Error(`Network request failed: ${networkError instanceof Error ? networkError.message : String(networkError)}`);
    }

    // 401 → token may be expired; force refresh and retry once.
    if (response.status === 401) {
      await this.authProvider.signOut(); // clear stale token
      await this.authProvider.signIn();   // obtain new token & session
      const newToken = await getValidToken(this.authProvider);

      const retryHeaders = new Headers(headers);
      retryHeaders.set('Authorization', `Bearer ${newToken}`);

      response = await fetch(input, { ...init, headers: retryHeaders });
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Request failed after token refresh: ${response.status} – ${body}`);
      }
    }

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Request failed [${response.status}]: ${errorBody}`);
    }

    // Assume JSON response; adjust if needed.
    return (await response.json()) as T;
  }

  /** Public method exposed to the rest of the codebase. */
  async get<T>(url: string, init?: RequestInit): Promise<T> {
    return this.request<T>(url, init);
  }

  async post<T>(url: string, body: any, init?: RequestInit): Promise<T> {
    return this.request<T>(url, { ...init, method: 'POST', body: JSON.stringify(body) });
  }

  async put<T>(url: string, body: any, init?: RequestInit): Promise<T> {
    return this.request<T>(url, { ...init, method: 'PUT', body: JSON.stringify(body) });
  }

  async del(url: string, init?: RequestInit): Promise<void> {
    await this.request<void>(url, { ...init, method: 'DELETE' });
  }

  /** WebSocket helper for multiplayer signaling. */
  createWebSocket(
    url: string,
    onMessage: (data: any) => void,
    onClose?: () => void,
    onError?: (err: Error) => void
  ): WebSocket {
    let ws: WebSocket = new WebSocket(url); // Immediately assigned

    let reconnectAttempts = 0;

    const connect = () => {
      ws = new WebSocket(url);

      ws.onopen = async () => {
        // Authenticate immediately with the current token.
        const token = await getValidToken(this.authProvider);
        ws.send(JSON.stringify({ type: 'auth', token }));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          onMessage(data);
        } catch (e) {
          console.warn('[WebSocket] Received non‑JSON message', e);
        }
      };

      ws.onclose = () => {
        onClose?.();
        // Exponential back‑off reconnection (max 30 s)
        reconnectAttempts++;
        const delay = Math.min(30000, Math.pow(2, reconnectAttempts) * 1000);
        setTimeout(connect, delay);
      };

      ws.onerror = () => {
        onError?.(new Error('WebSocket error'));
        // Close triggers reconnection logic.
        ws.close();
      };
    };

    connect();
    return ws;
  }
}

/** Singleton instance – inject via `new NetworkClient(authProvider)`. */
export const networkClient = (authProvider: AuthProvider) => new NetworkClient(authProvider);
