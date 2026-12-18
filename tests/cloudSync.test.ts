import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialRpg } from '../src/game/rpg';
import {
  computeCloudProfileFingerprint,
  normalizeWaveNumber,
  resolveCloudAccountMerge,
} from '../src/save/cloudSync';
import type { CloudLoadedData } from '../src/firebase';

function makeCloudData(overrides: Partial<CloudLoadedData> = {}): CloudLoadedData {
  const baseRpg = createInitialRpg();
  return {
    rpg: {
      ...baseRpg,
      currentWave: 8,
      highestWave: 7,
      masteryRank: 3,
      charLevel: 5,
      updatedAtMs: 1_700_000_000_000,
    },
    bestScore: 42500,
    bestWave: 7,
    currentWave: 8,
    selectedServantClass: 'archer',
    selectedElement: 'electro',
    accessibility: {
      shakeStrength: 0.75,
      reducedMotion: false,
      bloomStrength: 0.9,
      bloomRadius: 1.1,
    },
    existsInCloud: true,
    updatedAtMs: 1_700_000_000_000,
    pvpRating: 640,
    pvpWins: 4,
    pvpLosses: 1,
    friendUids: [],
    ...overrides,
  };
}

test('new device login hydrates cloud currentWave even when fresh local updatedAtMs is newer', () => {
  const freshLocalRpg = createInitialRpg(); // updatedAtMs = Date.now(), currentWave = 1
  const cloud = makeCloudData({
    currentWave: 8,
    bestWave: 7,
    updatedAtMs: freshLocalRpg.updatedAtMs - 86_400_000, // yesterday
  });

  const merged = resolveCloudAccountMerge(
    {
      rpg: freshLocalRpg,
      bestScore: 0,
      bestWave: 1,
      currentWave: 1,
      hasLocalSavedProgress: false,
    },
    cloud
  );

  assert.equal(merged.shouldApplyCloud, true);
  assert.equal(merged.currentWave, 8);
  assert.equal(merged.rpg.currentWave, 8);
  assert.equal(merged.bestWave, 7);
  assert.equal(merged.bestScore, 42500);
  assert.equal(merged.selectedServantClass, 'archer');
  assert.equal(merged.selectedElement, 'electro');
});

test('new device guest play at lower wave still hydrates higher cloud wave on sign-in', () => {
  const guestRpg = createInitialRpg();
  guestRpg.currentWave = 2;
  guestRpg.highestWave = 1;
  guestRpg.charLevel = 2;
  guestRpg.updatedAtMs = Date.now();

  const cloud = makeCloudData({
    currentWave: 12,
    bestWave: 11,
    updatedAtMs: guestRpg.updatedAtMs - 3_600_000,
  });

  const merged = resolveCloudAccountMerge(
    {
      rpg: guestRpg,
      bestScore: 1200,
      bestWave: 1,
      currentWave: 2,
      hasLocalSavedProgress: true,
    },
    cloud
  );

  assert.equal(merged.shouldApplyCloud, true);
  assert.equal(merged.currentWave, 12);
  assert.equal(merged.rpg.currentWave, 12);
  assert.equal(merged.bestWave, 11);
});

test('returning same-device offline wave progression ahead of cloud preserves newer local wave', () => {
  const cloud = makeCloudData({
    currentWave: 7,
    bestWave: 6,
    updatedAtMs: 1_700_000_000_000,
  });
  cloud.rpg.masteryRank = 3;
  cloud.rpg.charLevel = 5;

  const newerLocalRpg = createInitialRpg();
  newerLocalRpg.currentWave = 9;
  newerLocalRpg.highestWave = 8;
  newerLocalRpg.masteryRank = 4;
  newerLocalRpg.charLevel = 6;
  newerLocalRpg.updatedAtMs = 1_700_000_500_000;

  const merged = resolveCloudAccountMerge(
    {
      rpg: newerLocalRpg,
      bestScore: 60000,
      bestWave: 8,
      currentWave: 9,
      hasLocalSavedProgress: true,
    },
    cloud
  );

  assert.equal(merged.shouldApplyCloud, false);
  assert.equal(merged.currentWave, 9);
  assert.equal(merged.rpg.currentWave, 9);
  assert.equal(merged.bestWave, 8);
});

test('brand-new cloud account keeps existing local wave progress to upload', () => {
  const localRpg = createInitialRpg();
  localRpg.currentWave = 4;
  localRpg.highestWave = 3;

  const merged = resolveCloudAccountMerge(
    {
      rpg: localRpg,
      bestScore: 5500,
      bestWave: 3,
      currentWave: 4,
      hasLocalSavedProgress: true,
    },
    null
  );

  assert.equal(merged.shouldApplyCloud, false);
  assert.equal(merged.currentWave, 4);
  assert.equal(merged.bestWave, 3);
});

test('cloud profile fingerprint detects currentWave changes reliably', () => {
  const rpg = createInitialRpg();
  const baseInput = {
    rpg,
    bestScore: 1000,
    bestWave: 3,
    currentWave: 4,
    accessibility: {
      shakeStrength: 1,
      reducedMotion: false,
      bloomStrength: 0.85,
      bloomRadius: 1.2,
    },
    pvpRating: 400,
    pvpWins: 0,
    pvpLosses: 0,
    savedFriendUids: [],
    servantClass: 'saber' as const,
    element: 'pyro' as const,
  };

  const fpA = computeCloudProfileFingerprint(baseInput);
  const fpB = computeCloudProfileFingerprint({ ...baseInput, currentWave: 5 });

  assert.notEqual(fpA, fpB);
});

test('normalizeWaveNumber clamps invalid or out-of-range wave inputs cleanly', () => {
  assert.equal(normalizeWaveNumber(undefined, 3), 3);
  assert.equal(normalizeWaveNumber(NaN, 5), 5);
  assert.equal(normalizeWaveNumber(0, 1), 1);
  assert.equal(normalizeWaveNumber(-4, 1), 1);
  assert.equal(normalizeWaveNumber(14.8, 1), 14);
  assert.equal(normalizeWaveNumber(25000, 1), 10000);
});
