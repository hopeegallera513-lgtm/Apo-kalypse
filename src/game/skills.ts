import { ServantClass } from './loadout';
import { ChargedAttackV2Spec, MOVESETS_V2 } from './movesetsV2';

export type SkillKind = 'line' | 'aoeAhead' | 'dashStrike' | 'blink' | 'nova';

export interface SkillDef {
  name: string;
  desc: string;
  cd: number;
  kind: SkillKind;
  mult: number; // multiplier on ATK (mvPercent / 100)
  altMult?: number; // e.g. Saber parry riposte mvPercent / 100
  energyGain: number;
  altEnergyGain?: number;
  parryWindowSec?: number;
  perfectParryWindowSec?: number;
  maxSeekRangeM?: number;
  preserveCdIfNoTarget?: boolean;
  slowPercent?: number;
  len?: number;
  width?: number;
  radius?: number;
  dist?: number;
  knock: number;
  heal?: number;
  haste?: number;
  rage?: number;
  invuln?: number;
}

/** Skill E: synced with MOVESETS_V2 skillE specs. */
export const SKILLS: Record<ServantClass, SkillDef> = {
  saber: {
    name: 'Aegis Parry & Riposte',
    desc: 'Defensive guard stance (380ms / 150ms perfect). Perfect Parry: 0 DMG, 45% Poise, +3 Sigils, +15 Stamina, 35% DEF→ATK & L4 skip.',
    cd: MOVESETS_V2.saber.skillE.cooldownSec,
    kind: 'line',
    mult: MOVESETS_V2.saber.skillE.mvPercent / 100,
    altMult: (MOVESETS_V2.saber.skillE.altMvPercent ?? 110) / 100,
    energyGain: MOVESETS_V2.saber.skillE.energyGain,
    altEnergyGain: MOVESETS_V2.saber.skillE.altEnergyGain,
    parryWindowSec: (MOVESETS_V2.saber.skillE.parryWindowMs ?? 380) / 1000,
    perfectParryWindowSec: (MOVESETS_V2.saber.skillE.perfectParryWindowMs ?? 150) / 1000,
    len: 10,
    width: 2.6,
    knock: 3.2,
  },
  archer: {
    name: 'Gale Arrow Rain',
    desc: 'Drops 6 falling arrow beams ahead (7m radius), priming foes and slowing movement by 20%.',
    cd: MOVESETS_V2.archer.skillE.cooldownSec,
    kind: 'aoeAhead',
    mult: MOVESETS_V2.archer.skillE.mvPercent / 100,
    energyGain: MOVESETS_V2.archer.skillE.energyGain,
    slowPercent: MOVESETS_V2.archer.skillE.slowPercent ?? 0.2,
    dist: 11,
    radius: 7,
    knock: 2,
  },
  lancer: {
    name: 'Crimson Pierce Rush',
    desc: '12m×3.0m obstacle-phasing dash with 3 crescent arcs that maxes Spear Velocity stacks.',
    cd: MOVESETS_V2.lancer.skillE.cooldownSec,
    kind: 'dashStrike',
    mult: MOVESETS_V2.lancer.skillE.mvPercent / 100,
    energyGain: MOVESETS_V2.lancer.skillE.energyGain,
    dist: 12,
    width: 3.0,
    knock: 2.5,
    invuln: 0.5,
  },
  rider: {
    name: 'Slipstream Lane Slash',
    desc: '20m×0.65m narrow cavalry lash with endpoint explosion, rapid ER, 12% heal, and haste.',
    cd: MOVESETS_V2.rider.skillE.cooldownSec,
    kind: 'line',
    mult: MOVESETS_V2.rider.skillE.mvPercent / 100,
    energyGain: MOVESETS_V2.rider.skillE.energyGain,
    len: 20,
    width: 0.65,
    knock: 4,
    heal: 0.12,
    haste: 4,
  },
  caster: {
    name: 'Remote Hex Field',
    desc: 'Remote 7m crystal spire ring centered on locked foe (or self); restores 22% HP.',
    cd: MOVESETS_V2.caster.skillE.cooldownSec,
    kind: 'nova',
    mult: MOVESETS_V2.caster.skillE.mvPercent / 100,
    energyGain: MOVESETS_V2.caster.skillE.energyGain,
    radius: 7,
    knock: 3,
    heal: 0.22,
  },
  assassin: {
    name: 'Shadow Blink Ambush',
    desc: 'Blinks 2.2m behind target (26m max range) with 5 fan beams + 3 arcs; preserves CD if no target.',
    cd: MOVESETS_V2.assassin.skillE.cooldownSec,
    kind: 'blink',
    mult: MOVESETS_V2.assassin.skillE.mvPercent / 100,
    energyGain: MOVESETS_V2.assassin.skillE.energyGain,
    maxSeekRangeM: MOVESETS_V2.assassin.skillE.maxSeekRangeM,
    preserveCdIfNoTarget: MOVESETS_V2.assassin.skillE.preserveCdIfNoTarget,
    radius: 5.0,
    knock: 1,
    invuln: 0.6,
  },
  berserker: {
    name: 'Molten Warcry',
    desc: '7m seismic roar with 3 expanding shock rings (+50% ATK rage for 6s).',
    cd: MOVESETS_V2.berserker.skillE.cooldownSec,
    kind: 'nova',
    mult: MOVESETS_V2.berserker.skillE.mvPercent / 100,
    energyGain: MOVESETS_V2.berserker.skillE.energyGain,
    radius: 7,
    knock: 3.5,
    rage: 6,
  },
};

export interface ChargeDef {
  name: string;
  desc: string;
  mode: ChargedAttackV2Spec['mode'];
  holdSec: number;
  durationSec: number;
  cooldownSec: number;
  staminaCost?: number;
  energyRefundOnHit?: number;
  overdriveDmgBonus?: number;
  sweetSpotDmgBonus?: number;
  poiseBonus?: number;
  kind: SkillKind;
  mult: number;
  empoweredMult?: number;
  tier1Mult?: number;
  tier1Sec?: number;
  tier2Mult?: number;
  tier2Sec?: number;
  tickSec?: number;
  tickMult?: number;
  staminaGated?: boolean;
  hitSplits?: number[];
  len?: number;
  width?: number;
  radius?: number;
  dist?: number;
  knock: number;
  color: number;
}

/** Long-Press Charged Attack: synced verbatim with MOVESETS_V2 chargedAttack specs. */
export const CHARGE_ATTACKS: Record<ServantClass, ChargeDef> = {
  saber: {
    name: 'Iaijutsu Quick-Draw Cleave',
    desc: '12m×2.8m golden crescent line cut; refunds 10 Energy on hit (+24% DMG in Overdrive).',
    mode: MOVESETS_V2.saber.chargedAttack.mode,
    holdSec: MOVESETS_V2.saber.chargedAttack.holdMs / 1000,
    durationSec: MOVESETS_V2.saber.chargedAttack.durationMs / 1000,
    cooldownSec: MOVESETS_V2.saber.chargedAttack.cooldownMs / 1000,
    staminaCost: MOVESETS_V2.saber.chargedAttack.staminaCost,
    energyRefundOnHit: MOVESETS_V2.saber.chargedAttack.energyRefundOnHit,
    overdriveDmgBonus: MOVESETS_V2.saber.chargedAttack.overdriveDmgBonus,
    kind: 'line',
    mult: MOVESETS_V2.saber.chargedAttack.mvPercent / 100,
    len: 12,
    width: 2.8,
    knock: 3.5,
    color: 0xfbbf24,
  },
  archer: {
    name: 'Sniper Rail Bolt',
    desc: '18m×2.4m piercing rail shot; +20% DMG at 8m-18m Sweet Spot.',
    mode: MOVESETS_V2.archer.chargedAttack.mode,
    holdSec: MOVESETS_V2.archer.chargedAttack.holdMs / 1000,
    durationSec: MOVESETS_V2.archer.chargedAttack.durationMs / 1000,
    cooldownSec: MOVESETS_V2.archer.chargedAttack.cooldownMs / 1000,
    staminaCost: MOVESETS_V2.archer.chargedAttack.staminaCost,
    sweetSpotDmgBonus: MOVESETS_V2.archer.chargedAttack.sweetSpotDmgBonus,
    kind: 'line',
    mult: MOVESETS_V2.archer.chargedAttack.mvPercent / 100,
    len: 18,
    width: 2.4,
    knock: 3.2,
    color: 0x34d399,
  },
  lancer: {
    name: 'Breakthrough Vault Dive',
    desc: '10m×2.8m obstacle-phasing rocket spear thrust leaving 2 shock rings.',
    mode: MOVESETS_V2.lancer.chargedAttack.mode,
    holdSec: MOVESETS_V2.lancer.chargedAttack.holdMs / 1000,
    durationSec: MOVESETS_V2.lancer.chargedAttack.durationMs / 1000,
    cooldownSec: MOVESETS_V2.lancer.chargedAttack.cooldownMs / 1000,
    kind: 'dashStrike',
    mult: MOVESETS_V2.lancer.chargedAttack.mvPercent / 100,
    dist: 10,
    width: 2.8,
    knock: 3.4,
    color: 0xf43f5e,
  },
  rider: {
    name: 'Radial Satchel Blast',
    desc: 'Tosses a brief delayed 6m satchel charge that knocks back and primes foes.',
    mode: MOVESETS_V2.rider.chargedAttack.mode,
    holdSec: MOVESETS_V2.rider.chargedAttack.holdMs / 1000,
    durationSec: MOVESETS_V2.rider.chargedAttack.durationMs / 1000,
    cooldownSec: MOVESETS_V2.rider.chargedAttack.cooldownMs / 1000,
    kind: 'nova',
    mult: MOVESETS_V2.rider.chargedAttack.mvPercent / 100,
    radius: 6,
    knock: 4.5,
    color: 0x38bdf8,
  },
  caster: {
    name: 'Target-Snap Arcane Spire',
    desc: '16m×2.9m beam extending to hard-locked target with central crystalSpire (+24% DMG in Overdrive).',
    mode: MOVESETS_V2.caster.chargedAttack.mode,
    holdSec: MOVESETS_V2.caster.chargedAttack.holdMs / 1000,
    durationSec: MOVESETS_V2.caster.chargedAttack.durationMs / 1000,
    cooldownSec: MOVESETS_V2.caster.chargedAttack.cooldownMs / 1000,
    overdriveDmgBonus: MOVESETS_V2.caster.chargedAttack.overdriveDmgBonus,
    kind: 'line',
    mult: MOVESETS_V2.caster.chargedAttack.mvPercent / 100,
    len: 16,
    width: 2.9,
    knock: 1.8,
    color: 0xc084fc,
  },
  assassin: {
    name: 'Shadow Blink Burst',
    desc: 'Short blink erupting a 4.5m shadowDome with twin X-angled arcs (+24% DMG in Overdrive).',
    mode: MOVESETS_V2.assassin.chargedAttack.mode,
    holdSec: MOVESETS_V2.assassin.chargedAttack.holdMs / 1000,
    durationSec: MOVESETS_V2.assassin.chargedAttack.durationMs / 1000,
    cooldownSec: MOVESETS_V2.assassin.chargedAttack.cooldownMs / 1000,
    overdriveDmgBonus: MOVESETS_V2.assassin.chargedAttack.overdriveDmgBonus,
    kind: 'blink',
    mult: MOVESETS_V2.assassin.chargedAttack.mvPercent / 100,
    radius: 4.5,
    knock: 2.0,
    color: 0xa855f7,
  },
  berserker: {
    name: 'Colossus Ground Fissure',
    desc: '14m×2.8m overhead fissure launching a 3.4m magmaSpike (+35% Poise).',
    mode: MOVESETS_V2.berserker.chargedAttack.mode,
    holdSec: MOVESETS_V2.berserker.chargedAttack.holdMs / 1000,
    durationSec: MOVESETS_V2.berserker.chargedAttack.durationMs / 1000,
    cooldownSec: MOVESETS_V2.berserker.chargedAttack.cooldownMs / 1000,
    poiseBonus: MOVESETS_V2.berserker.chargedAttack.poiseBonus,
    kind: 'line',
    mult: MOVESETS_V2.berserker.chargedAttack.mvPercent / 100,
    len: 14,
    width: 2.8,
    knock: 4.0,
    color: 0xef4444,
  },
};

export interface BurstDef {
  name: string;
  desc: string;
  cd: number;
  energyCost: number;
  radius: number;
  mult: number;
  defIgnore?: number;
  knock: number;
  potency: number;
  heal?: number;
  haste?: number;
  rage?: number;
  invuln?: number;
}

/** Elemental Burst (Q): synced verbatim with MOVESETS_V2 burstQ specs (all 100 Energy). */
export const BURSTS: Record<ServantClass, BurstDef> = {
  saber: {
    name: 'Sovereign Light-Pillar Wave',
    desc: '7 light pillars (620ms) + golden beam (560ms); Supernova Seal +25%.',
    cd: MOVESETS_V2.saber.burstQ.cooldownSec,
    energyCost: 100,
    radius: 17,
    mult: MOVESETS_V2.saber.burstQ.mvPercent / 100,
    knock: 5,
    potency: 1.5,
    invuln: 1.5,
  },
  archer: {
    name: 'Sky-Rune Arrow Barrage',
    desc: '8 sky beams (40ms stagger) under a spinning 6.5m sky rune (850ms).',
    cd: MOVESETS_V2.archer.burstQ.cooldownSec,
    energyCost: 100,
    radius: 22,
    mult: MOVESETS_V2.archer.burstQ.mvPercent / 100,
    knock: 3,
    potency: 1.5,
  },
  lancer: {
    name: 'Heartseeker Meteor Crater',
    desc: '11m diving crimson lance crater ignoring 40% enemy DEF + 3 spinning arcs.',
    cd: MOVESETS_V2.lancer.burstQ.cooldownSec,
    energyCost: 100,
    radius: 15,
    mult: MOVESETS_V2.lancer.burstQ.mvPercent / 100,
    defIgnore: MOVESETS_V2.lancer.burstQ.defIgnore ?? 0.4,
    knock: 8,
    potency: 1.5,
  },
  rider: {
    name: '3-Steed Spectral Stampede',
    desc: '3 spectral steeds (lead 22 m/s, flanks 21 m/s delayed 70ms) with long haste.',
    cd: MOVESETS_V2.rider.burstQ.cooldownSec,
    energyCost: 100,
    radius: 17,
    mult: MOVESETS_V2.rider.burstQ.mvPercent / 100,
    knock: 5,
    potency: 1.5,
    haste: 6,
  },
  caster: {
    name: 'Tempest Judgment',
    desc: 'Calls down an individual lightning bolt on every enemy inside the AoE; heals 25% HP; strongest elemental status.',
    cd: MOVESETS_V2.caster.burstQ.cooldownSec,
    energyCost: 100,
    radius: 20,
    mult: MOVESETS_V2.caster.burstQ.mvPercent / 100,
    knock: 4,
    potency: 2.4,
    heal: 0.25,
  },
  assassin: {
    name: 'Shadow-Dome Omnidirectional Flurry',
    desc: '6-slash omnidirectional shadow dome (55ms stagger); invulnerable during cast.',
    cd: MOVESETS_V2.assassin.burstQ.cooldownSec,
    energyCost: 100,
    radius: 14,
    mult: MOVESETS_V2.assassin.burstQ.mvPercent / 100,
    knock: 2,
    potency: 1.5,
    invuln: 1.2,
  },
  berserker: {
    name: 'Cataclysmic Tectonic Cone',
    desc: '7 magmaSpike fan (40ms stagger, 760ms eruptions) with 8s rage.',
    cd: MOVESETS_V2.berserker.burstQ.cooldownSec,
    energyCost: 100,
    radius: 16,
    mult: MOVESETS_V2.berserker.burstQ.mvPercent / 100,
    knock: 6,
    potency: 1.5,
    rage: 8,
  },
};
