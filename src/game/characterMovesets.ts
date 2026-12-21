import { MOVESETS_V2 } from './movesetsV2';

export type CharacterClassId =
  | 'saber'
  | 'archer'
  | 'lancer'
  | 'rider'
  | 'caster'
  | 'assassin'
  | 'berserker';

export type AttackInputType = 'light' | 'heavy' | 'skill1' | 'skill2' | 'dash';

export type HitboxShape =
  | { kind: 'arc'; range: number; angleDeg: number }
  | { kind: 'thrust'; range: number; radius: number }
  | { kind: 'projectile'; speed: number; count: number; spreadDeg: number; pierce?: boolean }
  | { kind: 'aoe'; radius: number; offsetForward: number };

export type ElementalAction = 'none' | 'prime' | 'detonate' | 'prime_and_detonate';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface AttackStepDefinition {
  id: string;
  name: string;
  animClip: string;
  input: 'light' | 'heavy';
  windupMs: number;
  activeMs: number;
  recoveryMs: number;
  cancelWindowStartMs: number;
  damageMultiplier: number;
  hitSplits?: number[];
  staggerForce: number;
  knockbackForce: number;
  forwardLungeSpeed: number;
  hitStopMs: number;
  energyGain: number;
  hyperArmor?: boolean;
  hitbox: HitboxShape;
  elementalAction: ElementalAction;
  nextCombo: Partial<Record<'light' | 'heavy', string>>;
  sfxKey: string;
  fxTrailColor: string;
}

export interface SpecialSkillDefinition {
  id: string;
  slot: 'skill1' | 'skill2';
  name: string;
  animClip: string;
  altAnimClip?: string;
  cooldownMs: number;
  energyCost: number;
  energyGain: number;
  altEnergyGain?: number;
  windupMs: number;
  activeMs: number;
  recoveryMs: number;
  damageMultiplier: number;
  altDamageMultiplier?: number;
  staggerForce: number;
  hitStopMs: number;
  elementalAction: ElementalAction;
  hitbox: HitboxShape;
  mechanicTag:
    | 'parry_riposte'
    | 'wave_cleave'
    | 'arrow_volley'
    | 'starfall_rail'
    | 'rapid_thrust_barrage'
    | 'meteor_lunge'
    | 'grapple_tether'
    | 'spectral_stampede'
    | 'runic_prime_field'
    | 'astral_vortex'
    | 'shadow_blink'
    | 'phantom_zigzag'
    | 'bloodlust_frenzy'
    | 'seismic_cone';
  sfxKey: string;
  fxKey: string;
}

export interface CharacterMoveset {
  classId: CharacterClassId;
  weaponArchetype: string;
  ambushOpenerStepId: string;
  lightRootStepId: string;
  heavyRootStepId: string;
  chargeHoldClip: string;
  chargeReleaseClip: string;
  chargeAltClip?: string;
  execCounterClip: string;
  execCounterMvPercent: number;
  execCounterEnergyGain: number;
  steps: Record<string, AttackStepDefinition>;
  skills: {
    skill1: SpecialSkillDefinition;
    skill2: SpecialSkillDefinition;
  };
}

interface StepCombatFlavor {
  name: string;
  knockbackForce: number;
  forwardLungeSpeed: number;
  hitStopMs: number;
  hyperArmor?: boolean;
  hitbox: HitboxShape;
  elementalAction: ElementalAction;
  sfxKey: string;
  fxTrailColor: string;
}

const STEP_FLAVOR: Record<string, StepCombatFlavor> = {
  // Saber (4-hit)
  saber_l1: {
    name: 'Rising Broadsword Cut',
    knockbackForce: 2.5,
    forwardLungeSpeed: 3.8,
    hitStopMs: 28,
    hitbox: { kind: 'arc', range: 2.9, angleDeg: 118 },
    elementalAction: 'none',
    sfxKey: 'sword_slash_light',
    fxTrailColor: '#60a5fa',
  },
  saber_l2: {
    name: 'Backhand Return Cleave',
    knockbackForce: 3.2,
    forwardLungeSpeed: 4.2,
    hitStopMs: 32,
    hitbox: { kind: 'arc', range: 3.0, angleDeg: 110 },
    elementalAction: 'prime',
    sfxKey: 'sword_slash_mid',
    fxTrailColor: '#93c5fd',
  },
  saber_l3: {
    name: 'Armor-Pierce Lunge Thrust',
    knockbackForce: 5.5,
    forwardLungeSpeed: 6.4,
    hitStopMs: 44,
    hitbox: { kind: 'thrust', range: 3.3, radius: 0.85 },
    elementalAction: 'detonate',
    sfxKey: 'armor_bash_heavy',
    fxTrailColor: '#e2e8f0',
  },
  saber_l4: {
    name: 'Overhead Sovereign Slam',
    knockbackForce: 7.5,
    forwardLungeSpeed: 3.0,
    hitStopMs: 70,
    hyperArmor: true,
    hitbox: { kind: 'aoe', radius: 2.8, offsetForward: 2.0 },
    elementalAction: 'detonate',
    sfxKey: 'sword_slam_radiant',
    fxTrailColor: '#fde047',
  },

  // Archer (4-hit)
  archer_l1: {
    name: 'Snap Recurve Shot',
    knockbackForce: 1.5,
    forwardLungeSpeed: 0,
    hitStopMs: 16,
    hitbox: { kind: 'projectile', speed: 32, count: 1, spreadDeg: 0 },
    elementalAction: 'none',
    sfxKey: 'bow_release_light',
    fxTrailColor: '#4ade80',
  },
  archer_l2: {
    name: 'Dual-Arrow Volley',
    knockbackForce: 2.2,
    forwardLungeSpeed: 0,
    hitStopMs: 20,
    hitbox: { kind: 'projectile', speed: 32, count: 2, spreadDeg: 10.3 },
    elementalAction: 'prime',
    sfxKey: 'bow_release_double',
    fxTrailColor: '#86efac',
  },
  archer_l3: {
    name: 'Backflip Evasive Volley',
    knockbackForce: 4.0,
    forwardLungeSpeed: -8.0,
    hitStopMs: 28,
    hitbox: { kind: 'projectile', speed: 32, count: 3, spreadDeg: 13.75 },
    elementalAction: 'none',
    sfxKey: 'bow_vault_shot',
    fxTrailColor: '#86efac',
  },
  archer_l4: {
    name: 'Piercing Five-Arrow Fan',
    knockbackForce: 5.8,
    forwardLungeSpeed: 0,
    hitStopMs: 42,
    hitbox: { kind: 'projectile', speed: 34, count: 5, spreadDeg: 25.2 },
    elementalAction: 'detonate',
    sfxKey: 'bow_volley_wind',
    fxTrailColor: '#bbf7d0',
  },

  // Lancer (5-hit)
  lancer_l1: {
    name: 'Triple-Jab Opener',
    knockbackForce: 2.0,
    forwardLungeSpeed: 4.8,
    hitStopMs: 22,
    hitbox: { kind: 'thrust', range: 3.9, radius: 0.6 },
    elementalAction: 'none',
    sfxKey: 'lance_multi_stab',
    fxTrailColor: '#f43f5e',
  },
  lancer_l2: {
    name: 'Hook Pull Sweep',
    knockbackForce: -4.8,
    forwardLungeSpeed: 4.5,
    hitStopMs: 28,
    hitbox: { kind: 'arc', range: 3.8, angleDeg: 120 },
    elementalAction: 'prime',
    sfxKey: 'lance_hook_drag',
    fxTrailColor: '#fb7185',
  },
  lancer_l3: {
    name: 'Vaulting Chase Thrust',
    knockbackForce: 3.5,
    forwardLungeSpeed: 6.2,
    hitStopMs: 32,
    hitbox: { kind: 'thrust', range: 4.1, radius: 0.68 },
    elementalAction: 'none',
    sfxKey: 'lance_thrust_fast',
    fxTrailColor: '#e11d48',
  },
  lancer_l4: {
    name: 'Wide Sweep Step',
    knockbackForce: 3.8,
    forwardLungeSpeed: 5.0,
    hitStopMs: 34,
    hitbox: { kind: 'arc', range: 4.0, angleDeg: 145 },
    elementalAction: 'prime',
    sfxKey: 'lance_sweep_whoosh',
    fxTrailColor: '#be123c',
  },
  lancer_l5: {
    name: 'Spiral Pierce Finisher',
    knockbackForce: 7.4,
    forwardLungeSpeed: 10.6,
    hitStopMs: 64,
    hyperArmor: true,
    hitbox: { kind: 'thrust', range: 4.5, radius: 0.9 },
    elementalAction: 'detonate',
    sfxKey: 'lance_spiral_drill',
    fxTrailColor: '#fda4af',
  },

  // Rider (4-hit)
  rider_l1: {
    name: 'Cloakwhip Cutlass Lash',
    knockbackForce: 1.8,
    forwardLungeSpeed: 6.2,
    hitStopMs: 18,
    hitbox: { kind: 'arc', range: 2.6, angleDeg: 110 },
    elementalAction: 'none',
    sfxKey: 'cloak_whip_snap',
    fxTrailColor: '#38bdf8',
  },
  rider_l2: {
    name: 'Reverse Slipstream Arc',
    knockbackForce: 2.6,
    forwardLungeSpeed: 6.8,
    hitStopMs: 24,
    hitbox: { kind: 'arc', range: 3.0, angleDeg: 130 },
    elementalAction: 'prime',
    sfxKey: 'dagger_quick_cut',
    fxTrailColor: '#7dd3fc',
  },
  rider_l3: {
    name: 'Trailblazer Low Slide',
    knockbackForce: 4.5,
    forwardLungeSpeed: 10.0,
    hitStopMs: 36,
    hitbox: { kind: 'arc', range: 3.4, angleDeg: 122 },
    elementalAction: 'none',
    sfxKey: 'slide_gravel_slash',
    fxTrailColor: '#0284c7',
  },
  rider_l4: {
    name: 'Pouch Detonate Slam',
    knockbackForce: 6.5,
    forwardLungeSpeed: 9.2,
    hitStopMs: 56,
    hitbox: { kind: 'aoe', radius: 3.2, offsetForward: 1.6 },
    elementalAction: 'prime_and_detonate',
    sfxKey: 'kinetic_knee_impact',
    fxTrailColor: '#bae6fd',
  },

  // Caster (3-hit)
  caster_l1: {
    name: 'Staff Pulse Orb',
    knockbackForce: 2.0,
    forwardLungeSpeed: 0,
    hitStopMs: 18,
    hitbox: { kind: 'projectile', speed: 15, count: 1, spreadDeg: 0 },
    elementalAction: 'prime',
    sfxKey: 'staff_bolt_cast',
    fxTrailColor: '#a855f7',
  },
  caster_l2: {
    name: 'Prismatic Tri-Orb Weave',
    knockbackForce: 2.5,
    forwardLungeSpeed: -2.0,
    hitStopMs: 24,
    hitbox: { kind: 'projectile', speed: 15, count: 3, spreadDeg: 13.75 },
    elementalAction: 'prime',
    sfxKey: 'staff_twin_orbs',
    fxTrailColor: '#c084fc',
  },
  caster_l3: {
    name: 'Crystal Pillar Detonate',
    knockbackForce: 6.5,
    forwardLungeSpeed: 0,
    hitStopMs: 58,
    hitbox: { kind: 'aoe', radius: 3.8, offsetForward: 4.0 },
    elementalAction: 'detonate',
    sfxKey: 'crystal_pillar_shatter',
    fxTrailColor: '#6366f1',
  },

  // Assassin (5-hit)
  assassin_l1: {
    name: 'Twin Dagger Cross',
    knockbackForce: 1.0,
    forwardLungeSpeed: 4.6,
    hitStopMs: 16,
    hitbox: { kind: 'arc', range: 2.3, angleDeg: 100 },
    elementalAction: 'none',
    sfxKey: 'dagger_slice_1',
    fxTrailColor: '#94a3b8',
  },
  assassin_l2: {
    name: 'Reverse Grip Rend',
    knockbackForce: 1.4,
    forwardLungeSpeed: 5.2,
    hitStopMs: 18,
    hitbox: { kind: 'arc', range: 2.3, angleDeg: 105 },
    elementalAction: 'prime',
    sfxKey: 'dagger_slice_2',
    fxTrailColor: '#cbd5e1',
  },
  assassin_l3: {
    name: 'Twin Scissor Flurry',
    knockbackForce: 2.2,
    forwardLungeSpeed: 6.4,
    hitStopMs: 26,
    hitbox: { kind: 'thrust', range: 2.6, radius: 0.9 },
    elementalAction: 'none',
    sfxKey: 'dagger_scissor_hit',
    fxTrailColor: '#f8fafc',
  },
  assassin_l4: {
    name: 'Flank Pivot Jab',
    knockbackForce: 2.4,
    forwardLungeSpeed: 5.8,
    hitStopMs: 26,
    hitbox: { kind: 'thrust', range: 2.5, radius: 0.8 },
    elementalAction: 'none',
    sfxKey: 'dagger_throw_volley',
    fxTrailColor: '#a855f7',
  },
  assassin_l5: {
    name: 'Eviscerate Shadow Execution',
    knockbackForce: 5.2,
    forwardLungeSpeed: 11.2,
    hitStopMs: 60,
    hitbox: { kind: 'thrust', range: 3.1, radius: 0.85 },
    elementalAction: 'detonate',
    sfxKey: 'dagger_eviscerate_crit',
    fxTrailColor: '#e2e8f0',
  },

  // Berserker (3-hit)
  berserker_l1: {
    name: 'Ravager Cleave',
    knockbackForce: 5.2,
    forwardLungeSpeed: 4.5,
    hitStopMs: 44,
    hyperArmor: true,
    hitbox: { kind: 'arc', range: 3.3, angleDeg: 135 },
    elementalAction: 'none',
    sfxKey: 'heavy_axe_swing',
    fxTrailColor: '#f97316',
  },
  berserker_l2: {
    name: 'Spinning Whirlwind Cleave',
    knockbackForce: 6.8,
    forwardLungeSpeed: 4.8,
    hitStopMs: 54,
    hyperArmor: true,
    hitbox: { kind: 'arc', range: 3.4, angleDeg: 277 },
    elementalAction: 'prime',
    sfxKey: 'heavy_axe_uppercut',
    fxTrailColor: '#fb923c',
  },
  berserker_l3: {
    name: 'Earthshatter Tectonic Slam',
    knockbackForce: 9.4,
    forwardLungeSpeed: 6.0,
    hitStopMs: 88,
    hyperArmor: true,
    hitbox: { kind: 'aoe', radius: 4.8, offsetForward: 2.0 },
    elementalAction: 'detonate',
    sfxKey: 'earthshatter_axe_slam',
    fxTrailColor: '#ef4444',
  },
};

function buildStepsFromV2(classId: CharacterClassId): Record<string, AttackStepDefinition> {
  const v2 = MOVESETS_V2[classId];
  const steps: Record<string, AttackStepDefinition> = {};
  for (let i = 0; i < v2.lightChain.length; i++) {
    const s = v2.lightChain[i];
    const next = v2.lightChain[i + 1];
    const flavor = STEP_FLAVOR[s.id];
    steps[s.id] = {
      id: s.id,
      name: flavor.name,
      animClip: s.clip,
      input: i === v2.lightChain.length - 1 ? 'heavy' : 'light',
      windupMs: s.windupMs,
      activeMs: s.activeMs,
      recoveryMs: s.recoveryMs,
      cancelWindowStartMs: s.cancelWindowStartMs,
      damageMultiplier: s.mvPercent / 100,
      hitSplits: s.hitSplits?.map((v) => v / 100),
      staggerForce: s.poise,
      knockbackForce: flavor.knockbackForce,
      forwardLungeSpeed: flavor.forwardLungeSpeed,
      hitStopMs: flavor.hitStopMs,
      energyGain: s.energyGain,
      hyperArmor: flavor.hyperArmor,
      hitbox: flavor.hitbox,
      elementalAction: flavor.elementalAction,
      nextCombo: next ? { light: next.id } : {},
      sfxKey: flavor.sfxKey,
      fxTrailColor: flavor.fxTrailColor,
    };
  }
  return steps;
}

export const CHARACTER_MOVESETS: Record<CharacterClassId, CharacterMoveset> = {
  saber: {
    classId: 'saber',
    weaponArchetype: MOVESETS_V2.saber.weaponName,
    ambushOpenerStepId: 'saber_l4',
    lightRootStepId: 'saber_l1',
    heavyRootStepId: 'saber_l4',
    chargeHoldClip: 'Saber_ChargeHold',
    chargeReleaseClip: 'Saber_ChargeRelease',
    execCounterClip: 'Saber_ExecCounter',
    execCounterMvPercent: MOVESETS_V2.saber.execCounter.mvPercent,
    execCounterEnergyGain: MOVESETS_V2.saber.execCounter.energyGain,
    steps: buildStepsFromV2('saber'),
    skills: {
      skill1: {
        id: 'saber_aegis_counter',
        slot: 'skill1',
        name: 'Aegis Parry & Riposte',
        animClip: 'Saber_ParryStance',
        altAnimClip: 'Saber_ParryRiposte',
        cooldownMs: Math.round(MOVESETS_V2.saber.skillE.cooldownSec * 1000),
        energyCost: MOVESETS_V2.saber.skillE.energyCost ?? 0,
        energyGain: MOVESETS_V2.saber.skillE.energyGain,
        altEnergyGain: MOVESETS_V2.saber.skillE.altEnergyGain,
        windupMs: 55,
        activeMs: MOVESETS_V2.saber.skillE.parryWindowMs ?? 380,
        recoveryMs: 210,
        damageMultiplier: MOVESETS_V2.saber.skillE.mvPercent / 100,
        altDamageMultiplier: (MOVESETS_V2.saber.skillE.altMvPercent ?? 110) / 100,
        staggerForce: 60,
        hitStopMs: 65,
        elementalAction: 'prime_and_detonate',
        hitbox: { kind: 'arc', range: 3.3, angleDeg: 150 },
        mechanicTag: 'parry_riposte',
        sfxKey: 'parry_clang_gold',
        fxKey: 'fx_saber_parry_flash',
      },
      skill2: {
        id: 'saber_sovereign_arc',
        slot: 'skill2',
        name: 'Sovereign Blade Wave',
        animClip: 'Saber_BurstSovereign',
        cooldownMs: Math.round(MOVESETS_V2.saber.burstQ.cooldownSec * 1000),
        energyCost: MOVESETS_V2.saber.burstQ.energyCost ?? 100,
        energyGain: MOVESETS_V2.saber.burstQ.energyGain,
        windupMs: 260,
        activeMs: 220,
        recoveryMs: 320,
        damageMultiplier: MOVESETS_V2.saber.burstQ.mvPercent / 100,
        staggerForce: 75,
        hitStopMs: 85,
        elementalAction: 'detonate',
        hitbox: { kind: 'projectile', speed: 26, count: 1, spreadDeg: 0, pierce: true },
        mechanicTag: 'wave_cleave',
        sfxKey: 'excalibur_wave_release',
        fxKey: 'fx_saber_golden_crescent',
      },
    },
  },
  archer: {
    classId: 'archer',
    weaponArchetype: MOVESETS_V2.archer.weaponName,
    ambushOpenerStepId: 'archer_l4',
    lightRootStepId: 'archer_l1',
    heavyRootStepId: 'archer_l4',
    chargeHoldClip: 'Archer_ChargeHold',
    chargeReleaseClip: 'Archer_ChargeTier2',
    chargeAltClip: 'Archer_ChargeTier1',
    execCounterClip: 'Archer_ExecCounter',
    execCounterMvPercent: MOVESETS_V2.archer.execCounter.mvPercent,
    execCounterEnergyGain: MOVESETS_V2.archer.execCounter.energyGain,
    steps: buildStepsFromV2('archer'),
    skills: {
      skill1: {
        id: 'archer_gale_volley',
        slot: 'skill1',
        name: 'Gale Arrow Rain',
        animClip: 'Archer_SkillArrowRain',
        cooldownMs: Math.round(MOVESETS_V2.archer.skillE.cooldownSec * 1000),
        energyCost: MOVESETS_V2.archer.skillE.energyCost ?? 0,
        energyGain: MOVESETS_V2.archer.skillE.energyGain,
        windupMs: 130,
        activeMs: 320,
        recoveryMs: 200,
        damageMultiplier: MOVESETS_V2.archer.skillE.mvPercent / 100,
        staggerForce: 20,
        hitStopMs: 24,
        elementalAction: 'prime',
        hitbox: { kind: 'projectile', speed: 68, count: 5, spreadDeg: 8 },
        mechanicTag: 'arrow_volley',
        sfxKey: 'bow_volley_wind',
        fxKey: 'fx_archer_gale_arrows',
      },
      skill2: {
        id: 'archer_starfall_arrow',
        slot: 'skill2',
        name: 'Sky-Rune Barrage',
        animClip: 'Archer_BurstSkyRune',
        cooldownMs: Math.round(MOVESETS_V2.archer.burstQ.cooldownSec * 1000),
        energyCost: MOVESETS_V2.archer.burstQ.energyCost ?? 100,
        energyGain: MOVESETS_V2.archer.burstQ.energyGain,
        windupMs: 240,
        activeMs: 220,
        recoveryMs: 280,
        damageMultiplier: MOVESETS_V2.archer.burstQ.mvPercent / 100,
        staggerForce: 60,
        hitStopMs: 70,
        elementalAction: 'detonate',
        hitbox: { kind: 'projectile', speed: 76, count: 1, spreadDeg: 0, pierce: true },
        mechanicTag: 'starfall_rail',
        sfxKey: 'bow_starfall_impact',
        fxKey: 'fx_archer_arrow_rain',
      },
    },
  },
  lancer: {
    classId: 'lancer',
    weaponArchetype: MOVESETS_V2.lancer.weaponName,
    ambushOpenerStepId: 'lancer_l5',
    lightRootStepId: 'lancer_l1',
    heavyRootStepId: 'lancer_l5',
    chargeHoldClip: 'Lancer_ChargeHold',
    chargeReleaseClip: 'Lancer_ChargeDrill',
    execCounterClip: 'Lancer_ExecCounter',
    execCounterMvPercent: MOVESETS_V2.lancer.execCounter.mvPercent,
    execCounterEnergyGain: MOVESETS_V2.lancer.execCounter.energyGain,
    steps: buildStepsFromV2('lancer'),
    skills: {
      skill1: {
        id: 'lancer_crimson_flurry',
        slot: 'skill1',
        name: 'Crimson Pierce Rush',
        animClip: 'Lancer_SkillPierceRush',
        cooldownMs: Math.round(MOVESETS_V2.lancer.skillE.cooldownSec * 1000),
        energyCost: MOVESETS_V2.lancer.skillE.energyCost ?? 0,
        energyGain: MOVESETS_V2.lancer.skillE.energyGain,
        windupMs: 100,
        activeMs: 360,
        recoveryMs: 200,
        damageMultiplier: MOVESETS_V2.lancer.skillE.mvPercent / 100,
        staggerForce: 48,
        hitStopMs: 42,
        elementalAction: 'prime',
        hitbox: { kind: 'thrust', range: 4.5, radius: 0.9 },
        mechanicTag: 'rapid_thrust_barrage',
        sfxKey: 'lance_flurry_storm',
        fxKey: 'fx_lancer_crimson_afterimages',
      },
      skill2: {
        id: 'lancer_heartseeker_meteor',
        slot: 'skill2',
        name: 'Heartseeker Meteor Crater',
        animClip: 'Lancer_BurstMeteorCrater',
        cooldownMs: Math.round(MOVESETS_V2.lancer.burstQ.cooldownSec * 1000),
        energyCost: MOVESETS_V2.lancer.burstQ.energyCost ?? 100,
        energyGain: MOVESETS_V2.lancer.burstQ.energyGain,
        windupMs: 240,
        activeMs: 240,
        recoveryMs: 280,
        damageMultiplier: MOVESETS_V2.lancer.burstQ.mvPercent / 100,
        staggerForce: 80,
        hitStopMs: 84,
        elementalAction: 'detonate',
        hitbox: { kind: 'aoe', radius: 3.6, offsetForward: 3.5 },
        mechanicTag: 'meteor_lunge',
        sfxKey: 'lance_meteor_boom',
        fxKey: 'fx_lancer_crimson_lance_flare',
      },
    },
  },
  rider: {
    classId: 'rider',
    weaponArchetype: MOVESETS_V2.rider.weaponName,
    ambushOpenerStepId: 'rider_l4',
    lightRootStepId: 'rider_l1',
    heavyRootStepId: 'rider_l4',
    chargeHoldClip: 'Rider_ChargeHold',
    chargeReleaseClip: 'Rider_ChargeGrapple',
    execCounterClip: 'Rider_ExecCounter',
    execCounterMvPercent: MOVESETS_V2.rider.execCounter.mvPercent,
    execCounterEnergyGain: MOVESETS_V2.rider.execCounter.energyGain,
    steps: buildStepsFromV2('rider'),
    skills: {
      skill1: {
        id: 'rider_slipstream_hook',
        slot: 'skill1',
        name: 'Slipstream Lane Slash',
        animClip: 'Rider_SkillLaneSlash',
        cooldownMs: Math.round(MOVESETS_V2.rider.skillE.cooldownSec * 1000),
        energyCost: MOVESETS_V2.rider.skillE.energyCost ?? 0,
        energyGain: MOVESETS_V2.rider.skillE.energyGain,
        windupMs: 75,
        activeMs: 240,
        recoveryMs: 170,
        damageMultiplier: MOVESETS_V2.rider.skillE.mvPercent / 100,
        staggerForce: 34,
        hitStopMs: 32,
        elementalAction: 'prime',
        hitbox: { kind: 'projectile', speed: 48, count: 1, spreadDeg: 0 },
        mechanicTag: 'grapple_tether',
        sfxKey: 'grapple_line_zip',
        fxKey: 'fx_rider_wind_tether',
      },
      skill2: {
        id: 'rider_vanguard_stampede',
        slot: 'skill2',
        name: 'Spectral Steed Stampede',
        animClip: 'Rider_BurstStampede',
        cooldownMs: Math.round(MOVESETS_V2.rider.burstQ.cooldownSec * 1000),
        energyCost: MOVESETS_V2.rider.burstQ.energyCost ?? 100,
        energyGain: MOVESETS_V2.rider.burstQ.energyGain,
        windupMs: 170,
        activeMs: 440,
        recoveryMs: 240,
        damageMultiplier: MOVESETS_V2.rider.burstQ.mvPercent / 100,
        staggerForce: 68,
        hitStopMs: 66,
        elementalAction: 'detonate',
        hitbox: { kind: 'aoe', radius: 3.0, offsetForward: 1.5 },
        mechanicTag: 'spectral_stampede',
        sfxKey: 'spectral_steed_charge',
        fxKey: 'fx_rider_zephyr_aura',
      },
    },
  },
  caster: {
    classId: 'caster',
    weaponArchetype: MOVESETS_V2.caster.weaponName,
    ambushOpenerStepId: 'caster_l3',
    lightRootStepId: 'caster_l1',
    heavyRootStepId: 'caster_l3',
    chargeHoldClip: 'Caster_ChannelLoop',
    chargeReleaseClip: 'Caster_ChannelSurge',
    execCounterClip: 'Caster_ExecCounter',
    execCounterMvPercent: MOVESETS_V2.caster.execCounter.mvPercent,
    execCounterEnergyGain: MOVESETS_V2.caster.execCounter.energyGain,
    steps: buildStepsFromV2('caster'),
    skills: {
      skill1: {
        id: 'caster_runic_sigil',
        slot: 'skill1',
        name: 'Remote Hex Field',
        animClip: 'Caster_SkillHexField',
        cooldownMs: Math.round(MOVESETS_V2.caster.skillE.cooldownSec * 1000),
        energyCost: MOVESETS_V2.caster.skillE.energyCost ?? 0,
        energyGain: MOVESETS_V2.caster.skillE.energyGain,
        windupMs: 150,
        activeMs: 200,
        recoveryMs: 220,
        damageMultiplier: MOVESETS_V2.caster.skillE.mvPercent / 100,
        staggerForce: 28,
        hitStopMs: 26,
        elementalAction: 'prime',
        hitbox: { kind: 'aoe', radius: 4.2, offsetForward: 4.0 },
        mechanicTag: 'runic_prime_field',
        sfxKey: 'runic_sigil_deploy',
        fxKey: 'fx_caster_violet_sigil',
      },
      skill2: {
        id: 'caster_astral_convergence',
        slot: 'skill2',
        name: 'Crystal Spire Implosion',
        animClip: 'Caster_BurstCrystalSpire',
        cooldownMs: Math.round(MOVESETS_V2.caster.burstQ.cooldownSec * 1000),
        energyCost: MOVESETS_V2.caster.burstQ.energyCost ?? 100,
        energyGain: MOVESETS_V2.caster.burstQ.energyGain,
        windupMs: 280,
        activeMs: 260,
        recoveryMs: 290,
        damageMultiplier: MOVESETS_V2.caster.burstQ.mvPercent / 100,
        staggerForce: 72,
        hitStopMs: 85,
        elementalAction: 'prime_and_detonate',
        hitbox: { kind: 'aoe', radius: 5.2, offsetForward: 5.0 },
        mechanicTag: 'astral_vortex',
        sfxKey: 'astral_vortex_implode',
        fxKey: 'fx_caster_astral_nova',
      },
    },
  },
  assassin: {
    classId: 'assassin',
    weaponArchetype: MOVESETS_V2.assassin.weaponName,
    ambushOpenerStepId: 'assassin_l5',
    lightRootStepId: 'assassin_l1',
    heavyRootStepId: 'assassin_l5',
    chargeHoldClip: 'Assassin_ChargeHold',
    chargeReleaseClip: 'Assassin_ChargeFlurry',
    execCounterClip: 'Assassin_ExecCounter',
    execCounterMvPercent: MOVESETS_V2.assassin.execCounter.mvPercent,
    execCounterEnergyGain: MOVESETS_V2.assassin.execCounter.energyGain,
    steps: buildStepsFromV2('assassin'),
    skills: {
      skill1: {
        id: 'assassin_shadow_step',
        slot: 'skill1',
        name: 'Shadow Blink Ambush',
        animClip: 'Assassin_SkillShadowBlink',
        cooldownMs: Math.round(MOVESETS_V2.assassin.skillE.cooldownSec * 1000),
        energyCost: MOVESETS_V2.assassin.skillE.energyCost ?? 0,
        energyGain: MOVESETS_V2.assassin.skillE.energyGain,
        windupMs: 45,
        activeMs: 145,
        recoveryMs: 140,
        damageMultiplier: MOVESETS_V2.assassin.skillE.mvPercent / 100,
        staggerForce: 26,
        hitStopMs: 32,
        elementalAction: 'prime',
        hitbox: { kind: 'thrust', range: 2.8, radius: 0.85 },
        mechanicTag: 'shadow_blink',
        sfxKey: 'shadow_blink_whoosh',
        fxKey: 'fx_assassin_smoke_blink',
      },
      skill2: {
        id: 'assassin_phantom_guillotine',
        slot: 'skill2',
        name: 'Shadow-Dome Flurry',
        animClip: 'Assassin_BurstShadowDome',
        cooldownMs: Math.round(MOVESETS_V2.assassin.burstQ.cooldownSec * 1000),
        energyCost: MOVESETS_V2.assassin.burstQ.energyCost ?? 100,
        energyGain: MOVESETS_V2.assassin.burstQ.energyGain,
        windupMs: 165,
        activeMs: 350,
        recoveryMs: 240,
        damageMultiplier: MOVESETS_V2.assassin.burstQ.mvPercent / 100,
        staggerForce: 56,
        hitStopMs: 78,
        elementalAction: 'detonate',
        hitbox: { kind: 'aoe', radius: 4.5, offsetForward: 2.2 },
        mechanicTag: 'phantom_zigzag',
        sfxKey: 'phantom_blades_shatter',
        fxKey: 'fx_assassin_shadow_slashes',
      },
    },
  },
  berserker: {
    classId: 'berserker',
    weaponArchetype: MOVESETS_V2.berserker.weaponName,
    ambushOpenerStepId: 'berserker_l3',
    lightRootStepId: 'berserker_l1',
    heavyRootStepId: 'berserker_l3',
    chargeHoldClip: 'Berserker_ChannelWhirl',
    chargeReleaseClip: 'Berserker_ChannelCrush',
    execCounterClip: 'Berserker_ExecCounter',
    execCounterMvPercent: MOVESETS_V2.berserker.execCounter.mvPercent,
    execCounterEnergyGain: MOVESETS_V2.berserker.execCounter.energyGain,
    steps: buildStepsFromV2('berserker'),
    skills: {
      skill1: {
        id: 'berserker_bloodlust_roar',
        slot: 'skill1',
        name: 'Molten Warcry',
        animClip: 'Berserker_SkillWarcry',
        cooldownMs: Math.round(MOVESETS_V2.berserker.skillE.cooldownSec * 1000),
        energyCost: MOVESETS_V2.berserker.skillE.energyCost ?? 0,
        energyGain: MOVESETS_V2.berserker.skillE.energyGain,
        windupMs: 135,
        activeMs: 225,
        recoveryMs: 185,
        damageMultiplier: MOVESETS_V2.berserker.skillE.mvPercent / 100,
        staggerForce: 58,
        hitStopMs: 44,
        elementalAction: 'prime',
        hitbox: { kind: 'aoe', radius: 4.0, offsetForward: 1.0 },
        mechanicTag: 'bloodlust_frenzy',
        sfxKey: 'berserker_roar_shockwave',
        fxKey: 'fx_berserker_crimson_roar',
      },
      skill2: {
        id: 'berserker_cataclysm_cleave',
        slot: 'skill2',
        name: 'Cataclysmic Tectonic Cone',
        animClip: 'Berserker_BurstTectonic',
        cooldownMs: Math.round(MOVESETS_V2.berserker.burstQ.cooldownSec * 1000),
        energyCost: MOVESETS_V2.berserker.burstQ.energyCost ?? 100,
        energyGain: MOVESETS_V2.berserker.burstQ.energyGain,
        windupMs: 290,
        activeMs: 230,
        recoveryMs: 320,
        damageMultiplier: MOVESETS_V2.berserker.burstQ.mvPercent / 100,
        staggerForce: 95,
        hitStopMs: 95,
        elementalAction: 'detonate',
        hitbox: { kind: 'aoe', radius: 4.8, offsetForward: 2.8 },
        mechanicTag: 'seismic_cone',
        sfxKey: 'cataclysm_ground_fissure',
        fxKey: 'fx_berserker_magma_fissure',
      },
    },
  },
};
