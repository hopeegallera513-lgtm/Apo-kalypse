use crate::{clamp_i32, fast_sin_cos, fast_sqrt, KernelArena, MAX_ZOMBIES};

pub const ZKIND_SHAMBLER: i32 = 0;
pub const ZKIND_STALKER: i32 = 1;
pub const ZKIND_BLOAT: i32 = 2;
pub const ZKIND_HUSK: i32 = 3;
pub const ZKIND_SHRIEKER: i32 = 4;
pub const ZKIND_BOSS: i32 = 5;

pub const ZSTATE_WANDER: i32 = 0;
pub const ZSTATE_CHASE: i32 = 1;
pub const ZSTATE_WINDUP: i32 = 2;
pub const ZSTATE_CHARGE: i32 = 3;
pub const ZSTATE_RECOVERY: i32 = 4;
pub const ZSTATE_STAGGERED: i32 = 5;

pub const ZFLAG_SKILL_TOGGLE: i32 = 1;
pub const ZFLAG_BOSS_SUMMONED_HALF: i32 = 2;

// Action output bitmask emitted by `step_monster_ai`
pub const ZACT_NONE: i32 = 0;
pub const ZACT_FIRE_ACID: i32 = 1;
pub const ZACT_NECROTIC_WAIL: i32 = 2;
pub const ZACT_FIRE_BONE_VOLLEY: i32 = 3;
pub const ZACT_GROUND_SLAM: i32 = 4;
pub const ZACT_CLAW_STRIKE: i32 = 5;
pub const ZACT_CHARGE_HIT: i32 = 6;
pub const ZACT_MASK_CODE: i32 = 0x0F;
pub const ZACT_BIT_BOSS_SUMMON: i32 = 0x100;
pub const ZACT_BIT_TELEGRAPH_VIS: i32 = 0x200;

const PLAYER_RADIUS: f32 = 0.85;
const PI: f32 = core::f32::consts::PI;
const TAU: f32 = core::f32::consts::TAU;

#[inline(always)]
pub(crate) fn xorshift32(state: &mut u32) -> f32 {
    let mut x = if *state == 0 { 0x9E37_79B9 } else { *state };
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    *state = x;
    ((x >> 8) as f32) * (1.0 / 16777216.0)
}

/// Fast pure-f32 atan2(y, x) accurate to < 0.002 rad (matching Math.atan2(dx, dz) for yaw).
#[inline(always)]
pub fn fast_atan2(y: f32, x: f32) -> f32 {
    let ax = if x < 0.0 { -x } else { x };
    let ay = if y < 0.0 { -y } else { y };
    if ax < 1e-6 && ay < 1e-6 {
        return 0.0;
    }
    let min_v = if ax < ay { ax } else { ay };
    let max_v = if ax > ay { ax } else { ay };
    let a = min_v / max_v;
    let s = a * a;
    let mut r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
    if ay > ax {
        r = 1.57079637 - r;
    }
    if x < 0.0 {
        r = PI - r;
    }
    if y < 0.0 {
        r = -r;
    }
    r
}

/// Bulk Monster AI Finite-State Machine + Swarm Director + Steering (with optional flow-field nav).
/// Processes all `count` monsters in linear memory with zero heap allocations.
pub fn step_monster_ai_impl(
    a: &mut KernelArena,
    count: i32,
    dt: f32,
    player_x: f32,
    player_z: f32,
    player_invuln: i32,
    wave: i32,
    rng_seed: u32,
    use_flow_field: i32,
) -> u32 {
    let n = clamp_i32(count, 0, MAX_ZOMBIES as i32) as usize;
    if n == 0 {
        return rng_seed;
    }

    let mut rng = rng_seed;

    // Pass 1: Swarm Director token budgets (max 2 melee, 1 ranged, 4 inner melee slots)
    let mut active_melee_tokens: i32 = 0;
    let mut active_ranged_tokens: i32 = 0;
    let mut inner_melee_slots: i32 = 0;

    for i in 0..n {
        let kind = a.z_kind[i];
        let st = a.z_state[i];
        let is_ranged = kind == ZKIND_BLOAT || kind == ZKIND_SHRIEKER;
        if st == ZSTATE_WINDUP || st == ZSTATE_CHARGE {
            if is_ranged {
                active_ranged_tokens += 1;
            } else {
                active_melee_tokens += 1;
            }
        }
        if !is_ranged {
            let dx = player_x - a.z_x[i];
            let dz = player_z - a.z_z[i];
            if dx * dx + dz * dz < 17.64 {
                inner_melee_slots += 1;
            }
        }
    }

    let nav_cols = a.nav_meta[0];
    let nav_rows = a.nav_meta[1];
    let nav_ready = use_flow_field != 0 && nav_cols > 0 && nav_rows > 0;
    let nav_min_x = a.nav_meta_f[0];
    let nav_min_z = a.nav_meta_f[1];
    let nav_inv_cell = a.nav_meta_f[3];

    // Pass 2: Per-monster state machine & steering (descending index order matches TS loop)
    let mut i = n;
    while i > 0 {
        i -= 1;

        let kind = a.z_kind[i];
        let mut st = a.z_state[i];
        let mut flags = a.z_flags[i];
        let mut action: i32 = ZACT_NONE;

        let wail_active = a.z_wail_buff_timer[i] > 0.0;
        if wail_active {
            let next_w = a.z_wail_buff_timer[i] - dt;
            a.z_wail_buff_timer[i] = if next_w > 0.0 { next_w } else { 0.0 };
        }
        if a.z_attack_cd[i] > 0.0 {
            a.z_attack_cd[i] -= dt * if wail_active { 1.25 } else { 1.0 };
        }

        // Boss 50% HP horde summon trigger
        if kind == ZKIND_BOSS
            && (flags & ZFLAG_BOSS_SUMMONED_HALF) == 0
            && a.z_hp[i] > 0.0
            && a.z_hp[i] <= a.z_max_hp[i] * 0.5
        {
            flags |= ZFLAG_BOSS_SUMMONED_HALF;
            action |= ZACT_BIT_BOSS_SUMMON;
        }

        let zx = a.z_x[i];
        let zz = a.z_z[i];
        let zrad = a.z_rad[i];
        let raw_dx = player_x - zx;
        let raw_dz = player_z - zz;
        let dist_sq = raw_dx * raw_dx + raw_dz * raw_dz;
        let dist_to_player = fast_sqrt(dist_sq);
        let effective_speed = a.z_speed[i] * if wail_active { 1.25 } else { 1.0 };
        let mut move_spd: f32 = 0.0;
        let mut tele_scale: f32 = 0.0;

        if st == ZSTATE_STAGGERED {
            a.z_stagger_timer[i] -= dt;
            if a.z_stagger_timer[i] <= 0.0 {
                st = ZSTATE_CHASE;
                a.z_attack_cd[i] = 0.4;
            }
        } else if st == ZSTATE_RECOVERY {
            a.z_recovery_timer[i] -= dt;
            if a.z_recovery_timer[i] <= 0.0 {
                st = ZSTATE_CHASE;
            }
        } else if st == ZSTATE_CHARGE {
            a.z_windup_timer[i] -= dt;
            let charge_spd = if kind == ZKIND_STALKER {
                11.2
            } else if kind == ZKIND_BOSS {
                13.2
            } else {
                10.2
            };
            move_spd = charge_spd;
            let lx = a.z_lunge_x[i];
            let lz = a.z_lunge_z[i];
            a.z_x[i] = zx + lx * charge_spd * dt;
            a.z_z[i] = zz + lz * charge_spd * dt;
            a.z_rot_y[i] = fast_atan2(lx, lz);
            if dist_to_player <= zrad + PLAYER_RADIUS + 0.65 && player_invuln == 0 {
                action = (action & !ZACT_MASK_CODE) | ZACT_CHARGE_HIT;
                a.z_windup_timer[i] = 0.0;
            }
            if a.z_windup_timer[i] <= 0.0 {
                st = ZSTATE_RECOVERY;
                a.z_recovery_timer[i] = if kind == ZKIND_STALKER { 0.55 } else { 0.72 };
                a.z_attack_cd[i] = if kind == ZKIND_STALKER { 1.85 } else { 2.1 };
            }
        } else if st == ZSTATE_WINDUP {
            a.z_windup_timer[i] -= dt;
            let total = if kind == ZKIND_BOSS {
                1.05
            } else if kind == ZKIND_SHRIEKER {
                0.72
            } else {
                0.62
            };
            let mut progress = 1.0 - a.z_windup_timer[i] / total;
            if progress < 0.0 {
                progress = 0.0;
            } else if progress > 1.0 {
                progress = 1.0;
            }
            tele_scale = 0.55 + progress * 0.55;
            action |= ZACT_BIT_TELEGRAPH_VIS;

            if a.z_windup_timer[i] <= 0.0 {
                action &= !ZACT_BIT_TELEGRAPH_VIS;
                if kind == ZKIND_BLOAT {
                    if dist_to_player > 0.1 {
                        a.z_lunge_x[i] = raw_dx / dist_to_player;
                        a.z_lunge_z[i] = raw_dz / dist_to_player;
                        action = (action & !ZACT_MASK_CODE) | ZACT_FIRE_ACID;
                    }
                    a.z_attack_cd[i] = 2.6;
                    st = ZSTATE_RECOVERY;
                    a.z_recovery_timer[i] = 0.58;
                } else if kind == ZKIND_SHRIEKER {
                    flags ^= ZFLAG_SKILL_TOGGLE;
                    if (flags & ZFLAG_SKILL_TOGGLE) != 0 {
                        // Necrotic Wail: apply 5s buff directly in linear memory
                        for k in 0..n {
                            let adx = a.z_x[k] - zx;
                            let adz = a.z_z[k] - zz;
                            if adx * adx + adz * adz <= 42.25 {
                                a.z_wail_buff_timer[k] = 5.0;
                            }
                        }
                        action = (action & !ZACT_MASK_CODE) | ZACT_NECROTIC_WAIL;
                    } else if dist_to_player > 0.1 {
                        a.z_lunge_x[i] = raw_dx / dist_to_player;
                        a.z_lunge_z[i] = raw_dz / dist_to_player;
                        action = (action & !ZACT_MASK_CODE) | ZACT_FIRE_BONE_VOLLEY;
                    }
                    a.z_attack_cd[i] = 2.5;
                    st = ZSTATE_RECOVERY;
                    a.z_recovery_timer[i] = 0.55;
                } else if kind == ZKIND_STALKER {
                    if dist_to_player > 0.1 {
                        a.z_lunge_x[i] = raw_dx / dist_to_player;
                        a.z_lunge_z[i] = raw_dz / dist_to_player;
                    }
                    st = ZSTATE_CHARGE;
                    a.z_windup_timer[i] = 0.42;
                } else if kind == ZKIND_HUSK || kind == ZKIND_BOSS {
                    if (flags & ZFLAG_SKILL_TOGGLE) != 0 {
                        if dist_to_player > 0.1 {
                            a.z_lunge_x[i] = raw_dx / dist_to_player;
                            a.z_lunge_z[i] = raw_dz / dist_to_player;
                        }
                        st = ZSTATE_CHARGE;
                        a.z_windup_timer[i] = if kind == ZKIND_BOSS { 0.65 } else { 0.5 };
                    } else {
                        action = (action & !ZACT_MASK_CODE) | ZACT_GROUND_SLAM;
                        a.z_attack_cd[i] = if kind == ZKIND_BOSS { 1.95 } else { 1.75 };
                        st = ZSTATE_RECOVERY;
                        a.z_recovery_timer[i] = if kind == ZKIND_BOSS { 0.72 } else { 0.62 };
                    }
                } else {
                    if dist_to_player <= zrad + 2.05 && player_invuln == 0 {
                        action = (action & !ZACT_MASK_CODE) | ZACT_CLAW_STRIKE;
                    }
                    a.z_attack_cd[i] = 1.3;
                    st = ZSTATE_RECOVERY;
                    a.z_recovery_timer[i] = 0.45;
                }
            }
        } else if (kind == ZKIND_BLOAT || kind == ZKIND_SHRIEKER)
            && dist_to_player < 13.5
            && dist_to_player > 4.2
            && a.z_attack_cd[i] <= 0.0
            && active_ranged_tokens < 1
        {
            active_ranged_tokens += 1;
            st = ZSTATE_WINDUP;
            a.z_windup_timer[i] = if kind == ZKIND_SHRIEKER { 0.72 } else { 0.66 };
            if dist_to_player > 0.05 {
                a.z_rot_y[i] = fast_atan2(raw_dx, raw_dz);
            }
        } else if kind == ZKIND_STALKER
            && dist_to_player >= 2.3
            && dist_to_player <= 6.2
            && a.z_attack_cd[i] <= 0.0
            && active_melee_tokens < 2
        {
            active_melee_tokens += 1;
            st = ZSTATE_WINDUP;
            a.z_windup_timer[i] = 0.52;
            if dist_to_player > 0.05 {
                a.z_rot_y[i] = fast_atan2(raw_dx, raw_dz);
            }
        } else if (kind == ZKIND_HUSK || kind == ZKIND_BOSS)
            && dist_to_player < (if kind == ZKIND_BOSS { 11.0 } else { 8.0 })
            && a.z_attack_cd[i] <= 0.0
            && active_melee_tokens < 2
        {
            active_melee_tokens += 1;
            let do_charge = dist_to_player > (if kind == ZKIND_BOSS { 4.8 } else { 3.6 });
            if do_charge {
                flags |= ZFLAG_SKILL_TOGGLE;
            } else {
                flags &= !ZFLAG_SKILL_TOGGLE;
            }
            st = ZSTATE_WINDUP;
            a.z_windup_timer[i] = if do_charge {
                0.72
            } else if kind == ZKIND_BOSS {
                1.05
            } else {
                0.72
            };
            if dist_to_player > 0.05 {
                a.z_rot_y[i] = fast_atan2(raw_dx, raw_dz);
            }
        } else if dist_to_player
            < (if kind == ZKIND_HUSK {
                2.8
            } else if kind == ZKIND_BOSS {
                3.5
            } else {
                2.1
            })
            && a.z_attack_cd[i] <= 0.0
            && active_melee_tokens < 2
        {
            active_melee_tokens += 1;
            flags &= !ZFLAG_SKILL_TOGGLE;
            st = ZSTATE_WINDUP;
            a.z_windup_timer[i] = if kind == ZKIND_BOSS {
                1.0
            } else if kind == ZKIND_HUSK {
                0.7
            } else {
                0.48
            };
            if dist_to_player > 0.05 {
                a.z_rot_y[i] = fast_atan2(raw_dx, raw_dz);
            }
        } else if dist_to_player < 48.0 || kind == ZKIND_BOSS || wave >= 1 {
            st = ZSTATE_CHASE;
        } else {
            st = ZSTATE_WANDER;
        }

        // Locomotion & Steering
        if st == ZSTATE_WANDER {
            a.z_wander_timer[i] -= dt;
            if a.z_wander_timer[i] <= 0.0 {
                a.z_wander_angle[i] = xorshift32(&mut rng) * TAU;
                a.z_wander_timer[i] = 1.6 + xorshift32(&mut rng) * 2.5;
            }
            let (vz, vx) = fast_sin_cos(a.z_wander_angle[i]);
            move_spd = 1.8;
            a.z_x[i] = zx + vx * move_spd * dt;
            a.z_z[i] = zz + vz * move_spd * dt;
            a.z_rot_y[i] = fast_atan2(vx, vz);
        } else if st == ZSTATE_CHASE && dist_to_player > 0.05 {
            let mut dir_x = raw_dx / dist_to_player;
            let mut dir_z = raw_dz / dist_to_player;

            // Blend with WASM flow-field pathfinding direction when chasing at > 5.5m
            if nav_ready && dist_to_player > 5.5 {
                let nc = clamp_i32(crate::floor_f32((zx - nav_min_x) * nav_inv_cell) as i32, 0, nav_cols - 1);
                let nr = clamp_i32(crate::floor_f32((zz - nav_min_z) * nav_inv_cell) as i32, 0, nav_rows - 1);
                let nidx = (nr * nav_cols + nc) as usize;
                let fx = a.nav_flow_x[nidx];
                let fz = a.nav_flow_z[nidx];
                if fx * fx + fz * fz > 0.25 {
                    dir_x = fx;
                    dir_z = fz;
                }
            }

            let flank_sign = a.z_flank_sign[i];
            let tan_x = -dir_z * flank_sign;
            let tan_z = dir_x * flank_sign;

            if kind == ZKIND_BLOAT || kind == ZKIND_SHRIEKER {
                let pref_dist = if kind == ZKIND_BLOAT { 8.5 } else { 7.0 };
                let radial_factor = if dist_to_player < pref_dist - 2.2 {
                    -0.65
                } else if dist_to_player > pref_dist + 2.5 {
                    1.0
                } else {
                    0.15
                };
                let vx = dir_x * radial_factor + tan_x * 0.45;
                let vz = dir_z * radial_factor + tan_z * 0.45;
                let v_len = fast_sqrt(vx * vx + vz * vz);
                let inv_v = if v_len > 1e-4 { 1.0 / v_len } else { 1.0 };
                let abs_rad = if radial_factor < 0.0 { -radial_factor } else { radial_factor };
                move_spd = effective_speed * if abs_rad > 0.4 { 1.0 } else { 0.55 };
                a.z_x[i] = zx + vx * inv_v * move_spd * dt;
                a.z_z[i] = zz + vz * inv_v * move_spd * dt;
                a.z_rot_y[i] = fast_atan2(raw_dx, raw_dz);
            } else if kind == ZKIND_STALKER {
                a.z_flank_switch[i] -= dt;
                if a.z_flank_switch[i] <= 0.0 {
                    a.z_flank_switch[i] = 1.1 + xorshift32(&mut rng) * 1.1;
                    a.z_flank_sign[i] = -flank_sign;
                }
                let flank_blend = if dist_to_player > 3.2 && dist_to_player < 16.0 {
                    0.65
                } else {
                    0.15
                };
                let vx = dir_x + tan_x * flank_blend;
                let vz = dir_z + tan_z * flank_blend;
                let v_len = fast_sqrt(vx * vx + vz * vz);
                let inv_v = if v_len > 1e-4 { 1.0 / v_len } else { 1.0 };
                move_spd = effective_speed;
                a.z_x[i] = zx + vx * inv_v * move_spd * dt;
                a.z_z[i] = zz + vz * inv_v * move_spd * dt;
                a.z_rot_y[i] = fast_atan2(vx, vz);
            } else {
                let hold_outer =
                    dist_to_player > 4.2 && dist_to_player < 6.6 && inner_melee_slots >= 4 && kind != ZKIND_BOSS;
                let vx = if hold_outer { tan_x } else { dir_x };
                let vz = if hold_outer { tan_z } else { dir_z };
                move_spd = if hold_outer { effective_speed * 0.72 } else { effective_speed };
                a.z_x[i] = zx + vx * move_spd * dt;
                a.z_z[i] = zz + vz * move_spd * dt;
                a.z_rot_y[i] = fast_atan2(dir_x, dir_z);
            }
        }

        a.z_state[i] = st;
        a.z_flags[i] = flags;
        a.z_move_spd[i] = move_spd;
        a.z_action_out[i] = action;
        a.z_telegraph_scale[i] = tele_scale;
    }

    rng
}
