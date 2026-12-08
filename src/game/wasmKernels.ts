import { getGroundElevation } from './constants';

/**
 * Rust-sourced WebAssembly Linear-Memory Compute Kernels (`rust-kernels/src/lib.rs`).
 *
 * Uses a fixed 2-page (131,072 byte) shared `WebAssembly.Memory` Structure-of-Arrays (SoA)
 * arena so typed-array views never detach and hot 60 Hz physics, spatial-hash separation,
 * and instanced 4x4 matrix composition run in bulk without per-object JS overhead.
 * Falls back transparently to identical pure-TypeScript kernels if WebAssembly is blocked.
 */

export const MAX_WASM_ZOMBIES = 512;
export const MAX_WASM_CELLS = 4096;
export const MAX_WASM_PARTICLES = 256;
export const MAX_WASM_FOUNTAIN_MATS = 64;

// Byte offsets matching `KernelArena` in `rust-kernels/src/lib.rs` 1:1
const OFF_Z_X = 0x0000;
const OFF_Z_Z = 0x0800;
const OFF_Z_RAD = 0x1000;
const OFF_Z_ID = 0x1800;
const OFF_Z_NEXT = 0x2000;
const OFF_CELL_HEAD = 0x2800;

const OFF_P_ACTIVE = 0x6800;
const OFF_P_LIFE = 0x6c00;
const OFF_P_MAX_LIFE = 0x7000;
const OFF_P_X = 0x7400;
const OFF_P_Y = 0x7800;
const OFF_P_Z = 0x7c00;
const OFF_P_VX = 0x8000;
const OFF_P_VY = 0x8400;
const OFF_P_VZ = 0x8800;
const OFF_P_SCALE = 0x8c00;
const OFF_P_RX = 0x9000;
const OFF_P_RY = 0x9400;
const OFF_P_MAT = 0x9800;
const OFF_F_MAT = 0xd800;

const WASM_PAGES = 2; // 131,072 bytes (arena ends at 0xE800 = 59,392 bytes)

const I32 = 0x7f;
const F32 = 0x7d;
const VOID = 0x40;

const OP = {
  block: 0x02,
  loop: 0x03,
  if: 0x04,
  else: 0x05,
  end: 0x0b,
  br: 0x0c,
  brIf: 0x0d,
  ret: 0x0f,
  call: 0x10,
  select: 0x1b,
  lGet: 0x20,
  lSet: 0x21,
  lTee: 0x22,
  iLoad: 0x28,
  fLoad: 0x2a,
  iStore: 0x36,
  fStore: 0x38,
  iConst: 0x41,
  fConst: 0x43,
  iEqz: 0x45,
  iEq: 0x46,
  iNe: 0x47,
  iLtS: 0x48,
  iGtS: 0x4a,
  iLeS: 0x4c,
  iGeS: 0x4e,
  fLt: 0x5d,
  fGt: 0x5e,
  fLe: 0x5f,
  fGe: 0x60,
  iAdd: 0x6a,
  iSub: 0x6b,
  iMul: 0x6c,
  iRemS: 0x6f,
  iAnd: 0x71,
  iShl: 0x74,
  fNeg: 0x8c,
  fFloor: 0x8e,
  fNearest: 0x90,
  fSqrt: 0x91,
  fAdd: 0x92,
  fSub: 0x93,
  fMul: 0x94,
  fDiv: 0x95,
  fMax: 0x97,
  iTruncFS: 0xa8,
  fConvertIS: 0xb2,
} as const;

function uleb(v: number, out: number[]): void {
  let n = v >>> 0;
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
}

function sleb(v: number, out: number[]): void {
  let n = v | 0;
  let more = true;
  while (more) {
    let b = n & 0x7f;
    n >>= 7;
    if ((n === 0 && (b & 0x40) === 0) || (n === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
}

const f32ScratchBuf = new ArrayBuffer(4);
const f32ScratchView = new DataView(f32ScratchBuf);

function f32Bytes(v: number): number[] {
  f32ScratchView.setFloat32(0, v, true);
  return [
    f32ScratchView.getUint8(0),
    f32ScratchView.getUint8(1),
    f32ScratchView.getUint8(2),
    f32ScratchView.getUint8(3),
  ];
}

function ic(v: number): number[] {
  const out = [OP.iConst];
  sleb(v, out);
  return out;
}

function fc(v: number): number[] {
  return [OP.fConst, ...f32Bytes(v)];
}

function memOp(op: number, offset: number): number[] {
  const out = [op, 0x02];
  uleb(offset, out);
  return out;
}

function encodeSection(id: number, payload: number[]): number[] {
  const out = [id];
  uleb(payload.length, out);
  for (let i = 0; i < payload.length; i++) out.push(payload[i]);
  return out;
}

function encodeStr(s: string): number[] {
  const out: number[] = [];
  uleb(s.length, out);
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  return out;
}

function encodeFuncBody(localDecls: Array<[number, number]>, code: number[]): number[] {
  const body: number[] = [];
  uleb(localDecls.length, body);
  for (let i = 0; i < localDecls.length; i++) {
    uleb(localDecls[i][0], body);
    body.push(localDecls[i][1]);
  }
  for (let i = 0; i < code.length; i++) body.push(code[i]);
  body.push(OP.end);
  const out: number[] = [];
  uleb(body.length, out);
  for (let i = 0; i < body.length; i++) out.push(body[i]);
  return out;
}

/**
 * Builds the validated WebAssembly v1 compute module matching `rust-kernels/src/lib.rs`.
 * Function indices:
 *   0: clampI32(v: i32, lo: i32, hi: i32) -> i32        [internal]
 *   1: trigCore(x: f32, qOff: i32) -> f32               [internal]
 *   2: writeMat4XYZ(baseByte, px, py, pz, rx, ry, rz, s) [internal]
 *   3: distSq2D(dx: f32, dz: f32) -> f32                [exported]
 *   4: groundElevation(x: f32, z: f32) -> f32           [exported]
 *   5: stepZombieSeparation(count, cellSize, minX, minZ, cols, rows) [exported]
 *   6: stepParticles(capacity: i32, dt: f32) -> i32     [exported]
 *   7: stepFountainDrops(count: i32, elapsed: f32)      [exported]
 *   8: stepFountainShards(maxCount, activeCount, elapsed, tier) [exported]
 */
function buildComputeWasmBytes(): Uint8Array<ArrayBuffer> {
  const FN_CLAMP = 0;
  const FN_TRIG = 1;
  const FN_MAT4 = 2;

  // Type section
  const types: Array<[number[], number[]]> = [
    [[I32, I32, I32], [I32]], // 0: clampI32
    [[F32, I32], [F32]], // 1: trigCore
    [[I32, F32, F32, F32, F32, F32, F32, F32], []], // 2: writeMat4XYZ
    [[F32, F32], [F32]], // 3: distSq2D & groundElevation
    [[I32, F32, F32, F32, I32, I32], []], // 4: stepZombieSeparation
    [[I32, F32], [I32]], // 5: stepParticles
    [[I32, F32], []], // 6: stepFountainDrops
    [[I32, I32, F32, I32], []], // 7: stepFountainShards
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
  const funcTypeIndices = [0, 1, 2, 3, 3, 4, 5, 6, 7];
  const funcPayload: number[] = [];
  uleb(funcTypeIndices.length, funcPayload);
  for (let i = 0; i < funcTypeIndices.length; i++) uleb(funcTypeIndices[i], funcPayload);

  // Memory section (2 pages fixed)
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
  // locals: 2=n(f32), 3=r(f32), 4=r2(f32), 5=q(i32), 6=val(f32)
  const bodyTrig = encodeFuncBody(
    [[3, F32], [1, I32], [1, F32]],
    [
      // n = nearest(x * INV_PI_2)
      OP.lGet, 0, ...fc(0.63661977), OP.fMul, OP.fNearest, OP.lSet, 2,
      // r = (x - n * PI_2_HI) - n * PI_2_LO
      OP.lGet, 0, OP.lGet, 2, ...fc(1.5707964), OP.fMul, OP.fSub,
      OP.lGet, 2, ...fc(-4.371139e-8), OP.fMul, OP.fSub,
      OP.lSet, 3,
      // r2 = r * r
      OP.lGet, 3, OP.lGet, 3, OP.fMul, OP.lSet, 4,
      // q = (trunc(n) + qOff) & 3
      OP.lGet, 2, OP.iTruncFS, OP.lGet, 1, OP.iAdd, ...ic(3), OP.iAnd, OP.lTee, 5,
      // if (q & 1) == 0 -> sin poly else cos poly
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
      // if (q & 2) != 0 -> -val else val
      OP.lGet, 5, ...ic(2), OP.iAnd, OP.if, F32,
      OP.lGet, 6, OP.fNeg,
      OP.else,
      OP.lGet, 6,
      OP.end,
    ]
  );

  // Func 2: writeMat4XYZ(baseByte=0, px=1, py=2, pz=3, rx=4, ry=5, rz=6, s=7)
  // locals: 8=b, 9=a, 10=d, 11=c, 12=f, 13=e, 14=ae, 15=af, 16=be, 17=bf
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
    OP.lGet, 9, OP.lGet, 13, OP.fMul, OP.lSet, 14, // ae
    OP.lGet, 9, OP.lGet, 12, OP.fMul, OP.lSet, 15, // af
    OP.lGet, 8, OP.lGet, 13, OP.fMul, OP.lSet, 16, // be
    OP.lGet, 8, OP.lGet, 12, OP.fMul, OP.lSet, 17, // bf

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

  // Func 3: distSq2D(dx=0, dz=1) -> f32
  const bodyDistSq = encodeFuncBody([], [
    OP.lGet, 0, OP.lGet, 0, OP.fMul,
    OP.lGet, 1, OP.lGet, 1, OP.fMul,
    OP.fAdd,
  ]);

  // Func 4: groundElevation(x=0, z=1) -> f32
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
    // Plaza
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

  // Func 5: stepZombieSeparation(count=0, cellSize=1, minX=2, minZ=3, cols=4, rows=5)
  // locals: i32: 6=n, 7=totalCells, 8=i, 9=cell, 10=c, 11=r, 12=minC, 13=maxC, 14=minR, 15=maxR, 16=zid, 17=j, 18=iOff, 19=jOff
  //         f32: 20=invCell, 21=zx, 22=zz, 23=zr, 24=q, 25=dx, 26=dz, 27=minSep, 28=dSq, 29=d, 30=overlap, 31=ox, 32=oz
  const bodyZombieSep = encodeFuncBody([[14, I32], [13, F32]], [
    // n = clamp(count, 0, MAX_WASM_ZOMBIES)
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_ZOMBIES), OP.call, FN_CLAMP, OP.lTee, 6,
    ...ic(1), OP.iLeS, OP.if, VOID, OP.ret, OP.end,
    OP.lGet, 1, ...fc(0), OP.fLe, OP.if, VOID, OP.ret, OP.end,
    OP.lGet, 4, ...ic(0), OP.iLeS, OP.if, VOID, OP.ret, OP.end,
    OP.lGet, 5, ...ic(0), OP.iLeS, OP.if, VOID, OP.ret, OP.end,

    // totalCells = clamp(cols * rows, 1, MAX_WASM_CELLS), invCell = 1 / cellSize
    OP.lGet, 4, OP.lGet, 5, OP.iMul, ...ic(1), ...ic(MAX_WASM_CELLS), OP.call, FN_CLAMP, OP.lSet, 7,
    ...fc(1), OP.lGet, 1, OP.fDiv, OP.lSet, 20,

    // Clear cellHead[0..totalCells)
    ...ic(0), OP.lSet, 8,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 8, OP.lGet, 7, OP.iGeS, OP.brIf, 1,
    OP.lGet, 8, ...ic(2), OP.iShl, ...ic(-1), ...memOp(OP.iStore, OFF_CELL_HEAD),
    OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8,
    OP.br, 0,
    OP.end, OP.end,

    // Insert zombies into spatial hash
    ...ic(0), OP.lSet, 8,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 8, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
    OP.lGet, 8, ...ic(2), OP.iShl, OP.lSet, 18, // iOff = i*4
    // c = clamp(trunc(floor((zX[i] - minX) * invCell)), 0, cols - 1)
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_X), OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 4, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 10,
    // r = clamp(trunc(floor((zZ[i] - minZ) * invCell)), 0, rows - 1)
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_Z), OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 5, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 11,
    // cell = r * cols + c
    OP.lGet, 11, OP.lGet, 4, OP.iMul, OP.lGet, 10, OP.iAdd, OP.lTee, 9,
    OP.lGet, 7, OP.iLtS, OP.if, VOID,
    // zNext[i] = cellHead[cell]; cellHead[cell] = i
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

    // Query & pairwise push apart
    ...ic(0), OP.lSet, 8,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 8, OP.lGet, 6, OP.iGeS, OP.brIf, 1,
    OP.lGet, 8, ...ic(2), OP.iShl, OP.lTee, 18,
    ...memOp(OP.fLoad, OFF_Z_X), OP.lSet, 21, // zx
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_Z), OP.lSet, 22, // zz
    OP.lGet, 18, ...memOp(OP.fLoad, OFF_Z_RAD), OP.lTee, 23, // zr
    ...fc(2.0), OP.fAdd, OP.lSet, 24, // q = zr + 2.0
    OP.lGet, 18, ...memOp(OP.iLoad, OFF_Z_ID), OP.lSet, 16, // zid

    OP.lGet, 21, OP.lGet, 24, OP.fSub, OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 4, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 12, // minC
    OP.lGet, 21, OP.lGet, 24, OP.fAdd, OP.lGet, 2, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 4, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 13, // maxC
    OP.lGet, 22, OP.lGet, 24, OP.fSub, OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 5, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 14, // minR
    OP.lGet, 22, OP.lGet, 24, OP.fAdd, OP.lGet, 3, OP.fSub, OP.lGet, 20, OP.fMul, OP.fFloor, OP.iTruncFS,
    ...ic(0), OP.lGet, 5, ...ic(1), OP.iSub, OP.call, FN_CLAMP, OP.lSet, 15, // maxR

    OP.lGet, 14, OP.lSet, 11, // r = minR
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 11, OP.lGet, 15, OP.iGtS, OP.brIf, 1,
    OP.lGet, 12, OP.lSet, 10, // c = minC
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 10, OP.lGet, 13, OP.iGtS, OP.brIf, 1,
    // j = cellHead[(r * cols + c) * 4]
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
    // overlap = ((minSep - d) * 0.4) / d
    OP.lGet, 27, OP.lGet, 29, OP.fSub, ...fc(0.4), OP.fMul, OP.lGet, 29, OP.fDiv, OP.lTee, 30,
    OP.lGet, 25, OP.fMul, OP.lSet, 31, // ox
    OP.lGet, 26, OP.lGet, 30, OP.fMul, OP.lSet, 32, // oz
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

  // Func 6: stepParticles(capacity=0, dt=1) -> i32 remaining
  // locals: i32: 2=cap, 3=rem, 4=i, 5=iOff, 6=k, 7=mBase
  //         f32: 8=life, 9=vy, 10=px, 11=py, 12=pz, 13=rx, 14=ry, 15=t
  const bodyParticles = encodeFuncBody([[6, I32], [8, F32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_PARTICLES), OP.call, FN_CLAMP, OP.lSet, 2,
    ...ic(0), OP.lSet, 3,
    ...ic(0), OP.lSet, 4,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 4, OP.lGet, 2, OP.iGeS, OP.brIf, 1,
    OP.lGet, 4, ...ic(2), OP.iShl, OP.lTee, 5,
    ...memOp(OP.iLoad, OFF_P_ACTIVE), OP.if, VOID,
    // mBase = OFF_P_MAT + (i << 6)
    ...ic(OFF_P_MAT), OP.lGet, 4, ...ic(6), OP.iShl, OP.iAdd, OP.lSet, 7,
    // life = pLife[i] - dt
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_LIFE), OP.lGet, 1, OP.fSub, OP.lTee, 8,
    ...fc(0), OP.fLe, OP.if, VOID,
    // Expired -> deactivate and zero out matrix with translation (0, -50, 0)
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
    // vy = pVy[i] - 18 * dt
    OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_VY), ...fc(18), OP.lGet, 1, OP.fMul, OP.fSub, OP.lSet, 9,
    OP.lGet, 5, OP.lGet, 9, ...memOp(OP.fStore, OFF_P_VY),
    // px, py, pz, rx, ry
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

    // t = life / pMaxLife[i]
    OP.lGet, 8, OP.lGet, 5, ...memOp(OP.fLoad, OFF_P_MAX_LIFE), OP.fDiv, OP.lSet, 15,
    // writeMat4XYZ(mBase, px, py, pz, rx, ry, 0, pScale[i] * t)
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

  // Func 7: stepFountainDrops(count=0, elapsed=1)
  // locals: i32: 2=n, 3=i, 4=isSplash
  //         f32: 5=invN, 6=fi, 7=raw, 8=cyc, 9=phase, 10=angle, 11=rad, 12=sinP, 13=py, 14=s
  const bodyDrops = encodeFuncBody([[3, I32], [10, F32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_FOUNTAIN_MATS), OP.call, FN_CLAMP, OP.lTee, 2,
    OP.iEqz, OP.if, VOID, OP.ret, OP.end,
    ...fc(1), OP.lGet, 2, OP.fConvertIS, OP.fDiv, OP.lSet, 5, // invN
    ...ic(0), OP.lSet, 3,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 3, OP.lGet, 2, OP.iGeS, OP.brIf, 1,
    OP.lGet, 3, OP.fConvertIS, OP.lSet, 6, // fi
    // isSplash = (i % 3) == 2
    OP.lGet, 3, ...ic(3), OP.iRemS, ...ic(2), OP.iEq, OP.lTee, 4,
    OP.if, VOID,
    // Stream B: Lower-basin jet-impact splash rebound beads (r=3.72..4.44, y=1.23 -> 1.79 -> 1.23)
    // raw = elapsed * 1.65 + fi * invN * 5.0
    OP.lGet, 1, ...fc(1.65), OP.fMul, OP.lGet, 6, OP.lGet, 5, OP.fMul, ...fc(5.0), OP.fMul, OP.fAdd, OP.lTee, 7,
    OP.fFloor, OP.lSet, 8, // cyc
    OP.lGet, 7, OP.lGet, 8, OP.fSub, OP.lSet, 9, // phase = raw - cyc
    // angle = fi * (TAU / 36.0) + cyc * 1.0471975
    OP.lGet, 6, ...fc((Math.PI * 2) / 36), OP.fMul, OP.lGet, 8, ...fc(Math.PI / 3), OP.fMul, OP.fAdd, OP.lSet, 10,
    // rad = 3.72 + phase * 0.72
    ...fc(3.72), OP.lGet, 9, ...fc(0.72), OP.fMul, OP.fAdd, OP.lSet, 11,
    // py = 1.23 + phase * (1.0 - phase) * 2.25
    ...fc(1.23), OP.lGet, 9, ...fc(1.0), OP.lGet, 9, OP.fSub, OP.fMul, ...fc(2.25), OP.fMul, OP.fAdd, OP.lSet, 13,
    // sinP = sin(phase * PI); s = 0.20 + sinP * 0.82
    OP.lGet, 9, ...fc(Math.PI), OP.fMul, ...ic(0), OP.call, FN_TRIG, OP.lTee, 12,
    ...fc(0.82), OP.fMul, ...fc(0.20), OP.fAdd, OP.lSet, 14,
    OP.else,
    // Stream A: Central plume crown droplets arcing down to upper tier bowl (r=0.20..1.92, y=4.35 -> 4.94 -> 2.40)
    // raw = elapsed * 0.92 + fi * invN * 3.0
    OP.lGet, 1, ...fc(0.92), OP.fMul, OP.lGet, 6, OP.lGet, 5, OP.fMul, ...fc(3.0), OP.fMul, OP.fAdd, OP.lTee, 7,
    OP.fFloor, OP.lSet, 8, // cyc
    OP.lGet, 7, OP.lGet, 8, OP.fSub, OP.lSet, 9, // phase = raw - cyc
    // angle = fi * 2.399963 + elapsed * 0.28 + cyc * 1.1
    OP.lGet, 6, ...fc(2.399963), OP.fMul, OP.lGet, 1, ...fc(0.28), OP.fMul, OP.fAdd, OP.lGet, 8, ...fc(1.1), OP.fMul, OP.fAdd, OP.lSet, 10,
    // rad = 0.20 + phase * 1.72
    ...fc(0.20), OP.lGet, 9, ...fc(1.72), OP.fMul, OP.fAdd, OP.lSet, 11,
    // py = max(2.38, 4.35 + phase * (3.65 - 5.60 * phase))
    ...fc(4.35), OP.lGet, 9, ...fc(3.65), OP.lGet, 9, ...fc(5.60), OP.fMul, OP.fSub, OP.fMul, OP.fAdd,
    ...fc(2.38), OP.fMax, OP.lSet, 13,
    // sinP = sin(phase * PI); s = 0.22 + sinP * 0.90
    OP.lGet, 9, ...fc(Math.PI), OP.fMul, ...ic(0), OP.call, FN_TRIG, OP.lTee, 12,
    ...fc(0.90), OP.fMul, ...fc(0.22), OP.fAdd, OP.lSet, 14,
    OP.end,
    // writeMat4XYZ(OFF_F_MAT + (i << 6), cos(angle)*rad, py, sin(angle)*rad, elapsed*2 + fi, -angle, 0, s)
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

  // Func 8: stepFountainShards(maxCount=0, activeCount=1, elapsed=2, tier=3)
  // locals: i32: 4=n, 5=active, 6=i, 7=mBase, 8=k
  //         f32: 9=denom, 10=tierF, 11=fi, 12=ang, 13=odd, 14=orbitRad, 15=bobY
  const bodyShards = encodeFuncBody([[5, I32], [7, F32]], [
    OP.lGet, 0, ...ic(0), ...ic(MAX_WASM_FOUNTAIN_MATS), OP.call, FN_CLAMP, OP.lSet, 4,
    OP.lGet, 1, ...ic(0), OP.lGet, 4, OP.call, FN_CLAMP, OP.lSet, 5,
    // denom = active > 1 ? f32(active) : 1.0
    OP.lGet, 5, OP.fConvertIS, ...fc(1), OP.lGet, 5, ...ic(1), OP.iGtS, OP.select, OP.lSet, 9,
    OP.lGet, 3, OP.fConvertIS, OP.lSet, 10, // tierF
    ...ic(0), OP.lSet, 6,
    OP.block, VOID, OP.loop, VOID,
    OP.lGet, 6, OP.lGet, 4, OP.iGeS, OP.brIf, 1,
    ...ic(OFF_F_MAT), OP.lGet, 6, ...ic(6), OP.iShl, OP.iAdd, OP.lSet, 7,
    OP.lGet, 6, OP.lGet, 5, OP.iLtS, OP.if, VOID,
    OP.lGet, 6, OP.fConvertIS, OP.lSet, 11, // fi
    // ang = (fi / denom) * TAU + elapsed * (0.45 + tierF * 0.08)
    OP.lGet, 11, OP.lGet, 9, OP.fDiv, ...fc(Math.PI * 2), OP.fMul,
    OP.lGet, 2, ...fc(0.45), OP.lGet, 10, ...fc(0.08), OP.fMul, OP.fAdd, OP.fMul, OP.fAdd, OP.lSet, 12,
    OP.lGet, 6, ...ic(1), OP.iAnd, OP.fConvertIS, OP.lSet, 13, // odd
    ...fc(6.4), OP.lGet, 13, ...fc(1.8), OP.fMul, OP.fAdd, OP.lSet, 14, // orbitRad
    // bobY = 2.6 + odd * 0.75 + sin(elapsed * 2.4 + fi) * 0.35
    ...fc(2.6), OP.lGet, 13, ...fc(0.75), OP.fMul, OP.fAdd,
    OP.lGet, 2, ...fc(2.4), OP.fMul, OP.lGet, 11, OP.fAdd, ...ic(0), OP.call, FN_TRIG, ...fc(0.35), OP.fMul, OP.fAdd, OP.lSet, 15,
    // writeMat4XYZ(mBase, cos(ang)*orbitRad, bobY, sin(ang)*orbitRad, elapsed*1.4, -ang, elapsed*0.9, 0.75 + tierF*0.08)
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
  ];
  const codePayload: number[] = [];
  uleb(bodies.length, codePayload);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = 0; j < bodies[i].length; j++) codePayload.push(bodies[i][j]);
  }

  const raw = [
    0x00, 0x61, 0x73, 0x6d, // magic "\0asm"
    0x01, 0x00, 0x00, 0x00, // version 1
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

  if (isWasmActive && wasmExports) {
    return {
      isWasmActive: true,
      maxZombies: MAX_WASM_ZOMBIES,
      maxParticles: MAX_WASM_PARTICLES,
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
    };
  }

  return {
    isWasmActive: false,
    maxZombies: MAX_WASM_ZOMBIES,
    maxParticles: MAX_WASM_PARTICLES,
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
  };
}

export const wasmKernels: WasmComputeKernels = createComputeKernels();
export const fastDistSq2D = (dx: number, dz: number): number => wasmKernels.distSq2D(dx, dz);
