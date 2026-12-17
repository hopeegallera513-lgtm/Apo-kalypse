import * as THREE from 'three';
import { getGroundElevation, OrientedCollider } from './constants';
import { colorizeGeometry, MaterialPalette, ResourceRegistry, scaleGeometryUVs } from './materials';
import {
  createApocalypticFireShaderMaterial,
  createApocalypticSmokeShaderMaterial,
  createCorruptionPoolShaderMaterial,
} from './shaders';
import {
  CHUNK_SIZE,
  ChunkBucketMap,
  clipRectToChunk,
  makeWorldAlignedBoxGeo,
  WorldChunkManager,
} from './worldChunks';

export interface CombatApocalypseParams {
  chunkMgr: WorldChunkManager;
  palette: MaterialPalette;
  globalRegistry: ResourceRegistry;
  combatColliders: OrientedCollider[];
}

export interface CombatApocalypseController {
  buildCell: (
    cx: number,
    cz: number,
    chunkGroup: THREE.Group,
    chunkRegistry: ResourceRegistry,
    dynamicObjects: Set<THREE.Object3D>
  ) => ((elapsed: number, dt: number) => void) | undefined;
  updateShared: (elapsed: number) => void;
}

interface FireLightEntry {
  x: number;
  y: number;
  z: number;
  hex: number;
  intensity: number;
  phase: number;
}

/**
 * Registers the apocalyptic, monster-overrun combat zone environment into `WorldChunkManager`
 * strictly for `zone: 'combat_zone'`:
 * - Upfront registration of all lightweight `combatColliders`
 * - Multi-chunk landmarks (ruined buildings, crashed transport, wrecked vehicles, watchtowers, triage tents)
 *   registered as ref-counted spatial features that load/dispose dynamically at the 0.7x view boundary
 * - Sliced quarantine walls/pads and bucketed instanced rubble/barricades/hives/fires/firelights built per 24m chunk
 */
export function registerCombatZoneApocalypse(
  params: CombatApocalypseParams
): CombatApocalypseController {
  const { chunkMgr, palette, globalRegistry, combatColliders } = params;
  const dummy = new THREE.Object3D();

  // Deterministic PRNG for reproducible ruins, rubble & infestation layout
  let seed = 88421;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const isNearProtectedSpot = (x: number, z: number, pad = 0): boolean => {
    if (Math.hypot(x - -68, z - 0) < 9.5 + pad) return true;
    if (Math.hypot(x - -57.2, z - 0) < 6.8 + pad) return true;
    if (Math.hypot(x - -68, z - 32) < 5.5 + pad) return true;
    if (Math.hypot(x - -68, z - -32) < 5.5 + pad) return true;
    if (Math.hypot(x - 0, z - 62) < 5.5 + pad) return true;
    if (Math.hypot(x - 66, z - 12) < 5.5 + pad) return true;
    return false;
  };

  // Shared materials stay in globalRegistry so crossing chunk borders never recompiles shaders
  const bioFleshMat = globalRegistry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: palette.textures.plasterWall,
      flatShading: true,
      roughness: 0.56,
      metalness: 0.08,
      emissive: new THREE.Color(0x4a0d24),
      emissiveIntensity: 0.42,
    })
  );

  const eggGlowMat = globalRegistry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.34,
      metalness: 0.05,
      emissive: new THREE.Color(0xd9385a),
      emissiveIntensity: 1.15,
    })
  );

  const scorchDecalMat = globalRegistry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.96,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const hazardMat = globalRegistry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.72,
      metalness: 0.14,
    })
  );

  const corruptionShaderMat = globalRegistry.trackMat(createCorruptionPoolShaderMaterial());
  const fireShaderMat = globalRegistry.trackMat(createApocalypticFireShaderMaterial());
  const smokeShaderMat = globalRegistry.trackMat(createApocalypticSmokeShaderMaterial());

  // Spatial chunk buckets for all instanced elements & firelights
  const fireBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const smokeBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const corruptionBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const rubbleDarkBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const rubbleBrickBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const rebarBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const plankBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const barrelBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const barrierBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const barrierStripeBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const sandbagBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const boneSpikeBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const eggSacBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const bioPodBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const scorchBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const craterRimBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const deadTrunkBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const deadBranchBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const wallButtressBuckets = new ChunkBucketMap<{ bx: number; bz: number; alongX: boolean }>();
  const fireLightBuckets = new ChunkBucketMap<FireLightEntry>();

  const queueFire = (x: number, y: number, z: number, scaleXZ = 1.6, scaleY = 2.6, withSmoke = true) => {
    for (let k = 0; k < 2; k++) {
      dummy.position.set(x, y + scaleY * 0.48, z);
      dummy.rotation.set(0, k * (Math.PI * 0.5) + (rand() - 0.5) * 0.35, 0);
      dummy.scale.set(scaleXZ, scaleY, 1);
      dummy.updateMatrix();
      fireBuckets.push(x, z, dummy.matrix.clone());
    }
    if (withSmoke) {
      const smokeW = scaleXZ * 2.15;
      const smokeH = scaleY * 3.1;
      for (let k = 0; k < 2; k++) {
        dummy.position.set(x, y + scaleY * 0.65 + smokeH * 0.45, z);
        dummy.rotation.set(0, k * (Math.PI * 0.5) + 0.35, 0);
        dummy.scale.set(smokeW, smokeH, 1);
        dummy.updateMatrix();
        smokeBuckets.push(x, z, dummy.matrix.clone());
      }
    }
  };

  const queueRubbleCluster = (cx: number, cz: number, radius: number, count: number, yBase?: number) => {
    const gy = yBase ?? getGroundElevation(cx, cz);
    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * radius;
      const rx = cx + Math.cos(ang) * rad;
      const rz = cz + Math.sin(ang) * rad;
      const s = 0.28 + rand() * 0.68;
      dummy.position.set(rx, gy + s * 0.24, rz);
      dummy.rotation.set((rand() - 0.5) * 1.1, rand() * Math.PI * 2, (rand() - 0.5) * 1.1);
      dummy.scale.set(s * (0.8 + rand() * 0.7), s * (0.45 + rand() * 0.5), s * (0.8 + rand() * 0.6));
      dummy.updateMatrix();
      if (rand() < 0.38) {
        rubbleBrickBuckets.push(rx, rz, dummy.matrix.clone());
      } else {
        rubbleDarkBuckets.push(rx, rz, dummy.matrix.clone());
      }
    }
  };

  const queueRebarBurst = (cx: number, cy: number, cz: number, count = 4) => {
    for (let i = 0; i < count; i++) {
      const rx = cx + (rand() - 0.5) * 1.2;
      const rz = cz + (rand() - 0.5) * 1.2;
      dummy.position.set(rx, cy + 0.5 + rand() * 0.7, rz);
      dummy.rotation.set((rand() - 0.5) * 0.9, rand() * Math.PI * 2, (rand() - 0.5) * 0.9);
      dummy.scale.set(1, 0.7 + rand() * 0.9, 1);
      dummy.updateMatrix();
      rebarBuckets.push(rx, rz, dummy.matrix.clone());
    }
  };

  const queuePlankScatter = (cx: number, cz: number, radius: number, count: number, yBase?: number) => {
    const gy = yBase ?? getGroundElevation(cx, cz);
    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = rand() * radius;
      const px = cx + Math.cos(ang) * rad;
      const pz = cz + Math.sin(ang) * rad;
      dummy.position.set(px, gy + 0.08 + rand() * 0.08, pz);
      dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI, (rand() - 0.5) * 0.18);
      dummy.scale.set(0.75 + rand() * 0.85, 1, 0.8 + rand() * 0.6);
      dummy.updateMatrix();
      plankBuckets.push(px, pz, dummy.matrix.clone());
    }
  };

  const addLocalBox = (
    reg: ResourceRegistry,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    hex: number,
    mat: THREE.Material,
    parent: THREE.Object3D,
    opts?: { rx?: number; ry?: number; rz?: number; castShadow?: boolean; uvTile?: number }
  ): THREE.Mesh => {
    const raw = new THREE.BoxGeometry(w, h, d);
    if (opts?.uvTile) {
      scaleGeometryUVs(raw, opts.uvTile, opts.uvTile);
    } else if (Math.max(w, h, d) > 5) {
      const s = Math.max(1, Math.min(20, Math.round(Math.max(w, h, d) / 5.5)));
      scaleGeometryUVs(raw, s, s);
    }
    const geo = colorizeGeometry(raw, hex, 0.045, reg);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (opts?.rx) mesh.rotation.x = opts.rx;
    if (opts?.ry) mesh.rotation.y = opts.ry;
    if (opts?.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts?.castShadow ?? true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. Fortified Quarantine Containment Wall Specs & Guard Tents/Watchtowers
  // =========================================================================
  const tentSpots: ReadonlyArray<readonly [number, number, number]> = [
    [-28, -24, 0.15],
    [-16, -24, -0.08],
    [22, 22, 0.3],
    [32, 14, -0.22],
    [0, -28, 0.0],
    [4, 26, 0.12],
  ];
  tentSpots.forEach(([tx, tz, yaw], idx) => {
    chunkMgr.addFeature({
      id: `apoc_q_tent_${idx}`,
      zone: 'combat_zone',
      minX: tx - 4.5,
      maxX: tx + 4.5,
      minZ: tz - 4.5,
      maxZ: tz + 4.5,
      minY: 1,
      maxY: 5,
      build: (reg) => {
        const tg = new THREE.Group();
        tg.position.set(tx, 1.42, tz);
        tg.rotation.y = yaw;
        addLocalBox(reg, 7.2, 2.2, 4.6, 0, 1.1, 0, 0x4b5542, palette.cloth, tg);
        addLocalBox(reg, 7.6, 0.26, 2.9, 0, 2.65, -1.18, 0x3f4938, palette.cloth, tg, { rx: 0.38 });
        addLocalBox(reg, 7.6, 0.26, 2.9, 0, 2.65, 1.18, 0x394233, palette.cloth, tg, { rx: -0.38 });
        return { root: tg };
      },
    });
  });

  const qWalls: ReadonlyArray<{ x: number; z: number; len: number; alongX: boolean }> = [
    { x: 2, z: -49.6, len: 108.6, alongX: true },
    { x: 2, z: 49.6, len: 108.6, alongX: true },
    { x: -52.2, z: 0, len: 99.2, alongX: false },
    { x: 56.2, z: 0, len: 99.2, alongX: false },
  ];
  qWalls.forEach((w) => {
    const count = Math.floor(w.len / 12);
    for (let i = 0; i <= count; i++) {
      const offset = -w.len / 2 + (i / count) * w.len;
      const bx = w.alongX ? w.x + offset : w.x;
      const bz = w.alongX ? w.z : w.z + offset;
      wallButtressBuckets.push(bx, bz, { bx, bz, alongX: w.alongX });
    }
  });

  const towerCorners: ReadonlyArray<readonly [number, number]> = [
    [-51.2, -48.6],
    [55.2, -48.6],
    [55.2, 48.6],
    [-51.2, 48.6],
  ];
  towerCorners.forEach(([tx, tz], idx) => {
    chunkMgr.addFeature({
      id: `apoc_watchtower_${idx}`,
      zone: 'combat_zone',
      minX: tx - 2.6,
      maxX: tx + 2.6,
      minZ: tz - 2.6,
      maxZ: tz + 2.6,
      minY: 0,
      maxY: 10,
      build: (reg) => {
        const tw = new THREE.Group();
        tw.position.set(tx, 0.2, tz);
        for (const [lx, lz] of [
          [-1.5, -1.5],
          [1.5, -1.5],
          [-1.5, 1.5],
          [1.5, 1.5],
        ]) {
          addLocalBox(reg, 0.32, 6.4, 0.32, lx, 3.2, lz, 0x3e444c, palette.metal, tw);
        }
        addLocalBox(reg, 3.9, 0.32, 3.9, 0, 6.2, 0, 0x4b5158, palette.metal, tw);
        addLocalBox(reg, 3.7, 1.35, 3.7, 0, 7.0, 0, 0x5c5d54, palette.stone, tw);
        addLocalBox(reg, 4.3, 0.24, 4.3, 0, 8.65, 0, 0x5e4135, palette.roof, tw, {
          rx: idx % 2 === 0 ? 0.1 : -0.08,
          rz: idx < 2 ? -0.07 : 0.09,
        });
        if (idx === 0 || idx === 3) {
          const bLight = new THREE.Mesh(
            colorizeGeometry(new THREE.SphereGeometry(0.28, 6, 4), 0xef4444, 0.02, reg),
            eggGlowMat
          );
          bLight.position.set(0, 9.1, 0);
          tw.add(bLight);
        }
        return { root: tw };
      },
    });
  });

  // Smoldering Watch-Fires & Monster Breaches along outer Quarantine Wall
  queueFire(-52.8, 0.2, -26, 1.7, 3.0, true);
  queueFire(-52.8, 0.2, 24, 1.5, 2.5, true);
  queueFire(20, 0.2, 50.4, 1.6, 2.7, true);
  queueFire(57.0, 0.2, -16, 1.8, 3.1, true);
  queueRubbleCluster(-53.2, -26, 3.2, 12, 0.16);
  queueRubbleCluster(-53.2, 24, 3.0, 10, 0.16);
  queueRubbleCluster(20, 50.8, 3.4, 11, 0.16);
  queueRubbleCluster(57.2, -16, 3.2, 12, 0.16);

  // Military Checkpoint Sandbag Bunkers flanking Combat Return Portal (-57.2, 0)
  for (const sz of [-6.8, 6.8]) {
    for (let i = 0; i < 4; i++) {
      const s1x = -55.6 - i * 0.95;
      dummy.position.set(s1x, 0.32, sz);
      dummy.rotation.set(0, 0.12 * (i - 1.5), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sandbagBuckets.push(s1x, sz, dummy.matrix.clone());

      const s2x = -55.8 - i * 0.92;
      dummy.position.set(s2x, 0.68, sz);
      dummy.rotation.set(0, -0.08 * (i - 1.5), 0);
      dummy.updateMatrix();
      sandbagBuckets.push(s2x, sz, dummy.matrix.clone());
    }
    const bx = -54.8;
    const bz = sz + (sz < 0 ? -1.4 : 1.4);
    dummy.position.set(bx, 0.62, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    barrelBuckets.push(bx, bz, dummy.matrix.clone());
    queueFire(bx, 1.05, bz, 0.85, 1.55, false);
  }

  // =========================================================================
  // 2. Gap-Filling Bombed-Out & Collapsed Ruined Buildings (Features)
  // =========================================================================
  interface RuinedBuildingSpec {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    wallHex: number;
    roofHex: number;
    yaw?: number;
    burning?: boolean;
    overrun?: boolean;
  }

  const ruinedBuildingSpecs: RuinedBuildingSpec[] = [
    { x: -104, z: -74, w: 18, h: 7.4, d: 18, wallHex: 0x6b645c, roofHex: 0x5c362c, burning: true, overrun: true },
    { x: -136, z: -70, w: 20, h: 6.2, d: 18, wallHex: 0x5e5b58, roofHex: 0x4b423c, burning: false },
    { x: -105, z: 54, w: 17, h: 7.2, d: 14, wallHex: 0x67615a, roofHex: 0x623b2f, burning: true },
    { x: -106, z: 179, w: 18, h: 6.8, d: 15, wallHex: 0x625d56, roofHex: 0x4c545b, overrun: true },
    { x: -138, z: -6, w: 18, h: 6.4, d: 18, wallHex: 0x5c5854, roofHex: 0x553b31, burning: false },
    { x: 20, z: -76, w: 20, h: 7.6, d: 16, wallHex: 0x6e665d, roofHex: 0x61382c, burning: true, overrun: true },
    { x: 24, z: -128, w: 16, h: 6.2, d: 18, wallHex: 0x5f5b56, roofHex: 0x4d433d, burning: false },
    { x: 118, z: -84, w: 16, h: 7.0, d: 20, wallHex: 0x66615b, roofHex: 0x5b352c, burning: true },
    { x: 118, z: -136, w: 16, h: 6.6, d: 20, wallHex: 0x5e5954, roofHex: 0x495057, overrun: true },
    { x: 78, z: -12, w: 14, h: 6.8, d: 18, wallHex: 0x696259, roofHex: 0x5c362c, burning: true, overrun: true },
    { x: 80, z: 14, w: 14, h: 6.0, d: 14, wallHex: 0x5d5a56, roofHex: 0x4b4642, burning: false },
    { x: 118, z: 108, w: 16, h: 6.8, d: 20, wallHex: 0x635e58, roofHex: 0x4e423a, burning: true },
    { x: 82, z: 152, w: 16, h: 6.4, d: 14, wallHex: 0x645e57, roofHex: 0x563930, overrun: true },
    { x: -10, z: 114, w: 18, h: 7.2, d: 16, wallHex: 0x6b645c, roofHex: 0x5c3a2e, burning: true, overrun: true },
    { x: 12, z: 116, w: 15, h: 6.4, d: 16, wallHex: 0x5f5b55, roofHex: 0x4a544e, burning: false },
    { x: -42, z: 68, w: 11, h: 5.2, d: 10, wallHex: 0x686058, roofHex: 0x5e382b, burning: true },
  ];

  ruinedBuildingSpecs.forEach((spec, idx) => {
    const { x, z, w, h, d, wallHex, roofHex, yaw = 0, burning = false, overrun = false } = spec;
    const gy = getGroundElevation(x, z);

    // Upfront collision registration + deterministic scatter queues
    combatColliders.push({ cx: x, cz: z, halfW: w * 0.5 + 0.35, halfD: d * 0.5 + 0.35, yawRad: yaw });
    queueRubbleCluster(x + w * 0.24, z + d * 0.42, Math.min(w, d) * 0.45, 16, gy);
    queueRubbleCluster(x - w * 0.22, z + d * 0.46, Math.min(w, d) * 0.32, 10, gy);
    queueRebarBurst(x + w * 0.32, gy + h * 0.46, z - d * 0.46, 4);
    queueRebarBurst(x - w * 0.42, gy + h * 0.34, z + d * 0.32, 3);
    queuePlankScatter(x, z + d * 0.52, 4.2, 5, gy);

    if (burning) {
      queueFire(x + (rand() - 0.5) * w * 0.22, gy + 0.65, z + (rand() - 0.5) * d * 0.22, 2.2, 3.9, true);
      queueFire(x - w * 0.18, gy + h * 0.62, z - d * 0.14, 1.35, 2.3, false);
    }

    if (overrun) {
      const cx = x + w * 0.15;
      const cz = z + d * 0.52;
      dummy.position.set(cx, gy + 0.06, cz);
      dummy.rotation.set(-Math.PI / 2, rand() * Math.PI * 2, 0);
      dummy.scale.set(4.6, 4.6, 1);
      dummy.updateMatrix();
      corruptionBuckets.push(cx, cz, dummy.matrix.clone());

      for (let b = 0; b < 5; b++) {
        const ba = rand() * Math.PI * 2;
        const br = 0.8 + rand() * 2.4;
        const bx = x + w * 0.15 + Math.cos(ba) * br;
        const bz = z + d * 0.45 + Math.sin(ba) * br;
        dummy.position.set(bx, gy + 0.9, bz);
        dummy.rotation.set((rand() - 0.5) * 0.5, ba, (rand() - 0.5) * 0.55);
        dummy.scale.set(0.8 + rand() * 0.5, 0.9 + rand() * 0.9, 0.8 + rand() * 0.5);
        dummy.updateMatrix();
        boneSpikeBuckets.push(bx, bz, dummy.matrix.clone());
      }
    }

    chunkMgr.addFeature({
      id: `apoc_ruin_${idx}`,
      zone: 'combat_zone',
      minX: x - w * 0.55 - 1,
      maxX: x + w * 0.55 + 1,
      minZ: z - d * 0.55 - 1,
      maxZ: z + d * 0.55 + 1,
      minY: gy,
      maxY: gy + h + 2,
      build: (reg) => {
        const g = new THREE.Group();
        g.position.set(x, gy, z);
        g.rotation.y = yaw;
        addLocalBox(reg, w + 1.4, 0.36, d + 1.4, 0, 0.18, 0, 0x4b4e52, palette.stone, g, { castShadow: false });
        const wallT = 0.85;
        addLocalBox(reg, w * 0.62, h, wallT, -w * 0.19, h * 0.5 + 0.2, -d * 0.5 + wallT * 0.5, wallHex, palette.stone, g);
        addLocalBox(reg, w * 0.36, h * 0.52, wallT, w * 0.32, h * 0.26 + 0.2, -d * 0.5 + wallT * 0.5, wallHex, palette.stone, g);
        addLocalBox(reg, wallT, h * 0.88, d * 0.56, -w * 0.5 + wallT * 0.5, h * 0.44 + 0.2, -d * 0.22, wallHex, palette.stone, g);
        addLocalBox(reg, wallT, h * 0.38, d * 0.38, -w * 0.5 + wallT * 0.5, h * 0.19 + 0.2, d * 0.31, wallHex, palette.stone, g);
        addLocalBox(reg, wallT, h * 0.62, d * 0.42, w * 0.5 - wallT * 0.5, h * 0.31 + 0.2, -d * 0.29, wallHex, palette.stone, g);
        addLocalBox(reg, wallT, h * 0.44, d * 0.3, w * 0.5 - wallT * 0.5, h * 0.22 + 0.2, d * 0.35, wallHex, palette.stone, g);
        addLocalBox(reg, w * 0.28, h * 0.58, wallT, -w * 0.36, h * 0.29 + 0.2, d * 0.5 - wallT * 0.5, wallHex, palette.stone, g);
        addLocalBox(reg, w * 0.24, h * 0.42, wallT, w * 0.38, h * 0.21 + 0.2, d * 0.5 - wallT * 0.5, wallHex, palette.stone, g);
        addLocalBox(reg, w - 1.4, 0.26, d - 1.4, 0, 0.42, 0, 0x262426, palette.road, g, { castShadow: false });
        addLocalBox(reg, w * 0.68, 0.42, d * 0.62, -w * 0.08, h * 0.42, -d * 0.08, 0x5c5c5e, palette.stone, g, {
          rx: 0.24,
          rz: -0.18,
        });
        addLocalBox(reg, w * 0.72, 0.32, d * 0.72, -w * 0.12, h * 0.78, -d * 0.12, roofHex, palette.roof, g, {
          rx: 0.32,
          rz: -0.22,
        });
        for (let r = -1; r <= 1; r++) {
          addLocalBox(reg, 0.28, 0.28, d * 0.82, r * (w * 0.22), h * 0.72, -d * 0.04, 0x2c2019, palette.wood, g, {
            rx: 0.12 * r,
            rz: -0.16,
          });
        }
        addLocalBox(reg, 1.8, 1.9, 0.22, -w * 0.25, Math.min(h - 1.2, 2.8), -d * 0.5 - 0.06, 0x1a191c, palette.metal, g, {
          castShadow: false,
        });
        addLocalBox(reg, 0.22, 1.9, 1.8, -w * 0.5 - 0.06, Math.min(h - 1.2, 2.8), -d * 0.22, 0x1a191c, palette.metal, g, {
          castShadow: false,
        });
        return { root: g };
      },
    });
  });

  // =========================================================================
  // 3. Overrun Pilot Elementary Oval Evacuation Camp & Crashed Transport Wreck
  // =========================================================================
  const ovalX = 86;
  const ovalZ = 212;
  const ovalY = getGroundElevation(ovalX, ovalZ);
  combatColliders.push({ cx: ovalX, cz: ovalZ + 2, halfW: 2.6, halfD: 5.2, yawRad: 0.62 });
  queueFire(ovalX + 0.5, ovalY + 1.5, ovalZ + 3.2, 2.8, 4.8, true);
  queueFire(ovalX - 1.8, ovalY + 0.5, ovalZ - 1.5, 1.9, 3.2, true);
  queueRubbleCluster(ovalX, ovalZ + 2, 8.5, 22, ovalY);

  chunkMgr.addFeature({
    id: 'apoc_oval_crash_heli',
    zone: 'combat_zone',
    minX: ovalX - 8,
    maxX: ovalX + 8,
    minZ: ovalZ - 10,
    maxZ: ovalZ + 12,
    minY: ovalY,
    maxY: ovalY + 5,
    build: (reg) => {
      const heliGroup = new THREE.Group();
      heliGroup.position.set(ovalX, ovalY, ovalZ + 2);
      heliGroup.rotation.y = 0.62;
      addLocalBox(reg, 3.4, 2.5, 9.2, 0, 1.35, 0, 0x3b443b, palette.metal, heliGroup, { rx: 0.14, rz: -0.26 });
      addLocalBox(reg, 1.2, 1.1, 6.2, -0.5, 1.4, -7.2, 0x353d35, palette.metal, heliGroup, { rx: -0.18, ry: 0.28 });
      addLocalBox(reg, 10.5, 0.14, 0.55, 0.2, 2.75, 0.6, 0x25282c, palette.metal, heliGroup, { ry: 0.45, rz: -0.22 });
      addLocalBox(reg, 0.55, 0.14, 9.4, 0.2, 2.75, 0.6, 0x25282c, palette.metal, heliGroup, { ry: 0.45, rx: 0.18 });
      addLocalBox(reg, 2.6, 1.2, 2.2, 0, 1.65, 4.2, 0x16191e, palette.metal, heliGroup, { rx: 0.22, rz: -0.26 });
      return { root: heliGroup };
    },
  });

  (
    [
      [71, 198, 0.4],
      [101, 200, -0.35],
      [72, 226, -0.25],
      [100, 226, 0.5],
    ] as const
  ).forEach(([tx, tz, yaw], idx) => {
    combatColliders.push({ cx: tx, cz: tz, halfW: 2.9, halfD: 2.0, yawRad: yaw });
    chunkMgr.addFeature({
      id: `apoc_oval_tent_${idx}`,
      zone: 'combat_zone',
      minX: tx - 3.6,
      maxX: tx + 3.6,
      minZ: tz - 3.6,
      maxZ: tz + 3.6,
      minY: ovalY,
      maxY: ovalY + 4,
      build: (reg) => {
        const et = new THREE.Group();
        et.position.set(tx, ovalY, tz);
        et.rotation.y = yaw;
        addLocalBox(reg, 5.6, 1.9, 3.8, 0, 0.95, 0, 0x565a4a, palette.cloth, et, { rz: 0.08 });
        addLocalBox(reg, 6.0, 0.22, 2.5, 0, 2.15, -0.95, 0x45493b, palette.cloth, et, { rx: 0.42, rz: 0.12 });
        addLocalBox(reg, 6.0, 0.22, 2.5, 0, 2.0, 0.95, 0x3b3f33, palette.cloth, et, { rx: -0.52, rz: 0.06 });
        return { root: et };
      },
    });
  });

  // =========================================================================
  // 4. Overturned, Smashed & Burning Vehicle Wrecks (Features + Colliders)
  // =========================================================================
  interface WreckSpec {
    x: number;
    z: number;
    yaw: number;
    kind: 'truck' | 'suv' | 'jeepney' | 'sedan';
    flipped?: boolean;
    burning?: boolean;
  }

  const wreckSpecs: WreckSpec[] = [
    { x: -75.8, z: -15.5, yaw: 0.52, kind: 'truck', flipped: false, burning: true },
    { x: -60.5, z: 17.5, yaw: -0.78, kind: 'suv', flipped: true, burning: true },
    { x: -74.5, z: -42.0, yaw: 1.15, kind: 'jeepney', flipped: false, burning: true },
    { x: -61.2, z: -78.0, yaw: -0.35, kind: 'sedan', flipped: true, burning: false },
    { x: -75.0, z: 43.0, yaw: -0.42, kind: 'jeepney', flipped: false, burning: false },
    { x: -60.8, z: 86.0, yaw: 0.68, kind: 'truck', flipped: false, burning: true },
    { x: -74.5, z: 118.0, yaw: 2.1, kind: 'suv', flipped: true, burning: false },
    { x: -28.0, z: 53.2, yaw: 1.42, kind: 'jeepney', flipped: false, burning: true },
    { x: 18.0, z: 59.0, yaw: -1.85, kind: 'suv', flipped: true, burning: true },
    { x: 52.0, z: 53.5, yaw: 1.28, kind: 'sedan', flipped: false, burning: false },
    { x: 64.0, z: 44.5, yaw: 0.92, kind: 'truck', flipped: false, burning: true },
    { x: 67.2, z: -16.0, yaw: -0.25, kind: 'suv', flipped: false, burning: true },
    { x: 60.8, z: -38.0, yaw: 0.55, kind: 'sedan', flipped: true, burning: false },
    { x: 67.0, z: 26.0, yaw: 0.18, kind: 'jeepney', flipped: false, burning: false },
    { x: 79.0, z: 56.0, yaw: 1.95, kind: 'truck', flipped: false, burning: true },
    { x: -26.0, z: -58.8, yaw: 1.38, kind: 'suv', flipped: false, burning: true },
    { x: 24.0, z: -53.4, yaw: -1.32, kind: 'jeepney', flipped: true, burning: true },
    { x: 84.0, z: -58.5, yaw: 1.65, kind: 'sedan', flipped: false, burning: false },
    { x: -12.0, z: 132.4, yaw: 1.22, kind: 'truck', flipped: false, burning: true },
    { x: 48.0, z: 137.8, yaw: -1.48, kind: 'suv', flipped: false, burning: false },
    { x: 131.5, z: 36.0, yaw: 0.35, kind: 'jeepney', flipped: false, burning: true },
  ];

  wreckSpecs.forEach((spec, idx) => {
    const { x, z, yaw, kind, flipped = false, burning = false } = spec;
    const gy = getGroundElevation(x, z);
    const rx = flipped ? 0.12 : (rand() - 0.5) * 0.06;
    const rz = flipped ? Math.PI * 0.88 : (rand() - 0.5) * 0.14;

    if (kind === 'truck') {
      combatColliders.push({ cx: x, cz: z, halfW: 1.25, halfD: 2.75, yawRad: yaw });
    } else if (kind === 'jeepney') {
      combatColliders.push({ cx: x, cz: z, halfW: 0.95, halfD: 2.05, yawRad: yaw });
    } else if (kind === 'suv') {
      combatColliders.push({ cx: x, cz: z, halfW: 1.02, halfD: 2.15, yawRad: yaw });
    } else {
      combatColliders.push({ cx: x, cz: z, halfW: 0.92, halfD: 1.95, yawRad: yaw });
    }

    queueRubbleCluster(x, z, 2.8, 6, gy);

    dummy.position.set(x, gy + 0.04, z);
    dummy.rotation.set(-Math.PI / 2, yaw, 0);
    dummy.scale.set(2.9, 3.6, 1);
    dummy.updateMatrix();
    scorchBuckets.push(x, z, dummy.matrix.clone());

    if (burning) {
      queueFire(x, gy + 0.9, z, 1.75, 3.1, true);
    }

    chunkMgr.addFeature({
      id: `apoc_wreck_${idx}`,
      zone: 'combat_zone',
      minX: x - 3.6,
      maxX: x + 3.6,
      minZ: z - 3.6,
      maxZ: z + 3.6,
      minY: gy,
      maxY: gy + 3.5,
      build: (reg) => {
        const v = new THREE.Group();
        v.position.set(x, gy + (flipped ? 0.82 : 0.1), z);
        v.rotation.set(rx, yaw, rz);
        if (kind === 'truck') {
          addLocalBox(reg, 2.2, 1.05, 5.4, 0, 0.65, 0, 0x4a453f, palette.metal, v);
          addLocalBox(reg, 2.1, 1.15, 1.9, 0, 1.55, 1.65, 0x584c42, palette.metal, v);
          addLocalBox(reg, 2.15, 1.65, 3.3, 0, 1.85, -1.05, 0x42473d, palette.stone, v, { rz: 0.08 });
          addLocalBox(reg, 1.85, 0.7, 0.16, 0, 1.55, 2.62, 0x15181c, palette.metal, v, { castShadow: false });
        } else if (kind === 'jeepney') {
          addLocalBox(reg, 1.65, 0.9, 3.9, 0, 0.58, 0, 0x694238, palette.metal, v);
          addLocalBox(reg, 1.58, 0.82, 2.4, 0, 1.38, -0.25, 0x544a42, palette.metal, v, { rz: -0.09 });
          addLocalBox(reg, 1.4, 0.55, 0.14, 0, 1.32, 1.02, 0x15181c, palette.metal, v, { castShadow: false });
        } else if (kind === 'suv') {
          addLocalBox(reg, 1.85, 0.75, 4.2, 0, 0.52, 0, 0x523b38, palette.metal, v);
          addLocalBox(reg, 1.68, 0.68, 2.25, 0, 1.18, -0.2, 0x453533, palette.metal, v);
          addLocalBox(reg, 1.5, 0.48, 0.15, 0, 1.15, 0.95, 0x15181c, palette.metal, v, { castShadow: false });
        } else {
          addLocalBox(reg, 1.7, 0.66, 3.8, 0, 0.45, 0, 0x4b5159, palette.metal, v);
          addLocalBox(reg, 1.54, 0.58, 1.9, 0, 1.02, -0.15, 0x3f444b, palette.metal, v);
        }
        const wheelGeo = colorizeGeometry(
          new THREE.CylinderGeometry(0.36, 0.36, 0.26, 6).rotateZ(Math.PI / 2),
          0x1b1c1f,
          0.02,
          reg
        );
        for (const [wx, wz] of [
          [-0.86, 1.35],
          [0.86, 1.35],
          [-0.86, -1.35],
          [0.86, -1.35],
        ]) {
          const wheel = new THREE.Mesh(wheelGeo, palette.road);
          wheel.position.set(wx, 0.34, wz);
          v.add(wheel);
        }
        return { root: v };
      },
    });
  });

  // =========================================================================
  // 5. Military Barricades, Jersey Barriers & Loose Barrels
  // =========================================================================
  const addBarricadeCluster = (cx: number, cz: number, yaw: number, count: number, withFireBarrel = false) => {
    if (isNearProtectedSpot(cx, cz, 1.5)) return;
    const gy = getGroundElevation(cx, cz);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    for (let i = 0; i < count; i++) {
      const off = (i - (count - 1) * 0.5) * 2.55;
      const bx = cx + cosY * off;
      const bz = cz - sinY * off;
      const tilt = (rand() - 0.5) * 0.18;
      dummy.position.set(bx, gy + 0.56, bz);
      dummy.rotation.set(0, yaw + tilt, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barrierBuckets.push(bx, bz, dummy.matrix.clone());

      dummy.position.set(bx, gy + 1.06, bz);
      dummy.updateMatrix();
      barrierStripeBuckets.push(bx, bz, dummy.matrix.clone());
    }
    combatColliders.push({
      cx,
      cz,
      halfW: count * 2.55 * 0.5 + 0.15,
      halfD: 0.58,
      yawRad: yaw,
      phaseable: true,
    });

    if (withFireBarrel) {
      const fx = cx + cosY * (count * 1.35 + 0.6);
      const fz = cz - sinY * (count * 1.35 + 0.6);
      dummy.position.set(fx, gy + 0.55, fz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      barrelBuckets.push(fx, fz, dummy.matrix.clone());
      queueFire(fx, gy + 1.02, fz, 0.85, 1.65, false);
    }
  };

  const barricadeSpecs: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
    [-77.2, -5.0, 0.22, 2, true],
    [-77.2, 14.0, -0.18, 2, true],
    [-58.5, -24.0, -0.35, 2, false],
    [-58.5, 34.0, 0.25, 2, true],
    [-76.5, -64.0, 0.12, 2, true],
    [-58.5, 68.0, -0.22, 2, true],
    [-38.0, 52.0, 0.15, 2, true],
    [-12.0, 60.2, -0.18, 2, false],
    [28.0, 52.2, 0.2, 2, true],
    [-38.0, -52.2, -0.15, 2, true],
    [8.0, -60.2, 0.12, 2, true],
    [48.0, -52.2, -0.22, 2, false],
    [60.2, -26.0, Math.PI * 0.5 + 0.18, 2, true],
    [68.0, 4.0, Math.PI * 0.5 - 0.14, 2, true],
    [76.0, 44.0, Math.PI * 0.5 + 0.22, 2, true],
    [76.0, 68.0, Math.PI * 0.5 - 0.22, 2, true],
    [32.0, 131.5, 0.16, 2, true],
    [-26.0, 138.8, -0.14, 2, true],
  ];
  barricadeSpecs.forEach(([x, z, yaw, cnt, fire]) => addBarricadeCluster(x, z, yaw, cnt, fire));

  const looseBarrelCoords: ReadonlyArray<readonly [number, number, boolean]> = [
    [-82.5, -10, true],
    [-82.5, 11, false],
    [-53.6, -16, true],
    [-53.6, 15, false],
    [-46, 51.5, true],
    [-4, 51.2, false],
    [38, 60.5, true],
    [59, 44, true],
    [70, 56, false],
    [60, -4, true],
    [-18, -51.5, true],
    [34, -60.5, false],
    [46, 72, true],
    [-20, 74, false],
    [68, 128, true],
  ];
  looseBarrelCoords.forEach(([bx, bz, burning], idx) => {
    const gy = getGroundElevation(bx, bz);
    const tipped = !burning && idx % 3 === 1;
    dummy.position.set(bx, gy + (tipped ? 0.34 : 0.55), bz);
    dummy.rotation.set(tipped ? Math.PI * 0.5 : 0, idx * 1.1, tipped ? 0.2 : 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    barrelBuckets.push(bx, bz, dummy.matrix.clone());
    if (burning) {
      queueFire(bx, gy + 1.02, bz, 0.82, 1.55, false);
    }
  });

  // =========================================================================
  // 6. Monster-Overrun Infestation Hives & Blast Craters
  // =========================================================================
  const addMonsterHive = (hx: number, hz: number, scale = 1.0, hasCollider = false) => {
    const gy = getGroundElevation(hx, hz);

    dummy.position.set(hx, gy + 0.055, hz);
    dummy.rotation.set(-Math.PI / 2, rand() * Math.PI * 2, 0);
    dummy.scale.set(4.8 * scale, 4.8 * scale, 1);
    dummy.updateMatrix();
    corruptionBuckets.push(hx, hz, dummy.matrix.clone());

    const podCount = 3;
    for (let p = 0; p < podCount; p++) {
      const pa = (p / podCount) * Math.PI * 2 + rand() * 0.7;
      const pr = (0.4 + rand() * 0.75) * scale;
      const px = hx + Math.cos(pa) * pr;
      const pz = hz + Math.sin(pa) * pr;
      dummy.position.set(px, gy + 0.28 * scale, pz);
      dummy.rotation.set((rand() - 0.5) * 0.3, pa, (rand() - 0.5) * 0.3);
      dummy.scale.set((0.9 + rand() * 0.5) * scale, (0.55 + rand() * 0.35) * scale, (0.9 + rand() * 0.5) * scale);
      dummy.updateMatrix();
      bioPodBuckets.push(px, pz, dummy.matrix.clone());
    }

    const spikeCount = Math.round(5 + scale * 3);
    for (let s = 0; s < spikeCount; s++) {
      const sa = (s / spikeCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const sr = (0.75 + rand() * 1.1) * scale;
      const hScale = (0.85 + rand() * 1.15) * scale;
      const sx = hx + Math.cos(sa) * sr;
      const sz = hz + Math.sin(sa) * sr;
      dummy.position.set(sx, gy + hScale * 0.95, sz);
      dummy.rotation.set(Math.sin(sa) * 0.42, -sa, -Math.cos(sa) * 0.42);
      dummy.scale.set(0.75 * scale, hScale, 0.75 * scale);
      dummy.updateMatrix();
      boneSpikeBuckets.push(sx, sz, dummy.matrix.clone());
    }

    const eggCount = Math.round(4 + scale * 2);
    for (let e = 0; e < eggCount; e++) {
      const ea = rand() * Math.PI * 2;
      const er = (0.35 + rand() * 1.25) * scale;
      const es = (0.55 + rand() * 0.55) * scale;
      const ex = hx + Math.cos(ea) * er;
      const ez = hz + Math.sin(ea) * er;
      dummy.position.set(ex, gy + 0.36 * es, ez);
      dummy.rotation.set((rand() - 0.5) * 0.4, ea, (rand() - 0.5) * 0.4);
      dummy.scale.set(es * 0.85, es * 1.18, es * 0.85);
      dummy.updateMatrix();
      eggSacBuckets.push(ex, ez, dummy.matrix.clone());
    }

    queueRubbleCluster(hx, hz, 3.2 * scale, 7, gy);

    if (hasCollider && !isNearProtectedSpot(hx, hz, 1.5)) {
      combatColliders.push({ cx: hx, cz: hz, halfW: 1.45 * scale, halfD: 1.45 * scale, yawRad: 0 });
    }
  };

  const hiveSpecs: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [-68.0, -23.0, 1.1, false],
    [-82.8, 19.5, 1.05, true],
    [-53.2, -36.0, 1.15, true],
    [-53.2, 36.0, 1.0, true],
    [-83.0, -50.0, 1.2, true],
    [-83.5, 92.0, 1.15, true],
    [-16.0, 51.0, 1.0, false],
    [32.0, 62.0, 1.1, true],
    [64.0, 56.0, 1.55, false],
    [57.2, 18.0, 1.15, true],
    [76.0, 28.0, 1.2, true],
    [78.0, 80.0, 1.1, true],
    [-22.0, -51.0, 1.05, false],
    [34.0, -51.0, 1.15, false],
    [66.0, -70.0, 1.2, true],
    [86.0, 194.0, 1.65, true],
    [86.0, 232.0, 1.35, true],
    [4.0, 88.0, 1.25, true],
    [-24.0, 84.0, 1.1, false],
  ];
  hiveSpecs.forEach(([hx, hz, sc, col]) => addMonsterHive(hx, hz, sc, col));

  const craterSpecs: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [-68, -11, 2.5, false],
    [-68, 13, 2.7, false],
    [-68, -56, 3.6, true],
    [-68, 56, 3.8, true],
    [-68, 135, 3.5, false],
    [-32, 56, 2.8, false],
    [8, 56, 3.0, true],
    [64, -56, 3.4, true],
    [64, 0, 3.2, false],
    [64, 135, 3.2, false],
    [0, -56, 3.1, true],
    [-46, -56, 2.6, false],
    [82, 56, 3.3, true],
    [42, 92, 2.8, false],
    [134, 56, 3.4, true],
    [134, -56, 3.1, false],
  ];
  craterSpecs.forEach(([cx, cz, rad, burning]) => {
    const gy = getGroundElevation(cx, cz);
    dummy.position.set(cx, gy + 0.045, cz);
    dummy.rotation.set(-Math.PI / 2, rand() * Math.PI * 2, 0);
    dummy.scale.set(rad, rad, 1);
    dummy.updateMatrix();
    scorchBuckets.push(cx, cz, dummy.matrix.clone());

    dummy.position.set(cx, gy + 0.08, cz);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(rad * 0.92, rad * 0.92, 1);
    dummy.updateMatrix();
    craterRimBuckets.push(cx, cz, dummy.matrix.clone());

    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + rand() * 0.4;
      const rr = rad * (0.78 + rand() * 0.35);
      const s = 0.25 + rand() * 0.38;
      const rx = cx + Math.cos(a) * rr;
      const rz = cz + Math.sin(a) * rr;
      dummy.position.set(rx, gy + s * 0.22, rz);
      dummy.rotation.set(rand(), rand() * Math.PI, rand());
      dummy.scale.set(s * 1.2, s * 0.45, s);
      dummy.updateMatrix();
      rubbleDarkBuckets.push(rx, rz, dummy.matrix.clone());
    }

    if (burning) {
      queueFire(cx + (rand() - 0.5) * 0.6, gy + 0.15, cz + (rand() - 0.5) * 0.6, 1.5, 2.6, true);
    }
  });

  // =========================================================================
  // 7. Ambient Street Debris Scatter & Charred Dead Trees
  // =========================================================================
  const debrisCorridors: ReadonlyArray<readonly [number, number, number, number]> = [
    [-68, -32, 11, 14],
    [-68, 28, 11, 14],
    [-68, 72, 12, 12],
    [-68, -86, 12, 12],
    [-24, 56, 14, 12],
    [24, 56, 14, 12],
    [64, 24, 10, 12],
    [64, -24, 10, 12],
    [-16, -56, 14, 12],
    [28, -56, 14, 12],
    [80, 48, 12, 14],
    [44, 88, 12, 12],
    [-16, 98, 12, 12],
    [16, 135, 14, 12],
  ];
  debrisCorridors.forEach(([dx, dz, rad, cnt]) => {
    queueRubbleCluster(dx, dz, rad, cnt);
    queuePlankScatter(dx, dz, rad * 0.85, Math.floor(cnt * 0.35));
  });

  const deadTreeSpots: ReadonlyArray<readonly [number, number, number]> = [
    [-88, -62, 1.15],
    [-92, -88, 1.05],
    [-89, 14, 1.1],
    [-90, 62, 1.2],
    [-88, 132, 1.1],
    [-46, -64, 1.0],
    [6, -66, 1.15],
    [35, -68, 1.05],
    [36, -98, 1.15],
    [76, -42, 1.1],
    [74, 22, 1.05],
    [74, 92, 1.2],
    [122, 18, 1.15],
    [124, 92, 1.1],
    [124, 144, 1.2],
    [-38, 100, 1.1],
    [18, 102, 1.05],
    [22, 144, 1.15],
    [54, 144, 1.1],
    [120, 188, 1.2],
    [122, 232, 1.15],
    [66, 248, 1.1],
    [-20, 144, 1.05],
    [-50, 130, 1.1],
  ];
  deadTreeSpots.forEach(([tx, tz, sc], idx) => {
    const gy = getGroundElevation(tx, tz);
    const yaw = idx * 1.45;
    dummy.position.set(tx, gy + 1.8 * sc, tz);
    dummy.rotation.set((rand() - 0.5) * 0.18, yaw, (rand() - 0.5) * 0.18);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    deadTrunkBuckets.push(tx, tz, dummy.matrix.clone());

    for (let b = 0; b < 3; b++) {
      const ba = yaw + (b * Math.PI * 2) / 3 + (rand() - 0.5) * 0.4;
      const bx = tx + Math.cos(ba) * 0.72 * sc;
      const bz = tz + Math.sin(ba) * 0.72 * sc;
      dummy.position.set(bx, gy + (2.75 + b * 0.35) * sc, bz);
      dummy.rotation.set(Math.sin(ba) * 0.78, -ba, -Math.cos(ba) * 0.78);
      dummy.scale.set(sc * 0.85, sc * (0.75 + b * 0.15), sc * 0.85);
      dummy.updateMatrix();
      deadBranchBuckets.push(bx, bz, dummy.matrix.clone());
    }
    combatColliders.push({ cx: tx, cz: tz, halfW: 0.48 * sc, halfD: 0.48 * sc, yawRad: 0, phaseable: true });
  });

  const fireLightSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-75.5, 3.2, -15.5, 0xff6b26, 2.6],
    [-60.5, 3.0, 17.5, 0xff7b2e, 2.5],
    [-28.0, 3.1, 53.2, 0xff621e, 2.3],
    [18.0, 3.0, 59.0, 0xff7029, 2.3],
    [64.0, 3.6, 46.0, 0xff6520, 2.5],
    [79.0, 3.4, 56.0, 0xff6b26, 2.4],
    [20.0, 3.4, -55.0, 0xff6d28, 2.2],
    [86.0, 4.2, 214.0, 0xff5e1c, 2.8],
  ];
  fireLightSpecs.forEach(([lx, ly, lz, hex, intensity], idx) => {
    fireLightBuckets.push(lx, lz, { x: lx, y: ly, z: lz, hex, intensity, phase: idx * 1.93 });
  });

  const flushChunkInst = (
    chunkGroup: THREE.Group,
    chunkRegistry: ResourceRegistry,
    makeGeo: () => THREE.BufferGeometry,
    mat: THREE.Material,
    mats: readonly THREE.Matrix4[] | undefined,
    opts?: { castShadow?: boolean; receiveShadow?: boolean; renderOrder?: number; name?: string }
  ): void => {
    if (!mats || mats.length === 0) return;
    const geo = chunkRegistry.trackGeo(makeGeo());
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    inst.castShadow = opts?.castShadow ?? false;
    inst.receiveShadow = opts?.receiveShadow ?? true;
    if (opts?.renderOrder !== undefined) inst.renderOrder = opts.renderOrder;
    if (opts?.name) inst.name = opts.name;
    for (let i = 0; i < mats.length; i++) {
      inst.setMatrixAt(i, mats[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    chunkGroup.add(inst);
  };

  return {
    buildCell(cx, cz, chunkGroup, chunkRegistry, dynamicObjects) {
      const minX = cx * CHUNK_SIZE;
      const maxX = minX + CHUNK_SIZE;
      const minZ = cz * CHUNK_SIZE;
      const maxZ = minZ + CHUNK_SIZE;

      // 1. Sliced Quarantine interior apron & concrete blast pads
      const qApron = clipRectToChunk(2, 0, 107.6, 98.6, minX, maxX, minZ, maxZ);
      if (qApron) {
        const mesh = new THREE.Mesh(
          makeWorldAlignedBoxGeo(qApron.w, 0.36, qApron.d, qApron.cx, qApron.cz, 7.6, 0x3b3e33, 0.045, chunkRegistry),
          palette.grass
        );
        mesh.position.set(qApron.cx, 1.24, qApron.cz);
        mesh.receiveShadow = true;
        chunkGroup.add(mesh);
      }

      const pad1 = clipRectToChunk(-24, -22, 34, 28, minX, maxX, minZ, maxZ);
      if (pad1) {
        const mesh = new THREE.Mesh(
          makeWorldAlignedBoxGeo(pad1.w, 0.24, pad1.d, pad1.cx, pad1.cz, 8.0, 0x56595d, 0.04, chunkRegistry),
          palette.stone
        );
        mesh.position.set(pad1.cx, 1.44, pad1.cz);
        mesh.receiveShadow = true;
        chunkGroup.add(mesh);
      }

      const pad2 = clipRectToChunk(26, 20, 28, 26, minX, maxX, minZ, maxZ);
      if (pad2) {
        const mesh = new THREE.Mesh(
          makeWorldAlignedBoxGeo(pad2.w, 0.24, pad2.d, pad2.cx, pad2.cz, 7.0, 0x52555a, 0.04, chunkRegistry),
          palette.stone
        );
        mesh.position.set(pad2.cx, 1.44, pad2.cz);
        mesh.receiveShadow = true;
        chunkGroup.add(mesh);
      }

      // 2. Sliced Quarantine Containment Walls
      for (let wi = 0; wi < qWalls.length; wi++) {
        const w = qWalls[wi];
        const bw = w.alongX ? w.len : 1.5;
        const bd = w.alongX ? 1.5 : w.len;
        const mainClip = clipRectToChunk(w.x, w.z, bw, bd, minX, maxX, minZ, maxZ);
        if (mainClip) {
          const wallMesh = new THREE.Mesh(
            makeWorldAlignedBoxGeo(mainClip.w, 2.8, mainClip.d, mainClip.cx, mainClip.cz, 6.0, 0x5c6066, 0.045, chunkRegistry),
            palette.stone
          );
          wallMesh.position.set(mainClip.cx, 1.4, mainClip.cz);
          wallMesh.castShadow = true;
          wallMesh.receiveShadow = true;
          chunkGroup.add(wallMesh);
        }

        const hw = w.alongX ? w.len + 0.1 : 1.66;
        const hd = w.alongX ? 1.66 : w.len + 0.1;
        const hazClip = clipRectToChunk(w.x, w.z, hw, hd, minX, maxX, minZ, maxZ);
        if (hazClip) {
          const hazMesh = new THREE.Mesh(
            makeWorldAlignedBoxGeo(hazClip.w, 0.34, hazClip.d, hazClip.cx, hazClip.cz, 5.0, 0xc78926, 0.03, chunkRegistry),
            hazardMat
          );
          hazMesh.position.set(hazClip.cx, 2.55, hazClip.cz);
          hazMesh.receiveShadow = true;
          chunkGroup.add(hazMesh);
        }

        const r1w = w.alongX ? w.len : 0.14;
        const r1d = w.alongX ? 0.14 : w.len;
        const r1Clip = clipRectToChunk(w.x, w.z, r1w, r1d, minX, maxX, minZ, maxZ);
        if (r1Clip) {
          const rail1 = new THREE.Mesh(
            makeWorldAlignedBoxGeo(r1Clip.w, 0.14, r1Clip.d, r1Clip.cx, r1Clip.cz, 5.0, 0x4b5158, 0.03, chunkRegistry),
            palette.metal
          );
          rail1.position.set(r1Clip.cx, 3.55, r1Clip.cz);
          chunkGroup.add(rail1);
        }

        const r2w = w.alongX ? w.len : 0.12;
        const r2d = w.alongX ? 0.12 : w.len;
        const r2Clip = clipRectToChunk(w.x, w.z, r2w, r2d, minX, maxX, minZ, maxZ);
        if (r2Clip) {
          const rail2 = new THREE.Mesh(
            makeWorldAlignedBoxGeo(r2Clip.w, 0.12, r2Clip.d, r2Clip.cx, r2Clip.cz, 5.0, 0x3d4248, 0.03, chunkRegistry),
            palette.metal
          );
          rail2.position.set(r2Clip.cx, 4.15, r2Clip.cz);
          chunkGroup.add(rail2);
        }
      }

      // Buttress ribs & fence posts inside chunk
      const buttresses = wallButtressBuckets.getByCoords(cx, cz);
      if (buttresses) {
        for (let i = 0; i < buttresses.length; i++) {
          const b = buttresses[i];
          addLocalBox(
            chunkRegistry,
            b.alongX ? 0.9 : 2.35,
            3.0,
            b.alongX ? 2.35 : 0.9,
            b.bx,
            1.5,
            b.bz,
            0x4d5157,
            palette.stone,
            chunkGroup
          );
          addLocalBox(chunkRegistry, 0.16, 1.55, 0.16, b.bx, 3.65, b.bz, 0x3b4046, palette.metal, chunkGroup, {
            castShadow: false,
          });
        }
      }

      // 3. Per-chunk Instanced Meshes (only allocating buffers for non-empty chunk buckets)
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.DodecahedronGeometry(0.65, 0), 0x4b4e54, 0.055, chunkRegistry),
        palette.stone,
        rubbleDarkBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.BoxGeometry(0.72, 0.38, 0.48), 0x7b4535, 0.05, chunkRegistry),
        palette.roof,
        rubbleBrickBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.CylinderGeometry(0.035, 0.04, 1.9, 4), 0x5c3728, 0.03, chunkRegistry),
        palette.metal,
        rebarBuckets.getByCoords(cx, cz)
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.BoxGeometry(2.1, 0.09, 0.34), 0x3b281c, 0.04, chunkRegistry),
        palette.wood,
        plankBuckets.getByCoords(cx, cz)
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.CylinderGeometry(0.38, 0.4, 1.08, 7), 0x6b3a2b, 0.045, chunkRegistry),
        palette.metal,
        barrelBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.BoxGeometry(2.35, 1.05, 0.72), 0x676b70, 0.035, chunkRegistry),
        palette.stone,
        barrierBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.BoxGeometry(2.38, 0.18, 0.76), 0xd49626, 0.02, chunkRegistry),
        hazardMat,
        barrierStripeBuckets.getByCoords(cx, cz)
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () =>
          colorizeGeometry(
            new THREE.CapsuleGeometry(0.24, 0.56, 2, 5).rotateZ(Math.PI / 2),
            0x7c7056,
            0.04,
            chunkRegistry
          ),
        palette.cloth,
        sandbagBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.ConeGeometry(0.28, 2.25, 5), 0xd2c4ab, 0.05, chunkRegistry),
        palette.zombieBone,
        boneSpikeBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.DodecahedronGeometry(0.88, 0), 0x451a2e, 0.05, chunkRegistry),
        bioFleshMat,
        bioPodBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.SphereGeometry(0.46, 6, 4), 0xc73659, 0.04, chunkRegistry),
        eggGlowMat,
        eggSacBuckets.getByCoords(cx, cz),
        { castShadow: false }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.CircleGeometry(1.0, 12), 0x1a1719, 0.03, chunkRegistry),
        scorchDecalMat,
        scorchBuckets.getByCoords(cx, cz),
        { castShadow: false, receiveShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.RingGeometry(0.72, 1.08, 12), 0x474548, 0.04, chunkRegistry),
        scorchDecalMat,
        craterRimBuckets.getByCoords(cx, cz),
        { castShadow: false, receiveShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.CylinderGeometry(0.16, 0.42, 3.8, 5), 0x2a221f, 0.04, chunkRegistry),
        palette.wood,
        deadTrunkBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => colorizeGeometry(new THREE.CylinderGeometry(0.05, 0.14, 2.1, 4), 0x261f1c, 0.04, chunkRegistry),
        palette.wood,
        deadBranchBuckets.getByCoords(cx, cz),
        { castShadow: true }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => new THREE.PlaneGeometry(2.0, 2.0),
        corruptionShaderMat,
        corruptionBuckets.getByCoords(cx, cz),
        { castShadow: false, receiveShadow: false, renderOrder: 1, name: 'combat_corruption_pools' }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => new THREE.PlaneGeometry(1.0, 1.0),
        fireShaderMat,
        fireBuckets.getByCoords(cx, cz),
        { castShadow: false, receiveShadow: false, renderOrder: 3, name: 'combat_apoc_fires' }
      );
      flushChunkInst(
        chunkGroup,
        chunkRegistry,
        () => new THREE.PlaneGeometry(1.0, 1.0),
        smokeShaderMat,
        smokeBuckets.getByCoords(cx, cz),
        { castShadow: false, receiveShadow: false, renderOrder: 4, name: 'combat_apoc_smoke' }
      );

      // 4. Chunk-local flickering firelight PointLights
      const lightSpecs = fireLightBuckets.getByCoords(cx, cz);
      if (lightSpecs && lightSpecs.length > 0) {
        const localLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
        for (let i = 0; i < lightSpecs.length; i++) {
          const spec = lightSpecs[i];
          const fl = new THREE.PointLight(spec.hex, spec.intensity, 26, 1.65);
          fl.position.set(spec.x, spec.y, spec.z);
          chunkGroup.add(fl);
          dynamicObjects.add(fl);
          localLights.push({ light: fl, baseIntensity: spec.intensity, phase: spec.phase });
        }
        return (elapsed: number) => {
          for (let i = 0; i < localLights.length; i++) {
            const entry = localLights[i];
            const flick =
              1.0 +
              Math.sin(elapsed * 7.8 + entry.phase) * 0.14 +
              Math.cos(elapsed * 13.4 + entry.phase * 1.7) * 0.08;
            entry.light.intensity = entry.baseIntensity * flick;
          }
        };
      }
      return undefined;
    },

    updateShared(elapsed: number) {
      fireShaderMat.uniforms.uTime.value = elapsed;
      smokeShaderMat.uniforms.uTime.value = elapsed;
      corruptionShaderMat.uniforms.uTime.value = elapsed;
    },
  };
}
