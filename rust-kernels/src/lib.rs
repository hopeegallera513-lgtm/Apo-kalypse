#![cfg_attr(not(test), no_std)]

pub mod ai;
pub mod collision;
pub mod combat;
pub mod pathfinding;
pub mod simulation;
pub mod worldgen;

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

pub const MAX_COLLIDERS: usize = 512;
pub const MAX_COL_CELLS: usize = 1024;
pub const MAX_COL_ENTRIES: usize = 4096;

pub const NAV_COLS: usize = 64;
pub const NAV_ROWS: usize = 96;
pub const NAV_CELLS: usize = NAV_COLS * NAV_ROWS; // 6144
pub const MAX_NAV_PATH: usize = 256;

pub const MAX_WAVE_SPECS: usize = 128;
pub const MAX_AMB_POINTS: usize = 256;
pub const MAX_STREET_SEGS: usize = 64;

pub const MAX_PROJS: usize = 128;
pub const MAX_ORBS: usize = 256;
pub const MAX_BILE_POOLS: usize = 32;
pub const MAX_PICKUPS: usize = 32;

const PI: f32 = core::f32::consts::PI;
const TAU: f32 = core::f32::consts::TAU;
const INV_PI_2: f32 = 0.63661977;
const PI_2_HI: f32 = 1.5707964;
const PI_2_LO: f32 = -4.371139e-8;

/// Shared Structure-of-Arrays (SoA) linear memory arena (8 WASM pages = 524,288 bytes).
/// Byte offsets match `src/game/wasmKernels.ts` 1:1.
#[repr(C, align(16))]
pub struct KernelArena {
    // --- Legacy Kernels (0x00000 .. 0x0E800) ---
    pub z_x: [f32; MAX_ZOMBIES],                  // 0x00000
    pub z_z: [f32; MAX_ZOMBIES],                  // 0x00800
    pub z_rad: [f32; MAX_ZOMBIES],                // 0x01000
    pub z_id: [i32; MAX_ZOMBIES],                 // 0x01800
    pub z_next: [i32; MAX_ZOMBIES],               // 0x02000
    pub cell_head: [i32; MAX_CELLS],              // 0x02800
    pub p_active: [i32; MAX_PARTICLES],           // 0x06800
    pub p_life: [f32; MAX_PARTICLES],             // 0x06C00
    pub p_max_life: [f32; MAX_PARTICLES],         // 0x07000
    pub p_x: [f32; MAX_PARTICLES],                // 0x07400
    pub p_y: [f32; MAX_PARTICLES],                // 0x07800
    pub p_z: [f32; MAX_PARTICLES],                // 0x07C00
    pub p_vx: [f32; MAX_PARTICLES],               // 0x08000
    pub p_vy: [f32; MAX_PARTICLES],               // 0x08400
    pub p_vz: [f32; MAX_PARTICLES],               // 0x08800
    pub p_scale: [f32; MAX_PARTICLES],            // 0x08C00
    pub p_rx: [f32; MAX_PARTICLES],               // 0x09000
    pub p_ry: [f32; MAX_PARTICLES],               // 0x09400
    pub p_mat_out: [f32; MAX_PARTICLES * 16],     // 0x09800
    pub f_mat_out: [f32; MAX_FOUNTAIN_MATS * 16], // 0x0D800
    pub _pad0: [u8; 0x1800],                      // 0x0E800 .. 0x10000

    // --- System 1: Monster AI SoA (0x10000 .. 0x1D000) ---
    pub z_kind: [i32; MAX_ZOMBIES],               // 0x10000
    pub z_state: [i32; MAX_ZOMBIES],              // 0x10800
    pub z_flags: [i32; MAX_ZOMBIES],              // 0x11000
    pub z_speed: [f32; MAX_ZOMBIES],              // 0x11800
    pub z_hp: [f32; MAX_ZOMBIES],                 // 0x12000
    pub z_max_hp: [f32; MAX_ZOMBIES],             // 0x12800
    pub z_damage: [f32; MAX_ZOMBIES],             // 0x13000
    pub z_attack_cd: [f32; MAX_ZOMBIES],          // 0x13800
    pub z_windup_timer: [f32; MAX_ZOMBIES],       // 0x14000
    pub z_recovery_timer: [f32; MAX_ZOMBIES],     // 0x14800
    pub z_stagger_timer: [f32; MAX_ZOMBIES],      // 0x15000
    pub z_wail_buff_timer: [f32; MAX_ZOMBIES],    // 0x15800
    pub z_wander_timer: [f32; MAX_ZOMBIES],       // 0x16000
    pub z_wander_angle: [f32; MAX_ZOMBIES],       // 0x16800
    pub z_flank_sign: [f32; MAX_ZOMBIES],         // 0x17000
    pub z_flank_switch: [f32; MAX_ZOMBIES],       // 0x17800
    pub z_lunge_x: [f32; MAX_ZOMBIES],            // 0x18000
    pub z_lunge_z: [f32; MAX_ZOMBIES],            // 0x18800
    pub z_rot_y: [f32; MAX_ZOMBIES],              // 0x19000
    pub z_move_spd: [f32; MAX_ZOMBIES],           // 0x19800
    pub z_action_out: [i32; MAX_ZOMBIES],         // 0x1A000
    pub z_telegraph_scale: [f32; MAX_ZOMBIES],    // 0x1A800
    pub z_stagger: [f32; MAX_ZOMBIES],            // 0x1B000
    pub z_max_stagger: [f32; MAX_ZOMBIES],        // 0x1B800
    pub ai_scratch: [f32; 64],                    // 0x1C000
    pub _pad1: [u8; 0x0F00],                      // 0x1C100 .. 0x1D000

    // --- System 2: Static OBB Collision Grid (0x1D000 .. 0x2C000) ---
    pub col_cx: [f32; MAX_COLLIDERS],             // 0x1D000
    pub col_cz: [f32; MAX_COLLIDERS],             // 0x1D800
    pub col_half_w: [f32; MAX_COLLIDERS],         // 0x1E000
    pub col_half_d: [f32; MAX_COLLIDERS],         // 0x1E800
    pub col_cos_y: [f32; MAX_COLLIDERS],          // 0x1F000
    pub col_sin_y: [f32; MAX_COLLIDERS],          // 0x1F800
    pub col_aabb_hx: [f32; MAX_COLLIDERS],        // 0x20000
    pub col_aabb_hz: [f32; MAX_COLLIDERS],        // 0x20800
    pub col_rotated: [i32; MAX_COLLIDERS],        // 0x21000
    pub col_visit_stamp: [i32; MAX_COLLIDERS],    // 0x21800
    pub col_cell_head: [i32; MAX_COL_CELLS],      // 0x22000
    pub col_entry_idx: [i32; MAX_COL_ENTRIES],    // 0x23000
    pub col_entry_next: [i32; MAX_COL_ENTRIES],   // 0x27000
    pub col_meta: [i32; 16],                      // 0x2B000
    pub col_meta_f: [f32; 16],                    // 0x2B040
    pub _pad2: [u8; 0x0F80],                      // 0x2B080 .. 0x2C000

    // --- System 3: Combat & Damage Buffers (0x2C000 .. 0x30000) ---
    pub c_hit_idx: [i32; MAX_ZOMBIES],            // 0x2C000
    pub c_hit_dmg: [f32; MAX_ZOMBIES],            // 0x2C800
    pub c_hit_flags: [i32; MAX_ZOMBIES],          // 0x2D000
    pub c_hit_dir_x: [f32; MAX_ZOMBIES],          // 0x2D800
    pub c_hit_dir_z: [f32; MAX_ZOMBIES],          // 0x2E000
    pub c_hit_kb: [f32; MAX_ZOMBIES],             // 0x2E800
    pub c_scratch_f: [f32; 32],                   // 0x2F000
    pub c_scratch_i: [i32; 32],                   // 0x2F080
    pub _pad3: [u8; 0x0F00],                      // 0x2F100 .. 0x30000

    // --- System 4: Pathfinding Flow Field & A* (0x30000 .. 0x60000) ---
    pub nav_blocked: [i32; NAV_CELLS],            // 0x30000
    pub nav_dist: [i32; NAV_CELLS],               // 0x36000
    pub nav_flow_x: [f32; NAV_CELLS],             // 0x3C000
    pub nav_flow_z: [f32; NAV_CELLS],             // 0x42000
    pub nav_queue: [i32; NAV_CELLS],              // 0x48000
    pub nav_came_from: [i32; NAV_CELLS],          // 0x4E000
    pub nav_g_score: [i32; NAV_CELLS],            // 0x54000
    pub nav_path_x: [f32; MAX_NAV_PATH],          // 0x5A000
    pub nav_path_z: [f32; MAX_NAV_PATH],          // 0x5A400
    pub nav_meta: [i32; 16],                      // 0x5A800
    pub nav_meta_f: [f32; 16],                    // 0x5A840
    pub _pad4: [u8; 0x5780],                      // 0x5A880 .. 0x60000

    // --- System 5: Procedural World & Wave Generation (0x60000 .. 0x70000) ---
    pub wg_wave_kind: [i32; MAX_WAVE_SPECS],      // 0x60000
    pub wg_wave_tier: [i32; MAX_WAVE_SPECS],      // 0x60200
    pub wg_wave_elem: [i32; MAX_WAVE_SPECS],      // 0x60400
    pub wg_wave_meta: [i32; 16],                  // 0x60600
    pub wg_wave_mult: [f32; 16],                  // 0x60640
    pub _pad5a: [u8; 0x0180],                     // 0x60680 .. 0x60800
    pub wg_amb_pos: [f32; MAX_AMB_POINTS * 3],    // 0x60800
    pub wg_amb_drift: [f32; MAX_AMB_POINTS * 3],  // 0x61400
    pub wg_amb_phase: [f32; MAX_AMB_POINTS],      // 0x62000
    pub wg_amb_size: [f32; MAX_AMB_POINTS],       // 0x62400
    pub wg_amb_pal_idx: [i32; MAX_AMB_POINTS],    // 0x62800
    pub wg_street_seg: [f32; MAX_STREET_SEGS * 8], // 0x62C00
    pub _pad5b: [u8; 0xCC00],                     // 0x63400 .. 0x70000

    // --- System 6: Entity Simulation SoA (0x70000 .. 0x76000) ---
    pub pr_x: [f32; MAX_PROJS],                   // 0x70000
    pub pr_y: [f32; MAX_PROJS],                   // 0x70200
    pub pr_z: [f32; MAX_PROJS],                   // 0x70400
    pub pr_vx: [f32; MAX_PROJS],                  // 0x70600
    pub pr_vz: [f32; MAX_PROJS],                  // 0x70800
    pub pr_life: [f32; MAX_PROJS],                // 0x70A00
    pub pr_rad: [f32; MAX_PROJS],                 // 0x70C00
    pub pr_pierce: [i32; MAX_PROJS],              // 0x70E00
    pub pr_flags: [i32; MAX_PROJS],               // 0x71000
    pub pr_event_out: [i32; MAX_PROJS],           // 0x71200
    pub pr_hit_z_idx: [i32; MAX_PROJS],           // 0x71400
    pub _pad6a: [u8; 0x0A00],                     // 0x71600 .. 0x72000

    pub orb_x: [f32; MAX_ORBS],                   // 0x72000
    pub orb_z: [f32; MAX_ORBS],                   // 0x72400
    pub orb_y: [f32; MAX_ORBS],                   // 0x72800
    pub orb_phase: [f32; MAX_ORBS],               // 0x72C00
    pub orb_collected: [i32; MAX_ORBS],           // 0x73000
    pub _pad6b: [u8; 0x0C00],                     // 0x73400 .. 0x74000

    pub bp_x: [f32; MAX_BILE_POOLS],              // 0x74000
    pub bp_z: [f32; MAX_BILE_POOLS],              // 0x74080
    pub bp_rad: [f32; MAX_BILE_POOLS],            // 0x74100
    pub bp_life: [f32; MAX_BILE_POOLS],           // 0x74180
    pub bp_tick_cd: [f32; MAX_BILE_POOLS],        // 0x74200
    pub bp_event_out: [i32; MAX_BILE_POOLS],      // 0x74280
    pub _pad6c: [u8; 0x0D00],                     // 0x74300 .. 0x75000

    pub pk_x: [f32; MAX_PICKUPS],                 // 0x75000
    pub pk_z: [f32; MAX_PICKUPS],                 // 0x75080
    pub pk_y: [f32; MAX_PICKUPS],                 // 0x75100
    pub pk_phase: [f32; MAX_PICKUPS],             // 0x75180
    pub pk_collected: [i32; MAX_PICKUPS],         // 0x75200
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
    _pad0: [0; 0x1800],

    z_kind: [0; MAX_ZOMBIES],
    z_state: [0; MAX_ZOMBIES],
    z_flags: [0; MAX_ZOMBIES],
    z_speed: [0.0; MAX_ZOMBIES],
    z_hp: [0.0; MAX_ZOMBIES],
    z_max_hp: [0.0; MAX_ZOMBIES],
    z_damage: [0.0; MAX_ZOMBIES],
    z_attack_cd: [0.0; MAX_ZOMBIES],
    z_windup_timer: [0.0; MAX_ZOMBIES],
    z_recovery_timer: [0.0; MAX_ZOMBIES],
    z_stagger_timer: [0.0; MAX_ZOMBIES],
    z_wail_buff_timer: [0.0; MAX_ZOMBIES],
    z_wander_timer: [0.0; MAX_ZOMBIES],
    z_wander_angle: [0.0; MAX_ZOMBIES],
    z_flank_sign: [1.0; MAX_ZOMBIES],
    z_flank_switch: [0.0; MAX_ZOMBIES],
    z_lunge_x: [0.0; MAX_ZOMBIES],
    z_lunge_z: [0.0; MAX_ZOMBIES],
    z_rot_y: [0.0; MAX_ZOMBIES],
    z_move_spd: [0.0; MAX_ZOMBIES],
    z_action_out: [0; MAX_ZOMBIES],
    z_telegraph_scale: [0.0; MAX_ZOMBIES],
    z_stagger: [0.0; MAX_ZOMBIES],
    z_max_stagger: [100.0; MAX_ZOMBIES],
    ai_scratch: [0.0; 64],
    _pad1: [0; 0x0F00],

    col_cx: [0.0; MAX_COLLIDERS],
    col_cz: [0.0; MAX_COLLIDERS],
    col_half_w: [0.0; MAX_COLLIDERS],
    col_half_d: [0.0; MAX_COLLIDERS],
    col_cos_y: [1.0; MAX_COLLIDERS],
    col_sin_y: [0.0; MAX_COLLIDERS],
    col_aabb_hx: [0.0; MAX_COLLIDERS],
    col_aabb_hz: [0.0; MAX_COLLIDERS],
    col_rotated: [0; MAX_COLLIDERS],
    col_visit_stamp: [0; MAX_COLLIDERS],
    col_cell_head: [-1; MAX_COL_CELLS],
    col_entry_idx: [0; MAX_COL_ENTRIES],
    col_entry_next: [-1; MAX_COL_ENTRIES],
    col_meta: [0; 16],
    col_meta_f: [0.0; 16],
    _pad2: [0; 0x0F80],

    c_hit_idx: [0; MAX_ZOMBIES],
    c_hit_dmg: [0.0; MAX_ZOMBIES],
    c_hit_flags: [0; MAX_ZOMBIES],
    c_hit_dir_x: [0.0; MAX_ZOMBIES],
    c_hit_dir_z: [0.0; MAX_ZOMBIES],
    c_hit_kb: [0.0; MAX_ZOMBIES],
    c_scratch_f: [0.0; 32],
    c_scratch_i: [0; 32],
    _pad3: [0; 0x0F00],

    nav_blocked: [0; NAV_CELLS],
    nav_dist: [-1; NAV_CELLS],
    nav_flow_x: [0.0; NAV_CELLS],
    nav_flow_z: [0.0; NAV_CELLS],
    nav_queue: [0; NAV_CELLS],
    nav_came_from: [-1; NAV_CELLS],
    nav_g_score: [0; NAV_CELLS],
    nav_path_x: [0.0; MAX_NAV_PATH],
    nav_path_z: [0.0; MAX_NAV_PATH],
    nav_meta: [0; 16],
    nav_meta_f: [0.0; 16],
    _pad4: [0; 0x5780],

    wg_wave_kind: [0; MAX_WAVE_SPECS],
    wg_wave_tier: [0; MAX_WAVE_SPECS],
    wg_wave_elem: [0; MAX_WAVE_SPECS],
    wg_wave_meta: [0; 16],
    wg_wave_mult: [0.0; 16],
    _pad5a: [0; 0x0180],
    wg_amb_pos: [0.0; MAX_AMB_POINTS * 3],
    wg_amb_drift: [0.0; MAX_AMB_POINTS * 3],
    wg_amb_phase: [0.0; MAX_AMB_POINTS],
    wg_amb_size: [0.0; MAX_AMB_POINTS],
    wg_amb_pal_idx: [0; MAX_AMB_POINTS],
    wg_street_seg: [0.0; MAX_STREET_SEGS * 8],
    _pad5b: [0; 0xCC00],

    pr_x: [0.0; MAX_PROJS],
    pr_y: [0.0; MAX_PROJS],
    pr_z: [0.0; MAX_PROJS],
    pr_vx: [0.0; MAX_PROJS],
    pr_vz: [0.0; MAX_PROJS],
    pr_life: [0.0; MAX_PROJS],
    pr_rad: [0.0; MAX_PROJS],
    pr_pierce: [0; MAX_PROJS],
    pr_flags: [0; MAX_PROJS],
    pr_event_out: [0; MAX_PROJS],
    pr_hit_z_idx: [-1; MAX_PROJS],
    _pad6a: [0; 0x0A00],

    orb_x: [0.0; MAX_ORBS],
    orb_z: [0.0; MAX_ORBS],
    orb_y: [0.0; MAX_ORBS],
    orb_phase: [0.0; MAX_ORBS],
    orb_collected: [0; MAX_ORBS],
    _pad6b: [0; 0x0C00],

    bp_x: [0.0; MAX_BILE_POOLS],
    bp_z: [0.0; MAX_BILE_POOLS],
    bp_rad: [0.0; MAX_BILE_POOLS],
    bp_life: [0.0; MAX_BILE_POOLS],
    bp_tick_cd: [0.0; MAX_BILE_POOLS],
    bp_event_out: [0; MAX_BILE_POOLS],
    _pad6c: [0; 0x0D00],

    pk_x: [0.0; MAX_PICKUPS],
    pk_z: [0.0; MAX_PICKUPS],
    pk_y: [0.0; MAX_PICKUPS],
    pk_phase: [0.0; MAX_PICKUPS],
    pk_collected: [0; MAX_PICKUPS],
};

#[inline(always)]
pub(crate) fn floor_f32(x: f32) -> f32 {
    let i = x as i32;
    let fi = i as f32;
    if x < fi { fi - 1.0 } else { fi }
}

#[inline(always)]
pub(crate) fn round_even_f32(x: f32) -> f32 {
    floor_f32(x + 0.5)
}

#[inline(always)]
pub(crate) fn fast_sqrt(x: f32) -> f32 {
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
pub(crate) fn fast_sin_cos(x: f32) -> (f32, f32) {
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
pub(crate) fn clamp_i32(v: i32, lo: i32, hi: i32) -> i32 {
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

/// System 1: Bulk Monster AI FSM, Swarm Director, and Steering over shared `ARENA`.
#[no_mangle]
pub unsafe extern "C" fn step_monster_ai(
    count: i32,
    dt: f32,
    player_x: f32,
    player_z: f32,
    player_invuln: i32,
    wave: i32,
    rng_seed: u32,
    use_flow_field: i32,
) -> u32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    ai::step_monster_ai_impl(a, count, dt, player_x, player_z, player_invuln, wave, rng_seed, use_flow_field)
}

/// System 2: Kidapawan Plaza Safe Zone polygon check.
#[no_mangle]
pub extern "C" fn is_inside_plaza(x: f32, z: f32, pad: f32) -> i32 {
    collision::is_inside_plaza_impl(x, z, pad)
}

/// System 2: Build static OBB spatial hash grid in linear memory.
#[no_mangle]
pub unsafe extern "C" fn rebuild_collider_grid(
    count: i32,
    cell_size: f32,
    min_x: f32,
    min_z: f32,
    cols: i32,
    rows: i32,
) {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    collision::rebuild_collider_grid_impl(a, count, cell_size, min_x, min_z, cols, rows);
}

/// System 2: Resolve circle against world bounds, OBB spatial grid, and optional Plaza perimeter.
#[no_mangle]
pub unsafe extern "C" fn resolve_circle_collision(
    x: f32,
    z: f32,
    radius: f32,
    block_plaza: i32,
) {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    collision::resolve_circle_collision_impl(a, x, z, radius, block_plaza);
}

/// System 2: Batch-resolve all active zombies against static OBBs and Plaza perimeter.
#[no_mangle]
pub unsafe extern "C" fn resolve_zombies_collision_batch(count: i32, block_plaza: i32) {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    collision::resolve_zombies_collision_batch_impl(a, count, block_plaza);
}

/// System 3: Class damage multiplier & special trigger check.
#[no_mangle]
pub unsafe extern "C" fn compute_class_damage_mult(
    class_id: i32,
    stacks: f32,
    max_stacks: f32,
    dist: f32,
    player_hp_ratio: f32,
    target_hp_ratio: f32,
    is_moving: i32,
) {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    combat::compute_class_damage_mult_impl(
        a,
        class_id,
        stacks,
        max_stacks,
        dist,
        player_hp_ratio,
        target_hp_ratio,
        is_moving,
    );
}

/// System 3: Damage mitigation, poise break, windup interrupt, and knockback vector.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn compute_damage_and_stagger(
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
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    combat::compute_damage_and_stagger_impl(
        a,
        raw_dmg,
        stagger_amt,
        kb_dir_x,
        kb_dir_z,
        kb_force,
        cur_state,
        cur_hp,
        cur_stagger,
        max_stagger,
        is_heavy_armored,
    )
}

/// System 3: Incoming player damage calculation.
#[no_mangle]
pub extern "C" fn compute_player_damage_taken(
    amount: f32,
    mods_dmg_taken: f32,
    stats_dmg_taken_mult: f32,
    def: f32,
) -> i32 {
    combat::compute_player_damage_taken_impl(amount, mods_dmg_taken, stats_dmg_taken_mult, def)
}

/// System 3: Bulk melee arc cone hit detection over shared zombie positions.
#[no_mangle]
pub unsafe extern "C" fn evaluate_melee_arc_hits(
    count: i32,
    px: f32,
    pz: f32,
    face_x: f32,
    face_z: f32,
    range: f32,
    arc_cos: f32,
) -> i32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    combat::evaluate_melee_arc_hits_impl(a, count, px, pz, face_x, face_z, range, arc_cos)
}

/// System 3: Nearest living chain-lightning target scan.
#[no_mangle]
pub unsafe extern "C" fn find_nearest_chain_target(
    count: i32,
    src_idx: i32,
    src_x: f32,
    src_z: f32,
    max_range_sq: f32,
) -> i32 {
    let a = &*core::ptr::addr_of!(ARENA);
    combat::find_nearest_chain_target_impl(a, count, src_idx, src_x, src_z, max_range_sq)
}

/// System 3: Combo rank tier index lookup.
#[no_mangle]
pub extern "C" fn get_combo_tier_index(combo: i32) -> i32 {
    combat::get_combo_tier_index_impl(combo)
}

/// System 4: Build 64x96 walkability grid from active OBB colliders and optional Plaza perimeter.
#[no_mangle]
pub unsafe extern "C" fn build_nav_grid(block_plaza: i32) {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    pathfinding::build_nav_grid_impl(a, block_plaza);
}

/// System 4: Compute cached 8-way obstacle-avoiding steering flow field toward target.
#[no_mangle]
pub unsafe extern "C" fn compute_flow_field(target_x: f32, target_z: f32) -> i32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    pathfinding::compute_flow_field_impl(a, target_x, target_z)
}

/// System 4: Shortest-path waypoint search over nav grid.
#[no_mangle]
pub unsafe extern "C" fn find_path_waypoints(
    start_x: f32,
    start_z: f32,
    goal_x: f32,
    goal_z: f32,
) -> i32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    pathfinding::find_path_waypoints_impl(a, start_x, start_z, goal_x, goal_z)
}

/// System 5: Generate Wave 1..16+ difficulty multipliers and enemy specs into `wg_wave_*`.
#[no_mangle]
pub unsafe extern "C" fn generate_wave_roster(wave_num: i32) {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    worldgen::generate_wave_roster_impl(a, wave_num);
}

/// System 5: Generate deterministic Plaza fireflies (`mode=0`) or Combat ash (`mode=1`).
#[no_mangle]
pub unsafe extern "C" fn generate_ambient_points(mode: i32, count: i32, seed_in: u32) -> u32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    worldgen::generate_ambient_points_impl(a, mode, count, seed_in)
}

/// System 5: Sample weighted Kidapawan street segments with collision + Plaza filtering.
#[no_mangle]
pub unsafe extern "C" fn pick_street_spawn_pos(
    seg_count: i32,
    total_weight: f32,
    player_x: f32,
    player_z: f32,
    min_dist: f32,
    rng_seed: u32,
) -> u32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    worldgen::pick_street_spawn_pos_impl(
        a,
        seg_count,
        total_weight,
        player_x,
        player_z,
        min_dist,
        rng_seed,
    )
}

/// System 6: Bulk projectile kinematics, Plaza/player/zombie collision scan.
#[no_mangle]
pub unsafe extern "C" fn step_projectiles(
    proj_count: i32,
    z_count: i32,
    dt: f32,
    px: f32,
    pz: f32,
    player_rad: f32,
) {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    simulation::step_projectiles_impl(a, proj_count, z_count, dt, px, pz, player_rad);
}

/// System 6: Bulk EXP orb bobbing, player magnet attraction, and pickup checks.
#[no_mangle]
pub unsafe extern "C" fn step_exp_orbs(
    count: i32,
    dt: f32,
    px: f32,
    pz: f32,
    mag_radius: f32,
) -> i32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    simulation::step_exp_orbs_impl(a, count, dt, px, pz, mag_radius)
}

/// System 6: Bulk corrosive bile pool lifetime, tick cooldown, and player hazard checks.
#[no_mangle]
pub unsafe extern "C" fn step_bile_pools(
    count: i32,
    dt: f32,
    px: f32,
    pz: f32,
    player_rad: f32,
    player_invuln: i32,
) -> i32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    simulation::step_bile_pools_impl(a, count, dt, px, pz, player_rad, player_invuln)
}

/// System 6: Bulk street pickup bobbing, elevation, and collection checks.
#[no_mangle]
pub unsafe extern "C" fn step_pickups(count: i32, dt: f32, px: f32, pz: f32) -> i32 {
    let a = &mut *core::ptr::addr_of_mut!(ARENA);
    simulation::step_pickups_impl(a, count, dt, px, pz)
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
        let (angle, rad, py, s) = if i % 3 == 2 {
            let raw = elapsed * 1.65 + fi * inv_n * 5.0;
            let cyc = floor_f32(raw);
            let phase = raw - cyc;
            let ang = fi * (TAU / 36.0) + cyc * (PI / 3.0);
            let r = 3.72 + phase * 0.72;
            let y = 1.23 + phase * (1.0 - phase) * 2.25;
            let (sin_p, _) = fast_sin_cos(phase * PI);
            (ang, r, y, 0.20 + sin_p * 0.82)
        } else {
            let raw = elapsed * 0.92 + fi * inv_n * 3.0;
            let cyc = floor_f32(raw);
            let phase = raw - cyc;
            let ang = fi * 2.399963 + elapsed * 0.28 + cyc * 1.1;
            let r = 0.20 + phase * 1.72;
            let y_raw = 4.35 + phase * (3.65 - 5.60 * phase);
            let y = if y_raw < 2.38 { 2.38 } else { y_raw };
            let (sin_p, _) = fast_sin_cos(phase * PI);
            (ang, r, y, 0.22 + sin_p * 0.90)
        };
        let (sin_a, cos_a) = fast_sin_cos(angle);

        write_mat4_xyz(
            &mut a.f_mat_out,
            i * 16,
            cos_a * rad,
            py,
            sin_a * rad,
            elapsed * 2.0 + fi,
            -angle,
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
