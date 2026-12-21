import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASS_ORDER } from '../src/game/loadout';
import { CHARACTER_MOVESETS } from '../src/game/characterMovesets';
import { MOVESETS_V2, LEGACY_CLIP_ALIASES } from '../src/game/movesetsV2';
import { EXTRA_LEGACY_CLIP_ALIASES } from '../src/game/characterClipsV2';
import { buildHumanoidRig, CharacterRigAnimator } from '../src/game/characterRig';

test('every Servant class rig compiles full v2.0 locomotion, light-chain, charge/channel, skill, burst, and counter clips', () => {
  for (const id of CLASS_ORDER) {
    const rig = buildHumanoidRig(id);
    const animator = new CharacterRigAnimator(rig);
    const v2 = MOVESETS_V2[id];
    const ms = CHARACTER_MOVESETS[id];

    // Core class locomotion clips
    for (const coreClip of ['Idle', 'Walk', 'Run', 'Dash', 'HitReact', 'Showcase_weapon', 'Showcase_runes', 'finisher']) {
      assert.ok(rig.clips[coreClip], `${id} missing core clip ${coreClip}`);
      assert.ok(rig.clips[coreClip].tracks.length >= 4, `${id} clip ${coreClip} has too few bone tracks`);
    }

    // All v2.0 light-chain clips
    for (const step of v2.lightChain) {
      assert.ok(rig.clips[step.clip], `${id} missing v2 light-chain clip ${step.clip}`);
      assert.ok(rig.clips[step.clip].tracks.length >= 6, `${id} clip ${step.clip} missing articulated bone tracks`);
    }

    // Charge / channel, Skill E, Burst Q, Execution Counter
    const expectedSpecials = [
      ms.chargeHoldClip,
      ms.chargeReleaseClip,
      ms.chargeAltClip,
      ms.skills.skill1.animClip,
      ms.skills.skill1.altAnimClip,
      ms.skills.skill2.animClip,
      ms.execCounterClip,
    ].filter((c): c is string => Boolean(c));

    for (const clipName of expectedSpecials) {
      assert.ok(rig.clips[clipName], `${id} missing v2 combat clip ${clipName}`);
      assert.ok(rig.clips[clipName].tracks.length >= 4, `${id} special clip ${clipName} missing bone tracks`);
    }

    // Off-hand / prop bone tracks on showcase/class-signature clips
    if (id === 'caster') {
      const crystalHasTrack = rig.clips.Idle.tracks.some((tr) => tr.name.startsWith('Staff_Crystal.'));
      assert.ok(crystalHasTrack, 'caster Idle should animate Staff_Crystal');
    }
    if (id === 'assassin' || id === 'archer') {
      const offHandClip = id === 'assassin' ? 'Assassin_Dagger_Cross' : 'archer_11';
      const hasWeaponL = rig.clips[offHandClip].tracks.some(
        (tr) => tr.name.startsWith('Weapon_L.') || tr.name.startsWith('Hand_L.')
      );
      assert.ok(hasWeaponL, `${id} ${offHandClip} should animate left hand / off-hand weapon`);
    }

    // Animator loop state & alias resolution
    animator.setCombatLoopState('charge_hold');
    animator.update(0.016, 0, false, 0);
    if (id === 'caster' || id === 'berserker') {
      animator.setCombatLoopState('channel');
      animator.update(0.016, 0, false, 0);
    }
    if (id === 'saber') {
      animator.setCombatLoopState('parry_stance');
      animator.update(0.016, 0, false, 0);
    }
    animator.setCombatLoopState('none');
    animator.playOneShot('finisher', 0.35);
    animator.update(0.016, 0, false, 0);
  }
});

test('all legacy light-chain and special clip aliases resolve cleanly across classes', () => {
  const rigs = Object.fromEntries(CLASS_ORDER.map((id) => [id, new CharacterRigAnimator(buildHumanoidRig(id))]));

  const prefixToClass = (name: string): (typeof CLASS_ORDER)[number] => {
    const lower = name.toLowerCase();
    for (const id of CLASS_ORDER) {
      if (lower.startsWith(id)) return id;
    }
    return 'saber';
  };

  for (const [legacy, target] of Object.entries(LEGACY_CLIP_ALIASES)) {
    const cls = prefixToClass(legacy);
    const resolved = rigs[cls].resolveClip(legacy);
    assert.equal(resolved, target, `Legacy alias ${legacy} resolved to ${resolved} instead of ${target}`);
  }

  for (const [legacy, target] of Object.entries(EXTRA_LEGACY_CLIP_ALIASES)) {
    const cls = prefixToClass(legacy);
    const resolved = rigs[cls].resolveClip(legacy);
    assert.equal(resolved, target, `Extra legacy alias ${legacy} resolved to ${resolved} instead of ${target}`);
  }
});
