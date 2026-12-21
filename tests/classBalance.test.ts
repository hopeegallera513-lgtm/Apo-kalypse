import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, CLASS_ORDER, ELEMENTS, ServantClass } from '../src/game/loadout';
import { ATTACK_CHAINS } from '../src/game/combat';
import { CHARACTER_MOVESETS } from '../src/game/characterMovesets';
import { BURSTS, CHARGE_ATTACKS, SKILLS } from '../src/game/skills';
import { computeClassDamageMultiplier } from '../src/game/classMechanics';
import {
  CLASS_ARCHER,
  CLASS_ASSASSIN,
  CLASS_BERSERKER,
  CLASS_CASTER,
  CLASS_LANCER,
  CLASS_RIDER,
  CLASS_SABER,
  CombatArenaViews,
  computeClassDamageMultFallback,
} from '../src/game/wasm/combatKernel';

const CLASS_CODE: Record<ServantClass, number> = {
  saber: CLASS_SABER,
  archer: CLASS_ARCHER,
  lancer: CLASS_LANCER,
  rider: CLASS_RIDER,
  caster: CLASS_CASTER,
  assassin: CLASS_ASSASSIN,
  berserker: CLASS_BERSERKER,
};

test('all 7 classes stay within tightened late-wave Effective HP bounds (0.90x - 1.25x)', () => {
  for (const id of CLASS_ORDER) {
    const { hp, damageTaken } = CLASSES[id].mods;
    const ehp = hp / damageTaken;
    assert.ok(
      ehp >= 0.9 && ehp <= 1.25,
      `Expected ${id} EHP (${ehp.toFixed(3)}) within [0.90, 1.25]`
    );
  }
});

test('WASM computeClassDamageMultiplier matches TypeScript fallback 1:1 across all 7 classes', () => {
  const scratchViews: CombatArenaViews = {
    zX: new Float32Array(1),
    zZ: new Float32Array(1),
    zHp: new Float32Array(1),
    zRad: new Float32Array(1),
    cHitIdx: new Int32Array(1),
    cHitDirX: new Float32Array(1),
    cHitDirZ: new Float32Array(1),
    cScratchF: new Float32Array(8),
    cScratchI: new Int32Array(8),
  };

  const scenarios = [
    { stacks: 0, maxStacks: 7, distanceToTarget: 4, playerHpRatio: 1.0, targetHpRatio: 0.9, isMoving: false },
    { stacks: 7, maxStacks: 7, distanceToTarget: 15, playerHpRatio: 0.4, targetHpRatio: 0.25, isMoving: true },
    { stacks: 5, maxStacks: 7, distanceToTarget: 10, playerHpRatio: 0.5, targetHpRatio: 0.35, isMoving: true },
    { stacks: 3, maxStacks: 7, distanceToTarget: 7, playerHpRatio: 0.1, targetHpRatio: 0.3, isMoving: false },
  ];

  for (const id of CLASS_ORDER) {
    for (const sc of scenarios) {
      const wasmRes = computeClassDamageMultiplier(
        id,
        { stacks: sc.stacks, maxStacks: sc.maxStacks, timer: 0, label: 'Sigils' },
        {
          distanceToTarget: sc.distanceToTarget,
          playerHpRatio: sc.playerHpRatio,
          targetHpRatio: sc.targetHpRatio,
          isMoving: sc.isMoving,
        }
      );

      computeClassDamageMultFallback(
        scratchViews,
        CLASS_CODE[id],
        sc.stacks,
        sc.maxStacks,
        sc.distanceToTarget,
        sc.playerHpRatio,
        sc.targetHpRatio,
        sc.isMoving ? 1 : 0
      );

      const expectedMult = scratchViews.cScratchF[0];
      const expectedSpecial = scratchViews.cScratchI[0] !== 0;

      assert.ok(
        Math.abs(wasmRes.multiplier - expectedMult) < 1e-5,
        `${id} WASM mult ${wasmRes.multiplier} !== fallback ${expectedMult}`
      );
      assert.equal(
        wasmRes.isSpecialTrigger,
        expectedSpecial,
        `${id} WASM special ${wasmRes.isSpecialTrigger} !== fallback ${expectedSpecial}`
      );
    }
  }
});

import { MOVESETS_V2 } from '../src/game/movesetsV2';

test('normal chains, movesets, skills, charges, and bursts stay synchronized with MOVESETS_V2 and balanced', () => {
  for (const id of CLASS_ORDER) {
    const v2 = MOVESETS_V2[id];
    const chain = ATTACK_CHAINS[id];
    const moveset = CHARACTER_MOVESETS[id];
    const skill = SKILLS[id];
    const charge = CHARGE_ATTACKS[id];
    const burst = BURSTS[id];
    const dmgMod = CLASSES[id].mods.damage;

    assert.equal(chain.length, v2.hitCount, `${id} should have a ${v2.hitCount}-step v2 combo chain`);
    const minBand = id === 'caster' ? 190 : 320;
    const maxBand = id === 'assassin' ? 435 : 400;
    assert.ok(
      v2.baseMvPerSec >= minBand && v2.baseMvPerSec <= maxBand,
      `${id} baseMvPerSec ${v2.baseMvPerSec} out of parity band [${minBand}, ${maxBand}]`
    );

    for (let i = 0; i < chain.length; i++) {
      const step = chain[i];
      const v2Step = v2.lightChain[i];
      assert.equal(step.id, v2Step.id, `${id} step ${i} id mismatch`);
      assert.equal(step.animClip, v2Step.clip, `${id} step ${i} animClip mismatch`);
      assert.equal(step.windupMs, v2Step.windupMs, `${id} step ${i} windupMs mismatch`);
      assert.equal(step.activeMs, v2Step.activeMs, `${id} step ${i} activeMs mismatch`);
      assert.equal(step.recoveryMs, v2Step.recoveryMs, `${id} step ${i} recoveryMs mismatch`);
      assert.equal(step.cancelWindowStartMs, v2Step.cancelWindowStartMs, `${id} step ${i} cancelWindowStartMs mismatch`);
      assert.equal(step.energyGain, v2Step.energyGain, `${id} step ${i} energyGain mismatch`);
      assert.ok(Math.abs(step.dmg - v2Step.mvPercent / 100) < 1e-6, `${id} step ${step.name} dmg mismatch`);
      assert.ok(step.dmg >= 0.6 && step.dmg <= 3.15, `${id} step ${step.name} dmg ${step.dmg} out of range`);

      const ms = moveset.steps[step.id];
      assert.ok(ms, `${id} moveset missing step ${step.id}`);
      assert.equal(ms.animClip, v2Step.clip);
      assert.ok(
        Math.abs(ms.damageMultiplier - v2Step.mvPercent / 100) < 1e-6,
        `${id} moveset step ${ms.id} damageMultiplier mismatch`
      );
    }

    assert.ok(Math.abs(skill.mult - v2.skillE.mvPercent / 100) < 1e-6);
    assert.equal(skill.cd, v2.skillE.cooldownSec);
    assert.equal(skill.energyGain, v2.skillE.energyGain);

    assert.equal(charge.mode, v2.chargedAttack.mode);
    assert.ok(Math.abs(charge.mult - v2.chargedAttack.mvPercent / 100) < 1e-6);

    assert.ok(Math.abs(burst.mult - v2.burstQ.mvPercent / 100) < 1e-6);
    assert.equal(burst.cd, v2.burstQ.cooldownSec);
    assert.equal(burst.energyCost, 100, `${id} burst energyCost must be 100 per PDF v2.0`);

    const effSkill = dmgMod * skill.mult;
    const effBurst = dmgMod * burst.mult;
    assert.ok(skill.mult >= 1.1 && skill.mult <= 1.75, `${id} skill mult ${skill.mult.toFixed(2)} out of PDF band`);
    assert.ok(burst.mult >= 3.8 && burst.mult <= 4.8, `${id} burst mult ${burst.mult.toFixed(2)} out of PDF band`);
    assert.ok(effSkill >= 1.1 && effSkill <= 2.1, `${id} effective skill mult ${effSkill.toFixed(2)} out of PDF band`);
    assert.ok(effBurst >= 3.7 && effBurst <= 5.6, `${id} effective burst mult ${effBurst.toFixed(2)} out of PDF band`);

    assert.equal(moveset.skills.skill1.damageMultiplier, skill.mult);
    assert.equal(moveset.skills.skill1.cooldownMs, Math.round(skill.cd * 1000));
    assert.equal(moveset.skills.skill2.damageMultiplier, burst.mult);
  }
});

test('elemental modifiers remain unchanged', () => {
  assert.equal(ELEMENTS.pyro.mods.damage, 1.12);
  assert.equal(ELEMENTS.hydro.mods.hp, 1.1);
  assert.equal(ELEMENTS.anemo.mods.speed, 1.08);
  assert.equal(ELEMENTS.electro.mods.cooldown, 0.92);
  assert.equal(ELEMENTS.dendro.mods.hp, 1.05);
  assert.equal(ELEMENTS.cryo.mods.damage, 1.05);
  assert.equal(ELEMENTS.geo.mods.damageTaken, 0.85);
});
