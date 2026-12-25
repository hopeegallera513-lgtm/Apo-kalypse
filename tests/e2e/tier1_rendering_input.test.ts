import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DynamicResolutionScaler } from '../../src/game/dynamicResolution';
import { dampVector3 } from '../../src/game/math/cameraMath';
import { InputBuffer } from '../../src/game/combat/inputBuffer';

describe('Tier 1: DynamicResolutionScaler', () => {
  it('starts at scale 1.0 and returns base resolution', () => {
    const drs = new DynamicResolutionScaler(1920, 1080);
    assert.equal(drs.getScale(), 1.0);
    assert.deepEqual(drs.getTargetResolution(), [1920, 1080]);
  });

  it('steps down by 0.125 after low-FPS frames past cooldown', () => {
    const drs = new DynamicResolutionScaler(1600, 900);
    for (let i = 0; i < 200; i++) {
      drs.onFrameEnd(35);
    }
    assert.equal(drs.getScale(), 0.875);
    assert.deepEqual(drs.getTargetResolution(), [1400, 788]);
  });

  it('clamps minimum scale at 0.5 and recovers after high-FPS frames past cooldown', () => {
    const drs = new DynamicResolutionScaler(1000, 1000);
    // Downscale to 0.5 (4 steps of downscaling, each needing 180 cooldown frames)
    for (let step = 0; step < 4; step++) {
      for (let i = 0; i < 185; i++) {
        drs.onFrameEnd(30);
      }
    }
    assert.equal(drs.getScale(), 0.5);
    assert.deepEqual(drs.getTargetResolution(), [500, 500]);

    // Recover by 1 step (needs 240 cooldown frames at high FPS)
    for (let i = 0; i < 245; i++) {
      drs.onFrameEnd(60);
    }
    assert.equal(drs.getScale(), 0.625);
  });

  it('updates target resolution when setBaseResolution is called', () => {
    const drs = new DynamicResolutionScaler(800, 600);
    drs.setBaseResolution(1280, 720);
    assert.deepEqual(drs.getTargetResolution(), [1280, 720]);
  });
});

describe('Tier 1: CameraMath (dampVector3)', () => {
  it('converges toward target and is frame-rate independent', () => {
    const singleStep = { x: 0, y: 0, z: 0 };
    const twoSteps = { x: 0, y: 0, z: 0 };
    const target = { x: 10, y: 20, z: -5 };

    dampVector3(singleStep, target, 4, 0.5);
    dampVector3(twoSteps, target, 4, 0.25);
    dampVector3(twoSteps, target, 4, 0.25);

    assert.ok(Math.abs(singleStep.x - twoSteps.x) < 1e-9);
    assert.ok(Math.abs(singleStep.y - twoSteps.y) < 1e-9);
    assert.ok(Math.abs(singleStep.z - twoSteps.z) < 1e-9);
  });

  it('leaves vector unchanged when dt=0 or lambda=0', () => {
    const v = { x: 3, y: 4, z: 5 };
    dampVector3(v, { x: 100, y: 100, z: 100 }, 5, 0);
    assert.deepEqual(v, { x: 3, y: 4, z: 5 });

    dampVector3(v, { x: 100, y: 100, z: 100 }, 0, 1.0);
    assert.deepEqual(v, { x: 3, y: 4, z: 5 });
  });
});

describe('Tier 1: InputBuffer', () => {
  it('consumes oldest matching non-expired action in FIFO order', () => {
    const buf = new InputBuffer(150, 8);
    buf.push('attack', 1000);
    buf.push('skill1', 1020);
    assert.equal(buf.size, 2);

    const first = buf.consume(['attack', 'skill1'], 1050);
    assert.equal(first, 'attack');
    assert.equal(buf.size, 1);

    const second = buf.consume(['skill1'], 1060);
    assert.equal(second, 'skill1');
    assert.equal(buf.size, 0);
  });

  it('prunes expired inputs and returns null', () => {
    const buf = new InputBuffer(100, 4);
    buf.push('dodge', 1000);
    assert.equal(buf.peekLatest(1050), 'dodge');
    assert.equal(buf.consume(['dodge'], 1100), null);
    assert.equal(buf.size, 0);
  });

  it('overwrites oldest entry when ring buffer reaches capacity', () => {
    const buf = new InputBuffer(500, 2);
    buf.push('attack', 100);
    buf.push('dodge', 110);
    buf.push('skill1', 120);
    assert.equal(buf.size, 2);
    assert.equal(buf.consume(['attack', 'dodge', 'skill1'], 130), 'dodge');
    assert.equal(buf.consume(['attack', 'dodge', 'skill1'], 130), 'skill1');
  });
});
