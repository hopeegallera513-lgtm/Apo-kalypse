//! System 3: Combat & Damage Calculations Kernel (Rust -> WebAssembly)
//!
//! Operates directly on shared linear-memory SoA zombie coordinates/HP and
//! combat scratch/hit buffers (`c_hit_idx`, `c_hit_dir_x`, `c_hit_dir_z`,
//! `c_scratch_f`, `c_scratch_i`) with zero heap allocations.

use crate::ai::{ZSTATE_CHARGE, ZSTATE_CHASE, ZSTATE_STAGGERED, ZSTATE_WINDUP};
use crate::{KernelArena, MAX_ZOMBIES};

pub const CLASS_SABER: i32 = 0;
pub const CLASS_ARCHER: i32 = 1;
pub const CLASS_LANCER: i32 = 2;
pub const CLASS_RIDER: i32 = 3;
pub const CLASS_CASTER: i32 = 4;
pub const CLASS_ASSASSIN: i32 = 5;
pub const CLASS_BERSERKER: i32 = 6;

pub const ENEMY_FLAT_DEFENSE: f32 = 20.0;

#[inline(always)]
fn round_half_up_i32(x: f32) -> i32 {
    libm_floor(x + 0.5) as i32
}

#[inline(always)]
fn libm_floor(x: f32) -> f32 {
    let i = x as i32 as f32;
    if x < i { i - 1.0 } else { i }
}

/// Computes class-specific damage multiplier and special trigger flag.
/// Writes `multiplier` -> `c_scratch_f[0]` and `is_special (0|1)` -> `c_scratch_i[0]`.
#[inline]
pub fn compute_class_damage_mult_impl(
    arena: &mut KernelArena,
    class_id: i32,
    stacks: f32,
    max_stacks: f32,
    dist: f32,
    player_hp_ratio: f32,
    target_hp_ratio: f32,
    is_moving: i32,
) {
    let denom = if max_stacks > 1.0 { max_stacks } else { 1.0 };
    let mut ratio = stacks / denom;
    if ratio > 1.0 {
        ratio = 1.0;
    }

    let (mult, special) = if class_id == CLASS_SABER {
        (1.0 + ratio * 0.30, if stacks >= max_stacks { 1 } else { 0 })
    } else if class_id == CLASS_ARCHER {
        let mut range_bonus = 0.0_f32;
        if dist > 7.0 {
            range_bonus = (dist - 7.0) * 0.04;
            if range_bonus > 0.25 {
                range_bonus = 0.25;
            }
        }
        (1.0 + range_bonus + ratio * 0.22, if stacks >= max_stacks { 1 } else { 0 })
    } else if class_id == CLASS_LANCER {
        let move_bonus = if is_moving != 0 { 0.06 } else { 0.0 };
        (1.0 + ratio * 0.28 + move_bonus, if stacks >= 5.0 { 1 } else { 0 })
    } else if class_id == CLASS_RIDER {
        let move_bonus = if is_moving != 0 { 0.08 } else { 0.0 };
        (1.0 + ratio * 0.28 + move_bonus, if stacks >= max_stacks { 1 } else { 0 })
    } else if class_id == CLASS_CASTER {
        (1.0 + ratio * 0.30, if stacks >= max_stacks { 1 } else { 0 })
    } else if class_id == CLASS_ASSASSIN {
        if target_hp_ratio <= 0.30 {
            (1.35, 1)
        } else {
            (1.0 + ratio * 0.18, 0)
        }
    } else {
        // CLASS_BERSERKER
        let mut missing_hp = 1.0 - player_hp_ratio;
        if missing_hp < 0.0 {
            missing_hp = 0.0;
        }
        (1.0 + missing_hp * 0.65, if missing_hp >= 0.5 { 1 } else { 0 })
    };

    arena.c_scratch_f[0] = mult;
    arena.c_scratch_i[0] = special;
}

/// Computes damage after defense/poise multiplier, poise break / windup interrupt transitions,
/// and armor-weighted knockback displacement.
///
/// Outputs:
/// - Return value: final integer damage (`>= 1`)
/// - `c_scratch_f[0]`: `new_hp`
/// - `c_scratch_f[1]`: `new_stagger`
/// - `c_scratch_f[2]`: `kb_dx`
/// - `c_scratch_f[3]`: `kb_dz`
/// - `c_scratch_f[4]`: `kb_mag`
/// - `c_scratch_i[0]`: `new_state`
/// - `c_scratch_i[1]`: `poise_broken` (`0|1`)
/// - `c_scratch_i[2]`: `interrupted_windup` (`0|1`)
#[inline]
#[allow(clippy::too_many_arguments)]
pub fn compute_damage_and_stagger_impl(
    arena: &mut KernelArena,
    raw_dmg: f32,
    stagger_amt: f32,
    kb_dir_x: f32,
    kb_dir_z: f32,
    kb_force: f32,
    cur_state: i32,
    cur_hp: f32,
    cur_stagger: f32,
    max_stagger: f32,
    is_heavy_armored: i32,
) -> i32 {
    let is_broken = cur_state == ZSTATE_STAGGERED;
    let dmg_mult = if is_broken { 1.35 } else { 1.0 };
    let mut dmg = round_half_up_i32(raw_dmg * dmg_mult - ENEMY_FLAT_DEFENSE);
    if dmg < 1 {
        dmg = 1;
    }

    let new_hp = cur_hp - (dmg as f32);
    let mut new_stagger = cur_stagger;
    let mut new_state = cur_state;
    let mut poise_broken = 0;
    let mut interrupted_windup = 0;

    if !is_broken && new_hp > 0.0 {
        new_stagger += stagger_amt;
        if new_stagger >= max_stagger {
            new_stagger = max_stagger;
            new_state = ZSTATE_STAGGERED;
            poise_broken = 1;
        } else if is_heavy_armored == 0 && cur_state == ZSTATE_WINDUP {
            new_state = ZSTATE_CHASE;
            interrupted_windup = 1;
        }
    }

    let kb_resist = if new_state == ZSTATE_STAGGERED {
        1.6
    } else if is_heavy_armored != 0 {
        if new_state == ZSTATE_WINDUP || new_state == ZSTATE_CHARGE {
            0.12
        } else {
            0.48
        }
    } else {
        1.35
    };

    let kb = kb_force * kb_resist;
    let (kb_x, kb_z) = if kb > 0.02 {
        (kb_dir_x * kb, kb_dir_z * kb)
    } else {
        (0.0, 0.0)
    };

    arena.c_scratch_f[0] = new_hp;
    arena.c_scratch_f[1] = new_stagger;
    arena.c_scratch_f[2] = kb_x;
    arena.c_scratch_f[3] = kb_z;
    arena.c_scratch_f[4] = kb;
    arena.c_scratch_i[0] = new_state;
    arena.c_scratch_i[1] = poise_broken;
    arena.c_scratch_i[2] = interrupted_windup;
    dmg
}

/// Computes incoming player damage after modifiers and defense mitigation.
#[inline]
pub fn compute_player_damage_taken_impl(
    amount: f32,
    mods_dmg_taken: f32,
    stats_dmg_taken_mult: f32,
    def: f32,
) -> i32 {
    let raw = amount * mods_dmg_taken * stats_dmg_taken_mult * (100.0 / (100.0 + def));
    let mut dmg = round_half_up_i32(raw);
    if dmg < 1 {
        dmg = 1;
    }
    dmg
}

/// Bulk melee arc hit-detection across `z_x`, `z_z`, `z_rad` in reverse index order
/// (matching splice-safe iteration). Writes hits into `c_hit_idx`, `c_hit_dir_x`, `c_hit_dir_z`.
#[inline]
pub fn evaluate_melee_arc_hits_impl(
    arena: &mut KernelArena,
    count: i32,
    px: f32,
    pz: f32,
    face_x: f32,
    face_z: f32,
    range: f32,
    arc_cos: f32,
) -> i32 {
    let n = count.clamp(0, MAX_ZOMBIES as i32);
    let mut hits = 0_i32;
    let mut i = n - 1;
    while i >= 0 {
        let iu = i as usize;
        let dx = arena.z_x[iu] - px;
        let dz = arena.z_z[iu] - pz;
        let dist = crate::fast_sqrt(dx * dx + dz * dz);
        if dist <= range + arena.z_rad[iu] {
            let mut dir_x = dx;
            let mut dir_z = dz;
            let mut in_arc = true;
            if dist > 0.05 {
                dir_x = dx / dist;
                dir_z = dz / dist;
                let dot = dir_x * face_x + dir_z * face_z;
                if dot < arc_cos && dist > 1.8 {
                    in_arc = false;
                }
            }
            if in_arc {
                let hu = hits as usize;
                arena.c_hit_idx[hu] = i;
                arena.c_hit_dir_x[hu] = dir_x;
                arena.c_hit_dir_z[hu] = dir_z;
                hits += 1;
            }
        }
        i -= 1;
    }
    hits
}

/// Finds the closest living zombie within `max_range_sq` of `(src_x, src_z)`, skipping `src_idx`.
#[inline]
pub fn find_nearest_chain_target_impl(
    arena: &KernelArena,
    count: i32,
    src_idx: i32,
    src_x: f32,
    src_z: f32,
    max_range_sq: f32,
) -> i32 {
    let n = count.clamp(0, MAX_ZOMBIES as i32);
    let mut best_idx = -1_i32;
    let mut best_d_sq = max_range_sq;
    let mut i = 0_i32;
    while i < n {
        if i != src_idx {
            let iu = i as usize;
            if arena.z_hp[iu] > 0.0 {
                let dx = arena.z_x[iu] - src_x;
                let dz = arena.z_z[iu] - src_z;
                let d_sq = dx * dx + dz * dz;
                if d_sq < best_d_sq {
                    best_d_sq = d_sq;
                    best_idx = i;
                }
            }
        }
        i += 1;
    }
    best_idx
}

/// Maps current combo count to tier index (0=C, 1=B, 2=A, 3=S, 4=SS, 5=SSS).
#[inline]
pub fn get_combo_tier_index_impl(combo: i32) -> i32 {
    if combo >= 25 {
        5
    } else if combo >= 16 {
        4
    } else if combo >= 10 {
        3
    } else if combo >= 6 {
        2
    } else if combo >= 3 {
        1
    } else {
        0
    }
}
