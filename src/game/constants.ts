export type GamePhase = 'title' | 'playing' | 'paused' | 'levelup' | 'gameover' | 'victory';

export type ZombieKind = 'shambler' | 'stalker' | 'bloat' | 'husk' | 'shrieker' | 'boss';
export type EnemyTier = 'runt' | 'standard' | 'alpha' | 'boss';

export interface WaveEnemySpec {
  kind: ZombieKind;
  tier: EnemyTier;
  elemental?: boolean;
}

export interface WaveDefinition {
  wave: number;
  name: string;
  subtitle: string;
  initial: ReadonlyArray<WaveEnemySpec>;
  reinforcements: ReadonlyArray<WaveEnemySpec>;
}

export interface ActiveBossHud {
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  color: string;
}

export interface AccessibilitySettings {
  shakeStrength: number; // 0..1
  reducedMotion: boolean;
}

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OrientedCollider {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  yawRad: number;
  label?: string;
}

export interface FloatTextItem {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  scale?: number;
}

export interface ActivePerkSummary {
  id: string;
  name: string;
  level: number;
  rank: number;
  maxRank: number;
  icon: string;
  category: 'offense' | 'defense' | 'utility' | 'elemental';
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  kills: number;
  score: number;
  combo: number;
  comboRank: string;
  comboMult: number;
  level: number;
  exp: number;
  expToNext: number;
  wave: number;
  totalWaves: number;
  waveName: string;
  waveRemaining: number;
  waveTotal: number;
  waveBreatherSec: number;
  streetZombies: number;
  inPlaza: boolean;
  zoneLabel: string;
  dashCooldownRatio: number; // 0 = ready, 1 = full cooldown
  dashCooldownSec: number;
  attackCooldownRatio: number;
  attackChainStep: number;
  attackChainTotal: number;
  attackStepName: string;
  activePerks: ActivePerkSummary[];
  fps: number;
  zoom: number;
  isMuted: boolean;
  skillCooldownRatio: number; // 0 = ready, 1 = full cooldown
  skillCooldownSec: number;
  skillName: string;
  energy: number; // 0..1 (1 = burst ready)
  burstName: string;

  lockedTargetId: number | null;
  isHardLocked: boolean;
  lockedTargetName: string;
  activeBoss: ActiveBossHud | null;
}

// Map bounds from satellite-aligned Kidapawan City Plaza 3D layout (meters, fountain = 0,0)
export const WORLD_BOUNDS: Bounds2D = {
  minX: -148,
  maxX: 155,
  minZ: -120,
  maxZ: 192,
};

// Kidapawan City Plaza Safe Zone polygon (x: [-52, 56], z: [-49.5, 49.5])
// Ordered clockwise in XZ so outward normals are (dz/len, -dx/len)
export const PLAZA_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [-52, -49.5],
  [56, -49.5],
  [56, 49.5],
  [-52, 49.5],
];

// True North reference yaw (-28 deg relative to +X = ESE along Tomas Claudio St)
export const TRUE_NORTH_YAW_RAD = (-28 * Math.PI) / 180;

export const ORTHO_SIZE = 18;
export const ISO_OFFSET_VEC = { x: -48, y: 48, z: 48 };
export const MIN_ZOOM = 0.55;
export const MAX_ZOOM = 2.4;

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;

export const PLAYER_SPEED = 20;
export const PLAYER_DASH_SPEED = 44;
export const PLAYER_DASH_DURATION = 0.16;
export const PLAYER_DASH_COOLDOWN = 1.15;
export const PLAYER_RADIUS = 0.85;
export const PLAYER_MAX_HP = 100;
export const PLAZA_HEAL_RATE = 8.5; // HP per second inside Safe Zone

export const ATTACK_COOLDOWN = 0.34;
export const ATTACK_RANGE = 5.6;
export const ATTACK_ARC_COS = -0.15;
export const ATTACK_BASE_DAMAGE = 20;

export const LOW_RAM_DPR_CAP = 1.25;
export const SHADOW_MAP_SIZE_LOW_RAM = 1024;

export interface RoadPolylineSpec {
  id: string;
  name: string;
  carriagewayWidth: number;
  dividedMedian: boolean;
  medianWidth: number;
  points: ReadonlyArray<readonly [number, number]>;
}

export const KIDAPAWAN_ROADS: ReadonlyArray<RoadPolylineSpec> = [
  {
    id: 'quezon_blvd',
    name: 'Quezon Blvd / Davao-Cotabato Rd (AH26)',
    carriagewayWidth: 26.0,
    dividedMedian: true,
    medianWidth: 3.4,
    points: [
      [-68, -120],
      [-68, 192],
    ],
  },
  {
    id: 'osmena_dr',
    name: 'Osmeña Drive',
    carriagewayWidth: 11.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-148, -56],
      [152, -56],
    ],
  },
  {
    id: 'tomas_claudio_st',
    name: 'Tomas Claudio St',
    carriagewayWidth: 11.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-148, 56],
      [64, 56],
    ],
  },
  {
    id: 'east_perimeter_rd',
    name: 'East Plaza Perimeter Rd',
    carriagewayWidth: 11.0,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [64, -118],
      [64, 56],
    ],
  },
  {
    id: 'gym_east_rd',
    name: 'City Hall / Gym Compound East Rd',
    carriagewayWidth: 8.5,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [66, 64],
      [66, 135],
    ],
  },
  {
    id: 'gym_west_rd',
    name: 'Multi-Court / Gym Access Rd',
    carriagewayWidth: 8.5,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [26, 56],
      [26, 135],
    ],
  },
  {
    id: 'laurel_st',
    name: 'Laurel St',
    carriagewayWidth: 9.5,
    dividedMedian: false,
    medianWidth: 0,
    points: [
      [-148, 135],
      [152, 135],
    ],
  },
];

// Camera & Input tuning
export const CAMERA_FOLLOW_LERP = 8.5;
export const CAMERA_SHAKE_DECAY = 18;
export const CAMERA_LOOKAHEAD_DIST = 2.6;
export const CAMERA_TRAUMA_DECAY = 1.35;
export const FINISHER_ZOOM_PUNCH = 0.08;
export const ZOOM_LERP_SPEED = 10;
export const ZOOM_WHEEL_STEP = 0.0012;
export const CAMERA_PAN_DRAG_SCALE = 0.08;

// Combat, Combo & Player tuning
export const COMBO_DECAY_TIME = 3.2;
export const COMBO_TIERS: ReadonlyArray<{ min: number; rank: string; mult: number }> = [
  { min: 40, rank: 'SSS', mult: 2.0 },
  { min: 25, rank: 'SS', mult: 1.75 },
  { min: 15, rank: 'S', mult: 1.5 },
  { min: 8, rank: 'A', mult: 1.3 },
  { min: 4, rank: 'B', mult: 1.15 },
  { min: 0, rank: 'C', mult: 1.0 },
];
export const PLAYER_INVULN_DURATION = 0.45;
export const PLAYER_FLASH_DURATION = 0.12;
export const ENERGY_MAX = 100;
export const ENERGY_ON_KILL = 12;
export const ENERGY_ON_HIT = 2.5;

// Elemental Status tuning
export const BURN_DURATION = 3.0;
export const BURN_TICK_INTERVAL = 0.5;
export const BURN_DPS_RATIO = 0.25;
export const FREEZE_DURATION = 2.4;
export const FREEZE_SPEED_MULT = 0.45;
export const SHOCK_DURATION = 2.0;
export const SHOCK_CHAIN_RANGE = 6.5;
export const SHOCK_CHAIN_MULT = 0.45;
export const CORRUPT_DURATION = 4.0;
export const CORRUPT_DMG_AMP = 1.25;

// Wave, Spawning & Pickup tuning
export const TOTAL_WAVES = 5;
export const WAVE_BREATHER_DURATION = 2.5;
export const ENEMY_TIER_MODS: Record<
  EnemyTier,
  { scale: number; hp: number; atk: number; stagger: number; speed: number }
> = {
  runt: { scale: 0.78, hp: 0.7, atk: 0.85, stagger: 0.65, speed: 1.25 },
  standard: { scale: 1.0, hp: 1.0, atk: 1.0, stagger: 1.0, speed: 1.0 },
  alpha: { scale: 1.42, hp: 1.85, atk: 1.35, stagger: 1.75, speed: 0.9 },
  boss: { scale: 1.55, hp: 2.2, atk: 1.4, stagger: 1.5, speed: 1.0 },
};

export const WAVE_DEFINITIONS: ReadonlyArray<WaveDefinition> = [
  {
    wave: 1,
    name: 'Scouting Horde',
    subtitle: 'Clear the frontline Shamblers and flanking Runt Stalker',
    initial: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'runt' },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'runt' },
    ],
  },
  {
    wave: 2,
    name: 'Flankers & Hazard',
    subtitle: 'Evade Stalker pounces and rupture the Pustule Bloat inside the pack',
    initial: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
      { kind: 'bloat', tier: 'standard' },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
      { kind: 'stalker', tier: 'runt' },
    ],
  },
  {
    wave: 3,
    name: 'Armored Breach',
    subtitle: 'Shatter the Ironclad Husk hyper-armor with heavy finishers',
    initial: [
      { kind: 'husk', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard' },
      { kind: 'stalker', tier: 'standard' },
      { kind: 'bloat', tier: 'standard' },
    ],
  },
  {
    wave: 4,
    name: 'Necrotic Rally',
    subtitle: 'Hunt the Wraith Shrieker before its wail empowers the swarm',
    initial: [
      { kind: 'shrieker', tier: 'standard' },
      { kind: 'bloat', tier: 'standard' },
      { kind: 'stalker', tier: 'standard', elemental: true },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
    ],
    reinforcements: [
      { kind: 'stalker', tier: 'standard', elemental: true },
      { kind: 'shambler', tier: 'standard' },
      { kind: 'shambler', tier: 'standard' },
    ],
  },
  {
    wave: 5,
    name: 'Alpha Cataclysm',
    subtitle: 'Final Boss Siege: Vanquish the Elite Alpha Ironclad Husk!',
    initial: [
      { kind: 'boss', tier: 'boss', elemental: true },
      { kind: 'shrieker', tier: 'standard' },
      { kind: 'bloat', tier: 'alpha' },
      { kind: 'shambler', tier: 'standard', elemental: true },
    ],
    reinforcements: [
      { kind: 'shambler', tier: 'standard', elemental: true },
      { kind: 'shambler', tier: 'standard', elemental: true },
    ],
  },
];

export const PICKUP_SPAWN_INTERVAL = 7.5;
export const PICKUP_MAX_COUNT = 8;
export const PICKUP_COLLECT_RADIUS = 1.8;
export const PICKUP_HEAL_AMOUNT = 22;
export const PICKUP_EXP_AMOUNT = 25;

// RPG Scaling thresholds
export const EXP_BASE = 60;
export const EXP_GROWTH = 1.32;
export const LEVEL_HP_BONUS = 15;
export const LEVEL_ATK_BONUS = 2;

/**
 * Returns terrain elevation (meters) at (x, z) matching the satellite-aligned
 * Kidapawan City Plaza 3D map:
 * - Central Plaza 360° stepped fountain terrace: 1.25m star deck stepping down to 0.52m lawn
 * - Civic aprons (City Hall, Gymnasium, Pavilion, Multi-Court, Pilot Oval): 0.28m..0.45m
 * - Streets & surrounding district: 0.12m
 */
export function getGroundElevation(x: number, z: number): number {
  // Kidapawan City Plaza (x: [-52, 56], z: [-49.5, 49.5])
  if (x >= -52 && x <= 56 && z >= -49.5 && z <= 49.5) {
    const r = Math.hypot(x, z);
    if (r <= 23.6) return 1.25;
    if (r <= 25.7) return 1.04;
    if (r <= 27.8) return 0.85;
    if (r <= 29.9) return 0.66;
    return 0.52;
  }
  // City Hall concrete forecourt
  if (x >= 73 && x <= 115 && z >= 25 && z <= 87) return 0.35;
  // City Gymnasium parking courtyard
  if (x >= 30 && x <= 62 && z >= 78 && z <= 130) return 0.32;
  // City Pavilion slab
  if (x >= -38 && x <= -10 && z >= 73 && z <= 95) return 0.45;
  // Multi-Court slab
  if (x >= -8 && x <= 16 && z >= 74 && z <= 102) return 0.36;
  // Pilot Elementary School Athletic Oval
  if (x >= 22 && x <= 106 && z >= 142 && z <= 182) return 0.28;

  return 0.12;
}
