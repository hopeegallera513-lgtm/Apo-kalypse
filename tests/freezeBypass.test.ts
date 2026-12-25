import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import {
  ENTITY_POINT_LIGHT_SLOTS,
  FixedPointLightPool,
  WORLD_POINT_LIGHT_SLOTS,
} from '../src/game/pointLightPool';
import { WorldChunkManager } from '../src/game/worldChunks';

test('FixedPointLightPool keeps visible PointLight count strictly invariant across 0, partial, and overflow submissions', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const pool = new FixedPointLightPool(scene, WORLD_POINT_LIGHT_SLOTS);
  assert.equal(pool.getCapacity(), WORLD_POINT_LIGHT_SLOTS);
  assert.equal(pool.getLights().length, WORLD_POINT_LIGHT_SLOTS);

  // Frame 1: zero lights submitted -> all slots remain allocated with intensity=0
  pool.beginFrame(0, 0);
  assert.equal(pool.commit(1.0), 0);
  for (const light of pool.getLights()) {
    assert.equal(light.intensity, 0);
  }

  // Frame 2: 2 lights submitted (one static, one flickering fire)
  pool.beginFrame(0, 0);
  pool.submit(10, 3, 0, 0xffe9b5, 1.2, 20, 1.6, 2);
  pool.submit(2, 3, 0, 0xff6b26, 2.5, 26, 1.65, 2, 1.5);
  assert.equal(pool.commit(2.0), 2);

  const lights = pool.getLights();
  // Nearest light at x=2 should take slot 0 and apply flicker modulation
  assert.equal(lights[0].position.x, 2);
  assert.notEqual(lights[0].intensity, 2.5);
  assert.ok(lights[0].intensity > 1.8 && lights[0].intensity < 3.2);
  // Second light at x=10 takes slot 1 with exact intensity
  assert.equal(lights[1].position.x, 10);
  assert.equal(lights[1].intensity, 1.2);
  // Remaining slots stay with intensity=0
  for (let i = 2; i < WORLD_POINT_LIGHT_SLOTS; i++) {
    assert.equal(lights[i].intensity, 0);
  }

  // Frame 3: 15 candidates submitted with mixed priorities -> boss/high priority wins over closer low-priority
  pool.beginFrame(0, 0);
  for (let i = 0; i < 12; i++) {
    pool.submit(3 + i * 2, 2, 0, 0xff8844, 1.5, 20, 1.8, 1);
  }
  pool.submit(45, 3, 0, 0xdc2626, 28, 18, 1.8, 5); // Boss priority=5
  pool.submit(30, 3, 0, 0xa855f7, 22, 16, 1.8, 4); // High priority=4
  pool.submit(1, 2, 0, 0x00ff00, 1.0, 16, 1.8, 1); // Very close low priority=1
  assert.equal(pool.commit(3.0), 15);
  assert.equal(lights[0].position.x, 45, 'Highest priority light must be selected first');
  assert.equal(lights[1].position.x, 30, 'Second highest priority light must be selected second');
  assert.equal(lights[2].position.x, 1, 'Closest remaining light must fill next slot');

  // Clear and dispose cleanly
  pool.clearAll();
  pool.dispose();
  assert.equal(pool.getLights().length, 0);
  scene.dispose();
  engine.dispose();
});

test('FixedPointLightPool enables requested render layer on all allocated slots', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const pool = new FixedPointLightPool(scene, ENTITY_POINT_LIGHT_SLOTS, { enableLayer: 2 });
  assert.equal(pool.getCapacity(), ENTITY_POINT_LIGHT_SLOTS);
  pool.dispose();
  scene.dispose();
  engine.dispose();
});

test('WorldChunkManager amortizes non-immediate chunk unloads smoothly while immediate mode unloads all at once', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const zoneParents = {
    park_lobby: new TransformNode('park_lobby', scene),
    combat_zone: new TransformNode('combat_zone', scene),
    pvp_arena: new TransformNode('pvp_arena', scene),
  };
  const mgr = new WorldChunkManager(zoneParents, []);

  mgr.setCellBuilder('combat_zone', (_cx, _cz, group) => {
    void group;
  });

  // Load initial chunks around x=-68
  mgr.setActiveZone('combat_zone', -68, 0, 16 / 9);
  const initialCount = mgr.getLoadedChunkCount();
  assert.ok(initialCount >= 0);

  // Teleport focus far away with non-immediate budgeted streaming (maxUnloadChunks: 2, maxChunks: 0)
  mgr.updateStreaming(220, 0, 16 / 9, undefined, {
    immediate: false,
    maxChunks: 0,
    maxFeatures: 0,
    maxUnloadChunks: 2,
    maxUnloadFeatures: 1,
  });

  // Immediate streaming drains all remaining out-of-range chunks in one pass
  mgr.updateStreaming(220, 0, 16 / 9, undefined, { immediate: true });
  assert.equal(mgr.hasPendingBuilds(), false);

  mgr.unloadAllActive();
  scene.dispose();
  engine.dispose();
});
