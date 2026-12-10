use crate::{
    clamp_i32, fast_sqrt, floor_f32, KernelArena, MAX_COLLIDERS, MAX_COL_CELLS, MAX_COL_ENTRIES,
    MAX_ZOMBIES,
};

pub const WORLD_MIN_X: f32 = -168.0;
pub const WORLD_MAX_X: f32 = 178.0;
pub const WORLD_MIN_Z: f32 = -216.0;
pub const WORLD_MAX_Z: f32 = 304.0;

// Plaza Safe Zone polygon: x in [-52, 56], z in [-49.5, 49.5]
pub const PLAZA_MIN_X: f32 = -52.0;
pub const PLAZA_MAX_X: f32 = 56.0;
pub const PLAZA_MIN_Z: f32 = -49.5;
pub const PLAZA_MAX_Z: f32 = 49.5;

#[inline(always)]
pub fn is_inside_plaza_impl(x: f32, z: f32, pad: f32) -> i32 {
    if PLAZA_MIN_Z - z > pad {
        return 0;
    }
    if x - PLAZA_MAX_X > pad {
        return 0;
    }
    if z - PLAZA_MAX_Z > pad {
        return 0;
    }
    if PLAZA_MIN_X - x > pad {
        return 0;
    }
    1
}

/// Builds the static OBB spatial hash grid in linear memory from `col_cx..col_rotated`.
pub fn rebuild_collider_grid_impl(
    a: &mut KernelArena,
    count: i32,
    cell_size: f32,
    min_x: f32,
    min_z: f32,
    cols: i32,
    rows: i32,
) {
    let n = clamp_i32(count, 0, MAX_COLLIDERS as i32);
    let safe_cols = clamp_i32(cols, 1, 64);
    let safe_rows = clamp_i32(rows, 1, 64);
    let total_cells = clamp_i32(safe_cols * safe_rows, 1, MAX_COL_CELLS as i32) as usize;
    let inv_cell = if cell_size > 0.0 { 1.0 / cell_size } else { 1.0 / 16.0 };

    a.col_meta[0] = n;
    a.col_meta[1] = safe_cols;
    a.col_meta[2] = safe_rows;
    a.col_meta[3] = 1; // currentStamp
    a.col_meta_f[0] = min_x;
    a.col_meta_f[1] = min_z;
    a.col_meta_f[2] = inv_cell;

    for c in 0..total_cells {
        a.col_cell_head[c] = -1;
    }
    for i in 0..(n as usize) {
        a.col_visit_stamp[i] = 0;
    }

    let mut entry_cursor: usize = 0;
    for i in 0..(n as usize) {
        let cx = a.col_cx[i];
        let cz = a.col_cz[i];
        let hx = a.col_aabb_hx[i];
        let hz = a.col_aabb_hz[i];

        let min_c = clamp_i32(floor_f32((cx - hx - min_x) * inv_cell) as i32, 0, safe_cols - 1);
        let max_c = clamp_i32(floor_f32((cx + hx - min_x) * inv_cell) as i32, 0, safe_cols - 1);
        let min_r = clamp_i32(floor_f32((cz - hz - min_z) * inv_cell) as i32, 0, safe_rows - 1);
        let max_r = clamp_i32(floor_f32((cz + hz - min_z) * inv_cell) as i32, 0, safe_rows - 1);

        for r in min_r..=max_r {
            let row_off = r * safe_cols;
            for c in min_c..=max_c {
                let cell = (row_off + c) as usize;
                if cell < total_cells && entry_cursor < MAX_COL_ENTRIES {
                    a.col_entry_idx[entry_cursor] = i as i32;
                    a.col_entry_next[entry_cursor] = a.col_cell_head[cell];
                    a.col_cell_head[cell] = entry_cursor as i32;
                    entry_cursor += 1;
                }
            }
        }
    }
}

/// Resolves circle `(x, z, radius)` against world bounds, static OBB spatial grid, and optional Plaza Safe Zone.
/// Outputs resolved coordinates into `a.col_meta_f[3]` (x) and `a.col_meta_f[4]` (z).
pub fn resolve_circle_collision_impl(
    a: &mut KernelArena,
    x_in: f32,
    z_in: f32,
    radius: f32,
    block_plaza: i32,
) {
    let mut px = x_in;
    let mut pz = z_in;

    let lo_x = WORLD_MIN_X + radius;
    let hi_x = WORLD_MAX_X - radius;
    let lo_z = WORLD_MIN_Z + radius;
    let hi_z = WORLD_MAX_Z - radius;
    if px < lo_x {
        px = lo_x;
    } else if px > hi_x {
        px = hi_x;
    }
    if pz < lo_z {
        pz = lo_z;
    } else if pz > hi_z {
        pz = hi_z;
    }

    let n = a.col_meta[0];
    let cols = a.col_meta[1];
    let rows = a.col_meta[2];

    if n > 0 && cols > 0 && rows > 0 {
        let min_x = a.col_meta_f[0];
        let min_z = a.col_meta_f[1];
        let inv_cell = a.col_meta_f[2];
        let total_cells = clamp_i32(cols * rows, 1, MAX_COL_CELLS as i32);

        let min_c = clamp_i32(floor_f32((px - radius - 0.5 - min_x) * inv_cell) as i32, 0, cols - 1);
        let max_c = clamp_i32(floor_f32((px + radius + 0.5 - min_x) * inv_cell) as i32, 0, cols - 1);
        let min_r = clamp_i32(floor_f32((pz - radius - 0.5 - min_z) * inv_cell) as i32, 0, rows - 1);
        let max_r = clamp_i32(floor_f32((pz + radius + 0.5 - min_z) * inv_cell) as i32, 0, rows - 1);
        let r_sq = radius * radius;

        let mut stamp = a.col_meta[3] + 1;
        if stamp >= 0x7FFF_FFF0 {
            for k in 0..(n as usize) {
                a.col_visit_stamp[k] = 0;
            }
            stamp = 1;
        }
        a.col_meta[3] = stamp;

        for r in min_r..=max_r {
            let row_off = r * cols;
            for c in min_c..=max_c {
                let cell = row_off + c;
                if cell >= total_cells {
                    continue;
                }
                let mut e = a.col_cell_head[cell as usize];
                while e != -1 {
                    let idx = a.col_entry_idx[e as usize] as usize;
                    e = a.col_entry_next[e as usize];
                    if a.col_visit_stamp[idx] == stamp {
                        continue;
                    }
                    a.col_visit_stamp[idx] = stamp;

                    let dx = px - a.col_cx[idx];
                    let abs_dx = if dx < 0.0 { -dx } else { dx };
                    if abs_dx >= a.col_aabb_hx[idx] + radius {
                        continue;
                    }
                    let dz = pz - a.col_cz[idx];
                    let abs_dz = if dz < 0.0 { -dz } else { dz };
                    if abs_dz >= a.col_aabb_hz[idx] + radius {
                        continue;
                    }

                    let hw = a.col_half_w[idx];
                    let hd = a.col_half_d[idx];

                    if a.col_rotated[idx] == 0 {
                        let cl_x = if dx < -hw { -hw } else if dx > hw { hw } else { dx };
                        let cl_z = if dz < -hd { -hd } else if dz > hd { hd } else { dz };
                        let rx = dx - cl_x;
                        let rz = dz - cl_z;
                        let dist_sq = rx * rx + rz * rz;
                        if dist_sq < r_sq {
                            let d_raw = fast_sqrt(dist_sq);
                            let dist = if d_raw > 1e-6 { d_raw } else { 0.001 };
                            let push = radius - dist;
                            px += (rx / dist) * push;
                            pz += (rz / dist) * push;
                        }
                    } else {
                        let cos_y = a.col_cos_y[idx];
                        let sin_y = a.col_sin_y[idx];
                        let lx = dx * cos_y - dz * sin_y;
                        let lz = dx * sin_y + dz * cos_y;
                        let cl_x = if lx < -hw { -hw } else if lx > hw { hw } else { lx };
                        let cl_z = if lz < -hd { -hd } else if lz > hd { hd } else { lz };
                        let rx = lx - cl_x;
                        let rz = lz - cl_z;
                        let dist_sq = rx * rx + rz * rz;
                        if dist_sq < r_sq {
                            let d_raw = fast_sqrt(dist_sq);
                            let dist = if d_raw > 1e-6 { d_raw } else { 0.001 };
                            let push = radius - dist;
                            let plx = (rx / dist) * push;
                            let plz = (rz / dist) * push;
                            px += plx * cos_y + plz * sin_y;
                            pz += -plx * sin_y + plz * cos_y;
                        }
                    }
                }
            }
        }
    }

    if block_plaza != 0 && is_inside_plaza_impl(px, pz, radius) != 0 {
        let sd0 = PLAZA_MIN_Z - pz; // normal (0, -1)
        let sd1 = px - PLAZA_MAX_X; // normal (1, 0)
        let sd2 = pz - PLAZA_MAX_Z; // normal (0, 1)
        let sd3 = PLAZA_MIN_X - px; // normal (-1, 0)

        let mut max_sd = sd0;
        let mut bnx: f32 = 0.0;
        let mut bnz: f32 = -1.0;
        if sd1 > max_sd {
            max_sd = sd1;
            bnx = 1.0;
            bnz = 0.0;
        }
        if sd2 > max_sd {
            max_sd = sd2;
            bnx = 0.0;
            bnz = 1.0;
        }
        if sd3 > max_sd {
            max_sd = sd3;
            bnx = -1.0;
            bnz = 0.0;
        }
        let push_out = radius - max_sd;
        if push_out > 0.0 {
            px += bnx * push_out;
            pz += bnz * push_out;
        }
    }

    a.col_meta_f[3] = px;
    a.col_meta_f[4] = pz;
}

/// Bulk resolves all `count` zombies in `ARENA` against static OBBs + Plaza Safe Zone.
pub fn resolve_zombies_collision_batch_impl(a: &mut KernelArena, count: i32, block_plaza: i32) {
    let n = clamp_i32(count, 0, MAX_ZOMBIES as i32) as usize;
    for i in 0..n {
        resolve_circle_collision_impl(a, a.z_x[i], a.z_z[i], a.z_rad[i], block_plaza);
        a.z_x[i] = a.col_meta_f[3];
        a.z_z[i] = a.col_meta_f[4];
    }
}
