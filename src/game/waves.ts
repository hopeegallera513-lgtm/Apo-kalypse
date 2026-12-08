import { EnemyTier, WaveDefinition, WaveEnemySpec, ZombieKind } from './constants';

export interface WaveDifficultyProfile {
  wave: number;
  tierLabel: string;
  hpMult: number;
  damageMult: number;
  speedMult: number;
  poiseMult: number;
  hasEliteAbilities: boolean;
  isBossWave: boolean;
}

export interface WaveRewardGrant {
  wave: number;
  apoShards: number;
  radiantShards: number;
  bonusExp: number;
  reforgeCores: number;
  awakeningShards: number;
  granted: boolean;
}

export type BountyTier = 'standard' | 'veteran' | 'apex';
export type BountyKind = 'elimination' | 'landmark_hold' | 'apex_hunt';

export interface DistrictBountyDef {
  id: string;
  title: string;
  landmark: string;
  tier: BountyTier;
  kind: BountyKind;
  targetX: number;
  targetZ: number;
  targetCount: number;
  description: string;
  rewardApoShards: number;
  rewardRadiantShards: number;
  rewardReforgeCores: number;
  rewardAwakeningShards: number;
  rewardMasteryXp: number;
}

export interface ActiveBountyState {
  def: DistrictBountyDef;
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export interface WorldEventDef {
  id: string;
  title: string;
  landmark: string;
  x: number;
  z: number;
  durationSec: number;
  targetKills: number;
  rewardApoShards: number;
  rewardAwakeningShards: number;
  rewardExp: number;
}

export interface ActiveWorldEventState {
  def: WorldEventDef;
  remainingSec: number;
  progress: number;
  completed: boolean;
}

export function getWaveDifficultyProfile(wave: number): WaveDifficultyProfile {
  const w = Math.max(1, Math.floor(wave));
  const isBossWave = w === 5 || w === 10 || w === 15 || (w >= 16 && w % 4 === 0);

  let tierLabel = 'Outbreak Patrol';
  if (w >= 16) tierLabel = 'Apo Cataclysm';
  else if (w >= 11) tierLabel = 'Elite Swarm';
  else if (w >= 7) tierLabel = 'Mutated Surge';
  else if (w >= 4) tierLabel = 'Street Escalation';

  const hpMult = 1 + (w - 1) * 0.22 + Math.max(0, w - 10) * 0.14;
  const damageMult = 1 + (w - 1) * 0.12 + Math.max(0, w - 10) * 0.06;
  const speedMult = Math.min(1.38, 1 + Math.max(0, w - 3) * 0.025);
  const poiseMult = 1 + Math.max(0, w - 3) * 0.12;

  return {
    wave: w,
    tierLabel,
    hpMult,
    damageMult,
    speedMult,
    poiseMult,
    hasEliteAbilities: w >= 11,
    isBossWave,
  };
}

/**
 * Generates Wave 1..16+ enemy rosters following the progressive difficulty curve:
 * - Waves 1-3: Basic zombies
 * - Waves 4-6: Larger packs, higher stats, early special variants
 * - Waves 7-10: Faster, stronger variants
 * - Waves 11-15: Elites with special abilities
 * - Waves 16+: High-density multi-variant combinations and recurring bosses
 */
export function generateWaveDefinition(waveNumber: number): WaveDefinition {
  const w = Math.max(1, Math.floor(waveNumber));
  const profile = getWaveDifficultyProfile(w);

  const initial: WaveEnemySpec[] = [];
  const reinforcements: WaveEnemySpec[] = [];

  if (w <= 3) {
    const baseShamblers = 4 + w;
    for (let i = 0; i < baseShamblers; i++) {
      initial.push({ kind: 'shambler', tier: i === 0 && w >= 2 ? 'standard' : w === 1 && i > 2 ? 'runt' : 'standard' });
    }
    if (w >= 2) {
      initial.push({ kind: 'stalker', tier: 'runt' });
    }
    for (let i = 0; i < 2 + w; i++) {
      reinforcements.push({ kind: i % 3 === 0 && w === 3 ? 'stalker' : 'shambler', tier: 'standard' });
    }
    return {
      wave: w,
      name: w === 1 ? 'First Dusk Patrol' : w === 2 ? 'Alleyway Pack' : 'Plaza Perimeter Breach',
      subtitle: 'Basic infected roam the streets — learn Stamina & Perfect Dodge timing.',
      initial,
      reinforcements,
    };
  }

  if (w <= 6) {
    const count = 5 + Math.floor(w * 0.7);
    for (let i = 0; i < count; i++) {
      const kind: ZombieKind =
        i === 0 ? (w === 5 ? 'boss' : 'husk') : i % 3 === 1 ? 'stalker' : i % 4 === 2 ? 'bloat' : 'shambler';
      const tier: EnemyTier = kind === 'boss' ? 'boss' : 'standard';
      initial.push({ kind, tier, elemental: kind === 'boss' });
    }
    const rCount = 3 + Math.floor(w * 0.6);
    for (let i = 0; i < rCount; i++) {
      reinforcements.push({
        kind: i % 2 === 0 ? 'stalker' : i === 1 ? 'bloat' : 'shambler',
        tier: 'standard',
      });
    }
    return {
      wave: w,
      name: w === 5 ? 'Warden of Quezon Blvd' : `Street Escalation ${w}`,
      subtitle:
        w === 5
          ? 'Boss Encounter! Shatter the Alpha Husk Poise bar for Execution Finishers.'
          : 'Larger packs with Bloat hazards and armored Ironclad Husks.',
      initial,
      reinforcements,
    };
  }

  if (w <= 10) {
    const isBoss = profile.isBossWave;
    if (isBoss) initial.push({ kind: 'boss', tier: 'boss', elemental: true });
    const count = 7 + (w - 6);
    for (let i = 0; i < count; i++) {
      const mod = i % 5;
      const kind: ZombieKind =
        mod === 0 ? 'stalker' : mod === 1 ? 'shrieker' : mod === 2 ? 'husk' : mod === 3 ? 'bloat' : 'shambler';
      initial.push({
        kind,
        tier: i % 4 === 0 ? 'alpha' : 'standard',
        elemental: i % 3 === 0,
      });
    }
    for (let i = 0; i < 4 + (w - 6); i++) {
      reinforcements.push({
        kind: i % 3 === 0 ? 'stalker' : i % 3 === 1 ? 'shrieker' : 'husk',
        tier: 'standard',
        elemental: i % 2 === 0,
      });
    }
    return {
      wave: w,
      name: isBoss ? `Apex Surge · Wave ${w}` : `Mutated Surge · Wave ${w}`,
      subtitle: 'Faster Stalkers and Wraith Shriekers empower nearby undead.',
      initial,
      reinforcements,
    };
  }

  if (w <= 15) {
    const isBoss = profile.isBossWave;
    if (isBoss) initial.push({ kind: 'boss', tier: 'boss', elemental: true });
    const count = 9 + (w - 10);
    for (let i = 0; i < count; i++) {
      const mod = i % 5;
      const kind: ZombieKind =
        mod === 0 ? 'husk' : mod === 1 ? 'shrieker' : mod === 2 ? 'stalker' : mod === 3 ? 'bloat' : 'shambler';
      initial.push({
        kind,
        tier: i % 3 === 0 ? 'alpha' : 'standard',
        elemental: true,
      });
    }
    for (let i = 0; i < 6; i++) {
      reinforcements.push({
        kind: i % 2 === 0 ? 'stalker' : i === 1 ? 'shrieker' : 'husk',
        tier: i === 0 ? 'alpha' : 'standard',
        elemental: true,
      });
    }
    return {
      wave: w,
      name: isBoss ? `Elite Warden Siege · Wave ${w}` : `Elite Swarm · Wave ${w}`,
      subtitle: 'Elites unleash seismic slams, necrotic haste auras, and heavy Poise shields.',
      initial,
      reinforcements,
    };
  }

  // Wave 16+: Endless escalating combinations + periodic Boss Encounters
  const extra = Math.min(10, w - 15);
  if (profile.isBossWave) {
    initial.push({ kind: 'boss', tier: 'boss', elemental: true });
  }
  const initCount = 11 + Math.floor(extra * 0.8);
  for (let i = 0; i < initCount; i++) {
    const mod = i % 5;
    const kind: ZombieKind =
      mod === 0 ? 'husk' : mod === 1 ? 'shrieker' : mod === 2 ? 'stalker' : mod === 3 ? 'bloat' : 'shambler';
    initial.push({
      kind,
      tier: i % 2 === 0 ? 'alpha' : 'standard',
      elemental: true,
    });
  }
  const reinfCount = 6 + Math.floor(extra * 0.6);
  for (let i = 0; i < reinfCount; i++) {
    reinforcements.push({
      kind: i % 4 === 0 ? 'husk' : i % 4 === 1 ? 'stalker' : i % 4 === 2 ? 'shrieker' : 'bloat',
      tier: i % 3 === 0 ? 'alpha' : 'standard',
      elemental: true,
    });
  }

  return {
    wave: w,
    name: profile.isBossWave ? `Apo Cataclysm Boss · Wave ${w}` : `Apo Cataclysm · Wave ${w}`,
    subtitle: 'Apex enemy combinations — extract to Kidapawan Park or risk it all for Radiant Shards.',
    initial,
    reinforcements,
  };
}

/**
 * Idempotent wave reward computation: prevents duplicate Apo Shard payouts if a wave completion
 * trigger fires more than once for the same (runId, waveNumber).
 */
export function claimWaveRewardOnce(
  runId: number,
  waveNumber: number,
  claimedKeys: Set<string>
): WaveRewardGrant {
  const key = `${runId}:${waveNumber}`;
  if (claimedKeys.has(key)) {
    return {
      wave: waveNumber,
      apoShards: 0,
      radiantShards: 0,
      bonusExp: 0,
      reforgeCores: 0,
      awakeningShards: 0,
      granted: false,
    };
  }
  claimedKeys.add(key);

  const profile = getWaveDifficultyProfile(waveNumber);
  const apoShards = 2 + Math.floor(waveNumber * 0.85) + (profile.isBossWave ? 3 : 0);
  const radiantShards =
    waveNumber >= 16
      ? 1 + Math.floor((waveNumber - 14) / 3) + (profile.isBossWave ? 1 : 0)
      : waveNumber >= 7 && (profile.isBossWave || waveNumber >= 11)
      ? 1
      : 0;
  const bonusExp = 35 + waveNumber * 18 + (profile.isBossWave ? 65 : 0);
  const reforgeCores = waveNumber >= 3 ? (waveNumber % 2 === 0 ? 2 : 1) : 1;
  const awakeningShards = profile.isBossWave ? 2 : waveNumber >= 6 ? 1 : 0;

  return {
    wave: waveNumber,
    apoShards,
    radiantShards,
    bonusExp,
    reforgeCores,
    awakeningShards,
    granted: true,
  };
}

export const DISTRICT_BOUNTIES: DistrictBountyDef[] = [
  {
    id: 'bounty_city_hall',
    title: 'City Hall Steps Sweep',
    landmark: 'City Hall Compound',
    tier: 'standard',
    kind: 'elimination',
    targetX: 94,
    targetZ: 56,
    targetCount: 12,
    description: 'Eliminate 12 zombies around the City Hall Compound forecourt.',
    rewardApoShards: 3,
    rewardRadiantShards: 0,
    rewardReforgeCores: 2,
    rewardAwakeningShards: 1,
    rewardMasteryXp: 45,
  },
  {
    id: 'bounty_police_hold',
    title: 'Police Perimeter Hold',
    landmark: 'City Police Station',
    tier: 'standard',
    kind: 'landmark_hold',
    targetX: 98,
    targetZ: 108,
    targetCount: 14,
    description: 'Defeat 14 infected near the City Police Station sector.',
    rewardApoShards: 4,
    rewardRadiantShards: 0,
    rewardReforgeCores: 2,
    rewardAwakeningShards: 1,
    rewardMasteryXp: 55,
  },
  {
    id: 'bounty_gym_courtyard',
    title: 'Gymnasium Surge Clear',
    landmark: 'City Gymnasium',
    tier: 'veteran',
    kind: 'elimination',
    targetX: 46,
    targetZ: 104,
    targetCount: 18,
    description: 'Purge 18 zombies around the City Gymnasium & Multi-Court.',
    rewardApoShards: 5,
    rewardRadiantShards: 1,
    rewardReforgeCores: 3,
    rewardAwakeningShards: 2,
    rewardMasteryXp: 75,
  },
  {
    id: 'bounty_pilot_oval',
    title: 'Pilot Oval Beacon Defense',
    landmark: 'Pilot School Oval',
    tier: 'veteran',
    kind: 'landmark_hold',
    targetX: 38,
    targetZ: 200,
    targetCount: 20,
    description: 'Clear 20 infected across the Pilot Elementary School Oval.',
    rewardApoShards: 6,
    rewardRadiantShards: 1,
    rewardReforgeCores: 3,
    rewardAwakeningShards: 2,
    rewardMasteryXp: 85,
  },
  {
    id: 'bounty_cmc_campus',
    title: 'CMC Dusk Watch',
    landmark: 'Central Mindanao Colleges',
    tier: 'veteran',
    kind: 'elimination',
    targetX: 68,
    targetZ: -112,
    targetCount: 18,
    description: 'Eliminate 18 infected stalking Central Mindanao Colleges.',
    rewardApoShards: 6,
    rewardRadiantShards: 1,
    rewardReforgeCores: 4,
    rewardAwakeningShards: 2,
    rewardMasteryXp: 90,
  },
  {
    id: 'bounty_overpass_apex',
    title: 'Overpass Apex Hunt',
    landmark: 'Quezon Blvd Overpass',
    tier: 'apex',
    kind: 'apex_hunt',
    targetX: -68,
    targetZ: 146,
    targetCount: 24,
    description: 'Slay 24 mutated infected & elites near the Quezon Blvd Overpass.',
    rewardApoShards: 8,
    rewardRadiantShards: 2,
    rewardReforgeCores: 5,
    rewardAwakeningShards: 3,
    rewardMasteryXp: 130,
  },
];

export const WORLD_EVENTS: WorldEventDef[] = [
  {
    id: 'evt_deped_rift',
    title: 'Dusk Rift Surge',
    landmark: 'DepEd Division Office',
    x: 112,
    z: 160,
    durationSec: 65,
    targetKills: 8,
    rewardApoShards: 4,
    rewardAwakeningShards: 2,
    rewardExp: 120,
  },
  {
    id: 'evt_pavilion_cache',
    title: 'Pavilion Beacon Cache',
    landmark: 'City Pavilion & Multi-Court',
    x: -18,
    z: 86,
    durationSec: 60,
    targetKills: 7,
    rewardApoShards: 3,
    rewardAwakeningShards: 2,
    rewardExp: 100,
  },
  {
    id: 'evt_rotunda_swarm',
    title: 'Rotunda Anomaly',
    landmark: 'Tomas Claudio Rotunda',
    x: 64,
    z: 56,
    durationSec: 60,
    targetKills: 8,
    rewardApoShards: 4,
    rewardAwakeningShards: 2,
    rewardExp: 110,
  },
];
