import {
  ExportBackupResult,
  decodeSaveString,
  encodeSaveString,
  exportBackupFile,
  getDeviceId,
} from './cryptoRecovery';
import {
  clearAllStores,
  loadDualSave,
  overwriteAllStores,
  registerBackgroundSaveListeners,
  saveDual,
  saveRecoveryStringDual,
  writeLocalStorageSync,
} from './dualStorage';
import {
  OfflineSaveState,
  RestoredSummary,
  SAVE_VERSION,
  buildRestoredSummary,
  createDefaultOfflineSaveState,
} from './saveTypes';

export interface RecoverySnapshot {
  deviceId: string;
  recoveryString: string;
  lastUpdated: string;
  saveVersion: number;
}

type RecoveryListener = (snapshot: RecoverySnapshot) => void;

class OfflineSaveManager {
  private deviceId = '';
  private latestState: OfflineSaveState | null = null;
  private latestRecoveryString = '';
  private lastScheduledFingerprint = '';
  private recoveryStringDirty = false;
  private listeners = new Set<RecoveryListener>();
  private idleHandle: number | null = null;
  private deferredSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private lifecycleCleanup: (() => void) | null = null;

  private cancelPendingScheduledSaves(): void {
    if (this.deferredSyncTimer) {
      clearTimeout(this.deferredSyncTimer);
      this.deferredSyncTimer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.idleHandle !== null) {
      const cancelIdle = (globalThis as unknown as { cancelIdleCallback?: (id: number) => void })
        .cancelIdleCallback;
      cancelIdle?.(this.idleHandle);
      this.idleHandle = null;
    }
  }

  public subscribe(listener: RecoveryListener): () => void {
    this.listeners.add(listener);
    if (this.deviceId || this.latestRecoveryString) {
      listener(this.getSnapshot());
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): RecoverySnapshot {
    return {
      deviceId: this.deviceId,
      recoveryString: this.latestRecoveryString,
      lastUpdated: this.latestState?.lastUpdated ?? new Date().toISOString(),
      saveVersion: this.latestState?.saveVersion ?? SAVE_VERSION,
    };
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // Never allow a UI subscriber error to break persistence
      }
    }
  }

  private computeFingerprint(state: OfflineSaveState): string {
    return JSON.stringify({
      ...state,
      version: 1,
      saveVersion: SAVE_VERSION,
      deviceId: state.deviceId || this.deviceId,
      lastUpdated: '',
      shakeStrength: state.graphicsSettings.shakeStrength,
      reducedMotion: state.graphicsSettings.reducedMotion,
      bloomStrength: state.graphicsSettings.bloomStrength,
      bloomRadius: state.graphicsSettings.bloomRadius,
      safeZoneThirdPerson: state.graphicsSettings.safeZoneThirdPerson ?? true,
    });
  }

  /**
   * Boots the offline save system: resolves persistent Device ID, loads the newest
   * valid save from localStorage/IndexedDB (self-healing if needed), and generates
   * the live APO2-... recovery string (optionally deferred during initial startup
   * so PBKDF2 key derivation never stalls the loading screen).
   */
  public async initialize(
    fallbackState?: OfflineSaveState,
    options?: { deferRecoveryEncoding?: boolean }
  ): Promise<{
    state: OfflineSaveState;
    deviceId: string;
    recoveryString: string;
    loadedFromStorage: boolean;
  }> {
    const deferRecovery = Boolean(options?.deferRecoveryEncoding);
    const deviceId = await getDeviceId();
    this.deviceId = deviceId;

    const loaded = await loadDualSave(deviceId, { deferIdbSync: deferRecovery });
    const resolvedState: OfflineSaveState = loaded.state
      ? {
          ...loaded.state,
          deviceId: loaded.state.deviceId || deviceId,
        }
      : fallbackState
        ? {
            ...fallbackState,
            saveVersion: SAVE_VERSION,
            deviceId: fallbackState.deviceId || deviceId,
            lastUpdated: fallbackState.lastUpdated || new Date().toISOString(),
          }
        : createDefaultOfflineSaveState(deviceId);

    this.latestState = resolvedState;

    let recoveryString = loaded.recoveryString || '';
    const needsRecoveryEncode = !recoveryString || recoveryString.startsWith('APO1-');
    const needsInitialPersist = needsRecoveryEncode || !loaded.state || Boolean(loaded.needsIdbSync);

    if (deferRecovery) {
      this.latestRecoveryString = recoveryString;
      this.lastScheduledFingerprint = this.computeFingerprint(resolvedState);
      this.recoveryStringDirty = needsRecoveryEncode;
      this.emitSnapshot();
      if (needsInitialPersist) {
        this.scheduleDeferredRecoverySync();
      }
    } else {
      if (needsRecoveryEncode) {
        recoveryString = await encodeSaveString(resolvedState);
        await saveDual(resolvedState, recoveryString);
      } else if (!loaded.state) {
        await saveDual(resolvedState, recoveryString);
      }
      this.latestRecoveryString = recoveryString;
      this.lastScheduledFingerprint = this.computeFingerprint(resolvedState);
      this.recoveryStringDirty = false;
      this.emitSnapshot();
    }

    return {
      state: resolvedState,
      deviceId,
      recoveryString,
      loadedFromStorage: loaded.state !== null,
    };
  }

  private scheduleDeferredRecoverySync(): void {
    if (this.deferredSyncTimer) {
      clearTimeout(this.deferredSyncTimer);
    }
    this.deferredSyncTimer = setTimeout(() => {
      this.deferredSyncTimer = null;
      const runBg = () => {
        if (!this.latestState) return;
        const target = this.latestState;
        if (this.recoveryStringDirty || !this.latestRecoveryString) {
          void this.enqueueFullWrite(target, false);
        } else {
          void this.enqueueLocalStateWrite(target, true);
        }
      };
      const reqIdle = (
        globalThis as unknown as {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        }
      ).requestIdleCallback;
      if (typeof reqIdle === 'function') {
        reqIdle(runBg, { timeout: 2500 });
      } else {
        runBg();
      }
    }, 1500);
  }

  /**
   * Attaches background/pause lifecycle listeners that immediately flush the
   * latest state to both localStorage and IndexedDB.
   */
  public attachLifecycleListeners(
    getStateSnapshot: () => OfflineSaveState | null,
    onLifecycleFlush?: (reason: string, state: OfflineSaveState) => void
  ): () => void {
    this.lifecycleCleanup?.();
    this.lifecycleCleanup = registerBackgroundSaveListeners(async (reason) => {
      const state = getStateSnapshot();
      if (!state) return;
      onLifecycleFlush?.(reason, state);
      await this.saveNow(state);
    });
    return () => {
      this.lifecycleCleanup?.();
      this.lifecycleCleanup = null;
    };
  }

  /**
   * Schedules a dirty-checked offline dual-write auto-save. Skips redundant writes
   * when state has not changed, yields localStorage flushes to browser idle time
   * so active combat frames never hitch, and defers heavy APO2 compression/encryption
   * until pause, background flush, export, or Data Management inspection.
   */
  public scheduleAutoSave(state: OfflineSaveState, debounceMs = 2500): void {
    const fingerprint = this.computeFingerprint(state);
    if (fingerprint === this.lastScheduledFingerprint) {
      return;
    }
    this.lastScheduledFingerprint = fingerprint;
    this.recoveryStringDirty = true;

    const stamped = this.stampState(state);
    this.latestState = stamped;

    this.cancelPendingScheduledSaves();
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      const runFlush = () => {
        this.idleHandle = null;
        const latest = this.latestState ?? stamped;
        void this.enqueueLocalStateWrite(latest, false);
      };
      const reqIdle = (
        globalThis as unknown as {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        }
      ).requestIdleCallback;
      if (typeof reqIdle === 'function') {
        this.idleHandle = reqIdle(runFlush, { timeout: 1500 });
      } else {
        runFlush();
      }
    }, debounceMs);
  }

  /**
   * Immediately flushes the state to localStorage + IndexedDB and updates the live
   * `APO2-...` recovery string.
   */
  public async saveNow(state: OfflineSaveState): Promise<string> {
    this.cancelPendingScheduledSaves();
    const stamped = this.stampState(state);
    this.latestState = stamped;
    this.lastScheduledFingerprint = this.computeFingerprint(stamped);
    const serialized = JSON.stringify(stamped);
    writeLocalStorageSync(stamped, undefined, serialized);
    await this.enqueueFullWrite(stamped, true);
    return this.latestRecoveryString;
  }

  private stampState(state: OfflineSaveState): OfflineSaveState {
    return {
      ...state,
      version: 1,
      saveVersion: SAVE_VERSION,
      deviceId: state.deviceId || this.deviceId,
      lastUpdated: new Date().toISOString(),
      shakeStrength: state.graphicsSettings.shakeStrength,
      reducedMotion: state.graphicsSettings.reducedMotion,
      bloomStrength: state.graphicsSettings.bloomStrength,
      bloomRadius: state.graphicsSettings.bloomRadius,
      safeZoneThirdPerson: state.graphicsSettings.safeZoneThirdPerson ?? true,
    };
  }

  private enqueueLocalStateWrite(state: OfflineSaveState, skipLocalStorage = false): Promise<void> {
    const run = async () => {
      const deviceId = this.deviceId || (await getDeviceId());
      this.deviceId = deviceId;
      const finalState: OfflineSaveState = {
        ...state,
        deviceId: state.deviceId || deviceId,
      };
      await saveDual(finalState, undefined, { skipLocalStorage });
      this.latestState = finalState;
      this.emitSnapshot();
    };
    this.writeQueue = this.writeQueue.then(run, run);
    return this.writeQueue;
  }

  private enqueueFullWrite(state: OfflineSaveState, skipLocalStorage = false): Promise<void> {
    const run = async () => {
      const deviceId = this.deviceId || (await getDeviceId());
      this.deviceId = deviceId;
      const finalState: OfflineSaveState = {
        ...state,
        deviceId: state.deviceId || deviceId,
      };
      // Write raw state to IndexedDB first so OS suspension never drops progress
      await saveDual(finalState, undefined, { skipLocalStorage });
      const recoveryString = await encodeSaveString(finalState);
      await saveRecoveryStringDual(recoveryString);
      this.latestState = finalState;
      this.latestRecoveryString = recoveryString;
      this.lastScheduledFingerprint = this.computeFingerprint(finalState);
      this.recoveryStringDirty = false;
      this.emitSnapshot();
    };
    this.writeQueue = this.writeQueue.then(run, run);
    return this.writeQueue;
  }

  /**
   * Ensures a fresh, current APO2-... recovery string is ready for display/copy/export.
   */
  public async getLiveRecoveryString(fallbackState?: OfflineSaveState): Promise<string> {
    const fp = fallbackState ? this.computeFingerprint(fallbackState) : null;
    const needsRefresh =
      !this.latestRecoveryString ||
      this.recoveryStringDirty ||
      (fp !== null && fp !== this.lastScheduledFingerprint);
    if (!needsRefresh) {
      return this.latestRecoveryString;
    }
    if (fallbackState) {
      return this.saveNow(fallbackState);
    }
    const base = this.latestState ?? createDefaultOfflineSaveState(await getDeviceId());
    const encoded = await encodeSaveString(base);
    this.latestRecoveryString = encoded;
    this.lastScheduledFingerprint = this.computeFingerprint(base);
    this.recoveryStringDirty = false;
    await saveRecoveryStringDual(encoded);
    this.emitSnapshot();
    return encoded;
  }

  /**
   * Exports the current live backup as a `.txt` file (Capacitor Filesystem + Share
   * on Android/iOS, standard file download on web).
   */
  public async exportBackup(fallbackState?: OfflineSaveState): Promise<ExportBackupResult> {
    const deviceId = this.deviceId || (await getDeviceId());
    this.deviceId = deviceId;
    const state = this.latestState ?? fallbackState ?? createDefaultOfflineSaveState(deviceId);
    const saveString = await this.saveNow(state);
    return exportBackupFile(saveString, deviceId, state);
  }

  /**
   * Full reinstall recovery pipeline:
   * 1. Decrypts and validates SHA-256 checksum.
   * 2. Runs version migration if saveVersion is from an older build.
   * 3. Atomically overwrites both localStorage and IndexedDB.
   * 4. Returns a RestoredSummary for toast confirmation and immediate state reload.
   */
  public async restoreFromRecoveryInput(rawInput: string): Promise<RestoredSummary> {
    const deviceId = this.deviceId || (await getDeviceId());
    this.deviceId = deviceId;

    const preservePreferences = this.latestState
      ? {
          audioSettings: this.latestState.audioSettings,
          graphicsSettings: this.latestState.graphicsSettings,
        }
      : undefined;
    const { state: migratedState, migratedFromVersion } = await decodeSaveString(
      rawInput,
      deviceId,
      preservePreferences
    );
    const restoredState: OfflineSaveState = {
      ...migratedState,
      deviceId: migratedState.deviceId || deviceId,
      lastUpdated: new Date().toISOString(),
    };

    const canonicalRecoveryString = await encodeSaveString(restoredState);
    await overwriteAllStores(restoredState, canonicalRecoveryString);

    this.latestState = restoredState;
    this.latestRecoveryString = canonicalRecoveryString;
    this.lastScheduledFingerprint = this.computeFingerprint(restoredState);
    this.recoveryStringDirty = false;
    this.emitSnapshot();

    return buildRestoredSummary(restoredState, migratedFromVersion);
  }

  /**
   * Resets all local save data across localStorage and IndexedDB and generates a fresh save.
   */
  public async resetAllData(): Promise<OfflineSaveState> {
    this.cancelPendingScheduledSaves();
    await clearAllStores();
    const deviceId = this.deviceId || (await getDeviceId());
    this.deviceId = deviceId;
    const fresh = createDefaultOfflineSaveState(deviceId);
    await this.saveNow(fresh);
    return fresh;
  }
}

export const offlineSaveManager = new OfflineSaveManager();
export { getDeviceId };
