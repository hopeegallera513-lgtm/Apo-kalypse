/**
 * System 6: Entity Updates & Game Simulation WASM Bytecode & Fallback Kernels.
 * Mirrors `rust-kernels/src/simulation.rs` 1:1 over the shared 8-page linear memory arena.
 */
import {
  F32,
  fc,
  I32,
  ic,
  MAX_WASM_BILE_POOLS,
  MAX_WASM_ORBS,
  MAX_WASM_PICKUPS,
  MAX_WASM_PROJS,
  MAX_WASM_ZOMBIES,
  memOp,
  OFF_BP_EVENT_OUT,
  OFF_BP_LIFE,
  OFF_BP_RAD,
  OFF_BP_TICK_CD,
  OFF_BP_X,
  OFF_BP_Z,
  OFF_ORB_COLLECTED,
  OFF_ORB_PHASE,
  OFF_ORB_X,
  OFF_ORB_Y,
  OFF_ORB_Z,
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
  OFF_PR_Z,
  OFF_Z_HP,
  OFF_Z_RAD,
  OFF_Z_X,
  OFF_Z_Z,
  OP,
  VOID,
} from './arena';

export const PR_FLAG_FROM_ENEMY = 1;
export const PR_FLAG_HAS_PRIOR_HITS = 2;

export const PR_EVT_NONE = 0;
export const PR_EVT_EXPIRED = 1;
export const PR_EVT_HIT_PLAZA = 2;
export const PR_EVT_HIT_PLAYER = 4;
export const PR_EVT_IN_PLAZA = 8;
export const PR_EVT_HIT_ZOMBIE = 16;
export const PR_EVT_MULTI_CANDIDATE = 32;

export const BP_EVT_NONE = 0;
export const BP_EVT_EXPIRED = 1;
export const BP_EVT_DAMAGE = 2;

/**
 * Func 28: step_projectiles(
 *   proj_count=0: i32, z_count=1: i32, dt=2: f32,
 *   px=3: f32, pz=4: f32, player_rad=5: f32
 * ) -> void
 */
export function buildStepProjectilesBody(
  fnClamp: number,
  fnIsInsidePlaza: number
): { locals: Array<[number, number]>; body: number[] } {
  // i32 locals:
  // 6=n, 7=zn, 8=i, 9=off, 10=flags, 11=evt, 12=j, 13=joff, 14=firstHit, 15=pierce
  // f32 locals:
  // 16=life, 17=x, 18=z, 19=prR, 20=dx, 21=dz, 22=rSum
  const code: number[] = [
    // n = clamp(proj_count, 0, MAX_WASM_PROJS)
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_PROJS), OP.call, fnClamp, OP.lSet, 6,
    // zn = clamp(z_count, 0, MAX_WASM_ZOMBIES)
    OP.lGet, 1, ...ic(0), ...ic(MAX_WASM_ZOMBIES), OP.call, fnClamp, OP.lSet, 7,

    ...ic(0), OP.lSet, 8,
    OP.block, VOID,
    OP.loop, VOID,
    OP.lGet, 8, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
    OP.lGet, 8, ...ic(2), OP.iShl, OP.lSet, 9,

    // life = pr_life[i] - dt
    OP.lGet, 9, ...memOp(OP.fLoad, OFF_PR_LIFE), OP.lGet, 2, OP.fSub, OP.lTee, 16,
    OP.lGet, 9, OP.lGet, 16, ...memOp(OP.fStore, OFF_PR_LIFE), OP.drop,

    // x = pr_x[i] + pr_vx[i] * dt
    OP.lGet, 9, ...memOp(OP.fLoad, OFF_PR_X),
    OP.lGet, 9, ...memOp(OP.fLoad, OFF_PR_VX), OP.lGet, 2, OP.fMul, OP.fAdd, OP.lTee, 17,
    OP.lGet, 9, OP.lGet, 17, ...memOp(OP.fStore, OFF_PR_X), OP.drop,

    // z = pr_z[i] + pr_vz[i] * dt
    OP.lGet, 9, ...memOp(OP.fLoad, OFF_PR_Z),
    OP.lGet, 9, ...memOp(OP.fLoad, OFF_PR_VZ), OP.lGet, 2, OP.fMul, OP.fAdd, OP.lTee, 18,
    OP.lGet, 9, OP.lGet, 18, ...memOp(OP.fStore, OFF_PR_Z), OP.drop,

    OP.lGet, 9, ...memOp(OP.iLoad, OFF_PR_FLAGS), OP.lSet, 10,
    OP.lGet, 9, ...memOp(OP.iLoad, OFF_PR_PIERCE), OP.lSet, 15,

    OP.block, VOID, // continue block for this projectile

    // if (life <= 0 || pierce <= 0)
    OP.lGet, 16, ...fc(0), OP.fLe,
    OP.lGet, 15, ...ic(0), OP.iLeS,
    OP.iOr,
    OP.if, VOID,
    ...ic(PR_EVT_EXPIRED), OP.lSet, 11,
    OP.lGet, 10, ...ic(PR_FLAG_FROM_ENEMY), OP.iAnd,
    OP.if, VOID,
    OP.lGet, 17, OP.lGet, 18, ...fc(0.5), OP.call, fnIsInsidePlaza,
    OP.if, VOID,
    OP.lGet, 11, ...ic(PR_EVT_IN_PLAZA), OP.iOr, OP.lSet, 11,
    OP.end,
    OP.end,
    OP.lGet, 9, OP.lGet, 11, ...memOp(OP.iStore, OFF_PR_EVENT_OUT),
    OP.lGet, 9, ...ic(-1), ...memOp(OP.iStore, OFF_PR_HIT_Z_IDX),
    OP.br, 1,
    OP.end,

    // if (from_enemy)
    OP.lGet, 10, ...ic(PR_FLAG_FROM_ENEMY), OP.iAnd,
    OP.if, VOID,
    OP.lGet, 17, OP.lGet, 18, ...fc(0.5), OP.call, fnIsInsidePlaza,
    OP.if, VOID,
    OP.lGet, 9, ...ic(PR_EVT_HIT_PLAZA), ...memOp(OP.iStore, OFF_PR_EVENT_OUT),
    OP.lGet, 9, ...ic(-1), ...memOp(OP.iStore, OFF_PR_HIT_Z_IDX),
    OP.br, 2,
    OP.end,

    OP.lGet, 3, OP.lGet, 17, OP.fSub, OP.lSet, 20, // dx = px - x
    OP.lGet, 4, OP.lGet, 18, OP.fSub, OP.lSet, 21, // dz = pz - z
    OP.lGet, 9, ...memOp(OP.fLoad, OFF_PR_RAD), OP.lGet, 5, OP.fAdd, OP.lSet, 22, // rSum
    OP.lGet, 20, OP.lGet, 20, OP.fMul,
    OP.lGet, 21, OP.lGet, 21, OP.fMul, OP.fAdd,
    OP.lGet, 22, OP.lGet, 22, OP.fMul, OP.fLe,
    OP.if, VOID,
    OP.lGet, 9, ...ic(PR_EVT_HIT_PLAYER), ...memOp(OP.iStore, OFF_PR_EVENT_OUT),
    OP.else,
    OP.lGet, 9, ...ic(PR_EVT_NONE), ...memOp(OP.iStore, OFF_PR_EVENT_OUT),
    OP.end,
    OP.lGet, 9, ...ic(-1), ...memOp(OP.iStore, OFF_PR_HIT_Z_IDX),
    OP.br, 1,
    OP.end,

    // Player projectile vs living zombies
    OP.lGet, 9, ...memOp(OP.fLoad, OFF_PR_RAD), OP.lSet, 19,
    ...ic(-1), OP.lSet, 14, // firstHit = -1
    ...ic(PR_EVT_NONE), OP.lSet, 11, // evt = 0

    ...ic(0), OP.lSet, 12,
    OP.block, VOID,
    OP.loop, VOID,
    OP.lGet, 12, OP.lGet, 7, OP.iGeS, OP.brIf, 1,
    OP.lGet, 12, ...ic(2), OP.iShl, OP.lSet, 13,

    OP.lGet, 13, ...memOp(OP.fLoad, OFF_Z_HP), ...fc(0), OP.fGt,
    OP.if, VOID,
    OP.lGet, 13, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 17, OP.fSub, OP.lSet, 20,
    OP.lGet, 13, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 18, OP.fSub, OP.lSet, 21,
    OP.lGet, 19, OP.lGet, 13, ...memOp(OP.fLoad, OFF_Z_RAD), OP.fAdd, OP.lSet, 22,
    OP.lGet, 20, OP.lGet, 20, OP.fMul,
    OP.lGet, 21, OP.lGet, 21, OP.fMul, OP.fAdd,
    OP.lGet, 22, OP.lGet, 22, OP.fMul, OP.fLe,
    OP.if, VOID,
    // if (flags & PR_FLAG_HAS_PRIOR_HITS)
    OP.lGet, 10, ...ic(PR_FLAG_HAS_PRIOR_HITS), OP.iAnd,
    OP.if, VOID,
    OP.lGet, 11, ...ic(PR_EVT_MULTI_CANDIDATE), OP.iOr, OP.lSet, 11,
    OP.br, 4, // break zombie loop
    OP.end,

    OP.lGet, 14, ...ic(-1), OP.iEq,
    OP.if, VOID,
    OP.lGet, 12, OP.lSet, 14,
    OP.lGet, 11, ...ic(PR_EVT_HIT_ZOMBIE), OP.iOr, OP.lSet, 11,
    OP.lGet, 15, ...ic(1), OP.iLeS,
    OP.if, VOID,
    OP.br, 5, // break zombie loop
    OP.end,
    OP.else,
    OP.lGet, 11, ...ic(PR_EVT_MULTI_CANDIDATE), OP.iOr, OP.lSet, 11,
    OP.br, 4, // break zombie loop
    OP.end,
    OP.end,
    OP.end,

    OP.lGet, 12, ...ic(1), OP.iAdd, OP.lSet, 12,
    OP.br, 0,
    OP.end,
    OP.end,

    OP.lGet, 9, OP.lGet, 11, ...memOp(OP.iStore, OFF_PR_EVENT_OUT),
    OP.lGet, 9, OP.lGet, 14, ...memOp(OP.iStore, OFF_PR_HIT_Z_IDX),

    OP.end, // end continue block

    OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8,
    OP.br, 0,
    OP.end,
    OP.end,
  ];

  return {
    locals: [
      [10, I32],
      [7, F32],
    ],
    body: code,
  };
}

/**
 * Func 29: step_exp_orbs(
 *   count=0: i32, dt=1: f32, px=2: f32, pz=3: f32, mag_radius=4: f32
 * ) -> i32 (collected count)
 */
export function buildStepExpOrbsBody(
  fnClamp: number,
  fnTrig: number
): { locals: Array<[number, number]>; body: number[] } {
  // i32 locals: 5=n, 6=i, 7=off, 8=collected
  // f32 locals: 9=phase, 10=dx, 11=dz, 12=dist, 13=step
  const code: number[] = [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_ORBS), OP.call, fnClamp, OP.lSet, 5,
    ...ic(0), OP.lSet, 8,
    ...ic(0), OP.lSet, 6,

    OP.block, VOID,
    OP.loop, VOID,
    OP.lGet, 6, OP.lGet, 5, OP.iGeS, OP.brIf, 1,
    OP.lGet, 6, ...ic(2), OP.iShl, OP.lSet, 7,

    // phase = orb_phase[i] + dt * 3.5
    OP.lGet, 7, ...memOp(OP.fLoad, OFF_ORB_PHASE),
    OP.lGet, 1, ...fc(3.5), OP.fMul, OP.fAdd, OP.lSet, 9,
    OP.lGet, 7, OP.lGet, 9, ...memOp(OP.fStore, OFF_ORB_PHASE),

    // orb_y[i] = 0.45 + sin(phase) * 0.15
    OP.lGet, 7,
    ...fc(0.45),
    OP.lGet, 9, ...ic(0), OP.call, fnTrig, ...fc(0.15), OP.fMul,
    OP.fAdd,
    ...memOp(OP.fStore, OFF_ORB_Y),

    // dx = px - orb_x[i], dz = pz - orb_z[i], dist = sqrt(dx*dx + dz*dz)
    OP.lGet, 2, OP.lGet, 7, ...memOp(OP.fLoad, OFF_ORB_X), OP.fSub, OP.lSet, 10,
    OP.lGet, 3, OP.lGet, 7, ...memOp(OP.fLoad, OFF_ORB_Z), OP.fSub, OP.lSet, 11,
    OP.lGet, 10, OP.lGet, 10, OP.fMul,
    OP.lGet, 11, OP.lGet, 11, OP.fMul, OP.fAdd, OP.fSqrt, OP.lSet, 12,

    // if (dist < mag_radius)
    OP.lGet, 12, OP.lGet, 4, OP.fLt,
    OP.if, VOID,
    // speed = max(24.0, (mag_radius - dist) * 10.5 + 21.0)
    // step = min(1.0, (speed * dt) / max(0.1, dist))
    ...fc(24.0),
    OP.lGet, 4, OP.lGet, 12, OP.fSub, ...fc(10.5), OP.fMul, ...fc(21.0), OP.fAdd,
    OP.fMax,
    OP.lGet, 1, OP.fMul,
    ...fc(0.1), OP.lGet, 12, OP.fMax,
    OP.fDiv,
    ...fc(1.0),
    OP.fMin,
    OP.lSet, 13,

    OP.lGet, 7,
    OP.lGet, 7, ...memOp(OP.fLoad, OFF_ORB_X), OP.lGet, 10, OP.lGet, 13, OP.fMul, OP.fAdd,
    ...memOp(OP.fStore, OFF_ORB_X),

    OP.lGet, 7,
    OP.lGet, 7, ...memOp(OP.fLoad, OFF_ORB_Z), OP.lGet, 11, OP.lGet, 13, OP.fMul, OP.fAdd,
    ...memOp(OP.fStore, OFF_ORB_Z),
    OP.end,

    // if (dist < 1.35)
    OP.lGet, 12, ...fc(1.35), OP.fLt,
    OP.if, VOID,
    OP.lGet, 7, ...ic(1), ...memOp(OP.iStore, OFF_ORB_COLLECTED),
    OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8,
    OP.else,
    OP.lGet, 7, ...ic(0), ...memOp(OP.iStore, OFF_ORB_COLLECTED),
    OP.end,

    OP.lGet, 6, ...ic(1), OP.iAdd, OP.lSet, 6,
    OP.br, 0,
    OP.end,
    OP.end,

    OP.lGet, 8,
  ];

  return {
    locals: [
      [4, I32],
      [5, F32],
    ],
    body: code,
  };
}

/**
 * Func 30: step_bile_pools(
 *   count=0: i32, dt=1: f32, px=2: f32, pz=3: f32, player_rad=4: f32, player_invuln=5: i32
 * ) -> i32 (event count)
 */
export function buildStepBilePoolsBody(
  fnClamp: number
): { locals: Array<[number, number]>; body: number[] } {
  // i32 locals: 6=n, 7=i, 8=off, 9=events
  // f32 locals: 10=life, 11=cd, 12=dx, 13=dz, 14=r
  const code: number[] = [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_BILE_POOLS), OP.call, fnClamp, OP.lSet, 6,
    ...ic(0), OP.lSet, 9,
    ...ic(0), OP.lSet, 7,

    OP.block, VOID,
    OP.loop, VOID,
    OP.lGet, 7, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
    OP.lGet, 7, ...ic(2), OP.iShl, OP.lSet, 8,

    // life = bp_life[i] - dt
    OP.lGet, 8, ...memOp(OP.fLoad, OFF_BP_LIFE), OP.lGet, 1, OP.fSub, OP.lSet, 10,
    OP.lGet, 8, OP.lGet, 10, ...memOp(OP.fStore, OFF_BP_LIFE),

    OP.lGet, 10, ...fc(0), OP.fLe,
    OP.if, VOID,
    OP.lGet, 8, ...ic(BP_EVT_EXPIRED), ...memOp(OP.iStore, OFF_BP_EVENT_OUT),
    OP.lGet, 9, ...ic(1), OP.iAdd, OP.lSet, 9,
    OP.else,
    OP.lGet, 8, ...memOp(OP.fLoad, OFF_BP_TICK_CD), OP.lSet, 11,
    OP.lGet, 11, ...fc(0), OP.fGt,
    OP.if, VOID,
    OP.lGet, 11, OP.lGet, 1, OP.fSub, OP.lSet, 11,
    OP.lGet, 8, OP.lGet, 11, ...memOp(OP.fStore, OFF_BP_TICK_CD),
    OP.end,

    OP.lGet, 8, ...ic(BP_EVT_NONE), ...memOp(OP.iStore, OFF_BP_EVENT_OUT),

    OP.lGet, 11, ...fc(0), OP.fLe,
    OP.lGet, 5, OP.iEqz,
    OP.iAnd,
    OP.if, VOID,
    OP.lGet, 2, OP.lGet, 8, ...memOp(OP.fLoad, OFF_BP_X), OP.fSub, OP.lSet, 12,
    OP.lGet, 3, OP.lGet, 8, ...memOp(OP.fLoad, OFF_BP_Z), OP.fSub, OP.lSet, 13,
    OP.lGet, 8, ...memOp(OP.fLoad, OFF_BP_RAD), OP.lGet, 4, ...fc(0.4), OP.fMul, OP.fAdd, OP.lSet, 14,
    OP.lGet, 12, OP.lGet, 12, OP.fMul,
    OP.lGet, 13, OP.lGet, 13, OP.fMul, OP.fAdd,
    OP.lGet, 14, OP.lGet, 14, OP.fMul, OP.fLe,
    OP.if, VOID,
    OP.lGet, 8, ...fc(0.7), ...memOp(OP.fStore, OFF_BP_TICK_CD),
    OP.lGet, 8, ...ic(BP_EVT_DAMAGE), ...memOp(OP.iStore, OFF_BP_EVENT_OUT),
    OP.lGet, 9, ...ic(1), OP.iAdd, OP.lSet, 9,
    OP.end,
    OP.end,
    OP.end,

    OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7,
    OP.br, 0,
    OP.end,
    OP.end,

    OP.lGet, 9,
  ];

  return {
    locals: [
      [4, I32],
      [5, F32],
    ],
    body: code,
  };
}

/**
 * Func 31: step_pickups(
 *   count=0: i32, dt=1: f32, px=2: f32, pz=3: f32
 * ) -> i32 (collected count)
 */
export function buildStepPickupsBody(
  fnClamp: number,
  fnTrig: number,
  fnGround: number
): { locals: Array<[number, number]>; body: number[] } {
  // i32 locals: 4=n, 5=i, 6=off, 7=collected
  // f32 locals: 8=phase, 9=x, 10=z, 11=dx, 12=dz
  const code: number[] = [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_PICKUPS), OP.call, fnClamp, OP.lSet, 4,
    ...ic(0), OP.lSet, 7,
    ...ic(0), OP.lSet, 5,

    OP.block, VOID,
    OP.loop, VOID,
    OP.lGet, 5, OP.lGet, 4, OP.iGeS, OP.brIf, 1,
    OP.lGet, 5, ...ic(2), OP.iShl, OP.lSet, 6,

    // phase = pk_phase[i] + dt * 3.0
    OP.lGet, 6, ...memOp(OP.fLoad, OFF_PK_PHASE),
    OP.lGet, 1, ...fc(3.0), OP.fMul, OP.fAdd, OP.lSet, 8,
    OP.lGet, 6, OP.lGet, 8, ...memOp(OP.fStore, OFF_PK_PHASE),

    OP.lGet, 6, ...memOp(OP.fLoad, OFF_PK_X), OP.lSet, 9,
    OP.lGet, 6, ...memOp(OP.fLoad, OFF_PK_Z), OP.lSet, 10,

    // pk_y[i] = groundElevation(x, z) + 0.25 + sin(phase) * 0.22
    OP.lGet, 6,
    OP.lGet, 9, OP.lGet, 10, OP.call, fnGround,
    ...fc(0.25), OP.fAdd,
    OP.lGet, 8, ...ic(0), OP.call, fnTrig, ...fc(0.22), OP.fMul, OP.fAdd,
    ...memOp(OP.fStore, OFF_PK_Y),

    OP.lGet, 9, OP.lGet, 2, OP.fSub, OP.lSet, 11,
    OP.lGet, 10, OP.lGet, 3, OP.fSub, OP.lSet, 12,

    OP.lGet, 11, OP.lGet, 11, OP.fMul,
    OP.lGet, 12, OP.lGet, 12, OP.fMul, OP.fAdd,
    ...fc(3.4225), OP.fLt,
    OP.if, VOID,
    OP.lGet, 6, ...ic(1), ...memOp(OP.iStore, OFF_PK_COLLECTED),
    OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7,
    OP.else,
    OP.lGet, 6, ...ic(0), ...memOp(OP.iStore, OFF_PK_COLLECTED),
    OP.end,

    OP.lGet, 5, ...ic(1), OP.iAdd, OP.lSet, 5,
    OP.br, 0,
    OP.end,
    OP.end,

    OP.lGet, 7,
  ];

  return {
    locals: [
      [4, I32],
      [5, F32],
    ],
    body: code,
  };
}

export interface SimulationFallbackViews {
  zX: Float32Array;
  zZ: Float32Array;
  zRad: Float32Array;
  zHp: Float32Array;
  prX: Float32Array;
  prZ: Float32Array;
  prVx: Float32Array;
  prVz: Float32Array;
  prLife: Float32Array;
  prRad: Float32Array;
  prPierce: Int32Array;
  prFlags: Int32Array;
  prEventOut: Int32Array;
  prHitZIdx: Int32Array;
  orbX: Float32Array;
  orbZ: Float32Array;
  orbY: Float32Array;
  orbPhase: Float32Array;
  orbCollected: Int32Array;
  bpX: Float32Array;
  bpZ: Float32Array;
  bpRad: Float32Array;
  bpLife: Float32Array;
  bpTickCd: Float32Array;
  bpEventOut: Int32Array;
  pkX: Float32Array;
  pkZ: Float32Array;
  pkY: Float32Array;
  pkPhase: Float32Array;
  pkCollected: Int32Array;
}

export function stepProjectilesFallback(
  v: SimulationFallbackViews,
  isInsidePlazaFn: (x: number, z: number, pad: number) => number,
  projCount: number,
  zCount: number,
  dt: number,
  px: number,
  pz: number,
  playerRad: number
): void {
  const n = Math.min(Math.max(0, projCount | 0), MAX_WASM_PROJS);
  const zn = Math.min(Math.max(0, zCount | 0), MAX_WASM_ZOMBIES);

  for (let i = 0; i < n; i++) {
    const life = (v.prLife[i] -= dt);
    const x = (v.prX[i] += v.prVx[i] * dt);
    const z = (v.prZ[i] += v.prVz[i] * dt);
    const flags = v.prFlags[i];
    const fromEnemy = (flags & PR_FLAG_FROM_ENEMY) !== 0;

    if (life <= 0 || v.prPierce[i] <= 0) {
      let evt = PR_EVT_EXPIRED;
      if (fromEnemy && isInsidePlazaFn(x, z, 0.5) !== 0) evt |= PR_EVT_IN_PLAZA;
      v.prEventOut[i] = evt;
      v.prHitZIdx[i] = -1;
      continue;
    }

    if (fromEnemy) {
      if (isInsidePlazaFn(x, z, 0.5) !== 0) {
        v.prEventOut[i] = PR_EVT_HIT_PLAZA;
        v.prHitZIdx[i] = -1;
        continue;
      }
      const dx = px - x;
      const dz = pz - z;
      const rSum = v.prRad[i] + playerRad;
      v.prEventOut[i] = dx * dx + dz * dz <= rSum * rSum ? PR_EVT_HIT_PLAYER : PR_EVT_NONE;
      v.prHitZIdx[i] = -1;
      continue;
    }

    const prR = v.prRad[i];
    const hasPrior = (flags & PR_FLAG_HAS_PRIOR_HITS) !== 0;
    let firstHit = -1;
    let evt = PR_EVT_NONE;

    for (let j = 0; j < zn; j++) {
      if (v.zHp[j] <= 0) continue;
      const dx = v.zX[j] - x;
      const dz = v.zZ[j] - z;
      const maxR = prR + v.zRad[j];
      if (dx * dx + dz * dz <= maxR * maxR) {
        if (hasPrior) {
          evt |= PR_EVT_MULTI_CANDIDATE;
          break;
        }
        if (firstHit === -1) {
          firstHit = j;
          evt |= PR_EVT_HIT_ZOMBIE;
          if (v.prPierce[i] <= 1) break;
        } else {
          evt |= PR_EVT_MULTI_CANDIDATE;
          break;
        }
      }
    }

    v.prEventOut[i] = evt;
    v.prHitZIdx[i] = firstHit;
  }
}

export function stepExpOrbsFallback(
  v: SimulationFallbackViews,
  count: number,
  dt: number,
  px: number,
  pz: number,
  magRadius: number
): number {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_ORBS);
  let collected = 0;

  for (let i = 0; i < n; i++) {
    const phase = (v.orbPhase[i] += dt * 3.5);
    v.orbY[i] = 0.45 + Math.sin(phase) * 0.15;
    const dx = px - v.orbX[i];
    const dz = pz - v.orbZ[i];
    const dist = Math.hypot(dx, dz);

    if (dist < magRadius) {
      const speed = Math.max(24, (magRadius - dist) * 10.5 + 21);
      const step = Math.min(1, (speed * dt) / Math.max(0.1, dist));
      v.orbX[i] += dx * step;
      v.orbZ[i] += dz * step;
    }

    if (dist < 1.35) {
      v.orbCollected[i] = 1;
      collected++;
    } else {
      v.orbCollected[i] = 0;
    }
  }

  return collected;
}

export function stepBilePoolsFallback(
  v: SimulationFallbackViews,
  count: number,
  dt: number,
  px: number,
  pz: number,
  playerRad: number,
  playerInvuln: number
): number {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_BILE_POOLS);
  let events = 0;

  for (let i = 0; i < n; i++) {
    const life = (v.bpLife[i] -= dt);
    if (life <= 0) {
      v.bpEventOut[i] = BP_EVT_EXPIRED;
      events++;
      continue;
    }
    let cd = v.bpTickCd[i];
    if (cd > 0) {
      cd -= dt;
      v.bpTickCd[i] = cd;
    }
    v.bpEventOut[i] = BP_EVT_NONE;
    if (cd <= 0 && playerInvuln === 0) {
      const dx = px - v.bpX[i];
      const dz = pz - v.bpZ[i];
      const r = v.bpRad[i] + playerRad * 0.4;
      if (dx * dx + dz * dz <= r * r) {
        v.bpTickCd[i] = 0.7;
        v.bpEventOut[i] = BP_EVT_DAMAGE;
        events++;
      }
    }
  }

  return events;
}

export function stepPickupsFallback(
  v: SimulationFallbackViews,
  groundElevFn: (x: number, z: number) => number,
  count: number,
  dt: number,
  px: number,
  pz: number
): number {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_PICKUPS);
  let collected = 0;

  for (let i = 0; i < n; i++) {
    const phase = (v.pkPhase[i] += dt * 3);
    const x = v.pkX[i];
    const z = v.pkZ[i];
    v.pkY[i] = groundElevFn(x, z) + 0.25 + Math.sin(phase) * 0.22;
    const dx = x - px;
    const dz = z - pz;
    if (dx * dx + dz * dz < 3.4225) {
      v.pkCollected[i] = 1;
      collected++;
    } else {
      v.pkCollected[i] = 0;
    }
  }

  return collected;
}
