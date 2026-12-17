/**
 * Shared 8-page (524,288 byte) WebAssembly Linear Memory layout and WASM v1 encoder helpers.
 * Byte offsets match `KernelArena` in `rust-kernels/src/lib.rs` 1:1.
 */

export const MAX_WASM_ZOMBIES = 512;
export const MAX_WASM_CELLS = 4096;
export const MAX_WASM_PARTICLES = 256;
export const MAX_WASM_FOUNTAIN_MATS = 64;

export const MAX_WASM_COLLIDERS = 512;
export const MAX_WASM_COL_CELLS = 1024;
export const MAX_WASM_COL_ENTRIES = 4096;

export const NAV_COLS = 64;
export const NAV_ROWS = 96;
export const NAV_CELLS = NAV_COLS * NAV_ROWS; // 6144
export const MAX_NAV_PATH = 256;

export const MAX_WAVE_SPECS = 128;
export const MAX_AMB_POINTS = 256;
export const MAX_STREET_SEGS = 64;

export const MAX_WASM_PROJS = 128;
export const MAX_WASM_ORBS = 256;
export const MAX_WASM_BILE_POOLS = 32;
export const MAX_WASM_PICKUPS = 32;

export const WASM_PAGES = 8; // 524,288 bytes (0x80000)

// --- Legacy Kernels (0x00000 .. 0x0E800) ---
export const OFF_Z_X = 0x00000;
export const OFF_Z_Z = 0x00800;
export const OFF_Z_RAD = 0x01000;
export const OFF_Z_ID = 0x01800;
export const OFF_Z_NEXT = 0x02000;
export const OFF_CELL_HEAD = 0x02800;

export const OFF_P_ACTIVE = 0x06800;
export const OFF_P_LIFE = 0x06c00;
export const OFF_P_MAX_LIFE = 0x07000;
export const OFF_P_X = 0x07400;
export const OFF_P_Y = 0x07800;
export const OFF_P_Z = 0x07c00;
export const OFF_P_VX = 0x08000;
export const OFF_P_VY = 0x08400;
export const OFF_P_VZ = 0x08800;
export const OFF_P_SCALE = 0x08c00;
export const OFF_P_RX = 0x09000;
export const OFF_P_RY = 0x09400;
export const OFF_P_MAT = 0x09800;
export const OFF_F_MAT = 0x0d800;

// --- System 1: Monster AI SoA (0x10000 .. 0x1D000) ---
export const OFF_Z_KIND = 0x10000;
export const OFF_Z_STATE = 0x10800;
export const OFF_Z_FLAGS = 0x11000;
export const OFF_Z_SPEED = 0x11800;
export const OFF_Z_HP = 0x12000;
export const OFF_Z_MAX_HP = 0x12800;
export const OFF_Z_DAMAGE = 0x13000;
export const OFF_Z_ATTACK_CD = 0x13800;
export const OFF_Z_WINDUP_TIMER = 0x14000;
export const OFF_Z_RECOVERY_TIMER = 0x14800;
export const OFF_Z_STAGGER_TIMER = 0x15000;
export const OFF_Z_WAIL_BUFF_TIMER = 0x15800;
export const OFF_Z_WANDER_TIMER = 0x16000;
export const OFF_Z_WANDER_ANGLE = 0x16800;
export const OFF_Z_FLANK_SIGN = 0x17000;
export const OFF_Z_FLANK_SWITCH = 0x17800;
export const OFF_Z_LUNGE_X = 0x18000;
export const OFF_Z_LUNGE_Z = 0x18800;
export const OFF_Z_ROT_Y = 0x19000;
export const OFF_Z_MOVE_SPD = 0x19800;
export const OFF_Z_ACTION_OUT = 0x1a000;
export const OFF_Z_TELEGRAPH_SCALE = 0x1a800;
export const OFF_Z_STAGGER = 0x1b000;
export const OFF_Z_MAX_STAGGER = 0x1b800;
export const OFF_AI_SCRATCH = 0x1c000;

// --- System 2: Static OBB Collision Grid (0x1D000 .. 0x2C000) ---
export const OFF_COL_CX = 0x1d000;
export const OFF_COL_CZ = 0x1d800;
export const OFF_COL_HALF_W = 0x1e000;
export const OFF_COL_HALF_D = 0x1e800;
export const OFF_COL_COS_Y = 0x1f000;
export const OFF_COL_SIN_Y = 0x1f800;
export const OFF_COL_AABB_HX = 0x20000;
export const OFF_COL_AABB_HZ = 0x20800;
export const OFF_COL_ROTATED = 0x21000;
export const OFF_COL_VISIT_STAMP = 0x21800;
export const OFF_COL_CELL_HEAD = 0x22000;
export const OFF_COL_ENTRY_IDX = 0x23000;
export const OFF_COL_ENTRY_NEXT = 0x27000;
export const OFF_COL_META = 0x2b000;
export const OFF_COL_META_F = 0x2b040;
export const OFF_COL_PHASEABLE = 0x2b100;

// --- System 3: Combat & Damage Buffers (0x2C000 .. 0x30000) ---
export const OFF_C_HIT_IDX = 0x2c000;
export const OFF_C_HIT_DMG = 0x2c800;
export const OFF_C_HIT_FLAGS = 0x2d000;
export const OFF_C_HIT_DIR_X = 0x2d800;
export const OFF_C_HIT_DIR_Z = 0x2e000;
export const OFF_C_HIT_KB = 0x2e800;
export const OFF_C_SCRATCH_F = 0x2f000;
export const OFF_C_SCRATCH_I = 0x2f080;

// --- System 4: Pathfinding Flow Field & A* (0x30000 .. 0x60000) ---
export const OFF_NAV_BLOCKED = 0x30000;
export const OFF_NAV_DIST = 0x36000;
export const OFF_NAV_FLOW_X = 0x3c000;
export const OFF_NAV_FLOW_Z = 0x42000;
export const OFF_NAV_QUEUE = 0x48000;
export const OFF_NAV_CAME_FROM = 0x4e000;
export const OFF_NAV_G_SCORE = 0x54000;
export const OFF_NAV_PATH_X = 0x5a000;
export const OFF_NAV_PATH_Z = 0x5a400;
export const OFF_NAV_META = 0x5a800;
export const OFF_NAV_META_F = 0x5a840;

// --- System 5: Procedural World & Wave Generation (0x60000 .. 0x70000) ---
export const OFF_WG_WAVE_KIND = 0x60000;
export const OFF_WG_WAVE_TIER = 0x60200;
export const OFF_WG_WAVE_ELEM = 0x60400;
export const OFF_WG_WAVE_META = 0x60600;
export const OFF_WG_WAVE_MULT = 0x60640;
export const OFF_WG_AMB_POS = 0x60800;
export const OFF_WG_AMB_DRIFT = 0x61400;
export const OFF_WG_AMB_PHASE = 0x62000;
export const OFF_WG_AMB_SIZE = 0x62400;
export const OFF_WG_AMB_PAL_IDX = 0x62800;
export const OFF_WG_STREET_SEG = 0x62c00;

// --- System 6: Entity Simulation SoA (0x70000 .. 0x76000) ---
export const OFF_PR_X = 0x70000;
export const OFF_PR_Y = 0x70200;
export const OFF_PR_Z = 0x70400;
export const OFF_PR_VX = 0x70600;
export const OFF_PR_VZ = 0x70800;
export const OFF_PR_LIFE = 0x70a00;
export const OFF_PR_RAD = 0x70c00;
export const OFF_PR_PIERCE = 0x70e00;
export const OFF_PR_FLAGS = 0x71000;
export const OFF_PR_EVENT_OUT = 0x71200;
export const OFF_PR_HIT_Z_IDX = 0x71400;

export const OFF_ORB_X = 0x72000;
export const OFF_ORB_Z = 0x72400;
export const OFF_ORB_Y = 0x72800;
export const OFF_ORB_PHASE = 0x72c00;
export const OFF_ORB_COLLECTED = 0x73000;

export const OFF_BP_X = 0x74000;
export const OFF_BP_Z = 0x74080;
export const OFF_BP_RAD = 0x74100;
export const OFF_BP_LIFE = 0x74180;
export const OFF_BP_TICK_CD = 0x74200;
export const OFF_BP_EVENT_OUT = 0x74280;

export const OFF_PK_X = 0x75000;
export const OFF_PK_Z = 0x75080;
export const OFF_PK_Y = 0x75100;
export const OFF_PK_PHASE = 0x75180;
export const OFF_PK_COLLECTED = 0x75200;

// --- WASM v1 Types & Opcodes ---
export const I32 = 0x7f;
export const I64 = 0x7e;
export const F32 = 0x7d;
export const VOID = 0x40;

export const OP = {
  block: 0x02,
  loop: 0x03,
  if: 0x04,
  else: 0x05,
  end: 0x0b,
  br: 0x0c,
  brIf: 0x0d,
  ret: 0x0f,
  call: 0x10,
  drop: 0x1a,
  select: 0x1b,
  lGet: 0x20,
  lSet: 0x21,
  lTee: 0x22,
  iLoad: 0x28,
  fLoad: 0x2a,
  iStore: 0x36,
  fStore: 0x38,
  iConst: 0x41,
  i64Const: 0x42,
  fConst: 0x43,
  iEqz: 0x45,
  iEq: 0x46,
  iNe: 0x47,
  iLtS: 0x48,
  iLtU: 0x49,
  iGtS: 0x4a,
  iGtU: 0x4b,
  iLeS: 0x4c,
  iLeU: 0x4d,
  iGeS: 0x4e,
  iGeU: 0x4f,
  fEq: 0x5b,
  fNe: 0x5c,
  fLt: 0x5d,
  fGt: 0x5e,
  fLe: 0x5f,
  fGe: 0x60,
  iAdd: 0x6a,
  iSub: 0x6b,
  iMul: 0x6c,
  iDivS: 0x6d,
  iRemS: 0x6f,
  iAnd: 0x71,
  iOr: 0x72,
  iXor: 0x73,
  iShl: 0x74,
  iShrS: 0x75,
  iShrU: 0x76,
  i64Mul: 0x7e,
  i64RemU: 0x82,
  fAbs: 0x8b,
  fNeg: 0x8c,
  fCeil: 0x8d,
  fFloor: 0x8e,
  fTrunc: 0x8f,
  fNearest: 0x90,
  fSqrt: 0x91,
  fAdd: 0x92,
  fSub: 0x93,
  fMul: 0x94,
  fDiv: 0x95,
  fMin: 0x96,
  fMax: 0x97,
  i32WrapI64: 0xa7,
  iTruncFS: 0xa8,
  i64ExtendI32U: 0xad,
  fConvertIS: 0xb2,
  fConvertIU: 0xb3,
} as const;

export function uleb(v: number, out: number[]): void {
  let n = v >>> 0;
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
}

export function sleb(v: number, out: number[]): void {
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

export function sleb64(v: bigint, out: number[]): void {
  let n = v;
  let more = true;
  while (more) {
    let b = Number(n & 0x7fn);
    n >>= 7n;
    if ((n === 0n && (b & 0x40) === 0) || (n === -1n && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
}

const f32ScratchBuf = new ArrayBuffer(4);
const f32ScratchView = new DataView(f32ScratchBuf);

export function f32Bytes(v: number): number[] {
  f32ScratchView.setFloat32(0, v, true);
  return [
    f32ScratchView.getUint8(0),
    f32ScratchView.getUint8(1),
    f32ScratchView.getUint8(2),
    f32ScratchView.getUint8(3),
  ];
}

export function ic(v: number): number[] {
  const out = [OP.iConst];
  sleb(v, out);
  return out;
}

export function i64c(v: bigint): number[] {
  const out = [OP.i64Const];
  sleb64(v, out);
  return out;
}

export function fc(v: number): number[] {
  return [OP.fConst, ...f32Bytes(v)];
}

export function memOp(op: number, offset: number): number[] {
  const out = [op, 0x02];
  uleb(offset, out);
  return out;
}

export function encodeSection(id: number, payload: number[]): number[] {
  const out = [id];
  uleb(payload.length, out);
  for (let i = 0; i < payload.length; i++) out.push(payload[i]);
  return out;
}

export function encodeStr(s: string): number[] {
  const out: number[] = [];
  uleb(s.length, out);
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  return out;
}

export function encodeFuncBody(localDecls: Array<[number, number]>, code: number[]): number[] {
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
