/**
 * System 4: Pathfinding WASM Kernel (64x96 Nav Grid, Flow Field & Waypoint Search)
 * Mirrors `rust-kernels/src/pathfinding.rs` 1:1 in shared 8-page WebAssembly linear memory.
 */

import {
  F32,
  fc,
  I32,
  ic,
  MAX_NAV_PATH,
  MAX_WASM_COLLIDERS,
  memOp,
  NAV_CELLS,
  NAV_COLS,
  NAV_ROWS,
  OFF_COL_AABB_HX,
  OFF_COL_AABB_HZ,
  OFF_COL_COS_Y,
  OFF_COL_CX,
  OFF_COL_CZ,
  OFF_COL_HALF_D,
  OFF_COL_HALF_W,
  OFF_COL_META,
  OFF_COL_ROTATED,
  OFF_COL_SIN_Y,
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
  OP,
  VOID,
} from './arena';

export const NAV_MIN_X = -170.0;
export const NAV_MIN_Z = -220.0;
export const NAV_CELL_SIZE = 5.5;
export const NAV_INV_CELL = 1.0 / NAV_CELL_SIZE;

const INF_DIST = 1_000_000_000.0;
const INV_SQRT2 = 0.70710677;
const NAV_OBB_PAD = 0.9;

/**
 * Fn 22: buildNavGrid(blockPlaza: i32) -> void
 * Marks Plaza cells via `isInsidePlaza` and rasterizes all active OBB interiors into `navBlocked`.
 * Locals (i32):
 *  1: r, 2: c, 3: idxOff, 4: blocked, 5: k, 6: colCount, 7: kOff, 8: rot,
 *  9: minC, 10: maxC, 11: minR, 12: maxR
 * Locals (f32):
 *  13: cx, 14: cz, 15: bx, 16: bz, 17: hw, 18: hd, 19: ax, 20: az,
 *  21: cosY, 22: sinY, 23: dx, 24: dz, 25: lx, 26: lz
 */
export function buildNavGridBody(
  fnClamp: number,
  fnIsInsidePlaza: number
): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  // navMeta[0..3] & navMetaF[0..3]
  p(...ic(OFF_NAV_META), ...ic(NAV_COLS), ...memOp(OP.iStore, 0));
  p(...ic(OFF_NAV_META + 4), ...ic(NAV_ROWS), ...memOp(OP.iStore, 0));
  p(...ic(OFF_NAV_META + 8), ...ic(-1), ...memOp(OP.iStore, 0));
  p(...ic(OFF_NAV_META + 12), OP.lGet, 0, ...memOp(OP.iStore, 0));

  p(...ic(OFF_NAV_META_F), ...fc(NAV_MIN_X), ...memOp(OP.fStore, 0));
  p(...ic(OFF_NAV_META_F + 4), ...fc(NAV_MIN_Z), ...memOp(OP.fStore, 0));
  p(...ic(OFF_NAV_META_F + 8), ...fc(NAV_CELL_SIZE), ...memOp(OP.fStore, 0));
  p(...ic(OFF_NAV_META_F + 12), ...fc(NAV_INV_CELL), ...memOp(OP.fStore, 0));

  // Pass 1: Clear cells + mark Plaza
  p(...ic(0), OP.lSet, 1); // r = 0
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 1, ...ic(NAV_ROWS), OP.iGeS, OP.brIf, 1);
  p(...fc(NAV_MIN_Z), OP.lGet, 1, OP.fConvertIS, ...fc(0.5), OP.fAdd, ...fc(NAV_CELL_SIZE), OP.fMul, OP.fAdd, OP.lSet, 14);

  p(...ic(0), OP.lSet, 2); // c = 0
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 2, ...ic(NAV_COLS), OP.iGeS, OP.brIf, 1);
  p(...fc(NAV_MIN_X), OP.lGet, 2, OP.fConvertIS, ...fc(0.5), OP.fAdd, ...fc(NAV_CELL_SIZE), OP.fMul, OP.fAdd, OP.lSet, 13);

  p(OP.lGet, 0, OP.if, I32, OP.lGet, 13, OP.lGet, 14, ...fc(1.0), OP.call, fnIsInsidePlaza, OP.else, ...ic(0), OP.end, OP.lSet, 4);
  p(OP.lGet, 1, ...ic(6), OP.iShl, OP.lGet, 2, OP.iAdd, ...ic(2), OP.iShl, OP.lSet, 3);
  p(OP.lGet, 3, OP.lGet, 4, ...memOp(OP.iStore, OFF_NAV_BLOCKED));
  p(OP.lGet, 3, ...fc(INF_DIST), ...memOp(OP.fStore, OFF_NAV_DIST));
  p(OP.lGet, 3, ...fc(0.0), ...memOp(OP.fStore, OFF_NAV_FLOW_X));
  p(OP.lGet, 3, ...fc(0.0), ...memOp(OP.fStore, OFF_NAV_FLOW_Z));

  p(OP.lGet, 2, ...ic(1), OP.iAdd, OP.lSet, 2, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 1, ...ic(1), OP.iAdd, OP.lSet, 1, OP.br, 0);
  p(OP.end, OP.end);

  // Pass 2: Rasterize active static OBB colliders
  p(...ic(OFF_COL_META), ...memOp(OP.iLoad, 0), ...ic(0), ...ic(MAX_WASM_COLLIDERS), OP.call, fnClamp, OP.lSet, 6);
  p(...ic(0), OP.lSet, 5); // k = 0
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 5, OP.lGet, 6, OP.iGeS, OP.brIf, 1);

  p(OP.lGet, 5, ...ic(2), OP.iShl, OP.lSet, 7);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_CX), OP.lSet, 15);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_CZ), OP.lSet, 16);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_HALF_W), ...fc(NAV_OBB_PAD), OP.fAdd, OP.lSet, 17);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_HALF_D), ...fc(NAV_OBB_PAD), OP.fAdd, OP.lSet, 18);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_AABB_HX), ...fc(NAV_OBB_PAD), OP.fAdd, OP.lSet, 19);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_AABB_HZ), ...fc(NAV_OBB_PAD), OP.fAdd, OP.lSet, 20);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_COS_Y), OP.lSet, 21);
  p(OP.lGet, 7, ...memOp(OP.fLoad, OFF_COL_SIN_Y), OP.lSet, 22);
  p(OP.lGet, 7, ...memOp(OP.iLoad, OFF_COL_ROTATED), OP.lSet, 8);

  // minC/maxC/minR/maxR
  p(OP.lGet, 15, OP.lGet, 19, OP.fSub, ...fc(NAV_MIN_X), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_COLS - 1), OP.call, fnClamp, OP.lSet, 9);
  p(OP.lGet, 15, OP.lGet, 19, OP.fAdd, ...fc(NAV_MIN_X), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_COLS - 1), OP.call, fnClamp, OP.lSet, 10);
  p(OP.lGet, 16, OP.lGet, 20, OP.fSub, ...fc(NAV_MIN_Z), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_ROWS - 1), OP.call, fnClamp, OP.lSet, 11);
  p(OP.lGet, 16, OP.lGet, 20, OP.fAdd, ...fc(NAV_MIN_Z), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_ROWS - 1), OP.call, fnClamp, OP.lSet, 12);

  p(OP.lGet, 11, OP.lSet, 1); // r = minR
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 1, OP.lGet, 12, OP.iGtS, OP.brIf, 1);
  p(...fc(NAV_MIN_Z), OP.lGet, 1, OP.fConvertIS, ...fc(0.5), OP.fAdd, ...fc(NAV_CELL_SIZE), OP.fMul, OP.fAdd, OP.lGet, 16, OP.fSub, OP.lSet, 24); // dz

  p(OP.lGet, 9, OP.lSet, 2); // c = minC
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 2, OP.lGet, 10, OP.iGtS, OP.brIf, 1);
  p(...fc(NAV_MIN_X), OP.lGet, 2, OP.fConvertIS, ...fc(0.5), OP.fAdd, ...fc(NAV_CELL_SIZE), OP.fMul, OP.fAdd, OP.lGet, 15, OP.fSub, OP.lSet, 23); // dx

  p(OP.lGet, 8, OP.iEqz, OP.if, I32);
  p(OP.lGet, 23, OP.fAbs, OP.lGet, 17, OP.fLe, OP.lGet, 24, OP.fAbs, OP.lGet, 18, OP.fLe, OP.iAnd);
  p(OP.else);
  p(OP.lGet, 23, OP.lGet, 21, OP.fMul, OP.lGet, 24, OP.lGet, 22, OP.fMul, OP.fSub, OP.lSet, 25);
  p(OP.lGet, 23, OP.lGet, 22, OP.fMul, OP.lGet, 24, OP.lGet, 21, OP.fMul, OP.fAdd, OP.lSet, 26);
  p(OP.lGet, 25, OP.fAbs, OP.lGet, 17, OP.fLe, OP.lGet, 26, OP.fAbs, OP.lGet, 18, OP.fLe, OP.iAnd);
  p(OP.end, OP.if, VOID);
  p(OP.lGet, 1, ...ic(6), OP.iShl, OP.lGet, 2, OP.iAdd, ...ic(2), OP.iShl, ...ic(1), ...memOp(OP.iStore, OFF_NAV_BLOCKED));
  p(OP.end);

  p(OP.lGet, 2, ...ic(1), OP.iAdd, OP.lSet, 2, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 1, ...ic(1), OP.iAdd, OP.lSet, 1, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 5, ...ic(1), OP.iAdd, OP.lSet, 5, OP.br, 0);
  p(OP.end, OP.end);

  return {
    locals: [
      [12, I32], // 1..12
      [14, F32], // 13..26
    ],
    body: b,
  };
}

/**
 * Helper code emitter: finds nearest unblocked cell within radius 4 of (tcLocal, trLocal)
 * and stores result cell index in `outCellLocal`.
 */
function emitNearestOpenCell(
  p: (...x: number[]) => void,
  tcLocal: number,
  trLocal: number,
  outCellLocal: number,
  drLocal: number,
  dcLocal: number,
  nrLocal: number,
  ncLocal: number,
  bestD2Local: number,
  nidxLocal: number
): void {
  // idx0 = tr * NAV_COLS + tc
  p(OP.lGet, trLocal, ...ic(NAV_COLS), OP.iMul, OP.lGet, tcLocal, OP.iAdd, OP.lSet, outCellLocal);
  // if navBlocked[idx0] != 0
  p(OP.lGet, outCellLocal, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.if, VOID);
  p(...ic(9999), OP.lSet, bestD2Local);
  p(...ic(-4), OP.lSet, drLocal);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, drLocal, ...ic(4), OP.iGtS, OP.brIf, 1);
  p(OP.lGet, trLocal, OP.lGet, drLocal, OP.iAdd, OP.lTee, nrLocal, ...ic(0), OP.iGeS, OP.lGet, nrLocal, ...ic(NAV_ROWS), OP.iLtS, OP.iAnd, OP.if, VOID);
  p(...ic(-4), OP.lSet, dcLocal);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, dcLocal, ...ic(4), OP.iGtS, OP.brIf, 1);
  p(OP.lGet, tcLocal, OP.lGet, dcLocal, OP.iAdd, OP.lTee, ncLocal, ...ic(0), OP.iGeS, OP.lGet, ncLocal, ...ic(NAV_COLS), OP.iLtS, OP.iAnd, OP.if, VOID);
  p(OP.lGet, nrLocal, ...ic(NAV_COLS), OP.iMul, OP.lGet, ncLocal, OP.iAdd, OP.lSet, nidxLocal);
  p(OP.lGet, nidxLocal, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz, OP.if, VOID);
  p(
    OP.lGet, dcLocal, OP.lGet, dcLocal, OP.iMul,
    OP.lGet, drLocal, OP.lGet, drLocal, OP.iMul, OP.iAdd,
    OP.lGet, bestD2Local, OP.iLtS, OP.if, VOID
  );
  p(
    OP.lGet, dcLocal, OP.lGet, dcLocal, OP.iMul,
    OP.lGet, drLocal, OP.lGet, drLocal, OP.iMul, OP.iAdd,
    OP.lSet, bestD2Local
  );
  p(OP.lGet, nidxLocal, OP.lSet, outCellLocal);
  p(OP.end);
  p(OP.end);
  p(OP.end);
  p(OP.lGet, dcLocal, ...ic(1), OP.iAdd, OP.lSet, dcLocal, OP.br, 0);
  p(OP.end, OP.end);
  p(OP.end);
  p(OP.lGet, drLocal, ...ic(1), OP.iAdd, OP.lSet, drLocal, OP.br, 0);
  p(OP.end, OP.end);
  p(OP.end);
}

/**
 * Fn 23: computeFlowField(targetX: f32, targetZ: f32) -> i32 (1 if recomputed, 0 if cached)
 * Locals (i32):
 *  2: tc, 3: tr, 4: targetCell, 5: head, 6: tail, 7: curr, 8: cc, 9: cr, 10: ni, 11: niOff
 *  12: openL, 13: openR, 14: openU, 15: openD, 16: idx, 17: idxOff
 * Locals (f32):
 *  18: nextD, 19: bestD, 20: bestFx, 21: bestFz, 22: candD
 */
export function buildComputeFlowFieldBody(fnClamp: number): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  // Check nav grid initialized
  p(
    ...ic(OFF_NAV_META), ...memOp(OP.iLoad, 0), ...ic(NAV_COLS), OP.iNe,
    ...ic(OFF_NAV_META + 4), ...memOp(OP.iLoad, 0), ...ic(NAV_ROWS), OP.iNe,
    OP.iOr, OP.if, VOID, ...ic(0), OP.ret, OP.end
  );

  // tc = clamp(floor((targetX - NAV_MIN_X) * NAV_INV_CELL), 0, NAV_COLS - 1)
  p(OP.lGet, 0, ...fc(NAV_MIN_X), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_COLS - 1), OP.call, fnClamp, OP.lSet, 2);
  p(OP.lGet, 1, ...fc(NAV_MIN_Z), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_ROWS - 1), OP.call, fnClamp, OP.lSet, 3);

  emitNearestOpenCell(p, 2, 3, 4, 5, 6, 7, 8, 9, 10);

  // Cache check: if targetCell == navMeta[2] return 0
  p(OP.lGet, 4, ...ic(OFF_NAV_META + 8), ...memOp(OP.iLoad, 0), OP.iEq, OP.if, VOID, ...ic(0), OP.ret, OP.end);
  p(...ic(OFF_NAV_META + 8), OP.lGet, 4, ...memOp(OP.iStore, 0));

  // Reset navDist[0..NAV_CELLS] = INF_DIST
  p(...ic(0), OP.lSet, 16);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 16, ...ic(NAV_CELLS), OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 16, ...ic(2), OP.iShl, ...fc(INF_DIST), ...memOp(OP.fStore, OFF_NAV_DIST));
  p(OP.lGet, 16, ...ic(1), OP.iAdd, OP.lSet, 16, OP.br, 0);
  p(OP.end, OP.end);

  // Seed BFS queue
  p(OP.lGet, 4, ...ic(2), OP.iShl, ...fc(0.0), ...memOp(OP.fStore, OFF_NAV_DIST));
  p(...ic(0), OP.lGet, 4, ...memOp(OP.iStore, OFF_NAV_QUEUE));
  p(...ic(0), OP.lSet, 5, ...ic(1), OP.lSet, 6);

  // Helper to relax neighbor ni (local 10)
  const emitRelax = () => {
    p(OP.lGet, 10, ...ic(2), OP.iShl, OP.lSet, 11);
    p(
      OP.lGet, 11, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz,
      OP.lGet, 11, ...memOp(OP.fLoad, OFF_NAV_DIST), OP.lGet, 18, OP.fGt,
      OP.iAnd, OP.if, VOID
    );
    p(OP.lGet, 11, OP.lGet, 18, ...memOp(OP.fStore, OFF_NAV_DIST));
    p(OP.lGet, 6, ...ic(2), OP.iShl, OP.lGet, 10, ...memOp(OP.iStore, OFF_NAV_QUEUE));
    p(OP.lGet, 6, ...ic(1), OP.iAdd, OP.lSet, 6);
    p(OP.end);
  };

  // BFS loop
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 5, OP.lGet, 6, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 5, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_NAV_QUEUE), OP.lSet, 7);
  p(OP.lGet, 5, ...ic(1), OP.iAdd, OP.lSet, 5);
  p(OP.lGet, 7, ...ic(2), OP.iShl, ...memOp(OP.fLoad, OFF_NAV_DIST), ...fc(1.0), OP.fAdd, OP.lSet, 18);
  // cc = curr & 63, cr = curr >> 6 (since NAV_COLS == 64!)
  p(OP.lGet, 7, ...ic(63), OP.iAnd, OP.lSet, 8);
  p(OP.lGet, 7, ...ic(6), OP.iShrS, OP.lSet, 9);

  // Left
  p(OP.lGet, 8, ...ic(0), OP.iGtS, OP.if, VOID, OP.lGet, 7, ...ic(1), OP.iSub, OP.lSet, 10);
  emitRelax();
  p(OP.end);
  // Right
  p(OP.lGet, 8, ...ic(NAV_COLS - 1), OP.iLtS, OP.if, VOID, OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 10);
  emitRelax();
  p(OP.end);
  // Up
  p(OP.lGet, 9, ...ic(0), OP.iGtS, OP.if, VOID, OP.lGet, 7, ...ic(NAV_COLS), OP.iSub, OP.lSet, 10);
  emitRelax();
  p(OP.end);
  // Down
  p(OP.lGet, 9, ...ic(NAV_ROWS - 1), OP.iLtS, OP.if, VOID, OP.lGet, 7, ...ic(NAV_COLS), OP.iAdd, OP.lSet, 10);
  emitRelax();
  p(OP.end);

  p(OP.br, 0, OP.end, OP.end);

  // Gradient pass over all 64x96 cells
  const emitCheckCand = (deltaCells: number, fx: number, fz: number) => {
    p(OP.lGet, 16, ...ic(deltaCells), OP.iAdd, ...ic(2), OP.iShl, ...memOp(OP.fLoad, OFF_NAV_DIST), OP.lTee, 22, OP.lGet, 19, OP.fLt, OP.if, VOID);
    p(OP.lGet, 22, OP.lSet, 19, ...fc(fx), OP.lSet, 20, ...fc(fz), OP.lSet, 21);
    p(OP.end);
  };
  const emitCheckDiag = (deltaCells: number, fx: number, fz: number) => {
    p(OP.lGet, 16, ...ic(deltaCells), OP.iAdd, ...ic(2), OP.iShl, OP.lSet, 11);
    p(
      OP.lGet, 11, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz,
      OP.lGet, 11, ...memOp(OP.fLoad, OFF_NAV_DIST), OP.lTee, 22, OP.lGet, 19, OP.fLt,
      OP.iAnd, OP.if, VOID
    );
    p(OP.lGet, 22, OP.lSet, 19, ...fc(fx), OP.lSet, 20, ...fc(fz), OP.lSet, 21);
    p(OP.end);
  };

  p(...ic(0), OP.lSet, 9); // cr = 0
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 9, ...ic(NAV_ROWS), OP.iGeS, OP.brIf, 1);

  p(...ic(0), OP.lSet, 8); // cc = 0
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 8, ...ic(NAV_COLS), OP.iGeS, OP.brIf, 1);

  p(OP.lGet, 9, ...ic(6), OP.iShl, OP.lGet, 8, OP.iAdd, OP.lSet, 16);
  p(OP.lGet, 16, ...ic(2), OP.iShl, OP.lSet, 17);

  p(OP.lGet, 17, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.if, F32, ...fc(INF_DIST), OP.else, OP.lGet, 17, ...memOp(OP.fLoad, OFF_NAV_DIST), OP.end, OP.lSet, 19);
  p(...fc(0.0), OP.lSet, 20, ...fc(0.0), OP.lSet, 21);

  // openL/R/U/D
  p(OP.lGet, 8, ...ic(0), OP.iGtS, OP.if, I32, OP.lGet, 17, ...ic(4), OP.iSub, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz, OP.else, ...ic(0), OP.end, OP.lSet, 12);
  p(OP.lGet, 8, ...ic(NAV_COLS - 1), OP.iLtS, OP.if, I32, OP.lGet, 17, ...ic(4), OP.iAdd, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz, OP.else, ...ic(0), OP.end, OP.lSet, 13);
  p(OP.lGet, 9, ...ic(0), OP.iGtS, OP.if, I32, OP.lGet, 17, ...ic(NAV_COLS * 4), OP.iSub, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz, OP.else, ...ic(0), OP.end, OP.lSet, 14);
  p(OP.lGet, 9, ...ic(NAV_ROWS - 1), OP.iLtS, OP.if, I32, OP.lGet, 17, ...ic(NAV_COLS * 4), OP.iAdd, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz, OP.else, ...ic(0), OP.end, OP.lSet, 15);

  p(OP.lGet, 12, OP.if, VOID); emitCheckCand(-1, -1.0, 0.0); p(OP.end);
  p(OP.lGet, 13, OP.if, VOID); emitCheckCand(1, 1.0, 0.0); p(OP.end);
  p(OP.lGet, 14, OP.if, VOID); emitCheckCand(-NAV_COLS, 0.0, -1.0); p(OP.end);
  p(OP.lGet, 15, OP.if, VOID); emitCheckCand(NAV_COLS, 0.0, 1.0); p(OP.end);

  p(OP.lGet, 12, OP.lGet, 14, OP.iAnd, OP.if, VOID); emitCheckDiag(-NAV_COLS - 1, -INV_SQRT2, -INV_SQRT2); p(OP.end);
  p(OP.lGet, 13, OP.lGet, 14, OP.iAnd, OP.if, VOID); emitCheckDiag(-NAV_COLS + 1, INV_SQRT2, -INV_SQRT2); p(OP.end);
  p(OP.lGet, 12, OP.lGet, 15, OP.iAnd, OP.if, VOID); emitCheckDiag(NAV_COLS - 1, -INV_SQRT2, INV_SQRT2); p(OP.end);
  p(OP.lGet, 13, OP.lGet, 15, OP.iAnd, OP.if, VOID); emitCheckDiag(NAV_COLS + 1, INV_SQRT2, INV_SQRT2); p(OP.end);

  p(OP.lGet, 17, OP.lGet, 20, ...memOp(OP.fStore, OFF_NAV_FLOW_X));
  p(OP.lGet, 17, OP.lGet, 21, ...memOp(OP.fStore, OFF_NAV_FLOW_Z));

  p(OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 9, ...ic(1), OP.iAdd, OP.lSet, 9, OP.br, 0);
  p(OP.end, OP.end);

  p(...ic(1));

  return {
    locals: [
      [16, I32], // 2..17
      [5, F32],  // 18..22
    ],
    body: b,
  };
}

/**
 * Fn 24: findPathWaypoints(startX, startZ, goalX, goalZ) -> i32 (waypoint count in navPathX/Z)
 * Locals (i32):
 *  4: sc, 5: sr, 6: gc, 7: gr, 8: startCell, 9: goalCell, 10: head, 11: tail,
 *  12: curr, 13: cc, 14: cr, 15: ni, 16: niOff, 17: found, 18: len, 19: lo, 20: hi
 * Locals (f32):
 *  21: tx, 22: tz
 */
export function buildFindPathWaypointsBody(fnClamp: number): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  p(
    ...ic(OFF_NAV_META), ...memOp(OP.iLoad, 0), ...ic(NAV_COLS), OP.iNe,
    ...ic(OFF_NAV_META + 4), ...memOp(OP.iLoad, 0), ...ic(NAV_ROWS), OP.iNe,
    OP.iOr, OP.if, VOID, ...ic(0), OP.ret, OP.end
  );

  p(OP.lGet, 0, ...fc(NAV_MIN_X), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_COLS - 1), OP.call, fnClamp, OP.lSet, 4);
  p(OP.lGet, 1, ...fc(NAV_MIN_Z), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_ROWS - 1), OP.call, fnClamp, OP.lSet, 5);
  p(OP.lGet, 2, ...fc(NAV_MIN_X), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_COLS - 1), OP.call, fnClamp, OP.lSet, 6);
  p(OP.lGet, 3, ...fc(NAV_MIN_Z), OP.fSub, ...fc(NAV_INV_CELL), OP.fMul, OP.fFloor, OP.iTruncFS, ...ic(0), ...ic(NAV_ROWS - 1), OP.call, fnClamp, OP.lSet, 7);

  emitNearestOpenCell(p, 4, 5, 8, 10, 11, 12, 13, 14, 15);
  emitNearestOpenCell(p, 6, 7, 9, 10, 11, 12, 13, 14, 15);

  // if startCell == goalCell -> single waypoint
  p(OP.lGet, 8, OP.lGet, 9, OP.iEq, OP.if, VOID);
  p(...ic(OFF_NAV_PATH_X), OP.lGet, 2, ...memOp(OP.fStore, 0));
  p(...ic(OFF_NAV_PATH_Z), OP.lGet, 3, ...memOp(OP.fStore, 0));
  p(...ic(1), OP.ret);
  p(OP.end);

  // Clear navCameFrom = -1
  p(...ic(0), OP.lSet, 10);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 10, ...ic(NAV_CELLS), OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 10, ...ic(2), OP.iShl, ...ic(-1), ...memOp(OP.iStore, OFF_NAV_CAME_FROM));
  p(OP.lGet, 10, ...ic(1), OP.iAdd, OP.lSet, 10, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 8, ...ic(2), OP.iShl, OP.lGet, 8, ...memOp(OP.iStore, OFF_NAV_CAME_FROM));
  p(...ic(0), OP.lGet, 8, ...memOp(OP.iStore, OFF_NAV_QUEUE));
  p(...ic(0), OP.lSet, 10, ...ic(1), OP.lSet, 11, ...ic(0), OP.lSet, 17);

  const emitVisit = () => {
    p(OP.lGet, 15, ...ic(2), OP.iShl, OP.lSet, 16);
    p(
      OP.lGet, 16, ...memOp(OP.iLoad, OFF_NAV_BLOCKED), OP.iEqz,
      OP.lGet, 16, ...memOp(OP.iLoad, OFF_NAV_CAME_FROM), ...ic(-1), OP.iEq,
      OP.iAnd, OP.if, VOID
    );
    p(OP.lGet, 16, OP.lGet, 12, ...memOp(OP.iStore, OFF_NAV_CAME_FROM));
    p(OP.lGet, 11, ...ic(2), OP.iShl, OP.lGet, 15, ...memOp(OP.iStore, OFF_NAV_QUEUE));
    p(OP.lGet, 11, ...ic(1), OP.iAdd, OP.lSet, 11);
    p(OP.end);
  };

  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 10, OP.lGet, 11, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 10, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_NAV_QUEUE), OP.lSet, 12);
  p(OP.lGet, 10, ...ic(1), OP.iAdd, OP.lSet, 10);
  p(OP.lGet, 12, OP.lGet, 9, OP.iEq, OP.if, VOID, ...ic(1), OP.lSet, 17, OP.br, 2, OP.end);

  p(OP.lGet, 12, ...ic(63), OP.iAnd, OP.lSet, 13);
  p(OP.lGet, 12, ...ic(6), OP.iShrS, OP.lSet, 14);

  p(OP.lGet, 13, ...ic(0), OP.iGtS, OP.if, VOID, OP.lGet, 12, ...ic(1), OP.iSub, OP.lSet, 15);
  emitVisit();
  p(OP.end);
  p(OP.lGet, 13, ...ic(NAV_COLS - 1), OP.iLtS, OP.if, VOID, OP.lGet, 12, ...ic(1), OP.iAdd, OP.lSet, 15);
  emitVisit();
  p(OP.end);
  p(OP.lGet, 14, ...ic(0), OP.iGtS, OP.if, VOID, OP.lGet, 12, ...ic(NAV_COLS), OP.iSub, OP.lSet, 15);
  emitVisit();
  p(OP.end);
  p(OP.lGet, 14, ...ic(NAV_ROWS - 1), OP.iLtS, OP.if, VOID, OP.lGet, 12, ...ic(NAV_COLS), OP.iAdd, OP.lSet, 15);
  emitVisit();
  p(OP.end);

  p(OP.br, 0, OP.end, OP.end);

  p(OP.lGet, 17, OP.iEqz, OP.if, VOID, ...ic(0), OP.ret, OP.end);

  // Trace back goal -> start
  p(...ic(0), OP.lSet, 18, OP.lGet, 9, OP.lSet, 12);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 12, OP.lGet, 8, OP.iEq, OP.lGet, 18, ...ic(MAX_NAV_PATH), OP.iGeS, OP.iOr, OP.brIf, 1);
  p(OP.lGet, 12, ...ic(63), OP.iAnd, OP.lSet, 13);
  p(OP.lGet, 12, ...ic(6), OP.iShrS, OP.lSet, 14);
  p(
    OP.lGet, 18, ...ic(2), OP.iShl,
    ...fc(NAV_MIN_X), OP.lGet, 13, OP.fConvertIS, ...fc(0.5), OP.fAdd, ...fc(NAV_CELL_SIZE), OP.fMul, OP.fAdd,
    ...memOp(OP.fStore, OFF_NAV_PATH_X)
  );
  p(
    OP.lGet, 18, ...ic(2), OP.iShl,
    ...fc(NAV_MIN_Z), OP.lGet, 14, OP.fConvertIS, ...fc(0.5), OP.fAdd, ...fc(NAV_CELL_SIZE), OP.fMul, OP.fAdd,
    ...memOp(OP.fStore, OFF_NAV_PATH_Z)
  );
  p(OP.lGet, 18, ...ic(1), OP.iAdd, OP.lSet, 18);
  p(OP.lGet, 12, ...ic(2), OP.iShl, ...memOp(OP.iLoad, OFF_NAV_CAME_FROM), OP.lSet, 12);
  p(OP.br, 0, OP.end, OP.end);

  // Reverse in-place
  p(...ic(0), OP.lSet, 19, OP.lGet, 18, OP.lSet, 20);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 19, ...ic(1), OP.iAdd, OP.lGet, 20, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 20, ...ic(1), OP.iSub, OP.lSet, 20);
  p(OP.lGet, 19, ...ic(2), OP.iShl, ...memOp(OP.fLoad, OFF_NAV_PATH_X), OP.lSet, 21);
  p(OP.lGet, 19, ...ic(2), OP.iShl, ...memOp(OP.fLoad, OFF_NAV_PATH_Z), OP.lSet, 22);
  p(OP.lGet, 19, ...ic(2), OP.iShl, OP.lGet, 20, ...ic(2), OP.iShl, ...memOp(OP.fLoad, OFF_NAV_PATH_X), ...memOp(OP.fStore, OFF_NAV_PATH_X));
  p(OP.lGet, 19, ...ic(2), OP.iShl, OP.lGet, 20, ...ic(2), OP.iShl, ...memOp(OP.fLoad, OFF_NAV_PATH_Z), ...memOp(OP.fStore, OFF_NAV_PATH_Z));
  p(OP.lGet, 20, ...ic(2), OP.iShl, OP.lGet, 21, ...memOp(OP.fStore, OFF_NAV_PATH_X));
  p(OP.lGet, 20, ...ic(2), OP.iShl, OP.lGet, 22, ...memOp(OP.fStore, OFF_NAV_PATH_Z));
  p(OP.lGet, 19, ...ic(1), OP.iAdd, OP.lSet, 19, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 18);

  return {
    locals: [
      [17, I32], // 4..20
      [2, F32],  // 21..22
    ],
    body: b,
  };
}

// --- Pure-TS Fallbacks ---

export interface NavArenaViews {
  navBlocked: Int32Array;
  navDist: Float32Array;
  navFlowX: Float32Array;
  navFlowZ: Float32Array;
  navQueue: Int32Array;
  navCameFrom: Int32Array;
  navPathX: Float32Array;
  navPathZ: Float32Array;
  navMeta: Int32Array;
  navMetaF: Float32Array;
  colCx: Float32Array;
  colCz: Float32Array;
  colHalfW: Float32Array;
  colHalfD: Float32Array;
  colCosY: Float32Array;
  colSinY: Float32Array;
  colAabbHx: Float32Array;
  colAabbHz: Float32Array;
  colRotated: Int32Array;
  colMeta: Int32Array;
}

function findNearestOpenFallback(v: NavArenaViews, tc: number, tr: number): number {
  const idx0 = tr * NAV_COLS + tc;
  if (v.navBlocked[idx0] === 0) return idx0;
  let best = idx0;
  let bestD2 = 9999;
  for (let dr = -4; dr <= 4; dr++) {
    const nr = tr + dr;
    if (nr < 0 || nr >= NAV_ROWS) continue;
    for (let dc = -4; dc <= 4; dc++) {
      const nc = tc + dc;
      if (nc < 0 || nc >= NAV_COLS) continue;
      const ni = nr * NAV_COLS + nc;
      if (v.navBlocked[ni] === 0) {
        const d2 = dc * dc + dr * dr;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = ni;
        }
      }
    }
  }
  return best;
}

export function buildNavGridFallback(
  v: NavArenaViews,
  isInsidePlaza: (x: number, z: number, pad: number) => number,
  blockPlaza: number
): void {
  v.navMeta[0] = NAV_COLS;
  v.navMeta[1] = NAV_ROWS;
  v.navMeta[2] = -1;
  v.navMeta[3] = blockPlaza;
  v.navMetaF[0] = NAV_MIN_X;
  v.navMetaF[1] = NAV_MIN_Z;
  v.navMetaF[2] = NAV_CELL_SIZE;
  v.navMetaF[3] = NAV_INV_CELL;

  for (let r = 0; r < NAV_ROWS; r++) {
    const cz = NAV_MIN_Z + (r + 0.5) * NAV_CELL_SIZE;
    const rowOff = r * NAV_COLS;
    for (let c = 0; c < NAV_COLS; c++) {
      const cx = NAV_MIN_X + (c + 0.5) * NAV_CELL_SIZE;
      const idx = rowOff + c;
      v.navBlocked[idx] = blockPlaza !== 0 && isInsidePlaza(cx, cz, 1.0) !== 0 ? 1 : 0;
      v.navDist[idx] = INF_DIST;
      v.navFlowX[idx] = 0;
      v.navFlowZ[idx] = 0;
    }
  }

  const colCount = Math.min(Math.max(0, v.colMeta[0]), MAX_WASM_COLLIDERS);
  for (let k = 0; k < colCount; k++) {
    const bx = v.colCx[k];
    const bz = v.colCz[k];
    const hw = v.colHalfW[k] + NAV_OBB_PAD;
    const hd = v.colHalfD[k] + NAV_OBB_PAD;
    const ax = v.colAabbHx[k] + NAV_OBB_PAD;
    const az = v.colAabbHz[k] + NAV_OBB_PAD;
    const rot = v.colRotated[k];
    const cosY = v.colCosY[k];
    const sinY = v.colSinY[k];

    const minC = Math.min(NAV_COLS - 1, Math.max(0, Math.floor((bx - ax - NAV_MIN_X) * NAV_INV_CELL)));
    const maxC = Math.min(NAV_COLS - 1, Math.max(0, Math.floor((bx + ax - NAV_MIN_X) * NAV_INV_CELL)));
    const minR = Math.min(NAV_ROWS - 1, Math.max(0, Math.floor((bz - az - NAV_MIN_Z) * NAV_INV_CELL)));
    const maxR = Math.min(NAV_ROWS - 1, Math.max(0, Math.floor((bz + az - NAV_MIN_Z) * NAV_INV_CELL)));

    for (let r = minR; r <= maxR; r++) {
      const dz = NAV_MIN_Z + (r + 0.5) * NAV_CELL_SIZE - bz;
      const rowOff = r * NAV_COLS;
      for (let c = minC; c <= maxC; c++) {
        const dx = NAV_MIN_X + (c + 0.5) * NAV_CELL_SIZE - bx;
        let inside = false;
        if (rot === 0) {
          inside = Math.abs(dx) <= hw && Math.abs(dz) <= hd;
        } else {
          const lx = dx * cosY - dz * sinY;
          const lz = dx * sinY + dz * cosY;
          inside = Math.abs(lx) <= hw && Math.abs(lz) <= hd;
        }
        if (inside) v.navBlocked[rowOff + c] = 1;
      }
    }
  }
}

export function computeFlowFieldFallback(v: NavArenaViews, targetX: number, targetZ: number): number {
  if (v.navMeta[0] !== NAV_COLS || v.navMeta[1] !== NAV_ROWS) return 0;
  const tc = Math.min(NAV_COLS - 1, Math.max(0, Math.floor((targetX - NAV_MIN_X) * NAV_INV_CELL)));
  const tr = Math.min(NAV_ROWS - 1, Math.max(0, Math.floor((targetZ - NAV_MIN_Z) * NAV_INV_CELL)));
  const targetCell = findNearestOpenFallback(v, tc, tr);
  if (targetCell === v.navMeta[2]) return 0;
  v.navMeta[2] = targetCell;

  v.navDist.fill(INF_DIST, 0, NAV_CELLS);
  let head = 0;
  let tail = 0;
  v.navDist[targetCell] = 0;
  v.navQueue[tail++] = targetCell;

  while (head < tail) {
    const curr = v.navQueue[head++];
    const nextD = v.navDist[curr] + 1;
    const cc = curr & 63;
    const cr = curr >> 6;
    if (cc > 0) {
      const ni = curr - 1;
      if (v.navBlocked[ni] === 0 && v.navDist[ni] > nextD) {
        v.navDist[ni] = nextD;
        v.navQueue[tail++] = ni;
      }
    }
    if (cc + 1 < NAV_COLS) {
      const ni = curr + 1;
      if (v.navBlocked[ni] === 0 && v.navDist[ni] > nextD) {
        v.navDist[ni] = nextD;
        v.navQueue[tail++] = ni;
      }
    }
    if (cr > 0) {
      const ni = curr - NAV_COLS;
      if (v.navBlocked[ni] === 0 && v.navDist[ni] > nextD) {
        v.navDist[ni] = nextD;
        v.navQueue[tail++] = ni;
      }
    }
    if (cr + 1 < NAV_ROWS) {
      const ni = curr + NAV_COLS;
      if (v.navBlocked[ni] === 0 && v.navDist[ni] > nextD) {
        v.navDist[ni] = nextD;
        v.navQueue[tail++] = ni;
      }
    }
  }

  for (let r = 0; r < NAV_ROWS; r++) {
    for (let c = 0; c < NAV_COLS; c++) {
      const idx = (r << 6) + c;
      let bestD = v.navBlocked[idx] !== 0 ? INF_DIST : v.navDist[idx];
      let fx = 0;
      let fz = 0;
      const openL = c > 0 && v.navBlocked[idx - 1] === 0;
      const openR = c + 1 < NAV_COLS && v.navBlocked[idx + 1] === 0;
      const openU = r > 0 && v.navBlocked[idx - NAV_COLS] === 0;
      const openD = r + 1 < NAV_ROWS && v.navBlocked[idx + NAV_COLS] === 0;
      if (openL && v.navDist[idx - 1] < bestD) { bestD = v.navDist[idx - 1]; fx = -1; fz = 0; }
      if (openR && v.navDist[idx + 1] < bestD) { bestD = v.navDist[idx + 1]; fx = 1; fz = 0; }
      if (openU && v.navDist[idx - NAV_COLS] < bestD) { bestD = v.navDist[idx - NAV_COLS]; fx = 0; fz = -1; }
      if (openD && v.navDist[idx + NAV_COLS] < bestD) { bestD = v.navDist[idx + NAV_COLS]; fx = 0; fz = 1; }
      if (openL && openU) {
        const ni = idx - NAV_COLS - 1;
        if (v.navBlocked[ni] === 0 && v.navDist[ni] < bestD) { bestD = v.navDist[ni]; fx = -INV_SQRT2; fz = -INV_SQRT2; }
      }
      if (openR && openU) {
        const ni = idx - NAV_COLS + 1;
        if (v.navBlocked[ni] === 0 && v.navDist[ni] < bestD) { bestD = v.navDist[ni]; fx = INV_SQRT2; fz = -INV_SQRT2; }
      }
      if (openL && openD) {
        const ni = idx + NAV_COLS - 1;
        if (v.navBlocked[ni] === 0 && v.navDist[ni] < bestD) { bestD = v.navDist[ni]; fx = -INV_SQRT2; fz = INV_SQRT2; }
      }
      if (openR && openD) {
        const ni = idx + NAV_COLS + 1;
        if (v.navBlocked[ni] === 0 && v.navDist[ni] < bestD) { fx = INV_SQRT2; fz = INV_SQRT2; }
      }
      v.navFlowX[idx] = fx;
      v.navFlowZ[idx] = fz;
    }
  }
  return 1;
}

export function findPathWaypointsFallback(
  v: NavArenaViews,
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number
): number {
  if (v.navMeta[0] !== NAV_COLS || v.navMeta[1] !== NAV_ROWS) return 0;
  const sc = Math.min(NAV_COLS - 1, Math.max(0, Math.floor((startX - NAV_MIN_X) * NAV_INV_CELL)));
  const sr = Math.min(NAV_ROWS - 1, Math.max(0, Math.floor((startZ - NAV_MIN_Z) * NAV_INV_CELL)));
  const gc = Math.min(NAV_COLS - 1, Math.max(0, Math.floor((goalX - NAV_MIN_X) * NAV_INV_CELL)));
  const gr = Math.min(NAV_ROWS - 1, Math.max(0, Math.floor((goalZ - NAV_MIN_Z) * NAV_INV_CELL)));
  const startCell = findNearestOpenFallback(v, sc, sr);
  const goalCell = findNearestOpenFallback(v, gc, gr);
  if (startCell === goalCell) {
    v.navPathX[0] = goalX;
    v.navPathZ[0] = goalZ;
    return 1;
  }

  v.navCameFrom.fill(-1, 0, NAV_CELLS);
  let head = 0;
  let tail = 0;
  v.navCameFrom[startCell] = startCell;
  v.navQueue[tail++] = startCell;
  let found = false;

  while (head < tail) {
    const curr = v.navQueue[head++];
    if (curr === goalCell) {
      found = true;
      break;
    }
    const cc = curr & 63;
    const cr = curr >> 6;
    const tryVisit = (ni: number) => {
      if (v.navBlocked[ni] === 0 && v.navCameFrom[ni] === -1) {
        v.navCameFrom[ni] = curr;
        v.navQueue[tail++] = ni;
      }
    };
    if (cc > 0) tryVisit(curr - 1);
    if (cc + 1 < NAV_COLS) tryVisit(curr + 1);
    if (cr > 0) tryVisit(curr - NAV_COLS);
    if (cr + 1 < NAV_ROWS) tryVisit(curr + NAV_COLS);
  }
  if (!found) return 0;

  let len = 0;
  let cur = goalCell;
  while (cur !== startCell && len < MAX_NAV_PATH) {
    v.navPathX[len] = NAV_MIN_X + ((cur & 63) + 0.5) * NAV_CELL_SIZE;
    v.navPathZ[len] = NAV_MIN_Z + ((cur >> 6) + 0.5) * NAV_CELL_SIZE;
    len++;
    cur = v.navCameFrom[cur];
  }
  for (let lo = 0, hi = len - 1; lo < hi; lo++, hi--) {
    const tx = v.navPathX[lo];
    const tz = v.navPathZ[lo];
    v.navPathX[lo] = v.navPathX[hi];
    v.navPathZ[lo] = v.navPathZ[hi];
    v.navPathX[hi] = tx;
    v.navPathZ[hi] = tz;
  }
  return len;
}
