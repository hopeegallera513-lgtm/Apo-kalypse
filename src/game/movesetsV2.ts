import type { CharacterClassId } from './characterMovesets';

export interface MovesetV2HitStep {
  id: string;
  clip: string;
  mvPercent: number;
  hitSplits?: number[];
  windupMs: number;
  activeMs: number;
  totalMs: number;
  recoveryMs: number;
  cancelWindowStartMs: number;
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
  durationMs?: number;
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
  notes?: string;
}

export interface ClassMovesetV2 {
  classId: CharacterClassId;
  archetype: string;
  weaponName: string;
  weaponStat: string;
  poiseMult: number;
  hitCount: 3 | 4 | 5;
  totalChainMs: number;
  totalChainMvPercent: number;
  baseMvPerSec: number;
  lightChain: MovesetV2HitStep[];
  chargedAttack: ChargedAttackV2Spec;
  skillE: SkillV2Spec;
  burstQ: SkillV2Spec;
  execCounter: { mvPercent: number; energyGain: number };
  passiveRole: string;
  safetyFloors?: { hpRatioMin?: number };
}

/**
 * Backward-compatible alias map from legacy clip IDs to v2.0 clip names.
 * Ensures existing animation state lookups, asset manifests, and procedural
 * rig triggers continue to resolve cleanly during migration.
 */
export const LEGACY_CLIP_ALIASES: Record<string, string> = {
  // Saber
  Saber_Slash_R2L: 'Saber_RisingCut',
  Saber_Slash_L2R_Up: 'Saber_BackhandGuard',
  Saber_Gauntlet_Bash: 'Saber_CrossPommel',
  saber_12: 'Saber_BackhandGuard',
  saber_lunge_thrust: 'Saber_CrossPommel',
  Saber_Thrust_Heavy: 'Saber_CrossPommel',
  Saber_Overhead_Slam: 'Saber_SovereignArc',
  // Archer
  Archer_SnapShot: 'Archer_QuickSnap',
  archer_11: 'Archer_QuickSnap',
  Archer_TwinShot: 'Archer_TwinLoose',
  archer_12: 'Archer_TwinLoose',
  Archer_BackflipShot: 'Archer_FlipVolley',
  archer_piercing_shot: 'Archer_FlipVolley',
  // Lancer
  Lancer_Thrust_1: 'Lancer_ViperThrust',
  Lancer_Sweep_Wide: 'Lancer_ShaftSweep',
  Lancer_TripleJab: 'Lancer_TriFang',
  lancer_13: 'Lancer_TriFang',
  Lancer_HookPull: 'Lancer_BarbedHook',
  Lancer_SpiralPierce: 'Lancer_SpiralVault',
  // Rider
  Rider_KnifeSlash: 'Rider_QuickDraw',
  Rider_Cloakwhip: 'Rider_SlipstreamCross',
  Rider_CloakWhip: 'Rider_SlipstreamCross',
  rider_12: 'Rider_SlipstreamCross',
  Rider_LowSlide: 'Rider_LowSlide',
  Rider_VaultKnee: 'Rider_VaultKnee',
  Rider_PouchDetonate: 'Rider_VaultKnee',
  // Caster
  Caster_Bolt_1: 'Caster_ArcaneBolt',
  Caster_StaffPulse: 'Caster_ArcaneBolt',
  Caster_TwinOrbs: 'Caster_AmethystFlurry',
  caster_12: 'Caster_AmethystFlurry',
  caster_13: 'Caster_CrystalPop',
  Caster_PillarDetonate: 'Caster_CrystalPop',
  // Assassin
  Assassin_Dagger_L: 'Assassin_ViperCross',
  Assassin_Dagger_Cross: 'Assassin_ViperCross',
  assassin_12: 'Assassin_ReverseRend',
  Assassin_ScissorFlurry: 'Assassin_ScissorFlurry',
  Assassin_ThrowDirks: 'Assassin_ShadowSpin',
  Assassin_Eviscerate: 'Assassin_Heartstop',
  // Berserker
  Berserker_AxeCleave: 'Berserker_RavagerCleave',
  berserker_11: 'Berserker_RavagerCleave',
  Berserker_AxeUppercut: 'Berserker_ShoulderBash',
  berserker_12: 'Berserker_ShoulderBash',
  Berserker_Whirlwind: 'Berserker_ShoulderBash',
  Berserker_Earthshatter: 'Berserker_SeismicSlam',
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
    poiseMult: 1.1,
    hitCount: 4,
    totalChainMs: 1630,
    totalChainMvPercent: 560,
    baseMvPerSec: 343.6,
    lightChain: [
      { id: 'saber_l1', clip: 'Saber_RisingCut', mvPercent: 95, windupMs: 70, activeMs: 120, totalMs: 340, recoveryMs: 150, cancelWindowStartMs: 190, poise: 20, energyGain: 4 },
      { id: 'saber_l2', clip: 'Saber_BackhandGuard', mvPercent: 105, windupMs: 70, activeMs: 125, totalMs: 360, recoveryMs: 165, cancelWindowStartMs: 195, poise: 22, energyGain: 4 },
      { id: 'saber_l3', clip: 'Saber_CrossPommel', mvPercent: 125, windupMs: 95, activeMs: 130, totalMs: 390, recoveryMs: 165, cancelWindowStartMs: 225, poise: 30, energyGain: 5 },
      { id: 'saber_l4', clip: 'Saber_SovereignArc', mvPercent: 235, windupMs: 125, activeMs: 180, totalMs: 540, recoveryMs: 235, cancelWindowStartMs: 305, poise: 52, energyGain: 8 },
    ],
    chargedAttack: { mode: 'empower', mvPercent: 195, empoweredMvPercent: 390, durationMs: 680 },
    skillE: { mvPercent: 260, altMvPercent: 410, cooldownSec: 6.0, energyGain: 18, altEnergyGain: 30, parryWindowMs: 350, perfectParryWindowMs: 140 },
    burstQ: { mvPercent: 780, cooldownSec: 16.0, energyGain: 0, energyCost: 100, notes: '7 staggered lightPillar eruptions + beam' },
    execCounter: { mvPercent: 320, energyGain: 15 },
    passiveRole: 'Honor-stack empower & parry riposte vanguard',
  },
  archer: {
    classId: 'archer',
    archetype: 'Mobile Recurve Skirmisher',
    weaponName: 'Highland Recurve Bow',
    weaponStat: 'ATK% +12%',
    poiseMult: 0.8,
    hitCount: 3,
    totalChainMs: 1070,
    totalChainMvPercent: 362,
    baseMvPerSec: 338.3,
    lightChain: [
      { id: 'archer_l1', clip: 'Archer_QuickSnap', mvPercent: 85, windupMs: 60, activeMs: 100, totalMs: 290, recoveryMs: 130, cancelWindowStartMs: 160, poise: 10, energyGain: 4 },
      { id: 'archer_l2', clip: 'Archer_TwinLoose', mvPercent: 112, hitSplits: [56, 56], windupMs: 75, activeMs: 125, totalMs: 350, recoveryMs: 150, cancelWindowStartMs: 200, poise: 16, energyGain: 5 },
      { id: 'archer_l3', clip: 'Archer_FlipVolley', mvPercent: 165, hitSplits: [55, 55, 55], windupMs: 90, activeMs: 145, totalMs: 430, recoveryMs: 195, cancelWindowStartMs: 235, poise: 26, energyGain: 7, notes: 'Evasive back-hop recoil (-1.15m)' },
    ],
    chargedAttack: { mode: 'two_tier', mvPercent: 165, tier1MvPercent: 165, tier1Ms: 380, tier2MvPercent: 360, tier2Ms: 720 },
    skillE: { mvPercent: 280, cooldownSec: 7.5, energyGain: 22, notes: 'Forward zone-control arrow rain' },
    burstQ: { mvPercent: 840, cooldownSec: 15.0, energyGain: 0, energyCost: 90, notes: 'Overhead spinning sky-rune barrage' },
    execCounter: { mvPercent: 290, energyGain: 12 },
    passiveRole: 'Sweet-spot spacing bonus & Wind Marks',
  },
  lancer: {
    classId: 'lancer',
    archetype: 'High-Momentum Polearm',
    weaponName: 'Crimson Gae Spear',
    weaponStat: 'Energy Recharge +14%',
    poiseMult: 1.15,
    hitCount: 5,
    totalChainMs: 1950,
    totalChainMvPercent: 659,
    baseMvPerSec: 337.9,
    lightChain: [
      { id: 'lancer_l1', clip: 'Lancer_ViperThrust', mvPercent: 78, windupMs: 65, activeMs: 105, totalMs: 290, recoveryMs: 120, cancelWindowStartMs: 170, poise: 16, energyGain: 3 },
      { id: 'lancer_l2', clip: 'Lancer_ShaftSweep', mvPercent: 92, windupMs: 75, activeMs: 120, totalMs: 330, recoveryMs: 135, cancelWindowStartMs: 195, poise: 20, energyGain: 4 },
      { id: 'lancer_l3', clip: 'Lancer_TriFang', mvPercent: 129, hitSplits: [43, 43, 43], windupMs: 90, activeMs: 165, totalMs: 400, recoveryMs: 145, cancelWindowStartMs: 255, poise: 30, energyGain: 6 },
      { id: 'lancer_l4', clip: 'Lancer_BarbedHook', mvPercent: 115, windupMs: 105, activeMs: 130, totalMs: 370, recoveryMs: 135, cancelWindowStartMs: 235, poise: 28, energyGain: 5 },
      { id: 'lancer_l5', clip: 'Lancer_SpiralVault', mvPercent: 245, windupMs: 135, activeMs: 195, totalMs: 560, recoveryMs: 230, cancelWindowStartMs: 330, poise: 56, energyGain: 8 },
    ],
    chargedAttack: { mode: 'multi_hit', mvPercent: 340, hitSplits: [85, 85, 85, 85], durationMs: 620 },
    skillE: { mvPercent: 290, cooldownSec: 6.5, energyGain: 20, notes: 'Obstacle-phasing piercing rush with safe exit' },
    burstQ: { mvPercent: 820, cooldownSec: 14.0, energyGain: 0, energyCost: 90, notes: 'Diving lance crater + 3 spinning arcs' },
    execCounter: { mvPercent: 310, energyGain: 12 },
    passiveRole: 'Tipper precision range bonus & DEF shred',
  },
  rider: {
    classId: 'rider',
    archetype: 'Cavalry Cutlass Rusher',
    weaponName: 'Golden Bridle Cutlass',
    weaponStat: 'Energy Recharge +16%',
    poiseMult: 0.95,
    hitCount: 4,
    totalChainMs: 1440,
    totalChainMvPercent: 501,
    baseMvPerSec: 347.9,
    lightChain: [
      { id: 'rider_l1', clip: 'Rider_QuickDraw', mvPercent: 82, windupMs: 55, activeMs: 105, totalMs: 280, recoveryMs: 120, cancelWindowStartMs: 160, poise: 14, energyGain: 4 },
      { id: 'rider_l2', clip: 'Rider_SlipstreamCross', mvPercent: 106, hitSplits: [53, 53], windupMs: 70, activeMs: 120, totalMs: 320, recoveryMs: 130, cancelWindowStartMs: 190, poise: 18, energyGain: 4 },
      { id: 'rider_l3', clip: 'Rider_LowSlide', mvPercent: 118, windupMs: 80, activeMs: 140, totalMs: 360, recoveryMs: 140, cancelWindowStartMs: 220, poise: 24, energyGain: 5 },
      { id: 'rider_l4', clip: 'Rider_VaultKnee', mvPercent: 195, hitSplits: [105, 90], windupMs: 105, activeMs: 165, totalMs: 480, recoveryMs: 210, cancelWindowStartMs: 270, poise: 42, energyGain: 7 },
    ],
    chargedAttack: { mode: 'grapple', mvPercent: 180, durationMs: 480 },
    skillE: { mvPercent: 295, cooldownSec: 7.0, energyGain: 24, notes: 'High-speed street-lane slash/line beam' },
    burstQ: { mvPercent: 800, cooldownSec: 16.0, energyGain: 0, energyCost: 100, notes: '5-steed spectral stampede (21-22 m/s)' },
    execCounter: { mvPercent: 300, energyGain: 10 },
    passiveRole: 'Momentum Gears (1-3) + Blood Surge Overdrive (10% HP floor)',
    safetyFloors: { hpRatioMin: 0.1 },
  },
  caster: {
    classId: 'caster',
    archetype: 'Arcane Catalyst Controller',
    weaponName: 'Atlas Crystal Staff',
    weaponStat: 'DMG Bonus +14%',
    poiseMult: 0.85,
    hitCount: 3,
    totalChainMs: 1240,
    totalChainMvPercent: 421,
    baseMvPerSec: 339.5,
    lightChain: [
      { id: 'caster_l1', clip: 'Caster_ArcaneBolt', mvPercent: 92, windupMs: 90, activeMs: 115, totalMs: 340, recoveryMs: 135, cancelWindowStartMs: 205, poise: 12, energyGain: 4 },
      { id: 'caster_l2', clip: 'Caster_AmethystFlurry', mvPercent: 124, hitSplits: [62, 62], windupMs: 105, activeMs: 135, totalMs: 390, recoveryMs: 150, cancelWindowStartMs: 240, poise: 18, energyGain: 5 },
      { id: 'caster_l3', clip: 'Caster_CrystalPop', mvPercent: 205, windupMs: 130, activeMs: 175, totalMs: 510, recoveryMs: 205, cancelWindowStartMs: 305, poise: 36, energyGain: 8, notes: '3 orbs pop + mini-spire' },
    ],
    chargedAttack: { mode: 'channel', mvPercent: 65, tickMs: 180, tickMvPercent: 65, staminaGated: true },
    skillE: { mvPercent: 270, cooldownSec: 9.0, energyGain: 26, notes: 'Remote Hex Field DoT + reaction amp' },
    burstQ: { mvPercent: 810, cooldownSec: 18.0, energyGain: 0, energyCost: 110, notes: 'Grand crystalSpire implosion convergence' },
    execCounter: { mvPercent: 275, energyGain: 12 },
    passiveRole: 'Distributed targeting (no hard-lock) vs. hard-lock implosion burst',
  },
  assassin: {
    classId: 'assassin',
    archetype: 'Twin-Dagger Flanker',
    weaponName: 'Dirk of Hundred Faces',
    weaponStat: 'CRIT DMG +22%',
    poiseMult: 0.7,
    hitCount: 5,
    totalChainMs: 1480,
    totalChainMvPercent: 476,
    baseMvPerSec: 321.6,
    lightChain: [
      { id: 'assassin_l1', clip: 'Assassin_ViperCross', mvPercent: 68, hitSplits: [34, 34], windupMs: 45, activeMs: 85, totalMs: 240, recoveryMs: 110, cancelWindowStartMs: 130, poise: 10, energyGain: 3 },
      { id: 'assassin_l2', clip: 'Assassin_ReverseRend', mvPercent: 64, windupMs: 50, activeMs: 90, totalMs: 250, recoveryMs: 110, cancelWindowStartMs: 140, poise: 10, energyGain: 3 },
      { id: 'assassin_l3', clip: 'Assassin_ScissorFlurry', mvPercent: 96, hitSplits: [32, 32, 32], windupMs: 55, activeMs: 115, totalMs: 290, recoveryMs: 120, cancelWindowStartMs: 170, poise: 16, energyGain: 4 },
      { id: 'assassin_l4', clip: 'Assassin_ShadowSpin', mvPercent: 88, windupMs: 65, activeMs: 110, totalMs: 290, recoveryMs: 115, cancelWindowStartMs: 175, poise: 14, energyGain: 4 },
      { id: 'assassin_l5', clip: 'Assassin_Heartstop', mvPercent: 160, hitSplits: [90, 70], windupMs: 85, activeMs: 140, totalMs: 410, recoveryMs: 185, cancelWindowStartMs: 225, poise: 32, energyGain: 6 },
    ],
    chargedAttack: { mode: 'multi_hit', mvPercent: 165, hitSplits: [55, 55, 55], durationMs: 360 },
    skillE: { mvPercent: 235, cooldownSec: 5.5, energyGain: 16, maxSeekRangeM: 26, preserveCdIfNoTarget: true, notes: 'Blink 2.2m behind target; preserve CD if no target' },
    burstQ: { mvPercent: 690, cooldownSec: 13.0, energyGain: 0, energyCost: 85, notes: '6 x 115% omnidirectional shadowDome flurry' },
    execCounter: { mvPercent: 340, energyGain: 10 },
    passiveRole: 'Flank/Backstab multiplier & Phantom Marks',
  },
  berserker: {
    classId: 'berserker',
    archetype: 'Heavy Cleaver Juggernaut',
    weaponName: 'Herculean Stone Cleaver',
    weaponStat: 'HP% +14%',
    poiseMult: 1.4,
    hitCount: 3,
    totalChainMs: 1570,
    totalChainMvPercent: 620,
    baseMvPerSec: 394.9,
    lightChain: [
      { id: 'berserker_l1', clip: 'Berserker_RavagerCleave', mvPercent: 165, windupMs: 145, activeMs: 175, totalMs: 490, recoveryMs: 170, cancelWindowStartMs: 320, poise: 38, energyGain: 6 },
      { id: 'berserker_l2', clip: 'Berserker_ShoulderBash', mvPercent: 150, windupMs: 125, activeMs: 155, totalMs: 440, recoveryMs: 160, cancelWindowStartMs: 280, poise: 48, energyGain: 6 },
      { id: 'berserker_l3', clip: 'Berserker_SeismicSlam', mvPercent: 305, hitSplits: [195, 110], windupMs: 175, activeMs: 235, totalMs: 640, recoveryMs: 230, cancelWindowStartMs: 410, poise: 78, energyGain: 10 },
    ],
    chargedAttack: { mode: 'channel', mvPercent: 92, tickMs: 240, tickMvPercent: 92, staminaGated: true },
    skillE: { mvPercent: 240, cooldownSec: 10.0, energyGain: 25, notes: 'Warcry + Shield + optional Molten rupture' },
    burstQ: { mvPercent: 910, cooldownSec: 18.0, energyGain: 0, energyCost: 100, notes: 'Cataclysmic tectonic cone + magmaSpike' },
    execCounter: { mvPercent: 360, energyGain: 10 },
    passiveRole: 'Wrath / low-HP poise-break scaling + 360 finisher shockwave',
  },
};
