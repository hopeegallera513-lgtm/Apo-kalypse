import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLoadSnapshot,
  createInitialLoadTasks,
  LoadTaskId,
  resetEngineLoadTasks,
  updateLoadTask,
} from '../src/game/loadingProgress';

test('initial loading tasks sum to weight 100 and start at 0%', () => {
  const tasks = createInitialLoadTasks();
  const totalWeight = tasks.reduce((sum, t) => sum + t.weight, 0);
  assert.equal(totalWeight, 100);

  const snap = computeLoadSnapshot(tasks);
  assert.equal(snap.percent, 0);
  assert.equal(snap.progressRatio, 0);
  assert.equal(snap.isComplete, false);
  assert.equal(snap.completedCount, 0);
  assert.equal(snap.totalCount, tasks.length);
});

test('weighted stage progress advances monotonically and caps at 99% until all stages complete', () => {
  let tasks = createInitialLoadTasks();

  // Save completes (weight 8)
  tasks = updateLoadTask(tasks, 'save', 1, 'Saved profile restored');
  let snap = computeLoadSnapshot(tasks);
  assert.equal(snap.percent, 8);
  assert.equal(snap.completedCount, 1);
  assert.equal(snap.isComplete, false);

  // Portraits load 3 of 7 (weight 6 -> 3/7 * 6 ~= 2.57%)
  tasks = updateLoadTask(tasks, 'portraits', 3 / 7, 'Caching 3 / 7 class artworks');
  // Out-of-order lower fraction must not regress
  tasks = updateLoadTask(tasks, 'portraits', 1 / 7, 'Stale update');
  snap = computeLoadSnapshot(tasks);
  assert.equal(snap.percent, 11);
  assert.equal(snap.completedCount, 1);

  // Active engine step surfaces as activeLabel/detail
  tasks = updateLoadTask(tasks, 'world', 0, 'Building Kidapawan Plaza & Combat sectors', {
    markActive: true,
  });
  snap = computeLoadSnapshot(tasks);
  assert.equal(snap.activeTaskId, 'world');
  assert.equal(snap.activeLabel, 'Constructing Kidapawan World');

  // Complete all but one stage (even at 99.6% weight) -> must NOT hit 100% or isComplete
  const almostAll: LoadTaskId[] = [
    'save',
    'webgl',
    'postfx',
    'palette',
    'world',
    'entities',
    'shadersCombat',
    'shadersLobby',
  ];
  for (const id of almostAll) {
    tasks = updateLoadTask(tasks, id, 1);
  }
  tasks = updateLoadTask(tasks, 'portraits', 0.99);
  snap = computeLoadSnapshot(tasks);
  assert.equal(snap.isComplete, false);
  assert.equal(snap.percent, 99);
  assert.ok(snap.progressRatio < 1);

  // Finishing final stage reaches 100% and marks complete
  tasks = updateLoadTask(tasks, 'portraits', 1, '7 / 7 class artworks cached');
  snap = computeLoadSnapshot(tasks);
  assert.equal(snap.percent, 100);
  assert.equal(snap.progressRatio, 1);
  assert.equal(snap.isComplete, true);
  assert.equal(snap.completedCount, snap.totalCount);
});

test('resetEngineLoadTasks clears engine stages for safe-mode retry while keeping app assets cached', () => {
  let tasks = createInitialLoadTasks();
  tasks = updateLoadTask(tasks, 'save', 1, 'Restored');
  tasks = updateLoadTask(tasks, 'portraits', 1, 'Cached');
  tasks = updateLoadTask(tasks, 'webgl', 1);
  tasks = updateLoadTask(tasks, 'postfx', 0.5, 'Halfway', { markActive: true });

  const reset = resetEngineLoadTasks(tasks);
  const snap = computeLoadSnapshot(reset);

  assert.equal(snap.completedCount, 2);
  assert.equal(snap.percent, 14); // save (8) + portraits (6)
  assert.equal(snap.isComplete, false);

  const webglTask = reset.find((t) => t.id === 'webgl');
  const postfxTask = reset.find((t) => t.id === 'postfx');
  const saveTask = reset.find((t) => t.id === 'save');
  assert.equal(webglTask?.fraction, 0);
  assert.equal(webglTask?.status, 'pending');
  assert.equal(postfxTask?.fraction, 0);
  assert.equal(postfxTask?.status, 'pending');
  assert.equal(saveTask?.fraction, 1);
  assert.equal(saveTask?.status, 'done');
});
