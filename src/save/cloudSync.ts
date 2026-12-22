import { AccessibilitySettings } from '../game/constants';
import { ElementType, ServantClass } from '../game/loadout';
import { RpgState } from '../game/rpg';
import type { CloudLoadedData } from '../firebase';

export interface LocalAccountSnapshot {
  rpg: RpgState;
  bestScore: number;
  bestWave: number;
  currentWave: number;
  hasLocalSavedProgress: boolean;
  defeatedBosses?: Record<string, number>;
}

export interface CloudMergeResolution {
  shouldApplyCloud: boolean;
  rpg: RpgState;
  bestScore: number;
  bestWave: number;
  currentWave: number;
  selectedServantClass?: ServantClass;
  selectedElement?: ElementType;
  accessibility?: AccessibilitySettings;
  defeatedBosses?: Record<string, number>;
}

export interface CloudFingerprintInput {
  rpg: RpgState;
  bestScore: number;
  bestWave: number;
  currentWave: number;
  accessibility: AccessibilitySettings;
  pvpRating: number;
  pvpWins: number;
  pvpLosses: number;
  savedFriendUids: string[];
  servantClass: ServantClass;
  element: ElementType;
  defeatedBosses?: Record<string, number>;
}

export function normalizeWaveNumber(value: unknown, fallback = 1): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 1) {
    const fb = typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 1 ? fallback : 1;
    return Math.floor(fb);
  }
  return Math.max(1, Math.min(10000, Math.floor(num)));
}

export function computeCloudProfileFingerprint(input: CloudFingerprintInput): string {
  return JSON.stringify({
    rpg: input.rpg,
    bestScore: input.bestScore,
    bestWave: input.bestWave,
    currentWave: input.currentWave,
    accessibility: input.accessibility,
    pvpRating: input.pvpRating,
    pvpWins: input.pvpWins,
    pvpLosses: input.pvpLosses,
    savedFriendUids: input.savedFriendUids,
    servantClass: input.servantClass,
    element: input.element,
    defeatedBosses: input.defeatedBosses ?? {},
  });
}

/**
 * Resolves whether cloud data should hydrate local state when signing in on a new or returning device.
 * Ensures fresh/guest device timestamps (`Date.now()` from `createInitialRpg()`) never override
 * an existing cloud account's saved wave and RPG progress.
 */
export function resolveCloudAccountMerge(
  local: LocalAccountSnapshot,
  loaded: CloudLoadedData | null
): CloudMergeResolution {
  const localCurrentWave = normalizeWaveNumber(local.currentWave ?? local.rpg.currentWave, 1);
  const localBestWave = normalizeWaveNumber(local.bestWave ?? local.rpg.highestWave, 1);

  if (!loaded) {
    return {
      shouldApplyCloud: false,
      rpg: {
        ...local.rpg,
        currentWave: localCurrentWave,
        highestWave: Math.max(local.rpg.highestWave || 1, localBestWave),
      },
      bestScore: local.bestScore,
      bestWave: localBestWave,
      currentWave: localCurrentWave,
    };
  }

  const cloudCurrentWave = normalizeWaveNumber(loaded.currentWave || loaded.rpg.currentWave, 1);
  const cloudBestWave = normalizeWaveNumber(loaded.bestWave || loaded.rpg.highestWave, 1);
  const localTs = local.rpg.updatedAtMs ?? 0;

  const isLocalStarter =
    !local.hasLocalSavedProgress ||
    (localBestWave <= 1 &&
      localCurrentWave <= 1 &&
      local.rpg.masteryRank <= 1 &&
      local.rpg.charLevel <= 1 &&
      (local.rpg.bountiesCompleted ?? 0) === 0 &&
      (local.rpg.totalKills ?? 0) === 0);

  const cloudAheadOfLocal =
    cloudCurrentWave > localCurrentWave ||
    cloudBestWave > localBestWave ||
    loaded.rpg.masteryRank > local.rpg.masteryRank ||
    loaded.rpg.charLevel > local.rpg.charLevel ||
    loaded.bestScore > local.bestScore;

  const shouldApplyCloud =
    isLocalStarter || loaded.updatedAtMs >= localTs || cloudAheadOfLocal;

  if (!shouldApplyCloud) {
    return {
      shouldApplyCloud: false,
      rpg: {
        ...local.rpg,
        currentWave: localCurrentWave,
        highestWave: Math.max(local.rpg.highestWave || 1, localBestWave, cloudBestWave),
      },
      bestScore: Math.max(local.bestScore, loaded.bestScore),
      bestWave: Math.max(localBestWave, cloudBestWave),
      currentWave: localCurrentWave,
    };
  }

  const resolvedBestWave = isLocalStarter
    ? cloudBestWave
    : Math.max(localBestWave, cloudBestWave);
  const resolvedBestScore = isLocalStarter
    ? loaded.bestScore
    : Math.max(local.bestScore, loaded.bestScore);

  const mergedBosses: Record<string, number> = { ...(local.defeatedBosses ?? {}) };
  if (loaded.defeatedBosses) {
    for (const [bossId, cnt] of Object.entries(loaded.defeatedBosses)) {
      if (typeof cnt === 'number' && Number.isFinite(cnt) && cnt > 0) {
        mergedBosses[bossId] = Math.max(mergedBosses[bossId] ?? 0, Math.floor(cnt));
      }
    }
  }

  return {
    shouldApplyCloud: true,
    rpg: {
      ...loaded.rpg,
      currentWave: cloudCurrentWave,
      highestWave: Math.max(loaded.rpg.highestWave || 1, resolvedBestWave),
    },
    bestScore: resolvedBestScore,
    bestWave: resolvedBestWave,
    currentWave: cloudCurrentWave,
    selectedServantClass: loaded.selectedServantClass,
    selectedElement: loaded.selectedElement,
    accessibility: loaded.accessibility,
    defeatedBosses: mergedBosses,
  };
}
