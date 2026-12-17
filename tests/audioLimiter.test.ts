import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MONSTER_SFX_LAYERS,
  MonsterSfxAction,
  MonsterVoiceLimiter,
} from '../src/game/audio';
import { ZombieKind } from '../src/game/constants';

test('MonsterVoiceLimiter strictly enforces a max of 4 simultaneous monster SFX layers', () => {
  assert.equal(MAX_MONSTER_SFX_LAYERS, 4);
  const limiter = new MonsterVoiceLimiter();
  assert.equal(limiter.getMaxLayers(), 4);

  const kinds: ZombieKind[] = ['shambler', 'stalker', 'bloat', 'husk', 'shrieker', 'boss'];
  const actions: MonsterSfxAction[] = ['spawn', 'windup', 'attack', 'hurt', 'death', 'roar'];

  let accepted = 0;
  let rejected = 0;
  const t0 = 10.0;

  for (let k = 0; k < kinds.length; k++) {
    for (let a = 0; a < actions.length; a++) {
      const ok = limiter.tryAcquire(t0, kinds[k], actions[a], 0.25, 5);
      if (ok) accepted++;
      else rejected++;
      assert.ok(
        limiter.getActiveCount(t0) <= 4,
        `Active monster layers exceeded 4: ${limiter.getActiveCount(t0)}`
      );
    }
  }

  assert.equal(accepted, 4);
  assert.equal(rejected, kinds.length * actions.length - 4);
  assert.equal(limiter.getActiveCount(t0), 4);
});

test('MonsterVoiceLimiter drops incoming sounds while 4 layers are busy and opens slots after completion', () => {
  const limiter = new MonsterVoiceLimiter(MAX_MONSTER_SFX_LAYERS);

  assert.equal(limiter.tryAcquire(1.0, 'shambler', 'attack', 0.2, 4), true);
  assert.equal(limiter.tryAcquire(1.02, 'stalker', 'windup', 0.25, 5), true);
  assert.equal(limiter.tryAcquire(1.04, 'bloat', 'death', 0.35, 6), true);
  assert.equal(limiter.tryAcquire(1.06, 'husk', 'attack', 0.4, 7), true);
  assert.equal(limiter.getActiveCount(1.06), 4);

  // All 4 slots occupied at t=1.10 -> incoming sounds (even boss roar) are dropped cleanly
  assert.equal(limiter.tryAcquire(1.1, 'shrieker', 'attack', 0.2, 4), false);
  assert.equal(limiter.tryAcquire(1.12, 'boss', 'roar', 0.5, 8), false);
  assert.equal(limiter.getActiveCount(1.12), 4);

  // At t=1.21, shambler's 0.2s voice (ended at 1.20) has expired -> 1 slot opens
  assert.equal(limiter.getActiveCount(1.21), 3);
  assert.equal(limiter.tryAcquire(1.21, 'boss', 'roar', 0.5, 8), true);
  assert.equal(limiter.getActiveCount(1.21), 4);

  // Immediately full again until stalker expires at 1.27
  assert.equal(limiter.tryAcquire(1.22, 'shrieker', 'windup', 0.2, 4), false);
  assert.equal(limiter.tryAcquire(1.28, 'shrieker', 'windup', 0.2, 4), true);
  assert.equal(limiter.getActiveCount(1.28), 4);
});

test('MonsterVoiceLimiter culls distant non-boss monsters while keeping distant bosses audible', () => {
  const limiter = new MonsterVoiceLimiter();

  // Beyond 34m non-boss cues are skipped without consuming active voice slots
  assert.equal(limiter.tryAcquire(2.0, 'shambler', 'spawn', 0.25, 34.5), false);
  assert.equal(limiter.tryAcquire(2.0, 'stalker', 'attack', 0.25, 45), false);
  assert.equal(limiter.getActiveCount(2.0), 0);

  // Within audible radius succeeds
  assert.equal(limiter.tryAcquire(2.0, 'stalker', 'attack', 0.25, 18), true);
  assert.equal(limiter.getActiveCount(2.0), 1);

  // Boss cues bypass distance culling so phase transitions/roars always stay audible when a slot is free
  assert.equal(limiter.tryAcquire(2.0, 'boss', 'roar', 0.5, 60), true);
  assert.equal(limiter.getActiveCount(2.0), 2);
});

test('MonsterVoiceLimiter deduplicates rapid identical (kind, action) cues and handles reset cleanly', () => {
  const limiter = new MonsterVoiceLimiter();

  assert.equal(limiter.tryAcquire(5.0, 'shambler', 'hurt', 0.13, 3), true);
  // Within 0.12s hurt cooldown for shambler -> rejected without eating a second slot
  assert.equal(limiter.tryAcquire(5.05, 'shambler', 'hurt', 0.13, 3), false);
  assert.equal(limiter.getActiveCount(5.05), 1);

  // Different archetype within same frame still plays smoothly
  assert.equal(limiter.tryAcquire(5.05, 'husk', 'hurt', 0.13, 4), true);
  assert.equal(limiter.getActiveCount(5.05), 2);

  // Invalid args rejected safely
  assert.equal(limiter.tryAcquire(Number.NaN, 'bloat', 'spawn', 0.2, 4), false);
  assert.equal(limiter.tryAcquire(5.1, 'bloat', 'spawn', 0, 4), false);

  limiter.reset();
  assert.equal(limiter.getActiveCount(5.05), 0);
  assert.equal(limiter.tryAcquire(5.06, 'shambler', 'hurt', 0.13, 3), true);
});
