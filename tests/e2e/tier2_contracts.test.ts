import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeStats, createInitialRpg } from '../../src/game/rpg';

const ROOT = path.resolve(import.meta.dirname, '../..');

describe('Tier 2: Interface Contracts & Module Wiring', () => {
  it('RpgState and computeStats produce valid baseline StatBlock', () => {
    const rpg = createInitialRpg();
    const stats = computeStats(rpg, {
      servantClass: 'saber',
      element: 'pyro',
    } as Parameters<typeof computeStats>[1]);

    assert.ok(stats.hp > 0);
    assert.ok(stats.atk > 0);
    assert.ok(stats.def > 0);
    assert.ok(stats.critRate >= 0 && stats.critRate <= 1);
    assert.ok(stats.maxStamina >= 100);
  });

  it('GameEngine.ts exposes setQualityTier, bufferInput, and setCoopPlayerCount contracts', () => {
    const engineSrc = fs.readFileSync(path.join(ROOT, 'src/game/GameEngine.ts'), 'utf-8');
    assert.match(engineSrc, /setQualityTier\s*\(/, 'GameEngine should define setQualityTier');
    assert.match(engineSrc, /bufferInput\s*\(|InputBuffer/, 'GameEngine should wire InputBuffer');
    assert.match(engineSrc, /setCoopPlayerCount\s*\(/, 'GameEngine should define setCoopPlayerCount');
  });

  it('App.tsx wires puzzleState and zoneRegistry without dead imports', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf-8');
    assert.match(appSrc, /createPuzzleObject/, 'App.tsx should reference createPuzzleObject');
    assert.match(appSrc, /getZoneMetadata/, 'App.tsx should reference getZoneMetadata');
  });
});
