import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeSaveString,
  encodeSaveString,
  formatBackupFileContents,
  getDeviceId,
  resetDeviceIdCacheForTests,
} from '../src/save/cryptoRecovery';
import {
  LOCAL_STORAGE_BACKUP_KEY,
  LOCAL_STORAGE_RECOVERY_STRING_KEY,
  LOCAL_STORAGE_SAVE_KEY,
  clearAllStores,
  loadDualSave,
  overwriteAllStores,
  registerBackgroundSaveListeners,
  saveDual,
} from '../src/save/dualStorage';
import { offlineSaveManager } from '../src/save/saveManager';
import {
  SAVE_STRING_PREFIX,
  SAVE_VERSION,
  createDefaultOfflineSaveState,
  validateAndMigrateSave,
} from '../src/save/saveTypes';

// Minimal in-memory localStorage mock for Node test runtime
function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return store;
}

// Minimal in-memory IndexedDB mock for Node test runtime
function installMockIndexedDB() {
  const stores = new Map<string, Map<string, unknown>>();

  const mockFactory = {
    open(_name: string, _version?: number) {
      const req: Record<string, unknown> = {
        result: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };

      const db = {
        objectStoreNames: {
          contains: (storeName: string) => stores.has(storeName),
        },
        createObjectStore: (storeName: string) => {
          if (!stores.has(storeName)) stores.set(storeName, new Map());
          return {};
        },
        transaction: (storeName: string) => {
          if (!stores.has(storeName)) stores.set(storeName, new Map());
          const map = stores.get(storeName)!;
          const tx: Record<string, unknown> = {
            oncomplete: null,
            onerror: null,
            onabort: null,
            objectStore: () => ({
              get: (key: string) => {
                const getReq: Record<string, unknown> = { result: map.get(key), onsuccess: null, onerror: null };
                queueMicrotask(() => {
                  (getReq.onsuccess as (() => void) | null)?.();
                  (tx.oncomplete as (() => void) | null)?.();
                });
                return getReq;
              },
              put: (val: unknown, key: string) => {
                map.set(key, structuredClone(val));
                queueMicrotask(() => {
                  (tx.oncomplete as (() => void) | null)?.();
                });
                return {};
              },
              clear: () => {
                map.clear();
                queueMicrotask(() => {
                  (tx.oncomplete as (() => void) | null)?.();
                });
                return {};
              },
            }),
          };
          return tx;
        },
        close: () => {},
      };

      req.result = db;
      queueMicrotask(() => {
        (req.onupgradeneeded as (() => void) | null)?.();
        (req.onsuccess as (() => void) | null)?.();
      });
      return req;
    },
  };

  Object.defineProperty(globalThis, 'indexedDB', {
    value: mockFactory,
    configurable: true,
    writable: true,
  });

  return stores;
}

test('AES-GCM + SHA-256 APO1 save string round-trips complete Apo-kalypse player state', async () => {
  const base = createDefaultOfflineSaveState('android-hw-device-1234');
  base.rpg.masteryRank = 14;
  base.rpg.charLevel = 12;
  base.rpg.fountainStatueLevel = 6;
  base.rpg.unlockedSkills = ['m1', 'm2', 'r1'];
  base.rpg.apoShards = 777;
  base.rpg.radiantShards = 42;
  base.rpg.bankedExp = 15200;
  base.rpg.unlockedRunes = ['r_pyro_flare', 'r_hydro_tide', 'r_electro_arc'];
  base.unlockedServants = ['saber', 'archer', 'lancer', 'caster'];
  base.selectedServantClass = 'caster';
  base.selectedElement = 'electro';
  base.bestScore = 98500;
  base.bestWave = 18;
  base.currentWave = 15;
  base.rpg.currentWave = 15;
  base.defeatedBosses = { wave_5_boss: 3, wave_10_boss: 2, wave_15_boss: 1 };
  base.audioSettings = { sfxVolume: 0.65, musicVolume: 0.4, isMuted: false, isMusicMuted: true };
  base.graphicsSettings = {
    qualityTier: 'medium',
    shakeStrength: 0.5,
    reducedMotion: true,
    bloomStrength: 0.8,
    bloomRadius: 1.5,
  };

  const encoded = await encodeSaveString(base);
  assert.ok(encoded.startsWith(SAVE_STRING_PREFIX), 'Encoded string must start with APO1-');

  const decoded = await decodeSaveString(encoded);
  assert.equal(decoded.migratedFromVersion, undefined);
  assert.equal(decoded.state.saveVersion, SAVE_VERSION);
  assert.equal(decoded.state.deviceId, 'android-hw-device-1234');
  assert.equal(decoded.state.rpg.apoShards, 777);
  assert.equal(decoded.state.rpg.radiantShards, 42);
  assert.equal(decoded.state.rpg.masteryRank, 14);
  assert.equal(decoded.state.rpg.charLevel, 12);
  assert.equal(decoded.state.rpg.fountainStatueLevel, 6);
  assert.deepEqual(decoded.state.rpg.unlockedSkills, ['m1', 'm2', 'r1']);
  assert.deepEqual(decoded.state.unlockedServants, ['saber', 'archer', 'lancer', 'caster']);
  assert.equal(decoded.state.selectedServantClass, 'caster');
  assert.equal(decoded.state.selectedElement, 'electro');
  assert.equal(decoded.state.bestWave, 18);
  assert.equal(decoded.state.currentWave, 15);
  assert.equal(decoded.state.rpg.currentWave, 15);
  assert.deepEqual(decoded.state.defeatedBosses, { wave_5_boss: 3, wave_10_boss: 2, wave_15_boss: 1 });
  assert.equal(decoded.state.audioSettings.sfxVolume, 0.65);
  assert.equal(decoded.state.audioSettings.isMusicMuted, true);
  assert.equal(decoded.state.graphicsSettings.qualityTier, 'medium');
  assert.equal(decoded.state.graphicsSettings.reducedMotion, true);
});

test('decodeSaveString extracts APO1 token from formatted .txt backup file', async () => {
  const base = createDefaultOfflineSaveState('device-txt-01');
  base.bestWave = 9;
  base.rpg.apoShards = 321;

  const encoded = await encodeSaveString(base);
  const txtFile = formatBackupFileContents(encoded, 'device-txt-01', base);
  const decoded = await decodeSaveString(txtFile);

  assert.equal(decoded.state.bestWave, 9);
  assert.equal(decoded.state.rpg.apoShards, 321);
});

test('tampered save string, invalid prefix, and truncated payload are rejected by SHA-256 verification', async () => {
  const base = createDefaultOfflineSaveState('device-tamper-01');
  const encoded = await encodeSaveString(base);

  // Flip a character in the middle of the Base64URL payload
  const idx = SAVE_STRING_PREFIX.length + 10;
  const replacement = encoded[idx] === 'A' ? 'B' : 'A';
  const tampered = encoded.slice(0, idx) + replacement + encoded.slice(idx + 1);

  await assert.rejects(() => decodeSaveString(tampered), /Checksum verification failed|SHA-256/i);
  await assert.rejects(() => decodeSaveString('INVALID-12345'), /Invalid save string format/i);
  await assert.rejects(() => decodeSaveString('APO1-abc'), /truncated or corrupted/i);
});

test('saveVersion migration upgrades legacy v0 SavedProfile and rejects unsupported future versions', () => {
  const base = createDefaultOfflineSaveState('device-legacy');
  const legacyPayload = {
    version: 1,
    rpg: {
      ...base.rpg,
      apoShards: 450,
      highestWave: 11,
      masteryRank: 7,
    },
    bestScore: 34000,
    bestWave: 11,
    shakeStrength: 0.75,
    reducedMotion: true,
    bloomStrength: 0.5,
    bloomRadius: 1.2,
  };

  const migrated = validateAndMigrateSave(legacyPayload, 'migrated-device-id');
  assert.equal(migrated.migratedFromVersion, 0);
  assert.equal(migrated.state.saveVersion, SAVE_VERSION);
  assert.equal(migrated.state.deviceId, 'migrated-device-id');
  assert.equal(migrated.state.rpg.apoShards, 450);
  assert.equal(migrated.state.bestWave, 11);
  assert.equal(migrated.state.graphicsSettings.reducedMotion, true);
  assert.equal(migrated.state.unlockedServants.length, 7);

  assert.throws(
    () => validateAndMigrateSave({ ...base, saveVersion: SAVE_VERSION + 5 }),
    /Unsupported save version/i
  );
});

test('getDeviceId falls back to persistent localStorage UUID in web environments', async () => {
  installMockLocalStorage();
  resetDeviceIdCacheForTests();

  const first = await getDeviceId();
  assert.ok(first.length >= 16);

  resetDeviceIdCacheForTests();
  const second = await getDeviceId();
  assert.equal(second, first, 'Device ID must persist across reloads in localStorage');
});

test('dualStorage recovers newest record from IndexedDB when localStorage is wiped or corrupted', async () => {
  const ls = installMockLocalStorage();
  installMockIndexedDB();
  await clearAllStores();

  const state = createDefaultOfflineSaveState('dual-device-1');
  state.bestWave = 22;
  state.rpg.apoShards = 999;
  const recoveryStr = await encodeSaveString(state);

  await saveDual(state, recoveryStr);

  // Simulate localStorage corruption/wipe
  ls.set(LOCAL_STORAGE_SAVE_KEY, '{corrupt-json');
  ls.delete(LOCAL_STORAGE_BACKUP_KEY);
  ls.delete(LOCAL_STORAGE_RECOVERY_STRING_KEY);

  const loaded = await loadDualSave('dual-device-1');
  assert.equal(loaded.source, 'indexedDB');
  assert.equal(loaded.state?.bestWave, 22);
  assert.equal(loaded.state?.rpg.apoShards, 999);
  assert.equal(loaded.recoveryString, recoveryStr);
  // Self-healing must have restored localStorage too
  assert.ok(ls.get(LOCAL_STORAGE_SAVE_KEY)?.includes('"bestWave":22'));
});

test('offlineSaveManager.restoreFromRecoveryInput overwrites stores and returns accurate RestoredSummary', async () => {
  installMockLocalStorage();
  installMockIndexedDB();
  resetDeviceIdCacheForTests();
  await clearAllStores();

  await offlineSaveManager.initialize();

  const backupState = createDefaultOfflineSaveState('old-device-99');
  backupState.rpg.masteryRank = 16;
  backupState.rpg.apoShards = 1234;
  backupState.bestWave = 25;
  backupState.unlockedServants = ['saber', 'archer', 'lancer', 'rider', 'caster'];

  const saveString = await encodeSaveString(backupState);

  // Overwrite local stores with an empty fresh state first
  const emptyState = createDefaultOfflineSaveState('fresh-install-device');
  await overwriteAllStores(emptyState, await encodeSaveString(emptyState));

  const summary = await offlineSaveManager.restoreFromRecoveryInput(saveString);
  assert.equal(summary.restoredLevel, 16);
  assert.equal(summary.servantCount, 5);
  assert.equal(summary.bestWave, 25);
  assert.equal(summary.state.rpg.apoShards, 1234);

  const reloaded = await loadDualSave('fresh-install-device');
  assert.equal(reloaded.state?.bestWave, 25);
  assert.equal(reloaded.state?.rpg.apoShards, 1234);
});

test('registerBackgroundSaveListeners flushes saves on pagehide, beforeunload, freeze, and hidden visibilitychange', () => {
  const docListeners = new Map<string, Set<() => void>>();
  const winListeners = new Map<string, Set<() => void>>();
  let visibilityState = 'visible';

  const prevDoc = (globalThis as Record<string, unknown>).document;
  const prevWin = (globalThis as Record<string, unknown>).window;

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      get visibilityState() {
        return visibilityState;
      },
      addEventListener(type: string, fn: () => void) {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: () => void) {
        docListeners.get(type)?.delete(fn);
      },
    },
  });

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      addEventListener(type: string, fn: () => void) {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: () => void) {
        winListeners.get(type)?.delete(fn);
      },
    },
  });

  try {
    const reasons: string[] = [];
    const cleanup = registerBackgroundSaveListeners((reason) => {
      reasons.push(reason);
    });

    visibilityState = 'hidden';
    docListeners.get('visibilitychange')?.forEach((fn) => fn());
    docListeners.get('freeze')?.forEach((fn) => fn());
    winListeners.get('pagehide')?.forEach((fn) => fn());
    winListeners.get('beforeunload')?.forEach((fn) => fn());

    assert.deepEqual(reasons, ['visibilitychange', 'freeze', 'pagehide', 'beforeunload']);
    cleanup();
  } finally {
    Object.defineProperty(globalThis, 'document', { configurable: true, value: prevDoc });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWin });
  }
});
