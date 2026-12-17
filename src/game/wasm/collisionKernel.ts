import {
  encodeFuncBody,
  F32,
  fc,
  I32,
  ic,
  MAX_WASM_COL_CELLS,
  MAX_WASM_COL_ENTRIES,
  MAX_WASM_COLLIDERS,
  MAX_WASM_ZOMBIES,
  memOp,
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
  OFF_Z_RAD,
  OFF_Z_X,
  OFF_Z_Z,
  OP,
  VOID,
} from './arena';

const WORLD_MIN_X = -168.0;
const WORLD_MAX_X = 178.0;
const WORLD_MIN_Z = -216.0;
const WORLD_MAX_Z = 304.0;
const PLAZA_MIN_X = -52.0;
const PLAZA_MAX_X = 56.0;
const PLAZA_MIN_Z = -49.5;
const PLAZA_MAX_Z = 49.5;

/**
 * WASM: isInsidePlaza(x=0, z=1, pad=2) -> i32 (0 or 1)
 */
export function buildIsInsidePlazaBody(): number[] {
  return encodeFuncBody([], [
    ...fc(PLAZA_MIN_Z), OP.lGet, 1, OP.fSub, OP.lGet, 2, OP.fGt, OP.if, VOID, ...ic(0), OP.ret, OP.end,
    OP.lGet, 0, ...fc(PLAZA_MAX_X), OP.fSub, OP.lGet, 2, OP.fGt, OP.if, VOID, ...ic(0), OP.ret, OP.end,
    OP.lGet, 1, ...fc(PLAZA_MAX_Z), OP.fSub, OP.lGet, 2, OP.fGt, OP.if, VOID, ...ic(0), OP.ret, OP.end,
    ...fc(PLAZA_MIN_X), OP.lGet, 0, OP.fSub, OP.lGet, 2, OP.fGt, OP.if, VOID, ...ic(0), OP.ret, OP.end,
    ...ic(1),
  ]);
}

/**
 * WASM: rebuildColliderGrid(count=0, cellSize=1, minX=2, minZ=3, cols=4, rows=5)
 */
export function buildRebuildColliderGridBody(fnClamp: number): number[] {
  // locals i32: 6=n, 7=sCols, 8=sRows, 9=totalCells, 10=i, 11=entryCur, 12=iOff, 13=minC, 14=maxC, 15=minR, 16=maxR, 17=r, 18=c, 19=cell
  // locals f32: 20=invCell, 21=cx, 22=cz, 23=hx, 24=hz
  return encodeFuncBody(
    [
      [14, I32],
      [5, F32],
    ],
    [
      OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_COLLIDERS), OP.call, fnClamp, OP.lSet, 6,
      OP.lGet, 4, ...ic(1), ...ic(64), OP.call, fnClamp, OP.lSet, 7,
      OP.lGet, 5, ...ic(1), ...ic(64), OP.call, fnClamp, OP.lSet, 8,
      OP.lGet, 7, OP.lGet, 8, OP.iMul, ...ic(1), ...ic(MAX_WASM_COL_CELLS), OP.call, fnClamp, OP.lSet, 9,
      // invCell = cellSize > 0 ? 1/cellSize : 1/16
      OP.lGet, 1, ...fc(0), OP.fGt, OP.if, F32,
      ...fc(1.0), OP.lGet, 1, OP.fDiv,
      OP.else,
      ...fc(1.0 / 16.0),
      OP.end,
      OP.lSet, 20,

      // Store metadata
      ...ic(OFF_COL_META), OP.lGet, 6, ...memOp(OP.iStore, 0),
      ...ic(OFF_COL_META), OP.lGet, 7, ...memOp(OP.iStore, 4),
      ...ic(OFF_COL_META), OP.lGet, 8, ...memOp(OP.iStore, 8),
      ...ic(OFF_COL_META), ...ic(1), ...memOp(OP.iStore, 12),
      ...ic(OFF_COL_META_F), OP.lGet, 2, ...memOp(OP.fStore, 0),
      ...ic(OFF_COL_META_F), OP.lGet, 3, ...memOp(OP.fStore, 4),
      ...ic(OFF_COL_META_F), OP.lGet, 20, ...memOp(OP.fStore, 8),

      // Clear cell heads
      ...ic(0), OP.lSet, 10,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, 10, OP.lGet, 9, OP.iGeS, OP.brIf, 1,
      OP.lGet, 10, ...ic(2), OP.iShl, ...ic(-1), ...memOp(OP.iStore, OFF_COL_CELL_HEAD),
      OP.lGet, 10, ...ic(1), OP.iAdd, OP.lSet, 10,
      OP.br, 0,
      OP.end, OP.end,

      // Clear visit stamps
      ...ic(0), OP.lSet, 10,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, 10, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
      OP.lGet, 10, ...ic(2), OP.iShl, ...ic(0), ...memOp(OP.iStore, OFF_COL_VISIT_STAMP),
      OP.lGet, 10, ...ic(1), OP.iAdd, OP.lSet, 10,
      OP.br, 0,
      OP.end, OP.end,

      // Insert colliders into buckets
      ...ic(0), OP.lSet, 11,
      ...ic(0), OP.lSet, 10,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, 10, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
      OP.lGet, 10, ...ic(2), OP.iShl, OP.lTee, 12,
      ...memOp(OP.fLoad, OFF_COL_CX), OP.lSet, 21,
      OP.lGet, 12, ...memOp(OP.fLoad, OFF_COL_CZ), OP.lSet, 22,
      OP.lGet, 12, ...memOp(OP.fLoad, OFF_COL_AABB_HX), OP.lSet, 23,
      OP.lGet, 12, ...memOp(OP.fLoad, OFF_COL_AABB_HZ), OP.lSet, 24,

      OP.lGet, 21, OP.lGet, 23, OP.fSub, OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, 7, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, 13,
      OP.lGet, 21, OP.lGet, 23, OP.fAdd, OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, 7, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, 14,
      OP.lGet, 22, OP.lGet, 24, OP.fSub, OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, 8, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, 15,
      OP.lGet, 22, OP.lGet, 24, OP.fAdd, OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, 8, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, 16,

      OP.lGet, 15, OP.lSet, 17,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, 17, OP.lGet, 16, OP.iGtS, OP.brIf, 1,
      OP.lGet, 13, OP.lSet, 18,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, 18, OP.lGet, 14, OP.iGtS, OP.brIf, 1,
      OP.lGet, 17, OP.lGet, 7, OP.iMul, OP.lGet, 18, OP.iAdd, OP.lTee, 19,
      OP.lGet, 9, OP.iLtS,
      OP.lGet, 11, ...ic(MAX_WASM_COL_ENTRIES), OP.iLtS,
      OP.iAnd, OP.if, VOID,
      OP.lGet, 11, ...ic(2), OP.iShl, OP.lGet, 10, ...memOp(OP.iStore, OFF_COL_ENTRY_IDX),
      OP.lGet, 11, ...ic(2), OP.iShl,
      OP.lGet, 19, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_COL_CELL_HEAD),
      ...memOp(OP.iStore, OFF_COL_ENTRY_NEXT),
      OP.lGet, 19, ...ic(2), OP.iShl, OP.lGet, 11, ...memOp(OP.iStore, OFF_COL_CELL_HEAD),
      OP.lGet, 11, ...ic(1), OP.iAdd, OP.lSet, 11,
      OP.end,
      OP.lGet, 18, ...ic(1), OP.iAdd, OP.lSet, 18,
      OP.br, 0,
      OP.end, OP.end,
      OP.lGet, 17, ...ic(1), OP.iAdd, OP.lSet, 17,
      OP.br, 0,
      OP.end, OP.end,

      OP.lGet, 10, ...ic(1), OP.iAdd, OP.lSet, 10,
      OP.br, 0,
      OP.end, OP.end,
    ]
  );
}

/**
 * WASM: resolveCircleCollision(xIn=0, zIn=1, radius=2, blockPlaza=3, ignorePhaseable=4)
 * Writes resolved (px, pz) into OFF_COL_META_F[3], [4].
 */
export function buildResolveCircleBody(fnClamp: number, fnIsInsidePlaza: number): number[] {
  // locals i32 (16): 5..20
  const L_N = 5;
  const L_COLS = 6;
  const L_ROWS = 7;
  const L_TCELLS = 8;
  const L_MINC = 9;
  const L_MAXC = 10;
  const L_MINR = 11;
  const L_MAXR = 12;
  const L_STAMP = 13;
  const L_R = 14;
  const L_C = 15;
  const L_CELL = 16;
  const L_E = 17;
  const L_EOFF = 18;
  const L_IDXOFF = 19;
  const L_K = 20;

  // locals f32 (26): 21..46
  const L_PX = 21;
  const L_PZ = 22;
  const L_MINX = 23;
  const L_MINZ = 24;
  const L_INV = 25;
  const L_RSQ = 26;
  const L_DX = 27;
  const L_DZ = 28;
  const L_HW = 29;
  const L_HD = 30;
  const L_LX = 31;
  const L_LZ = 32;
  const L_RX = 33;
  const L_RZ = 34;
  const L_DSQ = 35;
  const L_DIST = 36;
  const L_PUSH = 37;
  const L_COSY = 38;
  const L_SINY = 39;
  const L_PLX = 40;
  const L_PLZ = 41;
  const L_MAXSD = 42;
  const L_BNX = 43;
  const L_BNZ = 44;
  const L_MINPEN = 45;
  const L_PEN = 46;

  return encodeFuncBody(
    [
      [16, I32],
      [26, F32],
    ],
    [
      // Clamp to WORLD_BOUNDS inset by radius
      OP.lGet, 0, ...fc(WORLD_MIN_X), OP.lGet, 2, OP.fAdd, OP.fMax,
      ...fc(WORLD_MAX_X), OP.lGet, 2, OP.fSub, OP.fMin, OP.lSet, L_PX,
      OP.lGet, 1, ...fc(WORLD_MIN_Z), OP.lGet, 2, OP.fAdd, OP.fMax,
      ...fc(WORLD_MAX_Z), OP.lGet, 2, OP.fSub, OP.fMin, OP.lSet, L_PZ,

      ...ic(OFF_COL_META), ...memOp(OP.iLoad, 0), OP.lSet, L_N,
      ...ic(OFF_COL_META), ...memOp(OP.iLoad, 4), OP.lSet, L_COLS,
      ...ic(OFF_COL_META), ...memOp(OP.iLoad, 8), OP.lSet, L_ROWS,

      OP.lGet, L_N, ...ic(0), OP.iGtS,
      OP.lGet, L_COLS, ...ic(0), OP.iGtS, OP.iAnd,
      OP.lGet, L_ROWS, ...ic(0), OP.iGtS, OP.iAnd,
      OP.if, VOID,
      ...ic(OFF_COL_META_F), ...memOp(OP.fLoad, 0), OP.lSet, L_MINX,
      ...ic(OFF_COL_META_F), ...memOp(OP.fLoad, 4), OP.lSet, L_MINZ,
      ...ic(OFF_COL_META_F), ...memOp(OP.fLoad, 8), OP.lSet, L_INV,
      OP.lGet, L_COLS, OP.lGet, L_ROWS, OP.iMul, ...ic(1), ...ic(MAX_WASM_COL_CELLS), OP.call, fnClamp, OP.lSet, L_TCELLS,
      OP.lGet, 2, OP.lGet, 2, OP.fMul, OP.lSet, L_RSQ,

      // Grid range
      OP.lGet, L_PX, OP.lGet, 2, OP.fSub, ...fc(0.5), OP.fSub, OP.lGet, L_MINX, OP.fSub, OP.lGet, L_INV, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, L_COLS, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, L_MINC,
      OP.lGet, L_PX, OP.lGet, 2, OP.fAdd, ...fc(0.5), OP.fAdd, OP.lGet, L_MINX, OP.fSub, OP.lGet, L_INV, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, L_COLS, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, L_MAXC,
      OP.lGet, L_PZ, OP.lGet, 2, OP.fSub, ...fc(0.5), OP.fSub, OP.lGet, L_MINZ, OP.fSub, OP.lGet, L_INV, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, L_ROWS, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, L_MINR,
      OP.lGet, L_PZ, OP.lGet, 2, OP.fAdd, ...fc(0.5), OP.fAdd, OP.lGet, L_MINZ, OP.fSub, OP.lGet, L_INV, OP.fMul, OP.fFloor, OP.iTruncFS,
      ...ic(0), OP.lGet, L_ROWS, ...ic(1), OP.iSub, OP.call, fnClamp, OP.lSet, L_MAXR,

      // Increment visit stamp
      ...ic(OFF_COL_META), ...memOp(OP.iLoad, 12), ...ic(1), OP.iAdd, OP.lTee, L_STAMP,
      ...ic(0x7ffffff0), OP.iGeS, OP.if, VOID,
      ...ic(0), OP.lSet, L_K,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, L_K, OP.lGet, L_N, OP.iGeS, OP.brIf, 1,
      OP.lGet, L_K, ...ic(2), OP.iShl, ...ic(0), ...memOp(OP.iStore, OFF_COL_VISIT_STAMP),
      OP.lGet, L_K, ...ic(1), OP.iAdd, OP.lSet, L_K,
      OP.br, 0,
      OP.end, OP.end,
      ...ic(1), OP.lSet, L_STAMP,
      OP.end,
      ...ic(OFF_COL_META), OP.lGet, L_STAMP, ...memOp(OP.iStore, 12),

      OP.lGet, L_MINR, OP.lSet, L_R,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, L_R, OP.lGet, L_MAXR, OP.iGtS, OP.brIf, 1,
      OP.lGet, L_MINC, OP.lSet, L_C,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, L_C, OP.lGet, L_MAXC, OP.iGtS, OP.brIf, 1,
      OP.lGet, L_R, OP.lGet, L_COLS, OP.iMul, OP.lGet, L_C, OP.iAdd, OP.lTee, L_CELL,
      OP.lGet, L_TCELLS, OP.iLtS, OP.if, VOID,
      OP.lGet, L_CELL, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_COL_CELL_HEAD), OP.lSet, L_E,
      OP.block, VOID, OP.loop, VOID,
      OP.lGet, L_E, ...ic(-1), OP.iEq, OP.brIf, 1,
      OP.lGet, L_E, ...ic(2), OP.iShl, OP.lTee, L_EOFF,
      ...memOp(OP.iLoad, OFF_COL_ENTRY_IDX), ...ic(2), OP.iShl, OP.lSet, L_IDXOFF,
      OP.lGet, L_EOFF, ...memOp(OP.iLoad, OFF_COL_ENTRY_NEXT), OP.lSet, L_E,

      OP.lGet, L_IDXOFF, ...memOp(OP.iLoad, OFF_COL_VISIT_STAMP), OP.lGet, L_STAMP, OP.iNe, OP.if, VOID,
      OP.lGet, L_IDXOFF, OP.lGet, L_STAMP, ...memOp(OP.iStore, OFF_COL_VISIT_STAMP),

      // Skip phaseable small obstacles when ignorePhaseable !== 0
      OP.lGet, 4, OP.iEqz,
      OP.lGet, L_IDXOFF, ...memOp(OP.iLoad, OFF_COL_PHASEABLE), OP.iEqz,
      OP.iOr,
      OP.if, VOID,

      // Broad-phase AABB envelope reject
      OP.lGet, L_PX, OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_CX), OP.fSub, OP.lTee, L_DX,
      OP.fAbs, OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_AABB_HX), OP.lGet, 2, OP.fAdd, OP.fLt,
      OP.if, VOID,
      OP.lGet, L_PZ, OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_CZ), OP.fSub, OP.lTee, L_DZ,
      OP.fAbs, OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_AABB_HZ), OP.lGet, 2, OP.fAdd, OP.fLt,
      OP.if, VOID,
      OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_HALF_W), OP.lSet, L_HW,
      OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_HALF_D), OP.lSet, L_HD,

      OP.lGet, L_IDXOFF, ...memOp(OP.iLoad, OFF_COL_ROTATED), OP.iEqz, OP.if, VOID,
      // Axis-aligned box
      OP.lGet, L_DX, OP.lGet, L_DX, OP.lGet, L_HW, OP.fNeg, OP.fMax, OP.lGet, L_HW, OP.fMin, OP.fSub, OP.lSet, L_RX,
      OP.lGet, L_DZ, OP.lGet, L_DZ, OP.lGet, L_HD, OP.fNeg, OP.fMax, OP.lGet, L_HD, OP.fMin, OP.fSub, OP.lSet, L_RZ,
      OP.lGet, L_RX, OP.lGet, L_RX, OP.fMul, OP.lGet, L_RZ, OP.lGet, L_RZ, OP.fMul, OP.fAdd, OP.lTee, L_DSQ,
      OP.lGet, L_RSQ, OP.fLt, OP.if, VOID,
      OP.lGet, L_DSQ, ...fc(1e-6), OP.fGt, OP.if, VOID,
      OP.lGet, L_DSQ, OP.fSqrt, OP.lSet, L_DIST,
      OP.lGet, 2, OP.lGet, L_DIST, OP.fSub, OP.lSet, L_PUSH,
      OP.lGet, L_PX, OP.lGet, L_RX, OP.lGet, L_DIST, OP.fDiv, OP.lGet, L_PUSH, OP.fMul, OP.fAdd, OP.lSet, L_PX,
      OP.lGet, L_PZ, OP.lGet, L_RZ, OP.lGet, L_DIST, OP.fDiv, OP.lGet, L_PUSH, OP.fMul, OP.fAdd, OP.lSet, L_PZ,
      OP.else,
      // Circle center is inside or on AABB face: push toward nearest clear edge
      OP.lGet, L_HW, OP.lGet, L_DX, OP.fSub, OP.lTee, L_MINPEN,
      OP.lGet, 2, OP.fAdd, OP.lSet, L_PLX,
      ...fc(0), OP.lSet, L_PLZ,
      OP.lGet, L_HW, OP.lGet, L_DX, OP.fAdd, OP.lTee, L_PEN,
      OP.lGet, L_MINPEN, OP.fLt, OP.if, VOID,
      OP.lGet, L_PEN, OP.lSet, L_MINPEN,
      OP.lGet, L_PEN, OP.lGet, 2, OP.fAdd, OP.fNeg, OP.lSet, L_PLX,
      ...fc(0), OP.lSet, L_PLZ,
      OP.end,
      OP.lGet, L_HD, OP.lGet, L_DZ, OP.fSub, OP.lTee, L_PEN,
      OP.lGet, L_MINPEN, OP.fLt, OP.if, VOID,
      OP.lGet, L_PEN, OP.lSet, L_MINPEN,
      ...fc(0), OP.lSet, L_PLX,
      OP.lGet, L_PEN, OP.lGet, 2, OP.fAdd, OP.lSet, L_PLZ,
      OP.end,
      OP.lGet, L_HD, OP.lGet, L_DZ, OP.fAdd, OP.lTee, L_PEN,
      OP.lGet, L_MINPEN, OP.fLt, OP.if, VOID,
      OP.lGet, L_PEN, OP.lSet, L_MINPEN,
      ...fc(0), OP.lSet, L_PLX,
      OP.lGet, L_PEN, OP.lGet, 2, OP.fAdd, OP.fNeg, OP.lSet, L_PLZ,
      OP.end,
      OP.lGet, L_PX, OP.lGet, L_PLX, OP.fAdd, OP.lSet, L_PX,
      OP.lGet, L_PZ, OP.lGet, L_PLZ, OP.fAdd, OP.lSet, L_PZ,
      OP.end,
      OP.end,
      OP.else,
      // Rotated OBB
      OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_COS_Y), OP.lSet, L_COSY,
      OP.lGet, L_IDXOFF, ...memOp(OP.fLoad, OFF_COL_SIN_Y), OP.lSet, L_SINY,
      OP.lGet, L_DX, OP.lGet, L_COSY, OP.fMul, OP.lGet, L_DZ, OP.lGet, L_SINY, OP.fMul, OP.fSub, OP.lSet, L_LX,
      OP.lGet, L_DX, OP.lGet, L_SINY, OP.fMul, OP.lGet, L_DZ, OP.lGet, L_COSY, OP.fMul, OP.fAdd, OP.lSet, L_LZ,
      OP.lGet, L_LX, OP.lGet, L_LX, OP.lGet, L_HW, OP.fNeg, OP.fMax, OP.lGet, L_HW, OP.fMin, OP.fSub, OP.lSet, L_RX,
      OP.lGet, L_LZ, OP.lGet, L_LZ, OP.lGet, L_HD, OP.fNeg, OP.fMax, OP.lGet, L_HD, OP.fMin, OP.fSub, OP.lSet, L_RZ,
      OP.lGet, L_RX, OP.lGet, L_RX, OP.fMul, OP.lGet, L_RZ, OP.lGet, L_RZ, OP.fMul, OP.fAdd, OP.lTee, L_DSQ,
      OP.lGet, L_RSQ, OP.fLt, OP.if, VOID,
      OP.lGet, L_DSQ, ...fc(1e-6), OP.fGt, OP.if, VOID,
      OP.lGet, L_DSQ, OP.fSqrt, OP.lSet, L_DIST,
      OP.lGet, 2, OP.lGet, L_DIST, OP.fSub, OP.lSet, L_PUSH,
      OP.lGet, L_RX, OP.lGet, L_DIST, OP.fDiv, OP.lGet, L_PUSH, OP.fMul, OP.lSet, L_PLX,
      OP.lGet, L_RZ, OP.lGet, L_DIST, OP.fDiv, OP.lGet, L_PUSH, OP.fMul, OP.lSet, L_PLZ,
      OP.else,
      // Circle center is inside or on rotated OBB face: push toward nearest local edge
      OP.lGet, L_HW, OP.lGet, L_LX, OP.fSub, OP.lTee, L_MINPEN,
      OP.lGet, 2, OP.fAdd, OP.lSet, L_PLX,
      ...fc(0), OP.lSet, L_PLZ,
      OP.lGet, L_HW, OP.lGet, L_LX, OP.fAdd, OP.lTee, L_PEN,
      OP.lGet, L_MINPEN, OP.fLt, OP.if, VOID,
      OP.lGet, L_PEN, OP.lSet, L_MINPEN,
      OP.lGet, L_PEN, OP.lGet, 2, OP.fAdd, OP.fNeg, OP.lSet, L_PLX,
      ...fc(0), OP.lSet, L_PLZ,
      OP.end,
      OP.lGet, L_HD, OP.lGet, L_LZ, OP.fSub, OP.lTee, L_PEN,
      OP.lGet, L_MINPEN, OP.fLt, OP.if, VOID,
      OP.lGet, L_PEN, OP.lSet, L_MINPEN,
      ...fc(0), OP.lSet, L_PLX,
      OP.lGet, L_PEN, OP.lGet, 2, OP.fAdd, OP.lSet, L_PLZ,
      OP.end,
      OP.lGet, L_HD, OP.lGet, L_LZ, OP.fAdd, OP.lTee, L_PEN,
      OP.lGet, L_MINPEN, OP.fLt, OP.if, VOID,
      OP.lGet, L_PEN, OP.lSet, L_MINPEN,
      ...fc(0), OP.lSet, L_PLX,
      OP.lGet, L_PEN, OP.lGet, 2, OP.fAdd, OP.fNeg, OP.lSet, L_PLZ,
      OP.end,
      OP.end,
      OP.lGet, L_PX, OP.lGet, L_PLX, OP.lGet, L_COSY, OP.fMul, OP.lGet, L_PLZ, OP.lGet, L_SINY, OP.fMul, OP.fAdd, OP.fAdd, OP.lSet, L_PX,
      OP.lGet, L_PZ, OP.lGet, L_PLX, OP.fNeg, OP.lGet, L_SINY, OP.fMul, OP.lGet, L_PLZ, OP.lGet, L_COSY, OP.fMul, OP.fAdd, OP.fAdd, OP.lSet, L_PZ,
      OP.end,
      OP.end,
      OP.end,
      OP.end,
      OP.end,
      OP.end,
      OP.br, 0,
      OP.end, OP.end,
      OP.end,
      OP.lGet, L_C, ...ic(1), OP.iAdd, OP.lSet, L_C,
      OP.br, 0,
      OP.end, OP.end,
      OP.lGet, L_R, ...ic(1), OP.iAdd, OP.lSet, L_R,
      OP.br, 0,
      OP.end, OP.end,
      OP.end,

      // Block Plaza Safe Zone push-out
      OP.lGet, 3, ...ic(0), OP.iNe, OP.if, VOID,
      OP.lGet, L_PX, OP.lGet, L_PZ, OP.lGet, 2, OP.call, fnIsInsidePlaza, OP.if, VOID,
      // sd0 = PLAZA_MIN_Z - pz; normal (0, -1)
      ...fc(PLAZA_MIN_Z), OP.lGet, L_PZ, OP.fSub, OP.lSet, L_MAXSD,
      ...fc(0), OP.lSet, L_BNX,
      ...fc(-1), OP.lSet, L_BNZ,
      // sd1 = px - PLAZA_MAX_X; normal (1, 0)
      OP.lGet, L_PX, ...fc(PLAZA_MAX_X), OP.fSub, OP.lTee, L_DX, OP.lGet, L_MAXSD, OP.fGt, OP.if, VOID,
      OP.lGet, L_DX, OP.lSet, L_MAXSD,
      ...fc(1), OP.lSet, L_BNX,
      ...fc(0), OP.lSet, L_BNZ,
      OP.end,
      // sd2 = pz - PLAZA_MAX_Z; normal (0, 1)
      OP.lGet, L_PZ, ...fc(PLAZA_MAX_Z), OP.fSub, OP.lTee, L_DX, OP.lGet, L_MAXSD, OP.fGt, OP.if, VOID,
      OP.lGet, L_DX, OP.lSet, L_MAXSD,
      ...fc(0), OP.lSet, L_BNX,
      ...fc(1), OP.lSet, L_BNZ,
      OP.end,
      // sd3 = PLAZA_MIN_X - px; normal (-1, 0)
      ...fc(PLAZA_MIN_X), OP.lGet, L_PX, OP.fSub, OP.lTee, L_DX, OP.lGet, L_MAXSD, OP.fGt, OP.if, VOID,
      OP.lGet, L_DX, OP.lSet, L_MAXSD,
      ...fc(-1), OP.lSet, L_BNX,
      ...fc(0), OP.lSet, L_BNZ,
      OP.end,
      OP.lGet, 2, OP.lGet, L_MAXSD, OP.fSub, OP.lTee, L_PUSH, ...fc(0), OP.fGt, OP.if, VOID,
      OP.lGet, L_PX, OP.lGet, L_BNX, OP.lGet, L_PUSH, OP.fMul, OP.fAdd, OP.lSet, L_PX,
      OP.lGet, L_PZ, OP.lGet, L_BNZ, OP.lGet, L_PUSH, OP.fMul, OP.fAdd, OP.lSet, L_PZ,
      OP.end,
      OP.end,
      OP.end,

      // Store resolved outputs in colMetaF[3], colMetaF[4]
      ...ic(OFF_COL_META_F), OP.lGet, L_PX, ...memOp(OP.fStore, 12),
      ...ic(OFF_COL_META_F), OP.lGet, L_PZ, ...memOp(OP.fStore, 16),
    ]
  );
}

/**
 * WASM: resolveZombiesCollisionBatch(count=0, blockPlaza=1)
 * Resolves all zombies [0..count) against OBBs + Plaza in one bulk pass.
 */
export function buildResolveZombiesBatchBody(fnClamp: number, fnResolveCircle: number): number[] {
  // locals i32: 2=n, 3=i, 4=iOff
  return encodeFuncBody([[3, I32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_ZOMBIES), OP.call, fnClamp, OP.lSet, 2,
    ...ic(0), OP.lSet, 3,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 3, OP.lGet, 2, OP.iGeS, OP.brIf, 1,
    OP.lGet, 3, ...ic(2), OP.iShl, OP.lTee, 4,
    ...memOp(OP.fLoad, OFF_Z_X),
    OP.lGet, 4, ...memOp(OP.fLoad, OFF_Z_Z),
    OP.lGet, 4, ...memOp(OP.fLoad, OFF_Z_RAD),
    OP.lGet, 1,
    ...ic(0),
    OP.call, fnResolveCircle,
    OP.lGet, 4, ...ic(OFF_COL_META_F), ...memOp(OP.fLoad, 12), ...memOp(OP.fStore, OFF_Z_X),
    OP.lGet, 4, ...ic(OFF_COL_META_F), ...memOp(OP.fLoad, 16), ...memOp(OP.fStore, OFF_Z_Z),
    OP.lGet, 3, ...ic(1), OP.iAdd, OP.lSet, 3,
    OP.br, 0,
    OP.end, OP.end,
  ]);
}

export interface CollisionFallbackViews {
  zX: Float32Array;
  zZ: Float32Array;
  zRad: Float32Array;
  colCx: Float32Array;
  colCz: Float32Array;
  colHalfW: Float32Array;
  colHalfD: Float32Array;
  colCosY: Float32Array;
  colSinY: Float32Array;
  colAabbHx: Float32Array;
  colAabbHz: Float32Array;
  colRotated: Int32Array;
  colPhaseable: Int32Array;
  colVisitStamp: Int32Array;
  colCellHead: Int32Array;
  colEntryIdx: Int32Array;
  colEntryNext: Int32Array;
  colMeta: Int32Array;
  colMetaF: Float32Array;
}

export function isInsidePlazaFallback(x: number, z: number, pad: number): number {
  if (PLAZA_MIN_Z - z > pad) return 0;
  if (x - PLAZA_MAX_X > pad) return 0;
  if (z - PLAZA_MAX_Z > pad) return 0;
  if (PLAZA_MIN_X - x > pad) return 0;
  return 1;
}

export function rebuildColliderGridFallback(
  v: CollisionFallbackViews,
  count: number,
  cellSize: number,
  minX: number,
  minZ: number,
  cols: number,
  rows: number
): void {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_COLLIDERS);
  const sCols = Math.min(Math.max(1, cols | 0), 64);
  const sRows = Math.min(Math.max(1, rows | 0), 64);
  const totalCells = Math.min(Math.max(1, sCols * sRows), MAX_WASM_COL_CELLS);
  const invCell = cellSize > 0 ? 1 / cellSize : 1 / 16;

  v.colMeta[0] = n;
  v.colMeta[1] = sCols;
  v.colMeta[2] = sRows;
  v.colMeta[3] = 1;
  v.colMetaF[0] = minX;
  v.colMetaF[1] = minZ;
  v.colMetaF[2] = invCell;

  v.colCellHead.fill(-1, 0, totalCells);
  v.colVisitStamp.fill(0, 0, n);

  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const cx = v.colCx[i];
    const cz = v.colCz[i];
    const hx = v.colAabbHx[i];
    const hz = v.colAabbHz[i];
    const minC = Math.min(sCols - 1, Math.max(0, Math.floor((cx - hx - minX) * invCell)));
    const maxC = Math.min(sCols - 1, Math.max(0, Math.floor((cx + hx - minX) * invCell)));
    const minR = Math.min(sRows - 1, Math.max(0, Math.floor((cz - hz - minZ) * invCell)));
    const maxR = Math.min(sRows - 1, Math.max(0, Math.floor((cz + hz - minZ) * invCell)));
    for (let r = minR; r <= maxR; r++) {
      const rowOff = r * sCols;
      for (let c = minC; c <= maxC; c++) {
        const cell = rowOff + c;
        if (cell < totalCells && cursor < MAX_WASM_COL_ENTRIES) {
          v.colEntryIdx[cursor] = i;
          v.colEntryNext[cursor] = v.colCellHead[cell];
          v.colCellHead[cell] = cursor;
          cursor++;
        }
      }
    }
  }
}

export function resolveCircleCollisionFallback(
  v: CollisionFallbackViews,
  xIn: number,
  zIn: number,
  radius: number,
  blockPlaza: number,
  ignorePhaseable = 0
): void {
  let px = Math.min(WORLD_MAX_X - radius, Math.max(WORLD_MIN_X + radius, xIn));
  let pz = Math.min(WORLD_MAX_Z - radius, Math.max(WORLD_MIN_Z + radius, zIn));

  const n = v.colMeta[0];
  const cols = v.colMeta[1];
  const rows = v.colMeta[2];
  if (n > 0 && cols > 0 && rows > 0) {
    const minX = v.colMetaF[0];
    const minZ = v.colMetaF[1];
    const inv = v.colMetaF[2];
    const totalCells = Math.min(Math.max(1, cols * rows), MAX_WASM_COL_CELLS);
    const minC = Math.min(cols - 1, Math.max(0, Math.floor((px - radius - 0.5 - minX) * inv)));
    const maxC = Math.min(cols - 1, Math.max(0, Math.floor((px + radius + 0.5 - minX) * inv)));
    const minR = Math.min(rows - 1, Math.max(0, Math.floor((pz - radius - 0.5 - minZ) * inv)));
    const maxR = Math.min(rows - 1, Math.max(0, Math.floor((pz + radius + 0.5 - minZ) * inv)));
    const rSq = radius * radius;

    let stamp = v.colMeta[3] + 1;
    if (stamp >= 0x7ffffff0) {
      v.colVisitStamp.fill(0, 0, n);
      stamp = 1;
    }
    v.colMeta[3] = stamp;

    for (let r = minR; r <= maxR; r++) {
      const rowOff = r * cols;
      for (let c = minC; c <= maxC; c++) {
        const cell = rowOff + c;
        if (cell >= totalCells) continue;
        let e = v.colCellHead[cell];
        while (e !== -1) {
          const idx = v.colEntryIdx[e];
          e = v.colEntryNext[e];
          if (v.colVisitStamp[idx] === stamp) continue;
          v.colVisitStamp[idx] = stamp;

          if (ignorePhaseable !== 0 && v.colPhaseable[idx] !== 0) continue;

          const dx = px - v.colCx[idx];
          if (Math.abs(dx) >= v.colAabbHx[idx] + radius) continue;
          const dz = pz - v.colCz[idx];
          if (Math.abs(dz) >= v.colAabbHz[idx] + radius) continue;

          const hw = v.colHalfW[idx];
          const hd = v.colHalfD[idx];
          if (v.colRotated[idx] === 0) {
            const rx = dx - Math.max(-hw, Math.min(dx, hw));
            const rz = dz - Math.max(-hd, Math.min(dz, hd));
            const dSq = rx * rx + rz * rz;
            if (dSq < rSq) {
              if (dSq > 1e-6) {
                const dist = Math.sqrt(dSq);
                const push = radius - dist;
                px += (rx / dist) * push;
                pz += (rz / dist) * push;
              } else {
                let minPen = hw - dx;
                let plx = minPen + radius;
                let plz = 0;
                const penLeft = hw + dx;
                if (penLeft < minPen) { minPen = penLeft; plx = -(penLeft + radius); plz = 0; }
                const penFront = hd - dz;
                if (penFront < minPen) { minPen = penFront; plx = 0; plz = penFront + radius; }
                const penBack = hd + dz;
                if (penBack < minPen) { plx = 0; plz = -(penBack + radius); }
                px += plx;
                pz += plz;
              }
            }
          } else {
            const cosY = v.colCosY[idx];
            const sinY = v.colSinY[idx];
            const lx = dx * cosY - dz * sinY;
            const lz = dx * sinY + dz * cosY;
            const rx = lx - Math.max(-hw, Math.min(lx, hw));
            const rz = lz - Math.max(-hd, Math.min(lz, hd));
            const dSq = rx * rx + rz * rz;
            if (dSq < rSq) {
              let plx = 0;
              let plz = 0;
              if (dSq > 1e-6) {
                const dist = Math.sqrt(dSq);
                const push = radius - dist;
                plx = (rx / dist) * push;
                plz = (rz / dist) * push;
              } else {
                let minPen = hw - lx;
                plx = minPen + radius;
                plz = 0;
                const penLeft = hw + lx;
                if (penLeft < minPen) { minPen = penLeft; plx = -(penLeft + radius); plz = 0; }
                const penFront = hd - lz;
                if (penFront < minPen) { minPen = penFront; plx = 0; plz = penFront + radius; }
                const penBack = hd + lz;
                if (penBack < minPen) { plx = 0; plz = -(penBack + radius); }
              }
              px += plx * cosY + plz * sinY;
              pz += -plx * sinY + plz * cosY;
            }
          }
        }
      }
    }
  }

  if (blockPlaza !== 0 && isInsidePlazaFallback(px, pz, radius) !== 0) {
    const sd0 = PLAZA_MIN_Z - pz;
    const sd1 = px - PLAZA_MAX_X;
    const sd2 = pz - PLAZA_MAX_Z;
    const sd3 = PLAZA_MIN_X - px;
    let maxSd = sd0;
    let bnx = 0;
    let bnz = -1;
    if (sd1 > maxSd) { maxSd = sd1; bnx = 1; bnz = 0; }
    if (sd2 > maxSd) { maxSd = sd2; bnx = 0; bnz = 1; }
    if (sd3 > maxSd) { maxSd = sd3; bnx = -1; bnz = 0; }
    const pushOut = radius - maxSd;
    if (pushOut > 0) {
      px += bnx * pushOut;
      pz += bnz * pushOut;
    }
  }

  v.colMetaF[3] = px;
  v.colMetaF[4] = pz;
}

export function resolveZombiesCollisionBatchFallback(
  v: CollisionFallbackViews,
  count: number,
  blockPlaza: number
): void {
  const n = Math.min(Math.max(0, count | 0), MAX_WASM_ZOMBIES);
  for (let i = 0; i < n; i++) {
    resolveCircleCollisionFallback(v, v.zX[i], v.zZ[i], v.zRad[i], blockPlaza, 0);
    v.zX[i] = v.colMetaF[3];
    v.zZ[i] = v.colMetaF[4];
  }
}
