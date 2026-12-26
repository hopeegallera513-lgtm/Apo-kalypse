// @ts-nocheck
import * as THREE from './three-shim';
import { LayerBloomPass, QualityTier } from './layerBloomPass';
import { DynamicResolutionScaler } from './dynamicResolution';
import { FpsFailsafeController, FramePacingGate } from './fpsFailsafe';
import { SoundEngine } from './audio';
import { CameraController } from './CameraController';
import { BufferedActionType, InputBuffer } from './combat/inputBuffer';
import { EngineLoadStageUpdate, EngineLoadTaskId } from './loadingProgress';
import { ENTITY_POINT_LIGHT_SLOTS, FixedPointLightPool } from './pointLightPool';
import {
  AccessibilitySettings,
  ActiveBossHud,
  ATTACK_ARC_COS,
  ATTACK_BASE_DAMAGE,
  ATTACK_COOLDOWN,
  ATTACK_RANGE,
  CAMERA_LOOKAHEAD_DIST,
  CAMERA_TRAUMA_DECAY,
  COMBAT_RETURN_PORTAL,
  COMBAT_SPAWN_POS,
  CompassMarkerHud,
  COUNTER_WINDOW_SEC,
  DEFAULT_GAMEPLAY_ZOOM,
  ENEMY_FLAT_DEFENSE,
  ENERGY_MAX,
  FINISHER_ZOOM_PUNCH,
  FIXED_DT,
  FloatTextItem,
  GamePhase,
  getGroundElevation,
  HudSnapshot,
  ISO_OFFSET_VEC,
  KIDAPAWAN_ROADS,
  LOW_RAM_DPR_CAP,
  MAX_FPS,
  MAX_FRAME_DT,
  MAX_ZOOM,
  MIN_ZOOM,
  ORTHO_SIZE,
  OVERDRIVE_ATK_SPEED_BONUS,
  OVERDRIVE_CDR_BONUS,
  OVERDRIVE_DURATION_SEC,
  OVERDRIVE_HP_DRAIN_RATE_PER_SEC,
  OVERDRIVE_LOW_HP_STOP_RATIO,
  OVERDRIVE_MOVE_SPEED_BONUS,
  OVERDRIVE_STAMINA_SURGE_HP_COST,
  OVERDRIVE_STAMINA_SURGE_MAX_USES,
  PARK_EXIT_PORTAL,
  PARK_FOUNTAIN_POS,
  PERFECT_DODGE_WINDOW_SEC,
  PLAZA_HEAL_RATE,
  PLAZA_POLYGON,
  PLAYER_DASH_COOLDOWN,
  PLAYER_DASH_DURATION,
  PLAYER_DASH_SPEED,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  PlayZone,
  POISE_BREAK_DURATION_SEC,
  RENDER_LAYERS,
  SIGIL_MAX_COUNT,
  SLOWMO_DURATION_SEC,
  STAMINA_BASE_MAX,
  STAMINA_CHARGE_COST,
  STAMINA_DODGE_COST,
  STAMINA_EXHAUSTED_REGEN_MULT,
  STAMINA_NORMAL_ATTACK_COST,
  STAMINA_REGEN_PER_SEC,
  TRUE_NORTH_YAW_RAD,
  WaveDefinition,
  WaveEnemySpec,
  WORLD_BOUNDS,
} from './constants';
import { CharacterSkinId } from './characterTextures';
import {
  applyEntityPoiseHit,
  BilePoolHazard,
  BOSS_PHASE_CONFIGS,
  createPlayerRig,
  createTargetReticle,
  createZombieTemplates,
  DashAfterimagePool,
  ExpOrbEntity,
  ParticlePool,
  PickupEntity,
  PlayerRig,
  ProjectileEntity,
  SparkStreakPool,
  stepBossEntityStateMachine,
  TargetReticle,
  tickEntityPoiseDecay,
  updateZombieAnimation,
  updateZombieOverheadBars,
  updateZombieTemplatesQuality,
  ZombieEntity,
  ZombieTemplateSet,
  ZombieThreatIndicators,
} from './entities';
import {
  CLASS_FX_PALETTE,
  CombatEntityPools,
  FxKind,
  FxPool,
  FxSpawnOptions,
  TaperedRibbonTrail,
} from './fxPool';
import {
  colorizeGeometry,
  createMaterialPalette,
  detectSoftwareGlFromContext,
  MaterialPalette,
  ResourceRegistry,
} from './materials';
import {
  createDioramaTiltShiftShader,
  createEnergySphereShaderMaterial,
  createRollingMistOverlayShader,
  createStaminaCurveShaderMaterial,
} from './shaders';
import { fastDistSq2D, SpatialHashGrid, StaticColliderGrid } from './spatialGrid';
import { EngineDiagnosticsSnapshot, EngineTelemetry } from './telemetry';
import {
  BP_EVT_DAMAGE,
  BP_EVT_EXPIRED,
  MAX_WASM_BILE_POOLS,
  MAX_WASM_ORBS,
  MAX_WASM_PICKUPS,
  MAX_WASM_PROJS,
  PR_EVT_EXPIRED,
  PR_EVT_HIT_PLAYER,
  PR_EVT_HIT_PLAZA,
  PR_EVT_HIT_ZOMBIE,
  PR_EVT_IN_PLAZA,
  PR_EVT_MULTI_CANDIDATE,
  PR_FLAG_FROM_ENEMY,
  PR_FLAG_HAS_PRIOR_HITS,
  wasmKernels,
  ZACT_BIT_BOSS_SUMMON,
  ZACT_BIT_TELEGRAPH_VIS,
  ZACT_CHARGE_HIT,
  ZACT_CLAW_STRIKE,
  ZACT_FIRE_ACID,
  ZACT_FIRE_BONE_VOLLEY,
  ZACT_GROUND_SLAM,
  ZACT_MASK_CODE,
  ZACT_NECROTIC_WAIL,
  ZFLAG_BOSS_SUMMONED_HALF,
  ZFLAG_SKILL_TOGGLE,
  ZKIND_BLOAT,
  ZKIND_BOSS,
  ZKIND_HUSK,
  ZKIND_SHAMBLER,
  ZKIND_SHRIEKER,
  ZKIND_STALKER,
  ZSTATE_CHARGE,
  ZSTATE_CHASE,
  ZSTATE_RECOVERY,
  ZSTATE_STAGGERED,
  ZSTATE_WANDER,
  ZSTATE_WINDUP,
} from './wasmKernels';
import { buildKidapawanWorld, WorldBuildResult } from './worldBuilder';
import { ChunkStreamingOptions } from './worldChunks';
import {
  applyRealisticSceneVisuals,
  configureRealisticRendererAndLighting,
  createOutdoorDioramaEnvironment,
  REALISTIC_VISUAL_CONFIG,
  RealisticVisualsController,
  updateShadowQualityForTier,
} from './realisticVisuals';
import { RemotePlayerManager } from './remotePlayers';
import {
  EmoteId,
  PlayerAnimState,
  PvpCombatantState,
  PvpCombatEvent,
  PvpMatchPhase,
  RemotePlayerState,
} from '../multiplayer/protocol';
import {
  PLAIN_ELEMENT_VISUAL,
  TalentSlot,
  createEmptyEquippedStones,
  createEmptyTalentLevels,
  getTalentDamageMult,
  getTalentPoiseMult,
} from './talents';
import { GemEffectSpec, getGemEffectSpec } from './gemEffects';

function createParkSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  // Bright storybook afternoon sky (+5 saturation, -2 exposure trim)
  grad.addColorStop(0.0, '#5eb2df');
  grad.addColorStop(0.28, '#81c6e9');
  grad.addColorStop(0.56, '#adddee');
  grad.addColorStop(0.80, '#d0edef');
  grad.addColorStop(0.92, '#def0e3');
  grad.addColorStop(1.0, '#e6efd9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBattleSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  // Warm golden-hour storybook outdoor sky: soft cornflower blue -> warm peach-cream horizon
  grad.addColorStop(0.0, '#6aa6d4');
  grad.addColorStop(0.30, '#92c2e2');
  grad.addColorStop(0.58, '#c5dce8');
  grad.addColorStop(0.80, '#e8e5d8');
  grad.addColorStop(0.92, '#f4e3c6');
  grad.addColorStop(1.0, '#f7deb5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPvpSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  // Bright airy sky-island daylight above fluffy white clouds
  grad.addColorStop(0.0, '#58a8e0');
  grad.addColorStop(0.32, '#82c5ee');
  grad.addColorStop(0.64, '#b5dff6');
  grad.addColorStop(0.86, '#dff2fb');
  grad.addColorStop(1.0, '#f4fbff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Precompute outward edge normals for the rotated Kidapawan City Plaza polygon
interface PlazaEdge {
  ax: number;
  az: number;
  nx: number;
  nz: number;
}

const PLAZA_EDGES: PlazaEdge[] = PLAZA_POLYGON.map(([ax, az], idx) => {
  const [bx, bz] = PLAZA_POLYGON[(idx + 1) % PLAZA_POLYGON.length];
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz) || 1;
  // Clockwise XZ polygon => outward normal is (dz/len, -dx/len)
  return { ax, az, nx: dz / len, nz: -dx / len };
});

// Precompute flattened road segments for street spawning
interface StreetSpawnSeg {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  halfWidth: number;
  weight: number;
}

const STREET_SEGMENTS: StreetSpawnSeg[] = [];
let TOTAL_STREET_WEIGHT = 0;
for (const road of KIDAPAWAN_ROADS) {
  for (let i = 0; i < road.points.length - 1; i++) {
    const [x1, z1] = road.points[i];
    const [x2, z2] = road.points[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len > 2) {
      STREET_SEGMENTS.push({
        x1,
        z1,
        x2,
        z2,
        halfWidth: Math.max(2.5, road.carriagewayWidth * 0.42),
        weight: len,
      });
      TOTAL_STREET_WEIGHT += len;
    }
  }
}

const WASM_STREET_SEG_COUNT = Math.min(STREET_SEGMENTS.length, 64);
let WASM_STREET_TOTAL_WEIGHT = 0;
for (let i = 0; i < WASM_STREET_SEG_COUNT; i++) {
  const s = STREET_SEGMENTS[i];
  const base = i * 8;
  wasmKernels.wgStreetSeg[base] = s.x1;
  wasmKernels.wgStreetSeg[base + 1] = s.z1;
  wasmKernels.wgStreetSeg[base + 2] = s.x2;
  wasmKernels.wgStreetSeg[base + 3] = s.z2;
  wasmKernels.wgStreetSeg[base + 4] = s.halfWidth;
  wasmKernels.wgStreetSeg[base + 5] = s.weight;
  WASM_STREET_TOTAL_WEIGHT += s.weight;
}

// Module-scope scratch math helpers (zero GC inside requestAnimationFrame)

const _lookAheadGoal = new THREE.Vector3();
const _lookAheadCur = new THREE.Vector3();
const _unitScale = new THREE.Vector3(1, 1, 1);
const _projVec = new THREE.Vector3();
const _dirVec = new THREE.Vector3();
const _tangentVec = new THREE.Vector3();

// Pre-allocated orthonormal sun basis for shadow-map texel snapping (eliminates shadow crawl)
const _sunDirVec = new THREE.Vector3(
  REALISTIC_VISUAL_CONFIG.sunOffset.x,
  REALISTIC_VISUAL_CONFIG.sunOffset.y,
  REALISTIC_VISUAL_CONFIG.sunOffset.z
).normalize();
const _sunRightVec = new THREE.Vector3(0, 1, 0).cross(_sunDirVec).normalize();
const _sunUpVec = new THREE.Vector3().crossVectors(_sunDirVec, _sunRightVec).normalize();
const _shadowSnapVec = new THREE.Vector3();

// Pre-allocated Zone Atmosphere Color Presets (Mystical Magical Plaza vs. Apocalyptic Monster-Overrun Combat Zone)
const _parkFogColor = new THREE.Color(0xdbeafe);
const _parkPerspFogColor = new THREE.Color(0xd9eff1);
const _battleFogColor = new THREE.Color(0x1e1518);
const _parkHemiSky = new THREE.Color(REALISTIC_VISUAL_CONFIG.hemiSkyColor);
const _battleHemiSky = new THREE.Color(0x4a2f34);
const _parkHemiGround = new THREE.Color(REALISTIC_VISUAL_CONFIG.hemiGroundColor);
const _battleHemiGround = new THREE.Color(0x1b1311);
const _parkKeyColor = new THREE.Color(REALISTIC_VISUAL_CONFIG.sunColor);
const _battleKeyColor = new THREE.Color(0xdc8856);
const _parkRimColor = new THREE.Color(0xb8e2f8);
const _battleRimColor = new THREE.Color(0xf97316);
const _parkMistColor = new THREE.Color(0xdcf0f4);
const _parkMistShadow = new THREE.Color(0x9bc4cf);
const _parkMistHigh = new THREE.Color(0xf8fdff);
const _battleMistColor = new THREE.Color(0x3a3238);
const _battleMistShadow = new THREE.Color(0x1b1519);
const _battleMistHigh = new THREE.Color(0x6d585e);
const _pvpMistColor = new THREE.Color(0xe4f3fc);
const _pvpMistShadow = new THREE.Color(0xa6cfe8);
const _pvpMistHigh = new THREE.Color(0xffffff);

import { CHARACTER_MOVESETS } from './characterMovesets';
import {
  advanceComboChain,
  ATTACK_CHAINS,
  ATTACK_CHAIN_WINDOW,
  AttackStep,
  resolveAttackStepHitStopSec,
  resolveAttackStepPoiseDamage,
  resolveElementalReaction,
} from './combat';
import {
  computeHitStopSec,
  evaluateParryWindow,
  evaluatePerfectDodge,
  HITSTOP_MAX_SEC,
  HITSTOP_MIN_SEC,
} from './combatMath';
import {
  CLASSES,
  combineMods,
  DEFAULT_LOADOUT,
  ELEMENT_ORDER,
  ELEMENTS,
  ElementType,
  Loadout,
  StatMods,
} from './loadout';
import {
  ActiveRunBuff,
  computeFountainBonuses,
  FountainBonusBlock,
} from './fountain';
import {
  ActiveBountyState,
  ActiveWorldEventState,
  claimWaveRewardOnce,
  generateWaveDefinition,
  getWaveDifficultyProfile,
  getWaveSpireTier,
  WaveRewardGrant,
} from './waves';
import { getCoopRaidScale } from '../multiplayer/MultiplayerClient';
import {
  ClassResourceState,
  computeClassDamageMultiplier,
  createClassResourceState,
} from './classMechanics';
import {
  RuneSocket,
  SKILL_RUNE_MAP,
  StatBlock,
  computeStats,
  createInitialRpg,
  getMaxTalentLevel,
  getScaledRuneStats,
} from './rpg';
import { BURSTS, CHARGE_ATTACKS, SKILLS } from './skills';

interface ZombieStatus {
  burn: number;
  slow: number;
  baseSpeed: number;
  primedElement?: ElementType;
  primedTimer?: number;
  shadowMarks?: number;
}
const PLAZA_SPAWN_X = -10.5;
const PLAZA_SPAWN_Z = 10.5;

export interface EngineCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onFloatText: (item: FloatTextItem) => void;
  onFatalError: (msg: string) => void;
  onInitError?: (error: unknown) => void;
  onLoadProgress?: (update: EngineLoadStageUpdate) => void;
  onContextRestored?: () => void;
  onKill?: (info: { isBoss: boolean; isElite: boolean; x: number; z: number }) => void;
  onGainExp?: (amount: number) => void;
  onWaveClear?: (reward: WaveRewardGrant) => void;
  onWaveProgress?: (resumeWave: number) => void;
  onPerfectDodge?: () => void;
  onOpenFountain?: () => void;
  onZoneChange?: (zone: PlayZone) => void;
  onSelectRemotePlayer?: (uid: string) => void;
  onLocalMove?: (state: {
    x: number;
    y: number;
    z: number;
    rotY: number;
    speed: number;
    isDashing: boolean;
    animState: PlayerAnimState;
    hp: number;
    maxHp: number;
  }) => void;
  onPvpMove?: (state: {
    matchId: string;
    x: number;
    z: number;
    rotY: number;
    speed: number;
    isDashing: boolean;
    animState: PlayerAnimState;
  }) => void;
  onPvpAction?: (action: {
    matchId: string;
    kind: 'attack' | 'skill' | 'burst' | 'dash';
    facingX: number;
    facingZ: number;
    chainIdx?: number;
  }) => void;
}

export interface EngineOptions {
  safeMode?: boolean;
}

export class KidapawanGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private safeMode = false;
  private registry = new ResourceRegistry();
  private sound = new SoundEngine();
  private telemetry = new EngineTelemetry();
  private drs = new DynamicResolutionScaler(
    typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280,
    typeof window !== 'undefined' ? window.innerHeight || 720 : 720
  );
  private framePacing = new FramePacingGate(MAX_FPS, 1.5);
  private fpsFailsafe = new FpsFailsafeController();
  private qualityTier: QualityTier = 'high';
  private qualityTierExplicitlySet = false;
  private isLowMemoryDevice = false;
  private autoQualityTier = false;
  private pendingDrsScale: number | null = null;
  private pendingFailsafeSync = false;
  private userBloomStrengthMult = 0.85;
  private userBloomRadiusMult = 1.2;
  private readonly allowedActionsScratch: BufferedActionType[] = [];

  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private charBloomPass: LayerBloomPass | null = null;
  private fxBloomPass: LayerBloomPass | null = null;
  private mistOverlayPass: ShaderPass | null = null;
  private tiltShiftPass: ShaderPass | null = null;
  private bloomSharedTarget: THREE.WebGLRenderTarget | null = null;
  private outputPass: OutputPass | null = null;
  private shaderErrorFallbackPending = false;
  private emptyShaderErrorCount = 0;
  private postProcessingUnavailable = false;
  private isWebGL2 = false;
  private shadowTexelSize =
    (REALISTIC_VISUAL_CONFIG.shadowFrustumHalf * 2) / REALISTIC_VISUAL_CONFIG.shadowMapSize;
  private lastChunkFocusX = PLAZA_SPAWN_X;
  private lastChunkFocusZ = PLAZA_SPAWN_Z;
  private currentMistStrength = 0;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private scene!: THREE.Scene;
  private cameraController!: CameraController;
  private camera!: THREE.OrthographicCamera;
  private lobbyCamera!: THREE.PerspectiveCamera;
  private fountainCamera!: THREE.PerspectiveCamera;
  private keyLight!: THREE.DirectionalLight;
  private heroKeyLight!: THREE.DirectionalLight;
  private heroKeySpot!: THREE.SpotLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private playerLanternLight!: THREE.PointLight;
  private baseLanternIntensity = 2.6;
  private sceneFog!: THREE.Fog;
  private parkSkyTex!: THREE.CanvasTexture;
  private battleSkyTex!: THREE.CanvasTexture;
  private pvpSkyTex!: THREE.CanvasTexture;
  private battleAtmosphereMix = 0;
  private lastAppliedAtmoMix = -1;
  private lobbyPerspFogBlend = 0;
  private lastAppliedPerspFogBlend = -1;
  private palette!: MaterialPalette;
  private playerRig!: PlayerRig;
  private targetReticle!: TargetReticle;
  private zombieTemplates!: ZombieTemplateSet;
  private particles!: ParticlePool;
  private sparkStreaks!: SparkStreakPool;
  private afterimages!: DashAfterimagePool;
  private threatIndicators!: ZombieThreatIndicators;
  private fxPool!: FxPool;
  private weaponRibbonTrail!: TaperedRibbonTrail;
  private dashRibbonTrail!: TaperedRibbonTrail;
  private readonly ribbonBaseScratch = new THREE.Vector3();
  private readonly ribbonTipScratch = new THREE.Vector3();
  private entityPools!: CombatEntityPools;
  private remotePlayers!: RemotePlayerManager;
  private pickRaycaster = new THREE.Raycaster();
  private pickNdc = new THREE.Vector2();

  // Multiplayer & 1v1 Sky Arena PvP state
  private mpSelfUid: string | null = null;
  private pvpMatchId: string | null = null;
  private pvpOpponentUid: string | null = null;
  private pvpPhase: PvpMatchPhase | null = null;
  private pvpKnockVelX = 0;
  private pvpKnockVelZ = 0;

  private worldCtrl!: WorldBuildResult;
  private lobbyColliderGrid!: StaticColliderGrid;
  private combatColliderGrid!: StaticColliderGrid;
  private activeColliderGrid!: StaticColliderGrid;
  private zombieGrid = new SpatialHashGrid<ZombieEntity>(8);
  private zombieQueryScratch: ZombieEntity[] = [];
  private zombieSnapshotScratch: ZombieEntity[] = [];
  private lockOnScratch: ZombieEntity[] = [];
  private casterCandidateScratch: ZombieEntity[] = [];
  private casterCandidateDistSqScratch: number[] = [];
  private casterAssignedTargetScratch: (ZombieEntity | null)[] = [];
  private casterInFlightTargetCounts = new Map<number, number>();
  private casterRecentTargetIds: number[] = [];
  private entityLightPool!: FixedPointLightPool;
  private lods: THREE.LOD[] = [];
  private updateWorldFn: (elapsed: number, dt?: number, focusX?: number, focusZ?: number) => void = () => {};
  private realisticVisuals: RealisticVisualsController | null = null;

  // Zone & Wave Management State
  private activeZone: PlayZone = 'park_lobby';
  private runId = 1;
  private claimedWaveKeys = new Set<string>();
  private waveCleared = false;
  private waveDurationSec = 120;
  private waveTimeRemainingSec = 120;
  private coopPlayerCount = 1;
  private waveSpawnedForCurrentDeployment = false;
  private portalAutoCooldown = 0;
  private zoneTransitionAlpha = 0;
  private zoneTransitionTarget: PlayZone | null = null;
  private zoneTransitionAction: (() => void) | null = null;

  private zombies: ZombieEntity[] = [];
  private pickups: PickupEntity[] = [];
  private expOrbs: ExpOrbEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private bilePools: BilePoolHazard[] = [];
  private waveReinforcements: WaveEnemySpec[] = [];
  private waveReinforcementsSpawned = false;
  private waveTotalCount = 6;
  private waveInitialHpTotal = 0;
  private waveSpawnDelayTimer = 0;
  private waveBreatherTimer = 0;

  // Fountain, Runes, Bounties & World Events (synced from React RPG state)
  private fountainRanks: Record<string, number> = {};
  private fountainStatueLevel = 1;
  private fountainBonuses: FountainBonusBlock = computeFountainBonuses({}, 1);
  private equippedRunes: Record<RuneSocket, string | null> = {
    skill: 'rune_sk_haste',
    charge: 'rune_ch_heavy',
    burst: 'rune_bu_nova',
  };
  private runeRanks: Record<string, number> = {
    rune_sk_haste: 1,
    rune_ch_heavy: 1,
    rune_bu_nova: 1,
  };
  private activeRunBuffs: ActiveRunBuff[] = [];
  private activeBounty: ActiveBountyState | null = null;
  private activeWorldEvent: ActiveWorldEventState | null = null;
  private savedBankedExp = 0;
  private savedApoShards = 0;
  private savedRadiantShards = 0;
  private savedWave = 1;

  private phase: GamePhase = 'title';
  private isSoftwareGl = false;
  private contextLost = false;
  private contextLostTimer: number | null = null;
  private initialized = false;
  private disposed = false;
  private eventsAttached = false;
  private frameId = 0;
  private outfitSkin: CharacterSkinId | null = null;

  // Input & Targeting state
  private keys: Record<string, boolean> = {};
  private joyVec = { x: 0, y: 0 };
  private moveDir = new THREE.Vector3(0, 0, 1);
  private attackHeld = false;
  private attackChargeTimer = 0;
  private readonly inputBuffer = new InputBuffer(150);
  private lockedTargetId: number | null = null;
  private hardLockedTargetId: number | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private pointerStartPos = new Map<number, { x: number; y: number }>();
  private pointerHasMoved = new Map<number, boolean>();
  private lastPinchDist: number | null = null;

  // Stamina, Perfect Dodge Slow-Mo Counter & Class Specialty Gauge
  private stamina = STAMINA_BASE_MAX;
  private isExhausted = false;
  private overdriveStaminaReplenishesLeft = 0;
  private isRecoveringObstacleOverlap = false;
  private casterLockParticleTimer = 0;
  private slowMoTimer = 0;
  private counterReadySec = 0;
  private classResource: ClassResourceState = createClassResourceState('saber');

  // Player & Simulation state
  private playerState = {
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    kills: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    wave: 1,
    attackCd: 0,
    slashTimer: 0,
    dashTimer: 0,
    dashCd: 0,
    overdriveTimer: 0,
    hitFlash: 0,
    invulnTimer: 0,
    facing: new THREE.Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2),
  };

  private loadout: Loadout = DEFAULT_LOADOUT;
  private mods: StatMods = combineMods(DEFAULT_LOADOUT);
  private stats: StatBlock = computeStats(createInitialRpg(), DEFAULT_LOADOUT);
  private talentLevels: Record<TalentSlot, number> = createEmptyTalentLevels();
  private equippedStones: Record<TalentSlot, ElementType | null> = createEmptyEquippedStones();
  private activeTalentSlot: TalentSlot = 'skill';
  private chainIdx = 0;
  private chainTimer = 0;
  private curStep: AttackStep | null = null;
  private activeAttackState: {
    step: AttackStep;
    stepIndex: number;
    isCounterStrike: boolean;
    windupSec: number;
    activeSec: number;
    recoverySec: number;
    elapsedSec: number;
    impactFired: boolean;
    splitCount: number;
    splitsFired: number;
  } | null = null;
  private statuses = new Map<ZombieEntity, ZombieStatus>();
  private skillCd = 0;
  private energy = 0; // 0..100
  private hasteTimer = 0;
  private rageTimer = 0;
  private upgradeScaleTimer: number | null = null;
  private cachedWaveDefNum = -1;
  private cachedWaveDef: WaveDefinition | null = null;
  private lastHudSignature = '';

  private titleViewMode: 'hero' | 'map' = 'hero';
  private characterFocus = false;
  private characterMenuTab: string | null = null;
  private fountainFocus = false;
  private safeZoneThirdPerson = true;
  private battlefieldCameraMode: 'isometric' | 'third_person' = 'isometric';
  private lobbyOrbitYaw = Math.atan2(-PLAZA_SPAWN_X, -PLAZA_SPAWN_Z);
  private lobbyOrbitPitch = 0.34;
  private lobbyOrbitDist = 7.4;
  private lobbyCamPos = new THREE.Vector3(PLAZA_SPAWN_X - 5.2, 4.2, PLAZA_SPAWN_Z + 5.2);
  private lobbyCamLook = new THREE.Vector3(0, 1.5, 0);
  private lobbyTargetScratch = new THREE.Vector3();
  private lobbyDesiredScratch = new THREE.Vector3();
  private lobbyCamNeedsSnap = true;
  private fountainCamPos = new THREE.Vector3(9.2, 6.8, 22.0);
  private fountainCamLook = new THREE.Vector3(3.6, 2.5, 1.5);
  private preFountainPos = new THREE.Vector3();
  private preFountainYaw = 0;
  private hasPreFountainPose = false;
  private menuOrbitAngle = 0;
  private menuOrbitBlend = 0;
  private titleHeroCamBlend = 1;
  private titleHeroYawOffset = 0;
  private titleMapPan = { x: 4, z: 12 };
  private summonStageGroup!: THREE.Group;
  private summonSphereMesh!: THREE.Mesh;
  private summonSphereMat!: THREE.ShaderMaterial;
  private summonRingInnerMat!: THREE.MeshBasicMaterial;
  private summonRingOuterMat!: THREE.MeshBasicMaterial;
  private summonOuterRunes!: THREE.Mesh;
  private staminaCurveMesh!: THREE.Mesh;
  private staminaCurveMat!: THREE.ShaderMaterial;
  private startBurstTimer = 0;
  private startCameraPullTimer = 0;

  private hitstopTimer = 0;
  private lastHitStopMs = 0;
  private hitStopHistoryMs: number[] = [];
  private parryActiveTimer = 0;
  private parryElapsedSec = 0;
  private trauma = 0;
  private traumaTime = 0;
  private baseZoom = DEFAULT_GAMEPLAY_ZOOM;
  private zoomPunch = 0;
  private shakeStrength = 1.0;
  private reducedMotion = false;
  private pickupSpawnTimer = 4;
  private nextFloatId = 1;
  private dashTrailTimer = 0;
  private prevPlayerYaw = 0;
  private readonly prevPhysPlayerPos = new THREE.Vector3(PLAZA_SPAWN_X, 0, PLAZA_SPAWN_Z);
  private readonly curPhysPlayerPos = new THREE.Vector3(PLAZA_SPAWN_X, 0, PLAZA_SPAWN_Z);
  private prevPhysPlayerYaw = -Math.PI * 0.25;
  private curPhysPlayerYaw = -Math.PI * 0.25;
  private hasPhysPoseSnapshot = false;
  private renderInterpolatedActive = false;
  private footstepMoteTimer = 0;
  private chargeVfxTimer = 0;
  private chargeHoldVisualActive = false;
  private isChannelingCharge = false;
  private chargeChannelTickTimer = 0;
  private chargeTier1Cued = false;
  private projWakeTick = 0;
  private aiRngSeed = 0x51a7f3c1;
  // PDF Overhaul v2.0 Signature Passive state (zero-GC scalars)
  private saberDefAtkBuffTimer = 0;
  private saberDefAtkBonus = 0;
  private archerVolleyRefundCd = 0;
  private lancerTravelAccumM = 0;
  private lancerVelocityStacks = 0;
  private lancerVelocityTimer = 0;
  private berserkerHitDuringSwing = false;
  private riderSatchelTimer = 0;
  private riderSatchelX = 0;
  private riderSatchelZ = 0;
  private riderSatchelDmg = 0;
  private riderSatchelPotency = 1;
  private riderSatchelKnock = 4.5;
  private riderSatchelPoiseMult = 1;
  private riderSatchelRadius = 6;
  private activeSkillDefIgnore = 0;
  private activeGemDefIgnore = 0;
  private hydroGemProcCd = 0;
  private anemoCastStamGained = 0;
  private anemoFloatCd = 0;
  private gemHealFloatAccum = 0;
  private gemHealFloatCd = 0;
  private casterMissileToggle = 1;
  private readonly pendingLightningStrikes: Array<{
    delay: number;
    zombieId: number;
    fallbackX: number;
    fallbackY: number;
    fallbackZ: number;
    mult: number;
    knock: number;
    potency: number;
    poiseMult: number;
    defIgnore: number;
    hex: number;
    coreHex: number;
    el: ElementType | null;
    originSlot?: TalentSlot;
    talentDmg: number;
    talentPoise: number;
    playSound: boolean;
  }> = [];

  private triggerHitStop(sec: number): void {
    const clamped = Math.min(HITSTOP_MAX_SEC, Math.max(HITSTOP_MIN_SEC, sec));
    this.hitstopTimer = Math.max(this.hitstopTimer, clamped);
    const ms = Math.round(clamped * 1000);
    this.lastHitStopMs = ms;
    this.hitStopHistoryMs.push(ms);
    if (this.hitStopHistoryMs.length > 32) {
      this.hitStopHistoryMs.shift();
    }
  }

  private readonly meleeHitBuf: ZombieEntity[] = [];
  private readonly comboTierTable = [
    { rank: 'C', mult: 1.0, index: 0 },
    { rank: 'B', mult: 1.35, index: 1 },
    { rank: 'A', mult: 1.7, index: 2 },
    { rank: 'S', mult: 2.1, index: 3 },
    { rank: 'SS', mult: 2.5, index: 4 },
    { rank: 'SSS', mult: 3.0, index: 5 },
  ] as const;

  private getComboTier(combo: number): { rank: string; mult: number; index: number } {
    return this.comboTierTable[wasmKernels.getComboTierIndex(combo)];
  }

  private syncMusicState(): void {
    if (this.phase === 'title') {
      this.sound.setMusicState('title', 0.15);
      return;
    }
    if (this.phase === 'paused') {
      this.sound.setMusicState('paused', 0.15);
      return;
    }
    if (this.phase === 'gameover') {
      this.sound.setMusicState('gameover', 0.15);
      return;
    }
    if (this.activeZone === 'park_lobby') {
      this.sound.setMusicState('lobby', 0.25);
      return;
    }
    const ps = this.playerState;
    const hasBoss = this.zombies.some((z) => z.kind === 'boss');
    const intensity = Math.min(
      1,
      0.22 +
        Math.min(1, ps.combo / 25) * 0.45 +
        (ps.overdriveTimer > 0 ? 0.32 : 0) +
        (hasBoss ? 0.28 : 0)
    );
    this.sound.setMusicState('combat', intensity, hasBoss);
  }

  // Timing & Telemetry
  private lastTime = performance.now();
  private timer = new THREE.Timer();
  private elapsed = 0;
  private accumulator = 0;
  private frames = 0;
  private fpsTimer = 0;
  private currentFps = 60;
  private hudSyncTimer = 0;

  // Bound event listeners for clean teardown
  private onResizeBound = () => this.handleResize();
  private onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private onBlurBound = () => this.handleWindowBlur();
  private onWheelBound = (e: WheelEvent) => this.handleWheel(e);
  private onPointerDownBound = (e: PointerEvent) => this.handleCanvasPointerDown(e);
  private onPointerMoveBound = (e: PointerEvent) => this.handleCanvasPointerMove(e);
  private onPointerUpBound = (e: PointerEvent) => this.handleCanvasPointerUp(e);
  private onContextLostBound = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.telemetry.contextLostCount++;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.contextLostTimer === null) {
      this.contextLostTimer = window.setTimeout(() => {
        this.contextLostTimer = null;
        if (this.contextLost && !this.disposed) {
          this.callbacks.onFatalError(
            'WebGL graphics context could not be restored automatically. Retry in Low-Power Mode or reload the browser tab.'
          );
        }
      }, 6000);
    }
  };
  private onContextRestoredBound = () => {
    this.contextLost = false;
    if (this.contextLostTimer !== null) {
      clearTimeout(this.contextLostTimer);
      this.contextLostTimer = null;
    }
    if (!this.disposed && this.renderer) {
      const gl = this.renderer.getContext();
      if (gl.isContextLost()) return;
      this.emptyShaderErrorCount = 0;
      this.shaderErrorFallbackPending = false;
      this.renderer.debug.checkShaderErrors = true;
      try {
        // 1. Rebuild procedural sky/ground PMREM environment map for reflections
        if (this.scene) {
          this.scene.environment = null;
        }
        if (this.envRenderTarget) {
          this.envRenderTarget.dispose();
          this.envRenderTarget = null;
        }
        this.envRenderTarget = createOutdoorDioramaEnvironment(this.renderer);
        if (this.scene) {
          this.scene.environment = this.envRenderTarget.texture;
        }

        // 2. Rebuild post-processing EffectComposer, bloom targets & depth texture
        const w = Math.max(1, this.container.clientWidth || window.innerWidth);
        const h = Math.max(1, this.container.clientHeight || window.innerHeight);
        this.disposePostProcessing();
        this.setupPostProcessing(w, h);

        // 3. Invalidate shadow map so it regenerates cleanly on the next frame
        if (this.renderer.shadowMap.enabled) {
          this.renderer.shadowMap.needsUpdate = true;
        }

        // 4. Re-warm active pipeline shaders safely
        if (!this.isSoftwareGl && !this.safeMode && this.scene && this.camera) {
          this.prewarmPipelineShaders(false);
        }
      } catch (err) {
        // If rebuilding post-processing fails during restore, drop safely to direct rendering
        console.warn('Context recovery post-processing rebuild failed; falling back to direct rendering.', err);
        this.postProcessingUnavailable = true;
        this.disposePostProcessing();
      } finally {
        if (this.renderer) {
          this.renderer.debug.checkShaderErrors = false;
        }
      }
      this.callbacks.onContextRestored?.();
      this.lastTime = performance.now();
      this.scheduleNextFrame();
    }
  };

  constructor(container: HTMLElement, callbacks: EngineCallbacks, options?: EngineOptions) {
    this.container = container;
    this.callbacks = callbacks;
    this.safeMode = Boolean(options?.safeMode);
    void this.init().catch((err) => {
      console.error('GameEngine init fatal error caught:', err);
      if (this.disposed) return;
      if (this.callbacks.onInitError) {
        this.callbacks.onInitError(err);
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        this.callbacks.onFatalError(msg);
      }
    });
  }

  private lastYieldPaintMs = 0;

  private yieldMicroTaskTurn(): Promise<void> {
    return new Promise((resolve) => {
      if (typeof MessageChannel !== 'undefined') {
        const ch = new MessageChannel();
        ch.port1.onmessage = () => {
          ch.port1.close();
          ch.port2.close();
          resolve();
        };
        ch.port2.postMessage(undefined);
      } else {
        setTimeout(resolve, 0);
      }
    });
  }

  private yieldToPaint(forceFrame = false): Promise<void> {
    const now = performance.now();
    if (!forceFrame && now - this.lastYieldPaintMs < 12) {
      return this.yieldMicroTaskTurn();
    }
    return new Promise((resolve) => {
      let resolved = false;
      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          this.lastYieldPaintMs = performance.now();
          resolve();
        }
      }, 50);

      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          if (!resolved) {
            resolved = true;
            clearTimeout(timeout);
            this.lastYieldPaintMs = performance.now();
            resolve();
          }
        });
      } else {
        clearTimeout(timeout);
        setTimeout(() => {
          if (!resolved) {
            resolved = true;
            this.lastYieldPaintMs = performance.now();
            resolve();
          }
        }, 0);
      }
    });
  }

  private emitLoadProgress(id: EngineLoadTaskId, fraction: number, detail?: string): void {
    if (this.disposed) return;
    this.callbacks.onLoadProgress?.({ id, fraction, detail });
  }

  private getMaxDpr(): number {
    const isTouchDevice = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    if (this.safeMode || this.isSoftwareGl) return 1;
    // Cap touch and <=4GB RAM devices to LOW_RAM_DPR_CAP (1.25) to prevent fill-rate exhaustion
    return isTouchDevice || this.isLowMemoryDevice ? LOW_RAM_DPR_CAP : 2;
  }

  private async init(): Promise<void> {
    this.lastYieldPaintMs = performance.now();
    // Yield one macrotask first so React's save-hydration & portrait-preload effects dispatch cleanly
    await this.yieldMicroTaskTurn();
    if (this.disposed) return;
    this.emitLoadProgress('webgl', 0, 'Creating WebGL2 context & sky dome');
    await this.yieldToPaint(false);
    if (this.disposed) return;

    // Clear any stale DOM nodes inside the isolated mount container
    while (this.container.firstChild) {
      this.container.removeChild(this.container.firstChild);
    }

    if (typeof WebGL2RenderingContext === 'undefined') {
      throw new Error('WebGL2 is not supported by this browser.');
    }

    const nav =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { deviceMemory?: number })
        : null;
    const isTouchDevice = Boolean(nav && nav.maxTouchPoints > 0);
    const deviceMem = nav?.deviceMemory;
    const hwCores = nav?.hardwareConcurrency;
    this.isLowMemoryDevice =
      (typeof deviceMem === 'number' && deviceMem > 0 && deviceMem <= 4) ||
      (typeof hwCores === 'number' && hwCores > 0 && hwCores <= 4);

    // EffectComposer renders offscreen; skip allocating an unused MSAA canvas backbuffer on 4GB RAM / touch GPUs
    const requestMainAa = !this.safeMode && !this.isLowMemoryDevice && !isTouchDevice;
    const baseAttrs: WebGLContextAttributes = {
      alpha: false,
      depth: true,
      stencil: false,
      antialias: requestMainAa,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: this.safeMode ? 'low-power' : 'default',
      failIfMajorPerformanceCaveat: false,
    };

    const attempts: Array<{ attrs: WebGLContextAttributes; aa: boolean }> = requestMainAa
      ? [
          { attrs: baseAttrs, aa: true },
          { attrs: { ...baseAttrs, antialias: false }, aa: false },
          { attrs: { ...baseAttrs, antialias: false, powerPreference: 'low-power' }, aa: false },
        ]
      : [
          { attrs: { ...baseAttrs, antialias: false }, aa: false },
          { attrs: { ...baseAttrs, antialias: false, powerPreference: 'low-power' }, aa: false },
        ];

    let canvas: HTMLCanvasElement | null = null;
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    let usingAntialias = requestMainAa;
    let creationReason = '';
    this.isWebGL2 = false;

    const releaseCtx = (ctx: WebGLRenderingContext | WebGL2RenderingContext | null) => {
      if (!ctx || ctx.isContextLost()) return;
      try {
        ctx.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // Ignore release errors
      }
    };

    // Always allocate a fresh <canvas> per attempt per HTML5 Canvas getContext spec.
    // Try WebGL2 first, then fall back cleanly to WebGL1 if WebGL2 is unavailable.
    const contextTypes: Array<'webgl2' | 'webgl'> = ['webgl2', 'webgl'];
    outer: for (const ctxType of contextTypes) {
      for (const attempt of attempts) {
        const candidate = document.createElement('canvas');
        const onCreateErr = (ev: Event) => {
          const status = (ev as WebGLContextEvent).statusMessage;
          if (status) creationReason = status;
        };
        candidate.addEventListener('webglcontextcreationerror', onCreateErr, false);
        let ctx: WebGLRenderingContext | WebGL2RenderingContext | null = null;
        try {
          ctx = candidate.getContext(ctxType, attempt.attrs) as
            | WebGLRenderingContext
            | WebGL2RenderingContext
            | null;
        } catch {
          ctx = null;
        }
        candidate.removeEventListener('webglcontextcreationerror', onCreateErr, false);

        if (ctx && !ctx.isContextLost()) {
          canvas = candidate;
          gl = ctx;
          usingAntialias = attempt.aa;
          this.isWebGL2 = ctxType === 'webgl2';
          break outer;
        }
        releaseCtx(ctx);
        if (/blocked/i.test(creationReason)) {
          break outer;
        }
      }
    }

    if (!gl || !canvas) {
      const reasonSuffix = creationReason ? ` (${creationReason})` : '';
      if (/blocked|context loss/i.test(creationReason)) {
        throw new Error(
          `WebGL graphics context is blocked by the browser${reasonSuffix}. Refresh the main browser tab (or open in a new tab) to reset browser graphics.`
        );
      }
      throw new Error(
        `WebGL graphics context is unavailable${reasonSuffix}. Try Low-Power Mode or reload the browser tab.`
      );
    }

    this.isSoftwareGl = detectSoftwareGlFromContext(gl);
    const useShadows = !this.isSoftwareGl && !this.safeMode;

    try {
      this.scene = new THREE.Scene();
      this.parkSkyTex = this.registry.trackTex(createParkSkyTexture());
      this.battleSkyTex = this.registry.trackTex(createBattleSkyTexture());
      this.pvpSkyTex = this.registry.trackTex(createPvpSkyTexture());
      this.scene.background = this.parkSkyTex;
      this.sceneFog = new THREE.Fog(0xcde7eb, 96, 295);
      this.scene.fog = this.sceneFog;

      this.renderer = new THREE.WebGLRenderer({
        canvas,
        context: gl as unknown as WebGLRenderingContext,
        alpha: false,
        antialias: usingAntialias && !this.isSoftwareGl && !this.safeMode,
        powerPreference: this.safeMode ? 'low-power' : 'default',
        failIfMajorPerformanceCaveat: false,
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.04;
      this.renderer.debug.onShaderError = (errGl, program, glVert, glFrag) => {
        if (this.disposed || this.contextLost || errGl.isContextLost()) {
          return;
        }
        const programLog = (errGl.getProgramInfoLog(program) || '').trim();
        const vertLog = (errGl.getShaderInfoLog(glVert) || '').trim();
        const fragLog = (errGl.getShaderInfoLog(glFrag) || '').trim();
        const hasDiagnostics = Boolean(programLog || vertLog || fragLog);

        // If multi-pass post-processing is active, fall back cleanly to direct ACES + sRGB rendering
        // on either empty driver link logs OR explicit post-processing/validation errors.
        if (this.composer && !this.shaderErrorFallbackPending) {
          this.postProcessingUnavailable = true;
          this.shaderErrorFallbackPending = true;
        }
        if (!hasDiagnostics) {
          this.emptyShaderErrorCount++;
          if (this.emptyShaderErrorCount === 1) {
            console.warn(
              'WebGL shader program link failed with empty diagnostics; falling back to direct rendering.'
            );
          }
          return;
        }
        console.warn(
          `WebGL shader warning (fallback=${this.shaderErrorFallbackPending ? 'direct' : 'none'}): ${errGl.getError()}\n${programLog}\n${vertLog}\n${fragLog}`
        );
      };
      if (isTouchDevice && !this.qualityTierExplicitlySet) {
        this.qualityTier = 'medium';
        this.drs.setScale(0.85);
        this.fpsFailsafe.setBaseRenderScale(0.85);
      } else if (isTouchDevice) {
        this.drs.setScale(0.85);
        this.fpsFailsafe.setBaseRenderScale(0.85);
      }
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.getMaxDpr()) * this.drs.getScale());
      this.renderer.setSize(
        this.container.clientWidth || window.innerWidth,
        this.container.clientHeight || window.innerHeight
      );
      this.renderer.shadowMap.enabled = useShadows;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';

      this.container.appendChild(this.renderer.domElement);
      this.timer.connect(document);

      // Golden-hour outdoor sky/ground environment map for warm specular sheen on water, bronze & weapons
      this.envRenderTarget = createOutdoorDioramaEnvironment(this.renderer);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.42;
      this.emitLoadProgress('webgl', 1, 'WebGL2 renderer & sky environment ready');

      Object.assign(window, {
        renderer: this.renderer,
        scene: this.scene,
        __GAME_DIAGNOSTICS__: () => this.getDiagnostics(),
        __APO_DEBUG__: {
          getState: () => {
            const chain = ATTACK_CHAINS[this.loadout.servantClass];
            const boss = this.zombies.find((z) => z.kind === 'boss' && z.hp > 0) ?? null;
            return {
              phase: this.phase,
              activeZone: this.activeZone,
              chainIdx: this.chainIdx,
              chainLength: chain.length,
              combo: this.playerState.combo,
              attackCd: this.playerState.attackCd,
              lastHitStopMs: this.lastHitStopMs,
              hitStopHistoryMs: [...this.hitStopHistoryMs],
              parryActiveTimer: this.parryActiveTimer,
              counterReadySec: this.counterReadySec,
              zombiesCount: this.zombies.length,
              boss: boss
                ? {
                    id: boss.id,
                    name: boss.bossName ?? 'Alpha Ironclad Husk',
                    hp: boss.hp,
                    maxHp: boss.maxHp,
                    phase: boss.bossPhase ?? boss.bossFsm?.phase ?? 1,
                    fsmState: boss.bossFsm?.state ?? boss.state,
                    pattern: boss.bossFsm?.pattern ?? null,
                    telegraphVisible: Boolean(boss.telegraphRing?.visible),
                    telegraphDecalKind:
                      boss.telegraphDecalKind ?? boss.bossFsm?.telegraphDecalKind ?? null,
                    telegraphProgress: boss.bossFsm?.telegraphProgress ?? 0,
                    poise: boss.stagger,
                    maxPoise: boss.maxStagger,
                  }
                : null,
            };
          },
          enterCombat: () => {
            if (this.phase === 'title') {
              this.startGame();
            }
            this.zoneTransitionTarget = null;
            this.zoneTransitionAction = null;
            this.zoneTransitionAlpha = 0;
            this.clearCombatEntities();
            this.applyZoneSwitch('combat_zone');
            this.waveSpawnedForCurrentDeployment = true;
            this.worldCtrl.setReturnPortalActive(false);
            this.spawnWave(this.playerState.wave);
            this.syncHud(true);
          },
          spawnTestBoss: () => {
            if (this.phase === 'title') {
              this.startGame();
            }
            if (this.activeZone !== 'combat_zone') {
              this.zoneTransitionTarget = null;
              this.zoneTransitionAction = null;
              this.zoneTransitionAlpha = 0;
              this.clearCombatEntities();
              this.applyZoneSwitch('combat_zone');
              this.waveSpawnedForCurrentDeployment = true;
            }
            const existingBoss = this.zombies.find((z) => z.kind === 'boss' && z.hp > 0);
            if (existingBoss) return existingBoss.id;
            const pp = this.playerRig.group.position;
            const fx = this.playerState.facing.x || 0;
            const fz = this.playerState.facing.z || 1;
            const z = this.spawnEnemySpec(
              { kind: 'boss', tier: 'boss', elemental: true },
              Math.max(5, this.playerState.wave)
            );
            const bx = pp.x + fx * 4.5;
            const bz = pp.z + fz * 4.5;
            z.group.position.set(bx, getGroundElevation(bx, bz), bz);
            this.resolveCollisions(z.group.position, z.radius, true);
            z.group.position.y = getGroundElevation(z.group.position.x, z.group.position.z);
            if (z.bossFsm) {
              z.bossFsm.attackCooldown = 0.15;
            }
            z.attackCd = 0.15;
            this.syncHud(true);
            return z.id;
          },
          damageBossToRatio: (ratio: number) => {
            const boss = this.zombies.find((z) => z.kind === 'boss' && z.hp > 0);
            if (!boss) return null;
            const clamped = Math.max(0.01, Math.min(1, ratio));
            boss.hp = Math.max(1, Math.floor(boss.maxHp * clamped));
            if (boss.bossFsm) {
              boss.bossFsm.attackCooldown = 0.1;
            }
            this.syncHud(true);
            return boss.hp;
          },
          triggerAttack: () => {
            this.executeAttack();
          },
          triggerDash: () => {
            this.executeDash();
          },
          triggerSkill: () => {
            this.castSkill();
          },
        },
      });

      this.emitLoadProgress('postfx', 0, 'Allocating cameras, bloom & mist passes');
      await this.yieldToPaint();
      if (this.disposed) {
        this.dispose();
        return;
      }

      // Locked Isometric Orthographic Camera
      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      const aspect = width / height;
      this.cameraController = new CameraController(
        width,
        height,
        {
          x: PLAZA_SPAWN_X,
          y: getGroundElevation(PLAZA_SPAWN_X, PLAZA_SPAWN_Z) + 1.26,
          z: PLAZA_SPAWN_Z,
        },
        3.35
      );
      this.camera = this.cameraController.camera;

      // Safe Zone 3rd-Person Back Perspective Camera
      this.lobbyCamera = new THREE.PerspectiveCamera(52, aspect, 0.15, 460);
      this.lobbyCamera.position.copy(this.lobbyCamPos);
      this.lobbyCamera.lookAt(this.lobbyCamLook);
      this.lobbyCamera.updateProjectionMatrix();

      // Cinematic Low-Angle Perspective Camera for Statue / Fountain Worship View
      this.fountainCamera = new THREE.PerspectiveCamera(42, aspect, 0.1, 460);
      this.fountainCamera.position.set(5.8, 2.75, 16.8);
      this.fountainCamera.lookAt(5.2, 3.2, 0.0);
      this.fountainCamera.updateProjectionMatrix();

      this.setupPostProcessing(width, height);
      this.hemiLight = new THREE.HemisphereLight(
        REALISTIC_VISUAL_CONFIG.hemiSkyColor,
        REALISTIC_VISUAL_CONFIG.hemiGroundColor,
        REALISTIC_VISUAL_CONFIG.hemiIntensity
      );
      this.hemiLight.layers.enable(RENDER_LAYERS.CHARACTERS);
      this.hemiLight.layers.enable(RENDER_LAYERS.ATTACK_FX);
      this.scene.add(this.hemiLight);

      this.keyLight = new THREE.DirectionalLight(
        REALISTIC_VISUAL_CONFIG.sunColor,
        REALISTIC_VISUAL_CONFIG.sunIntensity
      );
      configureRealisticRendererAndLighting(
        this.renderer,
        this.keyLight,
        this.hemiLight,
        useShadows
      );
      this.shadowTexelSize = updateShadowQualityForTier(
        this.keyLight,
        this.qualityTier,
        useShadows,
        this.isLowMemoryDevice
      );
      this.keyLight.layers.enable(RENDER_LAYERS.CHARACTERS);
      this.keyLight.layers.enable(RENDER_LAYERS.ATTACK_FX);
      this.scene.add(this.keyLight);
      this.scene.add(this.keyLight.target);

      // Vibrant Sky-Bounce Back Fill Light for Spatial Separation
      this.rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.58);
      this.rimLight.position.set(-34, 24, -28);
      this.rimLight.layers.enable(RENDER_LAYERS.CHARACTERS);
      this.rimLight.layers.enable(RENDER_LAYERS.ATTACK_FX);
      this.scene.add(this.rimLight);

      // Soft Portrait Fill Light for Character Showcase & Close-ups
      this.heroKeyLight = new THREE.DirectionalLight(0xfff8eb, 0.28);
      this.heroKeyLight.position.set(PLAZA_SPAWN_X - 18, 13, PLAZA_SPAWN_Z + 12);
      this.heroKeyLight.layers.enable(RENDER_LAYERS.CHARACTERS);
      this.scene.add(this.heroKeyLight);
      this.scene.add(this.heroKeyLight.target);

      this.heroKeySpot = new THREE.SpotLight(0xfff6e5, 0.9, 15, Math.PI / 7, 0.9, 1.5);
      this.heroKeySpot.position.set(PLAZA_SPAWN_X - 5, 7, PLAZA_SPAWN_Z + 5);
      this.heroKeySpot.layers.enable(RENDER_LAYERS.CHARACTERS);
      this.scene.add(this.heroKeySpot);
      this.scene.add(this.heroKeySpot.target);
      this.emitLoadProgress('postfx', 1, 'Post-processing & lighting configured');

      this.emitLoadProgress('palette', 0, 'Generating PBR materials & surface textures');
      await this.yieldToPaint();
      if (this.disposed) {
        this.dispose();
        return;
      }

      // Build Shared Materials, Calibrated Kidapawan World, Player, Zombies, Particles
      this.palette = createMaterialPalette(this.registry);
      this.emitLoadProgress('palette', 1, 'Material palette synthesized');

      this.emitLoadProgress('world', 0, 'Building Kidapawan Plaza & Combat sectors');
      await this.yieldToPaint(true);
      if (this.disposed) {
        this.dispose();
        return;
      }

      const world = buildKidapawanWorld(this.scene, this.palette, this.registry, {
        deferInitialZone: true,
      });
      this.worldCtrl = world;
      this.worldCtrl.setPixelRatio(this.renderer.getPixelRatio());
      this.worldCtrl.setFountainVisualTier(this.fountainBonuses.visualTier);
      this.worldCtrl.setBeaconPositions(
        this.activeBounty && !this.activeBounty.completed
          ? [this.activeBounty.def.targetX, this.activeBounty.def.targetZ]
          : null,
        this.activeWorldEvent && !this.activeWorldEvent.completed
          ? [this.activeWorldEvent.def.x, this.activeWorldEvent.def.z]
          : null
      );
      this.lobbyColliderGrid = new StaticColliderGrid(world.lobbyColliders);
      this.combatColliderGrid = new StaticColliderGrid(world.combatColliders);
      this.activeColliderGrid = this.lobbyColliderGrid;
      this.activeColliderGrid.uploadToWasm();
      this.lods = world.lods;
      this.updateWorldFn = world.updateWorld;
      this.emitLoadProgress('world', 1, 'World sectors & collision grids built');

      this.emitLoadProgress('entities', 0, 'Assembling Servant rig & sanctuary stage');
      await this.yieldToPaint();
      if (this.disposed) {
        this.dispose();
        return;
      }

      const spawnGroundY = getGroundElevation(PLAZA_SPAWN_X, PLAZA_SPAWN_Z);
      this.playerRig = createPlayerRig(this.palette, this.registry, this.qualityTier);
      this.playerRig.group.position.set(PLAZA_SPAWN_X, spawnGroundY + 0.24, PLAZA_SPAWN_Z);
      this.playerRig.group.rotation.y = -Math.PI * 0.25;

      // Cozy Storybook Rounded Brass & Glass Player Charm Lantern
      const playerLantern = new THREE.Group();
      playerLantern.position.set(-0.35, 0.95, 0.18);
      const lanternFrame = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 12), 0x8f5e38, 0.02, this.registry),
        this.palette.wood
      );
      const lanternCore = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(0.09, 12, 10), 0xfff3c4, 0.015, this.registry),
        this.palette.lanternGlow
      );
      const lanternCap = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(0.13, 0.1, 14), 0x6b472c, 0.02, this.registry),
        this.palette.wood
      );
      lanternCap.position.y = 0.14;
      lanternFrame.add(lanternCore);
      lanternFrame.add(lanternCap);
      playerLantern.add(lanternFrame);

      this.playerLanternLight = new THREE.PointLight(0xffe6a3, 0, 11, 1.8);
      this.playerLanternLight.position.set(0, 0, 0);
      this.playerLanternLight.layers.enable(RENDER_LAYERS.CHARACTERS);
      playerLantern.add(this.playerLanternLight);
      this.playerRig.group.add(playerLantern);

      this.scene.add(this.playerRig.group);
      this.remotePlayers = new RemotePlayerManager(this.scene, this.palette, this.registry, this.qualityTier);
      // Permanent entity PointLight pool (allocated before prewarm so NUM_POINT_LIGHTS is locked forever)
      this.entityLightPool = new FixedPointLightPool(this.scene, ENTITY_POINT_LIGHT_SLOTS, {
        enableLayer: RENDER_LAYERS.CHARACTERS,
      });

      this.summonStageGroup = new THREE.Group();
      this.summonStageGroup.position.set(PLAZA_SPAWN_X, spawnGroundY, PLAZA_SPAWN_Z);

      const baseMat = this.registry.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x292524, metalness: 0.78, roughness: 0.28 })
      );
      const topMat = this.registry.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x57534e, metalness: 0.82, roughness: 0.22 })
      );
      const baseMesh = new THREE.Mesh(
        this.registry.trackGeo(new THREE.CylinderGeometry(1.62, 1.78, 0.16, 40)),
        baseMat
      );
      baseMesh.position.y = 0.08;
      baseMesh.receiveShadow = true;
      baseMesh.castShadow = true;
      this.summonStageGroup.add(baseMesh);

      const topMesh = new THREE.Mesh(
        this.registry.trackGeo(new THREE.CylinderGeometry(1.32, 1.44, 0.1, 40)),
        topMat
      );
      topMesh.position.y = 0.19;
      topMesh.receiveShadow = true;
      topMesh.castShadow = true;
      this.summonStageGroup.add(topMesh);

      const elemHex = this.getPrimaryElementHex();
      this.summonRingInnerMat = this.registry.trackMat(
        new THREE.MeshBasicMaterial({
          color: elemHex,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        })
      );
      const innerRing = new THREE.Mesh(
        this.registry.trackGeo(new THREE.RingGeometry(1.16, 1.28, 48).rotateX(-Math.PI / 2)),
        this.summonRingInnerMat
      );
      innerRing.position.y = 0.245;
      this.summonStageGroup.add(innerRing);

      this.summonRingOuterMat = this.registry.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
        })
      );
      this.summonOuterRunes = new THREE.Mesh(
        this.registry.trackGeo(new THREE.RingGeometry(2.34, 2.58, 6, 1).rotateX(-Math.PI / 2)),
        this.summonRingOuterMat
      );
      this.summonOuterRunes.position.y = 0.04;
      this.summonStageGroup.add(this.summonOuterRunes);

      const outerHalo = new THREE.Mesh(
        this.registry.trackGeo(new THREE.RingGeometry(2.64, 2.76, 48).rotateX(-Math.PI / 2)),
        this.summonRingOuterMat
      );
      outerHalo.position.y = 0.035;
      this.summonStageGroup.add(outerHalo);

      this.summonSphereMat = this.registry.trackMat(
        createEnergySphereShaderMaterial(0x7dd3fc, elemHex)
      );
      this.summonSphereMesh = new THREE.Mesh(
        this.registry.trackGeo(new THREE.SphereGeometry(2.482, 44, 32)),
        this.summonSphereMat
      );
      this.summonSphereMesh.position.y = 1.26;
      this.summonSphereMesh.renderOrder = 6;
      this.summonStageGroup.add(this.summonSphereMesh);

      this.scene.add(this.summonStageGroup);

      this.targetReticle = createTargetReticle(this.registry);
      this.scene.add(this.targetReticle.group);

      this.staminaCurveMat = this.registry.trackMat(createStaminaCurveShaderMaterial());
      this.staminaCurveMesh = new THREE.Mesh(
        this.registry.trackGeo(new THREE.PlaneGeometry(3.1, 3.1).rotateX(-Math.PI / 2)),
        this.staminaCurveMat
      );
      this.staminaCurveMesh.position.set(PLAZA_SPAWN_X, spawnGroundY + 0.14, PLAZA_SPAWN_Z);
      this.staminaCurveMesh.renderOrder = 7;
      this.staminaCurveMesh.visible = false;
      this.scene.add(this.staminaCurveMesh);

      this.emitLoadProgress('entities', 0.45, 'Pre-warming enemy templates & FX pools');
      await this.yieldToPaint();
      if (this.disposed) {
        this.dispose();
        return;
      }

      this.zombieTemplates = createZombieTemplates(this.registry, this.palette, this.qualityTier);
      this.particles = new ParticlePool(this.scene, this.registry);
      this.sparkStreaks = new SparkStreakPool(this.scene, this.registry);
      this.afterimages = new DashAfterimagePool(this.scene, this.registry);
      this.threatIndicators = new ZombieThreatIndicators(this.scene, this.registry);
      this.fxPool = new FxPool(this.scene, this.registry);
      this.weaponRibbonTrail = new TaperedRibbonTrail(this.scene, this.registry, 20, 0x38bdf8, 0xfef9c3);
      this.dashRibbonTrail = new TaperedRibbonTrail(this.scene, this.registry, 16, 0x38bdf8, 0xe0f2fe);
      this.entityPools = new CombatEntityPools(
        this.scene,
        this.zombieTemplates,
        this.palette,
        this.registry
      );
      this.entityPools.prewarm();

      this.realisticVisuals = applyRealisticSceneVisuals({
        scene: this.scene,
        renderer: this.renderer,
        palette: this.palette,
        registry: this.registry,
        lowMemory: this.isLowMemoryDevice,
      });
      this.emitLoadProgress('entities', 1, 'Hero rig, monsters & FX pools ready');

      this.emitLoadProgress(
        'shadersCombat',
        0,
        useShadows ? 'Compiling Combat District GPU shaders' : 'Streaming Combat District chunks'
      );
      await this.yieldToPaint(true);
      if (this.disposed) {
        this.dispose();
        return;
      }

      this.applyAtmosphereVisuals(0);
      this.worldCtrl.setActiveZone('combat_zone', COMBAT_SPAWN_POS.x, COMBAT_SPAWN_POS.z, aspect);
      this.realisticVisuals?.applyToSubtree(this.scene);
      this.emitLoadProgress('shadersCombat', 1, 'Combat District shaders ready');

      this.emitLoadProgress(
        'shadersLobby',
        0,
        useShadows ? 'Compiling Plaza Lobby GPU shaders' : 'Finalizing Kidapawan Plaza lighting'
      );
      await this.yieldToPaint(true);
      if (this.disposed) {
        this.dispose();
        return;
      }

      this.worldCtrl.setActiveZone('park_lobby', PLAZA_SPAWN_X, PLAZA_SPAWN_Z, aspect);
      this.realisticVisuals?.applyToSubtree(this.scene);
      if (useShadows && !this.isSoftwareGl && !this.safeMode) {
        this.prewarmPipelineShaders(false);
      }
      // Disable synchronous shader-error polling after warm-up for smooth runtime frame times
      if (this.renderer && !this.shaderErrorFallbackPending) {
        this.renderer.debug.checkShaderErrors = false;
      }

      if (this.qualityTierExplicitlySet) {
        this.applyQualityTier(this.qualityTier);
      } else {
        this.applyFailsafeBudget();
      }
      this.applyLoadout();
      if (this.outfitSkin) {
        this.playerRig.setOutfitSkin(this.outfitSkin);
      }
      this.setSavedWave(this.savedWave);
      if (this.characterFocus) {
        const activeTab = this.characterMenuTab;
        if (activeTab === 'bag' || activeTab === 'weapon') {
          this.playerRig.setShowcasePose('weapon');
        } else if (activeTab === 'artifacts' || activeTab === 'runes') {
          this.playerRig.setShowcasePose('runes');
        } else {
          this.playerRig.setShowcasePose('idle');
        }
      }

      this.resetPhysicsPoseSnapshot();
      this.lastChunkFocusX = PLAZA_SPAWN_X;
      this.lastChunkFocusZ = PLAZA_SPAWN_Z;
      this.scene.updateMatrixWorld();

      this.initialized = true;
      this.attachEvents();
      this.syncHud(true);
      this.syncMusicState();
      this.emitLoadProgress('shadersLobby', 1, 'Kidapawan Plaza ready');
      this.lastTime = performance.now();
      this.scheduleNextFrame();
    } catch (err) {
      if (!this.renderer) {
        releaseCtx(gl);
      }
      this.dispose();
      throw err;
    }
  }

  private setupPostProcessing(width: number, height: number): void {
    if (!this.renderer || !this.scene || !this.camera) return;
    const gl = this.renderer.getContext();
    if (gl.isContextLost()) return;
    const supportsFloatRt = Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    );
    const usePostProcessing =
      !this.isSoftwareGl &&
      !this.safeMode &&
      !this.postProcessingUnavailable &&
      !this.isLowMemoryDevice &&
      this.qualityTier !== 'low' &&
      supportsFloatRt;
    if (!usePostProcessing) return;

    const composerDpr = Math.min(window.devicePixelRatio || 1, this.getMaxDpr()) * this.drs.getScale();
    const rtW = Math.max(16, Math.round(width * composerDpr));
    const rtH = Math.max(16, Math.round(height * composerDpr));
    const supportsDepthTex = this.isWebGL2 || Boolean(gl.getExtension('WEBGL_depth_texture'));

    const rtOpts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      depthBuffer: true,
    };
    if (supportsDepthTex) {
      const depthTex = new THREE.DepthTexture(rtW, rtH);
      depthTex.format = THREE.DepthFormat;
      depthTex.type = THREE.UnsignedIntType;
      rtOpts.depthTexture = depthTex;
    }
    const composerTarget = new THREE.WebGLRenderTarget(rtW, rtH, rtOpts);
    composerTarget.texture.name = 'EffectComposer.rt1';
    this.composer = new EffectComposer(this.renderer, composerTarget);
    this.composer.setPixelRatio(composerDpr);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    const effW = Math.max(16, Math.round((width * composerDpr) / 2));
    const effH = Math.max(16, Math.round((height * composerDpr) / 2));
    this.bloomSharedTarget = new THREE.WebGLRenderTarget(effW, effH, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
    });
    this.bloomSharedTarget.texture.generateMipmaps = false;

    // Only allocate secondary character bloom pass on capable non-low-memory hardware
    if (!this.isLowMemoryDevice && this.qualityTier !== 'low') {
      this.charBloomPass = new LayerBloomPass(
        new THREE.Vector2(width * composerDpr, height * composerDpr),
        0.25,
        1.0,
        1.0,
        RENDER_LAYERS.CHARACTERS,
        this.scene,
        this.camera,
        this.bloomSharedTarget,
        true
      );
      this.charBloomPass.setQualityTier(this.qualityTier);
      this.charBloomPass.setUserEnabled(this.activeZone !== 'park_lobby');
      this.composer.addPass(this.charBloomPass);
    }

    // Attack FX, Fountain Jets, Portals, Drops & Crystals Bloom
    this.fxBloomPass = new LayerBloomPass(
      new THREE.Vector2(width * composerDpr, height * composerDpr),
      0.42,
      0.55,
      0.90,
      RENDER_LAYERS.ATTACK_FX,
      this.scene,
      this.camera,
      this.bloomSharedTarget
    );
    this.fxBloomPass.setQualityTier(this.qualityTier);
    this.composer.addPass(this.fxBloomPass);

    // Rolling mist cloud ring masking unloaded areas outside the 0.7x streamed window
    const mistPass = new ShaderPass(createRollingMistOverlayShader());
    const baseMistRender = mistPass.render.bind(mistPass);
    mistPass.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
      const depth = readBuffer.depthTexture ?? null;
      if (mistPass.uniforms.tDepth) {
        mistPass.uniforms.tDepth.value = depth;
      }
      if (mistPass.uniforms.uHasDepth) {
        mistPass.uniforms.uHasDepth.value = depth ? 1.0 : 0.0;
      }
      baseMistRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    };
    this.mistOverlayPass = mistPass;
    this.composer.addPass(this.mistOverlayPass);

    // Lightweight diorama tilt-shift & depth framing pass
    this.tiltShiftPass = new ShaderPass(createDioramaTiltShiftShader());
    (this.tiltShiftPass.uniforms.uResolution.value as THREE.Vector2).set(
      width * composerDpr,
      height * composerDpr
    );
    this.composer.addPass(this.tiltShiftPass);

    // OutputPass handles sRGB output and ACES tone mapping
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  private attachEvents(): void {
    if (this.eventsAttached || !this.renderer) return;
    this.eventsAttached = true;
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: true });

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    canvas.addEventListener('pointermove', this.onPointerMoveBound);
    canvas.addEventListener('pointerup', this.onPointerUpBound);
    canvas.addEventListener('pointercancel', this.onPointerUpBound);
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);
  }

  private detachEvents(): void {
    if (!this.eventsAttached) return;
    this.eventsAttached = false;
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('wheel', this.onWheelBound);

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('pointerdown', this.onPointerDownBound);
      canvas.removeEventListener('pointermove', this.onPointerMoveBound);
      canvas.removeEventListener('pointerup', this.onPointerUpBound);
      canvas.removeEventListener('pointercancel', this.onPointerUpBound);
      canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
      canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    }
  }

  private resetPhysicsPoseSnapshot(): void {
    if (!this.playerRig) return;
    this.prevPhysPlayerPos.copy(this.playerRig.group.position);
    this.curPhysPlayerPos.copy(this.playerRig.group.position);
    this.prevPhysPlayerYaw = this.playerRig.group.rotation.y;
    this.curPhysPlayerYaw = this.playerRig.group.rotation.y;
    this.hasPhysPoseSnapshot = true;
    this.renderInterpolatedActive = false;
  }

  private prewarmPipelineShaders(includeLobbyPerspective = true): void {
    if (!this.renderer || !this.scene || !this.camera || this.isSoftwareGl || this.safeMode) return;
    const cam = this.camera;
    const lCam = includeLobbyPerspective ? this.lobbyCamera : null;
    const prevCamMask = cam.layers.mask;
    const prevLobbyMask = lCam ? lCam.layers.mask : 0;
    const prevFog = this.scene.fog;
    const prevBg = this.scene.background;

    const prevSlashVis = this.playerRig?.slashMesh?.visible ?? false;
    const prevAuraVis = this.playerRig?.battleAuraMesh?.visible ?? false;
    const prevElemVis = this.playerRig?.elementalAuraGroup?.visible ?? false;
    const prevStamVis = this.staminaCurveMesh?.visible ?? false;
    const prevReticleVis = this.targetReticle?.group?.visible ?? false;
    const prevParticlesVis = this.particles?.mesh?.visible ?? false;
    const prevSparksVis = this.sparkStreaks?.mesh?.visible ?? false;
    const prevWeaponTrailVis = this.weaponRibbonTrail?.mesh?.visible ?? false;
    const prevDashTrailVis = this.dashRibbonTrail?.mesh?.visible ?? false;

    try {
      this.entityPools?.setPrewarmVisible(true);
      this.fxPool?.setAllVisibleForPrewarm(true);
      if (this.playerRig?.slashMesh) this.playerRig.slashMesh.visible = true;
      if (this.playerRig?.battleAuraMesh) this.playerRig.battleAuraMesh.visible = true;
      if (this.playerRig?.elementalAuraGroup) this.playerRig.elementalAuraGroup.visible = true;
      if (this.staminaCurveMesh) this.staminaCurveMesh.visible = true;
      if (this.targetReticle?.group) this.targetReticle.group.visible = true;
      if (this.particles?.mesh) this.particles.mesh.visible = true;
      if (this.sparkStreaks?.mesh) this.sparkStreaks.mesh.visible = true;
      if (this.weaponRibbonTrail?.mesh) this.weaponRibbonTrail.mesh.visible = true;
      if (this.dashRibbonTrail?.mesh) this.dashRibbonTrail.mesh.visible = true;

      if (this.renderer.getContext().isContextLost()) return;
      cam.layers.enable(RENDER_LAYERS.CHARACTERS);
      cam.layers.enable(RENDER_LAYERS.ATTACK_FX);
      this.renderer.compile(this.scene, cam);
      if (lCam && !this.renderer.getContext().isContextLost()) {
        lCam.layers.enable(RENDER_LAYERS.CHARACTERS);
        lCam.layers.enable(RENDER_LAYERS.ATTACK_FX);
        this.renderer.compile(this.scene, lCam);
      }
    } catch {
      // Non-fatal if browser blocks speculative shader compilation
    } finally {
      this.scene.fog = prevFog;
      this.scene.background = prevBg;
      cam.layers.mask = prevCamMask;
      if (lCam) lCam.layers.mask = prevLobbyMask;
      this.entityPools?.setPrewarmVisible(false);
      this.fxPool?.setAllVisibleForPrewarm(false);
      if (this.playerRig?.slashMesh) this.playerRig.slashMesh.visible = prevSlashVis;
      if (this.playerRig?.battleAuraMesh) this.playerRig.battleAuraMesh.visible = prevAuraVis;
      if (this.playerRig?.elementalAuraGroup) this.playerRig.elementalAuraGroup.visible = prevElemVis;
      if (this.staminaCurveMesh) this.staminaCurveMesh.visible = prevStamVis;
      if (this.targetReticle?.group) this.targetReticle.group.visible = prevReticleVis;
      if (this.particles?.mesh) this.particles.mesh.visible = prevParticlesVis;
      if (this.sparkStreaks?.mesh) this.sparkStreaks.mesh.visible = prevSparksVis;
      if (this.weaponRibbonTrail?.mesh) this.weaponRibbonTrail.mesh.visible = prevWeaponTrailVis;
      if (this.dashRibbonTrail?.mesh) this.dashRibbonTrail.mesh.visible = prevDashTrailVis;
    }
  }

  private applyDrsScaleToTargets(scale: number): void {
    if (!this.renderer || !this.container) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.getMaxDpr()) * scale;
    this.renderer.setPixelRatio(dpr);
    this.composer?.setPixelRatio(dpr);
    this.fxBloomPass?.updateSharedTargetSize(w * dpr, h * dpr);
    (this.tiltShiftPass?.uniforms.uResolution.value as THREE.Vector2 | undefined)?.set(
      w * dpr,
      h * dpr
    );
    this.worldCtrl?.setPixelRatio(this.renderer.getPixelRatio());
  }

  private updateWorldStreaming(
    focusX: number,
    focusZ: number,
    aspect: number,
    options?: ChunkStreamingOptions
  ): void {
    this.worldCtrl?.updateStreaming(
      focusX,
      focusZ,
      aspect,
      (subtree: THREE.Object3D) => {
        this.realisticVisuals?.applyToSubtree(subtree);
      },
      options
    );
  }

  private handleResize(): void {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = width / height;
    this.drs.setBaseResolution(width, height);
    this.drs.resetWindow();
    this.fpsFailsafe.resetWindow();
    this.framePacing.reset();
    this.pendingDrsScale = null;
    this.cameraController.resize(width, height);
    if (this.lobbyCamera) {
      this.lobbyCamera.aspect = aspect;
      this.lobbyCamera.updateProjectionMatrix();
    }
    if (this.fountainCamera) {
      this.fountainCamera.aspect = aspect;
      this.fountainCamera.updateProjectionMatrix();
    }
    const dpr = Math.min(window.devicePixelRatio || 1, this.getMaxDpr()) * this.drs.getScale();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
      this.fxBloomPass?.updateSharedTargetSize(width * dpr, height * dpr);
      (this.tiltShiftPass?.uniforms.uResolution.value as THREE.Vector2 | undefined)?.set(
        width * dpr,
        height * dpr
      );
    }
    this.worldCtrl?.setPixelRatio(this.renderer.getPixelRatio());
    this.updateWorldStreaming(this.lastChunkFocusX, this.lastChunkFocusZ, aspect, { immediate: true });
    if (this.scene && this.camera && !this.contextLost) {
      const gl = this.renderer.getContext();
      if (!gl.isContextLost()) {
        const activeCam = this.getActiveRenderCamera();
        if (this.composer && this.renderPass) {
          this.renderPass.camera = activeCam;
          if (this.charBloomPass) this.charBloomPass.targetCamera = activeCam;
          if (this.fxBloomPass) this.fxBloomPass.targetCamera = activeCam;
          this.composer.render();
        } else {
          this.renderer.render(this.scene, activeCam);
        }
      }
    }
  }

  private handleWindowBlur(): void {
    this.keys = {};
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    this.cancelChargeAndParryLoops();
    this.activePointers.clear();
    this.lastPinchDist = null;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    this.sound.unlock();
    if (e.repeat) return;

    // Title-phase start is handled by the React selection flow (class -> element).
    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.setPhase('paused');
      else if (this.phase === 'paused') this.setPhase('playing');
      return;
    }

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }

    this.keys[e.code] = true;
    if (this.phase === 'playing') {
      if (e.code === 'KeyF') {
        this.triggerInteract();
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        this.toggleLockOn();
        return;
      }
      if (e.code === 'KeyE') {
        this.bufferInput('skill1');
        return;
      }
      if (e.code === 'KeyQ') {
        this.bufferInput('ultimate');
        return;
      }
      if (e.code === 'KeyV' && this.activeZone !== 'park_lobby') {
        this.toggleBattlefieldCameraMode();
        return;
      }
      if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        this.bufferInput('attack');
        this.attackHeld = true;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK') {
        this.bufferInput('dodge');
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
    if (e.code === 'Space' || e.code === 'KeyJ') {
      this.releaseAttackHold();
    }
  }

  private isLobbyPerspectiveMode(): boolean {
    const wantsThirdPerson =
      this.activeZone === 'park_lobby'
        ? this.safeZoneThirdPerson
        : this.battlefieldCameraMode === 'third_person';
    return (
      wantsThirdPerson &&
      this.phase !== 'title' &&
      !this.characterFocus &&
      !this.fountainFocus
    );
  }

  private getActiveRenderCamera(): THREE.Camera {
    if (this.fountainFocus && this.phase === 'playing' && this.fountainCamera) {
      return this.fountainCamera;
    }
    if (this.isLobbyPerspectiveMode() && this.lobbyCamera) {
      return this.lobbyCamera;
    }
    return this.camera;
  }

  public getBattlefieldCameraMode(): 'isometric' | 'third_person' {
    return this.battlefieldCameraMode;
  }

  public setBattlefieldCameraMode(mode: 'isometric' | 'third_person'): void {
    const next: 'isometric' | 'third_person' = mode === 'third_person' ? 'third_person' : 'isometric';
    if (this.battlefieldCameraMode === next) return;
    this.battlefieldCameraMode = next;
    if (next === 'third_person' && this.activeZone !== 'park_lobby') {
      if (this.playerRig) {
        this.lobbyOrbitYaw = this.playerRig.group.rotation.y;
      }
      this.lobbyOrbitPitch = 0.28;
      this.lobbyOrbitDist = 8.4;
      this.lobbyCamNeedsSnap = true;
    }
    this.syncHud(true);
  }

  public toggleBattlefieldCameraMode(): 'isometric' | 'third_person' {
    const next: 'isometric' | 'third_person' =
      this.battlefieldCameraMode === 'isometric' ? 'third_person' : 'isometric';
    this.setBattlefieldCameraMode(next);
    return next;
  }

  public setSafeZoneThirdPerson(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.safeZoneThirdPerson === next) return;
    this.safeZoneThirdPerson = next;
    if (next) {
      if (this.playerRig) {
        const pp = this.playerRig.group.position;
        this.lobbyOrbitYaw =
          Math.hypot(pp.x, pp.z) > 2.5
            ? Math.atan2(-pp.x, -pp.z)
            : this.playerRig.group.rotation.y;
      } else {
        this.lobbyOrbitYaw = Math.atan2(-PLAZA_SPAWN_X, -PLAZA_SPAWN_Z);
      }
      this.lobbyOrbitPitch = THREE.MathUtils.clamp(this.lobbyOrbitPitch, 0.14, 1.0);
      this.lobbyCamNeedsSnap = true;
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.isLobbyPerspectiveMode()) {
      const maxDist = this.activeZone === 'park_lobby' ? 15.0 : 17.5;
      this.lobbyOrbitDist = THREE.MathUtils.clamp(this.lobbyOrbitDist + e.deltaY * 0.007, 4.5, maxDist);
      return;
    }
    const nextZoom = THREE.MathUtils.clamp(this.baseZoom - e.deltaY * 0.001, MIN_ZOOM, MAX_ZOOM);
    if (nextZoom !== this.baseZoom) {
      this.baseZoom = nextZoom;
      this.camera.zoom = nextZoom;
      this.camera.updateProjectionMatrix();
    }
  }

  private handleCanvasPointerDown(e: PointerEvent): void {
    this.sound.unlock();
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pointerStartPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pointerHasMoved.set(e.pointerId, false);
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  }

  private handleCanvasPointerMove(e: PointerEvent): void {
    if (!this.activePointers.has(e.pointerId)) return;
    const prev = this.activePointers.get(e.pointerId)!;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const start = this.pointerStartPos.get(e.pointerId);
    if (start) {
      const totalDist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (totalDist > 6) {
        this.pointerHasMoved.set(e.pointerId, true);
      }
    }

    if (this.activePointers.size === 1) {
      if (this.phase === 'title') {
        if (this.titleViewMode === 'hero') {
          this.titleHeroYawOffset += dx * 0.012;
        } else {
          this.titleMapPan.x = THREE.MathUtils.clamp(
            this.titleMapPan.x - (dx - dy) * 0.14,
            WORLD_BOUNDS.minX + 20,
            WORLD_BOUNDS.maxX - 20
          );
          this.titleMapPan.z = THREE.MathUtils.clamp(
            this.titleMapPan.z - (dx + dy) * 0.14,
            WORLD_BOUNDS.minZ + 20,
            WORLD_BOUNDS.maxZ - 20
          );
        }
      } else if (this.phase === 'playing' && this.isLobbyPerspectiveMode()) {
        this.lobbyOrbitYaw -= dx * 0.0062;
        this.lobbyOrbitPitch = THREE.MathUtils.clamp(this.lobbyOrbitPitch + dy * 0.0052, 0.12, 1.05);
      }
    }

    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.lastPinchDist !== null && this.lastPinchDist > 0) {
        const ratio = dist / this.lastPinchDist;
        if (this.isLobbyPerspectiveMode()) {
          const maxDist = this.activeZone === 'park_lobby' ? 15.0 : 17.5;
          this.lobbyOrbitDist = THREE.MathUtils.clamp(this.lobbyOrbitDist / ratio, 4.5, maxDist);
        } else {
          this.baseZoom = THREE.MathUtils.clamp(this.baseZoom * ratio, MIN_ZOOM, MAX_ZOOM);
          if (this.phase !== 'title' || this.titleViewMode === 'map') {
            this.camera.zoom = this.baseZoom;
            this.camera.updateProjectionMatrix();
          }
        }
      }
      this.lastPinchDist = dist;
    }
  }

  public setCharacterFocus(focused: boolean, tab?: string | null): void {
    const resolvedTab = focused ? (tab ?? this.characterMenuTab ?? 'character') : null;
    if (this.characterFocus === focused && this.characterMenuTab === resolvedTab) return;
    this.characterFocus = focused;
    this.characterMenuTab = resolvedTab;
    this.menuOrbitAngle = 0;
    if (this.playerRig) {
      if (!focused) {
        this.playerRig.setShowcasePose(null);
      } else if (resolvedTab === 'bag' || resolvedTab === 'weapon') {
        this.playerRig.setShowcasePose('weapon');
      } else if (resolvedTab === 'artifacts' || resolvedTab === 'runes') {
        this.playerRig.setShowcasePose('runes');
      } else {
        this.playerRig.setShowcasePose('idle');
      }
    }
  }

  public setCharacterMenuTab(tab: string | null): void {
    this.setCharacterFocus(tab !== null, tab);
  }

  public setFountainFocus(focused: boolean): void {
    if (this.fountainFocus === focused) return;
    this.fountainFocus = focused;
    this.cancelChargeAndParryLoops();
    this.inputBuffer.clear();
    this.joyVec.x = 0;
    this.joyVec.y = 0;

    if (focused && this.playerRig) {
      this.preFountainPos.copy(this.playerRig.group.position);
      this.preFountainYaw = this.playerRig.group.rotation.y;
      this.hasPreFountainPose = true;

      // Position player on unobstructed South-East Fountain Star Deck facing the central pedestal
      const px = 5.6;
      const pz = 11.2;
      const py = getGroundElevation(px, pz);
      this.playerRig.group.position.set(px, py, pz);
      const faceYaw = Math.atan2(-px, -pz);
      this.playerRig.group.rotation.y = faceYaw;
      this.playerState.facing.set(-px, 0, -pz).normalize();

      if (this.worldCtrl && this.camera) {
        const viewAspect = this.camera.right / Math.max(0.01, this.camera.top);
        this.lastChunkFocusX = 0;
        this.lastChunkFocusZ = 0;
        this.updateWorldStreaming(0, 0, viewAspect, { immediate: true });
      }
      this.resetPhysicsPoseSnapshot();

      if (this.reducedMotion) {
        this.fountainCamPos.set(5.8, 2.75, 16.8);
        this.fountainCamLook.set(5.2, 3.2, 0.0);
      } else {
        // Start slightly higher/further back for a smooth Genshin-style zoom-in sweep
        this.fountainCamPos.set(8.6, 6.4, 21.6);
        this.fountainCamLook.set(3.4, 2.2, 2.4);
      }
    } else if (!focused && this.hasPreFountainPose && this.playerRig) {
      this.playerRig.group.position.copy(this.preFountainPos);
      this.playerRig.group.rotation.y = this.preFountainYaw;
      this.hasPreFountainPose = false;
      this.resetPhysicsPoseSnapshot();
      if (this.worldCtrl && this.camera) {
        const viewAspect = this.camera.right / Math.max(0.01, this.camera.top);
        this.lastChunkFocusX = this.preFountainPos.x;
        this.lastChunkFocusZ = this.preFountainPos.z;
        this.updateWorldStreaming(this.preFountainPos.x, this.preFountainPos.z, viewAspect, { immediate: true });
      }
    }
  }

  public rotateCharacterMenu(_dx: number): void {
    // Camera keeps a static front-facing portrait angle while the Character Menu is open.
    this.menuOrbitAngle = 0;
  }

  public getDiagnostics(): EngineDiagnosticsSnapshot {
    const fxStats = this.fxPool ? this.fxPool.getStats() : { active: 0, pooled: 0 };
    const pooledEntities = this.entityPools ? this.entityPools.getPooledCount() : 0;
    return this.telemetry.getSnapshot(this.renderer, {
      zombies: this.zombies.length,
      projectiles: this.projectiles.length,
      expOrbs: this.expOrbs.length,
      fxActive: fxStats.active,
      pooledReserve: fxStats.pooled + pooledEntities,
      isSoftwareGl: this.isSoftwareGl,
      safeMode: this.safeMode,
      wasmKernelsActive: wasmKernels.isWasmActive,
      characterTriangles: this.playerRig?.triangleCount,
      classTriangleCounts: this.playerRig?.classTriangleCounts,
      loadedChunks: this.worldCtrl?.getLoadedChunkCount() ?? 0,
    });
  }

  public triggerUpgradeEffect(): void {
    if (!this.playerRig) return;
    const pos = this.playerRig.group.position;
    const elemHex = this.getPrimaryElementHex();
    this.particles.burst(pos.x, pos.y + 1.1, pos.z, 0xfbbf24, 24, 5.5);
    this.particles.burst(pos.x, pos.y + 0.8, pos.z, elemHex, 16, 4.2);
    if (this.fountainFocus) {
      this.particles.burst(0, 4.2, 0, 0x38bdf8, 34, 8.5);
      this.particles.burst(0, 3.6, 0, 0xfef08a, 22, 6.2);
    }
    this.playerRig.group.scale.set(1.22, 0.84, 1.22);
    if (this.upgradeScaleTimer !== null) {
      clearTimeout(this.upgradeScaleTimer);
    }
    this.upgradeScaleTimer = window.setTimeout(() => {
      this.upgradeScaleTimer = null;
      if (!this.disposed && this.playerRig) {
        this.playerRig.group.scale.set(1, 1, 1);
      }
    }, 180);
  }

  private handleCanvasPointerUp(e: PointerEvent): void {
    const moved = this.pointerHasMoved.get(e.pointerId) ?? false;
    this.activePointers.delete(e.pointerId);
    this.pointerStartPos.delete(e.pointerId);
    this.pointerHasMoved.delete(e.pointerId);

    if (!moved && this.phase === 'playing' && this.activeZone === 'park_lobby' && this.renderer) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pickNdc.set(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        this.pickRaycaster.setFromCamera(this.pickNdc, this.getActiveRenderCamera());
        const pickedUid = this.remotePlayers?.pickRemotePlayer(this.pickRaycaster);
        if (pickedUid) {
          this.callbacks.onSelectRemotePlayer?.(pickedUid);
          if (e.pointerType === 'mouse' && e.button === 0) this.cancelChargeAndParryLoops();
          if (this.activePointers.size < 2) this.lastPinchDist = null;
          return;
        }
      }
    }

    if (!moved && e.pointerType === 'mouse' && e.button === 0 && this.phase === 'playing') {
      this.bufferInput('attack');
      this.attackHeld = true;
    }
    if (e.pointerType === 'mouse' && e.button === 0) {
      this.releaseAttackHold();
    }
    if (this.activePointers.size < 2) {
      this.lastPinchDist = null;
    }
  }

  // Public Controls API for React UI / Touch Controls
  /** Select servant class + element; recomputes final stats from both choices. */
  public setLoadout(loadout: Loadout): void {
    const classChanged = loadout.servantClass !== this.loadout.servantClass;
    this.loadout = loadout;
    this.mods = combineMods(loadout);
    if (classChanged) {
      this.classResource = createClassResourceState(loadout.servantClass);
    }
    this.applyLoadout();
  }

  public setFountainRanks(ranks: Record<string, number>, triggerPulse = false, statueLevel?: number): void {
    this.fountainRanks = ranks;
    if (typeof statueLevel === 'number') {
      this.fountainStatueLevel = Math.max(1, Math.floor(statueLevel));
    }
    this.fountainBonuses = computeFountainBonuses(ranks, this.fountainStatueLevel);
    if (this.worldCtrl) {
      this.worldCtrl.setFountainVisualTier(this.fountainBonuses.visualTier);
      if (triggerPulse) {
        this.worldCtrl.triggerFountainPulse(this.fountainFocus ? 0x38bdf8 : this.getPrimaryElementHex());
        this.triggerUpgradeEffect();
      }
    }
    this.syncHud(true);
  }

  public setEquippedRunes(runes: Record<RuneSocket, string | null>, runeRanks?: Record<string, number>): void {
    this.equippedRunes = { ...runes };
    if (runeRanks) {
      this.runeRanks = { ...runeRanks };
    }
  }

  public setTalentLevels(levels: Record<TalentSlot, number>): void {
    this.talentLevels = { ...createEmptyTalentLevels(), ...levels };
  }

  public setEquippedStones(stones: Record<TalentSlot, ElementType | null>): void {
    this.equippedStones = { ...createEmptyEquippedStones(), ...stones };
    this.applyLoadout();
  }

  private getSkillElement(slot: TalentSlot): ElementType | null {
    return this.equippedStones[slot] ?? null;
  }

  private getSkillVisual(slot: TalentSlot): { name: string; color: string; hex: number } {
    const el = this.getSkillElement(slot);
    return el ? ELEMENTS[el] : PLAIN_ELEMENT_VISUAL;
  }

  private getPrimaryElement(): ElementType | null {
    return (
      this.equippedStones.normal ??
      this.equippedStones.skill ??
      this.equippedStones.burst ??
      this.equippedStones.charge ??
      this.equippedStones.parry ??
      null
    );
  }

  private getPrimaryElementHex(): number {
    const el = this.getPrimaryElement();
    return el ? ELEMENTS[el].hex : PLAIN_ELEMENT_VISUAL.hex;
  }

  private getTalentDmg(slot: TalentSlot): number {
    const base = getTalentDamageMult(this.talentLevels[slot] ?? 1, getMaxTalentLevel(this.fountainStatueLevel));
    if (slot === 'normal' || slot === 'charge') {
      return base * this.getPvENormalChargeMult();
    }
    return base;
  }

  private getTalentPoise(slot: TalentSlot): number {
    return getTalentPoiseMult(this.talentLevels[slot] ?? 1, getMaxTalentLevel(this.fountainStatueLevel));
  }

  private getSlotGemSpec(slot: TalentSlot): GemEffectSpec | null {
    const el = this.equippedStones[slot] ?? null;
    if (!el) return null;
    return getGemEffectSpec(el, this.talentLevels[slot] ?? 1);
  }

  private getSlotElectroCdrMult(slot: TalentSlot): number {
    const spec = this.getSlotGemSpec(slot);
    if (!spec || spec.element !== 'electro') return 1;
    return 1 - spec.electroCdr;
  }

  private getSlotElectroSpeedMult(slot: TalentSlot): number {
    const spec = this.getSlotGemSpec(slot);
    if (!spec || spec.element !== 'electro') return 1;
    return 1 / (1 + spec.electroAtkSpeedBonus);
  }

  private gainSlotEnergy(amount: number, slot: TalentSlot, addFlatOnLow = true): void {
    const spec = this.getSlotGemSpec(slot);
    if (spec && spec.element === 'pyro' && amount > 0) {
      const flatBonus = addFlatOnLow && amount <= 4 ? spec.pyroFlatEnergyBonus : 0;
      const boosted = amount * (1 + spec.pyroEnergyBonusRatio) + flatBonus;
      this.gainEnergy(boosted);
      return;
    }
    this.gainEnergy(amount);
  }

  private tryTriggerHydroGemHeal(slot: TalentSlot, isRepeatable: boolean): void {
    const spec = this.getSlotGemSpec(slot);
    if (!spec || spec.element !== 'hydro') return;
    if (isRepeatable && this.hydroGemProcCd > 0) return;
    const ps = this.playerState;
    if (isRepeatable) this.hydroGemProcCd = spec.hydroRepeatIcdSec;
    if (ps.hp >= ps.maxHp) return;
    const rawHeal = ps.maxHp * spec.hydroCastHealRatio * this.stats.healingMult;
    const actualHeal = Math.min(ps.maxHp - ps.hp, rawHeal);
    if (actualHeal <= 0) return;
    ps.hp += actualHeal;
    const pp = this.playerRig.group.position;
    this.particles.burst(pp.x, 1.4, pp.z, ELEMENTS.hydro.hex, 9, 5.5);
    this.emitFloatText(pp.x, 3.6, pp.z, `+${Math.round(actualHeal)} HP`, '#38bdf8', 0.95);
  }

  private applyGemEffectsOnHit(
    slot: TalentSlot,
    z: ZombieEntity,
    actualDmg: number,
    kbDirX: number,
    kbDirZ: number
  ): void {
    const spec = this.getSlotGemSpec(slot);
    if (!spec) return;
    const ps = this.playerState;
    const pp = this.playerRig.group.position;

    if (spec.element === 'anemo') {
      const remaining = spec.anemoStaminaCapPerCast - this.anemoCastStamGained;
      if (remaining > 0.05) {
        const maxStam = this.stats.maxStamina || STAMINA_BASE_MAX;
        const gain = Math.min(spec.anemoStaminaPerHit, remaining);
        const before = this.stamina;
        this.stamina = Math.min(maxStam, this.stamina + gain);
        const recovered = this.stamina - before;
        if (recovered > 0) {
          this.anemoCastStamGained += recovered;
          if (this.isExhausted && this.stamina >= maxStam * 0.25) {
            this.isExhausted = false;
          }
          if (this.anemoFloatCd <= 0) {
            this.anemoFloatCd = 0.45;
            this.emitFloatText(pp.x, 3.25, pp.z, `+${Math.round(recovered)} STAM`, '#5eead4', 0.82);
          }
        }
      }
    } else if (spec.element === 'geo' && z.hp > 0 && z.group.visible) {
      let dirX = kbDirX;
      let dirZ = kbDirZ;
      if (Math.hypot(dirX, dirZ) < 0.05) {
        const dx = z.group.position.x - pp.x;
        const dz = z.group.position.z - pp.z;
        const d = Math.hypot(dx, dz) || 1;
        dirX = dx / d;
        dirZ = dz / d;
      }
      const resist = z.kind === 'boss' ? 0.25 : z.kind === 'husk' ? 0.55 : 1.0;
      const push = spec.geoKnockbackBonus * resist;
      if (push > 0.05) {
        z.group.position.x += dirX * push;
        z.group.position.z += dirZ * push;
        this.resolveCollisions(z.group.position, z.radius, true);
        z.group.position.y = getGroundElevation(z.group.position.x, z.group.position.z);
        this.particles.burst(z.group.position.x, 1.1, z.group.position.z, ELEMENTS.geo.hex, 5, 5);
      }
    } else if (spec.element === 'dendro' && actualDmg > 0 && ps.hp < ps.maxHp) {
      const cappedRaw = Math.min(ps.maxHp * spec.dendroMaxHpCapPerHit, actualDmg * spec.dendroLifestealRatio);
      const heal = Math.min(ps.maxHp - ps.hp, cappedRaw * this.stats.healingMult);
      if (heal > 0) {
        ps.hp += heal;
        this.gemHealFloatAccum += heal;
        if (this.gemHealFloatCd <= 0 && this.gemHealFloatAccum >= 2) {
          this.gemHealFloatCd = 0.38;
          this.emitFloatText(pp.x, 3.45, pp.z, `+${Math.round(this.gemHealFloatAccum)} HP`, '#84cc16', 0.88);
          this.gemHealFloatAccum = 0;
        }
      }
    } else if (spec.element === 'cryo' && z.hp > 0 && z.group.visible) {
      const st = this.statuses.get(z) ?? { burn: 0, slow: 0, baseSpeed: z.speed };
      st.slow = Math.max(st.slow, spec.cryoSlowDurationSec);
      z.speed = Math.min(z.speed, st.baseSpeed * Math.max(0.3, 1 - spec.cryoSlowPercent));
      this.statuses.set(z, st);
    }
  }

  public setActiveRunBuffs(buffs: ActiveRunBuff[]): void {
    this.activeRunBuffs = buffs.map((b) => ({ ...b }));
    this.syncHud(true);
  }

  private getResolvedRune(socket: RuneSocket) {
    const id = this.equippedRunes[socket];
    const def = id ? SKILL_RUNE_MAP[id] : undefined;
    if (!def) return undefined;
    return {
      id: def.id,
      ...getScaledRuneStats(def, this.runeRanks[def.id] ?? 1, this.activeZone, this.fountainStatueLevel),
    };
  }

  private getPvESkillBurstMult(): number {
    if (this.activeZone !== 'combat_zone') return 1;
    return this.activeRunBuffs.some((b) => b.id === 'ember_surge' && b.wavesRemaining > 0) ? 1.12 : 1;
  }

  private getPvENormalChargeMult(): number {
    if (this.activeZone !== 'combat_zone') return 1;
    return this.activeRunBuffs.some((b) => b.id === 'vanguard_edge' && b.wavesRemaining > 0) ? 1.18 : 1;
  }

  private getPvEStaminaCostMult(): number {
    if (this.activeZone !== 'combat_zone') return 1;
    return this.activeRunBuffs.some((b) => b.id === 'quicksilver_tonic' && b.wavesRemaining > 0) ? 0.75 : 1;
  }

  public setSavedResources(bankedExp: number, apoShards: number, radiantShards: number): void {
    this.savedBankedExp = bankedExp;
    this.savedApoShards = apoShards;
    this.savedRadiantShards = radiantShards;
    this.syncHud(true);
  }

  public setSavedWave(wave: number): void {
    const normalized = Math.max(1, Math.min(10000, Math.floor(Number.isFinite(wave) ? wave : 1)));
    this.savedWave = normalized;
    if (
      this.phase === 'title' ||
      (this.activeZone === 'park_lobby' && !this.waveSpawnedForCurrentDeployment && !this.waveCleared)
    ) {
      this.playerState.wave = normalized;
      this.syncHud(true);
    }
  }

  public getResumeWave(): number {
    if (this.phase === 'title') return Math.max(1, this.savedWave);
    return Math.max(1, this.waveCleared ? this.playerState.wave + 1 : this.playerState.wave);
  }

  public setBountyAndEvent(bounty: ActiveBountyState | null, evt: ActiveWorldEventState | null): void {
    this.activeBounty = bounty;
    this.activeWorldEvent = evt;
    if (this.worldCtrl) {
      this.worldCtrl.setBeaconPositions(
        bounty && !bounty.completed ? [bounty.def.targetX, bounty.def.targetZ] : null,
        evt && !evt.completed ? [evt.def.x, evt.def.z] : null
      );
    }
  }

  public previewLoadout(loadout: Loadout, playFlourish = false): void {
    this.setLoadout(loadout);
    if (playFlourish && this.phase === 'title' && this.initialized && this.playerRig) {
      this.titleHeroYawOffset = 0;
      const firstStep = ATTACK_CHAINS[loadout.servantClass][0];
      if (firstStep) {
        this.playerRig.playAttackClip(firstStep.animClip, Math.max(0.32, firstStep.dur));
      }
      const pp = this.playerRig.group.position;
      this.particles?.burst(pp.x, pp.y + 0.9, pp.z, this.getPrimaryElementHex(), 12, 5.5);
    }
  }

  public setTitleViewMode(mode: 'hero' | 'map'): void {
    this.titleViewMode = mode;
    if (mode === 'hero') {
      this.titleHeroYawOffset = 0;
    } else {
      this.titleMapPan = { x: 8, z: 16 };
    }
  }

  private applyLoadout(): void {
    const ratio = this.playerState.maxHp > 0 ? this.playerState.hp / this.playerState.maxHp : 1;
    this.playerState.maxHp = Math.max(1, Math.round(this.stats.hp));
    this.playerState.hp =
      this.phase === 'playing' || this.phase === 'paused'
        ? Math.min(this.playerState.maxHp, this.playerState.maxHp * ratio)
        : this.playerState.maxHp;
    this.stamina = Math.min(this.stamina, this.stats.maxStamina || STAMINA_BASE_MAX);
    if (!this.playerRig) {
      return;
    }
    const primaryEl = this.getPrimaryElement();
    const elemHex = primaryEl ? ELEMENTS[primaryEl].hex : PLAIN_ELEMENT_VISUAL.hex;
    this.playerRig.slashMat.uniforms.uColor.value.setHex(elemHex);
    this.playerRig.setWeaponClass(this.loadout.servantClass, elemHex, primaryEl ?? undefined);
    if (this.summonSphereMat) {
      this.summonSphereMat.uniforms.uAccentColor.value.setHex(elemHex);
    }
    if (this.summonRingInnerMat) {
      this.summonRingInnerMat.color.setHex(elemHex);
    }
    this.syncHud(true);
  }

  /** Final RPG stats (weapon + artifacts + fountain + mastery), computed by the React layer. */
  public setStats(stats: StatBlock): void {
    this.stats = stats;
    this.applyLoadout();
  }

  /** Swaps the active hero's 2D outfit skin atlas without duplicating mesh geometry or affecting computeStats. */
  public setOutfitSkin(skinId: CharacterSkinId): void {
    this.outfitSkin = skinId;
    this.playerRig?.setOutfitSkin(skinId);
  }

  public bufferInput(action: BufferedActionType): void {
    this.sound.unlock();
    if (this.phase === 'playing') {
      this.inputBuffer.push(action, performance.now());
    }
  }

  public triggerSkill(): void {
    this.bufferInput('skill1');
  }

  public triggerBurst(): void {
    this.bufferInput('ultimate');
  }

  public triggerInteract(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.zoneTransitionTarget !== null) return;
    const px = this.playerRig.group.position.x;
    const pz = this.playerRig.group.position.z;

    if (this.activeZone === 'park_lobby') {
      const distFountain = Math.hypot(px - PARK_FOUNTAIN_POS.x, pz - PARK_FOUNTAIN_POS.z);
      if (distFountain <= PARK_FOUNTAIN_POS.interactRadius) {
        this.callbacks.onOpenFountain?.();
        return;
      }
      const distExit = Math.hypot(px - PARK_EXIT_PORTAL.x, pz - PARK_EXIT_PORTAL.z);
      if (distExit <= PARK_EXIT_PORTAL.radius + 1.4) {
        this.enterCombatZone();
        return;
      }
    } else {
      const distReturn = Math.hypot(px - COMBAT_RETURN_PORTAL.x, pz - COMBAT_RETURN_PORTAL.z);
      if (distReturn <= COMBAT_RETURN_PORTAL.radius + 1.4) {
        this.returnToParkLobby();
      }
    }
  }

  public enterCombatZone(): void {
    if (this.zoneTransitionTarget !== null || this.activeZone === 'combat_zone') return;
    this.beginZoneTransition('combat_zone', () => {
      this.applyZoneSwitch('combat_zone');
      if (this.waveCleared) {
        this.playerState.wave++;
        this.waveCleared = false;
      }
      this.savedWave = this.playerState.wave;
      this.callbacks.onWaveProgress?.(this.savedWave);
      this.waveSpawnedForCurrentDeployment = true;
      this.worldCtrl.setReturnPortalActive(false);
      this.spawnWave(this.playerState.wave);
      this.playerState.invulnTimer = 1.6;
      const pp = this.playerRig.group.position;
      this.emitFloatText(pp.x, 4.8, pp.z, `WAVE ${this.playerState.wave} · DEPLOYED!`, '#f59e0b', 1.3);
      this.syncHud(true);
    });
  }

  public returnToParkLobby(): void {
    if (this.zoneTransitionTarget !== null || this.activeZone === 'park_lobby') return;
    this.beginZoneTransition('park_lobby', () => {
      this.clearCombatEntities();
      this.applyZoneSwitch('park_lobby');
      this.waveSpawnedForCurrentDeployment = false;
      this.waveCleared = false;
      this.playerState.wave = Math.max(1, this.savedWave);
      this.playerState.hp = this.playerState.maxHp;
      this.playerState.overdriveTimer = 0;
      this.overdriveStaminaReplenishesLeft = 0;
      this.stamina = this.stats.maxStamina || STAMINA_BASE_MAX;
      this.isExhausted = false;
      const pp = this.playerRig.group.position;
      this.emitFloatText(pp.x, 4.6, pp.z, 'KIDAPAWAN PARK · SAFE ZONE', '#38bdf8', 1.25);
      this.syncHud(true);
    });
  }

  public advanceNextWave(): void {
    if (this.activeZone !== 'combat_zone' || !this.waveCleared) return;
    this.playerState.wave++;
    this.waveCleared = false;
    this.savedWave = this.playerState.wave;
    this.callbacks.onWaveProgress?.(this.savedWave);
    this.worldCtrl.setReturnPortalActive(false);
    this.playerState.hp = Math.min(this.playerState.maxHp, this.playerState.hp + Math.round(this.playerState.maxHp * 0.25 * this.stats.healingMult));
    this.skillCd = 0;
    this.spawnWave(this.playerState.wave);
    this.sound.playLevelUp();
    const pp = this.playerRig.group.position;
    this.emitFloatText(pp.x, 4.8, pp.z, `WAVE ${this.playerState.wave} INCOMING!`, '#f97316', 1.35);
    this.syncHud(true);
  }

  public reviveAtParkLobby(): void {
    this.sound.unlock();
    this.clearCombatEntities();
    this.applyZoneSwitch('park_lobby');
    this.waveSpawnedForCurrentDeployment = false;
    this.waveCleared = false;
    this.playerState.wave = Math.max(1, this.savedWave);
    this.playerState.hp = this.playerState.maxHp;
    this.playerState.overdriveTimer = 0;
    this.overdriveStaminaReplenishesLeft = 0;
    this.stamina = this.stats.maxStamina || STAMINA_BASE_MAX;
    this.isExhausted = false;
    this.playerState.invulnTimer = 2.0;
    this.lastTime = performance.now();
    this.setPhase('playing');
    this.syncHud(true);
  }

  private beginZoneTransition(target: PlayZone, onSwitch: () => void): void {
    this.zoneTransitionTarget = target;
    this.zoneTransitionAction = onSwitch;
    this.zoneTransitionAlpha = 0.01;
    this.portalAutoCooldown = 1.6;
  }

  private applyAtmosphereVisuals(mix: number): void {
    const m = THREE.MathUtils.clamp(mix, 0, 1);
    const p = THREE.MathUtils.clamp(this.lobbyPerspFogBlend, 0, 1);
    if (
      Math.abs(m - this.lastAppliedAtmoMix) < 0.0004 &&
      Math.abs(p - this.lastAppliedPerspFogBlend) < 0.0004
    ) {
      return;
    }
    this.lastAppliedAtmoMix = m;
    this.lastAppliedPerspFogBlend = p;

    this.palette.atmosphereUniforms.uBattleMix.value = m;
    if (this.renderer) {
      this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
        REALISTIC_VISUAL_CONFIG.toneMappingExposure,
        0.95,
        m
      );
    }

    const perspWeight = p * (1 - m);
    this.sceneFog.color.lerpColors(_parkFogColor, _battleFogColor, m);
    if (perspWeight > 0.0004) {
      this.sceneFog.color.lerp(_parkPerspFogColor, perspWeight);
    }
    const baseNear = THREE.MathUtils.lerp(260, 34, m);
    const baseFar = THREE.MathUtils.lerp(420, 132, m);
    this.sceneFog.near = THREE.MathUtils.lerp(baseNear, 115, perspWeight);
    this.sceneFog.far = THREE.MathUtils.lerp(baseFar, 250, perspWeight);

    if (this.mistOverlayPass) {
      const mu = this.mistOverlayPass.uniforms;
      if (this.activeZone === 'pvp_arena') {
        (mu.uMistColor.value as THREE.Color).copy(_pvpMistColor);
        (mu.uMistShadowColor.value as THREE.Color).copy(_pvpMistShadow);
        (mu.uMistHighlightColor.value as THREE.Color).copy(_pvpMistHigh);
      } else {
        (mu.uMistColor.value as THREE.Color).lerpColors(_parkMistColor, _battleMistColor, m);
        (mu.uMistShadowColor.value as THREE.Color).lerpColors(_parkMistShadow, _battleMistShadow, m);
        (mu.uMistHighlightColor.value as THREE.Color).lerpColors(_parkMistHigh, _battleMistHigh, m);
      }
    }

    this.hemiLight.color.lerpColors(_parkHemiSky, _battleHemiSky, m);
    this.hemiLight.groundColor.lerpColors(_parkHemiGround, _battleHemiGround, m);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      REALISTIC_VISUAL_CONFIG.hemiIntensity,
      0.88,
      m
    );

    this.keyLight.color.lerpColors(_parkKeyColor, _battleKeyColor, m);
    this.keyLight.intensity = THREE.MathUtils.lerp(
      REALISTIC_VISUAL_CONFIG.sunIntensity,
      1.32,
      m
    );

    this.rimLight.color.lerpColors(_parkRimColor, _battleRimColor, m);
    this.rimLight.intensity = THREE.MathUtils.lerp(0.55, 0.48, m);

    this.baseLanternIntensity = THREE.MathUtils.lerp(0.55, 0.92, m);
    this.playerLanternLight.distance = THREE.MathUtils.lerp(11, 14, m);

    this.palette.lanternGlow.emissiveIntensity = THREE.MathUtils.lerp(0.85, 1.18, m);
    this.palette.windowGlow.emissiveIntensity = THREE.MathUtils.lerp(0.65, 0.85, m);
  }

  // ---- Multiplayer Plaza & 1v1 Sky Arena Public API ----

  public syncRemotePlayers(players: RemotePlayerState[], selfUid: string | null): void {
    this.mpSelfUid = selfUid;
    this.remotePlayers?.syncPlazaPlayers(players, selfUid, this.activeZone, this.pvpOpponentUid);
  }

  public triggerRemoteEmote(uid: string, emote: EmoteId, emoteSeq: number): void {
    this.remotePlayers?.triggerRemoteEmote(uid, emote, emoteSeq);
  }

  public triggerLocalEmote(emote: EmoteId): void {
    if (this.activeZone === 'pvp_arena') return;
    this.playerRig?.playEmote(emote);
    const pp = this.playerRig.group.position;
    this.emitFloatText(pp.x, pp.y + 3.8, pp.z, `★ ${emote.toUpperCase()}`, '#fbbf24', 0.95);
  }

  public clearRemotePlayers(): void {
    this.remotePlayers?.clearAll();
  }

  public enterPvpArena(
    matchId: string,
    selfUid: string,
    opponentUid: string,
    combatants: Record<string, PvpCombatantState>
  ): void {
    this.clearCombatEntities();
    this.mpSelfUid = selfUid;
    this.pvpMatchId = matchId;
    this.pvpOpponentUid = opponentUid;
    this.pvpPhase = 'countdown';
    this.pvpKnockVelX = 0;
    this.pvpKnockVelZ = 0;
    this.applyZoneSwitch('pvp_arena');

    const me = combatants[selfUid];
    const opp = combatants[opponentUid];
    if (me) {
      this.playerRig.group.position.set(me.x, 0, me.z);
      this.playerRig.group.rotation.y = me.rotY;
      this.playerState.facing.set(Math.sin(me.rotY), 0, Math.cos(me.rotY));
      this.playerState.hp = me.hp;
      this.playerState.maxHp = me.maxHp;
      this.stamina = me.stamina;
      this.energy = me.energy;
      this.cameraController.setTarget(me.x, 0, me.z);
      this.lastChunkFocusX = me.x;
      this.lastChunkFocusZ = me.z;
      const viewAspect = this.camera ? this.camera.right / Math.max(0.01, this.camera.top) : 16 / 9;
      this.updateWorldStreaming(me.x, me.z, viewAspect, { immediate: true });
    }
    if (opp) {
      this.remotePlayers?.clearAll();
      this.remotePlayers?.syncPvpOpponent(opp);
    }
    this.resetPhysicsPoseSnapshot();
    this.syncHud(true);
  }

  public updatePvpArenaTick(tick: {
    matchId: string;
    phase: PvpMatchPhase;
    combatants: Record<string, PvpCombatantState>;
  }): void {
    if (this.activeZone !== 'pvp_arena' || tick.matchId !== this.pvpMatchId) return;
    this.pvpPhase = tick.phase;

    if (this.mpSelfUid && tick.combatants[this.mpSelfUid]) {
      const me = tick.combatants[this.mpSelfUid];
      this.playerState.hp = me.hp;
      this.playerState.maxHp = me.maxHp;
      this.stamina = me.stamina;
      this.energy = me.energy;
      // Gently reconcile severe server position corrections (e.g. knockback / teleport clamps)
      const dx = me.x - this.playerRig.group.position.x;
      const dz = me.z - this.playerRig.group.position.z;
      const err = Math.hypot(dx, dz);
      if (err > 4.2) {
        this.playerRig.group.position.x = me.x;
        this.playerRig.group.position.z = me.z;
      } else if (err > 1.2) {
        this.playerRig.group.position.x += dx * 0.25;
        this.playerRig.group.position.z += dz * 0.25;
      }
    }

    if (this.pvpOpponentUid && tick.combatants[this.pvpOpponentUid]) {
      this.remotePlayers?.syncPvpOpponent(tick.combatants[this.pvpOpponentUid]);
    }
  }

  public applyPvpCombatEvent(evt: PvpCombatEvent): void {
    if (this.activeZone !== 'pvp_arena' || evt.matchId !== this.pvpMatchId) return;
    const isLocalTarget = evt.targetUid === this.mpSelfUid;
    const isLocalAttacker = evt.attackerUid === this.mpSelfUid;

    if (!isLocalAttacker && evt.kind !== 'dash') {
      this.remotePlayers?.triggerRemoteCombatAnim(
        evt.attackerUid,
        evt.kind === 'burst' ? 'burst' : evt.kind === 'skill' ? 'skill' : 'attack'
      );
      this.sound.playSlash();
    }

    if (evt.hit) {
      const color = evt.crit ? '#fbbf24' : isLocalTarget ? '#fb7185' : '#38bdf8';
      const fxHex = evt.crit ? 0xfbbf24 : isLocalTarget ? 0xf43f5e : 0x38bdf8;
      this.particles.burst(evt.x, 1.5, evt.z, fxHex, evt.kind === 'burst' ? 28 : 14, 9);
      this.spawnFx('ring', evt.x, evt.z, 0, 0.7, evt.kind === 'burst' ? 5.0 : 2.6, fxHex, 0.35);
      this.emitFloatText(
        evt.x,
        3.4,
        evt.z,
        `${evt.crit ? 'CRIT ' : ''}-${evt.damage}`,
        color,
        evt.crit ? 1.3 : 1.05
      );
      this.sound.playHit();
      this.addTrauma(evt.kind === 'burst' ? 0.6 : 0.28);

      if (isLocalTarget) {
        this.pvpKnockVelX += evt.knockbackX;
        this.pvpKnockVelZ += evt.knockbackZ;
        this.playerState.hitFlash = 0.18;
        this.setPlayerFlash(true);
        this.playerRig.playHitReact();
      } else {
        this.remotePlayers?.triggerRemoteCombatAnim(evt.targetUid, 'hit');
      }
    }
  }

  public exitPvpArenaToPlaza(): void {
    this.pvpMatchId = null;
    this.pvpOpponentUid = null;
    this.pvpPhase = null;
    this.pvpKnockVelX = 0;
    this.pvpKnockVelZ = 0;
    if (this.activeZone === 'pvp_arena') {
      this.applyZoneSwitch('park_lobby');
      this.playerState.hp = this.playerState.maxHp;
      this.stamina = this.stats.maxStamina || STAMINA_BASE_MAX;
      this.isExhausted = false;
      this.syncHud(true);
    }
  }

  private applyZoneSwitch(zone: PlayZone): void {
    this.activeZone = zone;
    this.isRecoveringObstacleOverlap = false;
    const inPlaza = zone === 'park_lobby';
    if (this.charBloomPass) {
      this.charBloomPass.setUserEnabled(!inPlaza);
    }
    this.palette.characterUniforms.uSelfIllum.value = inPlaza ? 0.0 : 1.0;
    this.playerRig.setGlowEnabled(!inPlaza);
    if (inPlaza) {
      this.playerLanternLight.intensity = 0;
    }
    const spawnX = zone === 'pvp_arena' ? -9.5 : zone === 'park_lobby' ? PLAZA_SPAWN_X : COMBAT_SPAWN_POS.x;
    const spawnZ = zone === 'pvp_arena' ? 0 : zone === 'park_lobby' ? PLAZA_SPAWN_Z : COMBAT_SPAWN_POS.z;
    const spawnY = zone === 'pvp_arena' ? 0 : getGroundElevation(spawnX, spawnZ);
    const viewAspect = this.camera ? this.camera.right / Math.max(0.01, this.camera.top) : 16 / 9;
    this.lastChunkFocusX = spawnX;
    this.lastChunkFocusZ = spawnZ;
    this.worldCtrl.setActiveZone(zone, spawnX, spawnZ, viewAspect);
    this.realisticVisuals?.applyToSubtree(this.scene);
    this.scene.background =
      zone === 'pvp_arena'
        ? this.pvpSkyTex
        : zone === 'park_lobby'
        ? this.parkSkyTex
        : this.battleSkyTex;
    this.battleAtmosphereMix = zone === 'combat_zone' ? 1 : 0;
    this.lastAppliedAtmoMix = -1;
    this.applyAtmosphereVisuals(this.battleAtmosphereMix);
    this.activeColliderGrid = zone === 'park_lobby' ? this.lobbyColliderGrid : this.combatColliderGrid;
    this.activeColliderGrid.uploadToWasm();
    if (zone === 'combat_zone') {
      wasmKernels.buildNavGrid(1);
      this.entityPools?.prewarm();
    }
    this.playerRig.group.position.set(spawnX, spawnY, spawnZ);
    this.playerRig.group.rotation.y =
      zone === 'pvp_arena'
        ? Math.PI * 0.5
        : zone === 'park_lobby'
        ? Math.atan2(-spawnX, -spawnZ)
        : -Math.PI * 0.5;
    this.playerState.facing.set(Math.sin(this.playerRig.group.rotation.y), 0, Math.cos(this.playerRig.group.rotation.y));
    this.resetPhysicsPoseSnapshot();
    this.drs.resetWindow();
    this.fpsFailsafe.resetWindow();
    this.framePacing.reset();
    if (zone === 'park_lobby') {
      this.lobbyOrbitYaw = this.playerRig.group.rotation.y;
      this.lobbyOrbitPitch = 0.34;
      this.lobbyOrbitDist = 7.4;
      this.lobbyCamNeedsSnap = true;
    } else if (this.battlefieldCameraMode === 'third_person') {
      this.lobbyOrbitYaw = this.playerRig.group.rotation.y;
      this.lobbyOrbitPitch = 0.28;
      this.lobbyOrbitDist = 8.4;
      this.lobbyCamNeedsSnap = true;
    }
    this.cameraController.setTarget(spawnX, spawnY, spawnZ);
    _lookAheadCur.set(0, 0, 0);
    this.activeAttackState = null;
    this.playerState.slashTimer = 0;
    this.playerRig.slashMesh.visible = false;
    this.playerRig.setAttackPhase('none', 0);
    this.inputBuffer.clear();
    this.clearFx();
    this.portalAutoCooldown = 1.6;
    this.worldCtrl.setBeaconPositions(
      zone === 'combat_zone' && this.activeBounty && !this.activeBounty.completed
        ? [this.activeBounty.def.targetX, this.activeBounty.def.targetZ]
        : null,
      zone === 'combat_zone' && this.activeWorldEvent && !this.activeWorldEvent.completed
        ? [this.activeWorldEvent.def.x, this.activeWorldEvent.def.z]
        : null
    );
    this.callbacks.onZoneChange?.(zone);
    this.syncMusicState();
  }

  public startGame(loadout?: Loadout): void {
    if (!this.initialized || this.disposed) return;
    if (loadout) this.setLoadout(loadout);
    this.sound.unlock();
    this.resetRun(true);
    this.playerState.invulnTimer = 2.2;

    if (this.reducedMotion) {
      this.camera.zoom = this.baseZoom;
      this.camera.updateProjectionMatrix();
      this.startBurstTimer = 0.01;
      this.startCameraPullTimer = 0;
    } else {
      this.camera.zoom = 3.35;
      this.camera.updateProjectionMatrix();
      this.startBurstTimer = 0.75;
      this.startCameraPullTimer = 1.25;
      this.cameraController.addTrauma(0.28);
    }

    const chain = ATTACK_CHAINS[this.loadout.servantClass];
    const clip = chain[chain.length - 1] ?? chain[0];
    if (clip) {
      this.playerRig.playAttackClip(clip.animClip, 0.52);
    }
    this.sound.playSlash(chain.length - 1, this.getPrimaryElement() ?? undefined);

    const elemHex = this.getPrimaryElementHex();
    const spawnY = getGroundElevation(PLAZA_SPAWN_X, PLAZA_SPAWN_Z);
    this.particles.burst(PLAZA_SPAWN_X, spawnY + 1.3, PLAZA_SPAWN_Z, elemHex, 36, 9.5);
    this.particles.burst(PLAZA_SPAWN_X, spawnY + 1.1, PLAZA_SPAWN_Z, 0xe0f2fe, 20, 7.0);
    this.spawnFx('ring', PLAZA_SPAWN_X, PLAZA_SPAWN_Z, 0, 1.3, 9.5, elemHex, 0.58);

    this.lobbyOrbitYaw = Math.atan2(-PLAZA_SPAWN_X, -PLAZA_SPAWN_Z);
    this.lobbyOrbitPitch = 0.34;
    this.lobbyOrbitDist = 7.4;
    if (this.reducedMotion) {
      this.lobbyCamNeedsSnap = true;
    } else {
      const fSin = Math.sin(this.lobbyOrbitYaw);
      const fCos = Math.cos(this.lobbyOrbitYaw);
      this.lobbyCamPos.set(PLAZA_SPAWN_X - fSin * 3.8, spawnY + 2.6, PLAZA_SPAWN_Z - fCos * 3.8);
      this.lobbyCamLook.set(PLAZA_SPAWN_X, spawnY + 1.5, PLAZA_SPAWN_Z);
      this.lobbyCamNeedsSnap = false;
    }

    this.setPhase('playing');
  }

  public resumeGame(): void {
    this.sound.unlock();
    if (this.phase === 'paused') {
      this.lastTime = performance.now();
      this.setPhase('playing');
    }
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    }
  }

  public restartGame(): void {
    if (!this.initialized || this.disposed) return;
    this.sound.unlock();
    this.resetRun(false);
    this.callbacks.onWaveProgress?.(1);
    this.playerState.invulnTimer = 1.8;
    this.startBurstTimer = 0;
    this.startCameraPullTimer = 0;
    if (this.summonStageGroup) {
      this.summonStageGroup.visible = false;
    }
    this.setPhase('playing');
  }

  public returnToCharacterSelect(): void {
    if (!this.initialized || this.disposed) return;
    this.sound.unlock();
    this.resetRun(true);
    this.titleViewMode = 'hero';
    this.characterFocus = false;
    this.characterMenuTab = null;
    this.playerRig?.setShowcasePose(null);
    this.titleHeroCamBlend = 1;
    this.startBurstTimer = 0;
    this.startCameraPullTimer = 0;
    if (this.summonStageGroup) {
      this.summonStageGroup.visible = true;
      this.summonSphereMesh.scale.setScalar(1);
      this.summonSphereMat.uniforms.uBurstProgress.value = 0;
    }
    this.camera.zoom = 3.35;
    this.camera.updateProjectionMatrix();
    this.setPhase('title');
  }

  public setJoystick(nx: number, ny: number): void {
    this.joyVec.x = nx;
    this.joyVec.y = ny;
  }

  public triggerAttack(): void {
    this.bufferInput('attack');
  }

  public setAttackHeld(held: boolean): void {
    this.sound.unlock();
    if (held) {
      this.attackHeld = true;
      if (this.phase === 'playing') {
        this.bufferInput('attack');
      }
    } else {
      this.releaseAttackHold();
    }
  }

  private cancelChargeAndParryLoops(): void {
    this.attackHeld = false;
    this.attackChargeTimer = 0;
    this.chargeVfxTimer = 0;
    this.chargeHoldVisualActive = false;
    this.isChannelingCharge = false;
    this.chargeChannelTickTimer = 0;
    this.chargeTier1Cued = false;
    this.parryActiveTimer = 0;
    this.parryElapsedSec = 0;
    this.playerRig?.setCombatLoopState('none');
  }

  private releaseAttackHold(): void {
    const wasHeld = this.attackHeld;
    const heldSec = this.attackChargeTimer;
    this.attackHeld = false;
    if (this.chargeHoldVisualActive) {
      this.chargeHoldVisualActive = false;
      this.playerRig?.setCombatLoopState('none');
    }
    if (this.isChannelingCharge) {
      this.isChannelingCharge = false;
      this.chargeChannelTickTimer = 0;
      this.playerRig?.setCombatLoopState('none');
      if (wasHeld && this.phase === 'playing') {
        const msSet = CHARACTER_MOVESETS[this.loadout.servantClass];
        const ovAtkCdMult = this.playerState.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1;
        this.playerRig?.playClip(msSet.chargeReleaseClip, 0.36 * ovAtkCdMult);
      }
    } else if (
      wasHeld &&
      this.phase === 'playing' &&
      this.playerState.attackCd <= 0 &&
      this.playerState.dashTimer <= 0
    ) {
      const chargeDef = CHARGE_ATTACKS[this.loadout.servantClass];
      if (chargeDef.mode === 'two_tier') {
        const ovAtkCdMult = this.playerState.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1;
        const rune = this.getResolvedRune('charge');
        const tier1Sec = (chargeDef.tier1Sec ?? 0.38) * (rune?.cdMult ?? 1) * ovAtkCdMult;
        if (heldSec >= tier1Sec) {
          const msSet = CHARACTER_MOVESETS[this.loadout.servantClass];
          this.inputBuffer.clear();
          this.castChargeAttack(
            chargeDef.tier1Mult ?? chargeDef.mult,
            msSet.chargeAltClip ?? msSet.chargeReleaseClip
          );
        }
      }
    }
    this.attackChargeTimer = 0;
    this.chargeVfxTimer = 0;
    this.chargeTier1Cued = false;
  }

  public toggleLockOn(): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    const px = this.playerRig.group.position.x;
    const pz = this.playerRig.group.position.z;
    const candidates = this.lockOnScratch;
    candidates.length = 0;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0 || !z.group.visible) continue;
      if (fastDistSq2D(z.group.position.x - px, z.group.position.z - pz) <= 784) {
        candidates.push(z);
      }
    }

    if (candidates.length === 0) {
      this.hardLockedTargetId = null;
      this.syncHud(true);
      return;
    }

    candidates.sort((a, b) => {
      const da = fastDistSq2D(a.group.position.x - px, a.group.position.z - pz);
      const db = fastDistSq2D(b.group.position.x - px, b.group.position.z - pz);
      return da - db;
    });

    if (this.hardLockedTargetId === null) {
      this.hardLockedTargetId = candidates[0].id;
      this.lockedTargetId = candidates[0].id;
    } else {
      let curIdx = -1;
      for (let i = 0; i < candidates.length; i++) {
        if (candidates[i].id === this.hardLockedTargetId) {
          curIdx = i;
          break;
        }
      }
      if (curIdx === -1) {
        this.hardLockedTargetId = candidates[0].id;
        this.lockedTargetId = candidates[0].id;
      } else if (curIdx + 1 < candidates.length && curIdx < 2) {
        // Cycle up to 3 top priority targets, then unlock
        this.hardLockedTargetId = candidates[curIdx + 1].id;
        this.lockedTargetId = candidates[curIdx + 1].id;
      } else {
        this.hardLockedTargetId = null;
      }
    }
    this.syncHud(true);
  }

  public setAccessibility(settings: AccessibilitySettings): void {
    this.shakeStrength = Math.max(0, Math.min(1, settings.shakeStrength));
    this.reducedMotion = Boolean(settings.reducedMotion);
    if (typeof settings.safeZoneThirdPerson === 'boolean') {
      this.setSafeZoneThirdPerson(settings.safeZoneThirdPerson);
    }
    const bStr = typeof settings.bloomStrength === 'number' ? Math.max(0, Math.min(2, settings.bloomStrength)) : 0.85;
    const bRad = typeof settings.bloomRadius === 'number' ? Math.max(0.1, Math.min(2, settings.bloomRadius)) : 1.2;
    this.userBloomStrengthMult = bStr;
    this.userBloomRadiusMult = bRad;
    const bloomScale = this.fpsFailsafe.getBudget().bloomScale;
    if (this.charBloomPass) {
      this.charBloomPass.strength = 0.25 * bStr * bloomScale;
      this.charBloomPass.radius = 1.0 * bRad;
    }
    if (this.fxBloomPass) {
      this.fxBloomPass.strength = 0.42 * bStr * bloomScale;
      this.fxBloomPass.radius = 0.55 * bRad;
    }
  }

  private addTrauma(amount: number): void {
    this.cameraController.addTrauma(amount);
  }

  public triggerDash(): void {
    this.bufferInput('dodge');
  }

  public resetZoom(): void {
    this.baseZoom = this.cameraController.resetZoom();
    this.syncHud(true);
  }

  public toggleZoom(): void {
    this.baseZoom = this.cameraController.toggleZoom();
    this.syncHud(true);
  }

  public setZoom(zoom: number): void {
    this.baseZoom = this.cameraController.setZoom(zoom);
    this.syncHud(true);
  }

  public toggleMute(): boolean {
    const muted = this.sound.toggleMute();
    this.syncHud(true);
    return muted;
  }

  public toggleMusicMute(): boolean {
    const muted = this.sound.toggleMusicMute();
    this.syncHud(true);
    return muted;
  }

  public setSfxVolume(vol: number): void {
    this.sound.unlock();
    this.sound.setSfxVolume(vol);
    this.syncHud(true);
  }

  public setMusicVolume(vol: number): void {
    this.sound.unlock();
    this.sound.setMusicVolume(vol);
    this.syncHud(true);
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    this.activeAttackState = null;
    this.playerRig?.setAttackPhase('none', 0);
    if (next === 'playing') {
      this.accumulator = 0;
      this.drs.resetWindow();
      this.fpsFailsafe.resetWindow();
      this.framePacing.reset();
      this.resetPhysicsPoseSnapshot();
    } else {
      this.cancelChargeAndParryLoops();
      this.inputBuffer.clear();
    }
    this.callbacks.onPhaseChange(next);
    this.syncMusicState();
    this.syncHud(true);
  }

  private clearCombatEntities(): void {
    for (let i = 0; i < this.zombies.length; i++) {
      this.entityPools.releaseZombie(this.zombies[i]);
    }
    this.zombies.length = 0;
    for (let i = 0; i < this.pickups.length; i++) {
      this.entityPools.releasePickup(this.pickups[i]);
    }
    this.pickups.length = 0;
    for (let i = 0; i < this.expOrbs.length; i++) {
      this.entityPools.releaseExpOrb(this.expOrbs[i]);
    }
    this.expOrbs.length = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      this.entityPools.releaseProjectile(this.projectiles[i]);
    }
    this.projectiles.length = 0;
    for (let i = 0; i < this.bilePools.length; i++) {
      this.entityPools.releaseBilePool(this.bilePools[i]);
    }
    this.bilePools.length = 0;
    this.zombieGrid.clear();
    this.zombieQueryScratch.length = 0;
    this.zombieSnapshotScratch.length = 0;
    this.lockOnScratch.length = 0;
    this.statuses.clear();
    this.waveReinforcements = [];
    this.waveReinforcementsSpawned = false;
    this.waveSpawnDelayTimer = 0;
    this.lockedTargetId = null;
    this.hardLockedTargetId = null;
    if (this.targetReticle) this.targetReticle.group.visible = false;
    if (this.threatIndicators) this.threatIndicators.clear();
  }

  private resetRun(preserveSavedWave = true): void {
    this.clearFx();
    this.clearCombatEntities();
    this.runId++;
    this.claimedWaveKeys.clear();
    this.waveCleared = false;
    this.waveSpawnedForCurrentDeployment = false;
    this.zoneTransitionAlpha = 0;
    this.zoneTransitionTarget = null;
    this.zoneTransitionAction = null;
    this.portalAutoCooldown = 0;

    this.skillCd = 0;
    this.energy = 0;
    this.hasteTimer = 0;
    this.rageTimer = 0;
    this.chainIdx = 0;
    this.chainTimer = 0;
    this.curStep = null;
    this.waveBreatherTimer = 0;
    this.stamina = this.stats.maxStamina || STAMINA_BASE_MAX;
    this.isExhausted = false;
    this.overdriveStaminaReplenishesLeft = 0;
    this.isRecoveringObstacleOverlap = false;
    this.casterLockParticleTimer = 0;
    this.slowMoTimer = 0;
    this.counterReadySec = 0;
    this.hitstopTimer = 0;
    this.lastHitStopMs = 0;
    this.hitStopHistoryMs.length = 0;
    this.classResource = createClassResourceState(this.loadout.servantClass);

    this.playerRig.group.visible = true;
    this.cancelChargeAndParryLoops();
    this.cameraController.resetEffects();
    this.mods = combineMods(this.loadout);

    this.playerState.maxHp = Math.max(1, Math.round(this.stats.hp));
    this.playerState.hp = this.playerState.maxHp;
    this.playerState.kills = 0;
    this.playerState.score = 0;
    this.playerState.combo = 0;
    this.playerState.comboTimer = 0;
    if (!preserveSavedWave) {
      this.savedWave = 1;
    }
    this.playerState.wave = Math.max(1, this.savedWave);
    this.playerState.attackCd = 0;
    this.playerState.slashTimer = 0;
    this.playerState.dashTimer = 0;
    this.playerState.dashCd = 0;
    this.playerState.overdriveTimer = 0;
    this.playerState.hitFlash = 0;
    this.playerState.invulnTimer = 0;
    this.playerState.facing.set(-Math.SQRT1_2, 0, Math.SQRT1_2);
    this.moveDir.set(-Math.SQRT1_2, 0, Math.SQRT1_2);

    this.applyZoneSwitch('park_lobby');
    this.playerRig.slashMesh.visible = false;
    this.setPlayerFlash(false);
    this.pickupSpawnTimer = 4;

    if (this.worldCtrl) {
      this.worldCtrl.setReturnPortalActive(false);
      this.worldCtrl.setFountainVisualTier(this.fountainBonuses.visualTier);
    }
    this.syncHud(true);
  }

  private isInsidePlaza(x: number, z: number, pad = 0): boolean {
    return wasmKernels.isInsidePlaza(x, z, pad) !== 0;
  }

  private describeZone(x: number, z: number, inPlaza: boolean): string {
    if (inPlaza) return 'SAFE ZONE · KIDAPAWAN PLAZA';
    if (x < -82) return 'DANGER · WEST QUEZON COMMERCIAL';
    if (x < -52 && z >= 136 && z <= 156) return 'DANGER · QUEZON BLVD OVERPASS';
    if (x < -52) return 'DANGER · QUEZON BLVD (AH26)';
    if (x >= 128) return 'DANGER · QUIRINO DRIVE';
    if (x >= 72 && z >= 22 && z <= 92) return 'DANGER · CITY HALL COMPOUND';
    if (x >= 78 && z > 92 && z <= 132) return 'DANGER · CITY POLICE STATION';
    if (x >= 92 && z > 132 && z <= 192) return 'DANGER · DEPED DIVISION OFFICE';
    if (x >= 55 && x <= 74 && z >= 46 && z <= 66) return 'DANGER · TOMAS CLAUDIO ROTUNDA';
    if (x >= 26 && x <= 70 && z > 70 && z <= 132) return 'DANGER · CITY GYMNASIUM';
    if (x < 26 && z > 66 && z <= 112) return 'DANGER · PAVILION & MULTI-COURT';
    if (z > 135) return 'DANGER · PILOT SCHOOL OVAL';
    if (z > 49.5) return 'DANGER · TOMAS CLAUDIO ST';
    if (x >= 35 && z < -62) return 'DANGER · CENTRAL MINDANAO COLLEGES';
    if (z < -49.5) return 'DANGER · OSMEÑA DR / MIDWAY';
    return 'DANGER · EAST PERIMETER RD';
  }

  private randomStreetCoords(): { x: number; z: number } {
    let pick = Math.random() * TOTAL_STREET_WEIGHT;
    let seg = STREET_SEGMENTS[0];
    for (let i = 0; i < STREET_SEGMENTS.length; i++) {
      if (pick <= STREET_SEGMENTS[i].weight) {
        seg = STREET_SEGMENTS[i];
        break;
      }
      pick -= STREET_SEGMENTS[i].weight;
    }

    const t = Math.random();
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const lateral = (Math.random() - 0.5) * 2 * seg.halfWidth;
    return {
      x: THREE.MathUtils.clamp(seg.x1 + dx * t + nx * lateral, WORLD_BOUNDS.minX + 3, WORLD_BOUNDS.maxX - 3),
      z: THREE.MathUtils.clamp(seg.z1 + dz * t + nz * lateral, WORLD_BOUNDS.minZ + 3, WORLD_BOUNDS.maxZ - 3),
    };
  }

  private getCurrentWaveDef(waveNum = this.playerState.wave): WaveDefinition {
    if (this.cachedWaveDef && this.cachedWaveDefNum === waveNum) {
      return this.cachedWaveDef;
    }
    const def = generateWaveDefinition(waveNum);
    this.cachedWaveDefNum = waveNum;
    this.cachedWaveDef = def;
    return def;
  }

  private pickPlazaPerimeterStreetPos(minDistFromPlayer = 18): { x: number; z: number } {
    const pp = this.playerRig.group.position;
    this.aiRngSeed = wasmKernels.pickStreetSpawnPos(
      WASM_STREET_SEG_COUNT,
      WASM_STREET_TOTAL_WEIGHT,
      pp.x,
      pp.z,
      minDistFromPlayer,
      this.aiRngSeed
    );
    return { x: wasmKernels.wgWaveMult[8], z: wasmKernels.wgWaveMult[9] };
  }

  private isSpawnClear(x: number, z: number, minEnemySq: number, minPlayerSq = 0): boolean {
    if (minPlayerSq > 0 && this.playerRig) {
      const pp = this.playerRig.group.position;
      const pdx = x - pp.x;
      const pdz = z - pp.z;
      if (pdx * pdx + pdz * pdz < minPlayerSq) return false;
    }
    for (let i = 0; i < this.zombies.length; i++) {
      const zom = this.zombies[i];
      if (zom.hp <= 0) continue;
      const dx = x - zom.group.position.x;
      const dz = z - zom.group.position.z;
      if (dx * dx + dz * dz < minEnemySq) return false;
    }
    return true;
  }

  private getNearestEnemySq(x: number, z: number): number {
    let minSq = Infinity;
    for (let i = 0; i < this.zombies.length; i++) {
      const zom = this.zombies[i];
      if (zom.hp <= 0) continue;
      const dx = x - zom.group.position.x;
      const dz = z - zom.group.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minSq) minSq = dSq;
    }
    return minSq;
  }

  private spawnEnemySpec(spec: WaveEnemySpec, wave: number): ZombieEntity {
    const isBoss = spec.kind === 'boss';
    const profile = getWaveDifficultyProfile(wave);
    let spawnX = 0;
    let spawnZ = 0;
    if (isBoss) {
      const spawnCandidates = [
        { x: -68, z: 32 },
        { x: -68, z: -32 },
        { x: 0, z: 62 },
        { x: 66, z: 12 },
      ];
      const pp = this.playerRig.group.position;
      spawnCandidates.sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z));
      let chosenX = spawnCandidates[0].x;
      let chosenZ = spawnCandidates[0].z;
      for (let c = 0; c < spawnCandidates.length; c++) {
        _projVec.set(spawnCandidates[c].x, 0, spawnCandidates[c].z);
        this.resolveCollisions(_projVec, 2.0, true);
        if (this.isSpawnClear(_projVec.x, _projVec.z, 4.84)) {
          chosenX = _projVec.x;
          chosenZ = _projVec.z;
          break;
        }
        if (c === 0) {
          chosenX = _projVec.x;
          chosenZ = _projVec.z;
        }
      }
      spawnX = chosenX;
      spawnZ = chosenZ;
    } else {
      let anomalyX = 0;
      let anomalyZ = 0;
      let hasAnomaly = false;
      if (this.activeWorldEvent && !this.activeWorldEvent.completed) {
        anomalyX = this.activeWorldEvent.def.x;
        anomalyZ = this.activeWorldEvent.def.z;
        hasAnomaly = true;
      } else if (this.activeBounty && !this.activeBounty.completed) {
        anomalyX = this.activeBounty.def.targetX;
        anomalyZ = this.activeBounty.def.targetZ;
        hasAnomaly = true;
      }

      const preferredSq = 6.25; // 2.5m preferred spacing
      const floorSq = 4.2025; // >= 2.05m hard floor spacing (> 2.0m requirement)
      let bestX = 0;
      let bestZ = 0;
      let bestNearestSq = -1;
      let foundPreferred = false;
      const baseAngle = Math.random() * Math.PI * 2;
      const goldenAngle = 2.39996323;

      for (let attempt = 0; attempt < 24; attempt++) {
        let candX = 0;
        let candZ = 0;
        if (hasAnomaly) {
          const ang = baseAngle + attempt * goldenAngle;
          const rad = 7 + ((attempt * 5.5 + Math.random() * 6) % 24);
          candX = anomalyX + Math.cos(ang) * rad;
          candZ = anomalyZ + Math.sin(ang) * rad;
          _projVec.set(candX, 0, candZ);
          this.resolveCollisions(_projVec, 1.2, true);
          candX = _projVec.x;
          candZ = _projVec.z;
        } else {
          const pos = this.pickPlazaPerimeterStreetPos(18);
          candX = pos.x;
          candZ = pos.z;
          if (attempt > 0) {
            const jAng = baseAngle + attempt * goldenAngle;
            const jDist = 2.2 + (attempt % 4) * 1.4;
            _projVec.set(candX + Math.cos(jAng) * jDist, 0, candZ + Math.sin(jAng) * jDist);
            this.resolveCollisions(_projVec, 1.2, true);
            candX = _projVec.x;
            candZ = _projVec.z;
          }
        }

        if (this.isSpawnClear(candX, candZ, preferredSq, 64)) {
          spawnX = candX;
          spawnZ = candZ;
          foundPreferred = true;
          break;
        }
        const nearestSq = this.getNearestEnemySq(candX, candZ);
        if (nearestSq >= floorSq && nearestSq > bestNearestSq) {
          bestNearestSq = nearestSq;
          bestX = candX;
          bestZ = candZ;
        } else if (bestNearestSq < 0 || nearestSq > bestNearestSq) {
          bestNearestSq = nearestSq;
          bestX = candX;
          bestZ = candZ;
        }
      }

      if (!foundPreferred) {
        spawnX = bestX;
        spawnZ = bestZ;
      }
    }

    const spawnDist = Math.hypot(
      spawnX - this.playerRig.group.position.x,
      spawnZ - this.playerRig.group.position.z
    );
    this.sound.playMonsterSound(spec.kind, isBoss ? 'roar' : 'spawn', spawnDist);

    let eliteEl: ElementType | undefined;
    let eliteHex: number | undefined;
    let bossTitle: string | undefined;
    if (spec.elemental || isBoss) {
      eliteEl = ELEMENT_ORDER[(wave + this.zombies.length) % ELEMENT_ORDER.length];
      eliteHex = ELEMENTS[eliteEl].hex;
      if (isBoss) {
        bossTitle = `${ELEMENTS[eliteEl].name} Alpha Ironclad Husk`;
      }
    }

    const z = this.entityPools.acquireZombie(
      spec.kind,
      spawnX,
      spawnZ,
      spec.tier,
      eliteEl,
      eliteHex,
      bossTitle
    );

    const coopScale = getCoopRaidScale(this.coopPlayerCount);
    // Progressive Wave Difficulty Scaling (HP, Damage, Speed, Poise)
    z.maxHp = Math.round(z.maxHp * profile.hpMult * coopScale.hpScale);
    z.hp = z.maxHp;
    z.damage = Math.round(z.damage * profile.damageMult);
    z.speed = z.speed * profile.speedMult;
    z.baseSpeed = z.speed;
    z.maxStagger = Math.round(z.maxStagger * profile.poiseMult * coopScale.poiseScale);
    z.group.position.y = getGroundElevation(spawnX, spawnZ);
    this.zombies.push(z);

    if (isBoss) {
      this.addTrauma(0.75);
      this.sound.playFinisher(eliteEl ?? this.loadout.element);
      this.emitFloatText(
        this.playerRig.group.position.x,
        5.2,
        this.playerRig.group.position.z,
        `BOSS: ${(bossTitle ?? 'ALPHA IRONCLAD HUSK').toUpperCase()}!`,
        eliteHex ? ELEMENTS[eliteEl!].color : '#ff0055',
        1.45
      );
    }
    return z;
  }

  public setCoopPlayerCount(count: number): void {
    this.coopPlayerCount = Math.max(1, Math.min(4, Math.floor(Number.isFinite(count) ? count : 1)));
  }

  private spawnWave(waveNum: number): void {
    if (this.activeZone !== 'combat_zone') return;
    const def = this.getCurrentWaveDef(waveNum);
    this.waveCleared = false;
    this.waveDurationSec = 90 + Math.min(90, waveNum * 5);
    this.waveTimeRemainingSec = this.waveDurationSec;
    this.waveTotalCount = def.initial.length + def.reinforcements.length;
    this.waveInitialHpTotal = 0;

    // Cap active monsters at 10; if total wave monsters >= 20, delay spawning overflow & reinforcements
    const initialCount = Math.min(10, def.initial.length);
    this.waveReinforcements = [...def.initial.slice(initialCount), ...def.reinforcements];
    this.waveReinforcementsSpawned = false;
    this.waveSpawnDelayTimer = this.waveTotalCount >= 20 ? 2.5 : 0;

    for (let i = 0; i < initialCount; i++) {
      const z = this.spawnEnemySpec(def.initial[i], waveNum);
      this.waveInitialHpTotal += z.maxHp;
    }
  }

  private checkWaveProgression(dt: number): void {
    if (this.activeZone !== 'combat_zone' || !this.waveSpawnedForCurrentDeployment) return;
    const ps = this.playerState;
    if (!this.waveCleared) {
      this.waveTimeRemainingSec = Math.max(0, this.waveTimeRemainingSec - dt);
    }

    if (this.waveReinforcements.length > 0) {
      if (this.waveTotalCount >= 20) {
        this.waveSpawnDelayTimer = Math.max(0, this.waveSpawnDelayTimer - dt);
        if (this.zombies.length === 0) {
          this.waveSpawnDelayTimer = Math.min(this.waveSpawnDelayTimer, 0.35);
        }
        if (this.waveSpawnDelayTimer <= 0 && this.zombies.length < 10) {
          const slots = 10 - this.zombies.length;
          const spawnCount = Math.min(slots, 3, this.waveReinforcements.length);
          const batch = this.waveReinforcements.splice(0, spawnCount);
          for (let i = 0; i < batch.length; i++) {
            this.spawnEnemySpec(batch[i], ps.wave);
          }
          this.waveSpawnDelayTimer = this.waveReinforcements.length > 0 ? 1.2 : 0;
          if (!this.waveReinforcementsSpawned) {
            this.waveReinforcementsSpawned = true;
            this.emitFloatText(
              this.playerRig.group.position.x,
              4.4,
              this.playerRig.group.position.z,
              'REINFORCEMENTS INCOMING!',
              '#f97316',
              1.2
            );
          }
          this.syncHud(true);
        }
      } else if (!this.waveReinforcementsSpawned) {
        let activeHp = 0;
        for (let i = 0; i < this.zombies.length; i++) {
          activeHp += Math.max(0, this.zombies[i].hp);
        }
        if (
          this.zombies.length <= 2 ||
          (this.waveInitialHpTotal > 0 && activeHp < this.waveInitialHpTotal * 0.35)
        ) {
          this.waveReinforcementsSpawned = true;
          const slots = Math.max(0, 10 - this.zombies.length);
          const batch = this.waveReinforcements.splice(0, slots);
          for (let i = 0; i < batch.length; i++) {
            this.spawnEnemySpec(batch[i], ps.wave);
          }
          this.emitFloatText(
            this.playerRig.group.position.x,
            4.4,
            this.playerRig.group.position.z,
            'REINFORCEMENTS INCOMING!',
            '#f97316',
            1.2
          );
          this.syncHud(true);
        }
      } else if (this.zombies.length < 10) {
        const slots = 10 - this.zombies.length;
        const batch = this.waveReinforcements.splice(0, slots);
        for (let i = 0; i < batch.length; i++) {
          this.spawnEnemySpec(batch[i], ps.wave);
        }
        this.syncHud(true);
      }
    }

    if (!this.waveCleared && this.zombies.length === 0 && this.waveReinforcements.length === 0) {
      this.waveCleared = true;
      this.savedWave = ps.wave + 1;
      this.callbacks.onWaveProgress?.(this.savedWave);
      this.worldCtrl.setReturnPortalActive(true);
      ps.score += ps.wave * 500;
      const spireTier = getWaveSpireTier(this.waveTimeRemainingSec, this.waveDurationSec);
      const reward = claimWaveRewardOnce(this.runId, ps.wave, this.claimedWaveKeys);
      if (reward.granted) {
        reward.spireTier = spireTier;
        if (spireTier === 'gold') {
          reward.apoShards += 1;
          reward.bonusExp = Math.round(reward.bonusExp * 1.5);
        } else if (spireTier === 'silver') {
          reward.bonusExp = Math.round(reward.bonusExp * 1.25);
        }
      }
      this.sound.playLevelUp();
      const pp = this.playerRig.group.position;
      this.particles.burst(pp.x, pp.y + 1.8, pp.z, 0xfbbf24, 24, 10);
      this.emitFloatText(pp.x, 4.8, pp.z, `WAVE ${ps.wave} CLEARED! [${spireTier.toUpperCase()}]`, '#fbbf24', 1.38);
      if (reward.granted) {
        this.callbacks.onWaveClear?.(reward);
      }
      this.syncHud(true);
    }
  }

  private spawnStreetPickup(): void {
    if (this.pickups.length >= 5) return;
    const pos = this.randomStreetCoords();
    _projVec.set(pos.x, 0, pos.z);
    this.resolveCollisions(_projVec, 1.25, true);
    const kind = this.playerState.hp < 65 && Math.random() < 0.65 ? 'medkit' : 'overdrive';
    const pickup = this.entityPools.acquirePickup(
      kind,
      _projVec.x,
      getGroundElevation(_projVec.x, _projVec.z),
      _projVec.z
    );
    this.pickups.push(pickup);
  }

  private resolveCollisions(
    pos: THREE.Vector3,
    radius: number,
    blockPlaza: boolean,
    ignorePhaseable = false
  ): void {
    // Floating Sky PvP Arena has no perimeter walls — players can be knocked off the edge!
    if (this.activeZone === 'pvp_arena') {
      pos.y = 0;
      return;
    }
    // WASM O(1) Spatial-Grid OBB + Rotated Plaza Safe Zone Push-Out
    wasmKernels.resolveCircleCollision(
      pos.x,
      pos.z,
      radius,
      blockPlaza ? 1 : 0,
      ignorePhaseable ? 1 : 0
    );
    pos.x = wasmKernels.colMetaF[3];
    pos.z = wasmKernels.colMetaF[4];
  }

  private setPlayerFlash(active: boolean): void {
    this.palette.characterUniforms.uHitFlash.value = active ? 1.0 : 0.0;
  }

  private emitFloatText(worldX: number, worldY: number, worldZ: number, text: string, color: string, scale = 1): void {
    _projVec.set(worldX, worldY, worldZ).project(this.getActiveRenderCamera());
    if (_projVec.z > 1 || _projVec.z < -1) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const x = (_projVec.x * 0.5 + 0.5) * width;
    const y = (-_projVec.y * 0.5 + 0.5) * height;
    this.callbacks.onFloatText({
      id: this.nextFloatId++,
      x,
      y,
      text,
      color,
      scale,
    });
  }


  private getHardLockedTarget(): ZombieEntity | null {
    if (this.hardLockedTargetId === null) return null;
    const pp = this.playerRig.group.position;
    const pinned = this.findLivingZombieById(this.hardLockedTargetId);
    const maxLockDist = this.loadout.servantClass === 'archer' || this.loadout.servantClass === 'caster' ? 32 : 28;
    if (pinned && fastDistSq2D(pinned.group.position.x - pp.x, pinned.group.position.z - pp.z) <= maxLockDist * maxLockDist) {
      this.lockedTargetId = pinned.id;
      return pinned;
    }
    this.hardLockedTargetId = null;
    return null;
  }

  private getCasterHardLockedTarget(): ZombieEntity | null {
    if (this.loadout.servantClass !== 'caster') return null;
    return this.getHardLockedTarget();
  }

  private resolveActiveTarget(): ZombieEntity | null {
    const pinned = this.getHardLockedTarget();
    if (pinned) return pinned;

    const pp = this.playerRig.group.position;
    const isRanged = this.loadout.servantClass === 'archer' || this.loadout.servantClass === 'caster';
    const maxRange = (isRanged ? 22.0 : 13.5) * Math.max(1, this.mods.range * 0.85);
    const maxRangeSq = maxRange * maxRange;
    let best: ZombieEntity | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0 || !z.group.visible) continue;
      const dSq = fastDistSq2D(z.group.position.x - pp.x, z.group.position.z - pp.z);
      if (dSq > maxRangeSq) continue;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = z;
      }
    }
    this.lockedTargetId = best ? best.id : null;
    return best;
  }

  private aimTowardTarget(): ZombieEntity | null {
    const target = this.resolveActiveTarget();
    if (!target) {
      if (this.activeZone === 'pvp_arena' && this.pvpOpponentUid) {
        const oppPos = this.remotePlayers?.getAvatarPosition(this.pvpOpponentUid);
        if (oppPos) {
          const dx = oppPos.x - this.playerRig.group.position.x;
          const dz = oppPos.z - this.playerRig.group.position.z;
          const len = Math.hypot(dx, dz);
          if (len > 0.05) {
            this.playerState.facing.set(dx / len, 0, dz / len);
            this.playerRig.group.rotation.y = Math.atan2(this.playerState.facing.x, this.playerState.facing.z);
          }
        }
      }
      return null;
    }
    const dx = target.group.position.x - this.playerRig.group.position.x;
    const dz = target.group.position.z - this.playerRig.group.position.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.05) {
      this.playerState.facing.set(dx / len, 0, dz / len);
      this.playerRig.group.rotation.y = Math.atan2(this.playerState.facing.x, this.playerState.facing.z);
    }
    return target;
  }

  private findLivingZombieById(zombieId: number): ZombieEntity | null {
    if (zombieId < 0) return null;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.id === zombieId && z.hp > 0 && z.group.visible) {
        return z;
      }
    }
    return null;
  }

  private pickNearestLivingZombie(
    fromX: number,
    fromZ: number,
    excludeIds?: Set<number>,
    fallbackExcludeId = -1
  ): ZombieEntity | null {
    let best: ZombieEntity | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0 || !z.group.visible) continue;
      if (excludeIds && excludeIds.has(z.id)) continue;
      if (z.id === fallbackExcludeId) continue;
      const dSq = fastDistSq2D(z.group.position.x - fromX, z.group.position.z - fromZ);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = z;
      }
    }
    if (!best && fallbackExcludeId >= 0) {
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.hp <= 0 || !z.group.visible) continue;
        if (excludeIds && excludeIds.has(z.id)) continue;
        const dSq = fastDistSq2D(z.group.position.x - fromX, z.group.position.z - fromZ);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = z;
        }
      }
    }
    return best;
  }

  private pickCasterDistributedTargets(count: number, out: (ZombieEntity | null)[]): void {
    out.length = 0;
    const pp = this.playerRig.group.position;
    const maxRange = 22.0 * Math.max(1, this.mods.range * 0.85);
    const maxRangeSq = maxRange * maxRange;

    const cands = this.casterCandidateScratch;
    const dists = this.casterCandidateDistSqScratch;
    cands.length = 0;
    dists.length = 0;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0 || !z.group.visible) continue;
      const dSq = fastDistSq2D(z.group.position.x - pp.x, z.group.position.z - pp.z);
      if (dSq > maxRangeSq) continue;
      cands.push(z);
      dists.push(dSq);
    }

    if (cands.length === 0) {
      const fallback = this.pickNearestLivingZombie(pp.x, pp.z);
      for (let i = 0; i < count; i++) out.push(fallback);
      return;
    }

    // Sort candidates closest-first in-place (insertion sort; tiny array, zero allocations)
    for (let i = 1; i < cands.length; i++) {
      const keyZ = cands[i];
      const keyD = dists[i];
      let j = i - 1;
      while (j >= 0 && dists[j] > keyD) {
        cands[j + 1] = cands[j];
        dists[j + 1] = dists[j];
        j--;
      }
      cands[j + 1] = keyZ;
      dists[j + 1] = keyD;
    }

    const nearestDist = Math.sqrt(dists[0]);
    const clusterRadius = Math.min(maxRange, Math.max(16, nearestDist + 12));
    const clusterRadiusSq = clusterRadius * clusterRadius;
    let clusterCount = 0;
    while (clusterCount < cands.length && dists[clusterCount] <= clusterRadiusSq) {
      clusterCount++;
    }
    if (clusterCount < 1) clusterCount = 1;

    const inFlight = this.casterInFlightTargetCounts;
    inFlight.clear();
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.fromEnemy && p.autoTarget && p.targetZombieId >= 0) {
        inFlight.set(p.targetZombieId, (inFlight.get(p.targetZombieId) ?? 0) + 1);
      }
    }

    // Prune dead/out-of-cluster IDs from recent history so we rotate smoothly across current near enemies
    const recent = this.casterRecentTargetIds;
    for (let r = recent.length - 1; r >= 0; r--) {
      const rid = recent[r];
      let stillNear = false;
      for (let k = 0; k < clusterCount; k++) {
        if (cands[k].id === rid) {
          stillNear = true;
          break;
        }
      }
      if (!stillNear) recent.splice(r, 1);
    }

    for (let slot = 0; slot < count; slot++) {
      let chosen: ZombieEntity | null = null;

      // 1) Nearest untargeted enemy in near cluster that was not recently targeted
      for (let k = 0; k < clusterCount; k++) {
        const z = cands[k];
        if ((inFlight.get(z.id) ?? 0) === 0 && !recent.includes(z.id)) {
          chosen = z;
          break;
        }
      }

      // 2) If all untargeted near-cluster enemies were recently hit, clear history and pick nearest untargeted
      if (!chosen) {
        for (let k = 0; k < cands.length; k++) {
          const z = cands[k];
          if ((inFlight.get(z.id) ?? 0) === 0 && !recent.includes(z.id)) {
            chosen = z;
            break;
          }
        }
      }

      // 3) Reset rotation history if every untargeted enemy in range has already had a turn
      if (!chosen) {
        for (let k = 0; k < cands.length; k++) {
          if ((inFlight.get(cands[k].id) ?? 0) === 0) {
            recent.length = 0;
            chosen = cands[k];
            break;
          }
        }
      }

      // 4) Otherwise distribute evenly across near enemies with lowest active orb count
      if (!chosen) {
        let minActive = Infinity;
        for (let k = 0; k < cands.length; k++) {
          const cnt = inFlight.get(cands[k].id) ?? 0;
          if (cnt < minActive) {
            minActive = cnt;
            chosen = cands[k];
          }
        }
      }

      out.push(chosen);
      if (chosen) {
        inFlight.set(chosen.id, (inFlight.get(chosen.id) ?? 0) + 1);
        if (!recent.includes(chosen.id)) {
          recent.push(chosen.id);
          if (recent.length > Math.max(clusterCount, 6)) {
            recent.shift();
          }
        }
      }
    }

    cands.length = 0;
    dists.length = 0;
  }

  private pickDistributedCasterOrbTarget(
    fromX: number,
    fromZ: number,
    excludeIds: Set<number>,
    selfProjId: number,
    fallbackExcludeId = -1
  ): ZombieEntity | null {
    const inFlight = this.casterInFlightTargetCounts;
    inFlight.clear();
    for (let i = 0; i < this.projectiles.length; i++) {
      const other = this.projectiles[i];
      if (other.id !== selfProjId && !other.fromEnemy && other.autoTarget && other.targetZombieId >= 0) {
        inFlight.set(other.targetZombieId, (inFlight.get(other.targetZombieId) ?? 0) + 1);
      }
    }

    const maxRetargetSq = 22 * 22;
    let bestUntargeted: ZombieEntity | null = null;
    let bestUntargetedDistSq = Infinity;

    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (z.hp <= 0 || !z.group.visible) continue;
      if (excludeIds.has(z.id) || z.id === fallbackExcludeId) continue;
      if ((inFlight.get(z.id) ?? 0) > 0) continue;
      const dSq = fastDistSq2D(z.group.position.x - fromX, z.group.position.z - fromZ);
      if (dSq <= maxRetargetSq && dSq < bestUntargetedDistSq) {
        bestUntargetedDistSq = dSq;
        bestUntargeted = z;
      }
    }

    if (bestUntargeted) return bestUntargeted;
    return this.pickNearestLivingZombie(fromX, fromZ, excludeIds, fallbackExcludeId);
  }

  private endOverdriveEarlyLowHp(): void {
    const ps = this.playerState;
    if (ps.overdriveTimer <= 0) return;
    ps.overdriveTimer = 0;
    this.overdriveStaminaReplenishesLeft = 0;
    const pp = this.playerRig.group.position;
    this.emitFloatText(pp.x, 4.9, pp.z, 'OVERDRIVE ENDED · LOW HP', '#ef4444', 1.25);
    this.syncMusicState();
    this.syncHud(true);
  }

  private consumeStamina(amount: number): void {
    const ps = this.playerState;
    const maxStam = this.stats.maxStamina || STAMINA_BASE_MAX;
    const scaledAmount = amount * this.getPvEStaminaCostMult();
    this.stamina = Math.max(0, this.stamina - scaledAmount);

    const triggerThreshold = maxStam * 0.30;
    const isRiderUnlimited = this.loadout.servantClass === 'rider';
    if (ps.overdriveTimer > 0 && (isRiderUnlimited || this.overdriveStaminaReplenishesLeft > 0) && this.stamina < triggerThreshold) {
      if (!isRiderUnlimited) {
        this.overdriveStaminaReplenishesLeft--;
      }
      this.stamina = maxStam;
      this.isExhausted = false;

      const lowHpFloor = ps.maxHp * OVERDRIVE_LOW_HP_STOP_RATIO;
      const rawCost = ps.hp * OVERDRIVE_STAMINA_SURGE_HP_COST;
      const hpPaid = Math.max(1, Math.round(rawCost));
      ps.hp = Math.max(lowHpFloor, ps.hp - rawCost);
      ps.hitFlash = Math.max(ps.hitFlash, 0.2);
      this.setPlayerFlash(true);

      const pp = this.playerRig.group.position;
      this.spawnFx('ring', pp.x, pp.z, 0, 0.55, 3.6, 0xef4444, 0.34);
      this.particles.burst(pp.x, pp.y + 1.4, pp.z, 0xef4444, 14, 8);
      this.sparkStreaks.burstRadial(pp.x, pp.y + 1.2, pp.z, 0xf43f5e, 12, 14, 0.28, -6);
      this.emitFloatText(
        pp.x,
        4.3,
        pp.z,
        isRiderUnlimited
          ? `BLOOD SURGE · -${hpPaid} HP (UNLIMITED)`
          : `BLOOD SURGE · -${hpPaid} HP (${this.overdriveStaminaReplenishesLeft} LEFT)`,
        '#ef4444',
        1.22
      );

      if (ps.hp <= lowHpFloor) {
        this.endOverdriveEarlyLowHp();
      } else {
        this.syncHud(true);
      }
      return;
    }

    if (this.stamina > 0) return;

    this.stamina = 0;
    this.isExhausted = true;
  }

  private gainSigil(amount = 1): void {
    const ps = this.playerState;
    // Sigils cannot be accumulated while Overdrive Mode is active
    if (ps.overdriveTimer > 0) return;
    const cr = this.classResource;
    const cap = cr.maxStacks > 0 ? cr.maxStacks : SIGIL_MAX_COUNT;
    cr.stacks = Math.min(cap, cr.stacks + amount);
    cr.timer = 0;
    if (cr.stacks >= cap) {
      this.activateOverdrive();
    } else {
      this.syncHud(true);
    }
  }

  private activateOverdrive(): void {
    const ps = this.playerState;
    const pp = this.playerRig.group.position;
    // Consume all 7 Sigils
    this.classResource.stacks = 0;
    this.classResource.timer = 0;
    // Guard against activating Overdrive while already at <= 10% HP
    if (ps.hp <= ps.maxHp * OVERDRIVE_LOW_HP_STOP_RATIO) {
      ps.overdriveTimer = 0;
      this.overdriveStaminaReplenishesLeft = 0;
      this.emitFloatText(pp.x, 4.9, pp.z, 'LOW HP · OVERDRIVE ENDED', '#ef4444', 1.25);
      this.syncHud(true);
      return;
    }

    ps.overdriveTimer = OVERDRIVE_DURATION_SEC;
    this.overdriveStaminaReplenishesLeft = OVERDRIVE_STAMINA_SURGE_MAX_USES;
    // Instantly refill Burst Energy to maximum
    this.energy = ENERGY_MAX;
    // Immediately apply +40% Cooldown Reduction to any active Skill/Dash cooldowns
    const cdrMult = 1 - OVERDRIVE_CDR_BONUS;
    if (this.skillCd > 0) this.skillCd *= cdrMult;
    if (ps.dashCd > 0) ps.dashCd *= cdrMult;

    this.sound.playOverdrive();
    const casterLock = this.getCasterHardLockedTarget();
    const fxX = casterLock ? casterLock.group.position.x : pp.x;
    const fxY = casterLock ? casterLock.group.position.y : pp.y;
    const fxZ = casterLock ? casterLock.group.position.z : pp.z;
    if (casterLock) {
      this.particles.burstImplode(fxX, fxY + 1.6, fxZ, 3.2, 0xfbbf24, 38, 0.34, 0.56);
      this.sparkStreaks.burstImplode(fxX, fxY + 1.3, fxZ, 3.6, 0xfef08a, 24, 0.36);
    } else {
      this.particles.burst(fxX, fxY + 1.6, fxZ, 0xfbbf24, 42, 13);
      this.sparkStreaks.burstRadial(fxX, fxY + 1.2, fxZ, 0xfef08a, 24, 19, 0.42, -8);
    }
    this.fxPool.spawnExt({ kind: 'rune', x: fxX, z: fxZ, s0: 1.5, s1: 5.5, hex: 0xfbbf24, life: 0.72, spinY: 2.8 });
    this.fxPool.spawnExt({ kind: 'dome', x: fxX, z: fxZ, s0: 0.8, s1: 4.8, hex: 0xfef08a, life: 0.45 });
    this.spawnFx('ring', fxX, fxZ, 0, 0.8, 7.5, 0xfbbf24, 0.65);
    this.emitFloatText(pp.x, 5.1, pp.z, 'OVERDRIVE! · BURST READY!', '#fbbf24', 1.45);
    this.addTrauma(0.55);
    this.cameraController.addZoomPunch(0.12);
    this.syncMusicState();
    this.syncHud(true);
  }

  private executeAttack(): void {
    // Strictly disable PvP/combat actions during Arena countdown or disconnect pause
    if (this.activeZone === 'pvp_arena' && this.pvpPhase !== 'fighting') return;

    const ps = this.playerState;
    if (ps.attackCd > 0) return;

    // In 1v1 Sky Arena: aim toward opponent and send authoritative attack action to server
    if (this.activeZone === 'pvp_arena' && this.pvpMatchId) {
      if (this.pvpOpponentUid) {
        const oppPos = this.remotePlayers?.getAvatarPosition(this.pvpOpponentUid);
        if (oppPos) {
          const dx = oppPos.x - this.playerRig.group.position.x;
          const dz = oppPos.z - this.playerRig.group.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.05 && d < 14) {
            ps.facing.set(dx / d, 0, dz / d);
            this.playerRig.group.rotation.y = Math.atan2(ps.facing.x, ps.facing.z);
          }
        }
      }
      this.callbacks.onPvpAction?.({
        matchId: this.pvpMatchId,
        kind: 'attack',
        facingX: ps.facing.x,
        facingZ: ps.facing.z,
        chainIdx: this.chainIdx,
      });
    }

    const isCounterStrike = this.counterReadySec > 0 && this.fountainBonuses.perfectDodgeRank >= 1;
    const isCasterNormalFree = this.loadout.servantClass === 'caster';
    if (!isCounterStrike && !isCasterNormalFree && (this.isExhausted || this.stamina < 1)) return;

    const target = this.aimTowardTarget();

    // Check Execution Finisher vs Poise-Broken enemy (requires Fountain Poise Shatter Arts R1+)
    if (
      target &&
      target.state === 'staggered' &&
      this.fountainBonuses.poiseBreakerRank >= 1 &&
      target.group.position.distanceTo(this.playerRig.group.position) <= 6.2
    ) {
      if (!isCounterStrike && !isCasterNormalFree) {
        this.consumeStamina(STAMINA_NORMAL_ATTACK_COST);
      }
      const msSet = CHARACTER_MOVESETS[this.loadout.servantClass];
      const fx = target.group.position.x - this.playerRig.group.position.x;
      const fz = target.group.position.z - this.playerRig.group.position.z;
      const d = Math.hypot(fx, fz) || 1;
      const execSlot: TalentSlot = isCounterStrike ? 'parry' : 'normal';
      const execEl = this.getSkillElement(execSlot);
      const execGem = this.getSlotGemSpec(execSlot);
      this.anemoCastStamGained = 0;
      const finMult =
        (msSet.execCounterMvPercent / 100 + this.fountainBonuses.poiseBreakerRank * 0.25) *
        this.getTalentDmg(execSlot);
      this.activeGemDefIgnore = execGem?.element === 'geo' ? execGem.geoDefIgnore : 0;
      const finDmg = this.applyDamageAndStagger(
        target,
        this.stats.atk * finMult * (execEl ? 1 + this.stats.elemDmg : 1),
        0,
        fx / d,
        fz / d,
        2.2
      );
      this.activeGemDefIgnore = 0;
      this.applyGemEffectsOnHit(execSlot, target, finDmg, fx / d, fz / d);
      this.tryTriggerHydroGemHeal(execSlot, execSlot === 'normal');
      target.state = 'recovery';
      target.recoveryTimer = 0.7;
      target.staggerTimer = 0;
      const ovAtkCdMult = (ps.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1) * this.getSlotElectroSpeedMult(execSlot);
      ps.attackCd = 0.36 * ovAtkCdMult * this.getSlotElectroCdrMult(execSlot);
      ps.slashTimer = 0.32 * ovAtkCdMult;
      this.playerRig.playExecCounter(0.38 * ovAtkCdMult);
      const energyResonanceMult = 1 + this.fountainBonuses.overdriveRank * 0.15;
      this.gainSlotEnergy(msSet.execCounterEnergyGain * energyResonanceMult, execSlot, false);
      this.sound.playFinisher(execEl ?? undefined);
      this.addTrauma(0.65);
      this.triggerHitStop(
        computeHitStopSec({
          isFinisher: true,
          isKill: target.hp <= 0,
          isCounter: isCounterStrike,
        })
      );
      this.cameraController.addZoomPunch(0.14);
      this.cameraController.addDirectionalPunch(fx / d, fz / d, 0.72);
      this.particles.burst(target.group.position.x, 2.0, target.group.position.z, 0xfbbf24, 26, 11);
      this.sparkStreaks.burstRadial(target.group.position.x, 1.8, target.group.position.z, 0xfef08a, 20, 18, 0.35, -10);
      this.fxPool.spawnExt({
        kind: 'dome',
        x: target.group.position.x,
        z: target.group.position.z,
        s0: 0.6,
        s1: 3.6,
        hex: 0xfbbf24,
        life: 0.36,
      });
      this.fxPool.spawnExt({
        kind: 'slashArc',
        x: target.group.position.x,
        y: 1.6,
        z: target.group.position.z,
        rotY: Math.atan2(fx, fz),
        tiltX: 0.28,
        tiltZ: 0.65,
        s0: 1.8,
        s1: 3.6,
        hex: 0xfbbf24,
        life: 0.28,
      });
      this.spawnFx('impactRing', target.group.position.x, target.group.position.z, 0, 1.0, 5.2, 0xfbbf24, 0.45);
      this.emitFloatText(target.group.position.x, 4.4, target.group.position.z, `EXECUTION -${finDmg}!`, '#fbbf24', 1.38);
      if (target.hp <= 0) this.killZombie(target);
      this.syncHud(true);
      return;
    }

    if (isCounterStrike) {
      this.counterReadySec = 0;
    } else if (!isCasterNormalFree) {
      this.consumeStamina(STAMINA_NORMAL_ATTACK_COST);
    }

    const chain = ATTACK_CHAINS[this.loadout.servantClass];
    const chainAdvance = advanceComboChain(this.chainIdx, chain.length, this.chainTimer);
    const step = chain[chainAdvance.stepIndex];
    this.curStep = step;
    this.chainIdx = chainAdvance.stepIndex + 1;
    const swingSlot: TalentSlot = isCounterStrike ? 'parry' : 'normal';
    const electroSpdMult = this.getSlotElectroSpeedMult(swingSlot);
    const electroCdrMult = this.getSlotElectroCdrMult(swingSlot);
    const ovAtkCdMult = (ps.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1) * electroSpdMult;
    const cdMult = this.stats.attackSpeedMult * this.mods.cooldown * ovAtkCdMult * electroCdrMult;
    const swingDur = step.dur * ovAtkCdMult;
    this.chainTimer = ATTACK_COOLDOWN * cdMult * step.cd + ATTACK_CHAIN_WINDOW;
    ps.attackCd = ATTACK_COOLDOWN * cdMult * step.cd;
    ps.slashTimer = swingDur;
    this.playerRig.playAttackClip(step.animClip, swingDur);
    this.playerRig.slashMesh.visible = false;

    const windupSec = Math.max(0.035, (step.windupMs / 1000) * ovAtkCdMult);
    const activeSec = Math.max(0.06, (step.activeMs / 1000) * ovAtkCdMult);
    const recoverySec = Math.max(0.06, swingDur - windupSec - activeSec);
    const splitCount =
      step.hitSplits &&
      step.hitSplits.length > 1 &&
      step.spawnProjectile !== 'arrow' &&
      step.spawnProjectile !== 'magic_orb'
        ? step.hitSplits.length
        : 1;
    this.activeAttackState = {
      step,
      stepIndex: chainAdvance.stepIndex,
      isCounterStrike,
      windupSec,
      activeSec,
      recoverySec,
      elapsedSec: 0,
      impactFired: false,
      splitCount,
      splitsFired: 0,
    };
    this.playerRig.setAttackPhase('windup', 0);
  }

  private fireAttackImpact(state: NonNullable<typeof this.activeAttackState>, splitIndex = 0): void {
    const ps = this.playerState;
    const { step, stepIndex, isCounterStrike } = state;
    const isPrimarySplit = splitIndex === 0;
    const splitDmgRatio =
      state.splitCount > 1 && step.hitSplits
        ? (step.hitSplits[splitIndex] ?? step.dmg / state.splitCount)
        : step.dmg;
    const target = this.aimTowardTarget();

    if (isPrimarySplit) {
      const impactSlot: TalentSlot = isCounterStrike ? 'parry' : 'normal';
      const impactVis = this.getSkillVisual(impactSlot);
      this.emitFloatText(
        this.playerRig.group.position.x,
        4.4,
        this.playerRig.group.position.z,
        isCounterStrike ? 'TWILIGHT COUNTER!' : step.name,
        isCounterStrike ? '#38bdf8' : impactVis.color,
        isCounterStrike ? 1.35 : step.isFinisher ? 1.25 : 0.85
      );

      if (step.lunge !== 0 || isCounterStrike) {
        const kitingAway = this.moveDir.dot(ps.facing) < -0.35;
        const lungeMult = kitingAway ? 0.25 : isCounterStrike ? 1.35 : 1.0;
        if (this.afterimages && (step.isFinisher || isCounterStrike || ps.overdriveTimer > 0)) {
          this.afterimages.spawn(
            this.playerRig.group.position.x,
            this.playerRig.group.position.y,
            this.playerRig.group.position.z,
            this.playerRig.group.rotation.y,
            isCounterStrike ? 0x38bdf8 : impactVis.hex,
            1.08,
            0.26
          );
        }
        let lungeDist = (step.lunge > 0 || isCounterStrike ? Math.max(1.0, step.lunge) : step.lunge) * lungeMult;
        if (lungeDist > 0 && target) {
          const curDist = Math.hypot(
            target.group.position.x - this.playerRig.group.position.x,
            target.group.position.z - this.playerRig.group.position.z
          );
          const stopDist = target.radius + PLAYER_RADIUS + 0.35;
          if (curDist <= lungeDist + stopDist) {
            lungeDist = Math.max(0, curDist - stopDist);
          }
        }
        this.playerRig.group.position.x += ps.facing.x * lungeDist;
        this.playerRig.group.position.z += ps.facing.z * lungeDist;
        this.resolveCollisions(this.playerRig.group.position, PLAYER_RADIUS, false);
      }
    }
    this.cameraController.addDirectionalPunch(
      ps.facing.x,
      ps.facing.z,
      isPrimarySplit && (step.isFinisher || isCounterStrike) ? 0.56 : 0.24
    );
    const fxSwatch = CLASS_FX_PALETTE[this.loadout.servantClass];
    const slashHex = isCounterStrike ? 0x38bdf8 : ps.overdriveTimer > 0 ? 0xfbbf24 : fxSwatch.primary;
    const slashSecondaryHex = isCounterStrike ? 0xe0f2fe : ps.overdriveTimer > 0 ? 0xfef9c3 : fxSwatch.core;
    if (isPrimarySplit) {
      this.playerRig.slashMat.uniforms.uOpacity.value = step.slash.opacity;
      this.playerRig.slashMat.uniforms.uProgress.value = 0;
      this.playerRig.slashMat.uniforms.uTime.value = this.elapsed;
      this.playerRig.slashMat.uniforms.uColor.value.setHex(slashHex);
      if (this.playerRig.slashMat.uniforms.uSecondaryColor) {
        this.playerRig.slashMat.uniforms.uSecondaryColor.value.setHex(slashSecondaryHex);
      }
      this.playerRig.slashCoreMat.color.setHex(slashSecondaryHex);
      this.playerRig.slashCoreMat.opacity = step.slash.opacity;
      this.playerRig.slashMesh.visible = true;
      const slashTiltX = step.slash.tilt?.[0] ?? 0;
      const slashTiltZ = step.slash.tilt?.[1] ?? 0;
      this.playerRig.slashMesh.rotation.set(slashTiltX, -Math.PI * 0.5 + step.slash.rot[0], slashTiltZ, 'YXZ');
    }

    const atkYaw = Math.atan2(ps.facing.x, ps.facing.z);
    const atkPos = this.playerRig.group.position;
    const clip = step.animClip;
    const casterLock = this.getCasterHardLockedTarget();
    if (isPrimarySplit && clip === 'saber_12') {
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x + ps.facing.x * 1.1,
        y: atkPos.y + 1.25,
        z: atkPos.z + ps.facing.z * 1.1,
        rotY: atkYaw - Math.PI * 0.5,
        tiltZ: -0.68,
        s0: 1.5,
        s1: 3.2,
        hex: fxSwatch.accent,
        secondaryHex: fxSwatch.core,
        life: 0.22,
        delaySec: 0.035,
      });
    } else if (isPrimarySplit && clip === 'saber_lunge_thrust') {
      this.spawnFx('ring', atkPos.x + ps.facing.x * 1.4, atkPos.z + ps.facing.z * 1.4, 0, 0.4, 2.3, fxSwatch.secondary, 0.24);
    } else if (isPrimarySplit && clip === 'Saber_Overhead_Slam') {
      const impX = atkPos.x + ps.facing.x * 2.0;
      const impZ = atkPos.z + ps.facing.z * 2.0;
      this.spawnFx('ring', impX, impZ, 0, 0.6, 3.8, fxSwatch.secondary, 0.34);
      this.spawnFxExt({
        kind: 'lightPillar',
        x: impX,
        z: impZ,
        s0: 1.2,
        s1: 4.2,
        width: 0.75,
        hex: fxSwatch.secondary,
        secondaryHex: fxSwatch.core,
        life: 0.3,
      });
    } else if (isPrimarySplit && clip === 'Archer_BackflipShot') {
      // Archer L3 backflip grants 120ms evade window
      ps.invulnTimer = Math.max(ps.invulnTimer, 0.12);
      this.spawnFx('ring', atkPos.x, atkPos.z, 0, 0.6, 2.6, fxSwatch.secondary, 0.28);
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x,
        y: atkPos.y + 1.3,
        z: atkPos.z,
        rotY: atkYaw,
        tiltZ: 0.24,
        s0: 1.2,
        s1: 2.5,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.26,
      });
    } else if (isPrimarySplit && clip === 'archer_piercing_shot') {
      this.spawnFx('ring', atkPos.x + ps.facing.x * 0.8, atkPos.z + ps.facing.z * 0.8, 0, 0.7, 3.4, fxSwatch.accent, 0.32);
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x + ps.facing.x * 1.1,
        y: atkPos.y + 1.35,
        z: atkPos.z + ps.facing.z * 1.1,
        rotY: atkYaw - Math.PI * 0.5,
        tiltZ: 0.08,
        s0: 1.6,
        s1: 3.8,
        hex: fxSwatch.secondary,
        secondaryHex: fxSwatch.core,
        life: 0.28,
      });
    } else if (clip === 'Lancer_TripleJab') {
      const latX = -ps.facing.z;
      const latZ = ps.facing.x;
      const f = splitIndex - 1;
      this.spawnFxExt({
        kind: 'beam',
        x: atkPos.x + latX * f * 0.38,
        y: atkPos.y + 1.15 + Math.abs(f) * 0.14,
        z: atkPos.z + latZ * f * 0.38,
        rotY: atkYaw,
        s0: 1.4,
        s1: 4.6,
        width: 0.42,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.2,
      });
    } else if (isPrimarySplit && clip === 'Lancer_HookPull') {
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x + ps.facing.x * 1.6,
        y: atkPos.y + 1.18,
        z: atkPos.z + ps.facing.z * 1.6,
        rotY: atkYaw - Math.PI * 0.5,
        tiltZ: -0.42,
        s0: 1.8,
        s1: 4.0,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.24,
      });
    } else if (isPrimarySplit && clip === 'lancer_13') {
      this.lancerVelocityStacks = Math.min(5, this.lancerVelocityStacks + 1);
      this.lancerVelocityTimer = 5.0;
      this.spawnFx('ring', atkPos.x + ps.facing.x * 1.5, atkPos.z + ps.facing.z * 1.5, 0, 0.45, 2.2, fxSwatch.secondary, 0.24);
    } else if (isPrimarySplit && clip === 'lancer_sweep_step') {
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x + ps.facing.x * 1.3,
        y: atkPos.y + 1.15,
        z: atkPos.z + ps.facing.z * 1.3,
        rotY: atkYaw - Math.PI * 0.5,
        tiltZ: 0.16,
        s0: 2.0,
        s1: 4.4,
        hex: fxSwatch.secondary,
        secondaryHex: fxSwatch.core,
        life: 0.26,
      });
    } else if (isPrimarySplit && clip === 'Lancer_SpiralPierce') {
      this.spawnFxExt({
        kind: 'beam',
        x: atkPos.x,
        y: atkPos.y + 1.2,
        z: atkPos.z,
        rotY: atkYaw,
        s0: 1.8,
        s1: 5.4,
        width: 0.95,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.28,
      });
      this.spawnFx('ring', atkPos.x + ps.facing.x * 2.2, atkPos.z + ps.facing.z * 2.2, 0, 0.4, 2.1, fxSwatch.secondary, 0.24);
    } else if (clip === 'rider_12') {
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x,
        y: atkPos.y + 1.15,
        z: atkPos.z,
        rotY: atkYaw - Math.PI * 0.5,
        tiltZ: splitIndex === 0 ? 0.24 : -0.34,
        s0: 1.8,
        s1: 4.1,
        hex: fxSwatch.secondary,
        secondaryHex: fxSwatch.core,
        life: 0.24,
      });
    } else if (isPrimarySplit && clip === 'Rider_LowSlide') {
      this.spawnFxExt({
        kind: 'beam',
        x: atkPos.x,
        y: atkPos.y + 0.35,
        z: atkPos.z,
        rotY: atkYaw,
        s0: 1.5,
        s1: 4.6,
        width: 1.4,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.26,
      });
    } else if (clip === 'Rider_PouchDetonate') {
      const impX = atkPos.x + ps.facing.x * 1.6;
      const impZ = atkPos.z + ps.facing.z * 1.6;
      this.spawnFx('ring', impX, impZ, 0, 0.45, isPrimarySplit ? 2.4 : 3.3, fxSwatch.secondary, 0.28);
      if (!isPrimarySplit) {
        this.spawnFxExt({ kind: 'dome', x: impX, z: impZ, s0: 0.6, s1: 2.3, hex: fxSwatch.primary, life: 0.28 });
      }
    } else if (isPrimarySplit && (clip === 'Caster_StaffPulse' || clip === 'caster_12')) {
      if (casterLock) {
        const lx = casterLock.group.position.x;
        const ly = casterLock.group.position.y;
        const lz = casterLock.group.position.z;
        this.spawnFxExt({ kind: 'rune', x: lx, z: lz, s0: 0.8, s1: Math.max(2.6, casterLock.radius * 2.8), hex: fxSwatch.secondary, life: 0.36, spinY: 3.0 });
        this.spawnFx('ring', lx, lz, 0, 0.5, Math.max(2.8, casterLock.radius * 2.9), fxSwatch.primary, 0.28);
        this.particles.burstImplode(lx, ly + 1.2, lz, 2.2, fxSwatch.secondary, 10, 0.24);
        this.sparkStreaks.burstImplode(lx, ly + 1.2, lz, 2.5, fxSwatch.core, 8, 0.24);
      } else {
        this.spawnFxExt({ kind: 'rune', x: atkPos.x, z: atkPos.z, s0: 0.8, s1: 3.1, hex: fxSwatch.secondary, life: 0.34, spinY: 2.8 });
        this.spawnFx('ring', atkPos.x, atkPos.z, 0, 0.6, 3.4, fxSwatch.primary, 0.28);
      }
    } else if (isPrimarySplit && clip === 'Caster_PillarDetonate') {
      const cx = casterLock ? casterLock.group.position.x : atkPos.x + ps.facing.x * 3.8;
      const cz = casterLock ? casterLock.group.position.z : atkPos.z + ps.facing.z * 3.8;
      const cy = casterLock ? casterLock.group.position.y : atkPos.y;
      const latX = -ps.facing.z * 1.25;
      const latZ = ps.facing.x * 1.25;
      this.spawnFxExt({ kind: 'rune', x: cx, z: cz, s0: 1.0, s1: 3.4, hex: fxSwatch.secondary, life: 0.45, spinY: 2.4 });
      this.spawnFxExt({ kind: 'crystalSpire', x: cx, z: cz, s0: 0.4, s1: 1.45, width: 1.15, hex: fxSwatch.secondary, secondaryHex: fxSwatch.core, life: 0.55 });
      this.spawnFxExt({ kind: 'crystalSpire', x: cx + latX, z: cz + latZ, rotY: 0.8, s0: 0.3, s1: 1.05, width: 0.88, hex: fxSwatch.primary, secondaryHex: fxSwatch.core, life: 0.5, delaySec: 0.04 });
      this.spawnFxExt({ kind: 'crystalSpire', x: cx - latX, z: cz - latZ, rotY: -0.7, s0: 0.3, s1: 1.05, width: 0.88, hex: fxSwatch.primary, secondaryHex: fxSwatch.core, life: 0.5, delaySec: 0.06 });
      if (casterLock) {
        this.particles.burstImplode(cx, cy + 1.3, cz, 2.8, fxSwatch.secondary, 18, 0.28);
        this.sparkStreaks.burstImplode(cx, cy + 1.3, cz, 3.0, fxSwatch.core, 12, 0.28);
      }
    } else if (clip === 'Assassin_Dagger_Cross' || clip === 'Assassin_ScissorFlurry') {
      const xDir = splitIndex % 2 === 0 ? -1 : 1;
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x + ps.facing.x * 1.0,
        y: atkPos.y + 1.22,
        z: atkPos.z + ps.facing.z * 1.0,
        rotY: atkYaw - Math.PI * 0.5,
        tiltZ: xDir * 0.72,
        s0: 1.4,
        s1: 2.9,
        hex: xDir > 0 ? fxSwatch.accent : fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.2,
      });
    } else if (isPrimarySplit && clip === 'assassin_pivot_jab') {
      // Shift player 45° laterally around target toward flank
      if (target) {
        const dx = atkPos.x - target.group.position.x;
        const dz = atkPos.z - target.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.2 && dist < 5.5) {
          const ang = Math.atan2(dx, dz) + Math.PI * 0.25;
          atkPos.x = target.group.position.x + Math.sin(ang) * dist;
          atkPos.z = target.group.position.z + Math.cos(ang) * dist;
          this.resolveCollisions(atkPos, PLAYER_RADIUS, false, false);
        }
      }
      this.spawnFx('ring', atkPos.x, atkPos.z, 0, 0.5, 2.5, fxSwatch.secondary, 0.22);
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x + ps.facing.x * 0.9,
        y: atkPos.y + 1.1,
        z: atkPos.z + ps.facing.z * 0.9,
        rotY: atkYaw + 0.78,
        tiltZ: 0.14,
        s0: 1.4,
        s1: 3.0,
        hex: fxSwatch.accent,
        secondaryHex: fxSwatch.core,
        life: 0.22,
      });
    } else if (clip === 'Assassin_Eviscerate') {
      this.spawnFx('ring', atkPos.x + ps.facing.x * 1.3, atkPos.z + ps.facing.z * 1.3, 0, 0.5, isPrimarySplit ? 2.6 : 3.4, fxSwatch.accent, 0.26);
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x,
        y: atkPos.y + (isPrimarySplit ? 0.85 : 0.55),
        z: atkPos.z,
        rotY: atkYaw,
        tiltZ: isPrimarySplit ? 0.36 : -0.36,
        s0: 1.7,
        s1: 3.7,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.24,
      });
    } else if (isPrimarySplit && clip === 'Berserker_Whirlwind') {
      this.spawnFx('ring', atkPos.x, atkPos.z, 0, 0.8, 3.8, fxSwatch.secondary, 0.32);
      this.spawnFxExt({
        kind: 'slashArc',
        x: atkPos.x,
        y: atkPos.y + 1.25,
        z: atkPos.z,
        rotY: atkYaw,
        tiltZ: 0.1,
        s0: 2.0,
        s1: 4.4,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.core,
        life: 0.3,
      });
    } else if (clip === 'Berserker_Earthshatter') {
      const impX = atkPos.x + ps.facing.x * 2.2;
      const impZ = atkPos.z + ps.facing.z * 2.2;
      const latX = -ps.facing.z * 1.2;
      const latZ = ps.facing.x * 1.2;
      this.spawnFx('ring', impX, impZ, 0, 0.7, isPrimarySplit ? 3.8 : 4.8, fxSwatch.secondary, 0.34);
      if (isPrimarySplit) {
        this.spawnFxExt({ kind: 'magmaSpike', x: impX, z: impZ, s0: 0.4, s1: 1.35, width: 1.2, hex: fxSwatch.secondary, secondaryHex: fxSwatch.core, life: 0.52 });
      } else {
        this.spawnFxExt({ kind: 'magmaSpike', x: impX + latX, z: impZ + latZ, rotY: 1.1, s0: 0.3, s1: 0.95, width: 0.9, hex: fxSwatch.accent, secondaryHex: fxSwatch.core, life: 0.46 });
        this.spawnFxExt({ kind: 'magmaSpike', x: impX - latX, z: impZ - latZ, rotY: -0.9, s0: 0.3, s1: 0.95, width: 0.9, hex: fxSwatch.accent, secondaryHex: fxSwatch.core, life: 0.46 });
      }
    }

    const atkSlot: TalentSlot = isCounterStrike ? 'parry' : 'normal';
    const el: ElementType | null = this.getSkillElement(atkSlot);
    this.anemoCastStamGained = 0;
    if (isPrimarySplit && (step.isFinisher || isCounterStrike)) {
      this.tryTriggerHydroGemHeal(atkSlot, atkSlot === 'normal');
    }
    const atkVis = el ? ELEMENTS[el] : PLAIN_ELEMENT_VISUAL;
    if (step.isFinisher || isCounterStrike) {
      this.sound.playFinisher(el ?? undefined);
      if (casterLock) {
        const lx = casterLock.group.position.x;
        const ly = casterLock.group.position.y + 1.25;
        const lz = casterLock.group.position.z;
        const focusRad = Math.max(2.6, casterLock.radius * 2.5);
        this.particles.burstImplode(lx, ly, lz, focusRad, slashHex, 18, 0.28, 0.54);
        this.sparkStreaks.burstImplode(lx, ly, lz, focusRad + 0.3, fxSwatch.secondary, 12, 0.28);
      } else {
        this.particles.burst(
          this.playerRig.group.position.x,
          0.4,
          this.playerRig.group.position.z,
          slashHex,
          18,
          8.5
        );
        this.sparkStreaks.burstCone(
          this.playerRig.group.position.x + ps.facing.x * 1.1,
          this.playerRig.group.position.y + 1.2,
          this.playerRig.group.position.z + ps.facing.z * 1.1,
          ps.facing.x,
          ps.facing.z,
          1.1,
          fxSwatch.secondary,
          12,
          17,
          0.28,
          -8
        );
      }
      this.cameraController.addZoomPunch(FINISHER_ZOOM_PUNCH);
    } else {
      this.sound.playSlash(stepIndex, el ?? undefined);
      if (casterLock) {
        const lx = casterLock.group.position.x;
        const ly = casterLock.group.position.y + 1.2;
        const lz = casterLock.group.position.z;
        this.sparkStreaks.burstImplode(lx, ly, lz, Math.max(2.0, casterLock.radius * 2.1), fxSwatch.secondary, 5, 0.2);
      } else {
        this.sparkStreaks.burstCone(
          this.playerRig.group.position.x + ps.facing.x * 0.9,
          this.playerRig.group.position.y + 1.15,
          this.playerRig.group.position.z + ps.facing.z * 0.9,
          ps.facing.x,
          ps.facing.z,
          0.85,
          fxSwatch.secondary,
          5,
          14,
          0.2,
          -6
        );
      }
    }

    const cls = CLASSES[this.loadout.servantClass];
    const potency = (cls.elementPotency ?? 1) + (this.mods.elementPotencyBonus ?? 0);
    const range = ATTACK_RANGE * this.mods.range * step.range * (isCounterStrike ? 1.25 : 1);
    const arcCos = step.arcCos ?? cls.arcCos ?? ATTACK_ARC_COS;
    const counterMult = isCounterStrike ? 1.6 + this.fountainBonuses.perfectDodgeRank * 0.35 : 1.0;
    const classRes = computeClassDamageMultiplier(this.loadout.servantClass, this.classResource, {
      distanceToTarget: target ? target.group.position.distanceTo(this.playerRig.group.position) : 4,
      playerHpRatio: ps.hp / Math.max(1, ps.maxHp),
      targetHpRatio: target ? target.hp / Math.max(1, target.maxHp) : 1,
      isMoving: this.moveDir.lengthSq() > 0.1,
    });

    const saberAtkBonus = this.loadout.servantClass === 'saber' && this.saberDefAtkBuffTimer > 0 ? this.saberDefAtkBonus : 0;
    const effectiveAtk = this.stats.atk + saberAtkBonus;
    const baseMult =
      (effectiveAtk / ATTACK_BASE_DAMAGE) *
      (el ? 1 + this.stats.elemDmg : 1) *
      (this.rageTimer > 0 ? 1.5 : 1) *
      splitDmgRatio *
      counterMult *
      classRes.multiplier *
      this.getTalentDmg(atkSlot) *
      0.9;
    const dmgBase = ATTACK_BASE_DAMAGE * baseMult;

    // Spawn Projectiles for ranged classes or wave attacks
    if (isPrimarySplit && step.spawnProjectile) {
      const count = step.projectileCount ?? 1;
      const spread = step.projectileSpread ?? 0;
      const baseAngle = Math.atan2(ps.facing.x, ps.facing.z);
      const projDmg = dmgBase * (step.isFinisher ? 1.4 : 1.0);
      const pKind: 'arrow' | 'orb' | 'wave' =
        step.spawnProjectile === 'magic_orb' || step.spawnProjectile === 'nova'
          ? 'orb'
          : step.spawnProjectile === 'pierce_wave' || step.spawnProjectile === 'earth_crack'
          ? 'wave'
          : 'arrow';
      const projSpeed =
        pKind === 'arrow'
          ? step.id === 'archer_l4'
            ? 34
            : 32
          : pKind === 'wave'
          ? this.loadout.servantClass === 'berserker'
            ? 12
            : 14
          : 15;
      const projHex = el ? ELEMENTS[el].hex : PLAIN_ELEMENT_VISUAL.hex;

      const isCasterProj = this.loadout.servantClass === 'caster';
      const casterAssigned = this.casterAssignedTargetScratch;
      let existingCasterOrbs = 0;
      if (isCasterProj) {
        for (let k = 0; k < this.projectiles.length; k++) {
          const ep = this.projectiles[k];
          if (!ep.fromEnemy && ep.kind === 'orb') existingCasterOrbs++;
        }
        if (casterLock) {
          casterAssigned.length = count;
          for (let i = 0; i < count; i++) casterAssigned[i] = casterLock;
        } else {
          this.pickCasterDistributedTargets(count, casterAssigned);
        }
      }
      const centerIdx = Math.floor((count - 1) / 2);
      const multiCasterOnField = isCasterProj && (count > 1 || existingCasterOrbs > 0);

      for (let i = 0; i < count; i++) {
        const offset = count > 1 ? (i - (count - 1) / 2) * spread : 0;
        const angle = baseAngle + offset;
        let dirX = Math.sin(angle);
        let dirZ = Math.cos(angle);
        let targetZombieId = -1;

        let missileFanSign = 0;
        let missileFanMag = 0;
        if (isCasterProj) {
          if (count === 1) {
            this.casterMissileToggle *= -1;
            missileFanSign = this.casterMissileToggle;
            missileFanMag = 0.78;
          } else {
            const norm = (i - (count - 1) / 2) / Math.max(1, (count - 1) / 2);
            missileFanSign = norm === 0 ? ((i % 2 === 0 ? 1 : -1) * 0.4) : Math.sign(norm);
            missileFanMag = Math.max(0.36, Math.abs(norm));
          }

          const orbTarget = casterAssigned[i] ?? null;
          if (orbTarget) {
            targetZombieId = orbTarget.id;
            const tdx = orbTarget.group.position.x - this.playerRig.group.position.x;
            const tdz = orbTarget.group.position.z - this.playerRig.group.position.z;
            const tDist = Math.hypot(tdx, tdz);
            if (tDist > 0.05) {
              // Flare outward aggressively on launch so missiles swoop back in like homing ordnance
              const flareRad = missileFanSign * (0.58 + missileFanMag * 0.56);
              const aimAngle = Math.atan2(tdx, tdz) + flareRad;
              dirX = Math.sin(aimAngle);
              dirZ = Math.cos(aimAngle);
            }
          } else if (this.activeZone === 'pvp_arena' && this.pvpOpponentUid) {
            const oppPos = this.remotePlayers?.getAvatarPosition(this.pvpOpponentUid);
            if (oppPos) {
              const tdx = oppPos.x - this.playerRig.group.position.x;
              const tdz = oppPos.z - this.playerRig.group.position.z;
              const tDist = Math.hypot(tdx, tdz);
              if (tDist > 0.05) {
                const flareRad = missileFanSign * (0.58 + missileFanMag * 0.56);
                const aimAngle = Math.atan2(tdx, tdz) + flareRad;
                dirX = Math.sin(aimAngle);
                dirZ = Math.cos(aimAngle);
              }
            }
          } else {
            const flareRad = missileFanSign * (0.45 + missileFanMag * 0.45);
            const aimAngle = baseAngle + flareRad;
            dirX = Math.sin(aimAngle);
            dirZ = Math.cos(aimAngle);
          }
        }

        let casterBaseSpd = 8.5;
        let casterMaxSpd = casterLock ? 28 : 26;
        if (isCasterProj && multiCasterOnField) {
          const slotIdx = (existingCasterOrbs + i) % 5;
          const speedFactors = [0.72, 1.24, 0.88, 1.12, 0.96];
          const factor = speedFactors[slotIdx] + (Math.random() - 0.5) * 0.18;
          casterBaseSpd = Math.max(5.8, Math.min(12.2, 8.5 * factor));
          casterMaxSpd = Math.max(17.5, Math.min(34.5, (casterLock ? 28 : 26) * factor));
        }

        const spawnY = isCasterProj ? 1.78 : 1.5;
        const launchSpd = isCasterProj ? casterBaseSpd : projSpeed;
        const proj = this.entityPools.acquireProjectile(
          this.playerRig.group.position.x + dirX * 0.9,
          spawnY,
          this.playerRig.group.position.z + dirZ * 0.9,
          dirX,
          dirZ,
          launchSpd,
          projDmg,
          pKind,
          projHex
        );
        proj.element = el;
        proj.originSlot = atkSlot;
        if (isCasterProj) {
          proj.group.scale.setScalar(0.56);
          proj.radius = 0.46;
          proj.autoTarget = true;
          proj.targetZombieId = targetZombieId;
          proj.homingRate = casterLock ? 20 : 17;
          proj.life = 2.6;
          proj.maxLife = 2.6;
          proj.age = 0;
          proj.baseSpeed = casterBaseSpd;
          proj.maxSpeed = casterMaxSpd;
          proj.launchVy = 4.2 + missileFanMag * 2.4 + (Math.random() - 0.5) * 0.7;
          proj.missileCurve = missileFanSign * (0.55 + missileFanMag * 0.45);
          this.particles.spawnMote(
            proj.x,
            proj.y,
            proj.z,
            dirX * 3.5,
            proj.launchVy * 0.5,
            dirZ * 3.5,
            projHex,
            0.3,
            0.16
          );
        } else if (pKind === 'arrow' && i === centerIdx && target) {
          proj.autoTarget = true;
          proj.targetZombieId = target.id;
          proj.homingRate = 7;
        }
        this.projectiles.push(proj);
      }
      if (isCasterProj) {
        casterAssigned.length = 0;
      }
    }

    // Finisher Shockwave perk / Berserker slam in 360 degrees
    if (isPrimarySplit && (step.isFinisher || isCounterStrike) && this.loadout.servantClass === 'berserker') {
      const shockRange = 4.8;
      for (let i = this.zombies.length - 1; i >= 0; i--) {
        const z = this.zombies[i];
        const dx = z.group.position.x - this.playerRig.group.position.x;
        const dz = z.group.position.z - this.playerRig.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= shockRange) {
          const sDmg = this.applyDamageAndStagger(
            z,
            dmgBase * 0.65,
            34,
            dist > 0.05 ? dx / dist : 0,
            dist > 0.05 ? dz / dist : 1,
            1.4,
            false
          );
          this.particles.burst(z.group.position.x, 1.4, z.group.position.z, atkVis.hex, 6, 6);
          this.emitFloatText(z.group.position.x, 3.2, z.group.position.z, `SHOCK -${sDmg}`, el ? '#fde047' : '#e2e8f0', 0.9);
          if (z.hp <= 0) this.killZombie(z, i);
        }
      }
    }

    let hitCount = 0;
    let killCount = 0;
    let critCount = 0;
    let poiseBreakCount = 0;
    const poiseMult = (1 + this.fountainBonuses.poiseBreakerRank * 0.2) * this.getTalentPoise(atkSlot);

    const zTotal = this.zombies.length;
    const zCount = Math.min(zTotal, wasmKernels.maxZombies);
    const { zX, zZ, zRad, cHitIdx, cHitDirX, cHitDirZ } = wasmKernels;
    for (let i = 0; i < zCount; i++) {
      const z = this.zombies[i];
      zX[i] = z.group.position.x;
      zZ[i] = z.group.position.z;
      zRad[i] = z.radius;
    }
    const arcHits = wasmKernels.evaluateMeleeArcHits(
      zCount,
      this.playerRig.group.position.x,
      this.playerRig.group.position.z,
      ps.facing.x,
      ps.facing.z,
      range,
      arcCos
    );
    this.meleeHitBuf.length = arcHits;
    for (let h = 0; h < arcHits; h++) {
      this.meleeHitBuf[h] = this.zombies[cHitIdx[h]];
    }

    for (let h = 0; h < arcHits; h++) {
      const z = this.meleeHitBuf[h];
      if (!z || z.hp <= 0) continue;
      const origIdx = cHitIdx[h];
      _dirVec.set(cHitDirX[h], 0, cHitDirZ[h]);

      hitCount++;
      const zSt = this.statuses.get(z) ?? { burn: 0, slow: 0, baseSpeed: z.baseSpeed };
      this.statuses.set(z, zSt);

      // Assassin — Shadow Mark: rear hits apply 1 Mark; at 3 Marks next hit consumes all for guaranteed CRIT (+60% ATK) + 12 Energy
      let shadowMarkDetonated = false;
      if (this.loadout.servantClass === 'assassin') {
        const tFwdX = Math.sin(z.group.rotation.y);
        const tFwdZ = Math.cos(z.group.rotation.y);
        const dotRear = tFwdX * _dirVec.x + tFwdZ * _dirVec.z;
        if ((zSt.shadowMarks ?? 0) >= 3) {
          shadowMarkDetonated = true;
          zSt.shadowMarks = 0;
          this.gainEnergy(12);
          this.emitFloatText(z.group.position.x, 4.1, z.group.position.z, 'SHADOW MARK!', '#c084fc', 1.25);
        } else if (dotRear > 0.2) {
          zSt.shadowMarks = (zSt.shadowMarks ?? 0) + 1;
        }
      }

      const critChance = isCounterStrike || shadowMarkDetonated ? 1 : Math.min(1, this.stats.critRate);
      const crit = critChance > 0 && Math.random() < critChance;
      if (crit) critCount++;
      const critMult = 1 + this.stats.critDmg;
      const markBonusMult = shadowMarkDetonated ? 1.6 : 1.0;
      const rawDmg = dmgBase * markBonusMult * (crit ? critMult : 1);

      // Berserker — Unstoppable Mass: taking DMG during swing adds +35% Poise DMG
      const berserkPoiseBonus =
        this.loadout.servantClass === 'berserker' && this.berserkerHitDuringSwing ? 1.35 : 1.0;
      const staggerHit =
        resolveAttackStepPoiseDamage(step, {
          servantClass: this.loadout.servantClass,
          isCounter: isCounterStrike,
          poiseBreakerMult: poiseMult,
        }) * berserkPoiseBonus;
      const kbForce = 1.15 * (el === 'anemo' ? 1 + 0.8 * potency : 1) * (step.isFinisher || isCounterStrike ? 1.55 : 1);
      const wasStaggered = z.state === 'staggered';
      const atkGem = this.getSlotGemSpec(atkSlot);
      this.activeGemDefIgnore = atkGem?.element === 'geo' ? atkGem.geoDefIgnore : 0;
      const dmg = this.applyDamageAndStagger(z, rawDmg, staggerHit, _dirVec.x, _dirVec.z, kbForce, false);
      this.activeGemDefIgnore = 0;
      this.applyGemEffectsOnHit(atkSlot, z, dmg, _dirVec.x, _dirVec.z);
      if (!wasStaggered && z.state === 'staggered') {
        poiseBreakCount++;
      }

      // Lancer L2 — Hook Pull inward 1.2m
      if (clip === 'Lancer_HookPull' && z.hp > 0) {
        const pullX = atkPos.x - z.group.position.x;
        const pullZ = atkPos.z - z.group.position.z;
        const pullDist = Math.hypot(pullX, pullZ);
        if (pullDist > 0.6) {
          const stepPull = Math.min(1.2, pullDist - 0.5);
          z.group.position.x += (pullX / pullDist) * stepPull;
          z.group.position.z += (pullZ / pullDist) * stepPull;
          this.resolveCollisions(z.group.position, z.radius, true);
        }
      }

      if (
        el !== null &&
        (step.elementalAction === 'detonate' || step.elementalAction === 'prime_and_detonate') &&
        zSt.primedTimer &&
        zSt.primedTimer > 0 &&
        zSt.primedElement
      ) {
        const detHex = ELEMENTS[zSt.primedElement].hex;
        const detMult = z.state === 'staggered' ? 1.25 : 1.0;
        // Caster — Prismatic Lock: hard-lock adds +12% Detonation DMG per active orb (up to +48%)
        let prismaticAmp = 1.0;
        if (this.loadout.servantClass === 'caster' && casterLock) {
          let activeOrbs = 0;
          for (let oi = 0; oi < this.projectiles.length; oi++) {
            const pr = this.projectiles[oi];
            if (!pr.fromEnemy && pr.kind === 'orb') activeOrbs++;
          }
          prismaticAmp = 1 + Math.min(4, activeOrbs) * 0.12;
        }
        const reactionResult = resolveElementalReaction(zSt.primedElement, el);
        const reactionMult = reactionResult ? reactionResult.multiplier : 1.0;
        const detDmg = Math.max(
          1,
          Math.round(dmgBase * 0.48 * potency * detMult * prismaticAmp * reactionMult - ENEMY_FLAT_DEFENSE)
        );
        z.hp -= detDmg;
        zSt.primedTimer = 0;
        zSt.primedElement = undefined;
        this.particles.burst(z.group.position.x, 1.8, z.group.position.z, detHex, 16, 9.5);
        if (reactionResult) {
          let chainTarget: typeof z | null = null;
          let bestDistSq = 56.25;
          for (let k = 0; k < this.zombies.length; k++) {
            const other = this.zombies[k];
            if (other !== z && other.hp > 0) {
              const cdx = other.group.position.x - z.group.position.x;
              const cdz = other.group.position.z - z.group.position.z;
              const cDistSq = cdx * cdx + cdz * cdz;
              if (cDistSq < bestDistSq) {
                bestDistSq = cDistSq;
                chainTarget = other;
              }
            }
          }
          this.fxPool.spawnElementalReactionVfx(
            reactionResult.reaction,
            z.group.position.x,
            z.group.position.y + 1.2,
            z.group.position.z,
            this.particles,
            this.sparkStreaks,
            chainTarget?.group.position.x,
            chainTarget?.group.position.z
          );
        } else {
          this.spawnFx('impactRing', z.group.position.x, z.group.position.z, 0, 0.4, 2.2, detHex, 0.26);
        }
        const label = reactionResult ? `${reactionResult.reaction.toUpperCase()} -${detDmg}` : `DETONATE -${detDmg}`;
        this.emitFloatText(z.group.position.x, 3.8, z.group.position.z, label, ELEMENTS[el].color, reactionResult ? 1.3 : 1.15);
        if (reactionResult) {
          this.triggerHitStop(
            computeHitStopSec({
              isCrit: true,
              isFinisher: reactionResult.multiplier >= 1.5,
              stepWeight: 1.35,
            })
          );
          this.cameraController.addDirectionalPunch(_dirVec.x, _dirVec.z, 0.48);
          this.addTrauma(0.32);
        }
      }
      if (el !== null && (step.elementalAction === 'prime' || step.elementalAction === 'prime_and_detonate')) {
        zSt.primedElement = el;
        zSt.primedTimer = 6.0;
      }

      if (el !== null) {
        this.applyElementOnHit(z, el, potency, dmgBase, ps);
      }
      const hitHex = crit ? 0xfef08a : atkVis.hex;
      this.particles.burst(
        z.group.position.x,
        1.5,
        z.group.position.z,
        hitHex,
        crit ? 14 : 9,
        crit ? 8.5 : 6.8
      );
      this.sparkStreaks.burstCone(
        z.group.position.x,
        1.45,
        z.group.position.z,
        _dirVec.x,
        _dirVec.z,
        1.05,
        crit ? 0xfef08a : hitHex,
        crit ? 10 : 6,
        crit ? 18 : 14,
        0.24,
        -10
      );
      if (crit || isCounterStrike) {
        this.spawnFx('impactRing', z.group.position.x, z.group.position.z, 0, 0.35, 1.95, crit ? 0xfbbf24 : 0x38bdf8, 0.24);
      }
      this.emitFloatText(
        z.group.position.x,
        z.kind === 'boss' ? 4.4 : 3.1,
        z.group.position.z,
        `${crit ? 'CRIT ' : ''}-${dmg}`,
        isCounterStrike ? '#38bdf8' : crit ? '#f97316' : ps.overdriveTimer > 0 ? '#fde047' : '#facc15',
        crit || isCounterStrike ? 1.2 : 1.0
      );

      if (z.hp <= 0) {
        killCount++;
        this.killZombie(z, this.zombies[origIdx] === z ? origIdx : -1);
      }
    }
    this.meleeHitBuf.length = 0;

    if (hitCount > 0) {
      if (ps.combo > 0) ps.comboTimer = Math.max(ps.comboTimer, 3.6);
      const splitEnergy = (step.energyGain ?? 4) / state.splitCount;
      this.gainSlotEnergy(
        splitEnergy + Math.min(2, hitCount - 1) * 1.5 + (isPrimarySplit && isCounterStrike ? 12 : 0),
        atkSlot
      );
      this.sound.playHit(killCount > 0 || step.isFinisher, critCount > 0, ps.combo, el ?? undefined);
      this.playerRig.group.scale.set(1.16, 0.86, 1.16);
      const hitStopSec = resolveAttackStepHitStopSec(step, {
        isKill: killCount > 0,
        isCrit: critCount > 0,
        isCounter: isCounterStrike,
        isPoiseBreak: poiseBreakCount > 0,
        hitCount,
      });
      this.triggerHitStop(hitStopSec);
      if (killCount > 0) {
        this.addTrauma(step.isFinisher || isCounterStrike ? 0.56 : 0.38);
        this.cameraController.addZoomPunch(killCount >= 2 ? 0.095 : 0.055);
      } else {
        this.addTrauma(step.isFinisher || isCounterStrike ? 0.36 : critCount > 0 ? 0.26 : 0.18);
        if (critCount > 0) this.cameraController.addZoomPunch(0.045);
      }

      this.syncHud(true);
    } else {
      this.addTrauma(step.isFinisher ? 0.18 : 0.06);
      this.syncHud(true);
    }
  }

  private applyDamageAndStagger(
    z: ZombieEntity,
    rawDmg: number,
    staggerAmount: number,
    kbDirX: number,
    kbDirZ: number,
    kbForce: number,
    triggerBreakHitStop = true
  ): number {
    const curStateCode =
      z.state === 'chase'
        ? ZSTATE_CHASE
        : z.state === 'windup'
        ? ZSTATE_WINDUP
        : z.state === 'charge'
        ? ZSTATE_CHARGE
        : z.state === 'recovery'
        ? ZSTATE_RECOVERY
        : z.state === 'staggered'
        ? ZSTATE_STAGGERED
        : ZSTATE_WANDER;
    const isHeavyArmored = z.kind === 'husk' || z.kind === 'boss' ? 1 : 0;
    const isStaggered = z.state === 'staggered';
    const lancerShred =
      this.loadout.servantClass === 'lancer' ? Math.min(0.3, this.lancerVelocityStacks * 0.06) : 0;
    const totalDefIgnore = Math.min(
      1,
      Math.max(lancerShred, this.activeSkillDefIgnore) + this.activeGemDefIgnore
    );
    const effectiveRawDmg =
      totalDefIgnore > 0
        ? rawDmg +
          (ENEMY_FLAT_DEFENSE * totalDefIgnore) / (isStaggered ? 1.35 : 1) +
          (isHeavyArmored ? rawDmg * this.activeGemDefIgnore * 0.2 : 0)
        : rawDmg;

    const dmg = wasmKernels.computeDamageAndStagger(
      effectiveRawDmg,
      0,
      kbDirX,
      kbDirZ,
      kbForce,
      curStateCode,
      z.hp,
      z.stagger,
      z.maxStagger,
      isHeavyArmored
    );

    z.hp = wasmKernels.cScratchF[0];
    z.hitFlash = 0.14;
    z.hitRecoilTimer = 0.16;
    z.hitRecoilDir = Math.random() < 0.5 ? -1 : 1;
    z.group.scale.set(z.baseScale * 1.18, z.baseScale * 0.84, z.baseScale * 1.18);

    if (z.hp > 0) {
      const hurtDist = Math.hypot(
        z.group.position.x - this.playerRig.group.position.x,
        z.group.position.z - this.playerRig.group.position.z
      );
      this.sound.playMonsterSound(z.kind, 'hurt', hurtDist);
    }

    if (z.hp > 0 && staggerAmount > 0) {
      const poiseRes = applyEntityPoiseHit(z, staggerAmount);
      if (poiseRes.poiseBroken) {
        if (triggerBreakHitStop && poiseRes.hitStopSec > 0) {
          this.triggerHitStop(poiseRes.hitStopSec);
        }
        this.emitFloatText(
          z.group.position.x,
          z.kind === 'boss' ? 4.9 : 3.6,
          z.group.position.z,
          'POISE BROKEN!',
          '#fde047',
          1.25
        );
        this.particles.burst(z.group.position.x, 1.8, z.group.position.z, 0xfacc15, 14, 8);
        this.spawnFx('impactRing', z.group.position.x, z.group.position.z, 0, 0.45, 2.6, 0xfacc15, 0.28);
      }
    }

    const kbMag = wasmKernels.cScratchF[4];
    if (kbMag > 0.02) {
      z.group.position.x += wasmKernels.cScratchF[2];
      z.group.position.z += wasmKernels.cScratchF[3];
      this.resolveCollisions(z.group.position, z.radius, true);
    }

    return dmg;
  }

  private killZombie(z: ZombieEntity, knownIdx = -1, grantsSigil = false): void {
    const ps = this.playerState;
    const idx = knownIdx >= 0 ? knownIdx : this.zombies.indexOf(z);
    if (idx < 0) return;

    if (this.hardLockedTargetId === z.id) this.hardLockedTargetId = null;
    if (this.lockedTargetId === z.id) this.lockedTargetId = null;

    const isBoss = z.kind === 'boss';
    const isElite = Boolean(z.eliteElement);
    const zx = z.group.position.x;
    const zz = z.group.position.z;

    const zColor = isBoss
      ? 0xff0055
      : z.kind === 'bloat'
      ? 0x84cc16
      : z.kind === 'shrieker'
      ? 0xa855f7
      : z.kind === 'stalker'
      ? 0xf59e0b
      : z.kind === 'husk'
      ? 0xd6c7a1
      : 0x65a30d;
    this.particles.burst(zx, isBoss ? 2.4 : 1.4, zz, zColor, isBoss ? 48 : 16, isBoss ? 14 : 9);
    this.emitFloatText(
      zx,
      isBoss ? 5.2 : 3.8,
      zz,
      isBoss ? 'BOSS VANQUISHED!' : isElite ? 'ELITE KO!' : 'KO!',
      isBoss ? '#fbbf24' : '#4ade80',
      isBoss ? 1.5 : 1.15
    );

    // Pustule Bloat toxic rupture on death: blasts nearby zombies & leaves a corrosive bile pool
    if (z.kind === 'bloat') {
      this.spawnFx('ring', zx, zz, 0, 0.8, 4.2, 0x84cc16, 0.45);
      this.particles.burst(zx, 1.3, zz, 0x84cc16, 22, 10);
      this.addTrauma(0.36);
      if (this.bilePools.length < 6) {
        const pool = this.entityPools.acquireBilePool(zx, getGroundElevation(zx, zz), zz, z.damage);
        this.bilePools.push(pool);
      }
      const dPlayer = Math.hypot(this.playerRig.group.position.x - zx, this.playerRig.group.position.z - zz);
      if (dPlayer <= 3.6 && ps.invulnTimer <= 0) {
        this.damagePlayer(Math.round(z.damage * 0.85));
      }
      for (let k = 0; k < this.zombies.length; k++) {
        const oz = this.zombies[k];
        if (oz === z || oz.hp <= 0) continue;
        const dx = oz.group.position.x - zx;
        const dz = oz.group.position.z - zz;
        const dSq = fastDistSq2D(dx, dz);
        if (dSq > 0.0025 && dSq < 20.25) {
          const d = Math.sqrt(dSq);
          this.applyDamageAndStagger(oz, 24, 30, dx / d, dz / d, 1.8);
          this.emitFloatText(oz.group.position.x, 3.2, oz.group.position.z, 'BILE -24', '#a3e635', 0.95);
        }
      }
    }

    this.zombies.splice(idx, 1);
    this.statuses.delete(z);
    this.entityPools.releaseZombie(z);

    const prevRank = this.getComboTier(ps.combo);
    ps.kills++;
    ps.combo++;
    ps.comboTimer = 3.8;
    const comboTier = this.getComboTier(ps.combo);
    ps.score += Math.round(z.scoreValue * comboTier.mult);

    this.spawnFx('ring', zx, zz, 0, 0.45, isBoss ? 6.2 : 2.35, zColor, isBoss ? 0.48 : 0.28);
    if (isBoss || isElite) {
      this.sparkStreaks.burstRadial(zx, isBoss ? 2.2 : 1.4, zz, zColor, isBoss ? 28 : 14, isBoss ? 19 : 14, 0.42, -10);
      this.fxPool.spawnExt({
        kind: 'dome',
        x: zx,
        z: zz,
        s0: 0.7,
        s1: isBoss ? 5.6 : 2.8,
        hex: zColor,
        life: isBoss ? 0.52 : 0.32,
      });
    }
    const deathDist = Math.hypot(
      zx - this.playerRig.group.position.x,
      zz - this.playerRig.group.position.z
    );
    this.sound.playMonsterSound(z.kind, 'death', deathDist);
    this.sound.playKill(ps.combo);
    if (comboTier.index > prevRank.index) {
      this.sound.playRankUp(comboTier.index);
    }
    this.syncMusicState();

    if (isBoss) {
      this.addTrauma(0.85);
      this.cameraController.addZoomPunch(0.14);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        const orb = this.entityPools.acquireExpOrb(zx + Math.cos(a) * 1.4, zz + Math.sin(a) * 1.4, 36);
        this.expOrbs.push(orb);
      }
    } else {
      const expVal =
        z.kind === 'husk' ? 34 : z.kind === 'bloat' || z.kind === 'shrieker' ? 24 : z.kind === 'stalker' ? 18 : 12;
      const dropVal = Math.round(expVal * (isElite ? 1.5 : 1));
      if (this.expOrbs.length < 24) {
        const orb = this.entityPools.acquireExpOrb(zx, zz, dropVal);
        this.expOrbs.push(orb);
      } else {
        let nearestOrb: ExpOrbEntity | null = null;
        let nearestDistSq = Infinity;
        for (let k = 0; k < this.expOrbs.length; k++) {
          const o = this.expOrbs[k];
          const d2 = fastDistSq2D(o.x - zx, o.z - zz);
          if (d2 < nearestDistSq) {
            nearestDistSq = d2;
            nearestOrb = o;
          }
        }
        if (nearestOrb) {
          nearestOrb.value += dropVal;
        } else {
          const orb = this.entityPools.acquireExpOrb(zx, zz, dropVal);
          this.expOrbs.push(orb);
        }
      }
    }

    this.callbacks.onKill?.({ isBoss, isElite, x: zx, z: zz });
    if (grantsSigil) {
      this.gainSigil(1);
    }
    const cls = CLASSES[this.loadout.servantClass];
    const healOnKill = ((cls.killHeal ?? 0) + (this.mods.killHealBonus ?? 0)) * this.stats.healingMult;
    if (healOnKill > 0) ps.hp = Math.min(ps.maxHp, ps.hp + healOnKill);
  }

  private applyElementOnHit(
    z: ZombieEntity,
    el: ElementType,
    potency: number,
    dmgBase: number,
    ps: { hp: number; maxHp: number },
    grantsSigil = false
  ): void {
    const st = this.statuses.get(z) ?? { burn: 0, slow: 0, baseSpeed: z.speed };
    this.statuses.set(z, st);
    const color = ELEMENTS[el].hex;
    if (el === 'pyro') st.burn = 3 * potency;
    else if (el === 'cryo') {
      st.slow = 2 * potency;
      z.speed = st.baseSpeed * Math.max(0.3, 1 - 0.4 * potency);
    } else if (el === 'hydro') ps.hp = Math.min(ps.maxHp, ps.hp + 1 * potency);
    else if (el === 'electro') {
      const zCount = Math.min(this.zombies.length, wasmKernels.maxZombies);
      const { zX, zZ, zHp } = wasmKernels;
      let srcIdx = -1;
      for (let i = 0; i < zCount; i++) {
        const o = this.zombies[i];
        if (o === z) srcIdx = i;
        zX[i] = o.group.position.x;
        zZ[i] = o.group.position.z;
        zHp[i] = o.hp;
      }
      const bestIdx = wasmKernels.findNearestChainTarget(
        zCount,
        srcIdx,
        z.group.position.x,
        z.group.position.z,
        49 // 7m^2
      );
      if (bestIdx >= 0) {
        const best = this.zombies[bestIdx];
        const cd = Math.max(1, Math.round(dmgBase * 0.35 * potency - ENEMY_FLAT_DEFENSE));
        best.hp -= cd;
        best.hitFlash = 0.1;
        this.particles.burst(best.group.position.x, 1.6, best.group.position.z, color, 6, 6);
        this.emitFloatText(best.group.position.x, 3.1, best.group.position.z, `-${cd}`, '#c4b5fd');
        if (best.hp <= 0) this.killZombie(best, bestIdx, grantsSigil);
      }
    }
    if (el !== 'electro') this.particles.burst(z.group.position.x, 1.6, z.group.position.z, color, 5, 5);
  }

  private tickStatuses(dt: number): void {
    for (const [z, st] of this.statuses) {
      if (z.hp <= 0 || !z.group.visible) {
        this.statuses.delete(z);
        continue;
      }
      if (st.burn > 0) {
        st.burn -= dt;
        z.hp -= 6 * (CLASSES[this.loadout.servantClass].elementPotency ?? 1) * dt;
        z.hitFlash = Math.max(z.hitFlash, 0.04);
        if (z.hp <= 0) {
          this.killZombie(z);
          continue;
        }
      }
      if (st.slow > 0) {
        st.slow -= dt;
        if (st.slow <= 0) z.speed = st.baseSpeed;
      }
      if (st.primedTimer && st.primedTimer > 0) {
        st.primedTimer -= dt;
        if (st.primedTimer <= 0) st.primedElement = undefined;
      }
      if (st.burn <= 0 && st.slow <= 0 && (st.primedTimer ?? 0) <= 0) this.statuses.delete(z);
    }
  }

  // ---- Skills, Burst gauge & FX ----
  private gainEnergy(amount: number): void {
    this.energy = Math.min(100, this.energy + amount * this.stats.er);
  }

  private clearFx(): void {
    this.pendingLightningStrikes.length = 0;
    if (this.fxPool) this.fxPool.clear();
    if (this.afterimages) this.afterimages.clear();
    if (this.sparkStreaks) this.sparkStreaks.clear();
    if (this.weaponRibbonTrail) this.weaponRibbonTrail.clear();
    if (this.dashRibbonTrail) this.dashRibbonTrail.clear();
  }

  private spawnFx(
    kind: FxKind,
    x: number,
    z: number,
    rotY: number,
    s0: number,
    s1: number,
    hex: number,
    life: number,
    width = 1
  ): void {
    this.fxPool.spawn(kind, x, z, rotY, s0, s1, hex, life, width);
  }

  private spawnFxExt(opts: FxSpawnOptions): void {
    this.fxPool.spawnExt(opts);
  }

  private spawnCasterLightningBolt(x: number, groundY: number, z: number, hex: number, coreHex: number): void {
    const segs = 4;
    const topY = groundY + 13.5 + Math.random() * 2.5;
    let prevX = x + (Math.random() - 0.5) * 1.4;
    let prevY = topY;
    let prevZ = z + (Math.random() - 0.5) * 1.4;

    for (let i = 1; i <= segs; i++) {
      const f = i / segs;
      const isLast = i === segs;
      const jitter = isLast ? 0 : (1 - f) * 1.1 + 0.55;
      const nx = isLast ? x : x + (Math.random() - 0.5) * 2 * jitter;
      const ny = topY + (groundY - topY) * f;
      const nz = isLast ? z : z + (Math.random() - 0.5) * 2 * jitter;
      const dx = nx - prevX;
      const dy = ny - prevY;
      const dz = nz - prevZ;
      const len = Math.hypot(dx, dy, dz);
      const horiz = Math.hypot(dx, dz);
      if (len > 0.05) {
        const rotY = Math.atan2(dx, dz);
        const tiltX = -Math.atan2(dy, horiz);
        const tiltZ = (i % 2 === 0 ? 0.52 : -0.52) + (Math.random() - 0.5) * 0.3;
        this.spawnFxExt({
          kind: 'beam',
          x: prevX,
          y: prevY,
          z: prevZ,
          rotY,
          tiltX,
          tiltZ,
          s0: len,
          s1: len,
          width: 0.72 - i * 0.05,
          hex,
          secondaryHex: coreHex,
          life: 0.28,
        });
      }
      prevX = nx;
      prevY = ny;
      prevZ = nz;
    }

    this.spawnFxExt({
      kind: 'lightPillar',
      x,
      y: groundY,
      z,
      s0: 1.8,
      s1: 12.2,
      width: 0.58,
      hex,
      secondaryHex: coreHex,
      life: 0.24,
    });
    this.spawnFxExt({
      kind: 'impactRing',
      x,
      y: groundY + 0.14,
      z,
      s0: 0.45,
      s1: 3.8,
      hex,
      secondaryHex: coreHex,
      life: 0.34,
    });
    this.particles.burst(x, groundY + 1.2, z, coreHex, 12, 9.5);
    this.sparkStreaks.burstRadial(x, groundY + 1.0, z, hex, 12, 16, 0.26, -8);
  }

  private fireLightningStrike(strike: (typeof this.pendingLightningStrikes)[number]): void {
    const z = strike.zombieId >= 0 ? this.findLivingZombieById(strike.zombieId) : null;
    const tx = z ? z.group.position.x : strike.fallbackX;
    const tz = z ? z.group.position.z : strike.fallbackZ;
    const ty = z ? getGroundElevation(tx, tz) : strike.fallbackY;

    this.spawnCasterLightningBolt(tx, ty, tz, strike.hex, strike.coreHex);

    if (!z || z.hp <= 0 || !z.group.visible) return;

    const ps = this.playerState;
    const pp = this.playerRig.group.position;
    const dx = tx - pp.x;
    const dz = tz - pp.z;
    const dist = Math.hypot(dx, dz);
    const vis = strike.el ? ELEMENTS[strike.el] : PLAIN_ELEMENT_VISUAL;
    const saberAtkBonus =
      this.loadout.servantClass === 'saber' && this.saberDefAtkBuffTimer > 0 ? this.saberDefAtkBonus : 0;
    const dmgBase = (this.stats.atk + saberAtkBonus) * strike.mult * strike.talentDmg;
    const base = dmgBase * (strike.el ? 1 + this.stats.elemDmg : 1) * (this.rageTimer > 0 ? 1.5 : 1);
    const critChance = Math.min(1, this.stats.critRate);
    const critMult = 1 + this.stats.critDmg;
    const crit = critChance > 0 && Math.random() < critChance;
    const rawDmg = base * (crit ? critMult : 1);
    const poiseBonus = (1 + this.fountainBonuses.poiseBreakerRank * 0.2) * strike.talentPoise;

    const strikeSlot: TalentSlot = strike.originSlot ?? 'burst';
    const strikeGem = this.getSlotGemSpec(strikeSlot);
    const prevDefIgnore = this.activeSkillDefIgnore;
    this.activeSkillDefIgnore = strike.defIgnore;
    this.activeGemDefIgnore = strikeGem?.element === 'geo' ? strikeGem.geoDefIgnore : 0;
    const dmg = this.applyDamageAndStagger(
      z,
      rawDmg,
      36 * strike.mult * strike.poiseMult * poiseBonus,
      dist > 0.05 ? dx / dist : 0,
      dist > 0.05 ? dz / dist : 1,
      strike.knock
    );
    this.activeSkillDefIgnore = prevDefIgnore;
    this.activeGemDefIgnore = 0;

    z.group.position.y = getGroundElevation(z.group.position.x, z.group.position.z);
    if (crit) {
      this.spawnFx('ring', tx, tz, 0, 0.35, 2.2, 0xfbbf24, 0.22);
    }
    this.emitFloatText(
      tx,
      z.kind === 'boss' ? 4.4 : 3.4,
      tz,
      `${crit ? 'CRIT ' : ''}-${dmg}`,
      crit ? '#f97316' : vis.color,
      crit ? 1.24 : 1.08
    );
    if (strike.el !== null) {
      this.applyElementOnHit(z, strike.el, strike.potency, dmgBase, ps, true);
    } else {
      this.gainSigil(1);
    }
    this.applyGemEffectsOnHit(strikeSlot, z, dmg, dist > 0.05 ? dx / dist : 0, dist > 0.05 ? dz / dist : 1);
    if (z.hp <= 0) this.killZombie(z, -1, true);
    if (ps.combo > 0) ps.comboTimer = Math.max(ps.comboTimer, 3.8);
    if (strike.playSound) {
      this.sound.playHit(true, crit, ps.combo, strike.el ?? undefined);
    }
    this.addTrauma(0.14);
  }

  private updateFx(dt: number): void {
    for (let i = this.pendingLightningStrikes.length - 1; i >= 0; i--) {
      const s = this.pendingLightningStrikes[i];
      s.delay -= dt;
      if (s.delay <= 0) {
        this.pendingLightningStrikes.splice(i, 1);
        this.fireLightningStrike(s);
      }
    }
    this.fxPool.update(dt);
    this.weaponRibbonTrail?.update(dt);
    this.dashRibbonTrail?.update(dt);
  }

  /** Damage every zombie matching `test` (offsets relative to the player). Returns hit count. */
  private hurtZombies(
    test: (dx: number, dz: number, dist: number) => boolean,
    mult: number,
    knock: number,
    potency: number,
    poiseMult = 1.0,
    grantsSigil = false,
    slowPercent = 0,
    primeElement = false,
    sweetSpotDmgBonus = 0,
    sweetSpotCritBonus = 0
  ): number {
    const ps = this.playerState;
    const slot = this.activeTalentSlot;
    const el = this.getSkillElement(slot);
    const vis = el ? ELEMENTS[el] : PLAIN_ELEMENT_VISUAL;
    const talentDmg = this.getTalentDmg(slot);
    const talentPoise = this.getTalentPoise(slot);
    const pp = this.playerRig.group.position;
    const color = vis.hex;
    const saberAtkBonus =
      this.loadout.servantClass === 'saber' && this.saberDefAtkBuffTimer > 0 ? this.saberDefAtkBonus : 0;
    const dmgBase = (this.stats.atk + saberAtkBonus) * mult * talentDmg;
    const base = dmgBase * (el ? 1 + this.stats.elemDmg : 1) * (this.rageTimer > 0 ? 1.5 : 1);
    const critChance = Math.min(1, this.stats.critRate);
    const critMult = 1 + this.stats.critDmg;
    const poiseBonus = (1 + this.fountainBonuses.poiseBreakerRank * 0.2) * talentPoise;
    let hits = 0;
    let critHits = 0;
    let refundedSweetSpotStam = false;

    const snap = this.zombieSnapshotScratch;
    snap.length = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      snap.push(this.zombies[i]);
    }

    for (let i = 0; i < snap.length; i++) {
      const z = snap[i];
      if (z.hp <= 0 || !z.group.visible) continue;
      const dx = z.group.position.x - pp.x;
      const dz = z.group.position.z - pp.z;
      const dist = Math.hypot(dx, dz);
      if (!test(dx, dz, dist)) continue;
      const inSweetSpot = (sweetSpotDmgBonus > 0 || sweetSpotCritBonus > 0) && dist >= 8 && dist <= 18;
      const targetCritChance = inSweetSpot ? Math.min(1, critChance + sweetSpotCritBonus) : critChance;
      const crit = targetCritChance > 0 && Math.random() < targetCritChance;
      if (crit) critHits++;
      const sweetDmgMult = inSweetSpot ? 1 + sweetSpotDmgBonus : 1;
      const rawDmg = base * sweetDmgMult * (crit ? critMult : 1);
      const slotGem = this.getSlotGemSpec(slot);
      this.activeGemDefIgnore = slotGem?.element === 'geo' ? slotGem.geoDefIgnore : 0;
      const dmg = this.applyDamageAndStagger(
        z,
        rawDmg,
        36 * mult * poiseMult * poiseBonus,
        dist > 0.05 ? dx / dist : 0,
        dist > 0.05 ? dz / dist : 1,
        knock
      );
      this.activeGemDefIgnore = 0;
      if (inSweetSpot && !refundedSweetSpotStam && this.archerVolleyRefundCd <= 0) {
        refundedSweetSpotStam = true;
        this.archerVolleyRefundCd = 0.16;
        const maxStam = this.stats.maxStamina || STAMINA_BASE_MAX;
        this.stamina = Math.min(maxStam, this.stamina + 8);
      }
      hits++;
      z.group.position.y = getGroundElevation(z.group.position.x, z.group.position.z);
      this.particles.burst(z.group.position.x, 1.6, z.group.position.z, crit ? 0xfef08a : color, crit ? 13 : 9, 7.5);
      this.sparkStreaks.burstCone(
        z.group.position.x,
        1.5,
        z.group.position.z,
        dist > 0.05 ? dx / dist : ps.facing.x,
        dist > 0.05 ? dz / dist : ps.facing.z,
        1.1,
        crit ? 0xfef08a : color,
        crit ? 9 : 5,
        15,
        0.24,
        -10
      );
      if (crit) {
        this.spawnFx('ring', z.group.position.x, z.group.position.z, 0, 0.35, 1.9, 0xfbbf24, 0.22);
      }
      this.emitFloatText(
        z.group.position.x,
        3.2,
        z.group.position.z,
        `${crit ? 'CRIT ' : ''}-${dmg}`,
        crit ? '#f97316' : vis.color,
        crit ? 1.18 : 1.05
      );
      if (slowPercent > 0 || (primeElement && el !== null)) {
        const st = this.statuses.get(z) ?? { burn: 0, slow: 0, baseSpeed: z.speed };
        if (slowPercent > 0) {
          st.slow = Math.max(st.slow, 2.5);
          z.speed = Math.min(z.speed, st.baseSpeed * Math.max(0.3, 1 - slowPercent));
        }
        if (primeElement && el !== null) {
          st.primedElement = el;
          st.primedTimer = 6.0;
        }
        this.statuses.set(z, st);
      }
      if (el !== null) {
        this.applyElementOnHit(z, el, potency, dmgBase, ps, grantsSigil);
      } else if (grantsSigil) {
        this.gainSigil(1);
      }
      this.applyGemEffectsOnHit(slot, z, dmg, dist > 0.05 ? dx / dist : ps.facing.x, dist > 0.05 ? dz / dist : ps.facing.z);
      if (z.hp <= 0) this.killZombie(z, -1, grantsSigil);
    }
    snap.length = 0;

    if (hits > 0) {
      if (ps.combo > 0) ps.comboTimer = Math.max(ps.comboTimer, 3.8);
      this.sound.playHit(true, critHits > 0, ps.combo, el ?? undefined);
      this.playerRig.group.scale.set(1.18, 0.85, 1.18);
    }
    return hits;
  }

  private applyBuffs(b: { heal?: number; haste?: number; rage?: number; invuln?: number }): void {
    const ps = this.playerState;
    if (b.heal) ps.hp = Math.min(ps.maxHp, ps.hp + ps.maxHp * b.heal * this.stats.healingMult);
    if (b.haste) this.hasteTimer = Math.max(this.hasteTimer, b.haste);
    if (b.rage) this.rageTimer = Math.max(this.rageTimer, b.rage);
    if (b.invuln) ps.invulnTimer = Math.max(ps.invulnTimer, b.invuln);
  }

  private castChannelTick(def: (typeof CHARGE_ATTACKS)[keyof typeof CHARGE_ATTACKS]): void {
    this.activeTalentSlot = 'charge';
    const ps = this.playerState;
    const cls = this.loadout.servantClass;
    const rune = this.getResolvedRune('charge');
    const runeDmg = rune?.dmgMult ?? 1;
    const runeRad = rune?.radiusMult ?? 1;
    const runePoise = rune?.poiseMult ?? 1;
    const pp = this.playerRig.group.position;
    const fx = ps.facing.x;
    const fz = ps.facing.z;
    const yaw = Math.atan2(fx, fz);
    const chargeEl = this.getSkillElement('charge');
    const hex = chargeEl ? ELEMENTS[chargeEl].hex : (def.color ?? PLAIN_ELEMENT_VISUAL.hex);
    const fxSwatch = CLASS_FX_PALETTE[cls];
    const potency = (CLASSES[cls].elementPotency ?? 1) + (this.mods.elementPotencyBonus ?? 0);
    const tickMult = (def.tickMult ?? def.mult) * runeDmg;
    this.aimTowardTarget();

    let hits = 0;
    if (cls === 'caster') {
      const casterLock = this.getCasterHardLockedTarget();
      let len = (def.len ?? 16) * runeRad;
      if (casterLock) {
        const distToLocked = Math.hypot(casterLock.group.position.x - pp.x, casterLock.group.position.z - pp.z);
        len = Math.max(len, distToLocked + 2.5);
      }
      const w = (def.width ?? 2.9) * runeRad;
      hits = this.hurtZombies(
        (dx, dz) => {
          const f = dx * fx + dz * fz;
          const lat = Math.abs(dx * fz - dz * fx);
          return f > 0 && f < len && lat < w;
        },
        tickMult,
        def.knock * 0.5,
        potency * 0.65,
        runePoise * 0.55,
        false
      );
      this.spawnFxExt({
        kind: 'beam',
        x: pp.x,
        z: pp.z,
        rotY: yaw,
        s0: len * 0.25,
        s1: len,
        hex,
        secondaryHex: fxSwatch.core,
        life: 0.22,
        width: w * 1.4,
      });
      this.sparkStreaks.burstCone(pp.x, pp.y + 1.25, pp.z, fx, fz, 0.55, hex, 6, 18, 0.2, -4);
    } else {
      const r = (def.radius ?? 4.6) * runeRad;
      hits = this.hurtZombies(
        (dx, dz) => Math.hypot(dx, dz) < r,
        tickMult,
        def.knock * 0.55,
        potency * 0.65,
        runePoise * 0.7,
        false
      );
      this.spawnFx('ring', pp.x, pp.z, 0, r * 0.35, r, hex, 0.22);
      this.spawnFxExt({
        kind: 'slashArc',
        x: pp.x,
        y: pp.y + 1.35,
        z: pp.z,
        rotY: yaw + this.elapsed * 7.5,
        tiltZ: 0.14,
        s0: r * 0.55,
        s1: r * 1.05,
        hex,
        secondaryHex: fxSwatch.core,
        life: 0.2,
      });
    }
    if (hits > 0) {
      const energyResonanceMult = 1 + this.fountainBonuses.overdriveRank * 0.15;
      this.gainSlotEnergy((3.5 + (rune?.energyGainBonus ?? 0) * 0.4) * energyResonanceMult, 'charge');
    }
    this.sound.playSlash(1, this.getSkillElement('charge') ?? undefined);
    this.cameraController.addTrauma(0.14);
  }

  private castChargeAttack(overrideMult?: number, overrideClip?: string): void {
    this.activeTalentSlot = 'charge';
    this.anemoCastStamGained = 0;
    const ps = this.playerState;
    const cls = this.loadout.servantClass;
    const def = CHARGE_ATTACKS[cls];
    const isRiderBloodSurge = cls === 'rider' && ps.overdriveTimer > 0;
    const chargeCost = def.staminaCost ?? (ps.overdriveTimer > 0 ? 70 : STAMINA_CHARGE_COST);
    if (!isRiderBloodSurge && (this.isExhausted || this.stamina < chargeCost)) return;
    this.consumeStamina(chargeCost);
    this.tryTriggerHydroGemHeal('charge', true);
    this.aimTowardTarget();
    const msSet = CHARACTER_MOVESETS[cls];
    const ovAtkCdMult = (ps.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1) * this.getSlotElectroSpeedMult('charge');
    const releaseClip = overrideClip ?? msSet.chargeReleaseClip;
    this.playerRig.playClip(releaseClip, Math.max(0.32, def.durationSec * 0.78) * ovAtkCdMult);
    const rune = this.getResolvedRune('charge');
    const runeDmg = rune?.dmgMult ?? 1;
    const runeRad = rune?.radiusMult ?? 1;
    const runePoise = rune?.poiseMult ?? 1;
    const chargePoiseMult = runePoise * (1 + (def.poiseBonus ?? 0));
    const pp = this.playerRig.group.position;
    const chargeEl = this.getSkillElement('charge');
    const hex = chargeEl ? ELEMENTS[chargeEl].hex : (def.color ?? PLAIN_ELEMENT_VISUAL.hex);
    const fx = ps.facing.x;
    const fz = ps.facing.z;
    const yaw = Math.atan2(fx, fz);
    const potency = (CLASSES[cls].elementPotency ?? 1) + (this.mods.elementPotencyBonus ?? 0);
    const isSaberEmpowered = cls === 'saber' && def.mode === 'empower' && this.classResource.stacks >= 3;
    const ovChargeDmgMult = ps.overdriveTimer > 0 ? 1 + (def.overdriveDmgBonus ?? 0) : 1;
    const baseChargeMult =
      (overrideMult ?? (isSaberEmpowered ? (def.empoweredMult ?? def.mult) : def.mult)) * ovChargeDmgMult;
    let hits = 0;

    const fxSwatch = CLASS_FX_PALETTE[cls];
    const casterLock = this.getCasterHardLockedTarget();
    switch (def.kind) {
      case 'line': {
        let len = (def.len ?? 14) * runeRad;
        if (cls === 'caster' && casterLock) {
          const distToLocked = Math.hypot(casterLock.group.position.x - pp.x, casterLock.group.position.z - pp.z);
          len = Math.max(len, distToLocked + 2.5);
        }
        const w = (def.width ?? 2.8) * runeRad;
        hits = this.hurtZombies(
          (dx, dz) => {
            const f = dx * fx + dz * fz;
            const lat = Math.abs(dx * fz - dz * fx);
            return f > 0 && f < len && lat < w;
          },
          baseChargeMult * runeDmg,
          def.knock,
          potency,
          chargePoiseMult,
          true,
          0,
          false,
          cls === 'archer' ? (def.sweetSpotDmgBonus ?? 0.2) : 0,
          cls === 'archer' ? 0.25 : 0
        );
        this.spawnFxExt({
          kind: 'beam',
          x: pp.x,
          z: pp.z,
          rotY: yaw,
          s0: len * 0.35,
          s1: len,
          hex,
          secondaryHex: fxSwatch.core,
          life: 0.38,
          width: w * 1.9,
        });
        if (cls === 'caster' && casterLock) {
          const lx = casterLock.group.position.x;
          const ly = casterLock.group.position.y;
          const lz = casterLock.group.position.z;
          this.sparkStreaks.burstImplode(lx, ly + 1.25, lz, Math.max(2.4, casterLock.radius * 2.5), hex, 14, 0.3);
        } else {
          this.sparkStreaks.burstCone(pp.x, pp.y + 1.2, pp.z, fx, fz, 0.65, hex, 14, 22, 0.3, -4);
        }
        if (cls === 'saber') {
          this.spawnFxExt({
            kind: 'lightPillar',
            x: pp.x + fx * len * 0.4,
            z: pp.z + fz * len * 0.4,
            s0: 1.5,
            s1: 5.5,
            width: 0.9,
            hex: fxSwatch.secondary,
            secondaryHex: fxSwatch.core,
            life: 0.36,
          });
          this.spawnFxExt({
            kind: 'slashArc',
            x: pp.x + fx * 1.6,
            y: pp.y + 1.2,
            z: pp.z + fz * 1.6,
            rotY: yaw - Math.PI * 0.5,
            tiltX: 0.14,
            tiltZ: 0.22,
            s0: 1.8,
            s1: 4.0,
            hex,
            secondaryHex: fxSwatch.core,
            life: 0.28,
          });
        } else if (cls === 'archer') {
          this.spawnFxExt({ kind: 'rune', x: pp.x + fx * 0.9, y: pp.y + 1.35, z: pp.z + fz * 0.9, rotY: yaw, tiltX: Math.PI * 0.5, s0: 0.4, s1: 1.8, hex: fxSwatch.accent, life: 0.32, spinY: 0 });
        } else if (cls === 'caster') {
          const lx = casterLock ? casterLock.group.position.x : pp.x;
          const ly = casterLock ? casterLock.group.position.y : pp.y;
          const lz = casterLock ? casterLock.group.position.z : pp.z;
          const spireX = casterLock ? lx : pp.x + fx * 3.5;
          const spireZ = casterLock ? lz : pp.z + fz * 3.5;
          this.spawnFxExt({ kind: 'rune', x: lx, z: lz, s0: 0.9, s1: casterLock ? Math.max(3.1, casterLock.radius * 3.0) : 3.1, hex, life: 0.45, spinY: 2.6 });
          this.spawnFxExt({ kind: 'crystalSpire', x: spireX, z: spireZ, s0: 0.35, s1: 1.35, width: 1.0, hex: fxSwatch.secondary, secondaryHex: fxSwatch.core, life: 0.5 });
          this.sparkStreaks.burstImplode(lx, ly + 1.3, lz, casterLock ? Math.max(2.6, casterLock.radius * 2.6) : 2.2, fxSwatch.core, 10, 0.25);
        } else if (cls === 'berserker') {
          this.spawnFxExt({
            kind: 'slashArc',
            x: pp.x + fx * 1.8,
            y: pp.y + 1.5,
            z: pp.z + fz * 1.8,
            rotY: yaw - Math.PI * 0.5,
            tiltX: 0.12,
            tiltZ: 1.35,
            s0: 2.2,
            s1: 4.8,
            hex,
            secondaryHex: fxSwatch.core,
            life: 0.34,
          });
          this.spawnFxExt({ kind: 'magmaSpike', x: pp.x + fx * 3.4, z: pp.z + fz * 3.4, s0: 0.4, s1: 1.5, width: 1.15, hex: fxSwatch.secondary, secondaryHex: fxSwatch.core, life: 0.52 });
          this.sparkStreaks.burstRadial(pp.x + fx * 3.2, pp.y + 0.8, pp.z + fz * 3.2, hex, 16, 15, 0.32, -12);
        } else {
          this.spawnFxExt({
            kind: 'slashArc',
            x: pp.x + fx * 1.4,
            y: pp.y + 1.2,
            z: pp.z + fz * 1.4,
            rotY: yaw - Math.PI * 0.5,
            tiltX: 0.14,
            tiltZ: 0.22,
            s0: 1.6,
            s1: 3.8,
            hex,
            secondaryHex: fxSwatch.core,
            life: 0.28,
          });
        }
        break;
      }
      case 'dashStrike': {
        const dist = (def.dist ?? 10) * runeRad;
        const w = (def.width ?? 2.8) * runeRad;
        hits = this.hurtZombies(
          (dx, dz) => {
            const f = dx * fx + dz * fz;
            const lat = Math.abs(dx * fz - dz * fx);
            return f > -1 && f < dist + 2 && lat < w;
          },
          baseChargeMult * runeDmg,
          def.knock,
          potency,
          chargePoiseMult,
          true
        );
        this.spawnFxExt({
          kind: 'beam',
          x: pp.x,
          z: pp.z,
          rotY: yaw,
          s0: dist * 0.4,
          s1: dist,
          hex,
          secondaryHex: fxSwatch.core,
          life: 0.35,
          width: w * 1.6,
        });
        this.sparkStreaks.burstCone(pp.x, pp.y + 1.1, pp.z, fx, fz, 0.75, hex, 16, 20, 0.32, -6);
        this.spawnFxExt({
          kind: 'slashArc',
          x: pp.x + fx * dist * 0.45,
          y: pp.y + 1.2,
          z: pp.z + fz * dist * 0.45,
          rotY: yaw - Math.PI * 0.5,
          tiltX: 0.2,
          tiltZ: cls === 'lancer' ? 0.55 : 0.18,
          s0: 1.8,
          s1: 4.0,
          hex,
          secondaryHex: fxSwatch.core,
          life: 0.3,
        });
        if (cls === 'lancer') {
          this.spawnFx('ring', pp.x + fx * dist * 0.35, pp.z + fz * dist * 0.35, 0, 0.4, 2.3, fxSwatch.primary, 0.26);
          this.spawnFx('ring', pp.x + fx * dist * 0.75, pp.z + fz * dist * 0.75, 0, 0.5, 2.8, fxSwatch.secondary, 0.3);
        }
        this.isRecoveringObstacleOverlap = true;
        for (let i = 0; i < 5; i++) {
          pp.x += (fx * dist) / 5;
          pp.z += (fz * dist) / 5;
          this.resolveCollisions(pp, PLAYER_RADIUS, false, true);
        }
        break;
      }
      case 'blink': {
        const r = (def.radius ?? 4.5) * runeRad;
        hits = this.hurtZombies(
          (dx, dz) => Math.hypot(dx, dz) < r + 2.5,
          baseChargeMult * runeDmg,
          def.knock,
          potency,
          chargePoiseMult,
          true
        );
        this.spawnFx('ring', pp.x, pp.z, 0, r * 0.35, r, hex, 0.4);
        this.spawnFxExt({ kind: 'shadowDome', x: pp.x, z: pp.z, s0: 0.9, s1: r * 0.72, hex: fxSwatch.accent, secondaryHex: fxSwatch.core, life: 0.42 });
        this.spawnFxExt({ kind: 'rune', x: pp.x, z: pp.z, s0: 1.0, s1: r * 0.9, hex, life: 0.42, spinY: -3.2 });
        this.spawnFxExt({
          kind: 'slashArc',
          x: pp.x,
          y: pp.y + 1.35,
          z: pp.z,
          rotY: yaw - Math.PI * 0.5,
          tiltZ: 0.62,
          s0: 1.8,
          s1: r * 0.95,
          hex,
          secondaryHex: fxSwatch.core,
          life: 0.26,
        });
        this.spawnFxExt({
          kind: 'slashArc',
          x: pp.x,
          y: pp.y + 1.35,
          z: pp.z,
          rotY: yaw - Math.PI * 0.5,
          tiltZ: -0.62,
          s0: 1.8,
          s1: r * 0.95,
          hex: fxSwatch.core,
          secondaryHex: 0xffffff,
          life: 0.26,
          delaySec: 0.05,
        });
        this.sparkStreaks.burstRadial(pp.x, pp.y + 1.2, pp.z, hex, 14, 16, 0.3, -8);
        break;
      }
      default: {
        const r = (def.radius ?? 6) * runeRad;
        if (cls === 'rider') {
          this.riderSatchelTimer = 0.36;
          this.riderSatchelX = pp.x;
          this.riderSatchelZ = pp.z;
          this.riderSatchelDmg = baseChargeMult * runeDmg;
          this.riderSatchelPotency = potency;
          this.riderSatchelKnock = def.knock;
          this.riderSatchelPoiseMult = chargePoiseMult;
          this.riderSatchelRadius = r;
          this.spawnFx('ring', pp.x, pp.z, 0, r * 0.25, r, hex, 0.42);
          this.spawnFxExt({ kind: 'rune', x: pp.x, z: pp.z, s0: 0.7, s1: r * 0.85, hex: fxSwatch.accent, life: 0.38, spinY: 4.5 });
        } else {
          hits = this.hurtZombies(
            (dx, dz) => Math.hypot(dx, dz) < r,
            baseChargeMult * runeDmg,
            def.knock,
            potency,
            chargePoiseMult,
            true
          );
          this.spawnFx('ring', pp.x, pp.z, 0, r * 0.3, r, hex, 0.42);
          this.spawnFxExt({ kind: 'dome', x: pp.x, z: pp.z, s0: 0.8, s1: r * 0.72, hex, life: 0.36 });
        }
      }
    }

    const energyResonanceMult = 1 + this.fountainBonuses.overdriveRank * 0.15;
    if (hits > 0) {
      this.gainSlotEnergy((6 + (def.energyRefundOnHit ?? 0) + (rune?.energyGainBonus ?? 0)) * energyResonanceMult, 'charge', false);
    }
    if (hits > 0 && rune?.id === 'rune_ch_swift') {
      this.stamina = Math.min(this.stats.maxStamina || STAMINA_BASE_MAX, this.stamina + 8);
    }
    if (cls === 'caster' && casterLock) {
      this.particles.burstImplode(
        casterLock.group.position.x,
        casterLock.group.position.y + 1.25,
        casterLock.group.position.z,
        Math.max(2.6, casterLock.radius * 2.6),
        hex,
        20,
        0.3,
        0.55
      );
    } else {
      this.particles.burst(pp.x, pp.y + 1.1, pp.z, hex, 20, 8.5);
    }
    this.cameraController.addTrauma(0.32);
    this.cameraController.addZoomPunch(0.08);
    ps.attackCd = Math.max(ps.attackCd, (def.cooldownSec || 0.36) * ovAtkCdMult * this.getSlotElectroCdrMult('charge'));
    ps.slashTimer = 0.28 * ovAtkCdMult;
    this.sound.playSlash(2, this.getSkillElement('charge') ?? undefined);
  }

  private castSkill(): void {
    this.activeTalentSlot = 'skill';
    if (this.activeZone === 'pvp_arena' && this.pvpPhase !== 'fighting') return;
    if (this.skillCd > 0) return;
    if (this.activeZone === 'pvp_arena' && this.pvpMatchId) {
      if (this.pvpOpponentUid) {
        const oppPos = this.remotePlayers?.getAvatarPosition(this.pvpOpponentUid);
        if (oppPos) {
          const dx = oppPos.x - this.playerRig.group.position.x;
          const dz = oppPos.z - this.playerRig.group.position.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.05) {
            this.playerState.facing.set(dx / d, 0, dz / d);
            this.playerRig.group.rotation.y = Math.atan2(this.playerState.facing.x, this.playerState.facing.z);
          }
        }
      }
      this.callbacks.onPvpAction?.({
        matchId: this.pvpMatchId,
        kind: 'skill',
        facingX: this.playerState.facing.x,
        facingZ: this.playerState.facing.z,
      });
    }
    this.aimTowardTarget();
    const def = SKILLS[this.loadout.servantClass];
    const rune = this.getResolvedRune('skill');
    const runeDmg = (rune?.dmgMult ?? 1) * this.getPvESkillBurstMult();
    const runeCd = rune?.cdMult ?? 1;
    const runeRad = rune?.radiusMult ?? 1;
    const runePoise = rune?.poiseMult ?? 1;

    const ps = this.playerState;
    const pp = this.playerRig.group.position;
    const cls = this.loadout.servantClass;
    const fxSwatch = CLASS_FX_PALETTE[cls];
    const hex = fxSwatch.secondary;
    const fx = ps.facing.x;
    const fz = ps.facing.z;
    const yaw = Math.atan2(fx, fz);
    const potency = (CLASSES[this.loadout.servantClass].elementPotency ?? 1) + (this.mods.elementPotencyBonus ?? 0);
    let hits = 0;

    this.anemoCastStamGained = 0;
    const skillSpdMult = this.getSlotElectroSpeedMult('skill');
    if (cls === 'saber') {
      this.activeAttackState = null;
      this.berserkerHitDuringSwing = false;
      this.playerRig.setAttackPhase('none', 0);
      this.parryActiveTimer = def.parryWindowSec ?? 0.38;
      this.parryElapsedSec = 0;
      this.playerRig.setCombatLoopState('parry_stance');
    } else if (def.kind !== 'blink') {
      this.playerRig.playSkillClip('skill1', undefined, 0.56 * skillSpdMult);
    }
    switch (def.kind) {
      case 'line': {
        const len = (def.len ?? 20) * runeRad;
        const w = (def.width ?? 3) * runeRad;
        hits = this.hurtZombies(
          (dx, dz) => {
            const f = dx * fx + dz * fz;
            const lat = Math.abs(dx * fz - dz * fx);
            return f > 0 && f < len && lat < w;
          },
          def.mult * runeDmg,
          def.knock,
          potency,
          runePoise,
          true
        );
        this.spawnFxExt({
          kind: 'beam',
          x: pp.x,
          z: pp.z,
          rotY: yaw,
          s0: len * 0.3,
          s1: len,
          hex: cls === 'rider' ? fxSwatch.secondary : hex,
          secondaryHex: fxSwatch.core,
          life: 0.4,
          width: cls === 'rider' ? 0.65 : w * 2,
        });
        this.sparkStreaks.burstCone(pp.x, pp.y + 1.25, pp.z, fx, fz, 0.8, hex, 16, 21, 0.3, -5);
        this.spawnFxExt({
          kind: 'slashArc',
          x: pp.x + fx * 1.6,
          y: pp.y + 1.3,
          z: pp.z + fz * 1.6,
          rotY: yaw - Math.PI * 0.5,
          tiltX: 0.12,
          tiltZ: cls === 'rider' ? -0.32 : 0.22,
          s0: 1.8,
          s1: 4.5,
          hex: cls === 'saber' ? fxSwatch.accent : hex,
          secondaryHex: fxSwatch.core,
          life: 0.32,
        });
        if (cls === 'saber') {
          this.spawnFxExt({ kind: 'rune', x: pp.x, z: pp.z, s0: 0.8, s1: 2.6, hex: fxSwatch.secondary, life: 0.4, spinY: 2.6 });
        } else if (cls === 'rider') {
          this.spawnFxExt({ kind: 'rune', x: pp.x, z: pp.z, s0: 0.9, s1: 2.8, hex: fxSwatch.accent, life: 0.45, spinY: 3.4 });
          this.spawnFx('ring', pp.x + fx * len * 0.85, pp.z + fz * len * 0.85, 0, 0.4, 2.2, fxSwatch.secondary, 0.34);
        }
        break;
      }
      case 'aoeAhead': {
        const cx = pp.x + fx * (def.dist ?? 10);
        const cz = pp.z + fz * (def.dist ?? 10);
        const r = (def.radius ?? 7) * runeRad;
        hits = this.hurtZombies(
          (dx, dz) => Math.hypot(pp.x + dx - cx, pp.z + dz - cz) < r,
          def.mult * runeDmg,
          def.knock,
          potency,
          runePoise,
          true,
          cls === 'archer' ? (def.slowPercent ?? 0.2) : 0,
          cls === 'archer'
        );
        this.spawnFx('ring', cx, cz, 0, r * 0.3, r, hex, 0.55);
        this.spawnFxExt({ kind: 'rune', x: cx, z: cz, s0: r * 0.6, s1: r * 0.95, hex, life: 0.7, spinY: 2.2 });
        this.spawnFxExt({ kind: 'dome', x: cx, z: cz, s0: 1.0, s1: r * 0.6, hex, life: 0.44, delaySec: 0.12 });
        for (let aIdx = 0; aIdx < 6; aIdx++) {
          const ang = (aIdx * Math.PI * 2) / 6;
          const radOff = r * (0.25 + (aIdx % 2) * 0.28);
          this.spawnFxExt({
            kind: 'beam',
            x: cx + Math.cos(ang) * radOff,
            y: getGroundElevation(cx, cz) + 7.5,
            z: cz + Math.sin(ang) * radOff,
            rotY: yaw,
            tiltX: Math.PI * 0.46,
            s0: 1.8,
            s1: 7.4,
            width: 0.36,
            hex: fxSwatch.primary,
            secondaryHex: fxSwatch.core,
            life: 0.32,
            delaySec: aIdx * 0.045,
          });
        }
        this.sparkStreaks.burstRain(cx, cz, r * 0.85, hex, 24, 15, 34, 0.44);
        this.particles.burst(cx, getGroundElevation(cx, cz) + 2.5, cz, hex, 24, 10);
        break;
      }
      case 'dashStrike': {
        const dist = (def.dist ?? 12) * runeRad;
        const w = (def.width ?? 3) * runeRad;
        if (cls === 'lancer') {
          this.lancerVelocityStacks = 5;
          this.lancerVelocityTimer = 5.0;
        }
        hits = this.hurtZombies(
          (dx, dz) => {
            const f = dx * fx + dz * fz;
            const lat = Math.abs(dx * fz - dz * fx);
            return f > -1 && f < dist + 2 && lat < w;
          },
          def.mult * runeDmg,
          def.knock,
          potency,
          runePoise,
          true
        );
        this.spawnFxExt({
          kind: 'beam',
          x: pp.x,
          z: pp.z,
          rotY: yaw,
          s0: dist * 0.4,
          s1: dist,
          hex,
          secondaryHex: fxSwatch.core,
          life: 0.35,
          width: w * 1.6,
        });
        this.sparkStreaks.burstCone(pp.x, pp.y + 1.2, pp.z, fx, fz, 0.55, hex, 18, 24, 0.32, -4);
        for (let tIdx = 0; tIdx < 3; tIdx++) {
          const frac = 0.25 + tIdx * 0.3;
          this.spawnFxExt({
            kind: 'slashArc',
            x: pp.x + fx * dist * frac,
            y: pp.y + 1.25,
            z: pp.z + fz * dist * frac,
            rotY: yaw - Math.PI * 0.5,
            tiltX: 0.18,
            tiltZ: tIdx % 2 === 0 ? 0.52 : -0.52,
            s0: 1.4,
            s1: 3.4,
            hex,
            secondaryHex: fxSwatch.core,
            life: 0.24,
            delaySec: tIdx * 0.055,
          });
        }
        this.isRecoveringObstacleOverlap = true;
        for (let i = 0; i < 6; i++) {
          pp.x += (fx * dist) / 6;
          pp.z += (fz * dist) / 6;
          this.resolveCollisions(pp, PLAYER_RADIUS, false, true);
        }
        pp.y = getGroundElevation(pp.x, pp.z);
        break;
      }
      case 'blink': {
        let target: ZombieEntity | null = this.resolveActiveTarget();
        if (!target) {
          let best = 26;
          for (const z of this.zombies) {
            if (z.hp <= 0 || !z.group.visible) continue;
            const d = Math.hypot(z.group.position.x - pp.x, z.group.position.z - pp.z);
            if (d < best) {
              best = d;
              target = z;
            }
          }
        }
        if (!target) return; // nothing to blink to; keep cooldown
        this.playerRig.playSkillClip('skill1', undefined, 0.5 * this.getSlotElectroSpeedMult('skill'));
        const tx = target.group.position.x;
        const tz = target.group.position.z;
        _dirVec.set(tx - pp.x, 0, tz - pp.z);
        const blinkLen = _dirVec.length() || 1;
        _dirVec.divideScalar(blinkLen);
        this.particles.burst(pp.x, pp.y + 1.5, pp.z, hex, 14, 8);
        this.spawnFxExt({ kind: 'rune', x: pp.x, z: pp.z, s0: 1.0, s1: 2.2, hex, life: 0.32, spinY: 4.0 });
        this.isRecoveringObstacleOverlap = true;
        pp.x = tx + _dirVec.x * 2.2;
        pp.z = tz + _dirVec.z * 2.2;
        this.resolveCollisions(pp, PLAYER_RADIUS, false, true);
        pp.y = getGroundElevation(pp.x, pp.z);
        ps.facing.set(-_dirVec.x, 0, -_dirVec.z);
        this.playerRig.group.rotation.y = Math.atan2(-_dirVec.x, -_dirVec.z);
        const radius = (def.radius ?? 4.5) * runeRad;
        hits = this.hurtZombies((_dx, _dz, dist) => dist < radius, def.mult * runeDmg, def.knock, potency, runePoise, true);
        this.spawnFx('ring', pp.x, pp.z, 0, 1, radius, hex, 0.4);
        this.spawnFxExt({ kind: 'shadowDome', x: pp.x, z: pp.z, s0: 0.8, s1: radius * 0.65, hex: fxSwatch.accent, secondaryHex: fxSwatch.core, life: 0.38 });
        const blinkYaw = this.playerRig.group.rotation.y - Math.PI * 0.5;
        const dirkYaw = this.playerRig.group.rotation.y;
        for (let fan = -2; fan <= 2; fan++) {
          this.spawnFxExt({
            kind: 'beam',
            x: pp.x,
            y: pp.y + 1.25,
            z: pp.z,
            rotY: dirkYaw + fan * 0.24,
            s0: 1.2,
            s1: radius * 1.1,
            width: 0.34,
            hex: fxSwatch.primary,
            secondaryHex: fxSwatch.core,
            life: 0.26,
            delaySec: Math.abs(fan) * 0.025,
          });
        }
        for (let fan = -1; fan <= 1; fan++) {
          this.spawnFxExt({
            kind: 'slashArc',
            x: pp.x,
            y: pp.y + 1.3,
            z: pp.z,
            rotY: blinkYaw + fan * 0.55,
            tiltZ: fan * 0.42,
            s0: 1.8,
            s1: radius * 0.92,
            hex: fan === 0 ? fxSwatch.core : hex,
            secondaryHex: fxSwatch.core,
            life: 0.28,
            delaySec: Math.abs(fan) * 0.04,
          });
        }
        this.sparkStreaks.burstCone(pp.x, pp.y + 1.2, pp.z, ps.facing.x, ps.facing.z, 1.4, hex, 16, 20, 0.28, -6);
        break;
      }
      case 'nova': {
        const r = (def.radius ?? 7) * runeRad;
        const casterLock = cls === 'caster' ? this.getCasterHardLockedTarget() : null;
        const cx = casterLock ? casterLock.group.position.x : pp.x;
        const cy = casterLock ? casterLock.group.position.y : pp.y;
        const cz = casterLock ? casterLock.group.position.z : pp.z;
        hits = this.hurtZombies(
          (dx, dz) => Math.hypot(pp.x + dx - cx, pp.z + dz - cz) < r,
          def.mult * runeDmg,
          def.knock,
          potency,
          runePoise,
          true
        );
        this.spawnFx('ring', cx, cz, 0, 1, r, hex, 0.5);
        this.spawnFxExt({ kind: 'dome', x: cx, z: cz, s0: 0.9, s1: r * 0.72, hex, life: 0.42 });
        if (cls === 'caster') {
          this.spawnFxExt({ kind: 'rune', x: cx, z: cz, s0: 1.5, s1: r * 0.95, hex, life: 0.78, spinY: 2.2 });
          this.spawnFxExt({ kind: 'rune', x: cx, z: cz, s0: 1.0, s1: r * 0.65, hex: fxSwatch.core, life: 0.72, spinY: -3.2 });
          for (let c = 0; c < 5; c++) {
            const ang = (c * Math.PI * 2) / 5 + 0.3;
            this.spawnFxExt({
              kind: 'crystalSpire',
              x: cx + Math.cos(ang) * r * 0.62,
              z: cz + Math.sin(ang) * r * 0.62,
              rotY: ang,
              s0: 0.3,
              s1: 1.15,
              width: 0.85,
              hex: fxSwatch.secondary,
              secondaryHex: fxSwatch.core,
              life: 0.68,
              delaySec: c * 0.04,
            });
          }
          this.sparkStreaks.burstImplode(cx, cy + 1.35, cz, r * 0.7, hex, 14, 0.34);
          if (casterLock) {
            this.particles.burstImplode(cx, cy + 1.35, cz, r * 0.65, hex, 22, 0.34, 0.56);
          } else {
            this.particles.burst(cx, cy + 1.5, cz, hex, 20, 9);
          }
        } else {
          for (let w = 0; w < 3; w++) {
            this.spawnFxExt({
              kind: 'ring',
              x: cx,
              z: cz,
              s0: 0.9,
              s1: r * (0.65 + w * 0.25),
              hex: w === 1 ? 0xef4444 : fxSwatch.secondary,
              life: 0.42,
              delaySec: w * 0.075,
            });
          }
          this.sparkStreaks.burstRadial(cx, cy + 1.2, cz, hex, 22, 18, 0.36, -10);
          this.particles.burst(cx, cy + 1.5, cz, hex, 20, 9);
        }
        break;
      }
    }

    const cdrMult = (ps.overdriveTimer > 0 ? 1 - OVERDRIVE_CDR_BONUS : 1) * this.getSlotElectroCdrMult('skill');
    this.skillCd = def.cd * runeCd * cdrMult;
    this.tryTriggerHydroGemHeal('skill', false);
    this.applyBuffs({
      ...def,
      heal: (def.heal ?? 0) + (rune?.healRatioBonus ?? 0),
    });
    const energyResonanceMult = 1 + this.fountainBonuses.overdriveRank * 0.15;
    this.gainSlotEnergy((def.energyGain + Math.min(4, hits) * 2 + (rune?.energyGainBonus ?? 0)) * energyResonanceMult, 'skill', false);
    const skillEl = this.getSkillElement('skill');
    const skillVis = skillEl ? ELEMENTS[skillEl] : PLAIN_ELEMENT_VISUAL;
    this.emitFloatText(pp.x, 4.6, pp.z, def.name, skillVis.color, 1.1);
    this.sound.playSkillCast(skillEl ?? undefined, false);
    this.addTrauma(0.4);
    this.cameraController.addZoomPunch(0.06);
    this.cameraController.addDirectionalPunch(fx, fz, 0.42);
    this.syncHud(true);
  }

  private castBurst(): void {
    this.activeTalentSlot = 'burst';
    if (this.activeZone === 'pvp_arena' && this.pvpPhase !== 'fighting') return;
    const def = BURSTS[this.loadout.servantClass];
    const burstCost = def.energyCost ?? 100;
    if (this.energy < burstCost) return;
    if (this.activeZone === 'pvp_arena' && this.pvpMatchId) {
      this.callbacks.onPvpAction?.({
        matchId: this.pvpMatchId,
        kind: 'burst',
        facingX: this.playerState.facing.x,
        facingZ: this.playerState.facing.z,
      });
    }
    this.aimTowardTarget();
    this.anemoCastStamGained = 0;
    const burstGem = this.getSlotGemSpec('burst');
    this.playerRig.playSkillClip('skill2', undefined, 0.72 * this.getSlotElectroSpeedMult('burst'));
    const rune = this.getResolvedRune('burst');
    const runeDmg = (rune?.dmgMult ?? 1) * this.getPvESkillBurstMult();
    const runeRad = rune?.radiusMult ?? 1;
    const runePoise = rune?.poiseMult ?? 1;

    const ps = this.playerState;
    const cls = this.loadout.servantClass;
    const fxSwatch = CLASS_FX_PALETTE[cls];
    const pp = this.playerRig.group.position;
    const casterLock = cls === 'caster' ? this.getCasterHardLockedTarget() : null;
    const cx = casterLock ? casterLock.group.position.x : pp.x;
    const cy = casterLock ? casterLock.group.position.y : pp.y;
    const cz = casterLock ? casterLock.group.position.z : pp.z;
    const hex = fxSwatch.secondary;
    const yaw = Math.atan2(ps.facing.x, ps.facing.z);
    const potency =
      def.potency *
      ((CLASSES[cls].elementPotency ? 1.2 : 1) + (this.mods.elementPotencyBonus ?? 0) * 0.5);
    const burstElectroRefund = burstGem?.element === 'electro' ? burstCost * burstGem.electroBurstRefund : 0;
    this.energy = Math.min(
      100,
      Math.max(0, this.energy - burstCost) + (rune?.energyGainBonus ?? 0) + burstElectroRefund
    );
    this.tryTriggerHydroGemHeal('burst', false);
    const radius = def.radius * runeRad;
    let hits = 0;
    if (cls !== 'caster') {
      this.activeSkillDefIgnore = def.defIgnore ?? 0;
      hits = this.hurtZombies(
        (dx, dz) => Math.hypot(pp.x + dx - cx, pp.z + dz - cz) < radius,
        def.mult * runeDmg,
        def.knock,
        potency,
        runePoise,
        true
      );
      this.activeSkillDefIgnore = 0;
    }

    this.spawnFx('ring', cx, cz, 0, 1, radius, hex, 0.8);
    this.spawnFx('ring', cx, cz, 0, 1, radius * 0.6, fxSwatch.core, 0.55);
    this.spawnFxExt({ kind: 'rune', x: cx, z: cz, s0: 2.0, s1: radius * 0.82, hex, life: 0.95, spinY: 2.0 });
    if (cls !== 'assassin' && cls !== 'caster') {
      this.spawnFxExt({ kind: 'dome', x: cx, z: cz, s0: 1.2, s1: radius * 0.62, hex, life: 0.58 });
    }
    if (casterLock) {
      this.sparkStreaks.burstImplode(cx, cy + 1.5, cz, radius * 0.72, hex, 28, 0.42);
    } else {
      this.sparkStreaks.burstRadial(cx, cy + 1.5, cz, hex, 28, 22, 0.45, -10);
    }

    if (cls === 'saber') {
      this.spawnFxExt({ kind: 'beam', x: pp.x, z: pp.z, rotY: yaw, s0: radius * 0.35, s1: radius * 1.15, hex, secondaryHex: fxSwatch.core, life: 0.58, width: 5.2 });
      this.spawnFxExt({
        kind: 'slashArc',
        x: pp.x,
        y: pp.y + 1.4,
        z: pp.z,
        rotY: yaw - Math.PI * 0.5,
        tiltZ: 0.14,
        s0: 3.0,
        s1: radius * 0.8,
        hex: fxSwatch.secondary,
        secondaryHex: fxSwatch.core,
        life: 0.42,
      });
      for (let p = 0; p < 7; p++) {
        const ang = yaw + (p - 3) * 0.36;
        const d = 2.6 + (p % 2) * 3.0;
        this.spawnFxExt({
          kind: 'lightPillar',
          x: pp.x + Math.sin(ang) * d,
          z: pp.z + Math.cos(ang) * d,
          s0: 2.0,
          s1: 7.5 + (p % 2) * 2.2,
          width: 0.82,
          hex: fxSwatch.secondary,
          secondaryHex: fxSwatch.core,
          life: 0.64,
          delaySec: p * 0.04,
        });
      }
    } else if (cls === 'archer') {
      this.spawnFxExt({ kind: 'rune', x: pp.x, y: pp.y + 6.5, z: pp.z, s0: 3.0, s1: radius * 0.65, hex, life: 0.85, spinY: -2.6 });
      for (let a = 0; a < 8; a++) {
        const ang = (a * Math.PI * 2) / 8 + yaw;
        const dist = radius * (0.25 + (a % 3) * 0.22);
        this.spawnFxExt({
          kind: 'beam',
          x: pp.x + Math.cos(ang) * dist,
          y: pp.y + 8.5,
          z: pp.z + Math.sin(ang) * dist,
          rotY: yaw,
          tiltX: Math.PI * 0.44,
          s0: 2.0,
          s1: 9.2,
          width: 0.48,
          hex: fxSwatch.primary,
          secondaryHex: fxSwatch.core,
          life: 0.42,
          delaySec: a * 0.04,
        });
      }
      this.sparkStreaks.burstRain(pp.x, pp.z, radius * 0.85, hex, 34, 17, 38, 0.52);
    } else if (cls === 'lancer') {
      this.spawnFxExt({
        kind: 'beam',
        x: pp.x - ps.facing.x * 3.0,
        y: pp.y + 6.8,
        z: pp.z - ps.facing.z * 3.0,
        rotY: yaw,
        tiltX: 0.62,
        s0: 2.5,
        s1: 11.0,
        width: 1.8,
        hex: fxSwatch.primary,
        secondaryHex: fxSwatch.accent,
        life: 0.46,
      });
      for (let s = 0; s < 3; s++) {
        this.spawnFxExt({
          kind: 'slashArc',
          x: pp.x,
          y: pp.y + 1.4 + s * 0.7,
          z: pp.z,
          rotY: yaw - Math.PI * 0.5 + s * 1.1,
          tiltZ: 0.42,
          s0: 2.4,
          s1: radius * 0.65,
          hex: s === 1 ? fxSwatch.accent : hex,
          secondaryHex: fxSwatch.core,
          life: 0.34,
          delaySec: s * 0.07,
        });
      }
    } else if (cls === 'rider') {
      const latX = -ps.facing.z * 2.4;
      const latZ = ps.facing.x * 2.4;
      this.spawnFxExt({ kind: 'beam', x: pp.x + latX, z: pp.z + latZ, rotY: yaw, s0: radius * 0.3, s1: radius, hex, secondaryHex: fxSwatch.core, life: 0.52, width: 3.2 });
      this.spawnFxExt({ kind: 'beam', x: pp.x - latX, z: pp.z - latZ, rotY: yaw, s0: radius * 0.3, s1: radius, hex: fxSwatch.accent, secondaryHex: fxSwatch.core, life: 0.52, width: 3.2 });
      this.spawnFxExt({ kind: 'spectralSteed', x: pp.x, z: pp.z, rotY: yaw, s0: 1.35, s1: 1.5, hex: fxSwatch.secondary, secondaryHex: fxSwatch.core, life: 0.78, speed: 22 });
      this.spawnFxExt({ kind: 'spectralSteed', x: pp.x + latX, z: pp.z + latZ, rotY: yaw, s0: 1.15, s1: 1.25, hex: fxSwatch.primary, secondaryHex: fxSwatch.core, life: 0.74, speed: 21, delaySec: 0.07 });
      this.spawnFxExt({ kind: 'spectralSteed', x: pp.x - latX, z: pp.z - latZ, rotY: yaw, s0: 1.15, s1: 1.25, hex: fxSwatch.primary, secondaryHex: fxSwatch.core, life: 0.74, speed: 21, delaySec: 0.07 });
    } else if (cls === 'caster') {
      const burstElNow = this.getSkillElement('burst');
      const boltHex = burstElNow ? ELEMENTS[burstElNow].hex : 0x67e8f9;
      const boltCoreHex = burstElNow ? 0xffffff : 0xf5d0fe;
      const talentDmgNow = this.getTalentDmg('burst');
      const talentPoiseNow = this.getTalentPoise('burst');
      this.spawnFxExt({ kind: 'rune', x: cx, z: cz, s0: 1.8, s1: radius * 0.92, hex: boltHex, life: 1.05, spinY: -3.4 });
      this.spawnFxExt({ kind: 'rune', x: cx, y: cy + 12.8, z: cz, s0: 2.6, s1: radius * 0.72, hex: fxSwatch.secondary, life: 0.95, spinY: 2.8 });
      this.sparkStreaks.burstImplode(cx, cy + 1.6, cz, radius * 0.75, boltHex, 20, 0.36);

      const targetsInAoe: Array<{ z: ZombieEntity; dist: number }> = [];
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.hp <= 0 || !z.group.visible) continue;
        const d = Math.hypot(z.group.position.x - cx, z.group.position.z - cz);
        if (d < radius) {
          targetsInAoe.push({ z, dist: d });
        }
      }
      targetsInAoe.sort((a, b) => a.dist - b.dist);
      hits = targetsInAoe.length;

      if (targetsInAoe.length > 0) {
        for (let i = 0; i < targetsInAoe.length; i++) {
          const z = targetsInAoe[i].z;
          this.pendingLightningStrikes.push({
            delay: Math.min(0.45, i * 0.045),
            zombieId: z.id,
            fallbackX: z.group.position.x,
            fallbackY: getGroundElevation(z.group.position.x, z.group.position.z),
            fallbackZ: z.group.position.z,
            mult: def.mult * runeDmg,
            knock: def.knock,
            potency,
            poiseMult: runePoise,
            defIgnore: def.defIgnore ?? 0,
            hex: boltHex,
            coreHex: boltCoreHex,
            el: burstElNow,
            originSlot: 'burst',
            talentDmg: talentDmgNow,
            talentPoise: talentPoiseNow,
            playSound: i < 6 || i % 2 === 0,
          });
        }
      } else {
        for (let a = 0; a < 5; a++) {
          const ang = (a * Math.PI * 2) / 5 + Math.random() * 0.3;
          const rDist = radius * (0.25 + (a % 2) * 0.32);
          const ax = cx + Math.cos(ang) * rDist;
          const az = cz + Math.sin(ang) * rDist;
          this.pendingLightningStrikes.push({
            delay: a * 0.06,
            zombieId: -1,
            fallbackX: ax,
            fallbackY: getGroundElevation(ax, az),
            fallbackZ: az,
            mult: 0,
            knock: 0,
            potency: 0,
            poiseMult: 0,
            defIgnore: 0,
            hex: boltHex,
            coreHex: boltCoreHex,
            el: null,
            talentDmg: 1,
            talentPoise: 1,
            playSound: false,
          });
        }
      }
    } else if (cls === 'assassin') {
      this.spawnFxExt({ kind: 'shadowDome', x: pp.x, z: pp.z, s0: 1.4, s1: radius * 0.66, hex: fxSwatch.accent, secondaryHex: fxSwatch.core, life: 0.74 });
      for (let s = 0; s < 6; s++) {
        const offAng = yaw + s * 1.05;
        this.spawnFxExt({
          kind: 'slashArc',
          x: pp.x + Math.cos(offAng) * 1.4,
          y: pp.y + 1.25 + (s % 2) * 0.55,
          z: pp.z + Math.sin(offAng) * 1.4,
          rotY: offAng,
          tiltZ: (s % 2 === 0 ? 1 : -1) * (0.48 + s * 0.12),
          s0: 2.5,
          s1: radius * 0.68,
          hex: s % 2 === 0 ? fxSwatch.accent : fxSwatch.core,
          secondaryHex: fxSwatch.core,
          life: 0.28,
          delaySec: s * 0.055,
        });
        this.spawnFxExt({
          kind: 'beam',
          x: pp.x - Math.sin(offAng) * 3.0,
          y: pp.y + 1.6 + (s % 3) * 0.4,
          z: pp.z - Math.cos(offAng) * 3.0,
          rotY: offAng,
          tiltX: (s % 2 === 0 ? 0.26 : -0.22),
          s0: 2.0,
          s1: radius * 0.9,
          width: 0.45,
          hex: fxSwatch.primary,
          secondaryHex: fxSwatch.core,
          life: 0.24,
          delaySec: s * 0.055,
        });
      }
    } else if (cls === 'berserker') {
      this.spawnFx('ring', pp.x, pp.z, 0, 1.5, radius * 0.9, 0xef4444, 0.68);
      this.spawnFxExt({
        kind: 'slashArc',
        x: pp.x,
        y: pp.y + 1.6,
        z: pp.z,
        rotY: yaw - Math.PI * 0.5,
        tiltZ: 1.28,
        s0: 3.2,
        s1: radius * 0.72,
        hex: 0xef4444,
        secondaryHex: fxSwatch.core,
        life: 0.38,
      });
      for (let m = 0; m < 7; m++) {
        const spread = (m - 3) * 0.34;
        const ang = yaw + spread;
        const dist = 2.6 + (m % 2) * 2.5;
        this.spawnFxExt({
          kind: 'magmaSpike',
          x: pp.x + Math.sin(ang) * dist,
          z: pp.z + Math.cos(ang) * dist,
          rotY: ang,
          s0: 0.45,
          s1: 1.75 + (m === 3 ? 0.45 : 0),
          width: 1.3,
          hex: fxSwatch.secondary,
          secondaryHex: fxSwatch.core,
          life: 0.76,
          delaySec: Math.abs(m - 3) * 0.04,
        });
      }
    }

    if (casterLock) {
      this.particles.burstImplode(cx, cy + 1.8, cz, radius * 0.8, hex, 56, 0.4, 0.62);
    } else {
      this.particles.burst(pp.x, pp.y + 2, pp.z, hex, 60, 16);
    }
    this.applyBuffs({
      ...def,
      heal: (def.heal ?? 0) + (rune?.healRatioBonus ?? 0),
    });
    const burstEl = this.getSkillElement('burst');
    const burstVis = burstEl ? ELEMENTS[burstEl] : PLAIN_ELEMENT_VISUAL;
    this.emitFloatText(
      pp.x,
      5.2,
      pp.z,
      burstEl ? `${burstVis.name} ${def.name.replace('Noble Phantasm: ', '')}!` : `${def.name.replace('Noble Phantasm: ', '')}!`,
      burstVis.color,
      1.4
    );
    this.sound.playSkillCast(burstEl ?? undefined, true);
    this.sound.playFinisher();
    this.triggerHitStop(
      computeHitStopSec({
        isFinisher: true,
        hitCount: hits,
        stepWeight: 1.5,
      })
    );
    this.addTrauma(hits > 0 ? 0.92 : 0.6);
    this.cameraController.addZoomPunch(0.15);
    this.cameraController.addDirectionalPunch(ps.facing.x, ps.facing.z, 0.75);
    this.syncHud(true);
  }

  private executeDash(): void {
    if (this.activeZone === 'pvp_arena' && this.pvpPhase !== 'fighting') return;
    const ps = this.playerState;
    if (ps.dashCd > 0 || ps.dashTimer > 0) return;
    if (this.isExhausted || this.stamina < STAMINA_DODGE_COST * 0.5) return;

    this.activeAttackState = null;
    this.playerRig.setAttackPhase('none', 0);
    this.cancelChargeAndParryLoops();
    ps.slashTimer = 0;
    this.playerRig.slashMesh.visible = false;

    if (this.activeZone === 'pvp_arena' && this.pvpMatchId) {
      this.callbacks.onPvpAction?.({
        matchId: this.pvpMatchId,
        kind: 'dash',
        facingX: this.moveDir.x || ps.facing.x,
        facingZ: this.moveDir.z || ps.facing.z,
      });
    }

    this.consumeStamina(STAMINA_DODGE_COST);

    const cdrMult = ps.overdriveTimer > 0 ? 1 - OVERDRIVE_CDR_BONUS : 1;
    ps.dashTimer = PLAYER_DASH_DURATION;
    this.isRecoveringObstacleOverlap = true;
    ps.dashCd = PLAYER_DASH_COOLDOWN * this.mods.dashCooldown * cdrMult;
    ps.invulnTimer = PLAYER_DASH_DURATION + 0.08 + (CLASSES[this.loadout.servantClass].dashInvulnBonus ?? 0);
    this.dashTrailTimer = 0.03;
    this.sound.playDash();
    const elemHex = this.getPrimaryElementHex();
    const dp = this.playerRig.group.position;
    this.particles.burst(dp.x, 0.5, dp.z, elemHex, 8, 5);
    this.sparkStreaks.burstCone(dp.x, dp.y + 0.9, dp.z, -this.moveDir.x, -this.moveDir.z, 0.95, elemHex, 9, 12, 0.24, -4);
    this.spawnFx('ring', dp.x, dp.z, 0, 0.45, 2.1, elemHex, 0.22);
    if (this.afterimages) {
      this.afterimages.spawn(
        dp.x,
        dp.y,
        dp.z,
        this.playerRig.group.rotation.y,
        elemHex,
        1.0,
        0.24
      );
    }

    // Check Perfect Dodge Slow-Mo Counter against winding-up / charging enemies or close projectiles
    const px = this.playerRig.group.position.x;
    const pz = this.playerRig.group.position.z;
    const pdRank = this.fountainBonuses.perfectDodgeRank;
    let minProjDist = Infinity;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.fromEnemy) {
        minProjDist = Math.min(minProjDist, Math.hypot(p.x - px, p.z - pz));
      }
    }
    let pdRes = evaluatePerfectDodge({
      isEnemyWindup: false,
      windupRemainingSec: Infinity,
      isEnemyCharge: false,
      enemyDistance: Infinity,
      nearestProjectileDistance: minProjDist,
      perfectDodgeWindowSec: PERFECT_DODGE_WINDOW_SEC,
      perfectDodgeRank: pdRank,
    });
    if (!pdRes.triggered) {
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (z.hp <= 0 || (z.state !== 'windup' && z.state !== 'charge')) continue;
        const candidate = evaluatePerfectDodge({
          isEnemyWindup: z.state === 'windup',
          windupRemainingSec: z.windupTimer,
          isEnemyCharge: z.state === 'charge',
          enemyDistance: Math.hypot(z.group.position.x - px, z.group.position.z - pz),
          nearestProjectileDistance: minProjDist,
          perfectDodgeWindowSec: PERFECT_DODGE_WINDOW_SEC,
          perfectDodgeRank: pdRank,
        });
        if (candidate.triggered) {
          pdRes = candidate;
          break;
        }
      }
    }

    if (pdRes.triggered) {
      this.stamina = Math.min(this.stats.maxStamina || STAMINA_BASE_MAX, this.stamina + pdRes.staminaRefund);
      this.isExhausted = false;
      this.gainEnergy(pdRes.energyGain);
      this.triggerHitStop(pdRes.hitStopSec);
      this.callbacks.onPerfectDodge?.();
      this.sound.playPerfectDodge();
      this.particles.burst(px, 1.4, pz, 0x38bdf8, 20, 9);
      this.spawnFx('ring', px, pz, 0, 0.55, 4.4, 0x38bdf8, 0.36);
      if (this.afterimages) {
        this.afterimages.spawn(px, this.playerRig.group.position.y, pz, this.playerRig.group.rotation.y, 0x38bdf8, 1.18, 0.36);
      }
      this.cameraController.addZoomPunch(0.11);
      if (pdRank >= 1) {
        this.slowMoTimer = Math.max(this.slowMoTimer, pdRes.slowMoSec);
        this.counterReadySec = Math.max(this.counterReadySec, pdRes.counterWindowSec);
        this.emitFloatText(px, 4.4, pz, 'PERFECT DODGE · COUNTER READY!', '#38bdf8', 1.25);
      } else {
        this.emitFloatText(px, 4.2, pz, 'PERFECT EVADE!', '#38bdf8', 1.1);
      }
    }
  }

  private stepPhysics(dt: number): void {
    if (this.phase !== 'playing') return;

    const ps = this.playerState;
    if (this.portalAutoCooldown > 0) this.portalAutoCooldown = Math.max(0, this.portalAutoCooldown - dt);
    if (this.counterReadySec > 0) this.counterReadySec = Math.max(0, this.counterReadySec - dt);
    if (this.parryActiveTimer > 0) {
      this.parryActiveTimer = Math.max(0, this.parryActiveTimer - dt);
      this.parryElapsedSec += dt;
      if (this.parryActiveTimer <= 0) {
        this.parryElapsedSec = 0;
        this.playerRig.setCombatLoopState('none');
      }
    } else {
      this.parryElapsedSec = 0;
    }
    if (this.saberDefAtkBuffTimer > 0) {
      this.saberDefAtkBuffTimer = Math.max(0, this.saberDefAtkBuffTimer - dt);
      if (this.saberDefAtkBuffTimer <= 0) this.saberDefAtkBonus = 0;
    }
    if (this.archerVolleyRefundCd > 0) {
      this.archerVolleyRefundCd = Math.max(0, this.archerVolleyRefundCd - dt);
    }
    if (this.hydroGemProcCd > 0) {
      this.hydroGemProcCd = Math.max(0, this.hydroGemProcCd - dt);
    }
    if (this.anemoFloatCd > 0) {
      this.anemoFloatCd = Math.max(0, this.anemoFloatCd - dt);
    }
    if (this.gemHealFloatCd > 0) {
      this.gemHealFloatCd = Math.max(0, this.gemHealFloatCd - dt);
    }
    if (this.lancerVelocityTimer > 0) {
      this.lancerVelocityTimer = Math.max(0, this.lancerVelocityTimer - dt);
      if (this.lancerVelocityTimer <= 0) {
        this.lancerVelocityStacks = 0;
        this.lancerTravelAccumM = 0;
      }
    }
    if (this.riderSatchelTimer > 0) {
      this.riderSatchelTimer = Math.max(0, this.riderSatchelTimer - dt);
      if (this.riderSatchelTimer <= 0) {
        this.activeTalentSlot = 'charge';
        const sx = this.riderSatchelX;
        const sz = this.riderSatchelZ;
        const sr = this.riderSatchelRadius;
        const ppNow = this.playerRig.group.position;
        const satHits = this.hurtZombies(
          (dx, dz) => Math.hypot(ppNow.x + dx - sx, ppNow.z + dz - sz) < sr,
          this.riderSatchelDmg,
          this.riderSatchelKnock,
          this.riderSatchelPotency,
          this.riderSatchelPoiseMult,
          true,
          0,
          true
        );
        const rSwatch = CLASS_FX_PALETTE.rider;
        this.spawnFx('ring', sx, sz, 0, sr * 0.3, sr, rSwatch.secondary, 0.42);
        this.spawnFxExt({ kind: 'dome', x: sx, z: sz, s0: 0.8, s1: sr * 0.72, hex: rSwatch.secondary, life: 0.36 });
        this.particles.burst(sx, getGroundElevation(sx, sz) + 1.1, sz, rSwatch.secondary, 22, 10);
        this.addTrauma(satHits > 0 ? 0.38 : 0.22);
        if (satHits > 0) {
          this.gainEnergy(6 * (1 + this.fountainBonuses.overdriveRank * 0.15));
        }
      }
    }

    const maxStam = this.stats.maxStamina || STAMINA_BASE_MAX;
    if (ps.overdriveTimer <= 0 && ps.dashTimer <= 0 && ps.slashTimer <= 0 && this.stamina < maxStam) {
      const regen = STAMINA_REGEN_PER_SEC * this.stats.staminaRegenMult * (this.isExhausted ? STAMINA_EXHAUSTED_REGEN_MULT : 1);
      this.stamina = Math.min(maxStam, this.stamina + regen * dt);
      if (this.isExhausted && this.stamina >= maxStam * 0.25) {
        this.isExhausted = false;
      }
    }

    this.tickStatuses(dt);
    this.updateFx(dt);
    if (this.afterimages) this.afterimages.update(dt);
    if (this.skillCd > 0) this.skillCd = Math.max(0, this.skillCd - dt);
    if (this.hasteTimer > 0) this.hasteTimer = Math.max(0, this.hasteTimer - dt);
    if (this.rageTimer > 0) this.rageTimer = Math.max(0, this.rageTimer - dt);
    if (ps.overdriveTimer <= 0) {
      if (this.getPrimaryElement() === 'dendro' && ps.hp < ps.maxHp) {
        ps.hp = Math.min(ps.maxHp, ps.hp + 0.8 * (CLASSES[this.loadout.servantClass].elementPotency ?? 1) * this.stats.healingMult * dt);
      }
      if (this.activeZone === 'combat_zone' && this.stats.combatHpRegen > 0 && ps.hp < ps.maxHp) {
        ps.hp = Math.min(ps.maxHp, ps.hp + this.stats.combatHpRegen * this.stats.healingMult * dt);
      }
    }

    if (ps.attackCd > 0) ps.attackCd = Math.max(0, ps.attackCd - dt);
    if (this.chainTimer > 0) this.chainTimer = Math.max(0, this.chainTimer - dt);
    if (ps.dashCd > 0) ps.dashCd = Math.max(0, ps.dashCd - dt);
    if (ps.dashTimer > 0) {
      ps.dashTimer = Math.max(0, ps.dashTimer - dt);
      this.dashTrailTimer -= dt;
      if (this.dashTrailTimer <= 0 && this.afterimages) {
        this.dashTrailTimer = 0.045;
        this.afterimages.spawn(
          this.playerRig.group.position.x,
          this.playerRig.group.position.y,
          this.playerRig.group.position.z,
          this.playerRig.group.rotation.y,
          this.counterReadySec > 0 ? 0x38bdf8 : this.getPrimaryElementHex(),
          0.92,
          0.22
        );
      }
    }
    if (ps.overdriveTimer > 0) {
      ps.overdriveTimer = Math.max(0, ps.overdriveTimer - dt);
      if (ps.overdriveTimer <= 0) {
        this.overdriveStaminaReplenishesLeft = 0;
        this.syncMusicState();
        this.syncHud(true);
      } else if (this.activeZone !== 'park_lobby') {
        const lowHpFloor = ps.maxHp * OVERDRIVE_LOW_HP_STOP_RATIO;
        ps.hp = Math.max(lowHpFloor, ps.hp - ps.hp * OVERDRIVE_HP_DRAIN_RATE_PER_SEC * dt);
        if (ps.hp <= lowHpFloor) {
          this.endOverdriveEarlyLowHp();
        }
      }
    }
    if (ps.invulnTimer > 0) ps.invulnTimer = Math.max(0, ps.invulnTimer - dt);
    if (ps.comboTimer > 0) {
      ps.comboTimer -= dt;
      if (ps.comboTimer <= 0) {
        ps.combo = 0;
        this.syncMusicState();
      }
    }

    let attackHopOffset = 0;
    if (ps.slashTimer > 0) {
      ps.slashTimer -= dt;
      const st = this.curStep;
      const ovAtkCdMult = ps.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1;
      const dur = (st?.dur ?? 0.16) * ovAtkCdMult;
      const t = Math.min(1, Math.max(0, 1 - ps.slashTimer / dur));
      const e = 1 - (1 - t) * (1 - t); // ease-out for snappy strikes
      const lerp = (r: [number, number]) => r[0] + (r[1] - r[0]) * e;
      const rig = this.playerRig;
      if (st && (!this.activeAttackState || this.activeAttackState.impactFired)) {
        if (st.hop && st.hop > 0) {
          attackHopOffset = Math.sin(t * Math.PI) * st.hop;
        }
        rig.slashMesh.scale.set(st.slash.sx * (0.85 + t * 0.25), 1, st.slash.sz * (0.85 + t * 0.25));
        const tiltX = st.slash.tilt?.[0] ?? 0;
        const tiltZ = st.slash.tilt?.[1] ?? 0;
        rig.slashMesh.rotation.set(tiltX, -Math.PI * 0.5 + lerp(st.slash.rot), tiltZ, 'YXZ');
        rig.slashMat.uniforms.uProgress.value = t;
        rig.slashMat.uniforms.uTime.value = this.elapsed;
        rig.slashMat.uniforms.uOpacity.value = st.slash.opacity * (1 - t * 0.45);
        rig.slashCoreMat.opacity = st.slash.opacity * (1 - t * 0.4);
      }
      if (ps.slashTimer <= 0) {
        rig.slashMesh.visible = false;
      }
    }

    // System 6: Rust/Wasm Linear-Memory Projectiles Simulation & Collision
    this.projWakeTick = (this.projWakeTick + 1) % 3;
    const projCount = Math.min(this.projectiles.length, MAX_WASM_PROJS);
    if (projCount > 0) {
      const {
        prX,
        prZ,
        prVx,
        prVz,
        prLife,
        prRad,
        prPierce,
        prFlags,
        prEventOut,
        prHitZIdx,
        zX,
        zZ,
        zRad,
        zHp,
      } = wasmKernels;
      const zCount = Math.min(this.zombies.length, wasmKernels.maxZombies);
      for (let j = 0; j < zCount; j++) {
        const z = this.zombies[j];
        zX[j] = z.group.position.x;
        zZ[j] = z.group.position.z;
        zRad[j] = z.radius;
        zHp[j] = z.group.visible ? z.hp : 0;
      }
      const casterLock = this.getCasterHardLockedTarget();
      for (let i = 0; i < projCount; i++) {
        const p = this.projectiles[i];
        if (p.autoTarget && !p.fromEnemy) {
          let target = this.findLivingZombieById(p.targetZombieId);
          if (casterLock && p.kind === 'orb' && !p.hitZombieIds.has(casterLock.id)) {
            target = casterLock;
            p.targetZombieId = casterLock.id;
          } else if (!target || p.hitZombieIds.has(target.id)) {
            if (p.kind === 'orb' && !casterLock) {
              target = this.pickDistributedCasterOrbTarget(p.x, p.z, p.hitZombieIds, p.id, target ? target.id : -1);
            } else {
              target = this.pickNearestLivingZombie(p.x, p.z, p.hitZombieIds, target ? target.id : -1);
            }
            p.targetZombieId = target ? target.id : -1;
          }
          let tx = 0;
          let ty = p.y;
          let tz = 0;
          let hasTargetPos = false;
          if (target) {
            tx = target.group.position.x;
            ty = target.group.position.y + 1.25;
            tz = target.group.position.z;
            hasTargetPos = true;
          } else if (this.activeZone === 'pvp_arena' && this.pvpOpponentUid) {
            const oppPos = this.remotePlayers?.getAvatarPosition(this.pvpOpponentUid);
            if (oppPos) {
              tx = oppPos.x;
              ty = oppPos.y + 1.25;
              tz = oppPos.z;
              hasTargetPos = true;
            }
          }
          const isMissile = p.kind === 'orb' && p.maxSpeed !== undefined;
          if (isMissile) {
            const age = (p.age ?? 0) + dt;
            p.age = age;
            const bSpd = p.baseSpeed ?? 8.5;
            const mSpd = p.maxSpeed ?? 26;
            const accelT = Math.min(1, age / 0.42);
            p.speed = bSpd + (mSpd - bSpd) * accelT * accelT;
          }
          if (hasTargetPos) {
            const dx = tx - p.x;
            const dz = tz - p.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.05) {
              const spd = p.speed > 0 ? p.speed : 14;
              let desiredDirX = dx / dist;
              let desiredDirZ = dz / dist;
              if (isMissile && dist > 3.2) {
                const age = p.age ?? 0;
                const curveBias = (p.missileCurve ?? 0) * Math.max(0, 1 - age / 0.52);
                const sway = Math.sin(age * 16 + p.id) * 0.08 * Math.max(0, 1 - age / 0.9);
                const perpX = -desiredDirZ;
                const perpZ = desiredDirX;
                const mix = curveBias + sway;
                desiredDirX += perpX * mix;
                desiredDirZ += perpZ * mix;
                const dNorm = Math.hypot(desiredDirX, desiredDirZ) || 1;
                desiredDirX /= dNorm;
                desiredDirZ /= dNorm;
              }
              const desiredVx = desiredDirX * spd;
              const desiredVz = desiredDirZ * spd;
              const turnRate = p.homingRate > 0 ? p.homingRate : 14;
              let turnAlpha: number;
              if (isMissile) {
                const age = p.age ?? 0;
                const ramp = age < 0.09 ? 0.16 : Math.min(1, (age - 0.09) / 0.24);
                turnAlpha = dist < 3.6 ? 1 : Math.min(1, dt * turnRate * (0.28 + 0.92 * ramp));
              } else {
                turnAlpha = dist < 4.0 ? 1 : Math.min(1, dt * turnRate);
              }
              const nvx = p.vx + (desiredVx - p.vx) * turnAlpha;
              const nvz = p.vz + (desiredVz - p.vz) * turnAlpha;
              const nSpd = Math.hypot(nvx, nvz);
              if (nSpd > 0.001) {
                p.vx = (nvx / nSpd) * spd;
                p.vz = (nvz / nSpd) * spd;
              } else {
                p.vx = desiredVx;
                p.vz = desiredVz;
              }
              p.group.rotation.y = Math.atan2(p.vx, p.vz);
            }
            if (isMissile) {
              const age = p.age ?? 0;
              const vy = (p.launchVy ?? 0) - dt * 11.5;
              p.launchVy = vy;
              const arcY = p.y + vy * dt;
              const pullStrength = dist < 3.6 ? 14 : 3.5 + Math.min(10, age * 18);
              const diveY = p.y + (ty - p.y) * Math.min(1, dt * pullStrength);
              const blend = Math.min(1, age / 0.24);
              const nextY = arcY * (1 - blend) + diveY * blend;
              const groundFloor = getGroundElevation(p.x, p.z) + 0.55;
              const clampedY = nextY < groundFloor ? groundFloor : nextY;
              const horizSpd = Math.hypot(p.vx, p.vz) || 1;
              p.group.rotation.x = Math.max(-0.55, Math.min(0.55, -Math.atan2((clampedY - p.y) / Math.max(dt, 0.008), horizSpd)));
              p.y = clampedY;
            } else {
              p.y += (ty - p.y) * Math.min(1, dt * 10);
            }
          } else if (isMissile) {
            const age = p.age ?? 0;
            const vy = (p.launchVy ?? 0) - dt * 9.5;
            p.launchVy = vy;
            const spd = p.speed > 0 ? p.speed : 14;
            const curSpd = Math.hypot(p.vx, p.vz) || 1;
            p.vx = (p.vx / curSpd) * spd;
            p.vz = (p.vz / curSpd) * spd;
            const nextY = Math.max(getGroundElevation(p.x, p.z) + 0.55, p.y + vy * dt * Math.max(0.2, 1 - age * 0.5));
            p.y = nextY;
            p.group.rotation.y = Math.atan2(p.vx, p.vz);
          }
        }
        prX[i] = p.x;
        prZ[i] = p.z;
        prVx[i] = p.vx;
        prVz[i] = p.vz;
        prLife[i] = p.life;
        prRad[i] = p.radius;
        prPierce[i] = p.pierceLeft;
        prFlags[i] =
          (p.fromEnemy ? PR_FLAG_FROM_ENEMY : 0) |
          (p.hitZombieIds.size > 0 ? PR_FLAG_HAS_PRIOR_HITS : 0);
      }

      wasmKernels.stepProjectiles(
        projCount,
        zCount,
        dt,
        this.playerRig.group.position.x,
        this.playerRig.group.position.z,
        PLAYER_RADIUS
      );

      let zombieGridReady = false;
      const applyProjHitZombie = (p: ProjectileEntity, z: ZombieEntity, projIdx: number): boolean => {
        const projSlot: TalentSlot = p.originSlot ?? 'normal';
        p.hitZombieIds.add(z.id);
        p.pierceLeft--;
        this.gainSlotEnergy(2, projSlot);
        let projDmg = p.damage;
        let isSweetCrit = false;
        if (p.kind === 'arrow' && this.loadout.servantClass === 'archer') {
          const ppNow = this.playerRig.group.position;
          const distFromPlayer = Math.hypot(z.group.position.x - ppNow.x, z.group.position.z - ppNow.z);
          if (distFromPlayer >= 8 && distFromPlayer <= 18) {
            const sweetCritChance = Math.min(1, this.stats.critRate + 0.25);
            if (Math.random() < sweetCritChance) {
              isSweetCrit = true;
              projDmg = p.damage * (1 + this.stats.critDmg);
            }
            if (this.archerVolleyRefundCd <= 0) {
              this.archerVolleyRefundCd = 0.16;
              const maxStam = this.stats.maxStamina || STAMINA_BASE_MAX;
              this.stamina = Math.min(maxStam, this.stamina + 8);
            }
          }
        }
        const projGem = this.getSlotGemSpec(projSlot);
        this.activeGemDefIgnore = projGem?.element === 'geo' ? projGem.geoDefIgnore : 0;
        const dmg = this.applyDamageAndStagger(z, projDmg, 16, 0, 0, 0);
        this.activeGemDefIgnore = 0;
        const projEl = p.element !== undefined ? p.element : this.getSkillElement(projSlot);
        if (projEl !== null) {
          this.applyElementOnHit(
            z,
            projEl,
            (CLASSES[this.loadout.servantClass].elementPotency ?? 1) + (this.mods.elementPotencyBonus ?? 0),
            projDmg,
            ps
          );
        }
        const pSpdDir = Math.hypot(p.vx, p.vz) || 1;
        this.applyGemEffectsOnHit(projSlot, z, dmg, p.vx / pSpdDir, p.vz / pSpdDir);
        this.particles.burst(p.x, p.y, p.z, isSweetCrit ? 0xfef08a : p.colorHex, isSweetCrit ? 12 : 8, 7);
        const pSpd = Math.hypot(p.vx, p.vz) || 1;
        this.sparkStreaks.burstCone(p.x, p.y, p.z, p.vx / pSpd, p.vz / pSpd, 1.25, isSweetCrit ? 0xfef08a : p.colorHex, 6, 15, 0.22, -8);
        this.spawnFx('ring', p.x, p.z, 0, 0.25, 1.35, isSweetCrit ? 0xfbbf24 : p.colorHex, 0.2);
        this.emitFloatText(
          z.group.position.x,
          z.kind === 'boss' ? 4.4 : 3.2,
          z.group.position.z,
          `${isSweetCrit ? 'CRIT ' : ''}-${dmg}`,
          isSweetCrit ? '#f97316' : '#facc15',
          isSweetCrit ? 1.12 : 0.95
        );
        if (z.hp <= 0) {
          this.killZombie(z);
        }
        if (p.pierceLeft <= 0) {
          this.entityPools.releaseProjectile(p);
          this.projectiles.splice(projIdx, 1);
          return true;
        }
        return false;
      };

      for (let i = projCount - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life = prLife[i];
        p.x = prX[i];
        p.z = prZ[i];
        p.group.position.set(p.x, p.y, p.z);
        if (p.kind === 'acid' || p.kind === 'bone_shard') {
          p.mesh.rotation.x += dt * 7;
          p.mesh.rotation.y += dt * 5;
        } else if (p.kind === 'orb') {
          const pulse = 0.92 + Math.sin(this.elapsed * 16 + p.id) * 0.14;
          p.coreMesh.scale.setScalar(0.58 * pulse);
          p.haloMesh.rotation.z += dt * 6.0;
          p.haloMesh.rotation.x += dt * 3.5;
        }
        if (p.kind === 'orb' && !p.fromEnemy && p.maxSpeed !== undefined) {
          this.particles.spawnMote(
            p.x,
            p.y,
            p.z,
            -p.vx * 0.14 + (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.5) * 0.9,
            -p.vz * 0.14 + (Math.random() - 0.5) * 1.4,
            p.colorHex,
            0.24,
            0.2
          );
        } else if ((this.projWakeTick + i) % 3 === 0) {
          if (casterLock && !p.fromEnemy) {
            const ldx = casterLock.group.position.x - p.x;
            const ldy = casterLock.group.position.y + 1.25 - p.y;
            const ldz = casterLock.group.position.z - p.z;
            const invT = 1 / 0.18;
            this.particles.spawnMote(
              p.x,
              p.y,
              p.z,
              ldx * invT * 0.65,
              ldy * invT * 0.65 + 9 * 0.18,
              ldz * invT * 0.65,
              p.colorHex,
              p.kind === 'wave' ? 0.52 : 0.34,
              0.18
            );
          } else {
            this.particles.spawnMote(
              p.x,
              p.y,
              p.z,
              -p.vx * 0.08 + (Math.random() - 0.5) * 1.2,
              0.4,
              -p.vz * 0.08 + (Math.random() - 0.5) * 1.2,
              p.colorHex,
              p.kind === 'wave' ? 0.52 : 0.34,
              0.18
            );
          }
        }

        const evt = prEventOut[i];
        if ((evt & PR_EVT_EXPIRED) !== 0) {
          if (p.fromEnemy && p.spawnBilePool && (evt & PR_EVT_IN_PLAZA) === 0 && this.bilePools.length < 6) {
            const pool = this.entityPools.acquireBilePool(p.x, getGroundElevation(p.x, p.z), p.z, p.damage);
            this.bilePools.push(pool);
          }
          this.entityPools.releaseProjectile(p);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (p.fromEnemy) {
          if ((evt & PR_EVT_HIT_PLAZA) !== 0) {
            this.particles.burst(p.x, p.y, p.z, p.colorHex, 6, 5);
            this.entityPools.releaseProjectile(p);
            this.projectiles.splice(i, 1);
            continue;
          }
          if ((evt & PR_EVT_HIT_PLAYER) !== 0) {
            const riderLowSlideEvade =
              this.loadout.servantClass === 'rider' &&
              this.activeAttackState?.step.id === 'rider_l3' &&
              !p.spawnBilePool;
            if (riderLowSlideEvade) {
              this.emitFloatText(this.playerRig.group.position.x, 3.6, this.playerRig.group.position.z, 'LOW SLIDE!', '#38bdf8', 0.95);
            } else if (ps.invulnTimer <= 0) {
              this.damagePlayer(p.damage);
            }
            if (p.spawnBilePool && this.bilePools.length < 6) {
              const pool = this.entityPools.acquireBilePool(p.x, getGroundElevation(p.x, p.z), p.z, p.damage);
              this.bilePools.push(pool);
            }
            this.particles.burst(p.x, p.y, p.z, p.colorHex, 10, 6);
            this.entityPools.releaseProjectile(p);
            this.projectiles.splice(i, 1);
          }
          continue;
        }

        if ((evt & (PR_EVT_HIT_ZOMBIE | PR_EVT_MULTI_CANDIDATE)) === 0) {
          continue;
        }

        if ((evt & PR_EVT_MULTI_CANDIDATE) === 0) {
          const zIdx = prHitZIdx[i];
          const z = zIdx >= 0 ? this.zombies[zIdx] : undefined;
          if (z && z.hp > 0 && z.group.visible && !p.hitZombieIds.has(z.id)) {
            applyProjHitZombie(p, z, i);
          }
          continue;
        }

        if (!zombieGridReady) {
          zombieGridReady = true;
          this.zombieGrid.clear();
          for (let k = 0; k < this.zombies.length; k++) {
            const z = this.zombies[k];
            if (z.hp > 0) {
              this.zombieGrid.insert(z, z.group.position.x, z.group.position.z);
            }
          }
        }
        const nearbyCount = this.zombieGrid.queryRadius(p.x, p.z, p.radius + 2.0, this.zombieQueryScratch);
        for (let j = 0; j < nearbyCount; j++) {
          const z = this.zombieQueryScratch[j];
          if (z.hp <= 0 || !z.group.visible || p.hitZombieIds.has(z.id)) continue;
          const maxHitR = p.radius + z.radius;
          if (fastDistSq2D(z.group.position.x - p.x, z.group.position.z - p.z) <= maxHitR * maxHitR) {
            if (applyProjHitZombie(p, z, i)) {
              break;
            }
          }
        }
      }
    }

    // System 6: Rust/Wasm EXP Orbs simulation & magnet collection -> banked directly as Fountain EXP
    const px = this.playerRig.group.position.x;
    const pz = this.playerRig.group.position.z;
    const magRadius = this.mods.magnetRadius ?? 19.5;
    const orbCount = Math.min(this.expOrbs.length, MAX_WASM_ORBS);
    if (orbCount > 0) {
      const { orbX, orbZ, orbY, orbPhase, orbCollected } = wasmKernels;
      for (let i = 0; i < orbCount; i++) {
        const orb = this.expOrbs[i];
        orbX[i] = orb.x;
        orbZ[i] = orb.z;
        orbPhase[i] = orb.phase;
      }
      wasmKernels.stepExpOrbs(orbCount, dt, px, pz, magRadius);
      let frameExpCollected = 0;
      let lastCollectedX = px;
      let lastCollectedZ = pz;
      for (let i = orbCount - 1; i >= 0; i--) {
        const orb = this.expOrbs[i];
        orb.x = orbX[i];
        orb.z = orbZ[i];
        orb.phase = orbPhase[i];
        orb.mesh.rotation.y += dt * 2.8;
        orb.mesh.rotation.x = ((orbY[i] - 0.45) / 0.15) * 0.2;
        orb.group.position.set(orb.x, orbY[i], orb.z);

        if (orbCollected[i] === 1) {
          frameExpCollected += orb.value;
          lastCollectedX = orb.x;
          lastCollectedZ = orb.z;
          this.entityPools.releaseExpOrb(orb);
          this.expOrbs.splice(i, 1);
        }
      }

      if (frameExpCollected > 0) {
        this.savedBankedExp += frameExpCollected;
        this.callbacks.onGainExp?.(frameExpCollected);
        this.sound.playPickup();
        this.particles.burst(lastCollectedX, 1.2, lastCollectedZ, 0x38bdf8, 8, 6);
        this.emitFloatText(lastCollectedX, 2.5, lastCollectedZ, `+${frameExpCollected} EXP`, '#38bdf8', 0.95);
        this.syncHud(true);
      }
    }

    if (ps.hitFlash > 0) {
      ps.hitFlash -= dt;
      if (ps.hitFlash <= 0) this.setPlayerFlash(false);
    }

    const kx = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    const ky = (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) - (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0);
    const ix = kx + this.joyVec.x;
    const iy = ky + this.joyVec.y;
    const len = Math.hypot(ix, iy);

    let moving = false;
    if (len > 0.06) {
      moving = true;
      const nx = ix / Math.max(1, len);
      const ny = iy / Math.max(1, len);
      if (this.isLobbyPerspectiveMode()) {
        const fwdX = Math.sin(this.lobbyOrbitYaw);
        const fwdZ = Math.cos(this.lobbyOrbitYaw);
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const wx = rightX * nx - fwdX * ny;
        const wz = rightZ * nx - fwdZ * ny;
        const wLen = Math.hypot(wx, wz) || 1;
        this.moveDir.set(wx / wLen, 0, wz / wLen);
      } else {
        const wx = nx - ny;
        const wz = nx + ny;
        const wLen = Math.hypot(wx, wz) || 1;
        this.moveDir.set(wx / wLen, 0, wz / wLen);
      }
    }

    if (this.activeAttackState) {
      const st = this.activeAttackState;
      st.elapsedSec += dt;
      if (st.elapsedSec < st.windupSec) {
        this.playerRig.setAttackPhase('windup', st.elapsedSec / Math.max(0.001, st.windupSec));
      } else if (st.elapsedSec < st.windupSec + st.activeSec) {
        if (st.splitsFired === 0) {
          st.impactFired = true;
          st.splitsFired = 1;
          this.fireAttackImpact(st, 0);
        }
        while (st.splitsFired < st.splitCount) {
          const splitTime =
            st.windupSec + (st.activeSec * 0.78 * st.splitsFired) / Math.max(1, st.splitCount - 1);
          if (st.elapsedSec < splitTime) break;
          const nextIdx = st.splitsFired;
          st.splitsFired++;
          this.fireAttackImpact(st, nextIdx);
        }
        this.playerRig.setAttackPhase('active', (st.elapsedSec - st.windupSec) / Math.max(0.001, st.activeSec));
      } else if (st.elapsedSec < st.windupSec + st.activeSec + st.recoverySec) {
        while (st.splitsFired < st.splitCount) {
          const nextIdx = st.splitsFired;
          st.impactFired = true;
          st.splitsFired++;
          this.fireAttackImpact(st, nextIdx);
        }
        this.playerRig.setAttackPhase(
          'recovery',
          (st.elapsedSec - st.windupSec - st.activeSec) / Math.max(0.001, st.recoverySec)
        );
      } else {
        while (st.splitsFired < st.splitCount) {
          const nextIdx = st.splitsFired;
          st.impactFired = true;
          st.splitsFired++;
          this.fireAttackImpact(st, nextIdx);
        }
        this.activeAttackState = null;
        this.berserkerHitDuringSwing = false;
        this.playerRig.setAttackPhase('none', 0);
      }
    }

    if (this.attackHeld) {
      const chargeDef = CHARGE_ATTACKS[this.loadout.servantClass];
      const chargeRune = this.getResolvedRune('charge');
      const ovAtkCdMult = ps.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1;
      const chargeHoldScale = (chargeRune?.cdMult ?? 1) * ovAtkCdMult;
      const holdSec = chargeDef.holdSec * chargeHoldScale;
      this.attackChargeTimer += dt;

      if (chargeDef.mode === 'channel') {
        if (this.isChannelingCharge) {
          this.chargeChannelTickTimer -= dt;
          if (this.chargeChannelTickTimer <= 0) {
            const tickCost = ps.overdriveTimer > 0 ? 7 : 12;
            if (this.isExhausted || this.stamina < tickCost) {
              this.isChannelingCharge = false;
              this.chargeHoldVisualActive = false;
              this.attackHeld = false;
              this.attackChargeTimer = 0;
              this.playerRig.setCombatLoopState('none');
            } else {
              this.consumeStamina(tickCost);
              this.castChannelTick(chargeDef);
              this.chargeChannelTickTimer = Math.max(0.12, (chargeDef.tickSec ?? 0.2) * ovAtkCdMult);
            }
          }
        } else if (this.attackChargeTimer >= holdSec && ps.attackCd <= 0) {
          const tickCost = ps.overdriveTimer > 0 ? 7 : 12;
          if (!this.isExhausted && this.stamina >= tickCost) {
            this.isChannelingCharge = true;
            this.chargeHoldVisualActive = true;
            this.playerRig.setCombatLoopState('channel');
            this.consumeStamina(tickCost);
            this.castChannelTick(chargeDef);
            this.chargeChannelTickTimer = Math.max(0.12, (chargeDef.tickSec ?? 0.2) * ovAtkCdMult);
          } else {
            this.attackHeld = false;
            this.attackChargeTimer = 0;
            this.playerRig.setCombatLoopState('none');
          }
        } else if (this.attackChargeTimer > 0.16 && !this.chargeHoldVisualActive) {
          this.chargeHoldVisualActive = true;
          this.playerRig.setCombatLoopState('charge_hold');
        }
      } else if (chargeDef.mode === 'two_tier') {
        const tier1Sec = (chargeDef.tier1Sec ?? 0.38) * chargeHoldScale;
        const tier2Sec = (chargeDef.tier2Sec ?? 0.72) * chargeHoldScale;
        if (!this.chargeTier1Cued && this.attackChargeTimer >= tier1Sec) {
          this.chargeTier1Cued = true;
          const pp = this.playerRig.group.position;
          this.spawnFx('ring', pp.x, pp.z, 0, 0.35, 1.8, chargeDef.color, 0.2);
          this.sound.playSlash(0, this.loadout.element);
        }
        if (this.attackChargeTimer >= tier2Sec && ps.attackCd <= 0) {
          this.attackChargeTimer = 0;
          this.chargeVfxTimer = 0;
          this.chargeTier1Cued = false;
          this.chargeHoldVisualActive = false;
          this.playerRig.setCombatLoopState('none');
          this.inputBuffer.clear();
          this.castChargeAttack(chargeDef.tier2Mult ?? chargeDef.mult, CHARACTER_MOVESETS[this.loadout.servantClass].chargeReleaseClip);
        } else if (ps.attackCd <= 0 && this.attackChargeTimer < 0.16) {
          if (this.inputBuffer.peekLatest(performance.now()) !== 'attack') {
            this.bufferInput('attack');
          }
        } else if (this.attackChargeTimer > 0.16 && !this.chargeHoldVisualActive) {
          this.chargeHoldVisualActive = true;
          this.playerRig.setCombatLoopState('charge_hold');
        }
      } else {
        if (this.attackChargeTimer >= holdSec && ps.attackCd <= 0) {
          this.attackChargeTimer = 0;
          this.chargeVfxTimer = 0;
          this.chargeHoldVisualActive = false;
          this.playerRig.setCombatLoopState('none');
          this.inputBuffer.clear();
          this.castChargeAttack();
        } else if (ps.attackCd <= 0 && this.attackChargeTimer < 0.16) {
          if (this.inputBuffer.peekLatest(performance.now()) !== 'attack') {
            this.bufferInput('attack');
          }
        } else if (this.attackChargeTimer > 0.16 && !this.chargeHoldVisualActive) {
          this.chargeHoldVisualActive = true;
          this.playerRig.setCombatLoopState('charge_hold');
        }
      }

      if (this.attackHeld && this.attackChargeTimer > 0.16 && !this.isChannelingCharge) {
        this.chargeVfxTimer -= dt;
        if (this.chargeVfxTimer <= 0) {
          this.chargeVfxTimer = 0.085;
          const pp = this.playerRig.group.position;
          const casterLockHold = this.getCasterHardLockedTarget();
          if (casterLockHold) {
            const lx = casterLockHold.group.position.x;
            const ly = casterLockHold.group.position.y + 1.25;
            const lz = casterLockHold.group.position.z;
            this.sparkStreaks.burstImplode(lx, ly, lz, Math.max(2.2, casterLockHold.radius * 2.2), chargeDef.color, 5, 0.26);
            this.particles.burstImplode(lx, ly, lz, Math.max(1.8, casterLockHold.radius * 2.0), chargeDef.color, 3, 0.24, 0.44);
          } else {
            this.sparkStreaks.burstImplode(pp.x, pp.y + 1.15, pp.z, 2.2, chargeDef.color, 4, 0.28);
            this.particles.spawnMote(
              pp.x + (Math.random() - 0.5) * 1.1,
              pp.y + 0.5,
              pp.z + (Math.random() - 0.5) * 1.1,
              0,
              2.8,
              0,
              chargeDef.color,
              0.42,
              0.26
            );
          }
        }
      }
    } else {
      this.attackChargeTimer = 0;
      this.chargeVfxTimer = 0;
    }

    const burstCost = BURSTS[this.loadout.servantClass].energyCost ?? 100;
    const allowedActions = this.allowedActionsScratch;
    allowedActions.length = 0;
    if (ps.dashCd <= 0 && ps.dashTimer <= 0) allowedActions.push('dodge');
    if (this.energy >= burstCost && ps.dashTimer <= 0) allowedActions.push('ultimate');
    if (this.skillCd <= 0 && ps.dashTimer <= 0) allowedActions.push('skill1');
    if (ps.attackCd <= 0 && ps.dashTimer <= 0 && (!this.attackHeld || this.attackChargeTimer < 0.16)) {
      allowedActions.push('attack');
    }

    if (allowedActions.length > 0) {
      const buffered = this.inputBuffer.consume(allowedActions, performance.now());
      if (buffered === 'dodge') {
        this.executeDash();
      } else if (buffered === 'attack') {
        this.executeAttack();
      } else if (buffered === 'skill1') {
        this.castSkill();
      } else if (buffered === 'ultimate') {
        this.castBurst();
      }
    }

    const activeTarget = this.resolveActiveTarget();
    const casterLockFrame =
      this.loadout.servantClass === 'caster' &&
      this.hardLockedTargetId !== null &&
      activeTarget &&
      activeTarget.id === this.hardLockedTargetId
        ? activeTarget
        : null;

    if (casterLockFrame && this.phase === 'playing' && this.activeZone !== 'park_lobby') {
      this.casterLockParticleTimer -= dt;
      if (this.casterLockParticleTimer <= 0) {
        this.casterLockParticleTimer = 0.08;
        const fxSwatch = CLASS_FX_PALETTE.caster;
        const tx = casterLockFrame.group.position.x;
        const ty = casterLockFrame.group.position.y + 1.25;
        const tz = casterLockFrame.group.position.z;
        const rad = Math.max(1.2, casterLockFrame.radius * 1.7);
        this.particles.burstImplode(tx, ty, tz, rad, fxSwatch.secondary, 2, 0.24, 0.44);
        this.sparkStreaks.burstImplode(tx, ty, tz, rad + 0.25, fxSwatch.core, 2, 0.24);
      }
    } else {
      this.casterLockParticleTimer = 0;
    }

    // Update 3D ground Lock-On Reticle
    if (activeTarget && this.phase === 'playing') {
      this.targetReticle.group.visible = true;
      this.targetReticle.setMode(this.hardLockedTargetId !== null);
      const tx = activeTarget.group.position.x;
      const tz = activeTarget.group.position.z;
      this.targetReticle.group.position.set(tx, getGroundElevation(tx, tz), tz);
      const rScale = Math.max(0.95, activeTarget.radius * 1.25) * (1 + Math.sin(this.elapsed * 4.2) * 0.06);
      this.targetReticle.outerRing.scale.setScalar(rScale);
      this.targetReticle.innerGroup.scale.setScalar(rScale);
      this.targetReticle.innerGroup.rotation.y += dt * (this.hardLockedTargetId !== null ? 3.2 : 1.6);
    } else {
      this.targetReticle.group.visible = false;
    }

    // Update 360-degree zombie threat direction arrows around character
    if (this.threatIndicators) {
      this.threatIndicators.update(
        this.playerRig.group.position,
        this.zombies,
        this.activeZone === 'park_lobby',
        this.elapsed
      );
    }

    const inLobby = this.activeZone === 'park_lobby';
    if (inLobby && ps.hp < ps.maxHp) {
      ps.hp = Math.min(ps.maxHp, ps.hp + PLAZA_HEAL_RATE * dt);
    }

    const pvpFrozen = this.activeZone === 'pvp_arena' && this.pvpPhase !== 'fighting';
    const ovMoveMult = ps.overdriveTimer > 0 ? 1 + OVERDRIVE_MOVE_SPEED_BONUS : 1;
    const riderOvDashMult = ps.overdriveTimer > 0 && this.loadout.servantClass === 'rider' ? 1.4 : 1;
    const moveSpeed = pvpFrozen
      ? 0
      : ps.dashTimer > 0
      ? PLAYER_DASH_SPEED * Math.min(1.25, this.mods.speed * this.stats.moveSpeedMult * ovMoveMult) * riderOvDashMult
      : moving
      ? PLAYER_SPEED *
        this.mods.speed *
        this.stats.moveSpeedMult *
        ovMoveMult *
        (this.hasteTimer > 0 ? 1.35 : 1) *
        Math.min(1, len)
      : 0;
    const playerPos = this.playerRig.group.position;
    if (moveSpeed > 0) {
      const stepDist = moveSpeed * dt;
      playerPos.x += this.moveDir.x * stepDist;
      playerPos.z += this.moveDir.z * stepDist;
      if (this.loadout.servantClass === 'lancer' && this.activeZone === 'combat_zone') {
        this.lancerTravelAccumM += stepDist;
        if (this.lancerTravelAccumM >= 1.5) {
          const gained = Math.floor(this.lancerTravelAccumM / 1.5);
          this.lancerTravelAccumM -= gained * 1.5;
          this.lancerVelocityStacks = Math.min(5, this.lancerVelocityStacks + gained);
          this.lancerVelocityTimer = 5.0;
        }
      }
    }
    if (ps.dashTimer > 0) {
      this.isRecoveringObstacleOverlap = true;
      this.resolveCollisions(playerPos, PLAYER_RADIUS, false, true);
    } else if (this.isRecoveringObstacleOverlap) {
      // Keep buildings, walls, and boundaries hard-solid every frame
      this.resolveCollisions(playerPos, PLAYER_RADIUS, false, true);
      const sx = playerPos.x;
      const sz = playerPos.z;
      this.resolveCollisions(playerPos, PLAYER_RADIUS, false, false);
      const odx = playerPos.x - sx;
      const odz = playerPos.z - sz;
      const dist = Math.hypot(odx, odz);
      if (dist > 0.004) {
        const maxPush = 16 * dt;
        if (dist > maxPush) {
          const step = maxPush / dist;
          playerPos.x = sx + odx * step;
          playerPos.z = sz + odz * step;
        }
        this.resolveCollisions(playerPos, PLAYER_RADIUS, false, true);
      } else {
        this.isRecoveringObstacleOverlap = false;
      }
    } else if (moveSpeed > 0) {
      this.resolveCollisions(playerPos, PLAYER_RADIUS, false, false);
    }

    // Apply server-authoritative PvP knockback velocity impulse on the Floating Sky Arena
    if (this.activeZone === 'pvp_arena' && Math.hypot(this.pvpKnockVelX, this.pvpKnockVelZ) > 0.08) {
      this.playerRig.group.position.x += this.pvpKnockVelX * dt;
      this.playerRig.group.position.z += this.pvpKnockVelZ * dt;
      this.playerRig.group.position.y = 0;
      const damp = Math.exp(-5.4 * dt);
      this.pvpKnockVelX *= damp;
      this.pvpKnockVelZ *= damp;
    } else if (this.activeZone === 'pvp_arena') {
      this.pvpKnockVelX = 0;
      this.pvpKnockVelZ = 0;
      this.playerRig.group.position.y = 0;
    }

    // Sprint footstep dust / elemental wisps when running
    if (moveSpeed > 5.8 && ps.dashTimer <= 0) {
      this.footstepMoteTimer -= dt;
      if (this.footstepMoteTimer <= 0) {
        this.footstepMoteTimer = 0.11;
        const pp = this.playerRig.group.position;
        const footHex =
          ps.overdriveTimer > 0
            ? 0xfbbf24
            : this.activeZone === 'combat_zone'
            ? this.getPrimaryElementHex()
            : 0xe2e8f0;
        if (casterLockFrame) {
          const tx = casterLockFrame.group.position.x;
          const ty = casterLockFrame.group.position.y + 1.25;
          const tz = casterLockFrame.group.position.z;
          this.particles.burstImplode(tx, ty, tz, Math.max(1.2, casterLockFrame.radius * 1.5), footHex, 2, 0.22, 0.36);
        } else {
          this.particles.spawnMote(
            pp.x + (Math.random() - 0.5) * 0.45,
            pp.y + 0.18,
            pp.z + (Math.random() - 0.5) * 0.45,
            -this.moveDir.x * 1.4 + (Math.random() - 0.5) * 0.8,
            1.35 + Math.random() * 0.7,
            -this.moveDir.z * 1.4 + (Math.random() - 0.5) * 0.8,
            footHex,
            0.36,
            0.22
          );
        }
      }
    } else {
      this.footstepMoteTimer = 0;
    }

    // Decoupled kiting aim: keep facing locked target during attacks/hard-lock; otherwise face movement
    if (activeTarget && (ps.slashTimer > 0 || this.attackHeld || this.hardLockedTargetId !== null)) {
      const dx = activeTarget.group.position.x - this.playerRig.group.position.x;
      const dz = activeTarget.group.position.z - this.playerRig.group.position.z;
      const dLen = Math.hypot(dx, dz);
      if (dLen > 0.05) {
        ps.facing.set(dx / dLen, 0, dz / dLen);
        this.playerRig.group.rotation.y = Math.atan2(ps.facing.x, ps.facing.z);
      }
    } else if (moving && ps.slashTimer <= 0) {
      ps.facing.copy(this.moveDir);
      this.playerRig.group.rotation.y = Math.atan2(ps.facing.x, ps.facing.z);
    }

    let yawDelta = this.playerRig.group.rotation.y - this.prevPlayerYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevPlayerYaw = this.playerRig.group.rotation.y;
    this.playerRig.updateAnimation(dt, moveSpeed, ps.dashTimer > 0, yawDelta);

    const sockets = this.playerRig.getActiveSockets();
    if (sockets && (this.activeAttackState?.impactFired || ps.slashTimer > 0) && ps.dashTimer <= 0) {
      const fxSwatch = CLASS_FX_PALETTE[this.loadout.servantClass];
      this.weaponRibbonTrail?.setColors(
        ps.overdriveTimer > 0 ? 0xfbbf24 : fxSwatch.primary,
        ps.overdriveTimer > 0 ? 0xfef9c3 : fxSwatch.core
      );
      sockets.weapon_base_R.getWorldPosition(this.ribbonBaseScratch);
      sockets.weapon_tip_R.getWorldPosition(this.ribbonTipScratch);
      this.weaponRibbonTrail?.pushEdge(this.ribbonBaseScratch, this.ribbonTipScratch, 0.14);
    }
    if (ps.dashTimer > 0 && this.dashRibbonTrail) {
      const dashHex = this.counterReadySec > 0 ? 0x38bdf8 : this.getPrimaryElementHex();
      this.dashRibbonTrail.setColors(dashHex, 0xe0f2fe);
      this.ribbonBaseScratch.copy(this.playerRig.group.position);
      this.ribbonBaseScratch.y += 1.05;
      this.dashRibbonTrail.pushCenter(this.ribbonBaseScratch, 0.42, 0.2);
    }

    // Emit local movement/animation state to multiplayer server
    const animState: PlayerAnimState =
      ps.dashTimer > 0
        ? 'dash'
        : ps.slashTimer > 0
        ? 'attack'
        : moveSpeed > 5.8
        ? 'run'
        : moveSpeed > 0.45
        ? 'walk'
        : 'idle';
    if (this.activeZone === 'pvp_arena' && this.pvpMatchId && this.pvpPhase === 'fighting') {
      this.callbacks.onPvpMove?.({
        matchId: this.pvpMatchId,
        x: this.playerRig.group.position.x,
        z: this.playerRig.group.position.z,
        rotY: this.playerRig.group.rotation.y,
        speed: moveSpeed,
        isDashing: ps.dashTimer > 0,
        animState,
      });
    } else if (this.activeZone === 'park_lobby') {
      this.callbacks.onLocalMove?.({
        x: this.playerRig.group.position.x,
        y: this.playerRig.group.position.y,
        z: this.playerRig.group.position.z,
        rotY: this.playerRig.group.rotation.y,
        speed: moveSpeed,
        isDashing: ps.dashTimer > 0,
        animState,
        hp: ps.hp,
        maxHp: ps.maxHp,
      });
    }

    // Check Portal Proximity & Automatic Gate Teleportation (debounced by portalAutoCooldown)
    const curX = this.playerRig.group.position.x;
    const curZ = this.playerRig.group.position.z;
    if (this.activeZone !== 'pvp_arena' && this.zoneTransitionTarget === null && this.portalAutoCooldown <= 0) {
      if (this.activeZone === 'park_lobby') {
        const distExit = Math.hypot(curX - PARK_EXIT_PORTAL.x, curZ - PARK_EXIT_PORTAL.z);
        if (distExit < 2.2) {
          this.enterCombatZone();
        }
      } else {
        const distReturn = Math.hypot(curX - COMBAT_RETURN_PORTAL.x, curZ - COMBAT_RETURN_PORTAL.z);
        if (distReturn < 2.4) {
          this.returnToParkLobby();
        }
      }
    }

    // Smoothly recover squash & stretch and animate orbiting elemental sigils + rotating rune aura
    this.playerRig.group.scale.lerp(_unitScale, Math.min(1, dt * 14));
    const feverRatio = ps.overdriveTimer > 0 ? 1 : Math.min(1, ps.combo / 18);
    this.playerRig.elementalAuraGroup.rotation.y += dt * (2.2 + feverRatio * 4.2);
    this.playerRig.elementalAuraGroup.position.y = 0.1 + Math.sin(this.elapsed * 3.5) * 0.1;

    const showBattleAura =
      this.activeZone === 'combat_zone' &&
      (ps.overdriveTimer > 0 || this.counterReadySec > 0 || ps.combo >= 6);
    this.playerRig.battleAuraMesh.visible = showBattleAura;
    if (showBattleAura) {
      const auraColor =
        ps.overdriveTimer > 0
          ? 0xfbbf24
          : this.counterReadySec > 0
          ? 0x38bdf8
          : this.getPrimaryElementHex();
      this.playerRig.battleAuraMat.uniforms.uColor.value.setHex(auraColor);
      this.playerRig.battleAuraMat.uniforms.uTime.value = this.elapsed;
      this.playerRig.battleAuraMat.uniforms.uProgress.value = 0.28;
      this.playerRig.battleAuraMat.uniforms.uOpacity.value =
        ps.overdriveTimer > 0 || this.counterReadySec > 0 ? 0.85 : 0.48;
      const pulse = 0.94 + Math.sin(this.elapsed * 9.5) * 0.08;
      this.playerRig.battleAuraMesh.scale.setScalar(pulse);
      this.playerRig.battleAuraMesh.rotation.y += dt * 1.45;
    }

    this.playerRig.group.position.y =
      getGroundElevation(this.playerRig.group.position.x, this.playerRig.group.position.z) + attackHopOffset;

    // Strictly enforce Safe Lobby: zero combat hazards, zombies, or waves simulate inside Park Lobby
    if (inLobby) return;

    // System 6: Rust/Wasm corrosive floor bile pools (Pustule Bloat zone denial)
    const bpCount = Math.min(this.bilePools.length, MAX_WASM_BILE_POOLS);
    if (bpCount > 0) {
      const { bpX, bpZ, bpRad, bpLife, bpTickCd, bpEventOut } = wasmKernels;
      for (let i = 0; i < bpCount; i++) {
        const pool = this.bilePools[i];
        bpX[i] = pool.x;
        bpZ[i] = pool.z;
        bpRad[i] = pool.radius;
        bpLife[i] = pool.life;
        bpTickCd[i] = pool.tickCd;
      }
      wasmKernels.stepBilePools(
        bpCount,
        dt,
        this.playerRig.group.position.x,
        this.playerRig.group.position.z,
        PLAYER_RADIUS,
        ps.invulnTimer > 0 ? 1 : 0
      );
      for (let i = bpCount - 1; i >= 0; i--) {
        const pool = this.bilePools[i];
        pool.life = bpLife[i];
        pool.tickCd = bpTickCd[i];
        const evt = bpEventOut[i];
        if (evt === BP_EVT_EXPIRED) {
          this.entityPools.releaseBilePool(pool);
          this.bilePools.splice(i, 1);
          continue;
        }
        pool.mesh.scale.setScalar(0.85 + Math.sin(this.elapsed * 5 + i) * 0.08);
        if (evt === BP_EVT_DAMAGE) {
          this.damagePlayer(pool.damage);
        }
      }
    }

    // Check progressive wave completion & Apo Shard grants
    this.checkWaveProgression(dt);
    if (this.phase !== 'playing') return;

    this.pickupSpawnTimer -= dt;
    if (this.pickupSpawnTimer <= 0) {
      this.pickupSpawnTimer = 8.5 + Math.random() * 4.5;
      this.spawnStreetPickup();
    }
    // System 6: Rust/Wasm street pickups bobbing & collection
    const pkCount = Math.min(this.pickups.length, MAX_WASM_PICKUPS);
    if (pkCount > 0) {
      const { pkX, pkZ, pkY, pkPhase, pkCollected } = wasmKernels;
      for (let i = 0; i < pkCount; i++) {
        const p = this.pickups[i];
        pkX[i] = p.x;
        pkZ[i] = p.z;
        pkPhase[i] = p.phase;
      }
      wasmKernels.stepPickups(
        pkCount,
        dt,
        this.playerRig.group.position.x,
        this.playerRig.group.position.z
      );
      for (let i = pkCount - 1; i >= 0; i--) {
        const p = this.pickups[i];
        p.phase = pkPhase[i];
        p.group.position.y = pkY[i];
        p.group.rotation.y += dt * 1.6;
        if (pkCollected[i] === 1) {
          this.sound.playPickup();
          if (p.kind === 'medkit') {
            const healAmt = Math.round(28 * this.stats.healingMult);
            ps.hp = Math.min(ps.maxHp, ps.hp + healAmt);
            this.emitFloatText(p.x, 2.5, p.z, `+${healAmt} HP`, '#4ade80', 1.1);
          } else {
            this.gainEnergy(30);
            ps.score += 100;
            this.emitFloatText(p.x, 2.5, p.z, 'BURST +30%', '#fbbf24', 1.1);
          }
          this.particles.burst(p.x, 1.0, p.z, p.kind === 'medkit' ? 0x4ade80 : 0xfbbf24, 12, 6);
          this.entityPools.releasePickup(p);
          this.pickups.splice(i, 1);
          this.syncHud(true);
        }
      }
    }

    // System 1: Rust/Wasm Linear-Memory Monster AI FSM, Swarm Director & Steering
    const aiCount = Math.min(this.zombies.length, wasmKernels.maxZombies);
    if (aiCount > 0) {
      const {
        zX,
        zZ,
        zRad,
        zId,
        zKind,
        zState,
        zFlags,
        zSpeed,
        zHp,
        zMaxHp,
        zDamage,
        zAttackCd,
        zWindupTimer,
        zRecoveryTimer,
        zStaggerTimer,
        zWailBuffTimer,
        zWanderTimer,
        zWanderAngle,
        zFlankSign,
        zFlankSwitch,
        zLungeX,
        zLungeZ,
        zRotY,
        zMoveSpd,
        zActionOut,
        zTelegraphScale,
      } = wasmKernels;

      for (let i = 0; i < aiCount; i++) {
        const z = this.zombies[i];
        zX[i] = z.group.position.x;
        zZ[i] = z.group.position.z;
        zRad[i] = z.radius;
        zId[i] = z.id;
        zKind[i] =
          z.kind === 'stalker'
            ? ZKIND_STALKER
            : z.kind === 'bloat'
            ? ZKIND_BLOAT
            : z.kind === 'husk'
            ? ZKIND_HUSK
            : z.kind === 'shrieker'
            ? ZKIND_SHRIEKER
            : z.kind === 'boss'
            ? ZKIND_BOSS
            : ZKIND_SHAMBLER;
        zState[i] =
          z.state === 'chase'
            ? ZSTATE_CHASE
            : z.state === 'windup'
            ? ZSTATE_WINDUP
            : z.state === 'charge'
            ? ZSTATE_CHARGE
            : z.state === 'recovery'
            ? ZSTATE_RECOVERY
            : z.state === 'staggered'
            ? ZSTATE_STAGGERED
            : ZSTATE_WANDER;
        zFlags[i] =
          (z.bossSkillToggle ? ZFLAG_SKILL_TOGGLE : 0) |
          (z.bossSummonedHalf ? ZFLAG_BOSS_SUMMONED_HALF : 0);
        zSpeed[i] = z.speed;
        zHp[i] = z.hp;
        zMaxHp[i] = z.maxHp;
        zDamage[i] = z.damage;
        zAttackCd[i] = z.attackCd;
        zWindupTimer[i] = z.windupTimer;
        zRecoveryTimer[i] = z.recoveryTimer;
        zStaggerTimer[i] = z.staggerTimer;
        zWailBuffTimer[i] = z.wailBuffTimer;
        zWanderTimer[i] = z.wanderTimer;
        zWanderAngle[i] = z.wanderAngle;
        zFlankSign[i] = z.flankSign;
        zFlankSwitch[i] = z.flankSwitchTimer;
        const chargeDir = z.kind === 'stalker' ? z.lungeDir : z.bossChargeDir ?? z.lungeDir;
        zLungeX[i] = chargeDir.x;
        zLungeZ[i] = chargeDir.z;
        zRotY[i] = z.group.rotation.y;
      }

      const useFlowField = this.activeZone === 'combat_zone' ? 1 : 0;
      if (useFlowField) {
        wasmKernels.computeFlowField(this.playerRig.group.position.x, this.playerRig.group.position.z);
      }

      this.aiRngSeed = wasmKernels.stepMonsterAI(
        aiCount,
        dt,
        this.playerRig.group.position.x,
        this.playerRig.group.position.z,
        ps.invulnTimer > 0 ? 1 : 0,
        ps.wave,
        this.aiRngSeed,
        useFlowField
      );

      for (let i = aiCount - 1; i >= 0; i--) {
        const z = this.zombies[i];
        if (z.kind === 'boss') {
          if (z.eliteCrown) z.eliteCrown.rotation.y += dt * 2.4;
          if (z.hitFlash > 0) {
            z.hitFlash -= dt;
            const flashing = z.hitFlash > 0;
            for (const fm of z.flashMeshes) {
              fm.mesh.material = flashing ? this.palette.hitFlash : fm.defaultMat;
            }
          }
          tickEntityPoiseDecay(z, dt);
          const prevBossState = z.state;
          const bossRes = stepBossEntityStateMachine(
            z,
            dt,
            this.playerRig.group.position.x,
            this.playerRig.group.position.z,
            ps.invulnTimer > 0,
            this.registry
          );
          const bossDist = Math.hypot(
            z.group.position.x - this.playerRig.group.position.x,
            z.group.position.z - this.playerRig.group.position.z
          );
          if (prevBossState !== 'windup' && z.state === 'windup') {
            this.sound.playMonsterSound('boss', 'windup', bossDist);
          }
          for (let eIdx = 0; eIdx < bossRes.events.length; eIdx++) {
            const ev = bossRes.events[eIdx];
            if (ev.type === 'phase_transition') {
              this.sound.playMonsterSound('boss', 'roar', bossDist);
              const pPhase = ev.phase ?? z.bossPhase ?? 2;
              const pCfg = BOSS_PHASE_CONFIGS[pPhase];
              this.emitFloatText(
                z.group.position.x,
                5.5,
                z.group.position.z,
                `PHASE ${pPhase} · ${(ev.label ?? pCfg.label).toUpperCase()}!`,
                '#ff0055',
                1.45
              );
              this.spawnFx('ring', z.group.position.x, z.group.position.z, 0, 1.0, 6.2, pCfg.auraHex, 0.55);
              this.particles.burst(z.group.position.x, 2.2, z.group.position.z, pCfg.auraHex, 28, 12);
              this.addTrauma(0.65);
            } else if (ev.type === 'summon_adds') {
              this.sound.playMonsterSound('boss', 'roar', bossDist);
              if (this.zombies.length < 10) this.spawnEnemySpec({ kind: 'stalker', tier: 'runt' }, ps.wave);
              if (this.zombies.length < 10) this.spawnEnemySpec({ kind: 'shambler', tier: 'standard' }, ps.wave);
            } else if (ev.type === 'ground_slam') {
              this.sound.playMonsterSound('boss', 'attack', bossDist);
              const zx = z.group.position.x;
              const zz = z.group.position.z;
              const slamR = ev.radius ?? 5.6;
              const slamColor = BOSS_PHASE_CONFIGS[ev.phase ?? z.bossPhase ?? 1].auraHex;
              this.spawnFx('ring', zx, zz, 0, 0.9, slamR, slamColor, 0.48);
              this.particles.burst(zx, 1.2, zz, slamColor, 28, 10);
              this.addTrauma(0.6);
              const dPlayer = Math.hypot(
                this.playerRig.group.position.x - zx,
                this.playerRig.group.position.z - zz
              );
              if (dPlayer <= slamR + 0.3 && ps.invulnTimer <= 0) {
                this.damagePlayer(Math.round(z.damage * 1.25 * (ev.damageMult ?? 1)), z);
              }
            } else if (ev.type === 'charge_hit') {
              this.sound.playMonsterSound('boss', 'attack', bossDist);
              if (ps.invulnTimer <= 0) {
                this.damagePlayer(Math.round(z.damage * 1.15 * (ev.damageMult ?? 1)), z);
              }
            } else if (ev.type === 'radial_nova') {
              this.sound.playMonsterSound('boss', 'attack', bossDist);
              const zx = z.group.position.x;
              const zz = z.group.position.z;
              const novaR = ev.radius ?? 6.5;
              const novaColor = BOSS_PHASE_CONFIGS[ev.phase ?? z.bossPhase ?? 2].auraHex;
              const projCountNova = ev.projectileCount ?? 6;
              this.spawnFx('ring', zx, zz, 0, 1.1, novaR, novaColor, 0.55);
              this.particles.burst(zx, 1.8, zz, novaColor, 32, 12);
              this.addTrauma(0.55);
              for (let pIdx = 0; pIdx < projCountNova; pIdx++) {
                const ang = (pIdx / projCountNova) * Math.PI * 2;
                const shard = this.entityPools.acquireProjectile(
                  zx + Math.sin(ang) * 1.1,
                  1.6,
                  zz + Math.cos(ang) * 1.1,
                  Math.sin(ang),
                  Math.cos(ang),
                  10.5,
                  Math.round(z.damage * (ev.damageMult ?? 1)),
                  'bone_shard',
                  novaColor,
                  true
                );
                this.projectiles.push(shard);
              }
              const dPlayer = Math.hypot(
                this.playerRig.group.position.x - zx,
                this.playerRig.group.position.z - zz
              );
              if (dPlayer <= novaR * 0.72 && ps.invulnTimer <= 0) {
                this.damagePlayer(Math.round(z.damage * (ev.damageMult ?? 1)), z);
              }
            }
          }
          updateZombieAnimation(z, dt, bossRes.moveSpd, this.elapsed, false);
          continue;
        }

        z.group.position.x = zX[i];
        z.group.position.z = zZ[i];
        z.group.rotation.y = zRotY[i];
        const prevState = z.state;
        const stCode = zState[i];
        z.state =
          stCode === ZSTATE_CHASE
            ? 'chase'
            : stCode === ZSTATE_WINDUP
            ? 'windup'
            : stCode === ZSTATE_CHARGE
            ? 'charge'
            : stCode === ZSTATE_RECOVERY
            ? 'recovery'
            : stCode === ZSTATE_STAGGERED
            ? 'staggered'
            : 'wander';
        const distToPlayer = Math.hypot(
          z.group.position.x - this.playerRig.group.position.x,
          z.group.position.z - this.playerRig.group.position.z
        );
        if (prevState !== 'windup' && z.state === 'windup') {
          this.sound.playMonsterSound(z.kind, 'windup', distToPlayer);
        }
        const fl = zFlags[i];
        z.bossSkillToggle = (fl & ZFLAG_SKILL_TOGGLE) !== 0;
        z.bossSummonedHalf = (fl & ZFLAG_BOSS_SUMMONED_HALF) !== 0;
        z.attackCd = zAttackCd[i];
        z.windupTimer = zWindupTimer[i];
        z.recoveryTimer = zRecoveryTimer[i];
        z.staggerTimer = zStaggerTimer[i];
        z.wailBuffTimer = zWailBuffTimer[i];
        z.wanderTimer = zWanderTimer[i];
        z.wanderAngle = zWanderAngle[i];
        z.flankSign = zFlankSign[i];
        z.flankSwitchTimer = zFlankSwitch[i];
        if (z.kind === 'stalker') {
          z.lungeDir.set(zLungeX[i], 0, zLungeZ[i]);
        } else if (z.bossChargeDir) {
          z.bossChargeDir.set(zLungeX[i], 0, zLungeZ[i]);
        }

        tickEntityPoiseDecay(z, dt);
        if (z.eliteCrown) z.eliteCrown.rotation.y += dt * 2.4;
        if (z.hitFlash > 0) {
          z.hitFlash -= dt;
          const flashing = z.hitFlash > 0;
          for (const fm of z.flashMeshes) {
            fm.mesh.material = flashing ? this.palette.hitFlash : fm.defaultMat;
          }
        }

        const act = zActionOut[i];
        if (z.telegraphRing) {
          const isStalkerWindup = z.kind === 'stalker' && z.state === 'windup';
          const teleVis = (act & ZACT_BIT_TELEGRAPH_VIS) !== 0 || isStalkerWindup;
          z.telegraphRing.visible = teleVis;
          if (teleVis) {
            z.telegraphRing.scale.setScalar(z.kind === 'stalker' ? 1 : zTelegraphScale[i]);
            const mat = z.telegraphRing.material as THREE.ShaderMaterial;
            if (mat.uniforms?.uTime) mat.uniforms.uTime.value = this.elapsed;
            if (mat.uniforms?.uProgress) {
              const windupMax =
                z.kind === 'bloat' ? 0.75 : z.kind === 'shrieker' ? 0.9 : z.kind === 'stalker' ? 0.55 : 0.85;
              mat.uniforms.uProgress.value = THREE.MathUtils.clamp(1 - z.windupTimer / windupMax, 0, 1);
            }
          }
        }

        if ((act & ZACT_BIT_BOSS_SUMMON) !== 0) {
          this.sound.playMonsterSound(z.kind, 'roar', distToPlayer);
          if (this.zombies.length < 10) this.spawnEnemySpec({ kind: 'stalker', tier: 'runt' }, ps.wave);
          if (this.zombies.length < 10) this.spawnEnemySpec({ kind: 'shambler', tier: 'standard' }, ps.wave);
          this.emitFloatText(z.group.position.x, 5.4, z.group.position.z, 'ALPHA ENRAGED!', '#ff0055', 1.35);
          this.addTrauma(0.5);
        }

        const actCode = act & ZACT_MASK_CODE;
        if (actCode === ZACT_FIRE_ACID) {
          this.sound.playMonsterSound(z.kind, 'attack', distToPlayer);
          const ax = zLungeX[i];
          const az = zLungeZ[i];
          const acid = this.entityPools.acquireProjectile(
            z.group.position.x + ax * 1.0,
            1.45,
            z.group.position.z + az * 1.0,
            ax,
            az,
            9.5,
            z.damage,
            'acid',
            0x84cc16,
            true,
            true
          );
          this.projectiles.push(acid);
        } else if (actCode === ZACT_NECROTIC_WAIL) {
          this.sound.playMonsterSound(z.kind, 'attack', distToPlayer);
          const zx = z.group.position.x;
          const zz = z.group.position.z;
          this.spawnFx('ring', zx, zz, 0, 0.8, 5.5, 0xa855f7, 0.52);
          this.particles.burst(zx, 1.8, zz, 0xa855f7, 16, 8);
          this.emitFloatText(zx, 3.8, zz, 'NECROTIC WAIL!', '#c084fc', 1.1);
        } else if (actCode === ZACT_FIRE_BONE_VOLLEY) {
          this.sound.playMonsterSound(z.kind, 'attack', distToPlayer);
          const zx = z.group.position.x;
          const zz = z.group.position.z;
          const baseAngle = Math.atan2(zLungeX[i], zLungeZ[i]);
          for (let s = -1; s <= 1; s++) {
            const ang = baseAngle + s * 0.24;
            const shard = this.entityPools.acquireProjectile(
              zx + Math.sin(ang) * 0.9,
              1.75,
              zz + Math.cos(ang) * 0.9,
              Math.sin(ang),
              Math.cos(ang),
              11.0,
              z.damage,
              'bone_shard',
              0xc084fc,
              true
            );
            this.projectiles.push(shard);
          }
        } else if (actCode === ZACT_GROUND_SLAM) {
          this.sound.playMonsterSound(z.kind, 'attack', distToPlayer);
          const zx = z.group.position.x;
          const zz = z.group.position.z;
          const slamR = 3.4;
          const slamColor = 0xef4444;
          this.spawnFx('ring', zx, zz, 0, 0.9, slamR, slamColor, 0.48);
          this.particles.burst(zx, 1.2, zz, slamColor, 16, 10);
          this.addTrauma(0.32);
          const dPlayer = Math.hypot(
            this.playerRig.group.position.x - zx,
            this.playerRig.group.position.z - zz
          );
          if (dPlayer <= slamR + 0.3 && ps.invulnTimer <= 0) {
            this.damagePlayer(Math.round(z.damage * 1.1), z);
          }
        } else if (actCode === ZACT_CLAW_STRIKE) {
          this.sound.playMonsterSound(z.kind, 'attack', distToPlayer);
          if (ps.invulnTimer <= 0) this.damagePlayer(z.damage, z);
        } else if (actCode === ZACT_CHARGE_HIT) {
          this.sound.playMonsterSound(z.kind, 'attack', distToPlayer);
          if (ps.invulnTimer <= 0) this.damagePlayer(Math.round(z.damage * 1.15), z);
        }

        const camDistSq = fastDistSq2D(
          z.group.position.x - this.cameraController.target.x,
          z.group.position.z - this.cameraController.target.z
        );
        const skipFarLimbTrig = camDistSq > 1024 && ((this.frames + i) & 3) !== 0;
        updateZombieAnimation(z, dt, zMoveSpd[i], this.elapsed, skipFarLimbTrig);
      }
    }

    // O(n) WASM Spatial-Hash Zombie Separation + World/Plaza Collision Resolution
    const totalZ = this.zombies.length;
    if (totalZ > 0) {
      const zCount = Math.min(totalZ, wasmKernels.maxZombies);
      const zX = wasmKernels.zX;
      const zZ = wasmKernels.zZ;
      const zRad = wasmKernels.zRad;
      const zId = wasmKernels.zId;
      for (let i = 0; i < zCount; i++) {
        const z = this.zombies[i];
        zX[i] = z.group.position.x;
        zZ[i] = z.group.position.z;
        zRad[i] = z.radius;
        zId[i] = z.id;
      }

      const sepMinX = WORLD_BOUNDS.minX - 16;
      const sepMinZ = WORLD_BOUNDS.minZ - 16;
      const sepCols = Math.max(1, Math.ceil((WORLD_BOUNDS.maxX + 16 - sepMinX) / 8));
      const sepRows = Math.max(1, Math.ceil((WORLD_BOUNDS.maxZ + 16 - sepMinZ) / 8));
      wasmKernels.stepZombieSeparation(zCount, 8, sepMinX, sepMinZ, sepCols, sepRows);
      if (this.activeZone !== 'pvp_arena') {
        wasmKernels.resolveZombiesCollisionBatch(zCount, 1);
      }

      for (let i = 0; i < zCount; i++) {
        const z = this.zombies[i];
        z.group.position.x = zX[i];
        z.group.position.z = zZ[i];
        z.group.position.y =
          this.activeZone === 'pvp_arena' ? 0 : wasmKernels.groundElevation(zX[i], zZ[i]);
      }
      for (let i = zCount; i < totalZ; i++) {
        const z = this.zombies[i];
        this.resolveCollisions(z.group.position, z.radius, true);
        z.group.position.y =
          this.activeZone === 'pvp_arena' ? 0 : wasmKernels.groundElevation(z.group.position.x, z.group.position.z);
      }
    }
  }

  private damagePlayer(amount: number, attacker?: ZombieEntity): void {
    const ps = this.playerState;
    if (this.loadout.servantClass === 'rider' && this.activeAttackState?.step.id === 'rider_l3') {
      this.emitFloatText(
        this.playerRig.group.position.x,
        3.6,
        this.playerRig.group.position.z,
        'LOW SLIDE!',
        '#38bdf8',
        0.95
      );
      return;
    }
    if (this.parryActiveTimer > 0) {
      const attackerInSwingOrWindup = Boolean(
        attacker &&
          (attacker.parryableWindow ||
            attacker.state === 'windup' ||
            attacker.state === 'charge' ||
            attacker.state === 'attack')
      );
      const skillDefForParry = SKILLS[this.loadout.servantClass];
      const parryRes = evaluateParryWindow({
        parryActiveSec: this.parryActiveTimer,
        parryElapsedSec: this.parryElapsedSec,
        perfectParryWindowSec: skillDefForParry.perfectParryWindowSec ?? 0.15,
        attackerInSwingOrWindup,
        incomingDamage: amount,
        attackerPoiseMax: attacker?.maxStagger ?? 100,
      });
      if (parryRes.parried) {
        this.parryActiveTimer = 0;
        this.parryElapsedSec = 0;
        this.playerRig.setCombatLoopState('none');
        const cls = this.loadout.servantClass;
        const skillDef = SKILLS[cls];
        const msSet = CHARACTER_MOVESETS[cls];
        if (msSet.skills.skill1.altAnimClip) {
          this.playerRig.playClip(msSet.skills.skill1.altAnimClip, 0.38);
        }
        if (cls === 'saber' && parryRes.isPerfectParry) {
          this.gainSigil(3);
          const maxStam = this.stats.maxStamina || STAMINA_BASE_MAX;
          this.stamina = Math.min(maxStam, this.stamina + 15);
          this.saberDefAtkBuffTimer = 6.0;
          this.saberDefAtkBonus = this.stats.def * 0.35;
          this.chainIdx = 3;
          this.chainTimer = 2.0;
        }
        this.counterReadySec = Math.max(this.counterReadySec, parryRes.counterWindowSec);
        const riposteEnergy = skillDef.altEnergyGain ?? parryRes.energyGain;
        this.gainSlotEnergy(riposteEnergy, 'parry', false);
        this.anemoCastStamGained = 0;
        this.tryTriggerHydroGemHeal('parry', false);
        this.triggerHitStop(parryRes.hitStopSec);
        this.sound.playPerfectDodge();
        const pp = this.playerRig.group.position;
        const fx = ps.facing.x;
        const fz = ps.facing.z;
        const yaw = Math.atan2(fx, fz);
        const riposteMult = skillDef.altMult ?? 1.1;
        const waveLen = cls === 'saber' ? (skillDef.len ?? 10) : 14;
        const waveWidth = cls === 'saber' ? (skillDef.width ?? 2.6) : 3.6;
        const potency = (CLASSES[cls].elementPotency ?? 1) + (this.mods.elementPotencyBonus ?? 0);
        this.activeTalentSlot = 'parry';
        this.hurtZombies(
          (dx, dz) => {
            const f = dx * fx + dz * fz;
            const lat = Math.abs(dx * fz - dz * fx);
            return f > -0.5 && f < waveLen && lat < waveWidth;
          },
          riposteMult,
          5.5,
          potency,
          1.4,
          true
        );
        const fxSwatch = CLASS_FX_PALETTE[cls];
        this.spawnFxExt({
          kind: 'slashArc',
          x: pp.x + fx * 1.6,
          y: pp.y + 1.3,
          z: pp.z + fz * 1.6,
          rotY: yaw - Math.PI * 0.5,
          tiltX: 0.14,
          tiltZ: -0.45,
          s0: 2.2,
          s1: 5.0,
          hex: parryRes.isPerfectParry ? 0xfbbf24 : fxSwatch.secondary,
          secondaryHex: fxSwatch.core,
          life: 0.32,
        });
        this.spawnFx(
          'ring',
          pp.x,
          pp.z,
          0,
          0.55,
          3.8,
          parryRes.isPerfectParry ? 0xfbbf24 : 0x38bdf8,
          0.34
        );
        this.particles.burst(pp.x, 1.5, pp.z, 0xfbbf24, 18, 9);
        this.emitFloatText(
          pp.x,
          4.5,
          pp.z,
          parryRes.isPerfectParry ? 'PERFECT PARRY · RIPOSTE!' : 'PARRY · RIPOSTE!',
          parryRes.isPerfectParry ? '#fbbf24' : '#38bdf8',
          1.3
        );
        if (attacker && attacker.hp > 0 && parryRes.reflectedPoiseDamage > 0) {
          const poiseRes = applyEntityPoiseHit(attacker, parryRes.reflectedPoiseDamage);
          if (poiseRes.poiseBroken) {
            this.emitFloatText(
              attacker.group.position.x,
              attacker.kind === 'boss' ? 4.9 : 3.6,
              attacker.group.position.z,
              'POISE BROKEN!',
              '#fde047',
              1.25
            );
            this.particles.burst(
              attacker.group.position.x,
              1.8,
              attacker.group.position.z,
              0xfacc15,
              16,
              8
            );
          }
        }
        this.syncHud(true);
        if (parryRes.mitigatedDamage <= 0) return;
        amount = parryRes.mitigatedDamage;
      }
    }

    amount = wasmKernels.computePlayerDamageTaken(
      amount,
      this.mods.damageTaken,
      this.stats.damageTakenMult,
      this.stats.def
    );
    ps.hp = Math.max(0, ps.hp - amount);
    ps.hitFlash = 0.18;
    ps.combo = 0;
    this.setPlayerFlash(true);
    const berserkerHyperArmor =
      this.loadout.servantClass === 'berserker' && this.activeAttackState !== null;
    if (berserkerHyperArmor) {
      this.berserkerHitDuringSwing = true;
    } else {
      this.playerRig.playHitReact();
    }
    this.addTrauma(berserkerHyperArmor ? 0.38 : 0.62);
    this.sound.playPlayerHurt();
    this.emitFloatText(
      this.playerRig.group.position.x,
      3.5,
      this.playerRig.group.position.z,
      berserkerHyperArmor ? `-${amount} (ARMOR)` : `-${amount}`,
      berserkerHyperArmor ? '#fb923c' : '#ef4444',
      1.15
    );
    this.particles.burst(this.playerRig.group.position.x, 1.4, this.playerRig.group.position.z, 0xef4444, 9, 6);
    this.syncHud(true);

    if (ps.hp <= 0) {
      this.setPhase('gameover');
    }
  }

  private computeCompassDir(px: number, pz: number, tx: number, tz: number): { distanceM: number; dirDeg: number } {
    const dx = tx - px;
    const dz = tz - pz;
    const distanceM = Math.round(Math.hypot(dx, dz));
    const worldBearing = Math.atan2(dx, -dz);
    const northBearing = TRUE_NORTH_YAW_RAD;
    let deg = ((worldBearing - northBearing) * 180) / Math.PI;
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    return { distanceM, dirDeg: Math.round(deg) };
  }

  private syncHud(force = false): void {
    if (!this.initialized || !this.playerRig || this.disposed) return;
    if (!force && this.hudSyncTimer < 0.12) return;
    this.hudSyncTimer = 0;
    const ps = this.playerState;
    const px = this.playerRig.group.position.x;
    const pz = this.playerRig.group.position.z;
    const inLobby = this.activeZone === 'park_lobby';
    const comboInfo = this.getComboTier(ps.combo);
    const chain = ATTACK_CHAINS[this.loadout.servantClass];

    const waveDef = this.getCurrentWaveDef(ps.wave);
    const bossEntity =
      this.zombies.find((z) => z.kind === 'boss' && z.hp > 0) ??
      this.zombies.find((z) => Boolean(z.eliteElement) && z.hp > 0) ??
      null;
    const bossPhaseNum = bossEntity?.kind === 'boss' ? (bossEntity.bossPhase ?? bossEntity.bossFsm?.phase ?? 1) : undefined;
    const bossPhaseLabel = bossPhaseNum ? BOSS_PHASE_CONFIGS[bossPhaseNum].label : undefined;
    const activeBoss: ActiveBossHud | null = bossEntity
      ? {
          name: bossEntity.bossName ?? `${ELEMENTS[bossEntity.eliteElement!].name} Elite ${bossEntity.kind}`,
          subtitle: bossPhaseNum
            ? `Phase ${bossPhaseNum} · ${bossPhaseLabel} · Wave ${ps.wave}`
            : `Wave ${ps.wave} · ${waveDef.name}`,
          hp: Math.max(0, Math.ceil(bossEntity.hp)),
          maxHp: bossEntity.maxHp,
          poise: Math.round(bossEntity.stagger),
          maxPoise: bossEntity.maxStagger,
          isBroken: bossEntity.state === 'staggered',
          breakRemainingSec: Math.max(0, Number(bossEntity.staggerTimer.toFixed(1))),
          color: bossEntity.eliteElement ? ELEMENTS[bossEntity.eliteElement].color : '#ff0055',
          phase: bossPhaseNum,
          phaseLabel: bossPhaseLabel,
        }
      : null;

    const lockedEntity =
      this.lockedTargetId !== null ? this.zombies.find((z) => z.id === this.lockedTargetId && z.hp > 0) ?? null : null;
    const lockedTargetName = lockedEntity
      ? lockedEntity.bossName ??
        (lockedEntity.eliteElement ? `${ELEMENTS[lockedEntity.eliteElement].name} ${lockedEntity.kind}` : lockedEntity.kind)
      : '';

    const finisherReady =
      this.fountainBonuses.poiseBreakerRank >= 1 &&
      this.zombies.some((z) => z.hp > 0 && z.state === 'staggered' && Math.hypot(z.group.position.x - px, z.group.position.z - pz) <= 6.2);

    const nearFountain = inLobby && Math.hypot(px - PARK_FOUNTAIN_POS.x, pz - PARK_FOUNTAIN_POS.z) <= PARK_FOUNTAIN_POS.interactRadius;
    const nearExitPortal = inLobby && Math.hypot(px - PARK_EXIT_PORTAL.x, pz - PARK_EXIT_PORTAL.z) <= PARK_EXIT_PORTAL.radius + 1.4;
    const nearReturnPortal = !inLobby && Math.hypot(px - COMBAT_RETURN_PORTAL.x, pz - COMBAT_RETURN_PORTAL.z) <= COMBAT_RETURN_PORTAL.radius + 1.4;

    const activeBounty: CompassMarkerHud | null = this.activeBounty
      ? {
          title: this.activeBounty.def.title,
          landmark: this.activeBounty.def.landmark,
          progress: this.activeBounty.progress,
          target: this.activeBounty.def.targetCount,
          completed: this.activeBounty.completed,
          ...this.computeCompassDir(px, pz, this.activeBounty.def.targetX, this.activeBounty.def.targetZ),
        }
      : null;

    const activeWorldEvent: CompassMarkerHud | null = this.activeWorldEvent
      ? {
          title: this.activeWorldEvent.def.title,
          landmark: this.activeWorldEvent.def.landmark,
          progress: this.activeWorldEvent.progress,
          target: this.activeWorldEvent.def.targetKills,
          completed: this.activeWorldEvent.completed,
          remainingSec: Math.max(0, Math.ceil(this.activeWorldEvent.remainingSec)),
          ...this.computeCompassDir(px, pz, this.activeWorldEvent.def.x, this.activeWorldEvent.def.z),
        }
      : null;

    const skillRune = this.getResolvedRune('skill');
    const cdrMult = ps.overdriveTimer > 0 ? 1 - OVERDRIVE_CDR_BONUS : 1;
    const ovAtkCdMult = ps.overdriveTimer > 0 ? 1 / (1 + OVERDRIVE_ATK_SPEED_BONUS) : 1;
    const effectiveSkillCd =
      SKILLS[this.loadout.servantClass].cd *
      (skillRune?.cdMult ?? 1) *
      cdrMult *
      this.getSlotElectroCdrMult('skill');
    const effectiveDashCd = PLAYER_DASH_COOLDOWN * this.mods.dashCooldown * cdrMult;

    const dashRatio = ps.dashCd / Math.max(0.2, effectiveDashCd);
    const atkRatio =
      ps.attackCd /
      Math.max(0.1, ATTACK_COOLDOWN * this.stats.attackSpeedMult * this.mods.cooldown * ovAtkCdMult);
    const skillRatio = this.skillCd / Math.max(0.5, effectiveSkillCd);
    const comboRatio = Math.max(0, Math.min(1, ps.comboTimer / 3.8));
    const burstCost = BURSTS[this.loadout.servantClass].energyCost ?? 100;
    const energyRatio = Math.min(1, this.energy / Math.max(1, burstCost));
    const zoneLabel =
      this.activeZone === 'pvp_arena'
        ? 'FLOATING SKY ARENA · 1V1 WAGER DUEL'
        : inLobby
        ? 'SAFE LOBBY · KIDAPAWAN PLAZA'
        : this.describeZone(px, pz, false);
    const visibleRunBuffs =
      this.activeZone === 'pvp_arena' ? [] : this.activeRunBuffs.filter((b) => b.wavesRemaining > 0);
    const runBuffSig = visibleRunBuffs.map((b) => `${b.id}:${b.wavesRemaining}`).join(',');

    // Skip dispatching redundant React HUD state updates if no quantized HUD value changed.
    // Omit live FPS fluctuations during active gameplay so idle FPS jitter never forces full React re-renders.
    const failsafeHud = this.fpsFailsafe.getHudSnapshot();
    const fpsSig =
      this.phase === 'paused'
        ? `${this.currentFps}:${failsafeHud.level}:${failsafeHud.renderScale}`
        : `${failsafeHud.level}`;
    const sig = `${Math.ceil(ps.hp)}|${ps.maxHp}|${Math.round(this.stamina)}|${this.isExhausted ? 1 : 0}|${this.counterReadySec.toFixed(1)}|${finisherReady ? 1 : 0}|${this.classResource.stacks}|${ps.overdriveTimer.toFixed(1)}|${ps.kills}|${ps.score}|${ps.combo}|${ps.wave}|${this.zombies.length}|${this.waveReinforcements.length}|${this.waveCleared ? 1 : 0}|${this.activeZone}|${zoneLabel}|${nearFountain ? 1 : 0}|${nearExitPortal ? 1 : 0}|${nearReturnPortal ? 1 : 0}|${this.zoneTransitionAlpha.toFixed(2)}|${this.savedBankedExp}|${this.savedApoShards}|${this.savedRadiantShards}|${this.fountainBonuses.visualTier}|${dashRatio.toFixed(1)}|${skillRatio.toFixed(1)}|${energyRatio.toFixed(1)}|${comboRatio.toFixed(1)}|${fpsSig}|${this.baseZoom.toFixed(2)}|${this.battlefieldCameraMode}|${this.chainIdx}|${lockedEntity ? lockedEntity.id : 0}|${this.hardLockedTargetId ?? 0}|${runBuffSig}|${activeBoss ? `${activeBoss.hp}:${activeBoss.poise}:${activeBoss.isBroken ? 1 : 0}:${activeBoss.phase ?? 0}` : ''}|${activeBounty ? `${activeBounty.progress}:${activeBounty.dirDeg}:${activeBounty.distanceM}:${activeBounty.completed ? 1 : 0}` : ''}|${activeWorldEvent ? `${activeWorldEvent.progress}:${activeWorldEvent.remainingSec}:${activeWorldEvent.dirDeg}` : ''}`;

    if (!force && sig === this.lastHudSignature) {
      return;
    }
    this.lastHudSignature = sig;

    this.callbacks.onHudUpdate({
      hp: ps.hp,
      maxHp: ps.maxHp,
      stamina: Math.round(this.stamina),
      maxStamina: Math.round(this.stats.maxStamina || STAMINA_BASE_MAX),
      isExhausted: this.isExhausted,
      counterReadySec: Math.max(0, Number(this.counterReadySec.toFixed(1))),
      finisherReady,
      classGauge: this.classResource.stacks,
      classGaugeMax: this.classResource.maxStacks,
      classGaugeLabel: this.classResource.label,
      overdriveActiveSec: Math.max(0, Number(ps.overdriveTimer.toFixed(1))),

      kills: ps.kills,
      score: ps.score,
      combo: ps.combo,
      wave: ps.wave,
      totalWaves: Math.max(16, ps.wave),
      waveName: waveDef.name,
      waveRemaining: this.zombies.length + this.waveReinforcements.length,
      waveTotal: this.waveTotalCount,
      waveBreatherSec: Math.max(0, Number(this.waveBreatherTimer.toFixed(1))),
      waveCleared: this.waveCleared,
      streetZombies: this.zombies.length,

      activeZone: this.activeZone,
      inPlaza: inLobby,
      zoneLabel,
      nearFountain,
      nearExitPortal,
      nearReturnPortal,
      returnPortalActive: this.waveCleared,
      zoneTransitionAlpha: this.zoneTransitionAlpha,

      bankedExp: this.savedBankedExp,
      apoShards: this.savedApoShards,
      radiantShards: this.savedRadiantShards,
      fountainVisualTier: this.fountainBonuses.visualTier,

      dashCooldownRatio: dashRatio,
      dashCooldownSec: Math.max(0, ps.dashCd),
      attackCooldownRatio: atkRatio,
      fps: this.currentFps,
      fpsFailsafe: failsafeHud,
      zoom: this.baseZoom,
      battlefieldCameraMode: this.battlefieldCameraMode,
      isMuted: this.sound.isMuted(),
      isMusicMuted: this.sound.isMusicMuted(),
      sfxVolume: this.sound.getSfxVolume(),
      musicVolume: this.sound.getMusicVolume(),
      comboRank: comboInfo.rank,
      comboMult: comboInfo.mult,
      comboTimerRatio: comboRatio,
      attackChainStep: this.chainIdx,
      attackChainTotal: chain.length,
      attackStepName: this.curStep?.name ?? '',
      activePerks: [],
      activeRunBuffs: visibleRunBuffs.map((b) => ({ ...b })),
      skillCooldownRatio: skillRatio,
      skillCooldownSec: Math.max(0, this.skillCd),
      skillName: SKILLS[this.loadout.servantClass].name,
      energy: energyRatio,
      burstName: BURSTS[this.loadout.servantClass].name.replace('Noble Phantasm: ', ''),

      lockedTargetId: lockedEntity ? lockedEntity.id : null,
      isHardLocked: this.hardLockedTargetId !== null && lockedEntity !== null,
      lockedTargetName,
      activeBoss,
      activeBounty,
      activeWorldEvent,
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.contextLost) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame((nowMs) => this.tick(nowMs));
    }
  }

  private applyFailsafeBudget(): void {
    const budget = this.fpsFailsafe.getBudget();
    this.fxPool?.setFailsafeScale(budget.fxScale);
    this.particles?.setFailsafeScale(budget.fxScale);
    this.sparkStreaks?.setFailsafeScale(budget.fxScale);
    this.afterimages?.setFailsafeScale(budget.fxScale);
    this.weaponRibbonTrail?.setFailsafeScale(budget.fxScale);
    this.dashRibbonTrail?.setFailsafeScale(budget.fxScale);
    if (this.charBloomPass) {
      this.charBloomPass.strength = 0.25 * this.userBloomStrengthMult * budget.bloomScale;
      this.charBloomPass.radius = 1.0 * this.userBloomRadiusMult;
    }
    if (this.fxBloomPass) {
      this.fxBloomPass.strength = 0.42 * this.userBloomStrengthMult * budget.bloomScale;
      this.fxBloomPass.radius = 0.55 * this.userBloomRadiusMult;
    }
  }

  private afterDraw(cb: () => void): void {
    if (!this.renderer || this.disposed || this.contextLost) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.isContextLost() && typeof gl.fenceSync === 'function') {
      let sync: WebGLSync | null = null;
      try {
        sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
      } catch {
        sync = null;
      }
      const poll = () => {
        if (this.disposed || this.contextLost || gl.isContextLost()) {
          if (sync) {
            try {
              gl.deleteSync(sync);
            } catch {
              // ignore cleanup errors on lost context
            }
          }
          return;
        }
        let state: number = gl.SIGNALED;
        if (sync) {
          try {
            state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          } catch {
            state = gl.SIGNALED;
          }
        }
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) {
            try {
              gl.deleteSync(sync);
            } catch {
              // ignore
            }
          }
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(rafNowMs?: number): void {
    if (this.disposed || this.contextLost || !this.renderer) return;

    // Enforce 60 FPS ceiling across all quality settings (low/medium/high) without skipping 60 Hz vsync
    if (!this.isSoftwareGl && !this.framePacing.shouldRender(rafNowMs ?? performance.now())) {
      this.scheduleNextFrame();
      return;
    }

    // Apply any queued failsafe FX/post-FX or DRS scale changes strictly BEFORE rendering (zero mid-frame flash)
    if (this.shaderErrorFallbackPending) {
      this.shaderErrorFallbackPending = false;
      this.postProcessingUnavailable = true;
      this.disposePostProcessing();
      if (this.renderer) {
        this.renderer.debug.checkShaderErrors = false;
      }
    }
    if (this.pendingFailsafeSync) {
      this.pendingFailsafeSync = false;
      this.applyFailsafeBudget();
    }
    if (this.pendingDrsScale !== null) {
      const nextScale = this.pendingDrsScale;
      this.pendingDrsScale = null;
      this.applyDrsScaleToTargets(nextScale);
    }

    // Ensure authoritative physics pose is active before world updates & fixed physics stepping
    if (this.renderInterpolatedActive && this.playerRig) {
      this.playerRig.group.position.copy(this.curPhysPlayerPos);
      this.playerRig.group.rotation.y = this.curPhysPlayerYaw;
      this.renderInterpolatedActive = false;
    }

    this.timer.update();
    const rawDt = this.timer.getDelta();
    this.lastTime = performance.now();
    const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      if (!this.characterFocus) {
        const focusX = this.playerRig?.group.position.x;
        const focusZ = this.playerRig?.group.position.z;
        this.updateWorldFn(this.elapsed, dt, focusX, focusZ);
        this.realisticVisuals?.update(this.elapsed);
      }
      this.remotePlayers?.update(dt);
      this.particles.update(dt);
      this.sparkStreaks?.update(dt);
      if (
        this.activeZone === 'park_lobby' &&
        this.phase === 'playing' &&
        this.fpsFailsafe.getBudget().allowAmbientParticles &&
        Math.random() < 0.3
      ) {
        const px = PLAZA_SPAWN_X + (Math.random() - 0.5) * 40;
        const pz = PLAZA_SPAWN_Z + (Math.random() - 0.5) * 40;
        const py = getGroundElevation(px, pz) + 0.6 + Math.random() * 2.8;
        const col = Math.random() < 0.35 ? 0xc084fc : Math.random() < 0.7 ? 0x38bdf8 : 0xfef08a;
        this.particles.spawnMote(px, py, pz, (Math.random() - 0.5) * 0.3, 0.35 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, col, 0.52, 1.6);
      }
    }

    const targetAtmoMix = this.activeZone === 'combat_zone' ? 1 : 0;
    this.battleAtmosphereMix = THREE.MathUtils.damp(this.battleAtmosphereMix, targetAtmoMix, 6.0, dt);
    this.lobbyPerspFogBlend = this.isLobbyPerspectiveMode() ? 1 : 0;
    this.palette.atmosphereUniforms.uTime.value = this.elapsed;
    this.applyAtmosphereVisuals(this.battleAtmosphereMix);

    // Smooth Twilight Teleport Transition Fade (Park Lobby <-> Combat Zone)
    if (this.zoneTransitionTarget !== null) {
      if (this.zoneTransitionAction) {
        this.zoneTransitionAlpha = Math.min(1, this.zoneTransitionAlpha + dt * 4.2);
        if (this.zoneTransitionAlpha >= 1) {
          const action = this.zoneTransitionAction;
          this.zoneTransitionAction = null;
          action();
        }
      } else {
        this.zoneTransitionAlpha = Math.max(0, this.zoneTransitionAlpha - dt * 3.8);
        if (this.zoneTransitionAlpha <= 0) {
          this.zoneTransitionTarget = null;
        }
      }
      this.syncHud(true);
    }

    let physicsElapsedMs = 0;
    if (this.phase === 'playing' && !this.characterFocus && !this.fountainFocus) {
      if (!this.hasPhysPoseSnapshot && this.playerRig) {
        this.resetPhysicsPoseSnapshot();
      }
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        const physStart = performance.now();
        let simDt = dt;
        if (this.slowMoTimer > 0) {
          this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
          simDt = dt * 0.35;
        }
        this.accumulator += simDt;
        let fixedSteps = 0;
        const maxFixedSteps = 2;
        while (this.accumulator >= FIXED_DT && fixedSteps < maxFixedSteps) {
          if (this.playerRig) {
            this.prevPhysPlayerPos.copy(this.curPhysPlayerPos);
            this.prevPhysPlayerYaw = this.curPhysPlayerYaw;
          }
          this.stepPhysics(FIXED_DT);
          if (this.playerRig) {
            this.curPhysPlayerPos.copy(this.playerRig.group.position);
            this.curPhysPlayerYaw = this.playerRig.group.rotation.y;
          }
          this.accumulator -= FIXED_DT;
          fixedSteps++;
        }
        if (fixedSteps === maxFixedSteps && this.accumulator >= FIXED_DT) {
          this.accumulator = 0;
        }
        physicsElapsedMs = performance.now() - physStart;
      }

      // Smooth sub-step visual pose interpolation so 67–70+ FPS displays never stutter on 0-step frames
      if (
        this.hitstopTimer <= 0 &&
        this.hasPhysPoseSnapshot &&
        this.playerRig &&
        this.prevPhysPlayerPos.distanceToSquared(this.curPhysPlayerPos) < 25
      ) {
        const alpha = Math.max(0, Math.min(1, this.accumulator / FIXED_DT));
        this.playerRig.group.position.lerpVectors(this.prevPhysPlayerPos, this.curPhysPlayerPos, alpha);
        let dy = this.curPhysPlayerYaw - this.prevPhysPlayerYaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        this.playerRig.group.rotation.y = this.prevPhysPlayerYaw + dy * alpha;
        this.renderInterpolatedActive = true;
      }
    }

    if ((this.characterFocus || this.fountainFocus) && this.phase !== 'title') {
      this.playerRig.updateAnimation(dt, 0, false);
      this.playerRig.elementalAuraGroup.rotation.y += dt * 1.6;
      this.playerRig.elementalAuraGroup.position.y = 0.08 + Math.sin(this.elapsed * 3.0) * 0.08;
    }

    this.menuOrbitBlend = THREE.MathUtils.damp(
      this.menuOrbitBlend,
      this.characterFocus ? 1 : 0,
      this.reducedMotion ? 30 : 7.5,
      dt
    );

    const isHeroShowcase = (this.phase === 'title' && this.titleViewMode === 'hero') || this.characterFocus;
    this.titleHeroCamBlend = THREE.MathUtils.damp(
      this.titleHeroCamBlend,
      this.phase === 'title' && this.titleViewMode === 'hero' ? 1 : 0,
      7.5,
      dt
    );
    const inPlaza = this.activeZone === 'park_lobby';
    if (this.charBloomPass) {
      this.charBloomPass.setUserEnabled(!inPlaza);
    }
    if (this.tiltShiftPass) {
      const tiltEnabled =
        this.qualityTier !== 'low' &&
        !this.reducedMotion &&
        !this.characterFocus &&
        !this.fountainFocus &&
        this.fpsFailsafe.getBudget().allowTiltShift &&
        !(this.phase === 'title' && this.titleViewMode === 'hero');
      this.tiltShiftPass.enabled = tiltEnabled;
      if (tiltEnabled) {
        this.tiltShiftPass.uniforms.uBlurAmount.value =
          this.qualityTier === 'high' ? (inPlaza ? 0.95 : 0.72) : 0.55;
        this.tiltShiftPass.uniforms.uFocusY.value = this.isLobbyPerspectiveMode() ? 0.44 : 0.48;
      }
    }
    this.palette.characterUniforms.uSelfIllum.value = inPlaza ? 0.0 : 1.0;
    this.playerRig.setGlowEnabled(!inPlaza);
    this.palette.characterUniforms.uRimStrength.value = THREE.MathUtils.damp(
      this.palette.characterUniforms.uRimStrength.value,
      inPlaza ? 0.0 : isHeroShowcase ? 0.55 : 0.35,
      7.5,
      dt
    );
    this.palette.characterUniforms.uHitFlash.value =
      this.playerState.hitFlash > 0 ? THREE.MathUtils.clamp(this.playerState.hitFlash / 0.18, 0, 1) : 0;
    this.playerLanternLight.intensity = THREE.MathUtils.damp(
      this.playerLanternLight.intensity,
      inPlaza ? 0 : isHeroShowcase ? 0.35 : this.baseLanternIntensity,
      7.5,
      dt
    );

    if (this.entityLightPool && this.playerRig) {
      const fx = this.playerRig.group.position.x;
      const fz = this.playerRig.group.position.z;
      this.entityLightPool.beginFrame(fx, fz);
      if (this.activeZone === 'combat_zone') {
        for (let i = 0; i < this.zombies.length; i++) {
          const z = this.zombies[i];
          const intensity = z.eliteLightIntensity ?? 0;
          if (intensity > 0 && z.eliteLightHex !== undefined) {
            const p = z.group.position;
            this.entityLightPool.submit(
              p.x,
              p.y + (z.eliteLightOffsetY ?? 1.8),
              p.z,
              z.eliteLightHex,
              intensity,
              z.eliteLightDistance ?? 14,
              1.8,
              z.kind === 'boss' ? 5 : 3
            );
          }
        }
      }
      this.remotePlayers?.submitGlowLights(this.entityLightPool);
      this.entityLightPool.commit(this.elapsed);
    }

    if (this.summonSphereMat) {
      this.summonSphereMat.uniforms.uTime.value = this.elapsed;
    }

    if (this.staminaCurveMesh) {
      const showStaminaCurve = this.phase === 'playing' && !this.characterFocus && !this.fountainFocus;
      this.staminaCurveMesh.visible = showStaminaCurve;
      if (showStaminaCurve) {
        const px = this.playerRig.group.position.x;
        const pz = this.playerRig.group.position.z;
        const maxStam = this.stats.maxStamina || STAMINA_BASE_MAX;
        this.staminaCurveMesh.position.set(px, getGroundElevation(px, pz) + 0.14, pz);
        this.staminaCurveMat.uniforms.uFill.value = Math.max(0, Math.min(1, this.stamina / maxStam));
        this.staminaCurveMat.uniforms.uExhausted.value = this.isExhausted ? 1.0 : 0.0;
        this.staminaCurveMat.uniforms.uTime.value = this.elapsed;
      }
    }

    if (this.phase === 'title') {
      const heroMode = this.titleViewMode === 'hero';
      const spawnGroundY = getGroundElevation(PLAZA_SPAWN_X, PLAZA_SPAWN_Z);
      this.playerRig.group.position.y = spawnGroundY + (heroMode ? 0.24 : 0);
      this.playerRig.updateAnimation(dt, 0, false);
      this.playerRig.elementalAuraGroup.rotation.y += dt * 1.6;
      this.playerRig.elementalAuraGroup.position.y = 0.08 + Math.sin(this.elapsed * 3.0) * 0.08;
      this.playerRig.group.rotation.y =
        -Math.PI * 0.25 + this.titleHeroYawOffset + Math.sin(this.elapsed * 0.75) * 0.08;

      if (this.summonStageGroup) {
        this.summonStageGroup.visible = heroMode;
        this.summonSphereMesh.scale.setScalar(1 + Math.sin(this.elapsed * 2.2) * 0.015);
        this.summonSphereMat.uniforms.uBurstProgress.value = 0;
        this.summonOuterRunes.rotation.z = this.elapsed * 0.35;
      }
    } else {
      if (this.summonStageGroup) {
        if (this.startBurstTimer > 0) {
          this.startBurstTimer = Math.max(0, this.startBurstTimer - dt);
          const p = 1 - this.startBurstTimer / 0.75;
          this.summonStageGroup.visible = true;
          this.summonSphereMesh.scale.setScalar(1 + p * 2.6);
          this.summonSphereMat.uniforms.uBurstProgress.value = p;
          if (this.startBurstTimer <= 0) {
            this.summonStageGroup.visible = false;
            this.summonSphereMesh.scale.setScalar(1);
          }
        } else {
          this.summonStageGroup.visible = false;
        }
      }

    }

    this.cameraController.baseZoom = this.baseZoom;
    this.cameraController.shakeStrength = this.shakeStrength;
    this.cameraController.reducedMotion = this.reducedMotion;
    const camRes = this.cameraController.update({
      dt,
      elapsed: this.elapsed,
      phase: this.phase,
      titleViewMode: this.titleViewMode,
      titleMapPan: this.titleMapPan,
      titleHeroTarget: {
        x: PLAZA_SPAWN_X,
        y: getGroundElevation(PLAZA_SPAWN_X, PLAZA_SPAWN_Z) + 1.26,
        z: PLAZA_SPAWN_Z,
      },
      titleHeroCamBlend: this.titleHeroCamBlend,
      characterFocus: this.characterFocus,
      menuTab: this.characterMenuTab,
      menuOrbitBlend: this.menuOrbitBlend,
      menuOrbitAngle: this.menuOrbitAngle,
      startCameraPullTimer: this.startCameraPullTimer,
      playerPosition: this.playerRig.group.position,
      playerRotationY: this.playerRig.group.rotation.y,
      playerDashing: this.playerState.dashTimer > 0,
      moveDir: this.moveDir,
      facing: this.playerState.facing,
    });
    this.startCameraPullTimer = camRes.startCameraPullTimer;
    const _camTarget = this.cameraController.target;

    // Track hero with a subtle showcase fill + tight-cone three-quarter studio spotlight (zero GC)
    if (this.heroKeyLight && this.playerRig) {
      const heroPos = this.playerRig.group.position;
      _dirVec.set(
        this.camera.position.x - _camTarget.x,
        0,
        this.camera.position.z - _camTarget.z
      );
      if (_dirVec.lengthSq() > 0.0001) {
        _dirVec.normalize();
      } else {
        _dirVec.set(-0.707, 0, 0.707);
      }
      _tangentVec.set(-_dirVec.z, 0, _dirVec.x);
      this.heroKeyLight.position.set(
        heroPos.x + _dirVec.x * 16 + _tangentVec.x * 10,
        heroPos.y + 11.5,
        heroPos.z + _dirVec.z * 16 + _tangentVec.z * 10
      );
      this.heroKeyLight.target.position.set(heroPos.x, heroPos.y + 1.25, heroPos.z);
      this.heroKeyLight.intensity = THREE.MathUtils.damp(
        this.heroKeyLight.intensity,
        isHeroShowcase ? 0.42 : 0.08,
        7.5,
        dt
      );

      if (this.heroKeySpot) {
        this.heroKeySpot.position.set(
          heroPos.x + _dirVec.x * 6.2 + _tangentVec.x * 3.8,
          heroPos.y + 5.8,
          heroPos.z + _dirVec.z * 6.2 + _tangentVec.z * 3.8
        );
        this.heroKeySpot.target.position.set(heroPos.x, heroPos.y + 1.25, heroPos.z);
        this.heroKeySpot.intensity = THREE.MathUtils.damp(
          this.heroKeySpot.intensity,
          isHeroShowcase ? 2.6 : 1.35,
          7.5,
          dt
        );
      }
    }

    let activeCam: THREE.Camera = this.camera;
    if (this.fountainFocus && this.phase === 'playing' && this.fountainCamera) {
      const swayX = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.55) * 0.14;
      const swayY = this.reducedMotion ? 0 : Math.cos(this.elapsed * 0.42) * 0.06;
      const camLerp = 1 - Math.exp(-6.5 * dt);
      _projVec.set(5.8 + swayX, 2.75 + swayY, 16.8);
      this.fountainCamPos.lerp(_projVec, camLerp);
      _projVec.set(5.2, 3.2, 0.0);
      this.fountainCamLook.lerp(_projVec, camLerp);
      this.fountainCamera.position.copy(this.fountainCamPos);
      this.fountainCamera.lookAt(this.fountainCamLook);
      this.fountainCamera.updateMatrixWorld();
      activeCam = this.fountainCamera;

      const sunOff = REALISTIC_VISUAL_CONFIG.sunOffset;
      _shadowSnapVec.set(2, 2, 4);
      const uProj = _shadowSnapVec.dot(_sunRightVec);
      const vProj = _shadowSnapVec.dot(_sunUpVec);
      const wProj = _shadowSnapVec.dot(_sunDirVec);
      const uSnap = Math.round(uProj / this.shadowTexelSize) * this.shadowTexelSize;
      const vSnap = Math.round(vProj / this.shadowTexelSize) * this.shadowTexelSize;
      _shadowSnapVec
        .copy(_sunRightVec)
        .multiplyScalar(uSnap)
        .addScaledVector(_sunUpVec, vSnap)
        .addScaledVector(_sunDirVec, wProj);
      this.keyLight.target.position.copy(_shadowSnapVec);
      this.keyLight.target.updateMatrixWorld();
      this.keyLight.position.set(
        _shadowSnapVec.x + sunOff.x,
        _shadowSnapVec.y + sunOff.y,
        _shadowSnapVec.z + sunOff.z
      );
    } else if (this.isLobbyPerspectiveMode() && this.lobbyCamera && this.playerRig) {
      const heroPos = this.playerRig.group.position;
      const inCombatPersp = this.activeZone !== 'park_lobby';
      this.lobbyTargetScratch.set(heroPos.x, heroPos.y + (inCombatPersp ? 1.65 : 1.55), heroPos.z);
      const horiz = Math.cos(this.lobbyOrbitPitch) * this.lobbyOrbitDist;
      const desiredX = this.lobbyTargetScratch.x - Math.sin(this.lobbyOrbitYaw) * horiz;
      const desiredZ = this.lobbyTargetScratch.z - Math.cos(this.lobbyOrbitYaw) * horiz;
      let desiredY = this.lobbyTargetScratch.y + Math.sin(this.lobbyOrbitPitch) * this.lobbyOrbitDist;
      const camGroundY = getGroundElevation(desiredX, desiredZ);
      if (desiredY < camGroundY + 0.65) {
        desiredY = camGroundY + 0.65;
      }
      this.lobbyDesiredScratch.set(desiredX, desiredY, desiredZ);

      if (this.lobbyCamNeedsSnap || this.reducedMotion) {
        this.lobbyCamPos.copy(this.lobbyDesiredScratch);
        this.lobbyCamLook.copy(this.lobbyTargetScratch);
        this.lobbyCamNeedsSnap = false;
      } else {
        const camAlpha = 1 - Math.exp((inCombatPersp ? -14.5 : -12.5) * dt);
        this.lobbyCamPos.lerp(this.lobbyDesiredScratch, camAlpha);
        this.lobbyCamLook.lerp(this.lobbyTargetScratch, camAlpha);
        const curGroundY = getGroundElevation(this.lobbyCamPos.x, this.lobbyCamPos.z);
        if (this.lobbyCamPos.y < curGroundY + 0.6) {
          this.lobbyCamPos.y = curGroundY + 0.6;
        }
      }

      this.lobbyCamera.position.copy(this.lobbyCamPos);
      if (inCombatPersp && !this.reducedMotion && this.cameraController.trauma > 0.001) {
        const tVal = this.cameraController.trauma;
        const shake = tVal * tVal * this.shakeStrength * 0.55;
        this.lobbyCamera.position.x += Math.sin(this.elapsed * 42) * shake;
        this.lobbyCamera.position.y += Math.sin(this.elapsed * 53) * shake * 0.5;
        this.lobbyCamera.position.z += Math.cos(this.elapsed * 37) * shake;
      }
      this.lobbyCamera.lookAt(this.lobbyCamLook);
      this.lobbyCamera.updateMatrixWorld();
      activeCam = this.lobbyCamera;

      const sunOff = REALISTIC_VISUAL_CONFIG.sunOffset;
      const uProj = heroPos.dot(_sunRightVec);
      const vProj = heroPos.dot(_sunUpVec);
      const wProj = heroPos.dot(_sunDirVec);
      const uSnap = Math.round(uProj / this.shadowTexelSize) * this.shadowTexelSize;
      const vSnap = Math.round(vProj / this.shadowTexelSize) * this.shadowTexelSize;
      _shadowSnapVec
        .copy(_sunRightVec)
        .multiplyScalar(uSnap)
        .addScaledVector(_sunUpVec, vSnap)
        .addScaledVector(_sunDirVec, wProj);
      this.keyLight.target.position.copy(_shadowSnapVec);
      this.keyLight.target.updateMatrixWorld();
      this.keyLight.position.set(
        _shadowSnapVec.x + sunOff.x,
        _shadowSnapVec.y + sunOff.y,
        _shadowSnapVec.z + sunOff.z
      );
    } else {
      this.camera.lookAt(_camTarget);
      this.camera.updateMatrixWorld();
      const sunOff = REALISTIC_VISUAL_CONFIG.sunOffset;
      const uProj = _camTarget.dot(_sunRightVec);
      const vProj = _camTarget.dot(_sunUpVec);
      const wProj = _camTarget.dot(_sunDirVec);
      const uSnap = Math.round(uProj / this.shadowTexelSize) * this.shadowTexelSize;
      const vSnap = Math.round(vProj / this.shadowTexelSize) * this.shadowTexelSize;
      _shadowSnapVec
        .copy(_sunRightVec)
        .multiplyScalar(uSnap)
        .addScaledVector(_sunUpVec, vSnap)
        .addScaledVector(_sunDirVec, wProj);
      this.keyLight.target.position.copy(_shadowSnapVec);
      this.keyLight.target.updateMatrixWorld();
      this.keyLight.position.set(
        _shadowSnapVec.x + sunOff.x,
        _shadowSnapVec.y + sunOff.y,
        _shadowSnapVec.z + sunOff.z
      );
    }

    for (let i = 0; i < this.lods.length; i++) {
      this.lods[i].update(activeCam);
    }

    // Movement-gated 0.7x spatial chunk streaming (never rebuilds while stationary)
    const viewAspect = this.camera.right / Math.max(0.01, this.camera.top);
    if (this.worldCtrl) {
      if (this.phase === 'title' && this.titleViewMode === 'map') {
        const mx = _camTarget.x;
        const mz = _camTarget.z;
        const dx = mx - this.lastChunkFocusX;
        const dz = mz - this.lastChunkFocusZ;
        if (dx * dx + dz * dz >= 2.25 || this.worldCtrl.hasPendingStreaming()) {
          this.lastChunkFocusX = mx;
          this.lastChunkFocusZ = mz;
          this.updateWorldStreaming(mx, mz, viewAspect, {
            immediate: false,
            budgetMs: 2.5,
            maxChunks: 1,
            maxFeatures: 1,
          });
        }
      } else if (this.phase === 'playing' && !this.characterFocus && !this.fountainFocus && this.playerRig) {
        const px = this.playerRig.group.position.x;
        const pz = this.playerRig.group.position.z;
        const dx = px - this.lastChunkFocusX;
        const dz = pz - this.lastChunkFocusZ;
        // Check every 4.0 meters (16.0 m^2) or drain incremental budgeted builds smoothly across frames
        if (dx * dx + dz * dz >= 16.0 || this.worldCtrl.hasPendingStreaming()) {
          this.lastChunkFocusX = px;
          this.lastChunkFocusZ = pz;
          this.updateWorldStreaming(px, pz, viewAspect, {
            immediate: false,
            budgetMs: 2.5,
            maxChunks: 1,
            maxFeatures: 1,
          });
        }
      }
    }

    if (this.mistOverlayPass) {
      const isPerspCam = activeCam instanceof THREE.PerspectiveCamera;
      const isClearView =
        this.characterFocus ||
        this.fountainFocus ||
        (this.phase === 'title' && this.titleViewMode === 'hero');
      const targetMistStrength = isClearView
        ? 0.0
        : this.activeZone === 'pvp_arena'
        ? 0.55
        : isPerspCam
        ? 0.85
        : 1.0;
      this.currentMistStrength = THREE.MathUtils.damp(
        this.currentMistStrength,
        targetMistStrength,
        this.reducedMotion ? 30 : 8.0,
        dt
      );
      const mistEnabled = this.currentMistStrength > 0.002;
      this.mistOverlayPass.enabled = mistEnabled;
      if (mistEnabled) {
        const mu = this.mistOverlayPass.uniforms;
        const ce = activeCam.matrixWorld.elements;
        mu.uTime.value = this.elapsed;
        mu.uAspect.value = viewAspect;
        mu.uZoom.value = this.camera.zoom;
        mu.uOrthoSize.value = ORTHO_SIZE;
        mu.uPlazaMode.value = this.activeZone === 'park_lobby' ? 1.0 : 0.0;
        if (activeCam instanceof THREE.PerspectiveCamera) {
          mu.uPerspTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(activeCam.fov) * 0.5);
          mu.uCamNear.value = activeCam.near;
          mu.uCamFar.value = activeCam.far;
        } else {
          mu.uPerspTanHalfFov.value = 0.0;
        }
        mu.uMistStrength.value = this.currentMistStrength;
        (mu.uCamRight.value as THREE.Vector3).set(ce[0], ce[1], ce[2]);
        (mu.uCamUp.value as THREE.Vector3).set(ce[4], ce[5], ce[6]);
        (mu.uCamFwd.value as THREE.Vector3).set(-ce[8], -ce[9], -ce[10]);
        (mu.uCamPos.value as THREE.Vector3).set(ce[12], ce[13], ce[14]);
        const uOff = (_camTarget.x + _camTarget.z) * 0.70710678;
        const vOff =
          (_camTarget.x - _camTarget.z) * 0.40824829 + _camTarget.y * 0.81649658;
        (mu.uCamOffset.value as THREE.Vector2).set(uOff, vOff);
      }
    }

    const fpsSampleDt = Math.min(Math.max(rawDt, 0), 0.25);
    this.frames++;
    this.fpsTimer += fpsSampleDt;
    this.hudSyncTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = Math.min(MAX_FPS, Math.round(this.frames / this.fpsTimer));
      this.frames = 0;
      this.fpsTimer = 0;
    }
    if (this.phase === 'playing') {
      this.syncHud(false);
    }

    let renderElapsedMs = 0;
    try {
      const gl = this.renderer.getContext();
      if (!gl.isContextLost()) {
        for (let i = 0; i < this.zombies.length; i++) {
          const z = this.zombies[i];
          if (z.overheadBars && z.overheadBars.visible) {
            updateZombieOverheadBars(z, activeCam.quaternion);
          }
        }
        const rendStart = performance.now();
        if (this.composer && this.renderPass) {
          this.renderPass.camera = activeCam;
          if (this.charBloomPass) this.charBloomPass.targetCamera = activeCam;
          if (this.fxBloomPass) this.fxBloomPass.targetCamera = activeCam;
          this.composer.render();
        } else {
          this.renderer.render(this.scene, activeCam);
        }
        renderElapsedMs = performance.now() - rendStart;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.callbacks.onFatalError(`Render loop error: ${msg}`);
      return;
    } finally {
      // Restore authoritative physics coordinates immediately after rendering so debug/async callers see exact simulation state
      if (this.renderInterpolatedActive && this.playerRig) {
        this.playerRig.group.position.copy(this.curPhysPlayerPos);
        this.playerRig.group.rotation.y = this.curPhysPlayerYaw;
        this.renderInterpolatedActive = false;
      }
    }
    this.telemetry.recordFrame(rawDt * 1000, physicsElapsedMs, renderElapsedMs);
    if (this.phase === 'playing') {
      const achievedFps = rawDt > 0 ? 1 / rawDt : MAX_FPS;
      const failsafeChanged = this.fpsFailsafe.onFrameEnd(achievedFps);
      if (failsafeChanged) {
        this.pendingFailsafeSync = true;
        const targetRenderScale = this.fpsFailsafe.getRenderScale();
        if (targetRenderScale !== this.drs.getScale()) {
          this.drs.setScale(targetRenderScale);
          // Defer canvas/composer resize to the top of the next tick BEFORE rendering (prevents whole-screen blink)
          this.pendingDrsScale = targetRenderScale;
        }
      }
    }
    this.scheduleNextFrame();
  }

  public setQualityTier(tier: QualityTier): void {
    this.autoQualityTier = false;
    this.qualityTierExplicitlySet = true;
    this.applyQualityTier(tier);
  }

  private applyQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.fpsFailsafe.resetWindow();
    this.framePacing.reset();
    this.playerRig?.setQualityTier(tier);
    this.remotePlayers?.setQualityTier(tier);
    if (this.zombieTemplates) {
      updateZombieTemplatesQuality(this.zombieTemplates, this.registry, tier);
    }
    this.fxPool?.setLodLevel(tier);
    this.particles?.setLodLevel(tier);
    this.sparkStreaks?.setLodLevel(tier);
    this.afterimages?.setLodLevel(tier);
    this.weaponRibbonTrail?.setLodLevel(tier);
    this.dashRibbonTrail?.setLodLevel(tier);
    if (tier === 'low') {
      if (this.composer) {
        this.disposePostProcessing();
      }
    } else if (!this.composer && !this.isLowMemoryDevice && !this.disposed && !this.contextLost && this.renderer && this.container) {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.setupPostProcessing(w, h);
    }
    this.charBloomPass?.setQualityTier(tier);
    this.fxBloomPass?.setQualityTier(tier);
    this.applyFailsafeBudget();
    if (this.renderer && this.container) {
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      const dpr = this.renderer.getPixelRatio();
      this.fxBloomPass?.updateSharedTargetSize(w * dpr, h * dpr);
    }
    if (this.keyLight) {
      this.shadowTexelSize = updateShadowQualityForTier(
        this.keyLight,
        tier,
        this.renderer ? this.renderer.shadowMap.enabled : false,
        this.isLowMemoryDevice
      );
    }
    if (this.palette?.atmosphereUniforms) {
      this.palette.atmosphereUniforms.uQualityLevel.value =
        tier === 'high' ? 1.0 : tier === 'medium' ? 0.5 : 0.0;
    }
    if (this.tiltShiftPass && tier === 'low') {
      this.tiltShiftPass.enabled = false;
    }
  }

  private disposePostProcessing(): void {
    if (!this.composer) return;
    this.charBloomPass?.dispose();
    this.charBloomPass = null;
    this.fxBloomPass?.dispose();
    this.fxBloomPass = null;
    this.mistOverlayPass?.dispose();
    this.mistOverlayPass = null;
    this.tiltShiftPass?.dispose();
    this.tiltShiftPass = null;
    this.bloomSharedTarget?.dispose();
    this.bloomSharedTarget = null;
    this.outputPass?.dispose();
    this.outputPass = null;
    this.renderPass?.dispose();
    this.renderPass = null;
    const dt1 = this.composer.renderTarget1.depthTexture;
    const dt2 = this.composer.renderTarget2.depthTexture;
    dt1?.dispose();
    if (dt2 && dt2 !== dt1) {
      dt2.dispose();
    }
    this.composer.dispose();
    this.composer = null;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.contextLostTimer !== null) {
      clearTimeout(this.contextLostTimer);
      this.contextLostTimer = null;
    }
    if (this.upgradeScaleTimer !== null) {
      clearTimeout(this.upgradeScaleTimer);
      this.upgradeScaleTimer = null;
    }
    this.detachEvents();
    if (this.scene) {
      this.clearFx();
      this.scene.environment = null;
      this.scene.background = null;
    }
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    if (this.threatIndicators) {
      this.threatIndicators.dispose();
    }
    if (this.remotePlayers) {
      this.remotePlayers.dispose();
    }
    this.disposePostProcessing();
    this.entityLightPool?.dispose();
    this.worldCtrl?.dispose();
    this.sound.dispose();
    this.registry.disposeAll();
    if (typeof window !== 'undefined') {
      const win = window as unknown as Record<string, unknown>;
      if (win.renderer === this.renderer) delete win.renderer;
      if (win.scene === this.scene) delete win.scene;
      delete win.__GAME_DIAGNOSTICS__;
      delete win.__APO_DEBUG__;
    }
    if (this.renderer) {
      const dom = this.renderer.domElement;
      const gl = this.renderer.getContext();
      this.renderer.dispose();
      if (gl && !gl.isContextLost()) {
        try {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // Ignore release errors during unmount
        }
      }
      if (dom.parentNode === this.container) {
        this.container.removeChild(dom);
      }
      this.renderer = null;
    }
  }
}
