#![cfg_attr(not(test), no_std)]

#[cfg(not(test))]
use core::panic::PanicInfo;

#[cfg(not(test))]
#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

pub const MAX_ZOMBIES: usize = 512;
pub const MAX_CELLS: usize = 4096;
pub const MAX_PARTICLES: usize = 256;
pub const MAX_FOUNTAIN_MATS: usize = 64;

const PI: f32 = core::f32::consts::PI;
const TAU: f32 = core::f32::consts::TAU;
const INV_PI_2: f32 = 0.63661977;
const PI_2_HI: f32 = 1.5707964;
const PI_2_LO: f32 = -4.371139e-8;

/// Shared Structure-of-Arrays (SoA) linear memory arena (2 WASM pages = 131,072 bytes).
/// Byte offsets match `src/game/wasmKernels.ts` 1:1.
#[repr(C, align(16))]
pub struct KernelArena {
    pub z_x: [f32; MAX_ZOMBIES],           // 0x0000
    pub z_z: [f32; MAX_ZOMBIES],           // 0x0800
    pub z_rad: [f32; MAX_ZOMBIES],         // 0x1000
    pub z_id: [i32; MAX_ZOMBIES],          // 0x1800
    pub z_next: [i32; MAX_ZOMBIES],        // 0x2000
    pub cell_head: [i32; MAX_CELLS],       // 0x2800
    pub p_active: [i32; MAX_PARTICLES],    // 0x6800
    pub p_life: [f32; MAX_PARTICLES],      // 0x6C00
    pub p_max_life: [f32; MAX_PARTICLES],  // 0x7000
    pub p_x: [f32; MAX_PARTICLES],         // 0x7400
    pub p_y: [f32; MAX_PARTICLES],         // 0x7800
    pub p_z: [f32; MAX_PARTICLES],         // 0x7C00
    pub p_vx: [f32; MAX_PARTICLES],        // 0x8000
    pub p_vy: [f32; MAX_PARTICLES],        // 0x8400
    pub p_vz: [f32; MAX_PARTICLES],        // 0x8800
    pub p_scale: [f32; MAX_PARTICLES],     // 0x8C00
    pub p_rx: [f32; MAX_PARTICLES],        // 0x9000
    pub p_ry: [f32; MAX_PARTICLES],        // 0x9400
    pub p_mat_out: [f32; MAX_PARTICLES * 16], // 0x9800
    pub f_mat_out: [f32; MAX_FOUNTAIN_MATS * 16], // 0xD800
}

static mut ARENA: KernelArena = KernelArena {
    z_x: [0.0; MAX_ZOMBIES],
    z_z: [0.0; MAX_ZOMBIES],
    z_rad: [0.0; MAX_ZOMBIES],
    z_id: [0; MAX_ZOMBIES],
    z_next: [-1; MAX_ZOMBIES],
    cell_head: [-1; MAX_CELLS],
    p_active: [0; MAX_PARTICLES],
    p_life: [0.0; MAX_PARTICLES],
    p_max_life: [0.5; MAX_PARTICLES],
    p_x: [0.0; MAX_PARTICLES],
    p_y: [-50.0; MAX_PARTICLES],
    p_z: [0.0; MAX_PARTICLES],
    p_vx: [0.0; MAX_PARTICLES],
    p_vy: [0.0; MAX_PARTICLES],
    p_vz: [0.0; MAX_PARTICLES],
    p_scale: [0.0; MAX_PARTICLES],
    p_rx: [0.0; MAX_PARTICLES],
    p_ry: [0.0; MAX_PARTICLES],
    p_mat_out: [0.0; MAX_PARTICLES * 16],
    f_mat_out: [0.0; MAX_FOUNTAIN_MATS * 16],
};

#[inline(always)]
fn floor_f32(x: f32) -> f32 {
    let i = x as i32;
    let fi = i as f32;
    if x < fi { fi - 1.0 } else { fi }
}

#[inline(always)]
fn round_even_f32(x: f32) -> f32 {
    floor_f32(x + 0.5)
}

#[inline(always)]
fn fast_sqrt(x: f32) -> f32 {
    #[cfg(target_arch = "wasm32")]
    {
        core::arch::wasm32::f32_sqrt(x)
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        if x <= 0.0 {
            return 0.0;
        }
        let mut g = if x > 1.0 { x * 0.5 } else { 1.0 };
        g = 0.5 * (g + x / g);
        g = 0.5 * (g + x / g);
        g = 0.5 * (g + x / g);
        g = 0.5 * (g + x / g);
        0.5 * (g + x / g)
    }
}

/// Cody-Waite range-reduced pure-f32 (sin, cos) accurate to < 1e-6.
#[inline(always)]
fn fast_sin_cos(x: f32) -> (f32, f32) {
    let n_f = round_even_f32(x * INV_PI_2);
    let r = (x - n_f * PI_2_HI) - n_f * PI_2_LO;
    let r2 = r * r;
    let s = r * (1.0 + r2 * (-0.16666667 + r2 * (0.008333334 - 0.0001984127 * r2)));
    let c = 1.0 + r2 * (-0.5 + r2 * (0.041666668 - 0.0013888889 * r2));
    match (n_f as i32) & 3 {
        0 => (s, c),
        1 => (c, -s),
        2 => (-s, -c),
        _ => (-c, s),
    }
}

/// Writes a Three.js column-major 4x4 matrix from XYZ Euler rotation, uniform scale, and translation.
#[inline(always)]
fn write_mat4_xyz(
    out: &mut [f32],
    base: usize,
    px: f32,
    py: f32,
    pz: f32,
    rx: f32,
    ry: f32,
    rz: f32,
    s: f32,
) {
    let (b, a) = fast_sin_cos(rx);
    let (d, c) = fast_sin_cos(ry);
    let (f, e) = fast_sin_cos(rz);

    let ae = a * e;
    let af = a * f;
    let be = b * e;
    let bf = b * f;

    out[base] = (c * e) * s;
    out[base + 1] = (af + be * d) * s;
    out[base + 2] = (bf - ae * d) * s;
    out[base + 3] = 0.0;

    out[base + 4] = (-c * f) * s;
    out[base + 5] = (ae - bf * d) * s;
    out[base + 6] = (be + af * d) * s;
    out[base + 7] = 0.0;

    out[base + 8] = d * s;
    out[base + 9] = (-b * c) * s;
    out[base + 10] = (a * c) * s;
    out[base + 11] = 0.0;

    out[base + 12] = px;
    out[base + 13] = py;
    out[base + 14] = pz;
    out[base + 15] = 1.0;
}

#[inline(always)]
fn clamp_i32(v: i32, lo: i32, hi: i32) -> i32 {
    if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

#[no_mangle]
pub extern "C" fn arena_ptr() -> *mut KernelArena {
    core::ptr::addr_of_mut!(ARENA)
}

#[no_mangle]
pub extern "C" fn dist_sq_2d(dx: f32, dz: f32) -> f32 {
    dx * dx + dz * dz
}

#[no_mangle]
pub extern "C" fn ground_elevation(x: f32, z: f32) -> f32 {
    if (-52.0..=56.0).contains(&x) && (-49.5..=49.5).contains(&z) {
        let r = fast_sqrt(x * x + z * z);
        if r <= 20.2 {
            return 1.32;
        }
        if r <= 22.4 {
            return 1.24;
        }
        if r <= 24.3 {
            return 1.04;
        }
        if r <= 26.2 {
            return 0.85;
        }
        if r <= 28.1 {
            return 0.68;
        }
        if r <= 30.0 {
            return 0.54;
        }
        return 0.48;
    }
    if (70.0..=118.0).contains(&x) && (25.0..=87.0).contains(&z) {
        return 0.34;
    }
    if (80.0..=116.0).contains(&x) && (91.0..=125.0).contains(&z) {
        return 0.24;
    }
    if (30.0..=62.0).contains(&x) && (78.0..=134.0).contains(&z) {
        return 0.32;
    }
    if (-38.0..=-10.0).contains(&x) && (73.0..=95.0).contains(&z) {
        return 0.50;
    }
    if (-8.0..=16.0).contains(&x) && (74.0..=102.0).contains(&z) {
        return 0.36;
    }
    if (-50.0..=126.0).contains(&x) && (142.0..=258.0).contains(&z) {
        if (64.0..=108.0).contains(&x) && (166.0..=258.0).contains(&z) {
            return 0.35;
        }
        return 0.32;
    }
    if (35.0..=101.0).contains(&x) && (-157.0..=-71.0).contains(&z) {
        return 0.28;
    }
    0.14
}

/// O(n) Spatial-Hash Zombie Separation over shared `ARENA`.
#[no_mangle]
pub unsafe extern "C" fn step_zombie_separation(
    count: i32,
    cell_size: f32,
    min_x: f32,
    min_z: f32,
    cols: i32,
    rows: i32,
) {
    let n = clamp_i32(count, 0, MAX_ZOMBIES as i32) as usize;
    if n <= 1 || cell_size <= 0.0 || cols <= 0 || rows <= 0 {
        return;
    }

    let total_cells = clamp_i32(cols * rows, 1, MAX_CELLS as i32) as usize;
    let inv_cell = 1.0 / cell_size;
    let a = &mut *core::ptr::addr_of_mut!(ARENA);

    for head in &mut a.cell_head[..total_cells] {
        *head = -1;
    }

    for i in 0..n {
        let c = clamp_i32(floor_f32((a.z_x[i] - min_x) * inv_cell) as i32, 0, cols - 1);
        let r = clamp_i32(floor_f32((a.z_z[i] - min_z) * inv_cell) as i32, 0, rows - 1);
        let cell = (r * cols + c) as usize;
        if cell < total_cells {
            a.z_next[i] = a.cell_head[cell];
            a.cell_head[cell] = i as i32;
        } else {
            a.z_next[i] = -1;
        }
    }

    for i in 0..n {
        let zx = a.z_x[i];
        let zz = a.z_z[i];
        let zr = a.z_rad[i];
        let zid = a.z_id[i];
        let q = zr + 2.0;

        let min_c = clamp_i32(floor_f32((zx - q - min_x) * inv_cell) as i32, 0, cols - 1);
        let max_c = clamp_i32(floor_f32((zx + q - min_x) * inv_cell) as i32, 0, cols - 1);
        let min_r = clamp_i32(floor_f32((zz - q - min_z) * inv_cell) as i32, 0, rows - 1);
        let max_r = clamp_i32(floor_f32((zz + q - min_z) * inv_cell) as i32, 0, rows - 1);

        for r in min_r..=max_r {
            let row_off = r * cols;
            for c in min_c..=max_c {
                let mut j_i32 = a.cell_head[(row_off + c) as usize];
                while j_i32 != -1 {
                    let j = j_i32 as usize;
                    if a.z_id[j] > zid {
                        let dx = a.z_x[i] - a.z_x[j];
                        let dz = a.z_z[i] - a.z_z[j];
                        let min_sep = zr + a.z_rad[j];
                        let d_sq = dx * dx + dz * dz;
                        if d_sq > 0.0001 && d_sq < min_sep * min_sep {
                            let d = fast_sqrt(d_sq);
                            let overlap = ((min_sep - d) * 0.4) / d;
                            let ox = dx * overlap;
                            let oz = dz * overlap;
                            a.z_x[i] += ox;
                            a.z_z[i] += oz;
                            a.z_x[j] -= ox;
                            a.z_z[j] -= oz;
                        }
                    }
                    j_i32 = a.z_next[j];
                }
            }
        }
    }
}

/// Integrates active particles and composes column-major 4x4 instance matrices directly into `p_mat_out`.
#[no_mangle]
pub unsafe extern "C" fn step_particles(capacity: i32, dt: f32) -> i32 {
    let cap = clamp_i32(capacity, 0, MAX_PARTICLES as i32) as usize;
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    let mut remaining = 0i32;

    for i in 0..cap {
        if a.p_active[i] == 0 {
            continue;
        }
        let life = a.p_life[i] - dt;
        let base = i * 16;
        if life <= 0.0 {
            a.p_active[i] = 0;
            a.p_life[i] = 0.0;
            for k in 0..16 {
                a.p_mat_out[base + k] = 0.0;
            }
            a.p_mat_out[base + 13] = -50.0;
            a.p_mat_out[base + 15] = 1.0;
            continue;
        }

        remaining += 1;
        a.p_life[i] = life;
        let vy = a.p_vy[i] - 18.0 * dt;
        a.p_vy[i] = vy;

        let px = a.p_x[i] + a.p_vx[i] * dt;
        let py_raw = a.p_y[i] + vy * dt;
        let py = if py_raw < 0.15 { 0.15 } else { py_raw };
        let pz = a.p_z[i] + a.p_vz[i] * dt;
        let rx = a.p_rx[i] + 8.0 * dt;
        let ry = a.p_ry[i] + 6.0 * dt;

        a.p_x[i] = px;
        a.p_y[i] = py;
        a.p_z[i] = pz;
        a.p_rx[i] = rx;
        a.p_ry[i] = ry;

        let t = life / a.p_max_life[i];
        write_mat4_xyz(&mut a.p_mat_out, base, px, py, pz, rx, ry, 0.0, a.p_scale[i] * t);
    }

    remaining
}

/// Computes fountain water droplet instance matrices into `f_mat_out`.
#[no_mangle]
pub unsafe extern "C" fn step_fountain_drops(count: i32, elapsed: f32) {
    let n = clamp_i32(count, 0, MAX_FOUNTAIN_MATS as i32) as usize;
    if n == 0 {
        return;
    }
    let inv_n = 1.0 / (n as f32);
    let a = &mut *core::ptr::addr_of_mut!(ARENA);

    for i in 0..n {
        let fi = i as f32;
        let raw = elapsed * 1.45 + fi * inv_n;
        let phase = raw - floor_f32(raw);
        let angle = fi * inv_n * TAU + elapsed * 0.42;
        let rad = 0.6 + phase * 4.8;
        let (sin_p, _) = fast_sin_cos(phase * PI);
        let arc_y = 4.2 + sin_p * 1.65 - phase * 1.8;
        let py = if arc_y < 2.4 { 2.4 } else { arc_y };
        let s = 0.65 + sin_p * 0.55;
        let (sin_a, cos_a) = fast_sin_cos(angle);

        write_mat4_xyz(
            &mut a.f_mat_out,
            i * 16,
            cos_a * rad,
            py,
            sin_a * rad,
            elapsed * 2.0 + fi,
            elapsed * 3.0,
            0.0,
            s,
        );
    }
}

/// Computes orbiting fountain shard crystal instance matrices into `f_mat_out`.
#[no_mangle]
pub unsafe extern "C" fn step_fountain_shards(
    max_count: i32,
    active_count: i32,
    elapsed: f32,
    fountain_tier: i32,
) {
    let n = clamp_i32(max_count, 0, MAX_FOUNTAIN_MATS as i32) as usize;
    let active = clamp_i32(active_count, 0, n as i32) as usize;
    let denom = if active > 1 { active as f32 } else { 1.0 };
    let tier_f = fountain_tier as f32;
    let a = &mut *core::ptr::addr_of_mut!(ARENA);

    for i in 0..n {
        let base = i * 16;
        if i < active {
            let fi = i as f32;
            let ang = (fi / denom) * TAU + elapsed * (0.45 + tier_f * 0.08);
            let odd = (i & 1) as f32;
            let orbit_rad = 6.4 + odd * 1.8;
            let (sin_bob, _) = fast_sin_cos(elapsed * 2.4 + fi);
            let bob_y = 2.6 + odd * 0.75 + sin_bob * 0.35;
            let (sin_a, cos_a) = fast_sin_cos(ang);

            write_mat4_xyz(
                &mut a.f_mat_out,
                base,
                cos_a * orbit_rad,
                bob_y,
                sin_a * orbit_rad,
                elapsed * 1.4,
                -ang,
                elapsed * 0.9,
                0.75 + tier_f * 0.08,
            );
        } else {
            for k in 0..16 {
                a.f_mat_out[base + k] = 0.0;
            }
            a.f_mat_out[base] = 0.001;
            a.f_mat_out[base + 5] = 0.001;
            a.f_mat_out[base + 10] = 0.001;
            a.f_mat_out[base + 13] = -20.0;
            a.f_mat_out[base + 15] = 1.0;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trig_and_ground_match_reference() {
        for i in -200..200 {
            let x = (i as f32) * 0.13;
            let (s, c) = fast_sin_cos(x);
            assert!((s - x.sin()).abs() < 1e-5);
            assert!((c - x.cos()).abs() < 1e-5);
        }
        assert!((ground_elevation(0.0, 0.0) - 1.32).abs() < 1e-6);
        assert!((ground_elevation(-90.0, 0.0) - 0.14).abs() < 1e-6);
    }
}
