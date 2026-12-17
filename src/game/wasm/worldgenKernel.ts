/**
 * System 5: Procedural World & Wave Generation WASM Kernel
 * Mirrors `rust-kernels/src/worldgen.rs` 1:1 in shared 8-page WebAssembly linear memory.
 */

import {
  F32,
  fc,
  I32,
  I64,
  i64c,
  ic,
  MAX_AMB_POINTS,
  MAX_STREET_SEGS,
  MAX_WAVE_SPECS,
  memOp,
  OFF_COL_META_F,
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
  OP,
  VOID,
} from './arena';
import {
  ZKIND_BLOAT,
  ZKIND_BOSS,
  ZKIND_HUSK,
  ZKIND_SHAMBLER,
  ZKIND_SHRIEKER,
  ZKIND_STALKER,
} from './aiKernel';

export const TIER_RUNT = 0;
export const TIER_STANDARD = 1;
export const TIER_ALPHA = 2;
export const TIER_BOSS = 3;

const ENEMY_DIFFICULTY_MULT = 1.4;
const TAU = 6.2831855;
const WORLD_MIN_X_PAD = -165.0;
const WORLD_MAX_X_PAD = 175.0;
const WORLD_MIN_Z_PAD = -213.0;
const WORLD_MAX_Z_PAD = 301.0;

/**
 * Fn 25: generateWaveRoster(waveNum: i32) -> void
 * Writes wave profile + initial/reinforcement specs into `wgWaveMeta`, `wgWaveMult`, `wgWaveKind/Tier/Elem`.
 * Locals (i32):
 *  1: w, 2: isBossWave, 3: tierLabelId, 4: hasElite, 5: idx, 6: initCount,
 *  7: i, 8: count, 9: kind, 10: tier, 11: elem, 12: mod, 13: extra, 14: idxOff
 * Locals (f32):
 *  15: wf, 16: over10, 17: over3, 18: speedMult
 */
export function buildGenerateWaveRosterBody(): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  const emitPush = () => {
    p(OP.lGet, 5, ...ic(MAX_WAVE_SPECS), OP.iLtS, OP.if, VOID);
    p(OP.lGet, 5, ...ic(2), OP.iShl, OP.lTee, 14, OP.lGet, 9, ...memOp(OP.iStore, OFF_WG_WAVE_KIND));
    p(OP.lGet, 14, OP.lGet, 10, ...memOp(OP.iStore, OFF_WG_WAVE_TIER));
    p(OP.lGet, 14, OP.lGet, 11, ...memOp(OP.iStore, OFF_WG_WAVE_ELEM));
    p(OP.lGet, 5, ...ic(1), OP.iAdd, OP.lSet, 5);
    p(OP.end);
  };

  // w = max(1, waveNum)
  p(OP.lGet, 0, ...ic(1), OP.iLtS, OP.if, I32, ...ic(1), OP.else, OP.lGet, 0, OP.end, OP.lSet, 1);

  // isBossWave
  p(
    OP.lGet, 1, ...ic(5), OP.iEq,
    OP.lGet, 1, ...ic(10), OP.iEq, OP.iOr,
    OP.lGet, 1, ...ic(15), OP.iEq, OP.iOr,
    OP.lGet, 1, ...ic(16), OP.iGeS, OP.lGet, 1, ...ic(3), OP.iAnd, OP.iEqz, OP.iAnd, OP.iOr,
    OP.lSet, 2
  );

  // tierLabelId
  p(OP.lGet, 1, ...ic(16), OP.iGeS, OP.if, I32, ...ic(4), OP.else);
  p(OP.lGet, 1, ...ic(11), OP.iGeS, OP.if, I32, ...ic(3), OP.else);
  p(OP.lGet, 1, ...ic(7), OP.iGeS, OP.if, I32, ...ic(2), OP.else);
  p(OP.lGet, 1, ...ic(4), OP.iGeS, OP.if, I32, ...ic(1), OP.else, ...ic(0), OP.end);
  p(OP.end, OP.end, OP.end, OP.lSet, 3);

  p(OP.lGet, 1, ...ic(11), OP.iGeS, OP.lSet, 4);
  p(OP.lGet, 1, OP.fConvertIS, OP.lSet, 15);
  p(OP.lGet, 1, ...ic(10), OP.iGtS, OP.if, F32, OP.lGet, 1, ...ic(10), OP.iSub, OP.fConvertIS, OP.else, ...fc(0.0), OP.end, OP.lSet, 16);
  p(OP.lGet, 1, ...ic(3), OP.iGtS, OP.if, F32, OP.lGet, 1, ...ic(3), OP.iSub, OP.fConvertIS, OP.else, ...fc(0.0), OP.end, OP.lSet, 17);

  // wgWaveMult[0..3]
  p(
    ...ic(OFF_WG_WAVE_MULT),
    ...fc(1.0), OP.lGet, 15, ...fc(1.0), OP.fSub, ...fc(0.22), OP.fMul, OP.fAdd,
    OP.lGet, 16, ...fc(0.14), OP.fMul, OP.fAdd,
    ...fc(ENEMY_DIFFICULTY_MULT * 4.0), OP.fMul,
    ...memOp(OP.fStore, 0)
  );
  p(
    ...ic(OFF_WG_WAVE_MULT + 4),
    ...fc(1.0), OP.lGet, 15, ...fc(1.0), OP.fSub, ...fc(0.12), OP.fMul, OP.fAdd,
    OP.lGet, 16, ...fc(0.06), OP.fMul, OP.fAdd,
    ...fc(ENEMY_DIFFICULTY_MULT * 2.0), OP.fMul,
    ...memOp(OP.fStore, 0)
  );
  p(...fc(1.06), OP.lGet, 17, ...fc(0.028), OP.fMul, OP.fAdd, ...fc(1.46), OP.fMin, OP.lSet, 18);
  p(...ic(OFF_WG_WAVE_MULT + 8), OP.lGet, 18, ...memOp(OP.fStore, 0));
  p(
    ...ic(OFF_WG_WAVE_MULT + 12),
    ...fc(1.0), OP.lGet, 17, ...fc(0.12), OP.fMul, OP.fAdd,
    ...fc(ENEMY_DIFFICULTY_MULT), OP.fMul,
    ...memOp(OP.fStore, 0)
  );

  p(...ic(0), OP.lSet, 5); // idx = 0

  // Branch on w
  // if w <= 3
  p(OP.lGet, 1, ...ic(3), OP.iLeS, OP.if, VOID);
  p(...ic(7), OP.lGet, 1, ...ic(2), OP.iMul, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(...ic(ZKIND_SHAMBLER), OP.lSet, 9, ...ic(0), OP.lSet, 11);
  p(
    OP.lGet, 7, OP.iEqz, OP.lGet, 1, ...ic(2), OP.iGeS, OP.iAnd, OP.if, I32, ...ic(TIER_STANDARD),
    OP.else,
    OP.lGet, 1, ...ic(1), OP.iEq, OP.lGet, 7, ...ic(2), OP.iGtS, OP.iAnd, OP.if, I32, ...ic(TIER_RUNT),
    OP.else, ...ic(TIER_STANDARD), OP.end,
    OP.end, OP.lSet, 10
  );
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);
  p(OP.lGet, 1, ...ic(2), OP.iGeS, OP.if, VOID);
  p(...ic(ZKIND_STALKER), OP.lSet, 9, ...ic(TIER_RUNT), OP.lSet, 10, ...ic(0), OP.lSet, 11); emitPush();
  p(...ic(ZKIND_STALKER), OP.lSet, 9, ...ic(TIER_STANDARD), OP.lSet, 10, ...ic(0), OP.lSet, 11); emitPush();
  p(OP.end);
  p(OP.lGet, 5, OP.lSet, 6);
  p(...ic(4), OP.lGet, 1, ...ic(2), OP.iMul, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(
    OP.lGet, 7, ...ic(3), OP.iRemS, OP.iEqz, OP.lGet, 1, ...ic(3), OP.iEq, OP.iAnd,
    OP.if, I32, ...ic(ZKIND_STALKER), OP.else, ...ic(ZKIND_SHAMBLER), OP.end, OP.lSet, 9
  );
  p(...ic(TIER_STANDARD), OP.lSet, 10, ...ic(0), OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);

  p(OP.else);
  // else if w <= 6
  p(OP.lGet, 1, ...ic(6), OP.iLeS, OP.if, VOID);
  p(...ic(9), OP.lGet, 15, ...fc(1.3), OP.fMul, OP.fFloor, OP.iTruncFS, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, OP.iEqz, OP.if, I32, OP.lGet, 1, ...ic(5), OP.iEq, OP.if, I32, ...ic(ZKIND_BOSS), OP.else, ...ic(ZKIND_HUSK), OP.end, OP.else);
  p(OP.lGet, 7, ...ic(3), OP.iRemS, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 7, ...ic(3), OP.iAnd, ...ic(2), OP.iEq, OP.if, I32, ...ic(ZKIND_BLOAT), OP.else, ...ic(ZKIND_SHAMBLER), OP.end);
  p(OP.end, OP.end, OP.lSet, 9);
  p(OP.lGet, 9, ...ic(ZKIND_BOSS), OP.iEq, OP.if, I32, ...ic(TIER_BOSS), OP.else, ...ic(TIER_STANDARD), OP.end, OP.lSet, 10);
  p(OP.lGet, 9, ...ic(ZKIND_BOSS), OP.iEq, OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);
  p(OP.lGet, 5, OP.lSet, 6);
  p(...ic(6), OP.lGet, 1, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, ...ic(1), OP.iAnd, OP.iEqz, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 7, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_BLOAT), OP.else, ...ic(ZKIND_SHAMBLER), OP.end, OP.end, OP.lSet, 9);
  p(...ic(TIER_STANDARD), OP.lSet, 10, ...ic(0), OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);

  p(OP.else);
  // else if w <= 10
  p(OP.lGet, 1, ...ic(10), OP.iLeS, OP.if, VOID);
  p(OP.lGet, 2, OP.if, VOID, ...ic(ZKIND_BOSS), OP.lSet, 9, ...ic(TIER_BOSS), OP.lSet, 10, ...ic(1), OP.lSet, 11); emitPush(); p(OP.end);
  p(...ic(12), OP.lGet, 1, ...ic(6), OP.iSub, OP.fConvertIS, ...fc(1.4), OP.fMul, OP.fFloor, OP.iTruncFS, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, ...ic(5), OP.iRemS, OP.lTee, 12);
  p(OP.iEqz, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 12, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_SHRIEKER), OP.else);
  p(OP.lGet, 12, ...ic(2), OP.iEq, OP.if, I32, ...ic(ZKIND_HUSK), OP.else);
  p(OP.lGet, 12, ...ic(3), OP.iEq, OP.if, I32, ...ic(ZKIND_BLOAT), OP.else, ...ic(ZKIND_SHAMBLER), OP.end);
  p(OP.end, OP.end, OP.end, OP.lSet, 9);
  p(OP.lGet, 7, ...ic(3), OP.iAnd, OP.iEqz, OP.if, I32, ...ic(TIER_ALPHA), OP.else, ...ic(TIER_STANDARD), OP.end, OP.lSet, 10);
  p(OP.lGet, 7, ...ic(3), OP.iRemS, OP.iEqz, OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);
  p(OP.lGet, 5, OP.lSet, 6);
  p(...ic(7), OP.lGet, 1, ...ic(6), OP.iSub, OP.fConvertIS, ...fc(1.2), OP.fMul, OP.fFloor, OP.iTruncFS, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, ...ic(3), OP.iRemS, OP.lTee, 12);
  p(OP.iEqz, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 12, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_SHRIEKER), OP.else, ...ic(ZKIND_HUSK), OP.end, OP.end, OP.lSet, 9);
  p(...ic(TIER_STANDARD), OP.lSet, 10);
  p(OP.lGet, 7, ...ic(1), OP.iAnd, OP.iEqz, OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);

  p(OP.else);
  // else if w <= 15
  p(OP.lGet, 1, ...ic(15), OP.iLeS, OP.if, VOID);
  p(OP.lGet, 2, OP.if, VOID, ...ic(ZKIND_BOSS), OP.lSet, 9, ...ic(TIER_BOSS), OP.lSet, 10, ...ic(1), OP.lSet, 11); emitPush(); p(OP.end);
  p(...ic(15), OP.lGet, 1, ...ic(10), OP.iSub, OP.fConvertIS, ...fc(1.5), OP.fMul, OP.fFloor, OP.iTruncFS, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, ...ic(5), OP.iRemS, OP.lTee, 12);
  p(OP.iEqz, OP.if, I32, ...ic(ZKIND_HUSK), OP.else);
  p(OP.lGet, 12, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_SHRIEKER), OP.else);
  p(OP.lGet, 12, ...ic(2), OP.iEq, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 12, ...ic(3), OP.iEq, OP.if, I32, ...ic(ZKIND_BLOAT), OP.else, ...ic(ZKIND_SHAMBLER), OP.end);
  p(OP.end, OP.end, OP.end, OP.lSet, 9);
  p(OP.lGet, 7, ...ic(3), OP.iRemS, OP.iEqz, OP.if, I32, ...ic(TIER_ALPHA), OP.else, ...ic(TIER_STANDARD), OP.end, OP.lSet, 10);
  p(...ic(1), OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);
  p(OP.lGet, 5, OP.lSet, 6);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, ...ic(10), OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, ...ic(1), OP.iAnd, OP.iEqz, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 7, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_SHRIEKER), OP.else, ...ic(ZKIND_HUSK), OP.end, OP.end, OP.lSet, 9);
  p(OP.lGet, 7, OP.iEqz, OP.if, I32, ...ic(TIER_ALPHA), OP.else, ...ic(TIER_STANDARD), OP.end, OP.lSet, 10);
  p(...ic(1), OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);

  p(OP.else);
  // w >= 16
  p(OP.lGet, 1, ...ic(15), OP.iSub, OP.lTee, 13, ...ic(10), OP.iGtS, OP.if, VOID, ...ic(10), OP.lSet, 13, OP.end);
  p(OP.lGet, 2, OP.if, VOID, ...ic(ZKIND_BOSS), OP.lSet, 9, ...ic(TIER_BOSS), OP.lSet, 10, ...ic(1), OP.lSet, 11); emitPush(); p(OP.end);
  p(...ic(18), OP.lGet, 13, OP.fConvertIS, ...fc(1.5), OP.fMul, OP.fFloor, OP.iTruncFS, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, ...ic(5), OP.iRemS, OP.lTee, 12);
  p(OP.iEqz, OP.if, I32, ...ic(ZKIND_HUSK), OP.else);
  p(OP.lGet, 12, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_SHRIEKER), OP.else);
  p(OP.lGet, 12, ...ic(2), OP.iEq, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 12, ...ic(3), OP.iEq, OP.if, I32, ...ic(ZKIND_BLOAT), OP.else, ...ic(ZKIND_SHAMBLER), OP.end);
  p(OP.end, OP.end, OP.end, OP.lSet, 9);
  p(OP.lGet, 7, ...ic(1), OP.iAnd, OP.iEqz, OP.if, I32, ...ic(TIER_ALPHA), OP.else, ...ic(TIER_STANDARD), OP.end, OP.lSet, 10);
  p(...ic(1), OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);
  p(OP.lGet, 5, OP.lSet, 6);
  p(...ic(12), OP.lGet, 13, OP.fConvertIS, ...fc(1.2), OP.fMul, OP.fFloor, OP.iTruncFS, OP.iAdd, OP.lSet, 8);
  p(...ic(0), OP.lSet, 7);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 7, OP.lGet, 8, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 7, ...ic(3), OP.iAnd, OP.lTee, 12);
  p(OP.iEqz, OP.if, I32, ...ic(ZKIND_HUSK), OP.else);
  p(OP.lGet, 12, ...ic(1), OP.iEq, OP.if, I32, ...ic(ZKIND_STALKER), OP.else);
  p(OP.lGet, 12, ...ic(2), OP.iEq, OP.if, I32, ...ic(ZKIND_SHRIEKER), OP.else, ...ic(ZKIND_BLOAT), OP.end);
  p(OP.end, OP.end, OP.lSet, 9);
  p(OP.lGet, 7, ...ic(3), OP.iRemS, OP.iEqz, OP.if, I32, ...ic(TIER_ALPHA), OP.else, ...ic(TIER_STANDARD), OP.end, OP.lSet, 10);
  p(...ic(1), OP.lSet, 11);
  emitPush();
  p(OP.lGet, 7, ...ic(1), OP.iAdd, OP.lSet, 7, OP.br, 0, OP.end, OP.end);
  p(OP.end, OP.end, OP.end, OP.end);

  // Store wgWaveMeta[0..5]
  p(...ic(OFF_WG_WAVE_META), OP.lGet, 1, ...memOp(OP.iStore, 0));
  p(...ic(OFF_WG_WAVE_META + 4), OP.lGet, 6, ...memOp(OP.iStore, 0));
  p(...ic(OFF_WG_WAVE_META + 8), OP.lGet, 5, OP.lGet, 6, OP.iSub, ...memOp(OP.iStore, 0));
  p(...ic(OFF_WG_WAVE_META + 12), OP.lGet, 2, ...memOp(OP.iStore, 0));
  p(...ic(OFF_WG_WAVE_META + 16), OP.lGet, 4, ...memOp(OP.iStore, 0));
  p(...ic(OFF_WG_WAVE_META + 20), OP.lGet, 3, ...memOp(OP.iStore, 0));

  return {
    locals: [
      [14, I32], // 1..14
      [4, F32],  // 15..18
    ],
    body: b,
  };
}

/**
 * Fn 26: generateAmbientPoints(mode: i32, count: i32, seedIn: i32) -> i32 (next seed)
 * Uses Park-Miller LCG via i64 (`(seed * 16807) % 2147483647`).
 * Locals (i32): 3: n, 4: i, 5: seed, 6: palIdx, 7: off1, 8: off3, 9: side
 * Locals (f32): 10: fx, 11: fy, 12: fz, 13: ang, 14: rad
 * Locals (i64): 15: s64
 */
export function buildGenerateAmbientPointsBody(
  fnClamp: number,
  fnTrig: number
): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  // Emits Park-Miller rand() -> f32 on stack
  const emitPmRand = () => {
    p(
      OP.lGet, 5, OP.i64ExtendI32U,
      ...i64c(16807n), OP.i64Mul,
      ...i64c(2147483647n), OP.i64RemU,
      OP.i32WrapI64, OP.lTee, 5,
      ...ic(1), OP.iSub, OP.fConvertIS,
      ...fc(1.0 / 2147483646.0), OP.fMul
    );
  };

  p(OP.lGet, 1, ...ic(0), ...ic(MAX_AMB_POINTS), OP.call, fnClamp, OP.lSet, 3);
  p(OP.lGet, 2, OP.iEqz, OP.if, I32, ...ic(1), OP.else, OP.lGet, 2, OP.end, OP.lSet, 5);

  p(...ic(0), OP.lSet, 4);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 4, OP.lGet, 3, OP.iGeS, OP.brIf, 1);

  p(OP.lGet, 4, ...ic(2), OP.iShl, OP.lSet, 7);
  p(OP.lGet, 4, ...ic(12), OP.iMul, OP.lSet, 8);

  p(OP.lGet, 0, OP.iEqz, OP.if, VOID);
  // mode == 0: Plaza fireflies
  p(OP.lGet, 4, ...ic(72), OP.iLtS, OP.if, VOID);
  // ang = (i / 72) * TAU + rand() * 0.4
  p(OP.lGet, 4, OP.fConvertIS, ...fc(TAU / 72.0), OP.fMul);
  emitPmRand();
  p(...fc(0.4), OP.fMul, OP.fAdd, OP.lSet, 13);
  // rad = 6.5 + rand() * 19.0
  p(...fc(6.5)); emitPmRand(); p(...fc(19.0), OP.fMul, OP.fAdd, OP.lSet, 14);
  // fx = cos(ang) * rad, fz = sin(ang) * rad
  p(OP.lGet, 13, ...ic(1), OP.call, fnTrig, OP.lGet, 14, OP.fMul, OP.lSet, 10);
  p(OP.lGet, 13, ...ic(0), OP.call, fnTrig, OP.lGet, 14, OP.fMul, OP.lSet, 12);
  p(...fc(1.65)); emitPmRand(); p(...fc(3.4), OP.fMul, OP.fAdd, OP.lSet, 11);
  p(OP.lGet, 4, ...ic(3), OP.iRemS, OP.lTee, 9, OP.iEqz, OP.if, I32, ...ic(4), OP.else, OP.lGet, 9, ...ic(1), OP.iEq, OP.if, I32, ...ic(0), OP.else, ...ic(3), OP.end, OP.end, OP.lSet, 6);
  p(OP.else);
  p(OP.lGet, 4, ...ic(118), OP.iLtS, OP.if, VOID);
  p(OP.lGet, 4, ...ic(96), OP.iLtS, OP.if, VOID);
  p(...fc(22.0)); emitPmRand(); p(...fc(0.5), OP.fSub, ...fc(20.0), OP.fMul, OP.fAdd, OP.lSet, 10);
  p(...fc(-20.0)); emitPmRand(); p(...fc(0.5), OP.fSub, ...fc(14.0), OP.fMul, OP.fAdd, OP.lSet, 12);
  p(OP.else);
  p(...fc(-42.0)); emitPmRand(); p(...fc(0.5), OP.fSub, ...fc(8.0), OP.fMul, OP.fAdd, OP.lSet, 10);
  p(OP.lGet, 4, ...ic(1), OP.iAnd, OP.iEqz, OP.if, F32, ...fc(24.0), OP.else, ...fc(-24.0), OP.end);
  emitPmRand(); p(...fc(0.5), OP.fSub, ...fc(18.0), OP.fMul, OP.fAdd, OP.lSet, 12);
  p(OP.end);
  p(...fc(1.15)); emitPmRand(); p(...fc(2.9), OP.fMul, OP.fAdd, OP.lSet, 11);
  p(OP.lGet, 4, ...ic(3), OP.iRemS, OP.iEqz, OP.if, I32, ...ic(1), OP.else, OP.lGet, 4, ...ic(1), OP.iAnd, OP.iEqz, OP.if, I32, ...ic(2), OP.else, ...ic(0), OP.end, OP.end, OP.lSet, 6);
  p(OP.else);
  p(...fc(-46.0)); emitPmRand(); p(...fc(94.0), OP.fMul, OP.fAdd, OP.lSet, 10);
  p(...fc(-44.0)); emitPmRand(); p(...fc(88.0), OP.fMul, OP.fAdd, OP.lSet, 12);
  p(...fc(1.1)); emitPmRand(); p(...fc(4.4), OP.fMul, OP.fAdd, OP.lSet, 11);
  p(OP.lGet, 4, ...ic(5), OP.iRemS, OP.lSet, 6);
  p(OP.end, OP.end);

  // Store pos/pal/phase/drift/size for mode 0
  p(OP.lGet, 8, OP.lGet, 10, ...memOp(OP.fStore, OFF_WG_AMB_POS));
  p(OP.lGet, 8, OP.lGet, 11, ...memOp(OP.fStore, OFF_WG_AMB_POS + 4));
  p(OP.lGet, 8, OP.lGet, 12, ...memOp(OP.fStore, OFF_WG_AMB_POS + 8));
  p(OP.lGet, 7, OP.lGet, 6, ...memOp(OP.iStore, OFF_WG_AMB_PAL_IDX));
  p(OP.lGet, 7); emitPmRand(); p(...fc(TAU), OP.fMul, ...memOp(OP.fStore, OFF_WG_AMB_PHASE));
  p(OP.lGet, 8, ...fc(0.38)); emitPmRand(); p(...fc(0.68), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_DRIFT));
  p(OP.lGet, 8, ...fc(0.55)); emitPmRand(); p(...fc(0.95), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_DRIFT + 4));
  p(OP.lGet, 8, ...fc(0.6)); emitPmRand(); p(...fc(1.4), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_DRIFT + 8));
  p(OP.lGet, 7, ...fc(6.0)); emitPmRand(); p(...fc(5.2), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_SIZE));

  p(OP.else);
  // mode == 1: Combat ash / pollen
  p(OP.lGet, 4, ...ic(3), OP.iAnd, OP.lTee, 9, OP.iEqz, OP.if, VOID);
  p(...fc(-110.0)); emitPmRand(); p(...fc(54.0), OP.fMul, OP.fAdd, OP.lSet, 10);
  p(...fc(-105.0)); emitPmRand(); p(...fc(210.0), OP.fMul, OP.fAdd, OP.lSet, 12);
  p(OP.else);
  p(OP.lGet, 9, ...ic(1), OP.iEq, OP.if, VOID);
  p(...fc(60.0)); emitPmRand(); p(...fc(54.0), OP.fMul, OP.fAdd, OP.lSet, 10);
  p(...fc(-105.0)); emitPmRand(); p(...fc(210.0), OP.fMul, OP.fAdd, OP.lSet, 12);
  p(OP.else);
  p(OP.lGet, 9, ...ic(2), OP.iEq, OP.if, VOID);
  p(...fc(-105.0)); emitPmRand(); p(...fc(210.0), OP.fMul, OP.fAdd, OP.lSet, 10);
  p(...fc(-110.0)); emitPmRand(); p(...fc(56.0), OP.fMul, OP.fAdd, OP.lSet, 12);
  p(OP.else);
  p(...fc(-105.0)); emitPmRand(); p(...fc(210.0), OP.fMul, OP.fAdd, OP.lSet, 10);
  p(...fc(54.0)); emitPmRand(); p(...fc(58.0), OP.fMul, OP.fAdd, OP.lSet, 12);
  p(OP.end, OP.end, OP.end);

  p(...fc(0.8)); emitPmRand(); p(...fc(5.2), OP.fMul, OP.fAdd, OP.lSet, 11);
  p(OP.lGet, 8, OP.lGet, 10, ...memOp(OP.fStore, OFF_WG_AMB_POS));
  p(OP.lGet, 8, OP.lGet, 11, ...memOp(OP.fStore, OFF_WG_AMB_POS + 4));
  p(OP.lGet, 8, OP.lGet, 12, ...memOp(OP.fStore, OFF_WG_AMB_POS + 8));
  p(OP.lGet, 7, OP.lGet, 9, ...memOp(OP.iStore, OFF_WG_AMB_PAL_IDX));
  p(OP.lGet, 7); emitPmRand(); p(...fc(TAU), OP.fMul, ...memOp(OP.fStore, OFF_WG_AMB_PHASE));
  p(OP.lGet, 8, ...fc(0.35)); emitPmRand(); p(...fc(0.65), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_DRIFT));
  p(OP.lGet, 8, ...fc(0.4)); emitPmRand(); p(...fc(0.85), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_DRIFT + 4));
  p(OP.lGet, 8, ...fc(0.9)); emitPmRand(); p(...fc(1.8), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_DRIFT + 8));
  p(OP.lGet, 7, ...fc(4.5)); emitPmRand(); p(...fc(3.8), OP.fMul, OP.fAdd, ...memOp(OP.fStore, OFF_WG_AMB_SIZE));
  p(OP.end);

  p(OP.lGet, 4, ...ic(1), OP.iAdd, OP.lSet, 4, OP.br, 0);
  p(OP.end, OP.end);

  p(OP.lGet, 5);

  return {
    locals: [
      [7, I32], // 3..9
      [5, F32], // 10..14
      [1, I64], // 15
    ],
    body: b,
  };
}

/**
 * Fn 27: pickStreetSpawnPos(segCount, totalWeight, playerX, playerZ, minDist, rngSeed) -> i32 (next seed)
 * Writes best `(x, z)` into `wgWaveMult[8..9]`.
 * Locals (i32): 6: nSegs, 7: seed, 8: attempt, 9: s, 10: segIdx, 11: sb
 * Locals (f32): 12: bestX, 13: bestZ, 14: bestScore, 15: pick, 16: w,
 *               17: x1, 18: z1, 19: dx, 20: dz, 21: len, 22: t, 23: lat, 24: cx, 25: cz, 26: rx, 27: rz, 28: distP, 29: score
 */
export function buildPickStreetSpawnPosBody(
  fnClamp: number,
  fnXorshift: number,
  fnIsInsidePlaza: number,
  fnResolveCircle: number
): { locals: Array<[number, number]>; body: number[] } {
  const b: number[] = [];
  const p = (...x: number[]) => b.push(...x);

  const emitRand01 = () => {
    p(OP.lGet, 7, OP.call, fnXorshift, OP.lTee, 7, ...ic(0x00ffffff), OP.iAnd, OP.fConvertIS, ...fc(1.0 / 16777216.0), OP.fMul);
  };

  p(OP.lGet, 0, ...ic(1), ...ic(MAX_STREET_SEGS), OP.call, fnClamp, OP.lSet, 6);
  p(OP.lGet, 5, OP.iEqz, OP.if, I32, ...ic(0x6d2b79f5), OP.else, OP.lGet, 5, OP.end, OP.lSet, 7);
  p(...fc(0.0), OP.lSet, 12, ...fc(62.0), OP.lSet, 13, ...fc(1e9), OP.lSet, 14);

  p(...ic(0), OP.lSet, 8);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 8, ...ic(23), OP.iGeS, OP.brIf, 1);

  emitRand01();
  p(OP.lGet, 1, OP.fMul, OP.lSet, 15);
  p(...ic(0), OP.lSet, 10, ...ic(0), OP.lSet, 9);
  p(OP.block, VOID, OP.loop, VOID);
  p(OP.lGet, 9, OP.lGet, 6, OP.iGeS, OP.brIf, 1);
  p(OP.lGet, 9, ...ic(5), OP.iShl, ...memOp(OP.fLoad, OFF_WG_STREET_SEG + 20), OP.lTee, 16);
  p(OP.lGet, 15, OP.fGe, OP.if, VOID, OP.lGet, 9, OP.lSet, 10, OP.br, 2, OP.end);
  p(OP.lGet, 15, OP.lGet, 16, OP.fSub, OP.lSet, 15);
  p(OP.lGet, 9, ...ic(1), OP.iAdd, OP.lSet, 9, OP.br, 0, OP.end, OP.end);

  p(OP.lGet, 10, ...ic(5), OP.iShl, OP.lSet, 11);
  p(OP.lGet, 11, ...memOp(OP.fLoad, OFF_WG_STREET_SEG), OP.lSet, 17);
  p(OP.lGet, 11, ...memOp(OP.fLoad, OFF_WG_STREET_SEG + 4), OP.lSet, 18);
  p(OP.lGet, 11, ...memOp(OP.fLoad, OFF_WG_STREET_SEG + 8), OP.lGet, 17, OP.fSub, OP.lSet, 19);
  p(OP.lGet, 11, ...memOp(OP.fLoad, OFF_WG_STREET_SEG + 12), OP.lGet, 18, OP.fSub, OP.lSet, 20);
  p(OP.lGet, 19, OP.lGet, 19, OP.fMul, OP.lGet, 20, OP.lGet, 20, OP.fMul, OP.fAdd, OP.fSqrt, OP.lTee, 21, ...fc(0.0001), OP.fLt, OP.if, VOID, ...fc(1.0), OP.lSet, 21, OP.end);

  emitRand01(); p(OP.lSet, 22);
  emitRand01(); p(...fc(0.5), OP.fSub, ...fc(2.0), OP.fMul, OP.lGet, 11, ...memOp(OP.fLoad, OFF_WG_STREET_SEG + 16), OP.fMul, OP.lSet, 23);

  // cx = clamp(x1 + dx*t + (-dz/len)*lat, WORLD_MIN_X_PAD, WORLD_MAX_X_PAD)
  p(OP.lGet, 17, OP.lGet, 19, OP.lGet, 22, OP.fMul, OP.fAdd, OP.lGet, 20, OP.fNeg, OP.lGet, 21, OP.fDiv, OP.lGet, 23, OP.fMul, OP.fAdd, ...fc(WORLD_MIN_X_PAD), OP.fMax, ...fc(WORLD_MAX_X_PAD), OP.fMin, OP.lSet, 24);
  p(OP.lGet, 18, OP.lGet, 20, OP.lGet, 22, OP.fMul, OP.fAdd, OP.lGet, 19, OP.lGet, 21, OP.fDiv, OP.lGet, 23, OP.fMul, OP.fAdd, ...fc(WORLD_MIN_Z_PAD), OP.fMax, ...fc(WORLD_MAX_Z_PAD), OP.fMin, OP.lSet, 25);

  p(OP.lGet, 8, OP.iEqz, OP.if, VOID);
  p(OP.lGet, 24, OP.lSet, 12, OP.lGet, 25, OP.lSet, 13);
  p(OP.else);
  p(OP.lGet, 24, OP.lGet, 25, ...fc(1.35), ...ic(1), ...ic(0), OP.call, fnResolveCircle);
  p(...ic(OFF_COL_META_F + 12), ...memOp(OP.fLoad, 0), OP.lSet, 26);
  p(...ic(OFF_COL_META_F + 16), ...memOp(OP.fLoad, 0), OP.lSet, 27);
  p(OP.lGet, 26, OP.lGet, 27, ...fc(2.0), OP.call, fnIsInsidePlaza, OP.iEqz, OP.if, VOID);
  p(
    OP.lGet, 26, OP.lGet, 2, OP.fSub, OP.lGet, 26, OP.lGet, 2, OP.fSub, OP.fMul,
    OP.lGet, 27, OP.lGet, 3, OP.fSub, OP.lGet, 27, OP.lGet, 3, OP.fSub, OP.fMul,
    OP.fAdd, OP.fSqrt, OP.lTee, 28, OP.lGet, 4, OP.fGe, OP.if, VOID
  );
  // score = hypot(rx, rz) + abs(distP - 36.0) * 0.6
  p(
    OP.lGet, 26, OP.lGet, 26, OP.fMul, OP.lGet, 27, OP.lGet, 27, OP.fMul, OP.fAdd, OP.fSqrt,
    OP.lGet, 28, ...fc(36.0), OP.fSub, OP.fAbs, ...fc(0.6), OP.fMul, OP.fAdd,
    OP.lTee, 29, OP.lGet, 14, OP.fLt, OP.if, VOID
  );
  p(OP.lGet, 29, OP.lSet, 14, OP.lGet, 26, OP.lSet, 12, OP.lGet, 27, OP.lSet, 13);
  p(OP.end, OP.end, OP.end, OP.end);

  p(OP.lGet, 8, ...ic(1), OP.iAdd, OP.lSet, 8, OP.br, 0);
  p(OP.end, OP.end);

  p(...ic(OFF_WG_WAVE_MULT + 32), OP.lGet, 12, ...memOp(OP.fStore, 0));
  p(...ic(OFF_WG_WAVE_MULT + 36), OP.lGet, 13, ...memOp(OP.fStore, 0));
  p(OP.lGet, 7);

  return {
    locals: [
      [6, I32],  // 6..11
      [18, F32], // 12..29
    ],
    body: b,
  };
}

// --- Pure-TS Fallbacks ---

export interface WorldgenArenaViews {
  wgWaveKind: Int32Array;
  wgWaveTier: Int32Array;
  wgWaveElem: Int32Array;
  wgWaveMeta: Int32Array;
  wgWaveMult: Float32Array;
  wgAmbPos: Float32Array;
  wgAmbDrift: Float32Array;
  wgAmbPhase: Float32Array;
  wgAmbSize: Float32Array;
  wgAmbPalIdx: Int32Array;
  wgStreetSeg: Float32Array;
  colMetaF: Float32Array;
}

export function generateWaveRosterFallback(v: WorldgenArenaViews, waveNum: number): void {
  const w = Math.max(1, Math.floor(waveNum));
  const isBossWave = w === 5 || w === 10 || w === 15 || (w >= 16 && w % 4 === 0) ? 1 : 0;
  const tierLabelId = w >= 16 ? 4 : w >= 11 ? 3 : w >= 7 ? 2 : w >= 4 ? 1 : 0;
  const hasElite = w >= 11 ? 1 : 0;

  v.wgWaveMult[0] = (1 + (w - 1) * 0.22 + Math.max(0, w - 10) * 0.14) * ENEMY_DIFFICULTY_MULT * 4.0;
  v.wgWaveMult[1] = (1 + (w - 1) * 0.12 + Math.max(0, w - 10) * 0.06) * ENEMY_DIFFICULTY_MULT * 2.0;
  v.wgWaveMult[2] = Math.min(1.46, 1.06 + Math.max(0, w - 3) * 0.028);
  v.wgWaveMult[3] = (1 + Math.max(0, w - 3) * 0.12) * ENEMY_DIFFICULTY_MULT;

  let idx = 0;
  const push = (kind: number, tier: number, elem: number) => {
    if (idx < MAX_WAVE_SPECS) {
      v.wgWaveKind[idx] = kind;
      v.wgWaveTier[idx] = tier;
      v.wgWaveElem[idx] = elem;
      idx++;
    }
  };
  let initCount = 0;

  if (w <= 3) {
    const baseShamblers = 7 + w * 2;
    for (let i = 0; i < baseShamblers; i++) {
      push(ZKIND_SHAMBLER, i === 0 && w >= 2 ? TIER_STANDARD : w === 1 && i > 2 ? TIER_RUNT : TIER_STANDARD, 0);
    }
    if (w >= 2) {
      push(ZKIND_STALKER, TIER_RUNT, 0);
      push(ZKIND_STALKER, TIER_STANDARD, 0);
    }
    initCount = idx;
    for (let i = 0; i < 4 + w * 2; i++) {
      push(i % 3 === 0 && w === 3 ? ZKIND_STALKER : ZKIND_SHAMBLER, TIER_STANDARD, 0);
    }
  } else if (w <= 6) {
    const count = 9 + Math.floor(w * 1.3);
    for (let i = 0; i < count; i++) {
      const kind = i === 0 ? (w === 5 ? ZKIND_BOSS : ZKIND_HUSK) : i % 3 === 1 ? ZKIND_STALKER : i % 4 === 2 ? ZKIND_BLOAT : ZKIND_SHAMBLER;
      push(kind, kind === ZKIND_BOSS ? TIER_BOSS : TIER_STANDARD, kind === ZKIND_BOSS ? 1 : 0);
    }
    initCount = idx;
    for (let i = 0; i < 6 + w; i++) {
      push(i % 2 === 0 ? ZKIND_STALKER : i === 1 ? ZKIND_BLOAT : ZKIND_SHAMBLER, TIER_STANDARD, 0);
    }
  } else if (w <= 10) {
    if (isBossWave) push(ZKIND_BOSS, TIER_BOSS, 1);
    const count = 12 + Math.floor((w - 6) * 1.4);
    for (let i = 0; i < count; i++) {
      const m = i % 5;
      const kind = m === 0 ? ZKIND_STALKER : m === 1 ? ZKIND_SHRIEKER : m === 2 ? ZKIND_HUSK : m === 3 ? ZKIND_BLOAT : ZKIND_SHAMBLER;
      push(kind, i % 4 === 0 ? TIER_ALPHA : TIER_STANDARD, i % 3 === 0 ? 1 : 0);
    }
    initCount = idx;
    for (let i = 0; i < 7 + Math.floor((w - 6) * 1.2); i++) {
      const m = i % 3;
      push(m === 0 ? ZKIND_STALKER : m === 1 ? ZKIND_SHRIEKER : ZKIND_HUSK, TIER_STANDARD, i % 2 === 0 ? 1 : 0);
    }
  } else if (w <= 15) {
    if (isBossWave) push(ZKIND_BOSS, TIER_BOSS, 1);
    const count = 15 + Math.floor((w - 10) * 1.5);
    for (let i = 0; i < count; i++) {
      const m = i % 5;
      const kind = m === 0 ? ZKIND_HUSK : m === 1 ? ZKIND_SHRIEKER : m === 2 ? ZKIND_STALKER : m === 3 ? ZKIND_BLOAT : ZKIND_SHAMBLER;
      push(kind, i % 3 === 0 ? TIER_ALPHA : TIER_STANDARD, 1);
    }
    initCount = idx;
    for (let i = 0; i < 10; i++) {
      push(i % 2 === 0 ? ZKIND_STALKER : i === 1 ? ZKIND_SHRIEKER : ZKIND_HUSK, i === 0 ? TIER_ALPHA : TIER_STANDARD, 1);
    }
  } else {
    const extra = Math.min(10, w - 15);
    if (isBossWave) push(ZKIND_BOSS, TIER_BOSS, 1);
    for (let i = 0; i < 18 + Math.floor(extra * 1.5); i++) {
      const m = i % 5;
      const kind = m === 0 ? ZKIND_HUSK : m === 1 ? ZKIND_SHRIEKER : m === 2 ? ZKIND_STALKER : m === 3 ? ZKIND_BLOAT : ZKIND_SHAMBLER;
      push(kind, i % 2 === 0 ? TIER_ALPHA : TIER_STANDARD, 1);
    }
    initCount = idx;
    for (let i = 0; i < 12 + Math.floor(extra * 1.2); i++) {
      const m = i % 4;
      push(m === 0 ? ZKIND_HUSK : m === 1 ? ZKIND_STALKER : m === 2 ? ZKIND_SHRIEKER : ZKIND_BLOAT, i % 3 === 0 ? TIER_ALPHA : TIER_STANDARD, 1);
    }
  }

  v.wgWaveMeta[0] = w;
  v.wgWaveMeta[1] = initCount;
  v.wgWaveMeta[2] = idx - initCount;
  v.wgWaveMeta[3] = isBossWave;
  v.wgWaveMeta[4] = hasElite;
  v.wgWaveMeta[5] = tierLabelId;
}

export function generateAmbientPointsFallback(
  v: WorldgenArenaViews,
  mode: number,
  count: number,
  seedIn: number
): number {
  const n = Math.min(Math.max(0, count | 0), MAX_AMB_POINTS);
  let seed = seedIn === 0 ? 1 : seedIn >>> 0;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (mode === 0) {
    for (let i = 0; i < n; i++) {
      let fx = 0, fy = 2.0, fz = 0, palIdx = i % 5;
      if (i < 72) {
        const ang = (i / 72) * TAU + rand() * 0.4;
        const rad = 6.5 + rand() * 19.0;
        fx = Math.cos(ang) * rad;
        fz = Math.sin(ang) * rad;
        fy = 1.65 + rand() * 3.4;
        palIdx = i % 3 === 0 ? 4 : i % 3 === 1 ? 0 : 3;
      } else if (i < 118) {
        if (i < 96) {
          fx = 22 + (rand() - 0.5) * 20;
          fz = -20 + (rand() - 0.5) * 14;
        } else {
          fx = -42 + (rand() - 0.5) * 8;
          fz = (i % 2 === 0 ? 24 : -24) + (rand() - 0.5) * 18;
        }
        fy = 1.15 + rand() * 2.9;
        palIdx = i % 3 === 0 ? 1 : i % 2 === 0 ? 2 : 0;
      } else {
        fx = -46 + rand() * 94;
        fz = -44 + rand() * 88;
        fy = 1.1 + rand() * 4.4;
      }
      const b = i * 3;
      v.wgAmbPos[b] = fx; v.wgAmbPos[b + 1] = fy; v.wgAmbPos[b + 2] = fz;
      v.wgAmbPalIdx[i] = palIdx;
      v.wgAmbPhase[i] = rand() * TAU;
      v.wgAmbDrift[b] = 0.38 + rand() * 0.68;
      v.wgAmbDrift[b + 1] = 0.55 + rand() * 0.95;
      v.wgAmbDrift[b + 2] = 0.6 + rand() * 1.4;
      v.wgAmbSize[i] = 6.0 + rand() * 5.2;
    }
  } else {
    for (let i = 0; i < n; i++) {
      const side = i & 3;
      let ax = 0, az = 0;
      if (side === 0) { ax = -110 + rand() * 54; az = -105 + rand() * 210; }
      else if (side === 1) { ax = 60 + rand() * 54; az = -105 + rand() * 210; }
      else if (side === 2) { ax = -105 + rand() * 210; az = -110 + rand() * 56; }
      else { ax = -105 + rand() * 210; az = 54 + rand() * 58; }
      const b = i * 3;
      v.wgAmbPos[b] = ax; v.wgAmbPos[b + 1] = 0.8 + rand() * 5.2; v.wgAmbPos[b + 2] = az;
      v.wgAmbPalIdx[i] = side;
      v.wgAmbPhase[i] = rand() * TAU;
      v.wgAmbDrift[b] = 0.35 + rand() * 0.65;
      v.wgAmbDrift[b + 1] = 0.4 + rand() * 0.85;
      v.wgAmbDrift[b + 2] = 0.9 + rand() * 1.8;
      v.wgAmbSize[i] = 4.5 + rand() * 3.8;
    }
  }
  return seed | 0;
}

export function pickStreetSpawnPosFallback(
  v: WorldgenArenaViews,
  resolveCircle: (x: number, z: number, r: number, blockPlaza: number, ignorePhaseable?: number) => void,
  isInsidePlaza: (x: number, z: number, pad: number) => number,
  segCount: number,
  totalWeight: number,
  playerX: number,
  playerZ: number,
  minDist: number,
  rngSeed: number
): number {
  const nSegs = Math.min(Math.max(1, segCount | 0), MAX_STREET_SEGS);
  let seed = (rngSeed | 0) === 0 ? 0x6d2b79f5 : rngSeed | 0;
  const rand01 = () => {
    let x = seed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    seed = x | 0;
    return (seed & 0x00ffffff) / 16777216.0;
  };

  let bestX = 0;
  let bestZ = 62;
  let bestScore = 1e9;

  for (let attempt = 0; attempt < 23; attempt++) {
    let pick = rand01() * totalWeight;
    let segIdx = 0;
    for (let s = 0; s < nSegs; s++) {
      const w = v.wgStreetSeg[s * 8 + 5];
      if (pick <= w) { segIdx = s; break; }
      pick -= w;
    }
    const sb = segIdx * 8;
    const x1 = v.wgStreetSeg[sb], z1 = v.wgStreetSeg[sb + 1];
    const x2 = v.wgStreetSeg[sb + 2], z2 = v.wgStreetSeg[sb + 3];
    const hw = v.wgStreetSeg[sb + 4];
    const t = rand01();
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1;
    const lat = (rand01() - 0.5) * 2 * hw;
    const cx = Math.min(WORLD_MAX_X_PAD, Math.max(WORLD_MIN_X_PAD, x1 + dx * t + (-dz / len) * lat));
    const cz = Math.min(WORLD_MAX_Z_PAD, Math.max(WORLD_MIN_Z_PAD, z1 + dz * t + (dx / len) * lat));

    if (attempt === 0) { bestX = cx; bestZ = cz; continue; }
    resolveCircle(cx, cz, 1.35, 1, 0);
    const rx = v.colMetaF[3], rz = v.colMetaF[4];
    if (isInsidePlaza(rx, rz, 2.0) !== 0) continue;
    const distP = Math.hypot(rx - playerX, rz - playerZ);
    if (distP < minDist) continue;
    const score = Math.hypot(rx, rz) + Math.abs(distP - 36) * 0.6;
    if (score < bestScore) { bestScore = score; bestX = rx; bestZ = rz; }
  }

  v.wgWaveMult[8] = bestX;
  v.wgWaveMult[9] = bestZ;
  return seed;
}
