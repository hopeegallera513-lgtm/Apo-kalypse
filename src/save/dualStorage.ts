import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { OfflineSaveState, validateAndMigrateSave } from './saveTypes';

export const LOCAL_STORAGE_SAVE_KEY = 'apokalypse_save_v1';
export const LOCAL_STORAGE_BACKUP_KEY = 'apokalypse_save_v1_bak';
export const LOCAL_STORAGE_RECOVERY_STRING_KEY = 'apokalypse_recovery_string_v1';

const IDB_NAME = 'apokalypse_offline_db';
const IDB_VERSION = 1;
const IDB_STORE_NAME = 'saves';
const IDB_PRIMARY_KEY = 'primary_save';
const IDB_RECOVERY_KEY = 'recovery_string';

interface DualLoadResult {
  state: OfflineSaveState | null;
  source: 'localStorage' | 'localStorage_backup' | 'indexedDB' | 'none';
  recoveryString: string | null;
}

function getIndexedDbFactory(): IDBFactory | null {
  if (typeof globalThis === 'undefined') return null;
  return globalThis.indexedDB ?? null;
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;
let cachedDbFactory: IDBFactory | null = null;

function openSaveDb(): Promise<IDBDatabase | null> {
  const idb = getIndexedDbFactory();
  if (!idb) return Promise.resolve(null);
  if (cachedDbPromise && cachedDbFactory === idb) {
    return cachedDbPromise;
  }

  cachedDbFactory = idb;
  cachedDbPromise = new Promise((resolve) => {
    try {
      const request = idb.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          if (cachedDbFactory === idb) {
            cachedDbPromise = null;
          }
        };
        db.onversionchange = () => {
          db.close();
          if (cachedDbFactory === idb) {
            cachedDbPromise = null;
          }
        };
        resolve(db);
      };
      request.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
  return cachedDbPromise;
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openSaveDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
}

async function idbPutMany(entries: Array<[string, unknown]>): Promise<boolean> {
  const db = await openSaveDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      for (const [key, value] of entries) {
        store.put(value, key);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      cachedDbPromise = null;
      resolve(false);
    }
  });
}

async function idbClearAll(): Promise<boolean> {
  const db = await openSaveDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      cachedDbPromise = null;
      resolve(false);
    }
  });
}

function tryParseState(raw: unknown, fallbackDeviceId: string): OfflineSaveState | null {
  if (!raw) return null;
  try {
    return validateAndMigrateSave(raw, fallbackDeviceId).state;
  } catch {
    return null;
  }
}

function getTimestampMs(state: OfflineSaveState): number {
  const parsed = Date.parse(state.lastUpdated);
  if (!Number.isNaN(parsed)) return parsed;
  return state.rpg.updatedAtMs || 0;
}

/**
 * Synchronously writes the save to localStorage (with atomic backup rotation)
 * so abrupt tab/app termination never loses progress.
 */
export function writeLocalStorageSync(state: OfflineSaveState, recoveryString?: string): void {
  if (typeof globalThis.localStorage === 'undefined') return;
  try {
    const previous = globalThis.localStorage.getItem(LOCAL_STORAGE_SAVE_KEY);
    if (previous) {
      globalThis.localStorage.setItem(LOCAL_STORAGE_BACKUP_KEY, previous);
    }
    globalThis.localStorage.setItem(LOCAL_STORAGE_SAVE_KEY, JSON.stringify(state));
    if (recoveryString) {
      globalThis.localStorage.setItem(LOCAL_STORAGE_RECOVERY_STRING_KEY, recoveryString);
    }
  } catch {
    // Ignore quota / private mode errors; IndexedDB still provides redundancy
  }
}

/**
 * Dual-writes the save state and optional recovery string to both localStorage and IndexedDB.
 */
export async function saveDual(
  state: OfflineSaveState,
  recoveryString?: string,
  opts?: { skipLocalStorage?: boolean }
): Promise<void> {
  if (!opts?.skipLocalStorage) {
    writeLocalStorageSync(state, recoveryString);
  }

  const entries: Array<[string, unknown]> = [[IDB_PRIMARY_KEY, state]];
  if (recoveryString) {
    entries.push([IDB_RECOVERY_KEY, recoveryString]);
  }
  await idbPutMany(entries);
}

/**
 * Persists only the freshly generated APO1-... recovery string to both stores.
 */
export async function saveRecoveryStringDual(recoveryString: string): Promise<void> {
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      globalThis.localStorage.setItem(LOCAL_STORAGE_RECOVERY_STRING_KEY, recoveryString);
    } catch {
      // Ignore quota errors
    }
  }
  await idbPutMany([[IDB_RECOVERY_KEY, recoveryString]]);
}

/**
 * Atomically overwrites both localStorage (primary + backup + recovery key) and IndexedDB
 * when restoring from a Recovery Save String or backup file.
 */
export async function overwriteAllStores(
  state: OfflineSaveState,
  recoveryString: string
): Promise<void> {
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      const serialized = JSON.stringify(state);
      globalThis.localStorage.setItem(LOCAL_STORAGE_SAVE_KEY, serialized);
      globalThis.localStorage.setItem(LOCAL_STORAGE_BACKUP_KEY, serialized);
      globalThis.localStorage.setItem(LOCAL_STORAGE_RECOVERY_STRING_KEY, recoveryString);
    } catch {
      // Ignore quota errors
    }
  }
  await idbPutMany([
    [IDB_PRIMARY_KEY, state],
    [IDB_RECOVERY_KEY, recoveryString],
  ]);
}

/**
 * Loads the newest valid save across localStorage, localStorage backup, and IndexedDB,
 * and self-heals any missing or stale store.
 */
export async function loadDualSave(fallbackDeviceId = ''): Promise<DualLoadResult> {
  let lsPrimary: OfflineSaveState | null = null;
  let lsBackup: OfflineSaveState | null = null;
  let lsRecovery: string | null = null;

  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      lsPrimary = tryParseState(globalThis.localStorage.getItem(LOCAL_STORAGE_SAVE_KEY), fallbackDeviceId);
      lsBackup = tryParseState(globalThis.localStorage.getItem(LOCAL_STORAGE_BACKUP_KEY), fallbackDeviceId);
      lsRecovery = globalThis.localStorage.getItem(LOCAL_STORAGE_RECOVERY_STRING_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  const idbRaw = await idbGet<unknown>(IDB_PRIMARY_KEY);
  const idbState = tryParseState(idbRaw, fallbackDeviceId);
  const idbRecovery = await idbGet<string>(IDB_RECOVERY_KEY);

  const candidates: Array<{ state: OfflineSaveState; source: DualLoadResult['source'] }> = [];
  if (lsPrimary) candidates.push({ state: lsPrimary, source: 'localStorage' });
  if (lsBackup) candidates.push({ state: lsBackup, source: 'localStorage_backup' });
  if (idbState) candidates.push({ state: idbState, source: 'indexedDB' });

  if (candidates.length === 0) {
    return { state: null, source: 'none', recoveryString: lsRecovery ?? idbRecovery ?? null };
  }

  candidates.sort((a, b) => getTimestampMs(b.state) - getTimestampMs(a.state));
  const winner = candidates[0];
  const recoveryString = lsRecovery ?? idbRecovery ?? null;

  // Self-heal if one store was missing or behind the winning timestamp
  const winnerTs = getTimestampMs(winner.state);
  const needsLsSync = !lsPrimary || getTimestampMs(lsPrimary) < winnerTs;
  const needsIdbSync = !idbState || getTimestampMs(idbState) < winnerTs;
  if (needsLsSync || needsIdbSync) {
    await saveDual(winner.state, recoveryString ?? undefined);
  }

  return {
    state: winner.state,
    source: winner.source,
    recoveryString,
  };
}

/**
 * Clears all local save data from both localStorage and IndexedDB.
 */
export async function clearAllStores(): Promise<void> {
  if (typeof globalThis.localStorage !== 'undefined') {
    try {
      globalThis.localStorage.removeItem(LOCAL_STORAGE_SAVE_KEY);
      globalThis.localStorage.removeItem(LOCAL_STORAGE_BACKUP_KEY);
      globalThis.localStorage.removeItem(LOCAL_STORAGE_RECOVERY_STRING_KEY);
    } catch {
      // Ignore errors
    }
  }
  await idbClearAll();
}

/**
 * Registers background & pause lifecycle listeners across both web browsers
 * (`visibilitychange`, `pagehide`) and Capacitor native Android/iOS
 * (`appStateChange`, `pause`) so pending saves flush before the OS suspends the app.
 */
export function registerBackgroundSaveListeners(
  onFlush: (reason: string) => void | Promise<void>
): () => void {
  const cleanups: Array<() => void> = [];

  if (typeof document !== 'undefined') {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void onFlush('visibilitychange');
      }
    };
    const handleFreeze = () => {
      void onFlush('freeze');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('freeze', handleFreeze);
    cleanups.push(() => {
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('freeze', handleFreeze);
    });
  }

  if (typeof window !== 'undefined') {
    const handlePageHide = () => {
      void onFlush('pagehide');
    };
    const handleBeforeUnload = () => {
      void onFlush('beforeunload');
    };
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    cleanups.push(() => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    });
  }

  if (Capacitor.isNativePlatform()) {
    let active = true;
    const listenerHandles: Array<{ remove: () => Promise<void> }> = [];

    void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        void onFlush('capacitor_appStateChange');
      }
    }).then((handle) => {
      if (!active) {
        void handle.remove();
      } else {
        listenerHandles.push(handle);
      }
    }).catch(() => {});

    void CapacitorApp.addListener('pause', () => {
      void onFlush('capacitor_pause');
    }).then((handle) => {
      if (!active) {
        void handle.remove();
      } else {
        listenerHandles.push(handle);
      }
    }).catch(() => {});

    cleanups.push(() => {
      active = false;
      for (const h of listenerHandles) {
        void h.remove();
      }
    });
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}
