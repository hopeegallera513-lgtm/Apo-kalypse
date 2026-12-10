//! System 6: Entity Updates & Game Simulation Kernels.
//!
//! Bulk linear-memory integrators for projectiles, EXP magnet orbs, corrosive
//! bile pools, and street pickups operating directly on `KernelArena` SoA arrays.

use crate::{
    clamp_i32, collision::is_inside_plaza_impl, fast_sin_cos, fast_sqrt, ground_elevation,
    KernelArena, MAX_BILE_POOLS, MAX_ORBS, MAX_PICKUPS, MAX_PROJS, MAX_ZOMBIES,
};

pub const PR_FLAG_FROM_ENEMY: i32 = 1;
pub const PR_FLAG_HAS_PRIOR_HITS: i32 = 2;

pub const PR_EVT_NONE: i32 = 0;
pub const PR_EVT_EXPIRED: i32 = 1;
pub const PR_EVT_HIT_PLAZA: i32 = 2;
pub const PR_EVT_HIT_PLAYER: i32 = 4;
pub const PR_EVT_IN_PLAZA: i32 = 8;
pub const PR_EVT_HIT_ZOMBIE: i32 = 16;
pub const PR_EVT_MULTI_CANDIDATE: i32 = 32;

pub const BP_EVT_NONE: i32 = 0;
pub const BP_EVT_EXPIRED: i32 = 1;
pub const BP_EVT_DAMAGE: i32 = 2;

/// Bulk projectile kinematics, lifetime decay, Plaza boundary check, player collision,
/// and player-projectile vs living-zombie collision broadphase/narrowphase.
pub fn step_projectiles_impl(
    a: &mut KernelArena,
    proj_count: i32,
    z_count: i32,
    dt: f32,
    px: f32,
    pz: f32,
    player_rad: f32,
) {
    let n = clamp_i32(proj_count, 0, MAX_PROJS as i32) as usize;
    let zn = clamp_i32(z_count, 0, MAX_ZOMBIES as i32) as usize;

    for i in 0..n {
        let life = a.pr_life[i] - dt;
        a.pr_life[i] = life;

        let x = a.pr_x[i] + a.pr_vx[i] * dt;
        let z = a.pr_z[i] + a.pr_vz[i] * dt;
        a.pr_x[i] = x;
        a.pr_z[i] = z;

        let flags = a.pr_flags[i];
        let from_enemy = (flags & PR_FLAG_FROM_ENEMY) != 0;

        if life <= 0.0 || a.pr_pierce[i] <= 0 {
            let mut evt = PR_EVT_EXPIRED;
            if from_enemy && is_inside_plaza_impl(x, z, 0.5) != 0 {
                evt |= PR_EVT_IN_PLAZA;
            }
            a.pr_event_out[i] = evt;
            a.pr_hit_z_idx[i] = -1;
            continue;
        }

        if from_enemy {
            if is_inside_plaza_impl(x, z, 0.5) != 0 {
                a.pr_event_out[i] = PR_EVT_HIT_PLAZA;
                a.pr_hit_z_idx[i] = -1;
                continue;
            }
            let dx = px - x;
            let dz = pz - z;
            let r_sum = a.pr_rad[i] + player_rad;
            if dx * dx + dz * dz <= r_sum * r_sum {
                a.pr_event_out[i] = PR_EVT_HIT_PLAYER;
            } else {
                a.pr_event_out[i] = PR_EVT_NONE;
            }
            a.pr_hit_z_idx[i] = -1;
            continue;
        }

        // Player projectile vs living zombies
        let pr_r = a.pr_rad[i];
        let has_prior = (flags & PR_FLAG_HAS_PRIOR_HITS) != 0;
        let mut first_hit: i32 = -1;
        let mut evt = PR_EVT_NONE;

        for j in 0..zn {
            if a.z_hp[j] <= 0.0 {
                continue;
            }
            let dx = a.z_x[j] - x;
            let dz = a.z_z[j] - z;
            let max_r = pr_r + a.z_rad[j];
            if dx * dx + dz * dz <= max_r * max_r {
                if has_prior {
                    evt |= PR_EVT_MULTI_CANDIDATE;
                    break;
                }
                if first_hit == -1 {
                    first_hit = j as i32;
                    evt |= PR_EVT_HIT_ZOMBIE;
                    if a.pr_pierce[i] <= 1 {
                        break;
                    }
                } else {
                    evt |= PR_EVT_MULTI_CANDIDATE;
                    break;
                }
            }
        }

        a.pr_event_out[i] = evt;
        a.pr_hit_z_idx[i] = first_hit;
    }
}

/// Bulk EXP orb bobbing, player magnetic pull, and pickup threshold detection.
/// Returns the number of collected orbs this step.
pub fn step_exp_orbs_impl(
    a: &mut KernelArena,
    count: i32,
    dt: f32,
    px: f32,
    pz: f32,
    mag_radius: f32,
) -> i32 {
    let n = clamp_i32(count, 0, MAX_ORBS as i32) as usize;
    let mut collected = 0i32;

    for i in 0..n {
        let phase = a.orb_phase[i] + dt * 3.5;
        a.orb_phase[i] = phase;
        let (sin_p, _) = fast_sin_cos(phase);
        a.orb_y[i] = 0.45 + sin_p * 0.15;

        let dx = px - a.orb_x[i];
        let dz = pz - a.orb_z[i];
        let dist = fast_sqrt(dx * dx + dz * dz);

        if dist < mag_radius {
            let raw_spd = (mag_radius - dist) * 3.5 + 7.0;
            let speed = if raw_spd > 8.0 { raw_spd } else { 8.0 };
            let denom = if dist > 0.1 { dist } else { 0.1 };
            let step = (speed * dt) / denom;
            a.orb_x[i] += dx * step;
            a.orb_z[i] += dz * step;
        }

        if dist < 1.35 {
            a.orb_collected[i] = 1;
            collected += 1;
        } else {
            a.orb_collected[i] = 0;
        }
    }

    collected
}

/// Bulk corrosive bile pool lifetime, tick cooldown, and player damage hazard detection.
/// Returns total non-zero event count.
pub fn step_bile_pools_impl(
    a: &mut KernelArena,
    count: i32,
    dt: f32,
    px: f32,
    pz: f32,
    player_rad: f32,
    player_invuln: i32,
) -> i32 {
    let n = clamp_i32(count, 0, MAX_BILE_POOLS as i32) as usize;
    let mut events = 0i32;

    for i in 0..n {
        let life = a.bp_life[i] - dt;
        a.bp_life[i] = life;
        if life <= 0.0 {
            a.bp_event_out[i] = BP_EVT_EXPIRED;
            events += 1;
            continue;
        }

        let mut cd = a.bp_tick_cd[i];
        if cd > 0.0 {
            cd -= dt;
            a.bp_tick_cd[i] = cd;
        }

        a.bp_event_out[i] = BP_EVT_NONE;
        if cd <= 0.0 && player_invuln == 0 {
            let dx = px - a.bp_x[i];
            let dz = pz - a.bp_z[i];
            let r = a.bp_rad[i] + player_rad * 0.4;
            if dx * dx + dz * dz <= r * r {
                a.bp_tick_cd[i] = 0.7;
                a.bp_event_out[i] = BP_EVT_DAMAGE;
                events += 1;
            }
        }
    }

    events
}

/// Bulk street pickup phase bobbing, ground elevation, and collection detection.
/// Returns total collected pickups this step.
pub fn step_pickups_impl(
    a: &mut KernelArena,
    count: i32,
    dt: f32,
    px: f32,
    pz: f32,
) -> i32 {
    let n = clamp_i32(count, 0, MAX_PICKUPS as i32) as usize;
    let mut collected = 0i32;

    for i in 0..n {
        let phase = a.pk_phase[i] + dt * 3.0;
        a.pk_phase[i] = phase;
        let x = a.pk_x[i];
        let z = a.pk_z[i];
        let (sin_p, _) = fast_sin_cos(phase);
        a.pk_y[i] = ground_elevation(x, z) + 0.25 + sin_p * 0.22;

        let dx = x - px;
        let dz = z - pz;
        if dx * dx + dz * dz < 3.4225 {
            a.pk_collected[i] = 1;
            collected += 1;
        } else {
            a.pk_collected[i] = 0;
        }
    }

    collected
}
