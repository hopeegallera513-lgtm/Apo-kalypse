//! System 5: Procedural World & Wave Generation Kernel (Rust -> WebAssembly)
//!
//! Operates directly on shared linear-memory worldgen buffers (`wg_wave_*`, `wg_amb_*`,
//! `wg_street_seg`) with zero heap allocations.

use crate::ai::{
    xorshift32, ZKIND_BLOAT, ZKIND_BOSS, ZKIND_HUSK, ZKIND_SHAMBLER, ZKIND_SHRIEKER, ZKIND_STALKER,
};
use crate::collision::{is_inside_plaza_impl, resolve_circle_collision_impl};
use crate::{
    fast_sin_cos, floor_f32, KernelArena, MAX_AMB_POINTS, MAX_STREET_SEGS, MAX_WAVE_SPECS,
};

pub const ENEMY_DIFFICULTY_MULT: f32 = 1.4;

pub const TIER_RUNT: i32 = 0;
pub const TIER_STANDARD: i32 = 1;
pub const TIER_ALPHA: i32 = 2;
pub const TIER_BOSS: i32 = 3;

const WORLD_MIN_X_PAD: f32 = -165.0; // WORLD_BOUNDS.minX + 3
const WORLD_MAX_X_PAD: f32 = 175.0; // WORLD_BOUNDS.maxX - 3
const WORLD_MIN_Z_PAD: f32 = -213.0; // WORLD_BOUNDS.minZ + 3
const WORLD_MAX_Z_PAD: f32 = 301.0; // WORLD_BOUNDS.maxZ - 3

const TAU: f32 = 6.2831855;

#[inline(always)]
fn park_miller_next(seed: &mut u32) -> f32 {
    let next = ((*seed as u64) * 16807) % 2147483647;
    *seed = next as u32;
    ((next - 1) as f32) / 2147483646.0
}

#[inline(always)]
fn rand_u32_f32(seed: &mut u32) -> f32 {
    xorshift32(seed);
    ((*seed & 0x00ff_ffff) as f32) * (1.0 / 16_777_216.0)
}

#[inline(always)]
fn push_spec(arena: &mut KernelArena, idx: &mut usize, kind: i32, tier: i32, elem: i32) {
    if *idx < MAX_WAVE_SPECS {
        arena.wg_wave_kind[*idx] = kind;
        arena.wg_wave_tier[*idx] = tier;
        arena.wg_wave_elem[*idx] = elem;
        *idx += 1;
    }
}

/// Generates Wave 1..16+ difficulty multipliers and enemy specs into `wg_wave_*`.
#[inline]
pub fn generate_wave_roster_impl(arena: &mut KernelArena, wave_num: i32) {
    let w = if wave_num < 1 { 1 } else { wave_num };
    let is_boss_wave = if w == 5 || w == 10 || w == 15 || (w >= 16 && (w & 3) == 0) {
        1
    } else {
        0
    };
    let tier_label_id = if w >= 16 {
        4
    } else if w >= 11 {
        3
    } else if w >= 7 {
        2
    } else if w >= 4 {
        1
    } else {
        0
    };

    let wf = w as f32;
    let over10 = if w > 10 { (w - 10) as f32 } else { 0.0 };
    let over3 = if w > 3 { (w - 3) as f32 } else { 0.0 };

    let hp_mult = (1.0 + (wf - 1.0) * 0.22 + over10 * 0.14) * ENEMY_DIFFICULTY_MULT * 4.0;
    let damage_mult = (1.0 + (wf - 1.0) * 0.12 + over10 * 0.06) * ENEMY_DIFFICULTY_MULT * 2.0;
    let mut speed_mult = 1.06 + over3 * 0.028;
    if speed_mult > 1.46 {
        speed_mult = 1.46;
    }
    let poise_mult = (1.0 + over3 * 0.12) * ENEMY_DIFFICULTY_MULT;
    let has_elite = if w >= 11 { 1 } else { 0 };

    arena.wg_wave_mult[0] = hp_mult;
    arena.wg_wave_mult[1] = damage_mult;
    arena.wg_wave_mult[2] = speed_mult;
    arena.wg_wave_mult[3] = poise_mult;

    let mut idx = 0_usize;
    let init_count: i32;

    if w <= 3 {
        let base_shamblers = 7 + w * 2;
        for i in 0..base_shamblers {
            let tier = if i == 0 && w >= 2 {
                TIER_STANDARD
            } else if w == 1 && i > 2 {
                TIER_RUNT
            } else {
                TIER_STANDARD
            };
            push_spec(arena, &mut idx, ZKIND_SHAMBLER, tier, 0);
        }
        if w >= 2 {
            push_spec(arena, &mut idx, ZKIND_STALKER, TIER_RUNT, 0);
            push_spec(arena, &mut idx, ZKIND_STALKER, TIER_STANDARD, 0);
        }
        init_count = idx as i32;
        let r_count = 4 + w * 2;
        for i in 0..r_count {
            let kind = if i % 3 == 0 && w == 3 {
                ZKIND_STALKER
            } else {
                ZKIND_SHAMBLER
            };
            push_spec(arena, &mut idx, kind, TIER_STANDARD, 0);
        }
    } else if w <= 6 {
        let count = 9 + floor_f32(wf * 1.3) as i32;
        for i in 0..count {
            let kind = if i == 0 {
                if w == 5 { ZKIND_BOSS } else { ZKIND_HUSK }
            } else if i % 3 == 1 {
                ZKIND_STALKER
            } else if i % 4 == 2 {
                ZKIND_BLOAT
            } else {
                ZKIND_SHAMBLER
            };
            let tier = if kind == ZKIND_BOSS { TIER_BOSS } else { TIER_STANDARD };
            let elem = if kind == ZKIND_BOSS { 1 } else { 0 };
            push_spec(arena, &mut idx, kind, tier, elem);
        }
        init_count = idx as i32;
        let r_count = 6 + w;
        for i in 0..r_count {
            let kind = if (i & 1) == 0 {
                ZKIND_STALKER
            } else if i == 1 {
                ZKIND_BLOAT
            } else {
                ZKIND_SHAMBLER
            };
            push_spec(arena, &mut idx, kind, TIER_STANDARD, 0);
        }
    } else if w <= 10 {
        if is_boss_wave != 0 {
            push_spec(arena, &mut idx, ZKIND_BOSS, TIER_BOSS, 1);
        }
        let count = 12 + floor_f32(((w - 6) as f32) * 1.4) as i32;
        for i in 0..count {
            let m = i % 5;
            let kind = match m {
                0 => ZKIND_STALKER,
                1 => ZKIND_SHRIEKER,
                2 => ZKIND_HUSK,
                3 => ZKIND_BLOAT,
                _ => ZKIND_SHAMBLER,
            };
            let tier = if (i & 3) == 0 { TIER_ALPHA } else { TIER_STANDARD };
            let elem = if i % 3 == 0 { 1 } else { 0 };
            push_spec(arena, &mut idx, kind, tier, elem);
        }
        init_count = idx as i32;
        let r_count = 7 + floor_f32(((w - 6) as f32) * 1.2) as i32;
        for i in 0..r_count {
            let m = i % 3;
            let kind = if m == 0 {
                ZKIND_STALKER
            } else if m == 1 {
                ZKIND_SHRIEKER
            } else {
                ZKIND_HUSK
            };
            push_spec(arena, &mut idx, kind, TIER_STANDARD, if (i & 1) == 0 { 1 } else { 0 });
        }
    } else if w <= 15 {
        if is_boss_wave != 0 {
            push_spec(arena, &mut idx, ZKIND_BOSS, TIER_BOSS, 1);
        }
        let count = 15 + floor_f32(((w - 10) as f32) * 1.5) as i32;
        for i in 0..count {
            let m = i % 5;
            let kind = match m {
                0 => ZKIND_HUSK,
                1 => ZKIND_SHRIEKER,
                2 => ZKIND_STALKER,
                3 => ZKIND_BLOAT,
                _ => ZKIND_SHAMBLER,
            };
            let tier = if i % 3 == 0 { TIER_ALPHA } else { TIER_STANDARD };
            push_spec(arena, &mut idx, kind, tier, 1);
        }
        init_count = idx as i32;
        for i in 0..10_i32 {
            let kind = if (i & 1) == 0 {
                ZKIND_STALKER
            } else if i == 1 {
                ZKIND_SHRIEKER
            } else {
                ZKIND_HUSK
            };
            let tier = if i == 0 { TIER_ALPHA } else { TIER_STANDARD };
            push_spec(arena, &mut idx, kind, tier, 1);
        }
    } else {
        let extra = if w - 15 > 10 { 10 } else { w - 15 };
        if is_boss_wave != 0 {
            push_spec(arena, &mut idx, ZKIND_BOSS, TIER_BOSS, 1);
        }
        let c_init = 18 + floor_f32((extra as f32) * 1.5) as i32;
        for i in 0..c_init {
            let m = i % 5;
            let kind = match m {
                0 => ZKIND_HUSK,
                1 => ZKIND_SHRIEKER,
                2 => ZKIND_STALKER,
                3 => ZKIND_BLOAT,
                _ => ZKIND_SHAMBLER,
            };
            let tier = if (i & 1) == 0 { TIER_ALPHA } else { TIER_STANDARD };
            push_spec(arena, &mut idx, kind, tier, 1);
        }
        init_count = idx as i32;
        let r_count = 12 + floor_f32((extra as f32) * 1.2) as i32;
        for i in 0..r_count {
            let m = i & 3;
            let kind = if m == 0 {
                ZKIND_HUSK
            } else if m == 1 {
                ZKIND_STALKER
            } else if m == 2 {
                ZKIND_SHRIEKER
            } else {
                ZKIND_BLOAT
            };
            let tier = if i % 3 == 0 { TIER_ALPHA } else { TIER_STANDARD };
            push_spec(arena, &mut idx, kind, tier, 1);
        }
    }

    let reinf_count = (idx as i32) - init_count;
    arena.wg_wave_meta[0] = w;
    arena.wg_wave_meta[1] = init_count;
    arena.wg_wave_meta[2] = reinf_count;
    arena.wg_wave_meta[3] = is_boss_wave;
    arena.wg_wave_meta[4] = has_elite;
    arena.wg_wave_meta[5] = tier_label_id;
}

/// Generates deterministic ambient particle clouds (`mode=0` Plaza fireflies, `mode=1` Combat ash)
/// using the exact Park-Miller LCG (`seed = (seed * 16807) % 2147483647`).
#[inline]
pub fn generate_ambient_points_impl(
    arena: &mut KernelArena,
    mode: i32,
    count: i32,
    seed_in: u32,
) -> u32 {
    let n = count.clamp(0, MAX_AMB_POINTS as i32) as usize;
    let mut seed = if seed_in == 0 { 1 } else { seed_in };

    if mode == 0 {
        for i in 0..n {
            let (fx, fy, fz, pal_idx) = if i < 72 {
                let ang = (i as f32 / 72.0) * TAU + park_miller_next(&mut seed) * 0.4;
                let rad = 6.5 + park_miller_next(&mut seed) * 19.0;
                let (s, c) = fast_sin_cos(ang);
                let fy = 1.65 + park_miller_next(&mut seed) * 3.4;
                let p_idx = if i % 3 == 0 {
                    4
                } else if i % 3 == 1 {
                    0
                } else {
                    3
                };
                (c * rad, fy, s * rad, p_idx)
            } else if i < 118 {
                let (fx, fz) = if i < 96 {
                    (
                        22.0 + (park_miller_next(&mut seed) - 0.5) * 20.0,
                        -20.0 + (park_miller_next(&mut seed) - 0.5) * 14.0,
                    )
                } else {
                    (
                        -42.0 + (park_miller_next(&mut seed) - 0.5) * 8.0,
                        (if (i & 1) == 0 { 24.0 } else { -24.0 })
                            + (park_miller_next(&mut seed) - 0.5) * 18.0,
                    )
                };
                let fy = 1.15 + park_miller_next(&mut seed) * 2.9;
                let p_idx = if i % 3 == 0 {
                    1
                } else if (i & 1) == 0 {
                    2
                } else {
                    0
                };
                (fx, fy, fz, p_idx)
            } else {
                let fx = -46.0 + park_miller_next(&mut seed) * 94.0;
                let fz = -44.0 + park_miller_next(&mut seed) * 88.0;
                let fy = 1.1 + park_miller_next(&mut seed) * 4.4;
                (fx, fy, fz, (i % 5) as i32)
            };

            let b = i * 3;
            arena.wg_amb_pos[b] = fx;
            arena.wg_amb_pos[b + 1] = fy;
            arena.wg_amb_pos[b + 2] = fz;
            arena.wg_amb_pal_idx[i] = pal_idx;
            arena.wg_amb_phase[i] = park_miller_next(&mut seed) * TAU;
            arena.wg_amb_drift[b] = 0.38 + park_miller_next(&mut seed) * 0.68;
            arena.wg_amb_drift[b + 1] = 0.55 + park_miller_next(&mut seed) * 0.95;
            arena.wg_amb_drift[b + 2] = 0.6 + park_miller_next(&mut seed) * 1.4;
            arena.wg_amb_size[i] = 6.0 + park_miller_next(&mut seed) * 5.2;
        }
    } else {
        for i in 0..n {
            let side = i & 3;
            let (ax, az) = if side == 0 {
                (
                    -110.0 + park_miller_next(&mut seed) * 54.0,
                    -105.0 + park_miller_next(&mut seed) * 210.0,
                )
            } else if side == 1 {
                (
                    60.0 + park_miller_next(&mut seed) * 54.0,
                    -105.0 + park_miller_next(&mut seed) * 210.0,
                )
            } else if side == 2 {
                (
                    -105.0 + park_miller_next(&mut seed) * 210.0,
                    -110.0 + park_miller_next(&mut seed) * 56.0,
                )
            } else {
                (
                    -105.0 + park_miller_next(&mut seed) * 210.0,
                    54.0 + park_miller_next(&mut seed) * 58.0,
                )
            };
            let ay = 0.8 + park_miller_next(&mut seed) * 5.2;
            let b = i * 3;
            arena.wg_amb_pos[b] = ax;
            arena.wg_amb_pos[b + 1] = ay;
            arena.wg_amb_pos[b + 2] = az;
            arena.wg_amb_pal_idx[i] = side as i32;
            arena.wg_amb_phase[i] = park_miller_next(&mut seed) * TAU;
            arena.wg_amb_drift[b] = 0.35 + park_miller_next(&mut seed) * 0.65;
            arena.wg_amb_drift[b + 1] = 0.4 + park_miller_next(&mut seed) * 0.85;
            arena.wg_amb_drift[b + 2] = 0.9 + park_miller_next(&mut seed) * 1.8;
            arena.wg_amb_size[i] = 4.5 + park_miller_next(&mut seed) * 3.8;
        }
    }

    seed
}

/// Samples weighted Kidapawan street segments (packed 8 floats per segment in `wg_street_seg`),
/// resolves OBB/Plaza collisions, and picks the optimal street spawn point into `wg_wave_mult[8..10]`.
#[inline]
pub fn pick_street_spawn_pos_impl(
    arena: &mut KernelArena,
    seg_count: i32,
    total_weight: f32,
    player_x: f32,
    player_z: f32,
    min_dist: f32,
    rng_seed: u32,
) -> u32 {
    let n_segs = seg_count.clamp(1, MAX_STREET_SEGS as i32) as usize;
    let mut seed = if rng_seed == 0 { 0x6d2b_79f5 } else { rng_seed };

    let mut best_x = 0.0_f32;
    let mut best_z = 62.0_f32;
    let mut best_score = 1_000_000_000.0_f32;

    for attempt in 0..23_i32 {
        let mut pick = rand_u32_f32(&mut seed) * total_weight;
        let mut seg_idx = 0_usize;
        for s in 0..n_segs {
            let w = arena.wg_street_seg[s * 8 + 5];
            if pick <= w {
                seg_idx = s;
                break;
            }
            pick -= w;
        }
        let sb = seg_idx * 8;
        let x1 = arena.wg_street_seg[sb];
        let z1 = arena.wg_street_seg[sb + 1];
        let x2 = arena.wg_street_seg[sb + 2];
        let z2 = arena.wg_street_seg[sb + 3];
        let hw = arena.wg_street_seg[sb + 4];

        let t = rand_u32_f32(&mut seed);
        let dx = x2 - x1;
        let dz = z2 - z1;
        let mut len = crate::fast_sqrt(dx * dx + dz * dz);
        if len < 0.0001 {
            len = 1.0;
        }
        let nx = -dz / len;
        let nz = dx / len;
        let lateral = (rand_u32_f32(&mut seed) - 0.5) * 2.0 * hw;
        let cx = (x1 + dx * t + nx * lateral).clamp(WORLD_MIN_X_PAD, WORLD_MAX_X_PAD);
        let cz = (z1 + dz * t + nz * lateral).clamp(WORLD_MIN_Z_PAD, WORLD_MAX_Z_PAD);

        if attempt == 0 {
            best_x = cx;
            best_z = cz;
            continue;
        }

        resolve_circle_collision_impl(arena, cx, cz, 1.35, 1);
        let rx = arena.col_meta_f[3];
        let rz = arena.col_meta_f[4];
        if is_inside_plaza_impl(rx, rz, 2.0) != 0 {
            continue;
        }
        let dpx = rx - player_x;
        let dpz = rz - player_z;
        let dist_player = crate::fast_sqrt(dpx * dpx + dpz * dpz);
        if dist_player < min_dist {
            continue;
        }
        let dist_center = crate::fast_sqrt(rx * rx + rz * rz);
        let score = dist_center + (dist_player - 36.0).abs() * 0.6;
        if score < best_score {
            best_score = score;
            best_x = rx;
            best_z = rz;
        }
    }

    arena.wg_wave_mult[8] = best_x;
    arena.wg_wave_mult[9] = best_z;
    seed
}
