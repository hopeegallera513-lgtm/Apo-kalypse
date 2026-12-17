import { getGroundElevation } from './constants';
import {
  buildFastAtan2Body,
  buildStepMonsterAIBody,
  buildXorshiftBody,
  stepMonsterAIFallback,
} from './wasm/aiKernel';
import {
  buildIsInsidePlazaBody,
  buildRebuildColliderGridBody,
  buildResolveCircleBody,
  buildResolveZombiesBatchBody,
  isInsidePlazaFallback,
  rebuildColliderGridFallback,
  resolveCircleCollisionFallback,
  resolveZombiesCollisionBatchFallback,
} from './wasm/collisionKernel';
import {
  buildComputeClassDamageMultBody,
  buildComputeDamageAndStaggerBody,
  buildComputePlayerDamageTakenBody,
  buildEvaluateMeleeArcHitsBody,
  buildFindNearestChainTargetBody,
  buildGetComboTierIndexBody,
  computeClassDamageMultFallback,
  computeDamageAndStaggerFallback,
  computePlayerDamageTakenFallback,
  evaluateMeleeArcHitsFallback,
  findNearestChainTargetFallback,
  getComboTierIndexFallback,
} from './wasm/combatKernel';
import {
  buildComputeFlowFieldBody,
  buildFindPathWaypointsBody,
  buildNavGridBody,
  buildNavGridFallback,
  computeFlowFieldFallback,
  findPathWaypointsFallback,
} from './wasm/pathfindingKernel';
import {
  buildStepBilePoolsBody,
  buildStepExpOrbsBody,
  buildStepPickupsBody,
  buildStepProjectilesBody,
  stepBilePoolsFallback,
  stepExpOrbsFallback,
  stepPickupsFallback,
  stepProjectilesFallback,
} from './wasm/simulationKernel';
import {
  buildGenerateAmbientPointsBody,
  buildGenerateWaveRosterBody,
  buildPickStreetSpawnPosBody,
  generateAmbientPointsFallback,
  generateWaveRosterFallback,
  pickStreetSpawnPosFallback,
} from './wasm/worldgenKernel';
import {
  encodeFuncBody,
  encodeSection,
  encodeStr,
  F32,
  fc,
  I32,
  ic,
  MAX_AMB_POINTS,
  MAX_NAV_PATH,
  MAX_STREET_SEGS,
  MAX_WASM_BILE_POOLS,
  MAX_WASM_CELLS,
  MAX_WASM_COL_CELLS,
  MAX_WASM_COL_ENTRIES,
  MAX_WASM_COLLIDERS,
  MAX_WASM_FOUNTAIN_MATS,
  MAX_WASM_ORBS,
  MAX_WASM_PARTICLES,
  MAX_WASM_PICKUPS,
  MAX_WASM_PROJS,
  MAX_WASM_ZOMBIES,
  MAX_WAVE_SPECS,
  memOp,
  NAV_CELLS,
  OFF_BP_EVENT_OUT,
  OFF_BP_LIFE,
  OFF_BP_RAD,
  OFF_BP_TICK_CD,
  OFF_BP_X,
  OFF_BP_Z,
  OFF_C_HIT_DIR_X,
  OFF_C_HIT_DIR_Z,
  OFF_C_HIT_IDX,
  OFF_C_SCRATCH_F,
  OFF_C_SCRATCH_I,
  OFF_CELL_HEAD,
  OFF_COL_AABB_HX,
  OFF_COL_AABB_HZ,
  OFF_COL_CELL_HEAD,
  OFF_COL_COS_Y,
  OFF_COL_CX,
  OFF_COL_CZ,
  OFF_COL_ENTRY_IDX,
  OFF_COL_ENTRY_NEXT,
  OFF_COL_HALF_D,
  OFF_COL_HALF_W,
  OFF_COL_META,
  OFF_COL_META_F,
  OFF_COL_PHASEABLE,
  OFF_COL_ROTATED,
  OFF_COL_SIN_Y,
  OFF_COL_VISIT_STAMP,
  OFF_F_MAT,
  OFF_NAV_BLOCKED,
  OFF_NAV_CAME_FROM,
  OFF_NAV_DIST,
  OFF_NAV_FLOW_X,
  OFF_NAV_FLOW_Z,
  OFF_NAV_META,
  OFF_NAV_META_F,
  OFF_NAV_PATH_X,
  OFF_NAV_PATH_Z,
  OFF_NAV_QUEUE,
  OFF_ORB_COLLECTED,
  OFF_ORB_PHASE,
  OFF_ORB_X,
  OFF_ORB_Y,
  OFF_ORB_Z,
  OFF_P_ACTIVE,
  OFF_P_LIFE,
  OFF_P_MAT,
  OFF_P_MAX_LIFE,
  OFF_P_RX,
  OFF_P_RY,
  OFF_P_SCALE,
  OFF_P_VX,
  OFF_P_VY,
  OFF_P_VZ,
  OFF_P_X,
  OFF_P_Y,
  OFF_P_Z,
  OFF_PK_COLLECTED,
  OFF_PK_PHASE,
  OFF_PK_X,
  OFF_PK_Y,
  OFF_PK_Z,
  OFF_PR_EVENT_OUT,
  OFF_PR_FLAGS,
  OFF_PR_HIT_Z_IDX,
  OFF_PR_LIFE,
  OFF_PR_PIERCE,
  OFF_PR_RAD,
  OFF_PR_VX,
  OFF_PR_VZ,
  OFF_PR_X,
  OFF_PR_Y,
  OFF_PR_Z,
  OFF_WG_AMB_DRIFT,
  OFF_WG_AMB_PAL_IDX,
  OFF_WG_AMB_PHASE,
  OFF_WG_AMB_POS,
  OFF_WG_AMB_SIZE,
  OFF_WG_STREET_SEG,
  OFF_WG_WAVE_ELEM,
  OFF_WG_WAVE_KIND,
  OFF_WG_WAVE_META,
  OFF_WG_WAVE_MULT,
  OFF_WG_WAVE_TIER,
  OFF_Z_ACTION_OUT,
  OFF_Z_ATTACK_CD,
  OFF_Z_DAMAGE,
  OFF_Z_FLAGS,
  OFF_Z_FLANK_SIGN,
  OFF_Z_FLANK_SWITCH,
  OFF_Z_HP,
  OFF_Z_ID,
  OFF_Z_KIND,
  OFF_Z_LUNGE_X,
  OFF_Z_LUNGE_Z,
  OFF_Z_MAX_HP,
  OFF_Z_MAX_STAGGER,
  OFF_Z_MOVE_SPD,
  OFF_Z_NEXT,
  OFF_Z_RAD,
  OFF_Z_RECOVERY_TIMER,
  OFF_Z_ROT_Y,
  OFF_Z_SPEED,
  OFF_Z_STAGGER,
  OFF_Z_STAGGER_TIMER,
  OFF_Z_STATE,
  OFF_Z_TELEGRAPH_SCALE,
  OFF_Z_WAIL_BUFF_TIMER,
  OFF_Z_WANDER_ANGLE,
  OFF_Z_WANDER_TIMER,
  OFF_Z_WINDUP_TIMER,
  OFF_Z_X,
  OFF_Z_Z,
  OP,
  uleb,
  VOID,
  WASM_PAGES,
} from './wasm/arena';

export {
  MAX_WASM_BILE_POOLS,
  MAX_WASM_CELLS,
  MAX_WASM_COLLIDERS,
  MAX_WASM_FOUNTAIN_MATS,
  MAX_WASM_ORBS,
  MAX_WASM_PARTICLES,
  MAX_WASM_PICKUPS,
  MAX_WASM_PROJS,
  MAX_WASM_ZOMBIES,
} from './wasm/arena';

export {
  ZACT_BIT_BOSS_SUMMON,
  ZACT_BIT_TELEGRAPH_VIS,
  ZACT_CHARGE_HIT,
  ZACT_CLAW_STRIKE,
  ZACT_FIRE_ACID,
  ZACT_FIRE_BONE_VOLLEY,
  ZACT_GROUND_SLAM,
  ZACT_MASK_CODE,
  ZACT_NECROTIC_WAIL,
  ZACT_NONE,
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
} from './wasm/aiKernel';
export {
  CLASS_ARCHER,
  CLASS_ASSASSIN,
  CLASS_BERSERKER,
  CLASS_CASTER,
  CLASS_LANCER,
  CLASS_RIDER,
  CLASS_SABER,
} from './wasm/combatKernel';
export { TIER_ALPHA, TIER_BOSS, TIER_RUNT, TIER_STANDARD } from './wasm/worldgenKernel';
export {
  BP_EVT_DAMAGE,
  BP_EVT_EXPIRED,
  BP_EVT_NONE,
  PR_EVT_EXPIRED,
  PR_EVT_HIT_PLAYER,
  PR_EVT_HIT_PLAZA,
  PR_EVT_HIT_ZOMBIE,
  PR_EVT_IN_PLAZA,
  PR_EVT_MULTI_CANDIDATE,
  PR_EVT_NONE,
  PR_FLAG_FROM_ENEMY,
  PR_FLAG_HAS_PRIOR_HITS,
} from './wasm/simulationKernel';

/**
 * Rust-sourced WebAssembly Linear-Memory Compute Kernels (`rust-kernels/src/`).
 *
 * Uses a fixed 8-page (524,288 byte) shared `WebAssembly.Memory` Structure-of-Arrays (SoA)
 * arena so typed-array views never detach and hot 60 Hz simulation systems run in bulk
 * without per-object JS overhead or JSON serialization.
 * Falls back transparently to identical pure-TypeScript kernels if WebAssembly is blocked.
 */
function buildComputeWasmBytes(): Uint8Array<ArrayBuffer> {
  const FN_CLAMP = 0;
  const FN_TRIG = 1;
  const FN_MAT4 = 2;
  const FN_GROUND = 4;
  const FN_ATAN2 = 9;
  const FN_XORSHIFT = 10;
  const FN_IS_INSIDE_PLAZA = 12;
  const FN_RESOLVE_CIRCLE = 14;

  // Type section
  const types: Array<[number[], number[]]> = [
    [[I32, I32, I32], [I32]], // 0: clampI32
    [[F32, I32], [F32]], // 1: trigCore
    [[I32, F32, F32, F32, F32, F32, F32, F32], []], // 2: writeMat4XYZ
    [[F32, F32], [F32]], // 3: distSq2D, groundElevation, fastAtan2
    [[I32, F32, F32, F32, I32, I32], []], // 4: stepZombieSeparation, rebuildColliderGrid
    [[I32, F32], [I32]], // 5: stepParticles
    [[I32, F32], []], // 6: stepFountainDrops
    [[I32, I32, F32, I32], []], // 7: stepFountainShards
    [[I32], [I32]], // 8: xorshiftStep
    [[I32, F32, F32, F32, I32, I32, I32, I32], [I32]], // 9: stepMonsterAI
    [[F32, F32, F32], [I32]], // 10: isInsidePlaza
    [[F32, F32, F32, I32, I32], []], // 11: resolveCircleCollision
    [[I32, I32], []], // 12: resolveZombiesCollisionBatch
    [[I32, F32, F32, F32, F32, F32, I32], []], // 13: computeClassDamageMult
    [[F32, F32, F32, F32, F32, I32, F32, F32, F32, I32], [I32]], // 14: computeDamageAndStagger
    [[F32, F32, F32, F32], [I32]], // 15: computePlayerDamageTaken
    [[I32, F32, F32, F32, F32, F32, F32], [I32]], // 16: evaluateMeleeArcHits
    [[I32, I32, F32, F32, F32], [I32]], // 17: findNearestChainTarget
    [[I32], []], // 18: buildNavGrid, generateWaveRoster
    [[F32, F32], [I32]], // 19: computeFlowField
    [[I32, F32, F32, F32, F32, I32], [I32]], // 20: pickStreetSpawnPos, stepBilePools
    [[I32, I32, F32, F32, F32, F32], []], // 21: stepProjectiles
    [[I32, F32, F32, F32, F32], [I32]], // 22: stepExpOrbs
    [[I32, F32, F32, F32], [I32]], // 23: stepPickups
  ];
  const typePayload: number[] = [];
  uleb(types.length, typePayload);
  for (let i = 0; i < types.length; i++) {
    const [params, res] = types[i];
    typePayload.push(0x60);
    uleb(params.length, typePayload);
    for (let p = 0; p < params.length; p++) typePayload.push(params[p]);
    uleb(res.length, typePayload);
    for (let r = 0; r < res.length; r++) typePayload.push(res[r]);
  }

  // Function section
  const funcTypeIndices = [
    0, 1, 2, 3, 3, 4, 5, 6, 7, 3, 8, 9, 10, 4, 11, 12, 13, 14, 15, 16, 17, 8, 18, 19, 15, 18, 0, 20,
    21, 22, 20, 23,
  ];
  const funcPayload: number[] = [];
  uleb(funcTypeIndices.length, funcPayload);
  for (let i = 0; i < funcTypeIndices.length; i++) uleb(funcTypeIndices[i], funcPayload);

  // Memory section (8 pages fixed)
  const memPayload = [0x01, 0x00, WASM_PAGES];

  // Export section
  const exports: Array<[string, number, number]> = [
    ['memory', 0x02, 0],
    ['distSq2D', 0x00, 3],
    ['groundElevation', 0x00, 4],
    ['stepZombieSeparation', 0x00, 5],
    ['stepParticles', 0x00, 6],
    ['stepFountainDrops', 0x00, 7],
    ['stepFountainShards', 0x00, 8],
    ['stepMonsterAI', 0x00, 11],
    ['isInsidePlaza', 0x00, 12],
    ['rebuildColliderGrid', 0x00, 13],
    ['resolveCircleCollision', 0x00, 14],
    ['resolveZombiesCollisionBatch', 0x00, 15],
    ['computeClassDamageMult', 0x00, 16],
    ['computeDamageAndStagger', 0x00, 17],
    ['computePlayerDamageTaken', 0x00, 18],
    ['evaluateMeleeArcHits', 0x00, 19],
    ['findNearestChainTarget', 0x00, 20],
    ['getComboTierIndex', 0x00, 21],
    ['buildNavGrid', 0x00, 22],
    ['computeFlowField', 0x00, 23],
    ['findPathWaypoints', 0x00, 24],
    ['generateWaveRoster', 0x00, 25],
    ['generateAmbientPoints', 0x00, 26],
    ['pickStreetSpawnPos', 0x00, 27],
    ['stepProjectiles', 0x00, 28],
    ['stepExpOrbs', 0x00, 29],
    ['stepBilePools', 0x00, 30],
    ['stepPickups', 0x00, 31],
  ];
  const exportPayload: number[] = [];
  uleb(exports.length, exportPayload);
  for (let i = 0; i < exports.length; i++) {
    const [name, kind, idx] = exports[i];
    exportPayload.push(...encodeStr(name), kind);
    uleb(idx, exportPayload);
  }

  // Func 0: clampI32(v=0, lo=1, hi=2) -> i32
  const bodyClamp = encodeFuncBody([], [
    OP.lGet, 0, OP.lGet, 1, OP.iLtS, OP.if, VOID,
    OP.lGet, 1, OP.ret,
    OP.end,
    OP.lGet, 0, OP.lGet, 2, OP.iGtS, OP.if, VOID,
    OP.lGet, 2, OP.ret,
    OP.end,
    OP.lGet, 0,
  ]);

  // Func 1: trigCore(x=0, qOff=1) -> f32
  const bodyTrig = encodeFuncBody(
    [[3, F32], [1, I32], [1, F32]],
    [
      OP.lGet, 0, ...fc(0.63661977), OP.fMul, OP.fNearest, OP.lSet, 2,
      OP.lGet, 0, OP.lGet, 2, ...fc(1.5707964), OP.fMul, OP.fSub,
      OP.lGet, 2, ...fc(-4.371139e-8), OP.fMul, OP.fSub,
      OP.lSet, 3,
      OP.lGet, 3, OP.lGet, 3, OP.fMul, OP.lSet, 4,
      OP.lGet, 2, OP.iTruncFS, OP.lGet, 1, OP.iAdd, ...ic(3), OP.iAnd, OP.lTee, 5,
      ...ic(1), OP.iAnd, OP.iEqz, OP.if, F32,
      OP.lGet, 3,
      ...fc(1.0),
      OP.lGet, 4,
      ...fc(-0.16666667),
      OP.lGet, 4,
      ...fc(0.008333334),
      OP.lGet, 4, ...fc(-0.0001984127), OP.fMul, OP.fAdd,
      OP.fMul, OP.fAdd,
      OP.fMul, OP.fAdd,
      OP.fMul,
      OP.else,
      ...fc(1.0),
      OP.lGet, 4,
      ...fc(-0.5),
      OP.lGet, 4,
      ...fc(0.041666668),
      OP.lGet, 4, ...fc(-0.0013888889), OP.fMul, OP.fAdd,
      OP.fMul, OP.fAdd,
      OP.fMul, OP.fAdd,
      OP.end,
      OP.lSet, 6,
      OP.lGet, 5, ...ic(2), OP.iAnd, OP.if, F32,
      OP.lGet, 6, OP.fNeg,
      OP.else,
      OP.lGet, 6,
      OP.end,
    ]
  );

  // Func 2: writeMat4XYZ
  const storeMatEl = (idx: number, valOps: number[]): number[] => [
    OP.lGet, 0,
    ...valOps,
    ...memOp(OP.fStore, idx * 4),
  ];
  const bodyMat4 = encodeFuncBody([[10, F32]], [
    OP.lGet, 4, ...ic(0), OP.call, FN_TRIG, OP.lSet, 8,
    OP.lGet, 4, ...ic(1), OP.call, FN_TRIG, OP.lSet, 9,
    OP.lGet, 5, ...ic(0), OP.call, FN_TRIG, OP.lSet, 10,
    OP.lGet, 5, ...ic(1), OP.call, FN_TRIG, OP.lSet, 11,
    OP.lGet, 6, ...ic(0), OP.call, FN_TRIG, OP.lSet, 12,
    OP.lGet, 6, ...ic(1), OP.call, FN_TRIG, OP.lSet, 13,
    OP.lGet, 9, OP.lGet, 13, OP.fMul, OP.lSet, 14,
    OP.lGet, 9, OP.lGet, 12, OP.fMul, OP.lSet, 15,
    OP.lGet, 8, OP.lGet, 13, OP.fMul, OP.lSet, 16,
    OP.lGet, 8, OP.lGet, 12, OP.fMul, OP.lSet, 17,

    ...storeMatEl(0, [OP.lGet, 11, OP.lGet, 13, OP.fMul, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(1, [OP.lGet, 15, OP.lGet, 16, OP.lGet, 10, OP.fMul, OP.fAdd, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(2, [OP.lGet, 17, OP.lGet, 14, OP.lGet, 10, OP.fMul, OP.fSub, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(3, [...fc(0)]),

    ...storeMatEl(4, [OP.lGet, 11, OP.fNeg, OP.lGet, 12, OP.fMul, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(5, [OP.lGet, 14, OP.lGet, 17, OP.lGet, 10, OP.fMul, OP.fSub, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(6, [OP.lGet, 16, OP.lGet, 15, OP.lGet, 10, OP.fMul, OP.fAdd, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(7, [...fc(0)]),

    ...storeMatEl(8, [OP.lGet, 10, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(9, [OP.lGet, 8, OP.fNeg, OP.lGet, 11, OP.fMul, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(10, [OP.lGet, 9, OP.lGet, 11, OP.fMul, OP.lGet, 7, OP.fMul]),
    ...storeMatEl(11, [...fc(0)]),

    ...storeMatEl(12, [OP.lGet, 1]),
    ...storeMatEl(13, [OP.lGet, 2]),
    ...storeMatEl(14, [OP.lGet, 3]),
    ...storeMatEl(15, [...fc(1)]),
  ]);

  // Func 3: distSq2D
  const bodyDistSq = encodeFuncBody([], [
    OP.lGet, 0, OP.lGet, 0, OP.fMul,
    OP.lGet, 1, OP.lGet, 1, OP.fMul,
    OP.fAdd,
  ]);

  // Func 4: groundElevation
  const inBox = (minX: number, maxX: number, minZ: number, maxZ: number): number[] => [
    OP.lGet, 0, ...fc(minX), OP.fGe,
    OP.lGet, 0, ...fc(maxX), OP.fLe,
    OP.iAnd,
    OP.lGet, 1, ...fc(minZ), OP.fGe,
    OP.iAnd,
    OP.lGet, 1, ...fc(maxZ), OP.fLe,
    OP.iAnd,
  ];
  const bodyGround = encodeFuncBody([[1, F32]], [
    ...inBox(-52, 56, -49.5, 49.5), OP.if, VOID,
    OP.lGet, 0, OP.lGet, 0, OP.fMul,
    OP.lGet, 1, OP.lGet, 1, OP.fMul,
    OP.fAdd, OP.fSqrt, OP.lTee, 2,
    ...fc(20.2), OP.fLe, OP.if, VOID, ...fc(1.32), OP.ret, OP.end,
    OP.lGet, 2, ...fc(22.4), OP.fLe, OP.if, VOID, ...fc(1.24), OP.ret, OP.end,
    OP.lGet, 2, ...fc(24.3), OP.fLe, OP.if, VOID, ...fc(1.04), OP.ret, OP.end,
    OP.lGet, 2, ...fc(26.2), OP.fLe, OP.if, VOID, ...fc(0.85), OP.ret, OP.end,
    OP.lGet, 2, ...fc(28.1), OP.fLe, OP.if, VOID, ...fc(0.68), OP.ret, OP.end,
    OP.lGet, 2, ...fc(30.0), OP.fLe, OP.if, VOID, ...fc(0.54), OP.ret, OP.end,
    ...fc(0.48), OP.ret,
    OP.end,

    ...inBox(70, 118, 25, 87), OP.if, VOID, ...fc(0.34), OP.ret, OP.end,
    ...inBox(80, 116, 91, 125), OP.if, VOID, ...fc(0.24), OP.ret, OP.end,
    ...inBox(30, 62, 78, 134), OP.if, VOID, ...fc(0.32), OP.ret, OP.end,
    ...inBox(-38, -10, 73, 95), OP.if, VOID, ...fc(0.5), OP.ret, OP.end,
    ...inBox(-8, 16, 74, 102), OP.if, VOID, ...fc(0.36), OP.ret, OP.end,

    ...inBox(-50, 126, 142, 258), OP.if, VOID,
    ...inBox(64, 108, 166, 258), OP.if, VOID, ...fc(0.35), OP.ret, OP.end,
    ...fc(0.32), OP.ret,
    OP.end,

    ...inBox(35, 101, -157, -71), OP.if, VOID, ...fc(0.28), OP.ret, OP.end,
    ...fc(0.14),
  ]);

  // Func 5: stepZombieSeparation
  const bodyZombieSep = encodeFuncBody([[14, I32], [13, F32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_ZOMBIES), OP.call, FN_CLAMP, OP.lTee, 6,
    ...ic(1), OP.iLeS, OP.if, VOID, OP.ret, OP.end,
    OP.lGet, 1, ...fc(0), OP.fLe, OP.if, VOID, OP.ret, OP.end,
    OP.lGet, 4, ...ic(0), OP.iLeS, OP.if, VOID, OP.ret, OP.end,
    OP.lGet, 5, ...ic(0), OP.iLeS, OP.if, VOID, OP.ret, OP.end,

    OP.lGet, 4, OP.lGet, 5, OP.iMul, ...ic(1), ...ic(MAX_WASM_CELLS), OP.call, FN_CLAMP, OP.lSet, 7,
    ...fc(1), OP.lGet, 1, OP.fDiv, OP.lSet, 20,

    ...ic(0), OP.lSet, 8,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 8, OP.lGet, 7, OP.iGeS, OP.brIf, 1,
    OP.lGet, 8, ...ic(2), OP.iShl, ...ic(-1), ...memOp(OP.iStore, OFF_CELL_HEAD),
    OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8,
    OP.br, 0,
    OP.end, OP.end,

    ...ic(0), OP.lSet, 8,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 8, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
    OP.lGet, 8, ...ic(2), OP.iShl, OP.lSet, 18,
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 4, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 10,
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 5, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 11,
    OP.lGet, 11, OP.lGet, 4, OP.iMul, OP.lGet, 10, OP.iAdd, OP.lTee, 9,
    OP.lGet, 7, OP.iLtS, OP.if, VOID,
    OP.lGet, 18,
    OP.lGet, 9, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_CELL_HEAD),
    ...memOp(OP.iStore, OFF_Z_NEXT),
    OP.lGet, 9, ...ic(2), OP.iShl, OP.lGet, 8, ...memOp(OP.iStore, OFF_CELL_HEAD),
    OP.else,
    OP.lGet, 18, ...ic(-1), ...memOp(OP.iStore, OFF_Z_NEXT),
    OP.end,
    OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8,
    OP.br, 0,
    OP.end, OP.end,

    ...ic(0), OP.lSet, 8,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 8, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
    OP.lGet, 8, ...ic(2), OP.iShl, OP.lTee, 18,
    ...memOp(OP.fLoad, OFF_Z_X), OP.lSet, 21,
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_Z), OP.lSet, 22,
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_RAD), OP.lTee, 23,
    ...fc(2.0), OP.fAdd, OP.lSet, 24,
    OP.lGet, 18, ...memOp(OP.iLoad, OFF_Z_ID), OP.lSet, 16,

    OP.lGet, 21, OP.lGet, 24, OP.fSub, OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 4, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 12,
    OP.lGet, 21, OP.lGet, 24, OP.fAdd, OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 4, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 13,
    OP.lGet, 22, OP.lGet, 24, OP.fSub, OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 5, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 14,
    OP.lGet, 22, OP.lGet, 24, OP.fAdd, OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 5, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 15,

    OP.lGet, 14, OP.lSet, 11,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 11, OP.lGet, 15, OP.iGtS, OP.brIf, 1,
    OP.lGet, 12, OP.lSet, 10,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 10, OP.lGet, 13, OP.iGtS, OP.brIf, 1,
    OP.lGet, 11, OP.lGet, 4, OP.iMul, OP.lGet, 10, OP.iAdd, ...ic(2), OP.iShl,
    ...memOp(OP.iLoad, OFF_CELL_HEAD), OP.lSet, 17,

    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 17, ...ic(-1), OP.iEq, OP.brIf, 1,
    OP.lGet, 17, ...ic(2), OP.iShl, OP.lTee, 19,
    ...memOp(OP.iLoad, OFF_Z_ID), OP.lGet, 16, OP.iGtS, OP.if, VOID,
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 19, ...memOp(OP.fLoad, OFF_Z_X), OP.fSub, OP.lSet, 25,
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 19, ...memOp(OP.fLoad, OFF_Z_Z), OP.fSub, OP.lSet, 26,
    OP.lGet, 23, OP.lGet, 19, ...memOp(OP.fLoad, OFF_Z_RAD), OP.fAdd, OP.lSet, 27,
    OP.lGet, 25, OP.lGet, 25, OP.fMul, OP.lGet, 26, OP.lGet, 26, OP.fMul, OP.fAdd, OP.lTee, 28,
    ...fc(0.0001), OP.fGt,
    OP.lGet, 28, OP.lGet, 27, OP.lGet, 27, OP.fMul, OP.fLt,
    OP.iAnd, OP.if, VOID,
    OP.lGet, 28, OP.fSqrt, OP.lSet, 29,
    OP.lGet, 27, OP.lGet, 29, OP.fSub, ...fc(0.4), OP.fMul, OP.lGet, 29, OP.fDiv, OP.lTee, 30,
    OP.lGet, 25, OP.fMul, OP.lSet, 31,
    OP.lGet, 26, OP.lGet, 30, OP.fMul, OP.lSet, 32,
    OP.lGet, 18, OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 31, OP.fAdd, ...memOp(OP.fStore, OFF_Z_X),
    OP.lGet, 18, OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 32, OP.fAdd, ...memOp(OP.fStore, OFF_Z_Z),
    OP.lGet, 19, OP.lGet, 19, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 31, OP.fSub, ...memOp(OP.fStore, OFF_Z_X),
    OP.lGet, 19, OP.lGet, 19, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 32, OP.fSub, ...memOp(OP.fStore, OFF_Z_Z),
    OP.end,
    OP.end,
    OP.lGet, 19, ...memOp(OP.iLoad, OFF_Z_NEXT), OP.lSet, 17,
    OP.br, 0,
    OP.end, OP.end,

    OP.lGet, 10, ...ic(1), OP.iAdd, OP.lSet, 10,
    OP.br, 0,
    OP.end, OP.end,
    OP.lGet, 11, ...ic(1), OP.iAdd, OP.lSet, 11,
    OP.br, 0,
    OP.end, OP.end,

    OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8,
    OP.br, 0,
    OP.end, OP.end,
  ]);

  // Func 6: stepParticles
  const bodyParticles = encodeFuncBody([[6, I32], [8, F32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_PARTICLES), OP.call, FN_CLAMP, OP.lSet, 2,
    ...ic(0), OP.lSet, 3,
    ...ic(0), OP.lSet, 4,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 4, OP.lGet, 2, OP.iGeS, OP.brIf, 1,
    OP.lGet, 4, ...ic(2), OP.iShl, OP.lTee, 5,
    ...memOp(OP.iLoad, OFF_P_ACTIVE), OP.if, VOID,
    ...ic(OFF_P_MAT), OP.lGet, 4, ...ic(6), OP.iShl, OP.iAdd, OP.lSet, 7,
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_LIFE), OP.lGet, 1, OP.fSub, OP.lTee, 8,
    ...fc(0), OP.fLe, OP.if, VOID,
    OP.lGet, 5, ...ic(0), ...memOp(OP.iStore, OFF_P_ACTIVE),
    OP.lGet, 5, ...fc(0), ...memOp(OP.fStore, OFF_P_LIFE),
    ...ic(0), OP.lSet, 6,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 6, ...ic(64), OP.iGeS, OP.brIf, 1,
    OP.lGet, 7, OP.lGet, 6, OP.iAdd, ...fc(0), ...memOp(OP.fStore, 0),
    OP.lGet, 6, ...ic(4), OP.iAdd, OP.lSet, 6,
    OP.br, 0,
    OP.end, OP.end,
    OP.lGet, 7, ...fc(-50), ...memOp(OP.fStore, 52),
    OP.lGet, 7, ...fc(1), ...memOp(OP.fStore, 60),
    OP.else,
    OP.lGet, 3, ...ic(1), OP.iAdd, OP.lSet, 3,
    OP.lGet, 5, OP.lGet, 8, ...memOp(OP.fStore, OFF_P_LIFE),
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_VY), ...fc(18), OP.lGet, 1, OP.fMul, OP.fSub, OP.lSet, 9,
    OP.lGet, 5, OP.lGet, 9, ...memOp(OP.fStore, OFF_P_VY),
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_X), OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_VX), OP.lGet, 1, OP.fMul, OP.fAdd, OP.lSet, 10,
    OP.lGet, 5, OP.lGet, 10, ...memOp(OP.fStore, OFF_P_X),
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_Y), OP.lGet, 9, OP.lGet, 1, OP.fMul, OP.fAdd, ...fc(0.15), OP.fMax, OP.lSet, 11,
    OP.lGet, 5, OP.lGet, 11, ...memOp(OP.fStore, OFF_P_Y),
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_Z), OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_VZ), OP.lGet, 1, OP.fMul, OP.fAdd, OP.lSet, 12,
    OP.lGet, 5, OP.lGet, 12, ...memOp(OP.fStore, OFF_P_Z),
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_RX), ...fc(8), OP.lGet, 1, OP.fMul, OP.fAdd, OP.lSet, 13,
    OP.lGet, 5, OP.lGet, 13, ...memOp(OP.fStore, OFF_P_RX),
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_RY), ...fc(6), OP.lGet, 1, OP.fMul, OP.fAdd, OP.lSet, 14,
    OP.lGet, 5, OP.lGet, 14, ...memOp(OP.fStore, OFF_P_RY),
    OP.lGet, 8, OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_MAX_LIFE), OP.fDiv, OP.lSet, 15,
    OP.lGet, 7, OP.lGet, 10, OP.lGet, 11, OP.lGet, 12, OP.lGet, 13, OP.lGet, 14, ...fc(0),
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_SCALE), OP.lGet, 15, OP.fMul,
    OP.call, FN_MAT4,
    OP.end,
    OP.end,
    OP.lGet, 4, ...ic(1), OP.iAdd, OP.lSet, 4,
    OP.br, 0,
    OP.end, OP.end,
    OP.lGet, 3,
  ]);

  // Func 7: stepFountainDrops
  const bodyDrops = encodeFuncBody([[3, I32], [10, F32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_FOUNTAIN_MATS), OP.call, FN_CLAMP, OP.lTee, 2,
    OP.iEqz, OP.if, VOID, OP.ret, OP.end,
    ...fc(1), OP.lGet, 2, OP.fConvertIS, OP.fDiv, OP.lSet, 5,
    ...ic(0), OP.lSet, 3,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 3, OP.lGet, 2, OP.iGeS, OP.brIf, 1,
    OP.lGet, 3, OP.fConvertIS, OP.lSet, 6,
    OP.lGet, 3, ...ic(3), OP.iRemS, ...ic(2), OP.iEq, OP.lTee, 4,
    OP.if, VOID,
    OP.lGet, 1, ...fc(1.65), OP.fMul, OP.lGet, 6, OP.lGet, 5, OP.fMul, ...fc(5.0), OP.fMul, OP.fAdd, OP.lTee, 7,
    OP.fFloor, OP.lSet, 8,
    OP.lGet, 7, OP.lGet, 8, OP.fSub, OP.lSet, 9,
    OP.lGet, 6, ...fc((Math.PI * 2) / 36), OP.fMul, OP.lGet, 8, ...fc(Math.PI / 3), OP.fMul, OP.fAdd, OP.lSet, 10,
    ...fc(3.72), OP.lGet, 9, ...fc(0.72), OP.fMul, OP.fAdd, OP.lSet, 11,
    ...fc(1.23), OP.lGet, 9, ...fc(1.0), OP.lGet, 9, OP.fSub, OP.fMul, ...fc(2.25), OP.fMul, OP.fAdd, OP.lSet, 13,
    OP.lGet, 9, ...fc(Math.PI), OP.fMul, ...ic(0), OP.call, FN_TRIG, OP.lTee, 12,
    ...fc(0.82), OP.fMul, ...fc(0.20), OP.fAdd, OP.lSet, 14,
    OP.else,
    OP.lGet, 1, ...fc(0.92), OP.fMul, OP.lGet, 6, OP.lGet, 5, OP.fMul, ...fc(3.0), OP.fMul, OP.fAdd, OP.lTee, 7,
    OP.fFloor, OP.lSet, 8,
    OP.lGet, 7, OP.lGet, 8, OP.fSub, OP.lSet, 9,
    OP.lGet, 6, ...fc(2.399963), OP.fMul, OP.lGet, 1, ...fc(0.28), OP.fMul, OP.fAdd, OP.lGet, 8, ...fc(1.1), OP.fMul, OP.fAdd, OP.lSet, 10,
    ...fc(0.20), OP.lGet, 9, ...fc(1.72), OP.fMul, OP.fAdd, OP.lSet, 11,
    ...fc(4.35), OP.lGet, 9, ...fc(3.65), OP.lGet, 9, ...fc(5.60), OP.fMul, OP.fSub, OP.fMul, OP.fAdd,
    ...fc(2.38), OP.fMax, OP.lSet, 13,
    OP.lGet, 9, ...fc(Math.PI), OP.fMul, ...ic(0), OP.call, FN_TRIG, OP.lTee, 12,
    ...fc(0.90), OP.fMul, ...fc(0.22), OP.fAdd, OP.lSet, 14,
    OP.end,
    ...ic(OFF_F_MAT), OP.lGet, 3, ...ic(6), OP.iShl, OP.iAdd,
    OP.lGet, 10, ...ic(1), OP.call, FN_TRIG, OP.lGet, 11, OP.fMul,
    OP.lGet, 13,
    OP.lGet, 10, ...ic(0), OP.call, FN_TRIG, OP.lGet, 11, OP.fMul,
    OP.lGet, 1, ...fc(2), OP.fMul, OP.lGet, 6, OP.fAdd,
    OP.lGet, 10, OP.fNeg,
    ...fc(0),
    OP.lGet, 14,
    OP.call, FN_MAT4,
    OP.lGet, 3, ...ic(1), OP.iAdd, OP.lSet, 3,
    OP.br, 0,
    OP.end, OP.end,
  ]);

  // Func 8: stepFountainShards
  const bodyShards = encodeFuncBody([[5, I32], [7, F32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_FOUNTAIN_MATS), OP.call, FN_CLAMP, OP.lSet, 4,
    OP.lGet, 1, ...ic(0), OP.lGet, 4, OP.call, FN_CLAMP, OP.lSet, 5,
    OP.lGet, 5, OP.fConvertIS, ...fc(1), OP.lGet, 5, ...ic(1), OP.iGtS, OP.select, OP.lSet, 9,
    OP.lGet, 3, OP.fConvertIS, OP.lSet, 10,
    ...ic(0), OP.lSet, 6,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 6, OP.lGet, 4, OP.iGeS, OP.brIf, 1,
    ...ic(OFF_F_MAT), OP.lGet, 6, ...ic(6), OP.iShl, OP.iAdd, OP.lSet, 7,
    OP.lGet, 6, OP.lGet, 5, OP.iLtS, OP.if, VOID,
    OP.lGet, 6, OP.fConvertIS, OP.lSet, 11,
    OP.lGet, 11, OP.lGet, 9, OP.fDiv, ...fc(Math.PI * 2), OP.fMul,
    OP.lGet, 2, ...fc(0.45), OP.lGet, 10, ...fc(0.08), OP.fMul, OP.fAdd, OP.fMul, OP.fAdd, OP.lSet, 12,
    OP.lGet, 6, ...ic(1), OP.iAnd, OP.fConvertIS, OP.lSet, 13,
    ...fc(6.4), OP.lGet, 13, ...fc(1.8), OP.fMul, OP.fAdd, OP.lSet, 14,
    ...fc(2.6), OP.lGet, 13, ...fc(0.75), OP.fMul, OP.fAdd,
    OP.lGet, 2, ...fc(2.4), OP.fMul, OP.lGet, 11, OP.fAdd, ...ic(0), OP.call, FN_TRIG, ...fc(0.35), OP.fMul, OP.fAdd, OP.lSet, 15,
    OP.lGet, 7,
    OP.lGet, 12, ...ic(1), OP.call, FN_TRIG, OP.lGet, 14, OP.fMul,
    OP.lGet, 15,
    OP.lGet, 12, ...ic(0), OP.call, FN_TRIG, OP.lGet, 14, OP.fMul,
    OP.lGet, 2, ...fc(1.4), OP.fMul,
    OP.lGet, 12, OP.fNeg,
    OP.lGet, 2, ...fc(0.9), OP.fMul,
    ...fc(0.75), OP.lGet, 10, ...fc(0.08), OP.fMul, OP.fAdd,
    OP.call, FN_MAT4,
    OP.else,
    ...ic(0), OP.lSet, 8,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 8, ...ic(64), OP.iGeS, OP.brIf, 1,
    OP.lGet, 7, OP.lGet, 8, OP.iAdd, ...fc(0), ...memOp(OP.fStore, 0),
    OP.lGet, 8, ...ic(4), OP.iAdd, OP.lSet, 8,
    OP.br, 0,
    OP.end, OP.end,
    OP.lGet, 7, ...fc(0.001), ...memOp(OP.fStore, 0),
    OP.lGet, 7, ...fc(0.001), ...memOp(OP.fStore, 20),
    OP.lGet, 7, ...fc(0.001), ...memOp(OP.fStore, 40),
    OP.lGet, 7, ...fc(-20), ...memOp(OP.fStore, 52),
    OP.lGet, 7, ...fc(1), ...memOp(OP.fStore, 60),
    OP.end,
    OP.lGet, 6, ...ic(1), OP.iAdd, OP.lSet, 6,
    OP.br, 0,
    OP.end, OP.end,
  ]);

  // Func 9..11: System 1 (Monster AI)
  const bodyAtan2 = buildFastAtan2Body();
  const bodyXorshift = buildXorshiftBody();
  const bodyMonsterAI = buildStepMonsterAIBody(FN_CLAMP, FN_TRIG, FN_ATAN2, FN_XORSHIFT);

  // Func 12..15: System 2 (Collision Detection)
  const bodyIsInsidePlaza = buildIsInsidePlazaBody();
  const bodyRebuildColGrid = buildRebuildColliderGridBody(FN_CLAMP);
  const bodyResolveCircle = buildResolveCircleBody(FN_CLAMP, FN_IS_INSIDE_PLAZA);
  const bodyResolveZombiesBatch = buildResolveZombiesBatchBody(FN_CLAMP, FN_RESOLVE_CIRCLE);

  // Func 16..21: System 3 (Combat & Damage)
  const cClassMult = buildComputeClassDamageMultBody();
  const bodyClassDamageMult = encodeFuncBody(cClassMult.locals, cClassMult.body);
  const cDmgStag = buildComputeDamageAndStaggerBody();
  const bodyDamageAndStagger = encodeFuncBody(cDmgStag.locals, cDmgStag.body);
  const cPlDmg = buildComputePlayerDamageTakenBody();
  const bodyPlayerDamageTaken = encodeFuncBody(cPlDmg.locals, cPlDmg.body);
  const cMeleeArc = buildEvaluateMeleeArcHitsBody();
  const bodyEvaluateMeleeArcHits = encodeFuncBody(cMeleeArc.locals, cMeleeArc.body);
  const cChain = buildFindNearestChainTargetBody();
  const bodyFindNearestChainTarget = encodeFuncBody(cChain.locals, cChain.body);
  const cCombo = buildGetComboTierIndexBody();
  const bodyGetComboTierIndex = encodeFuncBody(cCombo.locals, cCombo.body);

  // Func 22..24: System 4 (Pathfinding)
  const nBuild = buildNavGridBody(FN_CLAMP, FN_IS_INSIDE_PLAZA);
  const bodyBuildNavGrid = encodeFuncBody(nBuild.locals, nBuild.body);
  const nFlow = buildComputeFlowFieldBody(FN_CLAMP);
  const bodyComputeFlowField = encodeFuncBody(nFlow.locals, nFlow.body);
  const nPath = buildFindPathWaypointsBody(FN_CLAMP);
  const bodyFindPathWaypoints = encodeFuncBody(nPath.locals, nPath.body);

  // Func 25..27: System 5 (Procedural World & Wave Generation)
  const wRoster = buildGenerateWaveRosterBody();
  const bodyGenerateWaveRoster = encodeFuncBody(wRoster.locals, wRoster.body);
  const wAmb = buildGenerateAmbientPointsBody(FN_CLAMP, FN_TRIG);
  const bodyGenerateAmbientPoints = encodeFuncBody(wAmb.locals, wAmb.body);
  const wStreet = buildPickStreetSpawnPosBody(FN_CLAMP, FN_XORSHIFT, FN_IS_INSIDE_PLAZA, FN_RESOLVE_CIRCLE);
  const bodyPickStreetSpawnPos = encodeFuncBody(wStreet.locals, wStreet.body);

  // Func 28..31: System 6 (Entity Updates & Game Simulation)
  const sProj = buildStepProjectilesBody(FN_CLAMP, FN_IS_INSIDE_PLAZA);
  const bodyStepProjectiles = encodeFuncBody(sProj.locals, sProj.body);
  const sOrbs = buildStepExpOrbsBody(FN_CLAMP, FN_TRIG);
  const bodyStepExpOrbs = encodeFuncBody(sOrbs.locals, sOrbs.body);
  const sBile = buildStepBilePoolsBody(FN_CLAMP);
  const bodyStepBilePools = encodeFuncBody(sBile.locals, sBile.body);
  const sPick = buildStepPickupsBody(FN_CLAMP, FN_TRIG, FN_GROUND);
  const bodyStepPickups = encodeFuncBody(sPick.locals, sPick.body);

  const bodies = [
    bodyClamp,
    bodyTrig,
    bodyMat4,
    bodyDistSq,
    bodyGround,
    bodyZombieSep,
    bodyParticles,
    bodyDrops,
    bodyShards,
    bodyAtan2,
    bodyXorshift,
    bodyMonsterAI,
    bodyIsInsidePlaza,
    bodyRebuildColGrid,
    bodyResolveCircle,
    bodyResolveZombiesBatch,
    bodyClassDamageMult,
    bodyDamageAndStagger,
    bodyPlayerDamageTaken,
    bodyEvaluateMeleeArcHits,
    bodyFindNearestChainTarget,
    bodyGetComboTierIndex,
    bodyBuildNavGrid,
    bodyComputeFlowField,
    bodyFindPathWaypoints,
    bodyGenerateWaveRoster,
    bodyGenerateAmbientPoints,
    bodyPickStreetSpawnPos,
    bodyStepProjectiles,
    bodyStepExpOrbs,
    bodyStepBilePools,
    bodyStepPickups,
  ];
  const codePayload: number[] = [];
  uleb(bodies.length, codePayload);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = 0; j < bodies[i].length; j++) codePayload.push(bodies[i][j]);
  }

  const raw = [
    0x00, 0x61, 0x73, 0x6d,
    0x01, 0x00, 0x00, 0x00,
    ...encodeSection(1, typePayload),
    ...encodeSection(3, funcPayload),
    ...encodeSection(5, memPayload),
    ...encodeSection(7, exportPayload),
    ...encodeSection(10, codePayload),
  ];
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  out.set(raw);
  return out;
}

function writeJsMat4XYZ(
  out: Float32Array,
  base: number,
  px: number,
  py: number,
  pz: number,
  rx: number,
  ry: number,
  rz: number,
  s: number
): void {
  const a = Math.cos(rx);
  const b = Math.sin(rx);
  const c = Math.cos(ry);
  const d = Math.sin(ry);
  const e = Math.cos(rz);
  const f = Math.sin(rz);
  const ae = a * e;
  const af = a * f;
  const be = b * e;
  const bf = b * f;

  out[base] = c * e * s;
  out[base + 1] = (af + be * d) * s;
  out[base + 2] = (bf - ae * d) * s;
  out[base + 3] = 0;

  out[base + 4] = -c * f * s;
  out[base + 5] = (ae - bf * d) * s;
  out[base + 6] = (be + af * d) * s;
  out[base + 7] = 0;

  out[base + 8] = d * s;
  out[base + 9] = -b * c * s;
  out[base + 10] = a * c * s;
  out[base + 11] = 0;

  out[base + 12] = px;
  out[base + 13] = py;
  out[base + 14] = pz;
  out[base + 15] = 1;
}

export interface WasmComputeKernels {
  readonly isWasmActive: boolean;
  readonly maxZombies: number;
  readonly maxParticles: number;
  // Legacy SoA
  readonly zX: Float32Array;
  readonly zZ: Float32Array;
  readonly zRad: Float32Array;
  readonly zId: Int32Array;
  readonly pActive: Int32Array;
  readonly pLife: Float32Array;
  readonly pMaxLife: Float32Array;
  readonly pX: Float32Array;
  readonly pY: Float32Array;
  readonly pZ: Float32Array;
  readonly pVx: Float32Array;
  readonly pVy: Float32Array;
  readonly pVz: Float32Array;
  readonly pScale: Float32Array;
  readonly pRx: Float32Array;
  readonly pRy: Float32Array;
  readonly pMatOut: Float32Array;
  readonly fMatOut: Float32Array;
  // System 1: Monster AI SoA
  readonly zKind: Int32Array;
  readonly zState: Int32Array;
  readonly zFlags: Int32Array;
  readonly zSpeed: Float32Array;
  readonly zHp: Float32Array;
  readonly zMaxHp: Float32Array;
  readonly zDamage: Float32Array;
  readonly zAttackCd: Float32Array;
  readonly zWindupTimer: Float32Array;
  readonly zRecoveryTimer: Float32Array;
  readonly zStaggerTimer: Float32Array;
  readonly zWailBuffTimer: Float32Array;
  readonly zWanderTimer: Float32Array;
  readonly zWanderAngle: Float32Array;
  readonly zFlankSign: Float32Array;
  readonly zFlankSwitch: Float32Array;
  readonly zLungeX: Float32Array;
  readonly zLungeZ: Float32Array;
  readonly zRotY: Float32Array;
  readonly zMoveSpd: Float32Array;
  readonly zActionOut: Int32Array;
  readonly zTelegraphScale: Float32Array;
  readonly zStagger: Float32Array;
  readonly zMaxStagger: Float32Array;
  // System 2: Static OBB Collision SoA
  readonly maxColliders: number;
  readonly colCx: Float32Array;
  readonly colCz: Float32Array;
  readonly colHalfW: Float32Array;
  readonly colHalfD: Float32Array;
  readonly colCosY: Float32Array;
  readonly colSinY: Float32Array;
  readonly colAabbHx: Float32Array;
  readonly colAabbHz: Float32Array;
  readonly colRotated: Int32Array;
  readonly colPhaseable: Int32Array;
  readonly colMetaF: Float32Array;
  // System 3: Combat & Damage Buffers
  readonly cHitIdx: Int32Array;
  readonly cHitDirX: Float32Array;
  readonly cHitDirZ: Float32Array;
  readonly cScratchF: Float32Array;
  readonly cScratchI: Int32Array;
  // System 4: Pathfinding Buffers
  readonly navPathX: Float32Array;
  readonly navPathZ: Float32Array;
  // System 5: Procedural World & Wave Generation Buffers
  readonly wgWaveKind: Int32Array;
  readonly wgWaveTier: Int32Array;
  readonly wgWaveElem: Int32Array;
  readonly wgWaveMeta: Int32Array;
  readonly wgWaveMult: Float32Array;
  readonly wgAmbPos: Float32Array;
  readonly wgAmbDrift: Float32Array;
  readonly wgAmbPhase: Float32Array;
  readonly wgAmbSize: Float32Array;
  readonly wgAmbPalIdx: Int32Array;
  readonly wgStreetSeg: Float32Array;
  // System 6: Entity Simulation Buffers
  readonly prX: Float32Array;
  readonly prY: Float32Array;
  readonly prZ: Float32Array;
  readonly prVx: Float32Array;
  readonly prVz: Float32Array;
  readonly prLife: Float32Array;
  readonly prRad: Float32Array;
  readonly prPierce: Int32Array;
  readonly prFlags: Int32Array;
  readonly prEventOut: Int32Array;
  readonly prHitZIdx: Int32Array;
  readonly orbX: Float32Array;
  readonly orbZ: Float32Array;
  readonly orbY: Float32Array;
  readonly orbPhase: Float32Array;
  readonly orbCollected: Int32Array;
  readonly bpX: Float32Array;
  readonly bpZ: Float32Array;
  readonly bpRad: Float32Array;
  readonly bpLife: Float32Array;
  readonly bpTickCd: Float32Array;
  readonly bpEventOut: Int32Array;
  readonly pkX: Float32Array;
  readonly pkZ: Float32Array;
  readonly pkY: Float32Array;
  readonly pkPhase: Float32Array;
  readonly pkCollected: Int32Array;
  // Kernels
  distSq2D(dx: number, dz: number): number;
  groundElevation(x: number, z: number): number;
  stepZombieSeparation(
    count: number,
    cellSize: number,
    minX: number,
    minZ: number,
    cols: number,
    rows: number
  ): void;
  stepParticles(capacity: number, dt: number): number;
  stepFountainDrops(count: number, elapsed: number): void;
  stepFountainShards(
    maxCount: number,
    activeCount: number,
    elapsed: number,
    fountainTier: number
  ): void;
  stepMonsterAI(
    count: number,
    dt: number,
    playerX: number,
    playerZ: number,
    playerInvuln: number,
    wave: number,
    rngSeed: number,
    useFlowField: number
  ): number;
  isInsidePlaza(x: number, z: number, pad: number): number;
  rebuildColliderGrid(
    count: number,
    cellSize: number,
    minX: number,
    minZ: number,
    cols: number,
    rows: number
  ): void;
  resolveCircleCollision(
    x: number,
    z: number,
    radius: number,
    blockPlaza: number,
    ignorePhaseable?: number
  ): void;
  resolveZombiesCollisionBatch(count: number, blockPlaza: number): void;
  computeClassDamageMult(
    classId: number,
    stacks: number,
    maxStacks: number,
    dist: number,
    playerHpRatio: number,
    targetHpRatio: number,
    isMoving: number
  ): void;
  computeDamageAndStagger(
    rawDmg: number,
    staggerAmt: number,
    kbDirX: number,
    kbDirZ: number,
    kbForce: number,
    curState: number,
    curHp: number,
    curStagger: number,
    maxStagger: number,
    isHeavyArmored: number
  ): number;
  computePlayerDamageTaken(
    amount: number,
    modsDmgTaken: number,
    statsDmgTakenMult: number,
    def: number
  ): number;
  evaluateMeleeArcHits(
    count: number,
    px: number,
    pz: number,
    faceX: number,
    faceZ: number,
    range: number,
    arcCos: number
  ): number;
  findNearestChainTarget(
    count: number,
    srcIdx: number,
    srcX: number,
    srcZ: number,
    maxRangeSq: number
  ): number;
  getComboTierIndex(combo: number): number;
  buildNavGrid(blockPlaza: number): void;
  computeFlowField(targetX: number, targetZ: number): number;
  findPathWaypoints(startX: number, startZ: number, goalX: number, goalZ: number): number;
  generateWaveRoster(waveNum: number): void;
  generateAmbientPoints(mode: number, count: number, seedIn: number): number;
  pickStreetSpawnPos(
    segCount: number,
    totalWeight: number,
    playerX: number,
    playerZ: number,
    minDist: number,
    rngSeed: number
  ): number;
  stepProjectiles(
    projCount: number,
    zCount: number,
    dt: number,
    px: number,
    pz: number,
    playerRad: number
  ): void;
  stepExpOrbs(
    count: number,
    dt: number,
    px: number,
    pz: number,
    magRadius: number
  ): number;
  stepBilePools(
    count: number,
    dt: number,
    px: number,
    pz: number,
    playerRad: number,
    playerInvuln: number
  ): number;
  stepPickups(count: number, dt: number, px: number, pz: number): number;
}

function createComputeKernels(): WasmComputeKernels {
  let buffer: ArrayBuffer;
  let isWasmActive = false;
  let wasmExports: Record<string, unknown> | null = null;

  try {
    if (typeof WebAssembly !== 'undefined') {
      const bytes = buildComputeWasmBytes();
      if (WebAssembly.validate(bytes)) {
        const mod = new WebAssembly.Module(bytes);
        const inst = new WebAssembly.Instance(mod);
        const mem = inst.exports.memory as WebAssembly.Memory | undefined;
        if (mem && mem.buffer.byteLength >= WASM_PAGES * 65536) {
          buffer = mem.buffer;
          wasmExports = inst.exports as Record<string, unknown>;
          isWasmActive = true;
        }
      }
    }
  } catch {
    // Graceful JS fallback when CSP blocks synchronous WebAssembly instantiation
  }

  if (!buffer!) {
    buffer = new ArrayBuffer(WASM_PAGES * 65536);
  }

  const zX = new Float32Array(buffer, OFF_Z_X, MAX_WASM_ZOMBIES);
  const zZ = new Float32Array(buffer, OFF_Z_Z, MAX_WASM_ZOMBIES);
  const zRad = new Float32Array(buffer, OFF_Z_RAD, MAX_WASM_ZOMBIES);
  const zId = new Int32Array(buffer, OFF_Z_ID, MAX_WASM_ZOMBIES);
  const zNext = new Int32Array(buffer, OFF_Z_NEXT, MAX_WASM_ZOMBIES);
  const cellHead = new Int32Array(buffer, OFF_CELL_HEAD, MAX_WASM_CELLS);

  const pActive = new Int32Array(buffer, OFF_P_ACTIVE, MAX_WASM_PARTICLES);
  const pLife = new Float32Array(buffer, OFF_P_LIFE, MAX_WASM_PARTICLES);
  const pMaxLife = new Float32Array(buffer, OFF_P_MAX_LIFE, MAX_WASM_PARTICLES);
  const pX = new Float32Array(buffer, OFF_P_X, MAX_WASM_PARTICLES);
  const pY = new Float32Array(buffer, OFF_P_Y, MAX_WASM_PARTICLES);
  const pZ = new Float32Array(buffer, OFF_P_Z, MAX_WASM_PARTICLES);
  const pVx = new Float32Array(buffer, OFF_P_VX, MAX_WASM_PARTICLES);
  const pVy = new Float32Array(buffer, OFF_P_VY, MAX_WASM_PARTICLES);
  const pVz = new Float32Array(buffer, OFF_P_VZ, MAX_WASM_PARTICLES);
  const pScale = new Float32Array(buffer, OFF_P_SCALE, MAX_WASM_PARTICLES);
  const pRx = new Float32Array(buffer, OFF_P_RX, MAX_WASM_PARTICLES);
  const pRy = new Float32Array(buffer, OFF_P_RY, MAX_WASM_PARTICLES);
  const pMatOut = new Float32Array(buffer, OFF_P_MAT, MAX_WASM_PARTICLES * 16);
  const fMatOut = new Float32Array(buffer, OFF_F_MAT, MAX_WASM_FOUNTAIN_MATS * 16);

  // System 1 Monster AI views
  const zKind = new Int32Array(buffer, OFF_Z_KIND, MAX_WASM_ZOMBIES);
  const zState = new Int32Array(buffer, OFF_Z_STATE, MAX_WASM_ZOMBIES);
  const zFlags = new Int32Array(buffer, OFF_Z_FLAGS, MAX_WASM_ZOMBIES);
  const zSpeed = new Float32Array(buffer, OFF_Z_SPEED, MAX_WASM_ZOMBIES);
  const zHp = new Float32Array(buffer, OFF_Z_HP, MAX_WASM_ZOMBIES);
  const zMaxHp = new Float32Array(buffer, OFF_Z_MAX_HP, MAX_WASM_ZOMBIES);
  const zDamage = new Float32Array(buffer, OFF_Z_DAMAGE, MAX_WASM_ZOMBIES);
  const zAttackCd = new Float32Array(buffer, OFF_Z_ATTACK_CD, MAX_WASM_ZOMBIES);
  const zWindupTimer = new Float32Array(buffer, OFF_Z_WINDUP_TIMER, MAX_WASM_ZOMBIES);
  const zRecoveryTimer = new Float32Array(buffer, OFF_Z_RECOVERY_TIMER, MAX_WASM_ZOMBIES);
  const zStaggerTimer = new Float32Array(buffer, OFF_Z_STAGGER_TIMER, MAX_WASM_ZOMBIES);
  const zWailBuffTimer = new Float32Array(buffer, OFF_Z_WAIL_BUFF_TIMER, MAX_WASM_ZOMBIES);
  const zWanderTimer = new Float32Array(buffer, OFF_Z_WANDER_TIMER, MAX_WASM_ZOMBIES);
  const zWanderAngle = new Float32Array(buffer, OFF_Z_WANDER_ANGLE, MAX_WASM_ZOMBIES);
  const zFlankSign = new Float32Array(buffer, OFF_Z_FLANK_SIGN, MAX_WASM_ZOMBIES);
  const zFlankSwitch = new Float32Array(buffer, OFF_Z_FLANK_SWITCH, MAX_WASM_ZOMBIES);
  const zLungeX = new Float32Array(buffer, OFF_Z_LUNGE_X, MAX_WASM_ZOMBIES);
  const zLungeZ = new Float32Array(buffer, OFF_Z_LUNGE_Z, MAX_WASM_ZOMBIES);
  const zRotY = new Float32Array(buffer, OFF_Z_ROT_Y, MAX_WASM_ZOMBIES);
  const zMoveSpd = new Float32Array(buffer, OFF_Z_MOVE_SPD, MAX_WASM_ZOMBIES);
  const zActionOut = new Int32Array(buffer, OFF_Z_ACTION_OUT, MAX_WASM_ZOMBIES);
  const zTelegraphScale = new Float32Array(buffer, OFF_Z_TELEGRAPH_SCALE, MAX_WASM_ZOMBIES);
  const zStagger = new Float32Array(buffer, OFF_Z_STAGGER, MAX_WASM_ZOMBIES);
  const zMaxStagger = new Float32Array(buffer, OFF_Z_MAX_STAGGER, MAX_WASM_ZOMBIES);

  const navBlocked = new Int32Array(buffer, OFF_NAV_BLOCKED, NAV_CELLS);
  const navDist = new Float32Array(buffer, OFF_NAV_DIST, NAV_CELLS);
  const navQueue = new Int32Array(buffer, OFF_NAV_QUEUE, NAV_CELLS);
  const navCameFrom = new Int32Array(buffer, OFF_NAV_CAME_FROM, NAV_CELLS);
  const navPathX = new Float32Array(buffer, OFF_NAV_PATH_X, MAX_NAV_PATH);
  const navPathZ = new Float32Array(buffer, OFF_NAV_PATH_Z, MAX_NAV_PATH);
  const navMeta = new Int32Array(buffer, OFF_NAV_META, 16);
  const navMetaF = new Float32Array(buffer, OFF_NAV_META_F, 16);
  const navFlowX = new Float32Array(buffer, OFF_NAV_FLOW_X, NAV_CELLS);
  const navFlowZ = new Float32Array(buffer, OFF_NAV_FLOW_Z, NAV_CELLS);

  // System 2 Static OBB Collision views
  const colCx = new Float32Array(buffer, OFF_COL_CX, MAX_WASM_COLLIDERS);
  const colCz = new Float32Array(buffer, OFF_COL_CZ, MAX_WASM_COLLIDERS);
  const colHalfW = new Float32Array(buffer, OFF_COL_HALF_W, MAX_WASM_COLLIDERS);
  const colHalfD = new Float32Array(buffer, OFF_COL_HALF_D, MAX_WASM_COLLIDERS);
  const colCosY = new Float32Array(buffer, OFF_COL_COS_Y, MAX_WASM_COLLIDERS);
  const colSinY = new Float32Array(buffer, OFF_COL_SIN_Y, MAX_WASM_COLLIDERS);
  const colAabbHx = new Float32Array(buffer, OFF_COL_AABB_HX, MAX_WASM_COLLIDERS);
  const colAabbHz = new Float32Array(buffer, OFF_COL_AABB_HZ, MAX_WASM_COLLIDERS);
  const colRotated = new Int32Array(buffer, OFF_COL_ROTATED, MAX_WASM_COLLIDERS);
  const colPhaseable = new Int32Array(buffer, OFF_COL_PHASEABLE, MAX_WASM_COLLIDERS);
  const colVisitStamp = new Int32Array(buffer, OFF_COL_VISIT_STAMP, MAX_WASM_COLLIDERS);
  const colCellHead = new Int32Array(buffer, OFF_COL_CELL_HEAD, MAX_WASM_COL_CELLS);
  const colEntryIdx = new Int32Array(buffer, OFF_COL_ENTRY_IDX, MAX_WASM_COL_ENTRIES);
  const colEntryNext = new Int32Array(buffer, OFF_COL_ENTRY_NEXT, MAX_WASM_COL_ENTRIES);
  const colMeta = new Int32Array(buffer, OFF_COL_META, 16);
  const colMetaF = new Float32Array(buffer, OFF_COL_META_F, 16);

  // System 3 Combat & Damage views
  const cHitIdx = new Int32Array(buffer, OFF_C_HIT_IDX, MAX_WASM_ZOMBIES);
  const cHitDirX = new Float32Array(buffer, OFF_C_HIT_DIR_X, MAX_WASM_ZOMBIES);
  const cHitDirZ = new Float32Array(buffer, OFF_C_HIT_DIR_Z, MAX_WASM_ZOMBIES);
  const cScratchF = new Float32Array(buffer, OFF_C_SCRATCH_F, 32);
  const cScratchI = new Int32Array(buffer, OFF_C_SCRATCH_I, 32);

  // System 5 Procedural World & Wave Generation views
  const wgWaveKind = new Int32Array(buffer, OFF_WG_WAVE_KIND, MAX_WAVE_SPECS);
  const wgWaveTier = new Int32Array(buffer, OFF_WG_WAVE_TIER, MAX_WAVE_SPECS);
  const wgWaveElem = new Int32Array(buffer, OFF_WG_WAVE_ELEM, MAX_WAVE_SPECS);
  const wgWaveMeta = new Int32Array(buffer, OFF_WG_WAVE_META, 16);
  const wgWaveMult = new Float32Array(buffer, OFF_WG_WAVE_MULT, 16);
  const wgAmbPos = new Float32Array(buffer, OFF_WG_AMB_POS, MAX_AMB_POINTS * 3);
  const wgAmbDrift = new Float32Array(buffer, OFF_WG_AMB_DRIFT, MAX_AMB_POINTS * 3);
  const wgAmbPhase = new Float32Array(buffer, OFF_WG_AMB_PHASE, MAX_AMB_POINTS);
  const wgAmbSize = new Float32Array(buffer, OFF_WG_AMB_SIZE, MAX_AMB_POINTS);
  const wgAmbPalIdx = new Int32Array(buffer, OFF_WG_AMB_PAL_IDX, MAX_AMB_POINTS);
  const wgStreetSeg = new Float32Array(buffer, OFF_WG_STREET_SEG, MAX_STREET_SEGS * 8);

  // System 6 Entity Simulation views
  const prX = new Float32Array(buffer, OFF_PR_X, MAX_WASM_PROJS);
  const prY = new Float32Array(buffer, OFF_PR_Y, MAX_WASM_PROJS);
  const prZ = new Float32Array(buffer, OFF_PR_Z, MAX_WASM_PROJS);
  const prVx = new Float32Array(buffer, OFF_PR_VX, MAX_WASM_PROJS);
  const prVz = new Float32Array(buffer, OFF_PR_VZ, MAX_WASM_PROJS);
  const prLife = new Float32Array(buffer, OFF_PR_LIFE, MAX_WASM_PROJS);
  const prRad = new Float32Array(buffer, OFF_PR_RAD, MAX_WASM_PROJS);
  const prPierce = new Int32Array(buffer, OFF_PR_PIERCE, MAX_WASM_PROJS);
  const prFlags = new Int32Array(buffer, OFF_PR_FLAGS, MAX_WASM_PROJS);
  const prEventOut = new Int32Array(buffer, OFF_PR_EVENT_OUT, MAX_WASM_PROJS);
  const prHitZIdx = new Int32Array(buffer, OFF_PR_HIT_Z_IDX, MAX_WASM_PROJS);

  const orbX = new Float32Array(buffer, OFF_ORB_X, MAX_WASM_ORBS);
  const orbZ = new Float32Array(buffer, OFF_ORB_Z, MAX_WASM_ORBS);
  const orbY = new Float32Array(buffer, OFF_ORB_Y, MAX_WASM_ORBS);
  const orbPhase = new Float32Array(buffer, OFF_ORB_PHASE, MAX_WASM_ORBS);
  const orbCollected = new Int32Array(buffer, OFF_ORB_COLLECTED, MAX_WASM_ORBS);

  const bpX = new Float32Array(buffer, OFF_BP_X, MAX_WASM_BILE_POOLS);
  const bpZ = new Float32Array(buffer, OFF_BP_Z, MAX_WASM_BILE_POOLS);
  const bpRad = new Float32Array(buffer, OFF_BP_RAD, MAX_WASM_BILE_POOLS);
  const bpLife = new Float32Array(buffer, OFF_BP_LIFE, MAX_WASM_BILE_POOLS);
  const bpTickCd = new Float32Array(buffer, OFF_BP_TICK_CD, MAX_WASM_BILE_POOLS);
  const bpEventOut = new Int32Array(buffer, OFF_BP_EVENT_OUT, MAX_WASM_BILE_POOLS);

  const pkX = new Float32Array(buffer, OFF_PK_X, MAX_WASM_PICKUPS);
  const pkZ = new Float32Array(buffer, OFF_PK_Z, MAX_WASM_PICKUPS);
  const pkY = new Float32Array(buffer, OFF_PK_Y, MAX_WASM_PICKUPS);
  const pkPhase = new Float32Array(buffer, OFF_PK_PHASE, MAX_WASM_PICKUPS);
  const pkCollected = new Int32Array(buffer, OFF_PK_COLLECTED, MAX_WASM_PICKUPS);

  const sharedViews = {
    maxZombies: MAX_WASM_ZOMBIES,
    maxParticles: MAX_WASM_PARTICLES,
    maxColliders: MAX_WASM_COLLIDERS,
    zX,
    zZ,
    zRad,
    zId,
    pActive,
    pLife,
    pMaxLife,
    pX,
    pY,
    pZ,
    pVx,
    pVy,
    pVz,
    pScale,
    pRx,
    pRy,
    pMatOut,
    fMatOut,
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
    zStagger,
    zMaxStagger,
    colCx,
    colCz,
    colHalfW,
    colHalfD,
    colCosY,
    colSinY,
    colAabbHx,
    colAabbHz,
    colRotated,
    colPhaseable,
    colMetaF,
    cHitIdx,
    cHitDirX,
    cHitDirZ,
    cScratchF,
    cScratchI,
    navPathX,
    navPathZ,
    wgWaveKind,
    wgWaveTier,
    wgWaveElem,
    wgWaveMeta,
    wgWaveMult,
    wgAmbPos,
    wgAmbDrift,
    wgAmbPhase,
    wgAmbSize,
    wgAmbPalIdx,
    wgStreetSeg,
    prX,
    prY,
    prZ,
    prVx,
    prVz,
    prLife,
    prRad,
    prPierce,
    prFlags,
    prEventOut,
    prHitZIdx,
    orbX,
    orbZ,
    orbY,
    orbPhase,
    orbCollected,
    bpX,
    bpZ,
    bpRad,
    bpLife,
    bpTickCd,
    bpEventOut,
    pkX,
    pkZ,
    pkY,
    pkPhase,
    pkCollected,
  };

  if (isWasmActive && wasmExports) {
    return {
      isWasmActive: true,
      ...sharedViews,
      distSq2D: wasmExports.distSq2D as (dx: number, dz: number) => number,
      groundElevation: wasmExports.groundElevation as (x: number, z: number) => number,
      stepZombieSeparation: wasmExports.stepZombieSeparation as (
        count: number,
        cellSize: number,
        minX: number,
        minZ: number,
        cols: number,
        rows: number
      ) => void,
      stepParticles: wasmExports.stepParticles as (capacity: number, dt: number) => number,
      stepFountainDrops: wasmExports.stepFountainDrops as (count: number, elapsed: number) => void,
      stepFountainShards: wasmExports.stepFountainShards as (
        maxCount: number,
        activeCount: number,
        elapsed: number,
        fountainTier: number
      ) => void,
      stepMonsterAI: wasmExports.stepMonsterAI as (
        count: number,
        dt: number,
        playerX: number,
        playerZ: number,
        playerInvuln: number,
        wave: number,
        rngSeed: number,
        useFlowField: number
      ) => number,
      isInsidePlaza: wasmExports.isInsidePlaza as (x: number, z: number, pad: number) => number,
      rebuildColliderGrid: wasmExports.rebuildColliderGrid as (
        count: number,
        cellSize: number,
        minX: number,
        minZ: number,
        cols: number,
        rows: number
      ) => void,
      resolveCircleCollision: (
        x: number,
        z: number,
        radius: number,
        blockPlaza: number,
        ignorePhaseable = 0
      ) => {
        (
          wasmExports.resolveCircleCollision as (
            x: number,
            z: number,
            radius: number,
            blockPlaza: number,
            ignorePhaseable: number
          ) => void
        )(x, z, radius, blockPlaza, ignorePhaseable ? 1 : 0);
      },
      resolveZombiesCollisionBatch: wasmExports.resolveZombiesCollisionBatch as (
        count: number,
        blockPlaza: number
      ) => void,
      computeClassDamageMult: wasmExports.computeClassDamageMult as (
        classId: number,
        stacks: number,
        maxStacks: number,
        dist: number,
        playerHpRatio: number,
        targetHpRatio: number,
        isMoving: number
      ) => void,
      computeDamageAndStagger: wasmExports.computeDamageAndStagger as (
        rawDmg: number,
        staggerAmt: number,
        kbDirX: number,
        kbDirZ: number,
        kbForce: number,
        curState: number,
        curHp: number,
        curStagger: number,
        maxStagger: number,
        isHeavyArmored: number
      ) => number,
      computePlayerDamageTaken: wasmExports.computePlayerDamageTaken as (
        amount: number,
        modsDmgTaken: number,
        statsDmgTakenMult: number,
        def: number
      ) => number,
      evaluateMeleeArcHits: wasmExports.evaluateMeleeArcHits as (
        count: number,
        px: number,
        pz: number,
        faceX: number,
        faceZ: number,
        range: number,
        arcCos: number
      ) => number,
      findNearestChainTarget: wasmExports.findNearestChainTarget as (
        count: number,
        srcIdx: number,
        srcX: number,
        srcZ: number,
        maxRangeSq: number
      ) => number,
      getComboTierIndex: wasmExports.getComboTierIndex as (combo: number) => number,
      buildNavGrid: wasmExports.buildNavGrid as (blockPlaza: number) => void,
      computeFlowField: wasmExports.computeFlowField as (targetX: number, targetZ: number) => number,
      findPathWaypoints: wasmExports.findPathWaypoints as (
        startX: number,
        startZ: number,
        goalX: number,
        goalZ: number
      ) => number,
      generateWaveRoster: wasmExports.generateWaveRoster as (waveNum: number) => void,
      generateAmbientPoints: wasmExports.generateAmbientPoints as (
        mode: number,
        count: number,
        seedIn: number
      ) => number,
      pickStreetSpawnPos: wasmExports.pickStreetSpawnPos as (
        segCount: number,
        totalWeight: number,
        playerX: number,
        playerZ: number,
        minDist: number,
        rngSeed: number
      ) => number,
      stepProjectiles: wasmExports.stepProjectiles as (
        projCount: number,
        zCount: number,
        dt: number,
        px: number,
        pz: number,
        playerRad: number
      ) => void,
      stepExpOrbs: wasmExports.stepExpOrbs as (
        count: number,
        dt: number,
        px: number,
        pz: number,
        magRadius: number
      ) => number,
      stepBilePools: wasmExports.stepBilePools as (
        count: number,
        dt: number,
        px: number,
        pz: number,
        playerRad: number,
        playerInvuln: number
      ) => number,
      stepPickups: wasmExports.stepPickups as (
        count: number,
        dt: number,
        px: number,
        pz: number
      ) => number,
    };
  }

  const colFallbackViews = {
    zX,
    zZ,
    zRad,
    colCx,
    colCz,
    colHalfW,
    colHalfD,
    colCosY,
    colSinY,
    colAabbHx,
    colAabbHz,
    colRotated,
    colPhaseable,
    colVisitStamp,
    colCellHead,
    colEntryIdx,
    colEntryNext,
    colMeta,
    colMetaF,
  };

  const combatFallbackViews = {
    zX,
    zZ,
    zRad,
    zHp,
    cHitIdx,
    cHitDirX,
    cHitDirZ,
    cScratchF,
    cScratchI,
  };

  const navFallbackViews = {
    navBlocked,
    navDist,
    navFlowX,
    navFlowZ,
    navQueue,
    navCameFrom,
    navPathX,
    navPathZ,
    navMeta,
    navMetaF,
    colCx,
    colCz,
    colHalfW,
    colHalfD,
    colCosY,
    colSinY,
    colAabbHx,
    colAabbHz,
    colRotated,
    colMeta,
  };

  const wgFallbackViews = {
    wgWaveKind,
    wgWaveTier,
    wgWaveElem,
    wgWaveMeta,
    wgWaveMult,
    wgAmbPos,
    wgAmbDrift,
    wgAmbPhase,
    wgAmbSize,
    wgAmbPalIdx,
    wgStreetSeg,
    colMetaF,
  };

  const simFallbackViews = {
    zX,
    zZ,
    zRad,
    zHp,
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
    orbX,
    orbZ,
    orbY,
    orbPhase,
    orbCollected,
    bpX,
    bpZ,
    bpRad,
    bpLife,
    bpTickCd,
    bpEventOut,
    pkX,
    pkZ,
    pkY,
    pkPhase,
    pkCollected,
  };

  return {
    isWasmActive: false,
    ...sharedViews,
    distSq2D(dx: number, dz: number): number {
      return dx * dx + dz * dz;
    },
    groundElevation: getGroundElevation,
    stepZombieSeparation(
      count: number,
      cellSize: number,
      minX: number,
      minZ: number,
      cols: number,
      rows: number
    ): void {
      const n = Math.min(Math.max(0, count | 0), MAX_WASM_ZOMBIES);
      if (n <= 1 || cellSize <= 0 || cols <= 0 || rows <= 0) return;
      const totalCells = Math.min(Math.max(1, (cols * rows) | 0), MAX_WASM_CELLS);
      const invCell = 1 / cellSize;
      cellHead.fill(-1, 0, totalCells);

      for (let i = 0; i < n; i++) {
        const c = Math.min(cols - 1, Math.max(0, Math.floor((zX[i] - minX) * invCell)));
        const r = Math.min(rows - 1, Math.max(0, Math.floor((zZ[i] - minZ) * invCell)));
        const cell = r * cols + c;
        if (cell < totalCells) {
          zNext[i] = cellHead[cell];
          cellHead[cell] = i;
        } else {
          zNext[i] = -1;
        }
      }

      for (let i = 0; i < n; i++) {
        const zx = zX[i];
        const zz = zZ[i];
        const zr = zRad[i];
        const zid = zId[i];
        const q = zr + 2.0;
        const minC = Math.min(cols - 1, Math.max(0, Math.floor((zx - q - minX) * invCell)));
        const maxC = Math.min(cols - 1, Math.max(0, Math.floor((zx + q - minX) * invCell)));
        const minR = Math.min(rows - 1, Math.max(0, Math.floor((zz - q - minZ) * invCell)));
        const maxR = Math.min(rows - 1, Math.max(0, Math.floor((zz + q - minZ) * invCell)));

        for (let r = minR; r <= maxR; r++) {
          const rowOff = r * cols;
          for (let c = minC; c <= maxC; c++) {
            let j = cellHead[rowOff + c];
            while (j !== -1) {
              if (zId[j] > zid) {
                const dx = zX[i] - zX[j];
                const dz = zZ[i] - zZ[j];
                const minSep = zr + zRad[j];
                const dSq = dx * dx + dz * dz;
                if (dSq > 0.0001 && dSq < minSep * minSep) {
                  const d = Math.sqrt(dSq);
                  const overlap = ((minSep - d) * 0.4) / d;
                  const ox = dx * overlap;
                  const oz = dz * overlap;
                  zX[i] += ox;
                  zZ[i] += oz;
                  zX[j] -= ox;
                  zZ[j] -= oz;
                }
              }
              j = zNext[j];
            }
          }
        }
      }
    },
    stepParticles(capacity: number, dt: number): number {
      const cap = Math.min(Math.max(0, capacity | 0), MAX_WASM_PARTICLES);
      let remaining = 0;
      for (let i = 0; i < cap; i++) {
        if (pActive[i] === 0) continue;
        const life = pLife[i] - dt;
        const base = i * 16;
        if (life <= 0) {
          pActive[i] = 0;
          pLife[i] = 0;
          pMatOut.fill(0, base, base + 16);
          pMatOut[base + 13] = -50;
          pMatOut[base + 15] = 1;
          continue;
        }
        remaining++;
        pLife[i] = life;
        const vy = pVy[i] - 18 * dt;
        pVy[i] = vy;
        const px = (pX[i] += pVx[i] * dt);
        const py = (pY[i] = Math.max(0.15, pY[i] + vy * dt));
        const pz = (pZ[i] += pVz[i] * dt);
        const rx = (pRx[i] += 8 * dt);
        const ry = (pRy[i] += 6 * dt);
        const t = life / pMaxLife[i];
        writeJsMat4XYZ(pMatOut, base, px, py, pz, rx, ry, 0, pScale[i] * t);
      }
      return remaining;
    },
    stepFountainDrops(count: number, elapsed: number): void {
      const n = Math.min(Math.max(0, count | 0), MAX_WASM_FOUNTAIN_MATS);
      if (n === 0) return;
      const invN = 1 / n;
      for (let i = 0; i < n; i++) {
        let angle: number;
        let rad: number;
        let py: number;
        let s: number;
        if (i % 3 === 2) {
          const raw = elapsed * 1.65 + i * invN * 5.0;
          const cyc = Math.floor(raw);
          const phase = raw - cyc;
          angle = i * ((Math.PI * 2) / 36) + cyc * (Math.PI / 3);
          rad = 3.72 + phase * 0.72;
          py = 1.23 + phase * (1.0 - phase) * 2.25;
          s = 0.2 + Math.sin(phase * Math.PI) * 0.82;
        } else {
          const raw = elapsed * 0.92 + i * invN * 3.0;
          const cyc = Math.floor(raw);
          const phase = raw - cyc;
          angle = i * 2.399963 + elapsed * 0.28 + cyc * 1.1;
          rad = 0.2 + phase * 1.72;
          py = Math.max(2.38, 4.35 + phase * (3.65 - 5.6 * phase));
          s = 0.22 + Math.sin(phase * Math.PI) * 0.9;
        }
        writeJsMat4XYZ(
          fMatOut,
          i * 16,
          Math.cos(angle) * rad,
          py,
          Math.sin(angle) * rad,
          elapsed * 2 + i,
          -angle,
          0,
          s
        );
      }
    },
    stepFountainShards(
      maxCount: number,
      activeCount: number,
      elapsed: number,
      fountainTier: number
    ): void {
      const n = Math.min(Math.max(0, maxCount | 0), MAX_WASM_FOUNTAIN_MATS);
      const active = Math.min(Math.max(0, activeCount | 0), n);
      const denom = Math.max(1, active);
      for (let i = 0; i < n; i++) {
        const base = i * 16;
        if (i < active) {
          const ang = (i / denom) * Math.PI * 2 + elapsed * (0.45 + fountainTier * 0.08);
          const orbitRad = 6.4 + (i % 2) * 1.8;
          const bobY = 2.6 + (i % 2) * 0.75 + Math.sin(elapsed * 2.4 + i) * 0.35;
          writeJsMat4XYZ(
            fMatOut,
            base,
            Math.cos(ang) * orbitRad,
            bobY,
            Math.sin(ang) * orbitRad,
            elapsed * 1.4,
            -ang,
            elapsed * 0.9,
            0.75 + fountainTier * 0.08
          );
        } else {
          fMatOut.fill(0, base, base + 16);
          fMatOut[base] = 0.001;
          fMatOut[base + 5] = 0.001;
          fMatOut[base + 10] = 0.001;
          fMatOut[base + 13] = -20;
          fMatOut[base + 15] = 1;
        }
      }
    },
    stepMonsterAI(
      count: number,
      dt: number,
      playerX: number,
      playerZ: number,
      playerInvuln: number,
      wave: number,
      rngSeed: number,
      useFlowField: number
    ): number {
      return stepMonsterAIFallback(
        {
          zX,
          zZ,
          zRad,
          zKind,
          zState,
          zFlags,
          zSpeed,
          zHp,
          zMaxHp,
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
          navMeta,
          navMetaF,
          navFlowX,
          navFlowZ,
        },
        count,
        dt,
        playerX,
        playerZ,
        playerInvuln,
        wave,
        rngSeed,
        useFlowField
      );
    },
    isInsidePlaza: isInsidePlazaFallback,
    rebuildColliderGrid(count, cellSize, minX, minZ, cols, rows): void {
      rebuildColliderGridFallback(colFallbackViews, count, cellSize, minX, minZ, cols, rows);
    },
    resolveCircleCollision(x, z, radius, blockPlaza, ignorePhaseable = 0): void {
      resolveCircleCollisionFallback(
        colFallbackViews,
        x,
        z,
        radius,
        blockPlaza,
        ignorePhaseable ? 1 : 0
      );
    },
    resolveZombiesCollisionBatch(count, blockPlaza): void {
      resolveZombiesCollisionBatchFallback(colFallbackViews, count, blockPlaza);
    },
    computeClassDamageMult(classId, stacks, maxStacks, dist, playerHpRatio, targetHpRatio, isMoving): void {
      computeClassDamageMultFallback(
        combatFallbackViews,
        classId,
        stacks,
        maxStacks,
        dist,
        playerHpRatio,
        targetHpRatio,
        isMoving
      );
    },
    computeDamageAndStagger(
      rawDmg,
      staggerAmt,
      kbDirX,
      kbDirZ,
      kbForce,
      curState,
      curHp,
      curStagger,
      maxStagger,
      isHeavyArmored
    ): number {
      return computeDamageAndStaggerFallback(
        combatFallbackViews,
        rawDmg,
        staggerAmt,
        kbDirX,
        kbDirZ,
        kbForce,
        curState,
        curHp,
        curStagger,
        maxStagger,
        isHeavyArmored
      );
    },
    computePlayerDamageTaken: computePlayerDamageTakenFallback,
    evaluateMeleeArcHits(count, px, pz, faceX, faceZ, range, arcCos): number {
      return evaluateMeleeArcHitsFallback(combatFallbackViews, count, px, pz, faceX, faceZ, range, arcCos);
    },
    findNearestChainTarget(count, srcIdx, srcX, srcZ, maxRangeSq): number {
      return findNearestChainTargetFallback(combatFallbackViews, count, srcIdx, srcX, srcZ, maxRangeSq);
    },
    getComboTierIndex: getComboTierIndexFallback,
    buildNavGrid(blockPlaza): void {
      buildNavGridFallback(navFallbackViews, isInsidePlazaFallback, blockPlaza);
    },
    computeFlowField(targetX, targetZ): number {
      return computeFlowFieldFallback(navFallbackViews, targetX, targetZ);
    },
    findPathWaypoints(startX, startZ, goalX, goalZ): number {
      return findPathWaypointsFallback(navFallbackViews, startX, startZ, goalX, goalZ);
    },
    generateWaveRoster(waveNum): void {
      generateWaveRosterFallback(wgFallbackViews, waveNum);
    },
    generateAmbientPoints(mode, count, seedIn): number {
      return generateAmbientPointsFallback(wgFallbackViews, mode, count, seedIn);
    },
    pickStreetSpawnPos(segCount, totalWeight, playerX, playerZ, minDist, rngSeed): number {
      return pickStreetSpawnPosFallback(
        wgFallbackViews,
        (x, z, r, bp, ip = 0) => resolveCircleCollisionFallback(colFallbackViews, x, z, r, bp, ip),
        isInsidePlazaFallback,
        segCount,
        totalWeight,
        playerX,
        playerZ,
        minDist,
        rngSeed
      );
    },
    stepProjectiles(projCount, zCount, dt, px, pz, playerRad): void {
      stepProjectilesFallback(
        simFallbackViews,
        isInsidePlazaFallback,
        projCount,
        zCount,
        dt,
        px,
        pz,
        playerRad
      );
    },
    stepExpOrbs(count, dt, px, pz, magRadius): number {
      return stepExpOrbsFallback(simFallbackViews, count, dt, px, pz, magRadius);
    },
    stepBilePools(count, dt, px, pz, playerRad, playerInvuln): number {
      return stepBilePoolsFallback(
        simFallbackViews,
        count,
        dt,
        px,
        pz,
        playerRad,
        playerInvuln
      );
    },
    stepPickups(count, dt, px, pz): number {
      return stepPickupsFallback(simFallbackViews, getGroundElevation, count, dt, px, pz);
    },
  };
}

export const wasmKernels: WasmComputeKernels = createComputeKernels();
export const fastDistSq2D = (dx: number, dz: number): number => wasmKernels.distSq2D(dx, dz);
