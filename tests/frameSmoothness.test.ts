import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/three-shim';
import { Scene } from '@babylonjs/core/scene';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DynamicResolutionScaler } from '../src/game/dynamicResolution';
import {
  CHUNK_SIZE,
  WorldChunkManager,
  isBoundsVisibleAt07x,
} from '../src/game/worldChunks';
import {
  LOW_RAM_DPR_CAP,
  MAX_FPS,
  MAX_FRAME_DT,
  MIN_FPS,
  SHADOW_MAP_SIZE_LOW_RAM,
} from '../src/game/constants';
import { FpsFailsafeController, FramePacingGate } from '../src/game/fpsFailsafe';
import { updateShadowQualityForTier } from '../src/game/realisticVisuals';

test('DynamicResolutionScaler stays locked at 1.0 under 58-70 FPS jitter and ignores hitches', () => {
  const scaler = new DynamicResolutionScaler(1280, 720, 1.0);

  // Simulate 400 frames hovering between 57 and 70 FPS with occasional single-frame hitches
  for (let i = 0; i < 400; i++) {
    if (i === 50 || i === 150) {
      scaler.onFrameEnd(3); // Pause / tab-switch hitch -> ignored
    } else if (i === 90 || i === 220) {
      scaler.onFrameEnd(25); // Single-frame hiccup -> rejected by rolling median
    } else {
      scaler.onFrameEnd(i % 2 === 0 ? 67 : 59);
    }
  }

  assert.equal(scaler.getScale(), 1.0);
});

test('DynamicResolutionScaler downscales on sustained <44 FPS and recovers on sustained >=57 FPS', () => {
  const scaler = new DynamicResolutionScaler(1280, 720, 1.0);

  // Sustained 36 FPS for >180 frames should step down once by 0.125
  for (let i = 0; i < 185; i++) {
    scaler.onFrameEnd(36);
  }
  assert.equal(scaler.getScale(), 0.875);

  // Immediately after scaling, cooldown resets — 100 frames at 65 FPS should not upscale yet
  for (let i = 0; i < 100; i++) {
    scaler.onFrameEnd(65);
  }
  assert.equal(scaler.getScale(), 0.875);

  // After full 240-frame upscale cooldown at 65 FPS, recovers smoothly back to 1.0
  for (let i = 0; i < 150; i++) {
    scaler.onFrameEnd(65);
  }
  assert.equal(scaler.getScale(), 1.0);
});

test('isBoundsVisibleAt07x respects symmetric lookahead and hysteresis margin', () => {
  const focusX = 0;
  const focusZ = 0;
  const aspect = 16 / 9;

  // Test a box just outside the base frustum edge along +X
  // Find exact boundary where margin=0 is false and margin=CHUNK_SIZE+10 is true
  let edgeX = 24;
  while (isBoundsVisibleAt07x(edgeX, edgeX + 4, -2, 2, 0, 8, focusX, focusZ, aspect, 0)) {
    edgeX += 2;
  }

  assert.equal(
    isBoundsVisibleAt07x(edgeX, edgeX + 4, -2, 2, 0, 8, focusX, focusZ, aspect, 0),
    false
  );
  assert.equal(
    isBoundsVisibleAt07x(edgeX, edgeX + 4, -2, 2, 0, 8, focusX, focusZ, aspect, CHUNK_SIZE + 10),
    true
  );
});

test('WorldChunkManager streams with frame budget and keeps hysteresis chunks without thrashing', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const zoneParents = {
    park_lobby: new TransformNode('park_lobby', scene),
    combat_zone: new TransformNode('combat_zone', scene),
    pvp_arena: new TransformNode('pvp_arena', scene),
  };
  const sharedLods: any[] = [];
  const mgr = new WorldChunkManager(zoneParents, sharedLods);

  let buildCount = 0;
  mgr.setCellBuilder('combat_zone', (_cx, _cz, group) => {
    buildCount++;
    void group;
  });

  // Switch cleanly to combat_zone
  mgr.setActiveZone('combat_zone', -68, 0, 16 / 9);
  const initialChunks = mgr.getLoadedChunkCount();
  assert.ok(initialChunks > 0);
  assert.equal(mgr.hasPendingBuilds(), false);

  // Move significantly to queue multiple new chunks, using budgeted streaming (1 chunk/frame)
  const focusStepX = -150;
  mgr.updateStreaming(focusStepX, 0, 16 / 9, undefined, {
    immediate: false,
    budgetMs: 50,
    maxChunks: 1,
    maxFeatures: 1,
  });

  assert.equal(mgr.hasPendingBuilds(), true, 'Budgeted streaming should leave remaining chunks pending');

  // Drain pending chunks one by one
  let drainSteps = 0;
  while (mgr.hasPendingBuilds() && drainSteps < 100) {
    mgr.updateStreaming(focusStepX, 0, 16 / 9, undefined, {
      immediate: false,
      budgetMs: 50,
      maxChunks: 1,
      maxFeatures: 1,
    });
    drainSteps++;
  }
  assert.equal(mgr.hasPendingBuilds(), false);
  assert.ok(drainSteps >= 1);

  // First combat patrol establishes the outer perimeter; subsequent patrols inside the
  // hysteresis ring must neither unload nor rebuild any chunks (zero thrashing).
  for (let angle = 0; angle < Math.PI * 2; angle += 0.5) {
    mgr.updateStreaming(
      focusStepX + Math.cos(angle) * 5,
      Math.sin(angle) * 5,
      16 / 9,
      undefined,
      { immediate: true }
    );
  }
  const buildsAfterPrime = buildCount;
  const loadedAfterPrime = mgr.getLoadedChunkCount();
  for (let rep = 0; rep < 3; rep++) {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.5) {
      mgr.updateStreaming(
        focusStepX + Math.cos(angle) * 5,
        Math.sin(angle) * 5,
        16 / 9,
        undefined,
        { immediate: false, budgetMs: 2.5, maxChunks: 1, maxFeatures: 1 }
      );
    }
  }
  assert.equal(buildCount, buildsAfterPrime, 'Repeated circling within hysteresis band must not rebuild chunks');
  assert.equal(mgr.getLoadedChunkCount(), loadedAfterPrime, 'Repeated circling must not unload chunks');

  mgr.unloadAllActive();
});

test('30-60 FPS pacing constants bound simulation delta to 1/30s', () => {
  assert.equal(MIN_FPS, 30);
  assert.equal(MAX_FPS, 60);
  assert.ok(Math.abs(MAX_FRAME_DT - 1 / 30) < 1e-9);
});

test('FramePacingGate keeps native 60 Hz smooth without skipping frames and caps 120-144 Hz to 60 FPS', () => {
  const gate60 = new FramePacingGate(60, 1.5);
  let rendered60 = 0;
  for (let i = 0; i < 120; i++) {
    const jitter = (i % 3 === 0 ? -0.9 : i % 3 === 1 ? 0.8 : 0);
    if (gate60.shouldRender(1000 + i * (1000 / 60) + jitter)) {
      rendered60++;
    }
  }
  assert.equal(rendered60, 120, '60 Hz callbacks within vsync jitter must not drop frames');

  const gate120 = new FramePacingGate(60, 1.5);
  let rendered120 = 0;
  const totalCallbacks120 = 240; // 2 seconds at 120 Hz
  for (let i = 0; i < totalCallbacks120; i++) {
    if (gate120.shouldRender(1000 + i * (1000 / 120))) {
      rendered120++;
    }
  }
  assert.ok(rendered120 >= 119 && rendered120 <= 121, `120 Hz must pace cleanly to ~60 FPS (got ${rendered120}/2s)`);

  const gate144 = new FramePacingGate(60, 1.5);
  let rendered144 = 0;
  const totalCallbacks144 = 288; // 2 seconds at 144 Hz
  for (let i = 0; i < totalCallbacks144; i++) {
    if (gate144.shouldRender(1000 + i * (1000 / 144))) {
      rendered144++;
    }
  }
  assert.ok(rendered144 >= 115 && rendered144 <= 122, `144 Hz must pace cleanly to <= 60 FPS (got ${rendered144}/2s)`);
});

test('FpsFailsafeController sheds particles first near 30 FPS and recovers one step at a time at 45+ FPS', () => {
  const ctrl = new FpsFailsafeController();
  assert.equal(ctrl.getLevel(), 0);
  assert.equal(ctrl.getBudget().fxScale, 1.0);
  assert.equal(ctrl.getBudget().renderScale, 1.0);

  // Ignore pause/tab hitches (<= 6 FPS) and occasional single-frame dips
  for (let i = 0; i < 60; i++) {
    if (i === 10 || i === 30) ctrl.onFrameEnd(2);
    else if (i === 20) ctrl.onFrameEnd(24);
    else ctrl.onFrameEnd(58);
  }
  assert.equal(ctrl.getLevel(), 0);

  // Drop near 33 FPS -> Level 1 (particles & FX halved first, tilt-shift & render scale untouched)
  for (let i = 0; i < 60 && ctrl.getLevel() < 1; i++) {
    ctrl.onFrameEnd(33);
  }
  assert.equal(ctrl.getLevel(), 1);
  assert.equal(ctrl.getBudget().fxScale, 0.5);
  assert.equal(ctrl.getBudget().allowAmbientParticles, true);
  assert.equal(ctrl.getBudget().allowTiltShift, true);
  assert.equal(ctrl.getRenderScale(), 1.0);

  // Persistent drop near 31 FPS -> Level 2 (FX 25%, ambient motes & tilt-shift off, render scale still 1.0)
  for (let i = 0; i < 60 && ctrl.getLevel() < 2; i++) {
    ctrl.onFrameEnd(31);
  }
  assert.equal(ctrl.getLevel(), 2);
  assert.equal(ctrl.getBudget().fxScale, 0.25);
  assert.equal(ctrl.getBudget().allowAmbientParticles, false);
  assert.equal(ctrl.getBudget().allowTiltShift, false);
  assert.equal(ctrl.getRenderScale(), 1.0);

  // Emergency floor drop (< 30.5 FPS) -> Level 3 steps down render scale without touching user quality tier
  for (let i = 0; i < 60 && ctrl.getLevel() < 3; i++) {
    ctrl.onFrameEnd(28);
  }
  assert.equal(ctrl.getLevel(), 3);
  assert.equal(ctrl.getRenderScale(), 0.875);

  // Below 45 FPS recovery threshold (e.g. 41 FPS) must hold steady and not oscillate back up
  for (let i = 0; i < 220; i++) {
    ctrl.onFrameEnd(41);
  }
  assert.equal(ctrl.getLevel(), 3);
  assert.equal(ctrl.getRenderScale(), 0.875);

  // Sustained >= 45 FPS restores render scale first, then steps up 3 -> 2 -> 1 -> 0 one stage at a time
  for (let i = 0; i < 185; i++) {
    ctrl.onFrameEnd(48);
  }
  assert.equal(ctrl.getLevel(), 3);
  assert.equal(ctrl.getRenderScale(), 1.0);

  for (let i = 0; i < 185; i++) {
    ctrl.onFrameEnd(48);
  }
  assert.equal(ctrl.getLevel(), 2);

  for (let i = 0; i < 185; i++) {
    ctrl.onFrameEnd(48);
  }
  assert.equal(ctrl.getLevel(), 1);
  assert.equal(ctrl.getBudget().fxScale, 0.5);

  for (let i = 0; i < 185; i++) {
    ctrl.onFrameEnd(48);
  }
  assert.equal(ctrl.getLevel(), 0);
  assert.equal(ctrl.getBudget().fxScale, 1.0);
  assert.equal(ctrl.getBudget().allowTiltShift, true);
});

test('FpsFailsafeController triggers emergency sub-second relief on 13 FPS GPU collapse', () => {
  const ctrl = new FpsFailsafeController();
  let changedAtFrame = -1;
  for (let i = 1; i <= 12; i++) {
    if (ctrl.onFrameEnd(13)) {
      changedAtFrame = i;
      break;
    }
  }
  assert.ok(changedAtFrame > 0 && changedAtFrame <= 10, `Expected relief <= 10 frames, got ${changedAtFrame}`);
  assert.equal(ctrl.getLevel(), 3);
  assert.equal(ctrl.getRenderScale(), 0.75);
});

test('Low-RAM bounds cap DPR to 1.25 and shadow maps to 1024 without disabling shadows', () => {
  assert.equal(LOW_RAM_DPR_CAP, 1.25);
  assert.equal(SHADOW_MAP_SIZE_LOW_RAM, 1024);

  const highLight = new THREE.DirectionalLight();
  updateShadowQualityForTier(highLight, 'high', true, false);
  assert.equal(highLight.castShadow, true);
  assert.equal(highLight.shadow.mapSize.x, 2048);

  const lowRamLight = new THREE.DirectionalLight();
  updateShadowQualityForTier(lowRamLight, 'high', true, true);
  assert.equal(lowRamLight.castShadow, true);
  assert.equal(lowRamLight.shadow.mapSize.x, SHADOW_MAP_SIZE_LOW_RAM);
});

