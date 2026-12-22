import type { CharacterClassId } from './characterMovesets';

export interface MovesetV2HitStep {
  id: string;
  clip: string;
  /** Engine multiplier percent (final ATK% = mvPercent * 0.90). */
  mvPercent: number;
  /** Displayed PDF ATK% per hit (or per arrow/orb where noted). */
  pdfAtkPercent: number;
  hitSplits?: number[];
  windupMs: number;
  activeMs: number;
  totalMs: number;
  recoveryMs: number;
  cancelWindowStartMs: number;
  /** Unscaled base poise value (multiplied by class poiseMult in resolveAttackStepPoiseDamage). */
  poise: number;
  energyGain: number;
  notes?: string;
}

export interface ChargedAttackV2Spec {
  mode: 'single' | 'empower' | 'two_tier' | 'multi_hit' | 'grapple' | 'channel';
  mvPercent: number;
  empoweredMvPercent?: number;
  tier1MvPercent?: number;
  tier1Ms?: number;
  tier2MvPercent?: number;
  tier2Ms?: number;
  holdMs: number;
  durationMs: number;
  cooldownMs: number;
  staminaCost?: number;
  energyRefundOnHit?: number;
  overdriveDmgBonus?: number;
  sweetSpotDmgBonus?: number;
  poiseBonus?: number;
  tickMs?: number;
  tickMvPercent?: number;
  staminaGated?: boolean;
  hitSplits?: number[];
}

export interface SkillV2Spec {
  mvPercent: number;
  altMvPercent?: number;
  cooldownSec: number;
  energyGain: number;
  altEnergyGain?: number;
  energyCost?: number;
  maxSeekRangeM?: number;
  preserveCdIfNoTarget?: boolean;
  parryWindowMs?: number;
  perfectParryWindowMs?: number;
  slowPercent?: number;
  defIgnore?: number;
  notes?: string;
}

export interface ClassMovesetV2 {
  classId: CharacterClassId;
  archetype: string;
  weaponName: string;
  weaponStat: string;
  poiseMult: number;
  sigilMax: number;
  hitCount: 3 | 4 | 5;
  totalChainMs: number;
  totalChainMvPercent: number;
  baseMvPerSec: number;
  lightChain: MovesetV2HitStep[];
  chargedAttack: ChargedAttackV2Spec;
  skillE: SkillV2Spec;
  burstQ: SkillV2Spec;
  /** Base execution multiplier percent (final = execCounter.mvPercent/100 + 0.25 * poiseBreakerRank). */
  execCounter: { mvPercent: number; energyGain: number; minAtkPercent: number; maxAtkPercent: number };
  passiveName: string;
  passiveRole: string;
  safetyFloors?: { hpRatioMin?: number };
}

/**
 * Backward-compatible alias map from legacy / prior v2 draft clip IDs to the
 * canonical PDF Overhaul v2.0 clip IDs.
 */
export const LEGACY_CLIP_ALIASES: Record<string, string> = {
  // Saber
  Saber_Slash_R2L: 'Saber_Slash_L2R_Up',
  Saber_RisingCut: 'Saber_Slash_L2R_Up',
  Saber_BackhandGuard: 'saber_12',
  Saber_Gauntlet_Bash: 'saber_lunge_thrust',
  Saber_CrossPommel: 'saber_lunge_thrust',
  Saber_Thrust_Heavy: 'saber_lunge_thrust',
  Saber_SovereignArc: 'Saber_Overhead_Slam',
  // Archer
  Archer_SnapShot: 'archer_11',
  Archer_QuickSnap: 'archer_11',
  Archer_TwinShot: 'archer_12',
  Archer_TwinLoose: 'archer_12',
  Archer_FlipVolley: 'Archer_BackflipShot',
  // Lancer
  Lancer_Thrust_1: 'Lancer_TripleJab',
  Lancer_TriFang: 'Lancer_TripleJab',
  Lancer_BarbedHook: 'Lancer_HookPull',
  Lancer_ViperThrust: 'lancer_13',
  Lancer_Sweep_Wide: 'lancer_sweep_step',
  Lancer_ShaftSweep: 'lancer_sweep_step',
  Lancer_SpiralVault: 'Lancer_SpiralPierce',
  // Rider
  Rider_KnifeSlash: 'Rider_Cloakwhip',
  Rider_QuickDraw: 'Rider_Cloakwhip',
  Rider_CloakWhip: 'Rider_Cloakwhip',
  Rider_SlipstreamCross: 'rider_12',
  Rider_VaultKnee: 'Rider_PouchDetonate',
  // Caster
  Caster_Bolt_1: 'Caster_StaffPulse',
  Caster_ArcaneBolt: 'Caster_StaffPulse',
  Caster_TwinOrbs: 'caster_12',
  Caster_AmethystFlurry: 'caster_12',
  caster_13: 'Caster_PillarDetonate',
  Caster_CrystalPop: 'Caster_PillarDetonate',
  // Assassin
  Assassin_Dagger_L: 'Assassin_Dagger_Cross',
  Assassin_ViperCross: 'Assassin_Dagger_Cross',
  Assassin_ReverseRend: 'assassin_12',
  Assassin_ThrowDirks: 'assassin_pivot_jab',
  Assassin_ShadowSpin: 'assassin_pivot_jab',
  Assassin_Heartstop: 'Assassin_Eviscerate',
  // Berserker
  Berserker_AxeCleave: 'berserker_11',
  Berserker_RavagerCleave: 'berserker_11',
  Berserker_AxeUppercut: 'Berserker_Whirlwind',
  Berserker_ShoulderBash: 'Berserker_Whirlwind',
  berserker_12: 'Berserker_Whirlwind',
  Berserker_SeismicSlam: 'Berserker_Earthshatter',
};

export function resolveClipAlias(clipId: string): string {
  return LEGACY_CLIP_ALIASES[clipId] ?? clipId;
}

export const MOVESETS_V2: Record<CharacterClassId, ClassMovesetV2> = {
  saber: {
    classId: 'saber',
    archetype: 'Vanguard Broadsword',
    weaponName: 'Caliburn Broadsword',
    weaponStat: 'CRIT Rate +8%',
    poiseMult: 1.05,
    sigilMax: 6,
    hitCount: 4,
    totalChainMs: 1620,
    totalChainMvPercent: 605,
    baseMvPerSec: 373.5,
    lightChain: [
      { id: 'saber_l1', clip: 'Saber_Slash_L2R_Up', mvPercent: 105, pdfAtkPercent: 95, windupMs: 80, activeMs: 120, totalMs: 350, recoveryMs: 150, cancelWindowStartMs: 200, poise: 18, energyGain: 4, notes: 'Safe early cancel into Parry (E)' },
      { id: 'saber_l2', clip: 'saber_12', mvPercent: 120, pdfAtkPercent: 108, windupMs: 80, activeMs: 125, totalMs: 360, recoveryMs: 155, cancelWindowStartMs: 205, poise: 18, energyGain: 4, notes: 'Elemental Prime' },
      { id: 'saber_l3', clip: 'saber_lunge_thrust', mvPercent: 150, pdfAtkPercent: 135, windupMs: 90, activeMs: 135, totalMs: 390, recoveryMs: 165, cancelWindowStartMs: 225, poise: 21, energyGain: 5, notes: 'Elemental Detonate thrust (1.25x)' },
      { id: 'saber_l4', clip: 'Saber_Overhead_Slam', mvPercent: 230, pdfAtkPercent: 207, windupMs: 105, activeMs: 175, totalMs: 520, recoveryMs: 240, cancelWindowStartMs: 280, poise: 46, energyGain: 8, notes: '0.34m hop + pierce_wave (14 m/s, 1.4x fin)' },
    ],
    chargedAttack: {
      mode: 'single',
      mvPercent: 145,
      holdMs: 260,
      durationMs: 240,
      cooldownMs: 320,
      staminaCost: 55,
      energyRefundOnHit: 10,
      overdriveDmgBonus: 0.24,
    },
    skillE: {
      mvPercent: 110,
      altMvPercent: 110,
      cooldownSec: 6.0,
      energyGain: 18,
      altEnergyGain: 30,
      parryWindowMs: 380,
      perfectParryWindowMs: 150,
      notes: 'Parry stance; Perfect Parry (150ms): 0 DMG, 45% Enemy Poise, +3 Sigils, +15 Stamina, 35% DEF->ATK (6s), L4 skip + 10m×2.6m wave',
    },
    burstQ: {
      mvPercent: 380,
      cooldownSec: 16.0,
      energyGain: 0,
      energyCost: 100,
      notes: '7× lightPillars (620ms) + 560ms beam (1.15x radius forward), Supernova Seal +25%',
    },
    execCounter: { mvPercent: 185, energyGain: 15, minAtkPercent: 210, maxAtkPercent: 235 },
    passiveName: 'Aegis Resonance',
    passiveRole: 'Perfect Parry grants 3 Aegis Sigils, +15 Stamina, 35% DEF->ATK for 6s; normals cancel into E during recovery',
  },
  archer: {
    classId: 'archer',
    archetype: 'Mobile Recurve Skirmisher',
    weaponName: 'Highland Recurve Bow',
    weaponStat: 'ATK% +12%',
    poiseMult: 0.9,
    sigilMax: 6,
    hitCount: 4,
    totalChainMs: 1420,
    totalChainMvPercent: 520,
    baseMvPerSec: 366.2,
    lightChain: [
      { id: 'archer_l1', clip: 'archer_11', mvPercent: 98, pdfAtkPercent: 88, windupMs: 65, activeMs: 95, totalMs: 290, recoveryMs: 130, cancelWindowStartMs: 160, poise: 18, energyGain: 4, notes: 'arrow ×1 (32 m/s, homingRate 7)' },
      { id: 'archer_l2', clip: 'archer_12', mvPercent: 107, pdfAtkPercent: 96, windupMs: 70, activeMs: 105, totalMs: 310, recoveryMs: 135, cancelWindowStartMs: 175, poise: 18, energyGain: 5, notes: 'arrow ×2 (32 m/s, 0.18 rad fan, Prime)' },
      { id: 'archer_l3', clip: 'Archer_BackflipShot', mvPercent: 128, pdfAtkPercent: 115, windupMs: 70, activeMs: 115, totalMs: 340, recoveryMs: 155, cancelWindowStartMs: 185, poise: 18, energyGain: 6, notes: 'Recoil -1.45m, Hop 0.28m, 120ms evade, arrow ×3 (0.24 rad)' },
      { id: 'archer_l4', clip: 'archer_piercing_shot', mvPercent: 187, pdfAtkPercent: 168, windupMs: 85, activeMs: 160, totalMs: 480, recoveryMs: 235, cancelWindowStartMs: 245, poise: 46, energyGain: 8, notes: 'Detonate, arrow ×5 (34 m/s, 0.44 rad fan, 1.4x fin)' },
    ],
    chargedAttack: {
      mode: 'single',
      mvPercent: 185,
      holdMs: 350,
      durationMs: 280,
      cooldownMs: 360,
      staminaCost: 60,
      sweetSpotDmgBonus: 0.2,
    },
    skillE: {
      mvPercent: 150,
      cooldownSec: 7.5,
      energyGain: 22,
      slowPercent: 0.2,
      notes: '6× falling arrow beams (45ms stagger, 550ms ring), radius 7m, primes & slows 20%',
    },
    burstQ: {
      mvPercent: 410,
      cooldownSec: 15.0,
      energyGain: 0,
      energyCost: 100,
      notes: '8× sky beams (40ms stagger, 850ms sky rune 6.5m)',
    },
    execCounter: { mvPercent: 165, energyGain: 12, minAtkPercent: 190, maxAtkPercent: 215 },
    passiveName: "Hawk's Cadence",
    passiveRole: '8m-18m Sweet Spot grants +25% CRIT Rate & refunds 8 Stamina/volley; L3 backflip grants 120ms evade window',
  },
  lancer: {
    classId: 'lancer',
    archetype: 'High-Momentum Polearm',
    weaponName: 'Crimson Gae Spear',
    weaponStat: 'Energy Recharge +14%',
    poiseMult: 1.15,
    sigilMax: 7,
    hitCount: 5,
    totalChainMs: 1840,
    totalChainMvPercent: 713,
    baseMvPerSec: 387.5,
    lightChain: [
      { id: 'lancer_l1', clip: 'Lancer_TripleJab', mvPercent: 107, pdfAtkPercent: 96, hitSplits: [36, 35, 36], windupMs: 75, activeMs: 125, totalMs: 320, recoveryMs: 120, cancelWindowStartMs: 200, poise: 18, energyGain: 4, notes: '32%×3 streaks (30ms stagger), Lunge 0.95m' },
      { id: 'lancer_l2', clip: 'Lancer_HookPull', mvPercent: 113, pdfAtkPercent: 102, windupMs: 80, activeMs: 120, totalMs: 340, recoveryMs: 140, cancelWindowStartMs: 200, poise: 18, energyGain: 4, notes: 'Pulls foes inward 1.2m, Prime' },
      { id: 'lancer_l3', clip: 'lancer_13', mvPercent: 131, pdfAtkPercent: 118, windupMs: 85, activeMs: 125, totalMs: 350, recoveryMs: 140, cancelWindowStartMs: 210, poise: 18, energyGain: 5, notes: 'Lunge 1.35m, Hop 0.20m, Velocity +1' },
      { id: 'lancer_l4', clip: 'lancer_sweep_step', mvPercent: 142, pdfAtkPercent: 128, windupMs: 80, activeMs: 120, totalMs: 330, recoveryMs: 130, cancelWindowStartMs: 200, poise: 18, energyGain: 5, notes: 'Lunge 1.1m, Prime' },
      { id: 'lancer_l5', clip: 'Lancer_SpiralPierce', mvPercent: 220, pdfAtkPercent: 198, windupMs: 95, activeMs: 175, totalMs: 500, recoveryMs: 230, cancelWindowStartMs: 270, poise: 46, energyGain: 8, notes: 'Lunge 3.4m, Detonate, pierce_wave (14 m/s, 1.55x)' },
    ],
    chargedAttack: {
      mode: 'single',
      mvPercent: 165,
      holdMs: 300,
      durationMs: 320,
      cooldownMs: 360,
    },
    skillE: {
      mvPercent: 175,
      cooldownSec: 6.5,
      energyGain: 20,
      notes: '12m×3.0m obstacle-phasing dash, 3× slashArc (55ms stagger, 350ms beam), maxes Velocity stacks',
    },
    burstQ: {
      mvPercent: 425,
      cooldownSec: 14.0,
      energyGain: 0,
      energyCost: 100,
      defIgnore: 0.4,
      notes: '11m dive (460ms), ignores 40% Enemy DEF, meteor beam + 3× arcs (70ms stagger)',
    },
    execCounter: { mvPercent: 175, energyGain: 12, minAtkPercent: 200, maxAtkPercent: 225 },
    passiveName: 'Spear Velocity',
    passiveRole: 'Every 1.5m combat travel grants +1 Velocity stack (+6% Armor Shred, up to 30% for 5s)',
  },
  rider: {
    classId: 'rider',
    archetype: 'Cavalry Cutlass Rusher',
    weaponName: 'Golden Bridle Cutlass',
    weaponStat: 'Energy Recharge +16%',
    poiseMult: 1.0,
    sigilMax: 7,
    hitCount: 4,
    totalChainMs: 1480,
    totalChainMvPercent: 571,
    baseMvPerSec: 385.8,
    lightChain: [
      { id: 'rider_l1', clip: 'Rider_Cloakwhip', mvPercent: 98, pdfAtkPercent: 88, windupMs: 70, activeMs: 100, totalMs: 290, recoveryMs: 120, cancelWindowStartMs: 170, poise: 18, energyGain: 4, notes: 'Lunge 1.6m' },
      { id: 'rider_l2', clip: 'rider_12', mvPercent: 115, pdfAtkPercent: 104, windupMs: 70, activeMs: 110, totalMs: 320, recoveryMs: 140, cancelWindowStartMs: 180, poise: 18, energyGain: 4, notes: 'Lunge 1.75m, Prime' },
      { id: 'rider_l3', clip: 'Rider_LowSlide', mvPercent: 142, pdfAtkPercent: 128, windupMs: 75, activeMs: 125, totalMs: 360, recoveryMs: 160, cancelWindowStartMs: 200, poise: 18, energyGain: 5, notes: 'Lunge 2.2m, Hop 0.16m, low hurtbox evades high hits' },
      { id: 'rider_l4', clip: 'Rider_PouchDetonate', mvPercent: 216, pdfAtkPercent: 194, windupMs: 85, activeMs: 175, totalMs: 510, recoveryMs: 250, cancelWindowStartMs: 260, poise: 46, energyGain: 7, notes: 'Lunge 2.6m, Hop 0.28m, 360° Prime & Detonate' },
    ],
    chargedAttack: {
      mode: 'single',
      mvPercent: 155,
      holdMs: 280,
      durationMs: 360,
      cooldownMs: 360,
    },
    skillE: {
      mvPercent: 150,
      cooldownSec: 7.0,
      energyGain: 24,
      notes: '20m×0.65m narrow beam (380ms beam, 440ms rune), endpoint explosion + ER',
    },
    burstQ: {
      mvPercent: 440,
      cooldownSec: 16.0,
      energyGain: 0,
      energyCost: 100,
      notes: '3× spectralSteed (780ms lead 22 m/s, flanks 21 m/s delayed 70ms)',
    },
    execCounter: { mvPercent: 170, energyGain: 10, minAtkPercent: 195, maxAtkPercent: 220 },
    passiveName: 'Blood Surge Overdrive',
    passiveRole: 'Unlimited stamina in Overdrive paying current HP% down to 10% floor + +40% Dash Speed',
    safetyFloors: { hpRatioMin: 0.1 },
  },
  caster: {
    classId: 'caster',
    archetype: 'Arcane Catalyst Controller',
    weaponName: 'Atlas Crystal Staff',
    weaponStat: 'DMG Bonus +14%',
    poiseMult: 0.95,
    sigilMax: 7,
    hitCount: 3,
    totalChainMs: 1380,
    totalChainMvPercent: 273,
    baseMvPerSec: 197.8,
    lightChain: [
      { id: 'caster_l1', clip: 'Caster_StaffPulse', mvPercent: 107, pdfAtkPercent: 96, windupMs: 95, activeMs: 115, totalMs: 350, recoveryMs: 140, cancelWindowStartMs: 210, poise: 18, energyGain: 4, notes: 'magic_orb ×1 homing missile (8.5→28 m/s, arcing dive, zero stamina), Prime' },
      { id: 'caster_l2', clip: 'caster_12', mvPercent: 82, pdfAtkPercent: 74, windupMs: 105, activeMs: 135, totalMs: 410, recoveryMs: 170, cancelWindowStartMs: 240, poise: 18, energyGain: 5, notes: 'magic_orb ×3 homing missiles (distributed/lock, zero stamina), Recoil -0.45m, Prime' },
      { id: 'caster_l3', clip: 'Caster_PillarDetonate', mvPercent: 84, pdfAtkPercent: 76, windupMs: 115, activeMs: 200, totalMs: 620, recoveryMs: 305, cancelWindowStartMs: 315, poise: 46, energyGain: 8, notes: 'Hop 0.25m, 360° Detonate, 4× homing nova missiles + 3× crystalSpire (zero stamina, 1.4x fin)' },
    ],
    chargedAttack: {
      mode: 'single',
      mvPercent: 170,
      holdMs: 360,
      durationMs: 480,
      cooldownMs: 360,
      overdriveDmgBonus: 0.24,
    },
    skillE: {
      mvPercent: 160,
      cooldownSec: 9.0,
      energyGain: 26,
      notes: 'Radius 7m at locked foe (or self), 5× crystalSpire ring (40ms stagger, 760ms runes)',
    },
    burstQ: {
      mvPercent: 460,
      cooldownSec: 18.0,
      energyGain: 0,
      energyCost: 100,
      notes: 'Staggered individual lightning bolts striking every enemy inside the AoE (45ms cadence)',
    },
    execCounter: { mvPercent: 160, energyGain: 12, minAtkPercent: 185, maxAtkPercent: 210 },
    passiveName: 'Prismatic Lock',
    passiveRole: 'Distributed orbs without lock; hard-lock converges all orbs/spires (+12% Detonation DMG/orb, up to +48%)',
  },
  assassin: {
    classId: 'assassin',
    archetype: 'Twin-Dagger Flanker',
    weaponName: 'Dirk of Hundred Faces',
    weaponStat: 'CRIT DMG +22%',
    poiseMult: 0.9,
    sigilMax: 7,
    hitCount: 5,
    totalChainMs: 1240,
    totalChainMvPercent: 531,
    baseMvPerSec: 428.2,
    lightChain: [
      { id: 'assassin_l1', clip: 'Assassin_Dagger_Cross', mvPercent: 69, pdfAtkPercent: 62, windupMs: 55, activeMs: 80, totalMs: 210, recoveryMs: 75, cancelWindowStartMs: 135, poise: 18, energyGain: 3, notes: 'Lunge 0.8m, twin X-cross (30ms), Shadow Mark +1 rear' },
      { id: 'assassin_l2', clip: 'assassin_12', mvPercent: 80, pdfAtkPercent: 72, windupMs: 55, activeMs: 85, totalMs: 220, recoveryMs: 80, cancelWindowStartMs: 140, poise: 18, energyGain: 3, notes: 'Lunge 1.0m, Prime' },
      { id: 'assassin_l3', clip: 'Assassin_ScissorFlurry', mvPercent: 93, pdfAtkPercent: 84, hitSplits: [47, 46], windupMs: 60, activeMs: 90, totalMs: 230, recoveryMs: 80, cancelWindowStartMs: 150, poise: 18, energyGain: 4, notes: 'Lunge 1.35m, twin hit' },
      { id: 'assassin_l4', clip: 'assassin_pivot_jab', mvPercent: 102, pdfAtkPercent: 92, windupMs: 60, activeMs: 85, totalMs: 220, recoveryMs: 75, cancelWindowStartMs: 145, poise: 18, energyGain: 4, notes: 'Lunge 1.1m, shifts 45° toward flank' },
      { id: 'assassin_l5', clip: 'Assassin_Eviscerate', mvPercent: 187, pdfAtkPercent: 168, windupMs: 70, activeMs: 140, totalMs: 360, recoveryMs: 150, cancelWindowStartMs: 210, poise: 46, energyGain: 6, notes: 'Lunge 3.2m, Detonates primers & Shadow Marks' },
    ],
    chargedAttack: {
      mode: 'single',
      mvPercent: 150,
      holdMs: 240,
      durationMs: 400,
      cooldownMs: 360,
      overdriveDmgBonus: 0.24,
    },
    skillE: {
      mvPercent: 165,
      cooldownSec: 5.5,
      energyGain: 16,
      maxSeekRangeM: 26,
      preserveCdIfNoTarget: true,
      notes: 'Max seek 26m, blink 2.2m behind target (CD preserved if none), 5× fan beams + 3× arcs',
    },
    burstQ: {
      mvPercent: 430,
      cooldownSec: 13.0,
      energyGain: 0,
      energyCost: 100,
      notes: '6× slashes (55ms stagger, 740ms shadowDome), +22% base CRIT DMG',
    },
    execCounter: { mvPercent: 190, energyGain: 10, minAtkPercent: 215, maxAtkPercent: 240 },
    passiveName: 'Shadow Mark',
    passiveRole: 'Rear hits apply 1 Shadow Mark; at 3 Marks next hit consumes all for guaranteed CRIT (+60% bonus ATK) + 12 Energy',
  },
  berserker: {
    classId: 'berserker',
    archetype: 'Heavy Cleaver Juggernaut',
    weaponName: 'Herculean Stone Cleaver',
    weaponStat: 'HP% +14%',
    poiseMult: 1.4,
    sigilMax: 7,
    hitCount: 3,
    totalChainMs: 1790,
    totalChainMvPercent: 605,
    baseMvPerSec: 338.0,
    lightChain: [
      { id: 'berserker_l1', clip: 'berserker_11', mvPercent: 150, pdfAtkPercent: 135, windupMs: 130, activeMs: 160, totalMs: 490, recoveryMs: 200, cancelWindowStartMs: 290, poise: 18, energyGain: 6, notes: 'Hyper-Armor, Lunge 0.9m, wide cleave 1.15x reach' },
      { id: 'berserker_l2', clip: 'Berserker_Whirlwind', mvPercent: 183, pdfAtkPercent: 165, windupMs: 140, activeMs: 185, totalMs: 590, recoveryMs: 265, cancelWindowStartMs: 325, poise: 18, energyGain: 6, notes: 'arcCos -0.75 (270°+), Prime, Hyper-Armor' },
      { id: 'berserker_l3', clip: 'Berserker_Earthshatter', mvPercent: 272, pdfAtkPercent: 245, windupMs: 170, activeMs: 220, totalMs: 710, recoveryMs: 320, cancelWindowStartMs: 390, poise: 46, energyGain: 10, notes: 'Hop 0.42m, 360° Detonate, earth_crack (12 m/s) + 3× magmaSpike + 65% 4.8m shockwave' },
    ],
    chargedAttack: {
      mode: 'single',
      mvPercent: 190,
      holdMs: 400,
      durationMs: 520,
      cooldownMs: 360,
      poiseBonus: 0.35,
    },
    skillE: {
      mvPercent: 175,
      cooldownSec: 10.0,
      energyGain: 25,
      notes: 'Radius 7m AoE, 3× expanding shock rings (75ms stagger, 420ms dome)',
    },
    burstQ: {
      mvPercent: 480,
      cooldownSec: 18.0,
      energyGain: 0,
      energyCost: 100,
      notes: '7× magmaSpike fan (40ms stagger, 760ms eruptions)',
    },
    execCounter: { mvPercent: 195, energyGain: 10, minAtkPercent: 220, maxAtkPercent: 245 },
    passiveName: 'Unstoppable Mass',
    passiveRole: 'Hyper-armor during active swings (1.40x poise mult); taking DMG during swing adds +35% Poise DMG; 4.8m shockwave on L3 & Counter',
  },
};
