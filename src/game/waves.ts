import { EnemyTier, WaveDefinition, WaveEnemySpec, ZombieKind } from './constants';
import {
  TIER_ALPHA,
  TIER_BOSS,
  TIER_RUNT,
  wasmKernels,
  ZKIND_BLOAT,
  ZKIND_BOSS,
  ZKIND_HUSK,
  ZKIND_SHRIEKER,
  ZKIND_STALKER,
} from './wasmKernels';
import { calculateSpireTier, SpireTier } from './spireRewards';

export function getWaveSpireTier(timeRemaining: number, duration: number): SpireTier {
  return calculateSpireTier(timeRemaining, duration);
}

const WAVE_TIER_LABELS = [
  'Outbreak Patrol',
  'Street Escalation',
  'Mutated Surge',
  'Elite Swarm',
  'Apo Cataclysm',
] as const;

function decodeZombieKind(code: number): ZombieKind {
  switch (code) {
    case ZKIND_STALKER:
      return 'stalker';
    case ZKIND_BLOAT:
      return 'bloat';
    case ZKIND_HUSK:
      return 'husk';
    case ZKIND_SHRIEKER:
      return 'shrieker';
    case ZKIND_BOSS:
      return 'boss';
    default:
      return 'shambler';
  }
}

function decodeEnemyTier(code: number): EnemyTier {
  switch (code) {
    case TIER_RUNT:
      return 'runt';
    case TIER_ALPHA:
      return 'alpha';
    case TIER_BOSS:
      return 'boss';
    default:
      return 'standard';
  }
}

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
  spireTier?: SpireTier;
}

export type BountyTier = 'standard' | 'veteran' | 'apex';
export type BountyKind = 'elimination' | 'landmark_hold' | 'apex_hunt';
export type CommissionObjective =
  | 'sector_kills'
  | 'perfect_dashes'
  | 'combo_mastery'
  | 'elite_execution';

export interface DistrictBountyDef {
  id: string;
  waveNumber?: number;
  title: string;
  landmark: string;
  tier: BountyTier;
  kind: BountyKind;
  objective: CommissionObjective;
  targetX: number;
  targetZ: number;
  targetCount: number;
  endowedStart: number;
  hasMysteryCache?: boolean;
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

// Global +40% enemy difficulty multiplier (survivability, lethality, poise resistance)
export const ENEMY_DIFFICULTY_MULT = 1.4;

export function getWaveDifficultyProfile(wave: number): WaveDifficultyProfile {
  const w = Math.max(1, Math.floor(wave));
  wasmKernels.generateWaveRoster(w);
  const meta = wasmKernels.wgWaveMeta;
  const mult = wasmKernels.wgWaveMult;
  const hpScale = 1.25 * Math.pow(1.13, w - 1);
  const dmgScale = 1.15 * Math.pow(1.08, w - 1);
  const poiseScale = 1 + (w - 1) * 0.12;
  return {
    wave: meta[0],
    tierLabel: WAVE_TIER_LABELS[meta[5]] ?? 'Outbreak Patrol',
    hpMult: mult[0] * hpScale,
    damageMult: mult[1] * dmgScale,
    speedMult: mult[2],
    poiseMult: mult[3] * poiseScale,
    hasEliteAbilities: meta[4] !== 0,
    isBossWave: meta[3] !== 0,
  };
}

/**
 * Generates Wave 1..16+ enemy rosters via the Rust/Wasm procedural wave kernel:
 * - Waves 1-3: Basic zombies
 * - Waves 4-6: Larger packs, higher stats, early special variants
 * - Waves 7-10: Faster, stronger variants
 * - Waves 11-15: Elites with special abilities
 * - Waves 16+: High-density multi-variant combinations and recurring bosses
 */
export function generateWaveDefinition(waveNumber: number): WaveDefinition {
  const w = Math.max(1, Math.floor(waveNumber));
  wasmKernels.generateWaveRoster(w);
  const meta = wasmKernels.wgWaveMeta;
  const initCount = meta[1];
  const reinfCount = meta[2];
  const isBoss = meta[3] !== 0;

  const { wgWaveKind, wgWaveTier, wgWaveElem } = wasmKernels;
  const initial: WaveEnemySpec[] = new Array(initCount);
  for (let i = 0; i < initCount; i++) {
    initial[i] = {
      kind: decodeZombieKind(wgWaveKind[i]),
      tier: decodeEnemyTier(wgWaveTier[i]),
      ...(wgWaveElem[i] !== 0 ? { elemental: true } : {}),
    };
  }
  const reinforcements: WaveEnemySpec[] = new Array(reinfCount);
  for (let i = 0; i < reinfCount; i++) {
    const idx = initCount + i;
    reinforcements[i] = {
      kind: decodeZombieKind(wgWaveKind[idx]),
      tier: decodeEnemyTier(wgWaveTier[idx]),
      ...(wgWaveElem[idx] !== 0 ? { elemental: true } : {}),
    };
  }

  let name: string;
  let subtitle: string;
  if (w <= 3) {
    name = w === 1 ? 'First Dusk Patrol' : w === 2 ? 'Alleyway Pack' : 'Plaza Perimeter Breach';
    subtitle = 'Basic infected roam the streets — learn Stamina & Perfect Dodge timing.';
  } else if (w <= 6) {
    name = w === 5 ? 'Warden of Quezon Blvd' : `Street Escalation ${w}`;
    subtitle =
      w === 5
        ? 'Boss Encounter! Shatter the Alpha Husk Poise bar for Execution Finishers.'
        : 'Larger packs with Bloat hazards and armored Ironclad Husks.';
  } else if (w <= 10) {
    name = isBoss ? `Apex Surge · Wave ${w}` : `Mutated Surge · Wave ${w}`;
    subtitle = 'Faster Stalkers and Wraith Shriekers empower nearby undead.';
  } else if (w <= 15) {
    name = isBoss ? `Elite Warden Siege · Wave ${w}` : `Elite Swarm · Wave ${w}`;
    subtitle = 'Elites unleash seismic slams, necrotic haste auras, and heavy Poise shields.';
  } else {
    name = isBoss ? `Apo Cataclysm Boss · Wave ${w}` : `Apo Cataclysm · Wave ${w}`;
    subtitle = 'Apex enemy combinations — extract to Kidapawan Park or risk it all for Radiant Shards.';
  }

  return {
    wave: w,
    name,
    subtitle,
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
  // Full 1.0x shard rewards on Waves 1-10; taper to 0.8x after Wave 10
  const shardRewardMult = waveNumber > 10 ? 0.8 : 1.0;
  const baseApo = 1 + Math.floor(waveNumber * 0.45) + (profile.isBossWave ? 2 : 0);
  const apoShards = Math.max(1, Math.round(baseApo * shardRewardMult));
  const baseRadiant =
    waveNumber >= 16
      ? 1 + Math.floor((waveNumber - 14) / 3) + (profile.isBossWave ? 1 : 0)
      : waveNumber >= 7 && (profile.isBossWave || waveNumber >= 11)
      ? 1
      : 0;
  const radiantShards = baseRadiant > 0 ? Math.max(1, Math.round(baseRadiant * shardRewardMult)) : 0;
  const bonusExp = Math.round((35 + waveNumber * 18 + (profile.isBossWave ? 65 : 0)) * 0.8);
  const reforgeCores = waveNumber >= 3 ? (waveNumber % 2 === 0 ? 2 : 1) : 1;
  const baseAwakening = profile.isBossWave ? 2 : waveNumber >= 6 ? 1 : 0;
  const awakeningShards = baseAwakening > 0 ? Math.max(1, Math.round(baseAwakening * shardRewardMult)) : 0;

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

export interface KidapawanSector {
  id: string;
  landmark: string;
  x: number;
  z: number;
}

export const KIDAPAWAN_SECTORS: KidapawanSector[] = [
  { id: 'city_hall', landmark: 'City Hall Compound', x: 94, z: 56 },
  { id: 'police', landmark: 'City Police Station', x: 98, z: 108 },
  { id: 'gym', landmark: 'City Gymnasium', x: 46, z: 104 },
  { id: 'pilot_oval', landmark: 'Pilot School Oval', x: 38, z: 200 },
  { id: 'cmc', landmark: 'Central Mindanao Colleges', x: 68, z: -112 },
  { id: 'overpass', landmark: 'Quezon Blvd Overpass', x: -68, z: 146 },
];

/**
 * Generates 3 wave-scoped Commissions (Vanguard / Tactical / Apex) calibrated to the current wave.
 * Applies the Endowed Progress Effect on the Vanguard contract so players start with momentum.
 */
export function generateWaveCommissions(wave: number, rerollCount = 0): DistrictBountyDef[] {
  const w = Math.max(1, Math.floor(wave));
  const profile = getWaveDifficultyProfile(w);
  const seed = w * 7 + rerollCount * 3;
  const sA = KIDAPAWAN_SECTORS[seed % KIDAPAWAN_SECTORS.length];
  const sB = KIDAPAWAN_SECTORS[(seed + 2) % KIDAPAWAN_SECTORS.length];
  const sC = KIDAPAWAN_SECTORS[(seed + 4) % KIDAPAWAN_SECTORS.length];

  const vanguardTarget = Math.min(14, 5 + Math.floor(w * 0.55));
  const dashTarget = w >= 8 ? 3 : w >= 4 ? 2 : 1;
  const comboTarget = Math.min(20, 6 + w * 2);
  const useDashSkill = (w + rerollCount) % 2 === 1;
  const apexTarget = Math.min(18, 6 + Math.floor(w * 0.7));

  const vanguard: DistrictBountyDef = {
    id: `comm_w${w}_r${rerollCount}_vanguard`,
    waveNumber: w,
    title: `W${w} · ${sA.landmark.split(' ')[0]} Sweep`,
    landmark: sA.landmark,
    tier: 'standard',
    kind: 'elimination',
    objective: 'sector_kills',
    targetX: sA.x,
    targetZ: sA.z,
    targetCount: vanguardTarget,
    endowedStart: 1, // Endowed Progress head-start (1/N pre-filled)
    hasMysteryCache: false,
    description: `Purge ${vanguardTarget} infected in Wave ${w}. Kills near ${sA.landmark} count +2.`,
    rewardApoShards: Math.max(1, Math.round((2 + Math.floor(w * 0.4)) * 0.6)),
    rewardRadiantShards: 0,
    rewardReforgeCores: 1 + (w >= 6 ? 1 : 0),
    rewardAwakeningShards: w >= 5 ? 1 : 0,
    rewardMasteryXp: 40 + w * 6,
  };

  const tactical: DistrictBountyDef = useDashSkill
    ? {
        id: `comm_w${w}_r${rerollCount}_dash`,
        waveNumber: w,
        title: `W${w} · Phantom Reflex`,
        landmark: sB.landmark,
        tier: 'veteran',
        kind: 'landmark_hold',
        objective: 'perfect_dashes',
        targetX: sB.x,
        targetZ: sB.z,
        targetCount: dashTarget,
        endowedStart: 0,
        hasMysteryCache: false,
        description: `Trigger ${dashTarget} Perfect Dash${dashTarget > 1 ? 'es' : ''} during Wave ${w}.`,
        rewardApoShards: Math.max(1, Math.round((3 + Math.floor(w * 0.45)) * 0.6)),
        rewardRadiantShards: w >= 6 ? 1 : 0,
        rewardReforgeCores: 2 + (w >= 8 ? 1 : 0),
        rewardAwakeningShards: 1,
        rewardMasteryXp: 55 + w * 7,
      }
    : {
        id: `comm_w${w}_r${rerollCount}_combo`,
        waveNumber: w,
        title: `W${w} · Style Blitz`,
        landmark: sB.landmark,
        tier: 'veteran',
        kind: 'landmark_hold',
        objective: 'combo_mastery',
        targetX: sB.x,
        targetZ: sB.z,
        targetCount: comboTarget,
        endowedStart: 0,
        hasMysteryCache: false,
        description: `Reach a ${comboTarget}-Hit Combo chain during Wave ${w}.`,
        rewardApoShards: Math.max(1, Math.round((3 + Math.floor(w * 0.45)) * 0.6)),
        rewardRadiantShards: w >= 6 ? 1 : 0,
        rewardReforgeCores: 2 + (w >= 8 ? 1 : 0),
        rewardAwakeningShards: 1,
        rewardMasteryXp: 55 + w * 7,
      };

  const apex: DistrictBountyDef = {
    id: `comm_w${w}_r${rerollCount}_apex`,
    waveNumber: w,
    title: profile.isBossWave ? `W${w} · Warden Execution` : `W${w} · ${sC.landmark.split(' ')[0]} Apex Hunt`,
    landmark: sC.landmark,
    tier: 'apex',
    kind: 'apex_hunt',
    objective: 'elite_execution',
    targetX: sC.x,
    targetZ: sC.z,
    targetCount: apexTarget,
    endowedStart: 0,
    hasMysteryCache: true, // Variable Reward Cache on completion
    description: `Score ${apexTarget} pursuit points in Wave ${w}. Elites/Bosses grant +3, ${sC.landmark} kills +2. Includes Mystery Cache!`,
    rewardApoShards: Math.max(1, Math.round((4 + Math.floor(w * 0.6)) * 0.6)),
    rewardRadiantShards: w >= 4 ? Math.max(1, Math.round((profile.isBossWave ? 2 : 1) * 0.6)) : 0,
    rewardReforgeCores: 2 + (w >= 5 ? 1 : 0),
    rewardAwakeningShards: Math.max(1, Math.round((w >= 4 ? 2 : 1) * 0.6)),
    rewardMasteryXp: 75 + w * 10,
  };

  return [vanguard, tactical, apex];
}

export const DISTRICT_BOUNTIES: DistrictBountyDef[] = generateWaveCommissions(1, 0);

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
    rewardExp: 96,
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
    rewardExp: 80,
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
    rewardExp: 88,
  },
];
