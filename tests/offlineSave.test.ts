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
  LEGACY_SAVE_STRING_PREFIX,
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

test('compressed APO2 save string shrinks size dramatically and round-trips all gameplay state while omitting local audio/graphics', async () => {
  const base = createDefaultOfflineSaveState('android-hw-device-1234');
  base.rpg.masteryRank = 14;
  base.rpg.charLevel = 12;
  base.rpg.fountainStatueLevel = 6;
  base.rpg.unlockedSkills = ['m1', 'm2', 'r1'];
  base.rpg.apoShards = 777;
  base.rpg.radiantShards = 42;
  base.rpg.bankedExp = 15200;
  base.rpg.unlockedRunes = ['r_pyro_flare', 'r_hydro_tide', 'r_electro_arc'];
  base.rpg.weapons[0] = { ...base.rpg.weapons[0], level: 18, awakeningRank: 3 };
  base.rpg.artifacts[0] = { ...base.rpg.artifacts[0], level: 8, reforgeCount: 2 };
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
  assert.ok(encoded.startsWith(SAVE_STRING_PREFIX), 'Encoded string must start with APO2-');
  const uncompressedJsonLen = JSON.stringify(base).length;
  assert.ok(
    encoded.length < uncompressedJsonLen * 0.35,
    `Expected APO2 string (${encoded.length} chars) to be <35% of raw JSON (${uncompressedJsonLen} chars)`
  );

  const decoded = await decodeSaveString(encoded);
  assert.equal(decoded.migratedFromVersion, undefined);
  assert.equal(decoded.state.saveVersion, SAVE_VERSION);
  assert.equal(decoded.state.deviceId, 'android-hw-device-1234');
  assert.equal(decoded.state.rpg.apoShards, 777);
  assert.equal(decoded.state.rpg.radiantShards, 42);
  assert.equal(decoded.state.rpg.masteryRank, 14);
  assert.equal(decoded.state.rpg.charLevel, 12);
  assert.equal(decoded.state.rpg.fountainStatueLevel, 6);
  assert.equal(decoded.state.rpg.weapons[0].level, 18);
  assert.equal(decoded.state.rpg.weapons[0].awakeningRank, 3);
  assert.equal(decoded.state.rpg.artifacts[0].level, 8);
  assert.equal(decoded.state.rpg.artifacts[0].reforgeCount, 2);
  assert.deepEqual(decoded.state.rpg.unlockedSkills, ['m1', 'm2', 'r1']);
  assert.deepEqual(decoded.state.unlockedServants, ['saber', 'archer', 'lancer', 'caster']);
  assert.equal(decoded.state.selectedServantClass, 'caster');
  assert.equal(decoded.state.selectedElement, 'electro');
  assert.equal(decoded.state.bestWave, 18);
  assert.equal(decoded.state.currentWave, 15);
  assert.equal(decoded.state.rpg.currentWave, 15);
  assert.deepEqual(decoded.state.defeatedBosses, { wave_5_boss: 3, wave_10_boss: 2, wave_15_boss: 1 });
  // Local device preferences are omitted from APO2- so clean decode falls back to defaults
  assert.equal(decoded.state.audioSettings.sfxVolume, 1);
  assert.equal(decoded.state.audioSettings.isMusicMuted, false);
  assert.equal(decoded.state.graphicsSettings.qualityTier, 'high');
  assert.equal(decoded.state.graphicsSettings.reducedMotion, false);
});

test('decodeSaveString remains backwards compatible with legacy APO1- save strings', async () => {
  const base = createDefaultOfflineSaveState('legacy-v1-device');
  base.bestWave = 14;
  base.rpg.apoShards = 555;

  const subtle = globalThis.crypto.subtle;
  const enc = new TextEncoder();
  const keyMat = await subtle.importKey(
    'raw',
    enc.encode('APO-KALYPSE::KIDAPAWAN-PLAZA::OFFLINE-RECOVERY::V1'),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const aesKey = await subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode('APO-KALYPSE-PBKDF2-SALT-V1'),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc.encode(JSON.stringify(base))));
  const body = new Uint8Array(1 + iv.length + ct.length);
  body[0] = 1;
  body.set(iv, 1);
  body.set(ct, 1 + iv.length);
  const checksum = new Uint8Array(await subtle.digest('SHA-256', body));
  const packet = new Uint8Array(body.length + checksum.length);
  packet.set(body, 0);
  packet.set(checksum, body.length);
  const b64 = Buffer.from(packet).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const legacyToken = `${LEGACY_SAVE_STRING_PREFIX}${b64}`;

  const decoded = await decodeSaveString(legacyToken);
  assert.equal(decoded.state.deviceId, 'legacy-v1-device');
  assert.equal(decoded.state.bestWave, 14);
  assert.equal(decoded.state.rpg.apoShards, 555);
});

test('decodeSaveString extracts APO2 token from formatted .txt backup file', async () => {
  const base = createDefaultOfflineSaveState('device-txt-01');
  base.bestWave = 9;
  base.rpg.apoShards = 321;

  const encoded = await encodeSaveString(base);
  const txtFile = formatBackupFileContents(encoded, 'device-txt-01', base);
  const decoded = await decodeSaveString(txtFile);

  assert.equal(decoded.state.bestWave, 9);
  assert.equal(decoded.state.rpg.apoShards, 321);
});

test('tampered save string, invalid prefix, and truncated payload are rejected cleanly', async () => {
  const base = createDefaultOfflineSaveState('device-tamper-01');
  const encoded = await encodeSaveString(base);

  // Flip a character in the middle of the Base64URL payload
  const idx = SAVE_STRING_PREFIX.length + 10;
  const replacement = encoded[idx] === 'A' ? 'B' : 'A';
  const tampered = encoded.slice(0, idx) + replacement + encoded.slice(idx + 1);

  await assert.rejects(() => decodeSaveString(tampered), /Checksum verification failed|AES-GCM/i);
  await assert.rejects(() => decodeSaveString('INVALID-12345'), /Invalid save string format/i);
  await assert.rejects(() => decodeSaveString('APO2-abc'), /truncated or corrupted/i);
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

  // Overwrite local stores with an empty fresh state that has custom local audio/graphics settings
  const emptyState = createDefaultOfflineSaveState('fresh-install-device');
  emptyState.audioSettings = { sfxVolume: 0.25, musicVolume: 0.5, isMuted: true, isMusicMuted: false };
  emptyState.graphicsSettings = {
    qualityTier: 'low',
    shakeStrength: 0.2,
    reducedMotion: true,
    bloomStrength: 0.4,
    bloomRadius: 0.9,
    safeZoneThirdPerson: false,
  };
  await offlineSaveManager.saveNow(emptyState);

  const summary = await offlineSaveManager.restoreFromRecoveryInput(saveString);
  assert.equal(summary.restoredLevel, 16);
  assert.equal(summary.servantCount, 5);
  assert.equal(summary.bestWave, 25);
  assert.equal(summary.state.rpg.apoShards, 1234);
  // Local device audio & graphics preferences must be preserved on APO2 restore
  assert.equal(summary.state.audioSettings.sfxVolume, 0.25);
  assert.equal(summary.state.audioSettings.isMuted, true);
  assert.equal(summary.state.graphicsSettings.qualityTier, 'low');
  assert.equal(summary.state.graphicsSettings.reducedMotion, true);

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

test('offlineSaveManager skips idle redundant saves and refreshes deferred APO2 strings on demand', async () => {
  const ls = installMockLocalStorage();
  installMockIndexedDB();
  resetDeviceIdCacheForTests();
  await clearAllStores();

  const initRes = await offlineSaveManager.initialize();
  const initialSnapshot = offlineSaveManager.getSnapshot();
  const initialRecovery = initialSnapshot.recoveryString;
  assert.ok(initialRecovery.startsWith(SAVE_STRING_PREFIX));

  // Spy on localStorage.setItem counts
  let writeCount = 0;
  const origSetItem = ls.set.bind(ls);
  const origStorage = globalThis.localStorage;
  const trackedStorage: Storage = {
    get length() {
      return origStorage.length;
    },
    clear: () => origStorage.clear(),
    getItem: (k: string) => origStorage.getItem(k),
    key: (i: number) => origStorage.key(i),
    removeItem: (k: string) => origStorage.removeItem(k),
    setItem: (k: string, v: string) => {
      writeCount++;
      origSetItem(k, v);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: trackedStorage,
    configurable: true,
    writable: true,
  });

  try {
    // Calling scheduleAutoSave repeatedly with equivalent state (only timestamp differing) is a no-op
    const clonedSame: typeof initRes.state = structuredClone(initRes.state);
    clonedSame.lastUpdated = new Date(Date.now() + 60_000).toISOString();
    offlineSaveManager.scheduleAutoSave(clonedSame, 30);
    await new Promise((r) => setTimeout(r, 700));
    assert.equal(writeCount, 0, 'Unchanged state must not trigger localStorage writes');

    // Mutating gameplay state persists raw save without burning CPU on APO2 until requested
    const updatedState = structuredClone(initRes.state);
    updatedState.rpg.apoShards += 25;
    updatedState.bestWave = 99;
    offlineSaveManager.scheduleAutoSave(updatedState, 50);
    await new Promise((r) => setTimeout(r, 700));
    assert.ok(writeCount > 0, 'Changed state must persist raw save locally');
    assert.equal(
      offlineSaveManager.getSnapshot().recoveryString,
      initialRecovery,
      'Auto-save should defer heavy APO2 re-encoding during gameplay'
    );

    // Requesting live recovery string (as Settings -> Data Management does) encodes fresh APO2
    const refreshed = await offlineSaveManager.getLiveRecoveryString(updatedState);
    assert.notEqual(refreshed, initialRecovery);
    const decoded = await decodeSaveString(refreshed);
    assert.equal(decoded.state.bestWave, 99);
    assert.equal(decoded.state.rpg.apoShards, initRes.state.rpg.apoShards + 25);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      value: origStorage,
      configurable: true,
      writable: true,
    });
  }
});

test('offlineSaveManager.initialize with deferRecoveryEncoding skips blocking PBKDF2 on boot and still hydrates + encodes on demand', async () => {
  installMockLocalStorage();
  installMockIndexedDB();
  resetDeviceIdCacheForTests();
  await clearAllStores();

  const seeded = createDefaultOfflineSaveState('fast-boot-dev');
  seeded.bestWave = 17;
  seeded.rpg.apoShards = 640;
  await saveDual(seeded);

  const fastInit = await offlineSaveManager.initialize(undefined, {
    deferRecoveryEncoding: true,
  });
  assert.equal(fastInit.loadedFromStorage, true);
  assert.equal(fastInit.state.bestWave, 17);
  assert.equal(fastInit.state.rpg.apoShards, 640);
  assert.equal(fastInit.recoveryString, '');

  const onDemand = await offlineSaveManager.getLiveRecoveryString(fastInit.state);
  assert.ok(onDemand.startsWith(SAVE_STRING_PREFIX));
  const decoded = await decodeSaveString(onDemand);
  assert.equal(decoded.state.bestWave, 17);
  assert.equal(decoded.state.rpg.apoShards, 640);
});


