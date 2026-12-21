import assert from 'node:assert/strict';
import test from 'node:test';
import { CLASS_ORDER, ELEMENT_ORDER, combineMods } from '../src/game/loadout';
import {
  createInitialRpg,
  equipElementalStone,
  getAvailableStoneCount,
  getEquippedStoneCount,
  getTalentLevel,
  grantGold,
  grantRandomElementalStone,
  levelUpTalent,
  mergeRpgWithDefaults,
  rollKillLoot,
} from '../src/game/rpg';
import {
  MAX_TALENT_LEVEL,
  TALENT_SLOTS,
  buildTalentDetailView,
  getTalentDamageMult,
  getTalentPoiseMult,
  getTalentUpgradeCost,
} from '../src/game/talents';

test('initial state starts plain with zero stones, Lv.1 talents, 200 gold, and empty runes', () => {
  const rpg = createInitialRpg();
  assert.equal(rpg.gold, 200);
  assert.deepEqual(rpg.equippedRunes, { skill: null, charge: null, burst: null });
  for (const slot of TALENT_SLOTS) {
    assert.equal(getTalentLevel(rpg, slot), 1);
    assert.equal(rpg.equippedStones[slot], null);
  }
  for (const el of ELEMENT_ORDER) {
    assert.equal(rpg.elementalStones[el], 0);
  }
});

test('combineMods is strictly neutral across all 7 elements (no hidden global elemental bonus)', () => {
  for (const servantClass of CLASS_ORDER) {
    const base = combineMods({ servantClass, element: 'pyro' });
    for (const element of ELEMENT_ORDER) {
      const m = combineMods({ servantClass, element });
      assert.deepEqual(m, base, `combineMods differed for ${servantClass}/${element}`);
    }
  }
});

test('levelUpTalent upgrades Lv. 1 -> 10 with exact Gold & Shard deduction and caps cleanly', () => {
  let rpg = createInitialRpg();
  // Lv 1 -> 2 costs 120 Gold, 0 Shards (starter has 200 Gold)
  const lv2 = levelUpTalent(rpg, 'normal');
  assert.ok(lv2);
  assert.equal(getTalentLevel(lv2, 'normal'), 2);
  assert.equal(lv2.gold, 80);

  // Insufficient Gold for Lv 2 -> 3 (costs 220)
  assert.equal(levelUpTalent(lv2, 'normal'), null);

  // Fund abundantly and level all the way to 10
  rpg = { ...lv2, gold: 20_000, apoShards: 20 };
  for (let expected = 3; expected <= MAX_TALENT_LEVEL; expected++) {
    const cost = getTalentUpgradeCost(expected - 1);
    assert.ok(cost);
    const prevGold = rpg.gold;
    const prevShards = rpg.apoShards;
    const next = levelUpTalent(rpg, 'normal');
    assert.ok(next, `Failed upgrading to Lv.${expected}`);
    assert.equal(getTalentLevel(next, 'normal'), expected);
    assert.equal(next.gold, prevGold - cost.gold);
    assert.equal(next.apoShards, prevShards - cost.shards);
    rpg = next;
  }

  // Cap enforced
  assert.equal(levelUpTalent(rpg, 'normal'), null);
  assert.ok(Math.abs(getTalentDamageMult(10) - 1.63) < 1e-9);
  assert.ok(Math.abs(getTalentPoiseMult(10) - 1.36) < 1e-9);
});

test('boss kills guarantee 1 random Elemental Stone drop and duplicates stack properly', () => {
  let rpg = createInitialRpg();
  const r1 = rollKillLoot(rpg, true, false, () => 0.0); // pyro
  rpg = r1.next;
  assert.equal(rpg.elementalStones.pyro, 1);
  assert.ok(rpg.gold >= 200 + 150);
  assert.ok(r1.toast?.name.includes('Elemental Stone'));

  const r2 = rollKillLoot(rpg, true, false, () => 0.0); // duplicate pyro
  rpg = r2.next;
  assert.equal(rpg.elementalStones.pyro, 2);

  // Non-boss kill grants gold without guaranteeing stone
  const r3 = rollKillLoot(rpg, false, false, () => 0.99);
  assert.ok(r3.next.gold > rpg.gold);
});

test('equipElementalStone enforces owned stack count, duplicate slotting, and clean removal', () => {
  let rpg = createInitialRpg();
  // Cannot equip stone not owned
  assert.equal(equipElementalStone(rpg, 'normal', 'pyro'), null);

  const g1 = grantRandomElementalStone(rpg, () => 0.0); // pyro x1
  rpg = g1.next;
  assert.equal(getAvailableStoneCount(rpg, 'pyro'), 1);

  const eq1 = equipElementalStone(rpg, 'normal', 'pyro');
  assert.ok(eq1);
  rpg = eq1;
  assert.equal(getEquippedStoneCount(rpg, 'pyro'), 1);
  assert.equal(getAvailableStoneCount(rpg, 'pyro'), 0);

  // Cannot equip second slot with only 1 copy owned
  assert.equal(equipElementalStone(rpg, 'burst', 'pyro'), null);

  // Grant duplicate copy -> second slot works!
  rpg = grantRandomElementalStone(rpg, () => 0.0).next;
  assert.equal(getAvailableStoneCount(rpg, 'pyro'), 1);
  const eq2 = equipElementalStone(rpg, 'burst', 'pyro');
  assert.ok(eq2);
  rpg = eq2;
  assert.equal(getEquippedStoneCount(rpg, 'pyro'), 2);
  assert.equal(getAvailableStoneCount(rpg, 'pyro'), 0);

  // Removing returns stone to satchel
  const removed = equipElementalStone(rpg, 'normal', null);
  assert.ok(removed);
  assert.equal(removed.equippedStones.normal, null);
  assert.equal(getAvailableStoneCount(removed, 'pyro'), 1);

  // GrantGold helper ignores non-positive values
  assert.equal(grantGold(removed, 0).gold, removed.gold);
  assert.equal(grantGold(removed, 75).gold, removed.gold + 75);
});

test('mergeRpgWithDefaults migrates legacy saves safely', () => {
  const legacy = {
    charLevel: 5,
    bankedExp: 1000,
    apoShards: 7,
  };
  const migrated = mergeRpgWithDefaults(legacy);
  assert.equal(migrated.gold, 200);
  assert.equal(migrated.apoShards, 7);
  for (const slot of TALENT_SLOTS) {
    assert.equal(migrated.talentLevels[slot], 1);
    assert.equal(migrated.equippedStones[slot], null);
  }
  for (const el of ELEMENT_ORDER) {
    assert.equal(migrated.elementalStones[el], 0);
  }
});

test('buildTalentDetailView populates prose sections and scaled attributes for all 7 classes × 5 slots', () => {
  for (const servantClass of CLASS_ORDER) {
    for (const slot of TALENT_SLOTS) {
      const view = buildTalentDetailView(servantClass, slot, 4);
      assert.ok(view.title.length > 0);
      assert.ok(view.sections.length > 0, `No Talent Info sections for ${servantClass}/${slot}`);
      assert.ok(view.attributes.length > 0, `No Skill Attributes rows for ${servantClass}/${slot}`);
      assert.equal(view.level, 4);
      for (const attr of view.attributes) {
        assert.ok(attr.label.length > 0 && attr.current.length > 0);
      }
    }
  }
});
