import { ElementType, ServantClass } from '../game/loadout';
import { RpgState, SavedProfile, createInitialRpg, mergeRpgWithDefaults } from '../game/rpg';

export const SAVE_VERSION = 1;
export const SAVE_STRING_PREFIX = 'APO2-';
export const LEGACY_SAVE_STRING_PREFIX = 'APO1-';

export const ALL_SERVANT_CLASSES: readonly ServantClass[] = [
  'saber',
  'archer',
  'lancer',
  'rider',
  'caster',
  'assassin',
  'berserker',
] as const;

export const ALL_ELEMENTS: readonly ElementType[] = [
  'pyro',
  'hydro',
  'anemo',
  'electro',
  'dendro',
  'cryo',
  'geo',
] as const;

export type QualityTier = 'low' | 'medium' | 'high';

export interface SaveAudioSettings {
  sfxVolume: number;
  musicVolume: number;
  isMuted: boolean;
  isMusicMuted: boolean;
}

export interface SaveGraphicsSettings {
  qualityTier: QualityTier;
  shakeStrength: number;
  reducedMotion: boolean;
  bloomStrength: number;
  bloomRadius: number;
  safeZoneThirdPerson?: boolean;
}

export interface OfflineSaveState extends SavedProfile {
  /** Monotonic integer schema version for safe APK update migrations. */
  saveVersion: number;
  /** UTC ISO-8601 timestamp of the last save. */
  lastUpdated: string;
  /** Persistent device identifier from @capacitor/device or local UUID fallback. */
  deviceId: string;
  /** Unlocked Servant classes persisted across updates and reinstalls. */
  unlockedServants: ServantClass[];
  /** Currently active Servant class and Element loadout. */
  selectedServantClass: ServantClass;
  selectedElement: ElementType;
  /** Defeated boss counts keyed by boss id / name in Kidapawan City Plaza. */
  defeatedBosses: Record<string, number>;
  /** Audio volume & mute settings. */
  audioSettings: SaveAudioSettings;
  /** Graphics quality & camera/accessibility settings. */
  graphicsSettings: SaveGraphicsSettings;
  /** Current active or next playable wave progress. */
  currentWave: number;
}

export interface RestoredSummary {
  restoredLevel: number;
  servantCount: number;
  bestWave: number;
  currentWave: number;
  lastUpdated: string;
  migratedFromVersion?: number;
  state: OfflineSaveState;
}

export interface MigrationResult {
  state: OfflineSaveState;
  migratedFromVersion?: number;
}

export function createDefaultAudioSettings(): SaveAudioSettings {
  return {
    sfxVolume: 1,
    musicVolume: 1,
    isMuted: false,
    isMusicMuted: false,
  };
}

export function createDefaultGraphicsSettings(): SaveGraphicsSettings {
  return {
    qualityTier: 'high',
    shakeStrength: 1,
    reducedMotion: false,
    bloomStrength: 0.85,
    bloomRadius: 1.2,
    safeZoneThirdPerson: true,
  };
}

export function createDefaultOfflineSaveState(deviceId = ''): OfflineSaveState {
  const graphics = createDefaultGraphicsSettings();
  return {
    version: 1,
    saveVersion: SAVE_VERSION,
    lastUpdated: new Date().toISOString(),
    deviceId,
    rpg: createInitialRpg(),
    unlockedServants: [...ALL_SERVANT_CLASSES],
    selectedServantClass: 'saber',
    selectedElement: 'pyro',
    bestScore: 0,
    bestWave: 1,
    currentWave: 1,
    defeatedBosses: {},
    audioSettings: createDefaultAudioSettings(),
    graphicsSettings: graphics,
    shakeStrength: graphics.shakeStrength,
    reducedMotion: graphics.reducedMotion,
    bloomStrength: graphics.bloomStrength,
    bloomRadius: graphics.bloomRadius,
    safeZoneThirdPerson: graphics.safeZoneThirdPerson ?? true,
  };
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function isServantClass(value: unknown): value is ServantClass {
  return typeof value === 'string' && (ALL_SERVANT_CLASSES as readonly string[]).includes(value);
}

function isElementType(value: unknown): value is ElementType {
  return typeof value === 'string' && (ALL_ELEMENTS as readonly string[]).includes(value);
}

function isQualityTier(value: unknown): value is QualityTier {
  return value === 'low' || value === 'medium' || value === 'high';
}

function sanitizeDefeatedBosses(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key) continue;
    if (typeof val === 'boolean') {
      if (val) result[key] = 1;
    } else if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      result[key] = Math.floor(val);
    }
  }
  return result;
}

function sanitizeUnlockedServants(raw: unknown): ServantClass[] {
  if (Array.isArray(raw)) {
    const filtered = Array.from(new Set(raw.filter(isServantClass)));
    return filtered.length > 0 ? filtered : [...ALL_SERVANT_CLASSES];
  }
  if (raw && typeof raw === 'object' && Array.isArray((raw as { classes?: unknown[] }).classes)) {
    const filtered = Array.from(new Set((raw as { classes: unknown[] }).classes.filter(isServantClass)));
    return filtered.length > 0 ? filtered : [...ALL_SERVANT_CLASSES];
  }
  return [...ALL_SERVANT_CLASSES];
}

function normalizeTimestamp(raw: unknown, rpgUpdatedAtMs?: number): string {
  if (typeof raw === 'string' && !Number.isNaN(Date.parse(raw))) {
    return new Date(raw).toISOString();
  }
  if (typeof rpgUpdatedAtMs === 'number' && Number.isFinite(rpgUpdatedAtMs) && rpgUpdatedAtMs > 0) {
    return new Date(rpgUpdatedAtMs).toISOString();
  }
  return new Date().toISOString();
}

/**
 * Validates and migrates any legacy SavedProfile or older/current OfflineSaveState
 * into the canonical SaveVersion 1 OfflineSaveState without wiping player progress.
 * Throws if the payload is structurally invalid or from a newer unsupported build.
 */
export function validateAndMigrateSave(raw: unknown, fallbackDeviceId = ''): MigrationResult {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Save data is not valid JSON.');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Save data payload must be a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  const hasExplicitSaveVersion = typeof record.saveVersion === 'number' && Number.isFinite(record.saveVersion);
  const rawVersion = hasExplicitSaveVersion
    ? Math.floor(record.saveVersion as number)
    : typeof record.version === 'number' && Number.isFinite(record.version)
      ? 0 // Legacy SavedProfile before saveVersion/lastUpdated envelope
      : 0;

  if (rawVersion > SAVE_VERSION) {
    throw new Error(
      `Unsupported save version v${rawVersion}. Update Apo-kalypse to restore this backup (client supports up to v${SAVE_VERSION}).`
    );
  }

  if (rawVersion < 0) {
    throw new Error(`Invalid save version: ${rawVersion}.`);
  }

  // Require at least an RPG state object or known save fields to reject arbitrary JSON objects
  if (!record.rpg || typeof record.rpg !== 'object' || Array.isArray(record.rpg)) {
    throw new Error('Save payload is missing required player RPG state.');
  }

  const migratedFromVersion = rawVersion < SAVE_VERSION ? rawVersion : undefined;
  const rpg: RpgState = mergeRpgWithDefaults(record.rpg as Partial<RpgState>);

  const rawGraphics =
    record.graphicsSettings && typeof record.graphicsSettings === 'object'
      ? (record.graphicsSettings as Record<string, unknown>)
      : {};
  const shakeStrength = clamp(rawGraphics.shakeStrength ?? record.shakeStrength, 0, 1, 1);
  const reducedMotion = Boolean(rawGraphics.reducedMotion ?? record.reducedMotion ?? false);
  const bloomStrength = clamp(rawGraphics.bloomStrength ?? record.bloomStrength, 0, 2, 0.85);
  const bloomRadius = clamp(rawGraphics.bloomRadius ?? record.bloomRadius, 0.1, 2, 1.2);
  const safeZoneThirdPerson =
    typeof (rawGraphics.safeZoneThirdPerson ?? record.safeZoneThirdPerson) === 'boolean'
      ? Boolean(rawGraphics.safeZoneThirdPerson ?? record.safeZoneThirdPerson)
      : true;
  const qualityTier: QualityTier = isQualityTier(rawGraphics.qualityTier) ? rawGraphics.qualityTier : 'high';

  const rawAudio =
    record.audioSettings && typeof record.audioSettings === 'object'
      ? (record.audioSettings as Record<string, unknown>)
      : {};
  const audioSettings: SaveAudioSettings = {
    sfxVolume: clamp(rawAudio.sfxVolume, 0, 1, 1),
    musicVolume: clamp(rawAudio.musicVolume, 0, 1, 1),
    isMuted: Boolean(rawAudio.isMuted ?? false),
    isMusicMuted: Boolean(rawAudio.isMusicMuted ?? false),
  };

  const unlockedServants = sanitizeUnlockedServants(record.unlockedServants);
  const selectedServantClass: ServantClass = isServantClass(record.selectedServantClass)
    ? record.selectedServantClass
    : unlockedServants[0] ?? 'saber';
  const selectedElement: ElementType = isElementType(record.selectedElement) ? record.selectedElement : 'pyro';

  const bestScore = Math.max(0, Math.floor(clamp(record.bestScore, 0, Number.MAX_SAFE_INTEGER, 0)));
  const bestWave = Math.max(
    1,
    Math.floor(clamp(record.bestWave, 1, Number.MAX_SAFE_INTEGER, rpg.highestWave || 1))
  );
  const currentWave = Math.max(
    1,
    Math.floor(clamp(record.currentWave ?? rpg.currentWave, 1, Number.MAX_SAFE_INTEGER, rpg.currentWave || 1))
  );
  const syncedRpg: RpgState = {
    ...rpg,
    currentWave,
    highestWave: Math.max(rpg.highestWave || 1, bestWave),
  };

  const deviceId =
    typeof record.deviceId === 'string' && record.deviceId.trim().length > 0
      ? record.deviceId.trim()
      : fallbackDeviceId;

  const state: OfflineSaveState = {
    version: 1,
    saveVersion: SAVE_VERSION,
    lastUpdated: normalizeTimestamp(record.lastUpdated, syncedRpg.updatedAtMs),
    deviceId,
    rpg: syncedRpg,
    unlockedServants,
    selectedServantClass,
    selectedElement,
    bestScore,
    bestWave,
    currentWave,
    defeatedBosses: sanitizeDefeatedBosses(record.defeatedBosses),
    audioSettings,
    graphicsSettings: {
      qualityTier,
      shakeStrength,
      reducedMotion,
      bloomStrength,
      bloomRadius,
      safeZoneThirdPerson,
    },
    shakeStrength,
    reducedMotion,
    bloomStrength,
    bloomRadius,
    safeZoneThirdPerson,
  };

  return { state, migratedFromVersion };
}

export function buildRestoredSummary(
  state: OfflineSaveState,
  migratedFromVersion?: number
): RestoredSummary {
  const restoredLevel = Math.max(
    state.rpg.masteryRank ?? 1,
    state.rpg.charLevel ?? 1,
    state.rpg.fountainStatueLevel ?? 1
  );
  return {
    restoredLevel,
    servantCount: state.unlockedServants.length,
    bestWave: state.bestWave,
    currentWave: state.currentWave,
    lastUpdated: state.lastUpdated,
    migratedFromVersion,
    state,
  };
}
