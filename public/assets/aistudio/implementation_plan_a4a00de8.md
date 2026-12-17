# Implementation Plan - Rust / WebAssembly Optimization Blueprint

## Goal
Identify and structure the game's core performance-critical JavaScript/TypeScript subsystems for future Rust/WebAssembly (`wasm32-unknown-unknown`) migration to guarantee zero-allocation hot paths and locked 120 FPS performance, without changing any game mechanics or gameplay rules.

---

## Subsystems Best Suited for Rust Optimization

### 1. Collision Detection & Rigid-Body Physics (`src/game/physics.ts` & collision loops in `GameEngine.ts`)
- **Current Bottleneck:** Iterating over dense entity arrays (`this.zombies`, environment colliders, projectiles) in JavaScript with nested loop distance checks and vector math (`THREE.Vector3` allocations).
- **Rust Advantage:** Struct-of-Arrays (SoA) layout, SIMD-accelerated AABB/sphere collision tests, and cache-friendly contiguous memory buffers (`Vec<f32>`).

### 2. Procedural World & Chunk Generation (`src/game/worldBuilder.ts` & `worldChunks.ts`)
- **Current Bottleneck:** Generating thousands of buildings, terrain heightmaps, street segments, props, and lighting grids via JavaScript loops and object instantiations.
- **Rust Advantage:** Fast deterministic noise generation (`simplex-noise` equivalents in Rust), parallelized chunk geometry layout, and direct pointer passing of flat vertex/index buffers.

### 3. Spatial Hashing & Enemy Pathfinding/AI (`src/game/GameEngine.ts` AI update loops)
- **Current Bottleneck:** O(N^2) or linear proximity scans across up to hundreds of active AI combatants per frame for flocking, line-of-sight, and target tracking.
- **Rust Advantage:** O(1) spatial grid hashing (`HashMap<u64, Vec<EntityId>>` or flat grid cells in contiguous memory) and fast bitwise neighbor lookups.

### 4. Particle Systems & Floating Damage Number Simulation (`FloatTextItem`, combat VFX)
- **Current Bottleneck:** Managing hundreds of active DOM or canvas floating text / particle vectors and updating opacity/velocity in JS state arrays.
- **Rust Advantage:** Pre-allocated ring buffers of particle structs updated in a single tight SIMD loop, exposing raw pointers for direct typed view rendering in Three.js.

---

## FFI & Zero-Copy Architecture Strategy
- **Linear Memory Sharing:** Pre-allocate large contiguous `ArrayBuffer` pools in WebAssembly linear memory.
- **Pointer Passing:** Pass raw pointers (`*const f32`, `*mut u8`) across the JS/WASM boundary rather than cloning or serializing JSON objects.
- **Fixed-Timestep Decoupling:** Keep deterministic physics and math ticks inside WASM while rendering smoothly via interpolation in TypeScript/Three.js.
