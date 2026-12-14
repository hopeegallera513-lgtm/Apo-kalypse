import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveElementalReaction } from '../../src/game/combat';
import { calculateSpireTier, SpireCountdownTimer } from '../../src/game/spireRewards';
import { getCoopBossScale, isValidCoopPlayerCount } from '../../src/game/coopScaling';
import { createPuzzleObject, validatePuzzleObject } from '../../src/game/puzzleState';
import {
  getZoneMetadata,
  isBiomeUnlocked,
  unlockBiome,
  getUnlockedBiomes,
  validateZoneRegistry,
} from '../../src/world/zoneRegistry';

describe('Tier 3: Elemental Reactions Pipeline', () => {
  it('resolves all 6 elemental reactions symmetrically and case-insensitively', () => {
    assert.deepEqual(resolveElementalReaction('Hydro', 'Pyro'), { reaction: 'vaporize', multiplier: 2.0 });
    assert.deepEqual(resolveElementalReaction('pyro', 'hydro'), { reaction: 'vaporize', multiplier: 2.0 });
    assert.deepEqual(resolveElementalReaction('pyro', 'volt'), { reaction: 'overload', multiplier: 1.5 });
    assert.deepEqual(resolveElementalReaction('cryo', 'volt'), { reaction: 'superconduct', multiplier: 1.25 });
    assert.deepEqual(resolveElementalReaction('cryo', 'terra'), { reaction: 'shatter', multiplier: 2.0 });
    assert.deepEqual(resolveElementalReaction('flora', 'hydro'), { reaction: 'bloom', multiplier: 1.4 });
    assert.deepEqual(resolveElementalReaction('flora', 'pyro'), { reaction: 'wildfire', multiplier: 2.0 });
  });

  it('returns null for non-reacting or identical elements', () => {
    assert.equal(resolveElementalReaction('pyro', 'pyro'), null);
    assert.equal(resolveElementalReaction('terra', 'volt'), null);
  });
});

describe('Tier 3: Spire Rewards Countdown', () => {
  it('transitions from gold to silver to bronze as time elapses and resets cleanly', () => {
    const timer = new SpireCountdownTimer(100);
    assert.equal(timer.advance(20), 'gold'); // 80s remaining >= 75%
    assert.equal(timer.advance(25), 'silver'); // 55s remaining >= 50%
    assert.equal(timer.advance(10), 'bronze'); // 45s remaining < 50%
    assert.equal(timer.getTimeRemaining(), 45);
    assert.equal(timer.reset(), 'gold');
    assert.equal(timer.getTimeRemaining(), 100);
  });

  it('supports custom tier thresholds', () => {
    assert.equal(
      calculateSpireTier(80, 100, { goldThresholdPercent: 0.9, silverThresholdPercent: 0.7 }),
      'silver'
    );
  });
});

describe('Tier 3: Co-op Boss Scaling', () => {
  it('scales boss HP and poise for 1-4 players', () => {
    assert.deepEqual(getCoopBossScale(1), { hpScale: 1.0, poiseScale: 1.0 });
    assert.deepEqual(getCoopBossScale(2), { hpScale: 1.7, poiseScale: 1.4 });
    assert.deepEqual(getCoopBossScale(3), { hpScale: 2.4, poiseScale: 1.8 });
    assert.deepEqual(getCoopBossScale(4), { hpScale: 3.0, poiseScale: 2.2 });
    assert.equal(isValidCoopPlayerCount(4), true);
  });
});

describe('Tier 3: World Zones & Puzzles Progression', () => {
  it('activates puzzle only on matching element and unlocks biome', () => {
    validateZoneRegistry();
    const puzzle = createPuzzleObject('pyro');
    assert.equal(validatePuzzleObject(puzzle), true);
    assert.equal(puzzle.isActivated, false);

    assert.equal(puzzle.tryHit('hydro'), false);
    assert.equal(puzzle.isActivated, false);

    assert.equal(puzzle.tryHit('pyro'), true);
    assert.equal(puzzle.isActivated, true);

    assert.equal(isBiomeUnlocked('plaza'), true);
    const meta = getZoneMetadata('verdant_ruins');
    assert.ok(meta && meta.name === 'Verdant Ruins');

    unlockBiome('verdant_ruins');
    assert.equal(isBiomeUnlocked('verdant_ruins'), true);
    assert.ok(getUnlockedBiomes().includes('verdant_ruins'));
  });
});
