import { AccessibilitySettings } from '../game/constants';
import { ELEMENT_ORDER, ElementType, ServantClass } from '../game/loadout';
import { Artifact, Materials, RpgState, Weapon } from '../game/rpg';
import { TALENT_SLOTS, createEmptyElementalStones, createEmptyTalentLevels } from '../game/talents';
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
 * Adds and combines local guest progress into cloud RPG state so guest gains are never lost upon signing in.
 */
export function mergeLocalAndCloudRpg(local: RpgState, cloud: RpgState): RpgState {
  const mergedMaterials: Materials = {
    book: (local.materials?.book ?? 0) + (cloud.materials?.book ?? 0),
    ore: (local.materials?.ore ?? 0) + (cloud.materials?.ore ?? 0),
    aetherDust: (local.materials?.aetherDust ?? 0) + (cloud.materials?.aetherDust ?? 0),
    reforgeCore: (local.materials?.reforgeCore ?? 0) + (cloud.materials?.reforgeCore ?? 0),
    awakeningShard: (local.materials?.awakeningShard ?? 0) + (cloud.materials?.awakeningShard ?? 0),
  };

  const mergedElementalStones = createEmptyElementalStones();
  for (const el of ELEMENT_ORDER) {
    const lCnt = Math.max(0, Math.floor(local.elementalStones?.[el] ?? 0));
    const cCnt = Math.max(0, Math.floor(cloud.elementalStones?.[el] ?? 0));
    mergedElementalStones[el] = lCnt + cCnt;
  }

  const mergedTalentLevels = createEmptyTalentLevels();
  for (const s of TALENT_SLOTS) {
    const lLv = Math.max(1, Math.floor(local.talentLevels?.[s] ?? 1));
    const cLv = Math.max(1, Math.floor(cloud.talentLevels?.[s] ?? 1));
    mergedTalentLevels[s] = Math.max(lLv, cLv);
  }

  const mergedFountainRanks: Record<string, number> = { ...(cloud.fountainRanks ?? {}) };
  for (const [k, v] of Object.entries(local.fountainRanks ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      mergedFountainRanks[k] = Math.max(mergedFountainRanks[k] ?? 0, Math.floor(v));
    }
  }

  const mergedUnlockedRunes = Array.from(new Set([...(cloud.unlockedRunes ?? []), ...(local.unlockedRunes ?? [])]));
  const mergedUnlockedSkills = Array.from(new Set([...(cloud.unlockedSkills ?? []), ...(local.unlockedSkills ?? [])]));

  const mergedRuneRanks: Record<string, number> = { ...(cloud.runeRanks ?? {}) };
  for (const [k, v] of Object.entries(local.runeRanks ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      mergedRuneRanks[k] = Math.max(mergedRuneRanks[k] ?? 0, Math.floor(v));
    }
  }

  const mergedAchievements: Record<string, { progress: number; claimed: boolean }> = { ...(cloud.achievements ?? {}) };
  for (const [k, v] of Object.entries(local.achievements ?? {})) {
    const cProg = mergedAchievements[k];
    if (!cProg) {
      mergedAchievements[k] = { ...v };
    } else {
      mergedAchievements[k] = {
        progress: Math.max(cProg.progress, v.progress),
        claimed: cProg.claimed || v.claimed,
      };
    }
  }

  const weaponMap = new Map<string, Weapon>();
  for (const w of [...(cloud.weapons ?? []), ...(local.weapons ?? [])]) {
    const existing = weaponMap.get(w.id);
    const wLevel = w.level ?? 1;
    const wRank = w.awakeningRank ?? 1;
    const exLevel = existing ? (existing.level ?? 1) : 0;
    const exRank = existing ? (existing.awakeningRank ?? 1) : 0;
    if (!existing || wLevel > exLevel || wRank > exRank) {
      weaponMap.set(w.id, { ...w });
    }
  }

  const artifactMap = new Map<string, Artifact>();
  for (const a of [...(cloud.artifacts ?? []), ...(local.artifacts ?? [])]) {
    const existing = artifactMap.get(a.id);
    const aLevel = a.level ?? 0;
    const aRarity = a.rarity ?? 4;
    const exLevel = existing ? (existing.level ?? 0) : 0;
    const exRarity = existing ? (existing.rarity ?? 4) : 0;
    if (!existing || aLevel > exLevel || aRarity > exRarity) {
      artifactMap.set(a.id, { ...a });
    }
  }

  return {
    ...cloud,
    charLevel: Math.max(local.charLevel ?? 1, cloud.charLevel ?? 1),
    bankedExp: (local.bankedExp ?? 0) + (cloud.bankedExp ?? 0),
    apoShards: (local.apoShards ?? 0) + (cloud.apoShards ?? 0),
    radiantShards: (local.radiantShards ?? 0) + (cloud.radiantShards ?? 0),
    currentWave: Math.max(local.currentWave ?? 1, cloud.currentWave ?? 1),
    highestWave: Math.max(local.highestWave ?? 1, cloud.highestWave ?? 1),
    totalKills: (local.totalKills ?? 0) + (cloud.totalKills ?? 0),
    bountiesCompleted: (local.bountiesCompleted ?? 0) + (cloud.bountiesCompleted ?? 0),
    fountainStatueLevel: Math.max(local.fountainStatueLevel ?? 1, cloud.fountainStatueLevel ?? 1),
    fountainOfferingProgress: Math.max(local.fountainOfferingProgress ?? 0, cloud.fountainOfferingProgress ?? 0),
    fountainRanks: mergedFountainRanks,
    materials: mergedMaterials,
    weapons: Array.from(weaponMap.values()).slice(0, 32),
    artifacts: Array.from(artifactMap.values()).slice(0, 60),
    equippedWeapon: cloud.equippedWeapon ?? local.equippedWeapon,
    equippedArtifacts: cloud.equippedArtifacts ?? local.equippedArtifacts,
    unlockedRunes: mergedUnlockedRunes,
    runeRanks: mergedRuneRanks,
    equippedRunes: cloud.equippedRunes ?? local.equippedRunes,
    unlockedSkills: mergedUnlockedSkills,
    talentLevels: mergedTalentLevels,
    elementalStones: mergedElementalStones,
    equippedStones: cloud.equippedStones ?? local.equippedStones,
    masteryXp: (local.masteryXp ?? 0) + (cloud.masteryXp ?? 0),
    masteryRank: Math.max(local.masteryRank ?? 1, cloud.masteryRank ?? 1),
    achievements: mergedAchievements,
    catchUpCharges: Math.max(local.catchUpCharges ?? 0, cloud.catchUpCharges ?? 0),
    updatedAtMs: Math.max(local.updatedAtMs ?? 0, cloud.updatedAtMs ?? 0),
  };
}

/**
 * Resolves whether cloud data should hydrate local state when signing in on a new or returning device.
 * Always merges local guest progress into cloud progress so local gains add up on sign-in.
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
      defeatedBosses: local.defeatedBosses ?? {},
    };
  }

  const cloudCurrentWave = normalizeWaveNumber(loaded.currentWave || loaded.rpg.currentWave, 1);
  const cloudBestWave = normalizeWaveNumber(loaded.bestWave || loaded.rpg.highestWave, 1);

  const resolvedBestWave = Math.max(localBestWave, cloudBestWave);
  const resolvedBestScore = Math.max(local.bestScore, loaded.bestScore);

  const mergedRpg = mergeLocalAndCloudRpg(local.rpg, loaded.rpg);

  const mergedBosses: Record<string, number> = { ...(loaded.defeatedBosses ?? {}) };
  for (const [bossId, cnt] of Object.entries(local.defeatedBosses ?? {})) {
    if (typeof cnt === 'number' && Number.isFinite(cnt) && cnt > 0) {
      mergedBosses[bossId] = (mergedBosses[bossId] ?? 0) + Math.floor(cnt);
    }
  }

  return {
    shouldApplyCloud: true,
    rpg: mergedRpg,
    bestScore: resolvedBestScore,
    bestWave: resolvedBestWave,
    currentWave: Math.max(localCurrentWave, cloudCurrentWave),
    selectedServantClass: loaded.selectedServantClass,
    selectedElement: loaded.selectedElement,
    accessibility: loaded.accessibility,
    defeatedBosses: mergedBosses,
  };
}
