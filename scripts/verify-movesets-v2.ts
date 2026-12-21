import { LEGACY_CLIP_ALIASES, MOVESETS_V2, resolveClipAlias } from '../src/game/movesetsV2.ts';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    process.exitCode = 1;
  }
}

const classes = Object.values(MOVESETS_V2);
assert(classes.length === 7, `Expected 7 classes, got ${classes.length}`);

const allClips = new Set<string>();
const distinctWindups = new Set<number>();
let minMvPerSec = Infinity;
let maxMvPerSec = -Infinity;

for (const c of classes) {
  const sumMs = c.lightChain.reduce((acc, s) => acc + s.totalMs, 0);
  const sumMv = c.lightChain.reduce((acc, s) => acc + s.mvPercent, 0);
  const mvPerSec = Math.round((sumMv / (sumMs / 1000)) * 10) / 10;

  assert(
    c.lightChain.length === c.hitCount,
    `${c.classId}: lightChain.length (${c.lightChain.length}) !== hitCount (${c.hitCount})`
  );
  assert(
    sumMs === c.totalChainMs,
    `${c.classId}: sumMs (${sumMs}) !== totalChainMs (${c.totalChainMs})`
  );
  assert(
    sumMv === c.totalChainMvPercent,
    `${c.classId}: sumMv (${sumMv}) !== totalChainMvPercent (${c.totalChainMvPercent})`
  );
  assert(
    Math.abs(mvPerSec - c.baseMvPerSec) <= 0.1,
    `${c.classId}: computed mvPerSec (${mvPerSec}) !== baseMvPerSec (${c.baseMvPerSec})`
  );

  minMvPerSec = Math.min(minMvPerSec, mvPerSec);
  maxMvPerSec = Math.max(maxMvPerSec, mvPerSec);

  for (const s of c.lightChain) {
    allClips.add(s.clip);
    distinctWindups.add(s.windupMs);
    assert(
      s.windupMs + s.activeMs + s.recoveryMs === s.totalMs,
      `${c.classId}/${s.id}: windup+active+recovery !== totalMs`
    );
    if (s.hitSplits) {
      const splitSum = s.hitSplits.reduce((a, b) => a + b, 0);
      assert(
        splitSum === s.mvPercent,
        `${c.classId}/${s.id}: hitSplits sum (${splitSum}) !== mvPercent (${s.mvPercent})`
      );
    }
  }

  console.log(
    `OK ${c.classId.padEnd(10)} ${c.hitCount}-hit | ${sumMs}ms | ${sumMv}% MV | ${mvPerSec}%/s | poise ${c.poiseMult.toFixed(2)}x`
  );
}

const windupsSorted = Array.from(distinctWindups).sort((a, b) => a - b);
const minWindup = windupsSorted[0];
const maxWindup = windupsSorted[windupsSorted.length - 1];

assert(minWindup === 55, `Expected min windup 55ms, got ${minWindup}ms`);
assert(maxWindup === 170, `Expected max windup 170ms, got ${maxWindup}ms`);
assert(
  distinctWindups.size === 14,
  `Expected 14 distinct windup values, got ${distinctWindups.size}: ${windupsSorted.join(', ')}`
);
assert(
  minMvPerSec >= 197.8 && maxMvPerSec <= 428.2,
  `Expected MV%/s within [197.8, 428.2], got [${minMvPerSec}, ${maxMvPerSec}]`
);

// Verify exact PDF sigilMax, single-mode charged attacks, and 100 Energy bursts
const expectedSigilMax: Record<string, number> = {
  saber: 6,
  archer: 6,
  lancer: 7,
  rider: 7,
  caster: 7,
  assassin: 7,
  berserker: 7,
};
for (const c of classes) {
  assert(
    c.sigilMax === expectedSigilMax[c.classId],
    `${c.classId}: expected sigilMax ${expectedSigilMax[c.classId]}, got ${c.sigilMax}`
  );
  assert(
    c.chargedAttack.mode === 'single',
    `${c.classId}: expected chargedAttack.mode === 'single', got ${c.chargedAttack.mode}`
  );
  assert(
    c.burstQ.energyCost === 100,
    `${c.classId}: expected burstQ.energyCost === 100, got ${c.burstQ.energyCost}`
  );
}

// Verify all legacy clip aliases resolve to valid v2.0 clips
let unresolved = 0;
for (const [legacy, target] of Object.entries(LEGACY_CLIP_ALIASES)) {
  const resolved = resolveClipAlias(legacy);
  if (!allClips.has(resolved)) {
    console.error(`FAIL: legacy clip "${legacy}" resolved to unknown v2 clip "${resolved}" (expected target "${target}")`);
    unresolved++;
    process.exitCode = 1;
  }
}
assert(unresolved === 0, `Found ${unresolved} unresolved legacy clip aliases`);

// Safety invariants
assert(
  MOVESETS_V2.assassin.skillE.preserveCdIfNoTarget === true &&
    MOVESETS_V2.assassin.skillE.maxSeekRangeM === 26,
  'Assassin E must preserve CD if no target within 26m'
);
assert(
  MOVESETS_V2.rider.safetyFloors?.hpRatioMin === 0.1,
  'Rider Blood Surge must enforce 10% HP safety floor'
);

if (process.exitCode) {
  console.error('v2.0 balance verification FAILED.');
} else {
  console.log(
    `\nALL CHECKS PASSED: 7 classes | ${distinctWindups.size} distinct windups (${minWindup}-${maxWindup}ms) | MV%/s [${minMvPerSec}, ${maxMvPerSec}] | ${Object.keys(LEGACY_CLIP_ALIASES).length} legacy aliases resolved`
  );
}
