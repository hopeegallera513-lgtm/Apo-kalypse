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

test('normal chains, movesets, skills, charges, and bursts stay synchronized and balanced', () => {
  for (const id of CLASS_ORDER) {
    const chain = ATTACK_CHAINS[id];
    const moveset = CHARACTER_MOVESETS[id];
    const skill = SKILLS[id];
    const charge = CHARGE_ATTACKS[id];
    const burst = BURSTS[id];
    const dmgMod = CLASSES[id].mods.damage;

    assert.equal(chain.length, 4, `${id} should have a 4-step combo chain`);
    for (const step of chain) {
      assert.ok(step.dmg >= 0.7 && step.dmg <= 2.6, `${id} step ${step.name} dmg ${step.dmg} out of range`);
    }

    for (const ms of Object.values(moveset.steps)) {
      assert.ok(
        ms.damageMultiplier >= 0.7 && ms.damageMultiplier <= 2.6,
        `${id} moveset step ${ms.id} damageMultiplier ${ms.damageMultiplier} out of range`
      );
    }

    // Effective Skill & Burst multipliers (base dmgMod * ability mult) stay within balanced parity bands
    const effSkill = dmgMod * skill.mult;
    const effCharge = dmgMod * charge.mult;
    const effBurst = dmgMod * burst.mult;

    assert.ok(effSkill >= 1.95 && effSkill <= 2.5, `${id} effective skill mult ${effSkill.toFixed(2)} out of band`);
    assert.ok(effCharge >= 2.05 && effCharge <= 2.9, `${id} effective charge mult ${effCharge.toFixed(2)} out of band`);
    assert.ok(effBurst >= 3.3 && effBurst <= 4.1, `${id} effective burst mult ${effBurst.toFixed(2)} out of band`);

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
