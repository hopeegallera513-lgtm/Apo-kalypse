import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DynamicResolutionScaler } from '../../src/game/dynamicResolution';
import { InputBuffer } from '../../src/game/combat/inputBuffer';
import { resolveElementalReaction } from '../../src/game/combat';
import { calculateSpireTier, SpireCountdownTimer } from '../../src/game/spireRewards';
import { getCoopBossScale, isValidCoopPlayerCount } from '../../src/game/coopScaling';
import { unlockBiome } from '../../src/world/zoneRegistry';

describe('Tier 4: Adversarial & Boundary Hardening', () => {
  it('DynamicResolutionScaler clamps non-positive dimensions to 1x1', () => {
    const drs = new DynamicResolutionScaler(0, -50);
    assert.deepEqual(drs.getTargetResolution(), [1, 1]);
  });

  it('InputBuffer clamps capacity < 1 and negative windowMs', () => {
    const buf = new InputBuffer(-10, 0);
    buf.push('attack', 100);
    assert.equal(buf.size, 1);
    assert.equal(buf.consume(['attack'], 100), null);
  });

  it('resolveElementalReaction handles empty strings and unknown elements safely', () => {
    assert.equal(resolveElementalReaction('', 'pyro'), null);
    assert.equal(resolveElementalReaction('unknown\n\0', 'hydro'), null);
  });

  it('calculateSpireTier and SpireCountdownTimer throw on invalid config or duration', () => {
    assert.throws(() => calculateSpireTier(10, 0), /duration must be a positive/);
    assert.throws(
      () => calculateSpireTier(10, 100, { goldThresholdPercent: 0.5, silverThresholdPercent: 0.5 }),
      /goldThresholdPercent must be greater/
    );
    assert.throws(() => new SpireCountdownTimer(-5), /duration must be positive/);
  });

  it('getCoopBossScale throws and isValidCoopPlayerCount returns false for out-of-range counts', () => {
    assert.equal(isValidCoopPlayerCount(0), false);
    assert.equal(isValidCoopPlayerCount(5), false);
    assert.throws(() => getCoopBossScale(0), /must be between 1 and 4/);
    assert.throws(() => getCoopBossScale(5), /must be between 1 and 4/);
  });

  it('unlockBiome throws on invalid biome key', () => {
    assert.throws(() => unlockBiome('invalid_biome' as never), /Invalid biome key/);
  });
});
