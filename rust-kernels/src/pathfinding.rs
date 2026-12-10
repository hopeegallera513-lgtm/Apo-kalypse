//! System 4: Pathfinding Kernel — Nav Grid, Flow Field, and Waypoint Search (Rust -> WebAssembly)
//!
//! Operates directly on shared 64x96 (`NAV_CELLS = 6144`) linear-memory navigation buffers
//! (`nav_blocked`, `nav_dist`, `nav_flow_x`, `nav_flow_z`, `nav_queue`, `nav_came_from`,
//! `nav_path_x`, `nav_path_z`, `nav_meta`, `nav_meta_f`) with zero heap allocations.

use crate::collision::is_inside_plaza_impl;
use crate::{clamp_i32, floor_f32, KernelArena, MAX_NAV_PATH, NAV_CELLS, NAV_COLS, NAV_ROWS};

pub const NAV_MIN_X: f32 = -170.0;
pub const NAV_MIN_Z: f32 = -220.0;
pub const NAV_CELL_SIZE: f32 = 5.5;
pub const NAV_INV_CELL: f32 = 1.0 / NAV_CELL_SIZE;

const INF_DIST: f32 = 1_000_000_000.0;
const INV_SQRT2: f32 = 0.70710677;
const NAV_OBB_PAD: f32 = 0.9;

/// Builds the 64x96 navigation walkability grid by marking the Plaza perimeter (optional)
/// and rasterizing all active static OBB colliders (including full building interiors).
#[inline]
pub fn build_nav_grid_impl(arena: &mut KernelArena, block_plaza: i32) {
    let cols = NAV_COLS as i32;
    let rows = NAV_ROWS as i32;
    arena.nav_meta[0] = cols;
    arena.nav_meta[1] = rows;
    arena.nav_meta[2] = -1; // invalidate cached target cell
    arena.nav_meta[3] = block_plaza;

    arena.nav_meta_f[0] = NAV_MIN_X;
    arena.nav_meta_f[1] = NAV_MIN_Z;
    arena.nav_meta_f[2] = NAV_CELL_SIZE;
    arena.nav_meta_f[3] = NAV_INV_CELL;

    for r in 0..NAV_ROWS {
        let cz = NAV_MIN_Z + (r as f32 + 0.5) * NAV_CELL_SIZE;
        let row_off = r * NAV_COLS;
        for c in 0..NAV_COLS {
            let cx = NAV_MIN_X + (c as f32 + 0.5) * NAV_CELL_SIZE;
            let idx = row_off + c;
            arena.nav_blocked[idx] = if block_plaza != 0 && is_inside_plaza_impl(cx, cz, 1.0) != 0 {
                1
            } else {
                0
            };
            arena.nav_dist[idx] = INF_DIST;
            arena.nav_flow_x[idx] = 0.0;
            arena.nav_flow_z[idx] = 0.0;
        }
    }

    let col_count = clamp_i32(arena.col_meta[0], 0, crate::MAX_COLLIDERS as i32) as usize;
    for k in 0..col_count {
        let bx = arena.col_cx[k];
        let bz = arena.col_cz[k];
        let hw = arena.col_half_w[k] + NAV_OBB_PAD;
        let hd = arena.col_half_d[k] + NAV_OBB_PAD;
        let ax = arena.col_aabb_hx[k] + NAV_OBB_PAD;
        let az = arena.col_aabb_hz[k] + NAV_OBB_PAD;
        let rot = arena.col_rotated[k];
        let cos_y = arena.col_cos_y[k];
        let sin_y = arena.col_sin_y[k];

        let min_c = clamp_i32(floor_f32((bx - ax - NAV_MIN_X) * NAV_INV_CELL) as i32, 0, cols - 1);
        let max_c = clamp_i32(floor_f32((bx + ax - NAV_MIN_X) * NAV_INV_CELL) as i32, 0, cols - 1);
        let min_r = clamp_i32(floor_f32((bz - az - NAV_MIN_Z) * NAV_INV_CELL) as i32, 0, rows - 1);
        let max_r = clamp_i32(floor_f32((bz + az - NAV_MIN_Z) * NAV_INV_CELL) as i32, 0, rows - 1);

        let mut r = min_r;
        while r <= max_r {
            let cz = NAV_MIN_Z + (r as f32 + 0.5) * NAV_CELL_SIZE;
            let dz = cz - bz;
            let row_off = (r * cols) as usize;
            let mut c = min_c;
            while c <= max_c {
                let cx = NAV_MIN_X + (c as f32 + 0.5) * NAV_CELL_SIZE;
                let dx = cx - bx;
                let inside = if rot == 0 {
                    dx.abs() <= hw && dz.abs() <= hd
                } else {
                    let lx = dx * cos_y - dz * sin_y;
                    let lz = dx * sin_y + dz * cos_y;
                    lx.abs() <= hw && lz.abs() <= hd
                };
                if inside {
                    arena.nav_blocked[row_off + c as usize] = 1;
                }
                c += 1;
            }
            r += 1;
        }
    }
}

#[inline]
fn find_nearest_open_cell(arena: &KernelArena, tc: i32, tr: i32) -> i32 {
    let idx0 = (tr * (NAV_COLS as i32) + tc) as usize;
    if arena.nav_blocked[idx0] == 0 {
        return idx0 as i32;
    }
    let mut best_cell = idx0 as i32;
    let mut best_d2 = 9999_i32;
    let mut dr = -4_i32;
    while dr <= 4 {
        let nr = tr + dr;
        if nr >= 0 && nr < NAV_ROWS as i32 {
            let mut dc = -4_i32;
            while dc <= 4 {
                let nc = tc + dc;
                if nc >= 0 && nc < NAV_COLS as i32 {
                    let nidx = (nr * (NAV_COLS as i32) + nc) as usize;
                    if arena.nav_blocked[nidx] == 0 {
                        let d2 = dc * dc + dr * dr;
                        if d2 < best_d2 {
                            best_d2 = d2;
                            best_cell = nidx as i32;
                        }
                    }
                }
                dc += 1;
            }
        }
        dr += 1;
    }
    best_cell
}

/// Computes an obstacle-aware 8-way steering flow field toward `(target_x, target_z)`.
/// Returns `1` if recomputed, `0` if cached (target remained in the same cell).
#[inline]
pub fn compute_flow_field_impl(arena: &mut KernelArena, target_x: f32, target_z: f32) -> i32 {
    let cols = NAV_COLS as i32;
    let rows = NAV_ROWS as i32;
    if arena.nav_meta[0] != cols || arena.nav_meta[1] != rows {
        return 0;
    }

    let tc = clamp_i32(floor_f32((target_x - NAV_MIN_X) * NAV_INV_CELL) as i32, 0, cols - 1);
    let tr = clamp_i32(floor_f32((target_z - NAV_MIN_Z) * NAV_INV_CELL) as i32, 0, rows - 1);
    let target_cell = find_nearest_open_cell(arena, tc, tr);

    if target_cell == arena.nav_meta[2] {
        return 0;
    }
    arena.nav_meta[2] = target_cell;

    // Reset distance field
    for i in 0..NAV_CELLS {
        arena.nav_dist[i] = INF_DIST;
    }

    // BFS flood fill (4-connected shortest hop distance)
    let mut head = 0_usize;
    let mut tail = 0_usize;
    arena.nav_dist[target_cell as usize] = 0.0;
    arena.nav_queue[tail] = target_cell;
    tail += 1;

    while head < tail {
        let curr = arena.nav_queue[head];
        head += 1;
        let cur_d = arena.nav_dist[curr as usize];
        let next_d = cur_d + 1.0;
        let cc = curr % cols;
        let cr = curr / cols;

        // Left
        if cc > 0 {
            let ni = (curr - 1) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] > next_d {
                arena.nav_dist[ni] = next_d;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
        // Right
        if cc + 1 < cols {
            let ni = (curr + 1) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] > next_d {
                arena.nav_dist[ni] = next_d;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
        // Up
        if cr > 0 {
            let ni = (curr - cols) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] > next_d {
                arena.nav_dist[ni] = next_d;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
        // Down
        if cr + 1 < rows {
            let ni = (curr + cols) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] > next_d {
                arena.nav_dist[ni] = next_d;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
    }

    // Compute smooth corner-safe 8-neighbor gradient vectors
    for r in 0..rows {
        let row_off = r * cols;
        for c in 0..cols {
            let idx = (row_off + c) as usize;
            let mut best_d = arena.nav_dist[idx];
            if arena.nav_blocked[idx] != 0 {
                best_d = INF_DIST;
            }
            let mut best_fx = 0.0_f32;
            let mut best_fz = 0.0_f32;

            let open_l = c > 0 && arena.nav_blocked[idx - 1] == 0;
            let open_r = c + 1 < cols && arena.nav_blocked[idx + 1] == 0;
            let open_u = r > 0 && arena.nav_blocked[idx - (cols as usize)] == 0;
            let open_d = r + 1 < rows && arena.nav_blocked[idx + (cols as usize)] == 0;

            if open_l && arena.nav_dist[idx - 1] < best_d {
                best_d = arena.nav_dist[idx - 1];
                best_fx = -1.0;
                best_fz = 0.0;
            }
            if open_r && arena.nav_dist[idx + 1] < best_d {
                best_d = arena.nav_dist[idx + 1];
                best_fx = 1.0;
                best_fz = 0.0;
            }
            if open_u && arena.nav_dist[idx - (cols as usize)] < best_d {
                best_d = arena.nav_dist[idx - (cols as usize)];
                best_fx = 0.0;
                best_fz = -1.0;
            }
            if open_d && arena.nav_dist[idx + (cols as usize)] < best_d {
                best_d = arena.nav_dist[idx + (cols as usize)];
                best_fx = 0.0;
                best_fz = 1.0;
            }

            // Corner-safe diagonals (require both adjacent cardinals open)
            if open_l && open_u {
                let ni = idx - (cols as usize) - 1;
                if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] < best_d {
                    best_d = arena.nav_dist[ni];
                    best_fx = -INV_SQRT2;
                    best_fz = -INV_SQRT2;
                }
            }
            if open_r && open_u {
                let ni = idx - (cols as usize) + 1;
                if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] < best_d {
                    best_d = arena.nav_dist[ni];
                    best_fx = INV_SQRT2;
                    best_fz = -INV_SQRT2;
                }
            }
            if open_l && open_d {
                let ni = idx + (cols as usize) - 1;
                if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] < best_d {
                    best_d = arena.nav_dist[ni];
                    best_fx = -INV_SQRT2;
                    best_fz = INV_SQRT2;
                }
            }
            if open_r && open_d {
                let ni = idx + (cols as usize) + 1;
                if arena.nav_blocked[ni] == 0 && arena.nav_dist[ni] < best_d {
                    best_fx = INV_SQRT2;
                    best_fz = INV_SQRT2;
                }
            }

            arena.nav_flow_x[idx] = best_fx;
            arena.nav_flow_z[idx] = best_fz;
        }
    }

    1
}

/// Computes a waypoint path from `(start_x, start_z)` to `(goal_x, goal_z)` over the nav grid.
/// Writes world-space waypoints into `nav_path_x[0..count]`, `nav_path_z[0..count]` and returns `count`.
#[inline]
pub fn find_path_waypoints_impl(
    arena: &mut KernelArena,
    start_x: f32,
    start_z: f32,
    goal_x: f32,
    goal_z: f32,
) -> i32 {
    let cols = NAV_COLS as i32;
    let rows = NAV_ROWS as i32;
    if arena.nav_meta[0] != cols || arena.nav_meta[1] != rows {
        return 0;
    }

    let sc = clamp_i32(floor_f32((start_x - NAV_MIN_X) * NAV_INV_CELL) as i32, 0, cols - 1);
    let sr = clamp_i32(floor_f32((start_z - NAV_MIN_Z) * NAV_INV_CELL) as i32, 0, rows - 1);
    let gc = clamp_i32(floor_f32((goal_x - NAV_MIN_X) * NAV_INV_CELL) as i32, 0, cols - 1);
    let gr = clamp_i32(floor_f32((goal_z - NAV_MIN_Z) * NAV_INV_CELL) as i32, 0, rows - 1);

    let start_cell = find_nearest_open_cell(arena, sc, sr);
    let goal_cell = find_nearest_open_cell(arena, gc, gr);
    if start_cell == goal_cell {
        arena.nav_path_x[0] = goal_x;
        arena.nav_path_z[0] = goal_z;
        return 1;
    }

    for i in 0..NAV_CELLS {
        arena.nav_came_from[i] = -1;
    }

    let mut head = 0_usize;
    let mut tail = 0_usize;
    arena.nav_came_from[start_cell as usize] = start_cell;
    arena.nav_queue[tail] = start_cell;
    tail += 1;

    let mut found = false;
    while head < tail {
        let curr = arena.nav_queue[head];
        head += 1;
        if curr == goal_cell {
            found = true;
            break;
        }
        let cc = curr % cols;
        let cr = curr / cols;

        if cc > 0 {
            let ni = (curr - 1) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_came_from[ni] == -1 {
                arena.nav_came_from[ni] = curr;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
        if cc + 1 < cols {
            let ni = (curr + 1) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_came_from[ni] == -1 {
                arena.nav_came_from[ni] = curr;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
        if cr > 0 {
            let ni = (curr - cols) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_came_from[ni] == -1 {
                arena.nav_came_from[ni] = curr;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
        if cr + 1 < rows {
            let ni = (curr + cols) as usize;
            if arena.nav_blocked[ni] == 0 && arena.nav_came_from[ni] == -1 {
                arena.nav_came_from[ni] = curr;
                arena.nav_queue[tail] = ni as i32;
                tail += 1;
            }
        }
    }

    if !found {
        return 0;
    }

    // Trace back from goal to start (stored temporarily reversed in nav_path_x/z, then reversed in-place)
    let mut len = 0_usize;
    let mut cur = goal_cell;
    while cur != start_cell && len < MAX_NAV_PATH {
        let cc = cur % cols;
        let cr = cur / cols;
        arena.nav_path_x[len] = NAV_MIN_X + (cc as f32 + 0.5) * NAV_CELL_SIZE;
        arena.nav_path_z[len] = NAV_MIN_Z + (cr as f32 + 0.5) * NAV_CELL_SIZE;
        len += 1;
        cur = arena.nav_came_from[cur as usize];
    }

    // Reverse in-place so index 0 is the first waypoint after start
    let mut lo = 0_usize;
    let mut hi = len;
    while lo + 1 < hi {
        hi -= 1;
        let tx = arena.nav_path_x[lo];
        let tz = arena.nav_path_z[lo];
        arena.nav_path_x[lo] = arena.nav_path_x[hi];
        arena.nav_path_z[lo] = arena.nav_path_z[hi];
        arena.nav_path_x[hi] = tx;
        arena.nav_path_z[hi] = tz;
        lo += 1;
    }

    len as i32
}
