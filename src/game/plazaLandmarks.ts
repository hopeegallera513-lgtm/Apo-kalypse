import * as THREE from 'three';
import { OrientedCollider, RENDER_LAYERS } from './constants';
import {
  createBeveledBox,
  createBeveledPlinth,
  createGrassTuftGeometry,
  createLayeredCanopyGeometry,
  createOctagonalTieredRim,
} from './geometryCraft';
import {
  colorizeGeometry,
  MaterialPalette,
  ResourceRegistry,
  scaleGeometryUVs,
} from './materials';
import { ChunkBucketMap, WorldChunkManager } from './worldChunks';

export interface PlazaLandmarksContext {
  chunkMgr: WorldChunkManager;
  palette: MaterialPalette;
  lobbyColliders: OrientedCollider[];
  plazaPavingMat: THREE.Material;
}

export interface PlazaLandmarksController {
  buildCell: (cx: number, cz: number, chunkGroup: THREE.Group, chunkRegistry: ResourceRegistry) => void;
}

function makeSignTexture(
  registry: ResourceRegistry,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = registry.trackTex(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function registerKidapawanPlazaLandmarks(
  ctx: PlazaLandmarksContext
): PlazaLandmarksController {
  const { chunkMgr, palette, lobbyColliders, plazaPavingMat } = ctx;
  const dummy = new THREE.Object3D();
  const d2r = THREE.MathUtils.degToRad;

  // =========================================================================
  // 1. Per-Chunk Instanced Prop Buckets (plaza lamps, pines, palms, shrubs,
  //    wildflowers, stepping stones, tree wells, grass tufts, waste bins)
  // =========================================================================
  const lampPosBucket = new ChunkBucketMap<{ lx: number; lz: number; ang: number }>();
  const plazaLampAnglesDeg = [24, 66, 114, 156, 202, 242, 294, 336];
  plazaLampAnglesDeg.forEach((deg) => {
    const ang = THREE.MathUtils.degToRad(deg);
    const lx = Math.cos(ang) * 25.7;
    const lz = Math.sin(ang) * 25.7;
    lampPosBucket.push(lx, lz, { lx, lz, ang });
  });

  const pineBucket = new ChunkBucketMap<[number, number, number, number, number]>();
  const pineCoords: Array<[number, number, number, number]> = [
    [-32.0, 0.48, 18.0, 1.02],
    [-27.0, 0.48, 39.0, 1.05],
    [12.0, 0.48, 35.0, 1.04],
    [24.5, 0.48, 29.5, 1.05],
    [Math.cos(d2r(321)) * 23.0, 1.36, Math.sin(d2r(321)) * 23.0, 0.96],
  ];
  pineCoords.forEach(([px, py, pz, ps], i) => {
    pineBucket.push(px, pz, [px, py, pz, ps, i]);
    lobbyColliders.push({ cx: px, cz: pz, halfW: 0.45 * ps, halfD: 0.45 * ps, yawRad: 0, phaseable: true });
  });

  const palmBucket = new ChunkBucketMap<[number, number, number, number, number]>();
  const palmCoords: Array<[number, number, number, number]> = [
    [Math.cos(d2r(32)) * 22.5, 1.32, Math.sin(d2r(32)) * 22.5, 0.72],
    [Math.cos(d2r(65)) * 22.5, 1.32, Math.sin(d2r(65)) * 22.5, 0.92],
    [Math.cos(d2r(208)) * 22.4, 1.32, Math.sin(d2r(208)) * 22.4, 0.76],
    [Math.cos(d2r(238)) * 22.5, 1.32, Math.sin(d2r(238)) * 22.5, 0.88],
    [-34.5, 0.48, -10.5, 1.04],
    [-33.0, 0.48, 12.2, 1.04],
    [20.5, 0.48, 22.0, 0.96],
  ];
  palmCoords.forEach(([px, py, pz, ps], i) => {
    palmBucket.push(px, pz, [px, py, pz, ps, i]);
    lobbyColliders.push({ cx: px, cz: pz, halfW: 0.36 * ps, halfD: 0.36 * ps, yawRad: 0, phaseable: true });
  });

  const rizalX = -25.5;
  const rizalZ = 25.5;
  const shrubBucket = new ChunkBucketMap<[number, number, number, number, number, number]>();
  const shrubCoords: Array<[number, number, number, number, number]> = [];
  [121, 130, 140, 149].forEach((deg) => {
    const ang = d2r(deg);
    shrubCoords.push([Math.cos(ang) * 22.6, Math.sin(ang) * 22.6, 1.18, 1.24, 0xf7cf52]);
  });
  [305, 326].forEach((deg) => {
    const ang = d2r(deg);
    shrubCoords.push([Math.cos(ang) * 22.4, Math.sin(ang) * 22.4, 1.36, 1.12, 0xf7cf52]);
  });
  shrubCoords.push([Math.cos(d2r(25)) * 22.4, Math.sin(d2r(25)) * 22.4, 1.32, 1.12, 0xf7cf52]);
  shrubCoords.push([Math.cos(d2r(202)) * 22.2, Math.sin(d2r(202)) * 22.2, 1.32, 1.06, 0xf7cf52]);
  for (const dz of [-4.0, 0.0, 4.0]) {
    shrubCoords.push([-40.5, -14.5 + dz, 0.92, 1.18, 0xf7cf52]);
  }
  [
    [rizalX - 4.3, rizalZ],
    [rizalX + 4.3, rizalZ],
    [rizalX, rizalZ - 4.3],
    [rizalX, rizalZ + 4.3],
  ].forEach(([rx, rz]) => {
    shrubCoords.push([rx, rz, 0.64, 0.82, 0xf7cf52]);
  });
  shrubCoords.forEach(([sx, sz, sy, sc, hex], i) => {
    shrubBucket.push(sx, sz, [sx, sz, sy, sc, hex, i]);
  });

  const flowerBucket = new ChunkBucketMap<[number, number, number, number, number]>();
  const meadowFlowers: Array<[number, number, number, number]> = [
    [-38, 0.51, -22, 0xfbe05c], [-36, 0.51, -18, 0xfff6cf], [-42, 0.51, -26, 0xfbe05c],
    [-20, 0.51, -34, 0xfbe05c], [-16, 0.51, -32, 0xfff6cf], [-28, 0.51, -16, 0xfbe05c],
    [-38, 0.51, 16, 0xfbe05c],  [-35, 0.51, 22, 0xfff6cf],  [-40, 0.51, 26, 0xfbe05c],
    [-32, 0.51, 28, 0xfbe05c],  [-29, 0.51, 34, 0xfff6cf],  [-20, 0.51, 34, 0xfbe05c],
    [-14, 0.51, 38, 0xfbe05c],  [-12, 0.51, 32, 0xfff6cf],  [-36, 0.51, 36, 0xfbe05c],
    [10, 0.51, 28, 0xfbe05c],   [14, 0.51, 26, 0xfff6cf],   [16, 0.51, 36, 0xfbe05c],
    [22, 0.51, 36, 0xfbe05c],   [28, 0.51, 34, 0xfff6cf],   [32, 0.51, 30, 0xfbe05c],
    [16, 0.51, -24, 0xfbe05c],  [26, 0.51, -10, 0xfff6cf],  [32, 0.51, -14, 0xfbe05c],
    [Math.cos(d2r(118)) * 22.8, 1.21, Math.sin(d2r(118)) * 22.8, 0xfbe05c],
    [Math.cos(d2r(125)) * 23.0, 1.21, Math.sin(d2r(125)) * 23.0, 0xfff6cf],
    [Math.cos(d2r(135)) * 22.9, 1.21, Math.sin(d2r(135)) * 22.9, 0xfbe05c],
    [Math.cos(d2r(145)) * 23.0, 1.21, Math.sin(d2r(145)) * 23.0, 0xfff6cf],
    [Math.cos(d2r(152)) * 22.8, 1.21, Math.sin(d2r(152)) * 22.8, 0xfbe05c],
  ];
  meadowFlowers.forEach(([fx, fy, fz, hex], i) => {
    flowerBucket.push(fx, fz, [fx, fy, fz, hex, i]);
  });

  const stepStoneBucket = new ChunkBucketMap<[number, number, number, number]>();
  const steppingStones: Array<[number, number, number, number]> = [
    [-26.2, -19.2, 1.05, 0.2], [-26.4, -16.8, 0.96, -0.3], [-26.1, -14.4, 1.08, 0.4],
    [-26.3, -12.0, 0.98, -0.15], [-26.0, -9.8, 1.02, 0.25],
    [-19.2, -26.2, 1.0, 0.1], [-16.6, -26.5, 0.95, -0.25], [-14.0, -26.8, 1.06, 0.3],
    [-11.4, -27.2, 0.98, -0.1], [-8.8, -27.8, 1.02, 0.2], [-6.4, -28.2, 1.04, 0.05],
    [-25.6, 18.4, 1.06, -0.2], [-25.4, 16.0, 0.98, 0.3], [-25.7, 13.6, 1.05, -0.15],
    [-25.5, 11.2, 1.02, 0.2], [-25.5, 9.2, 1.08, 0.0],
    [-18.8, 26.8, 1.04, 0.22], [-16.2, 28.4, 0.98, -0.15], [-13.6, 29.8, 1.06, 0.18],
    [-11.0, 30.8, 1.0, -0.2], [-8.4, 31.4, 1.04, 0.1], [-6.0, 31.6, 1.02, 0.0],
    [20.2, 14.4, 1.05, 0.3], [21.8, 12.2, 0.98, -0.2], [23.8, 10.2, 1.04, 0.15],
    [26.0, 8.2, 1.02, -0.1], [28.2, 6.2, 1.06, 0.2],
    [18.2, 18.2, 1.02, -0.25], [15.8, 20.6, 0.96, 0.2], [13.4, 23.0, 1.05, -0.12],
    [11.0, 25.4, 1.0, 0.18], [8.6, 27.6, 1.04, -0.1], [6.2, 29.2, 1.02, 0.05],
  ];
  steppingStones.forEach((s) => stepStoneBucket.push(s[0], s[1], s));

  const treeWellBucket = new ChunkBucketMap<[number, number, number, number]>();
  const treeWellCoords: Array<[number, number, number]> = [
    [-32.0, 18.0, 1.0], [-27.0, 39.0, 1.05], [12.0, 35.0, 1.0], [24.5, 29.5, 1.05],
    [-34.5, -10.5, 0.88], [-33.0, 12.2, 0.88], [20.5, 22.0, 0.85],
    [-46, -30, 1.1], [-44, 12, 1.1], [-44, 22, 1.05], [-44, 32, 1.08],
    [-34, 41, 1.1], [-26, 41, 1.05], [-18, 41, 1.08], [-5, 35, 1.1],
    [45, -24, 1.1], [45, 12, 1.1], [42, 34, 1.12], [18, 41, 1.08],
    [18, -39, 1.1], [32, -30, 1.08],
  ];
  treeWellCoords.forEach(([tx, tz, ts], i) => {
    treeWellBucket.push(tx, tz, [tx, tz, ts, i]);
  });

  const tuftBucket = new ChunkBucketMap<[number, number, number]>();
  const tuftAnchors: Array<[number, number]> = [];
  treeWellCoords.forEach(([tx, tz], idx) => {
    for (let k = 0; k < 3; k++) {
      const ang = idx * 1.7 + k * 2.1;
      tuftAnchors.push([tx + Math.cos(ang) * 1.65, tz + Math.sin(ang) * 1.65]);
    }
  });
  const extraTuftZones: Array<[number, number]> = [
    [-44, -40], [-36, -41], [-26, -42], [-16, -41], [14, -42], [26, -41], [38, -42], [47, -38],
    [-44, 38], [-38, 42], [-12, 42], [12, 42], [26, 42], [38, 41], [47, 38], [48, 24],
    [48, -14], [46, -28], [-42, -26], [-36, -34], [-18, -36], [24, -22], [36, -18], [44, 24],
    [-39, 14], [-37, 26], [-14, 36], [14, 31], [34, 34], [46, 32],
  ];
  extraTuftZones.forEach(([ex, ez], idx) => {
    tuftAnchors.push([ex, ez]);
    tuftAnchors.push([ex + Math.cos(idx * 2.3) * 1.4, ez + Math.sin(idx * 2.3) * 1.4]);
  });
  tuftAnchors.forEach(([gx, gz], i) => tuftBucket.push(gx, gz, [gx, gz, i]));

  const binBucket = new ChunkBucketMap<[number, number]>();
  const binCoords: Array<[number, number]> = [
    [-28.2, -9.2],
    [-28.2, 9.2],
    [29.5, -5.6],
    [5.6, 28.2],
  ];
  binCoords.forEach(([bx, bz]) => {
    binBucket.push(bx, bz, [bx, bz]);
    lobbyColliders.push({ cx: bx, cz: bz, halfW: 0.38, halfD: 0.38, yawRad: 0, phaseable: true });
  });

  // =========================================================================
  // 2. Curved Perimeter Planter Pockets (Spatial Features per Sector)
  // =========================================================================
  const makeArcSectorShape = (
    rInner: number,
    rOuter: number,
    ang0Rad: number,
    ang1Rad: number
  ): THREE.Shape => {
    const s = new THREE.Shape();
    s.absarc(0, 0, rOuter, -ang1Rad, -ang0Rad, false);
    s.absarc(0, 0, rInner, -ang0Rad, -ang1Rad, true);
    s.closePath();
    return s;
  };

  const makeArcSectorFrameShape = (
    rInner: number,
    rOuter: number,
    ang0Rad: number,
    ang1Rad: number,
    wallWidth: number
  ): THREE.Shape => {
    const s = makeArcSectorShape(rInner, rOuter, ang0Rad, ang1Rad);
    const rMid = (rInner + rOuter) * 0.5;
    const dAng = wallWidth / Math.max(1, rMid);
    const h = new THREE.Path();
    h.absarc(0, 0, rOuter - wallWidth, -(ang0Rad + dAng), -(ang1Rad - dAng), true);
    h.absarc(0, 0, rInner + wallWidth, -(ang1Rad - dAng), -(ang0Rad + dAng), false);
    h.closePath();
    s.holes.push(h);
    return s;
  };

  const registerCurvedPlanterPocket = (
    idx: number,
    angStartDeg: number,
    angEndDeg: number,
    rInner: number,
    rOuter: number,
    wallTopY: number,
    turfY: number
  ): void => {
    const a0 = THREE.MathUtils.degToRad(angStartDeg);
    const a1 = THREE.MathUtils.degToRad(angEndDeg);
    const wallWidth = 0.42;
    const rMid = (rInner + rOuter) * 0.5;
    const dAng = wallWidth / Math.max(1, rMid);

    // Precompute colliders upfront
    const spanRad = a1 - a0;
    const segCount = Math.max(1, Math.round((spanRad * rMid) / 6.0));
    const halfRadial = (rOuter - rInner) * 0.5 + 0.12;
    const halfArc = ((spanRad / segCount) * rMid) * 0.52;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let s = 0; s <= 12; s++) {
      const a = a0 + (s / 12) * spanRad;
      for (const r of [rInner - 0.1, rOuter + 0.1]) {
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    }
    for (let s = 0; s < segCount; s++) {
      const midA = a0 + ((s + 0.5) / segCount) * spanRad;
      lobbyColliders.push({
        cx: Math.cos(midA) * rMid,
        cz: Math.sin(midA) * rMid,
        halfW: halfRadial,
        halfD: halfArc,
        yawRad: -midA,
      });
    }

    chunkMgr.addFeature({
      id: `plaza_curved_planter_${idx}`,
      zone: 'park_lobby',
      minX,
      maxX,
      minZ,
      maxZ,
      maxY: wallTopY + 1,
      build: (registry) => {
        const g = new THREE.Group();
        const baseDepth = Math.max(0.2, turfY - 0.48);
        const baseMesh = new THREE.Mesh(
          colorizeGeometry(
            new THREE.ExtrudeGeometry(makeArcSectorShape(rInner, rOuter, a0, a1), {
              depth: baseDepth,
              bevelEnabled: false,
              curveSegments: 12,
            }).rotateX(-Math.PI / 2),
            0xe9d5b6,
            0.02,
            registry
          ),
          palette.stone
        );
        baseMesh.position.y = 0.48;
        baseMesh.castShadow = true;
        baseMesh.receiveShadow = true;
        g.add(baseMesh);

        const rimBaseY = turfY - 0.08;
        const rimDepth = Math.max(0.14, wallTopY - rimBaseY);
        const rimMesh = new THREE.Mesh(
          colorizeGeometry(
            new THREE.ExtrudeGeometry(makeArcSectorFrameShape(rInner - 0.06, rOuter + 0.06, a0, a1, wallWidth), {
              depth: rimDepth,
              bevelEnabled: true,
              bevelThickness: 0.04,
              bevelSize: 0.05,
              bevelSegments: 1,
              curveSegments: 12,
            }).rotateX(-Math.PI / 2),
            0xf5e8d1,
            0.018,
            registry
          ),
          palette.stone
        );
        rimMesh.position.y = rimBaseY;
        rimMesh.castShadow = true;
        rimMesh.receiveShadow = true;
        g.add(rimMesh);

        const turfMesh = new THREE.Mesh(
          colorizeGeometry(
            new THREE.ExtrudeGeometry(
              makeArcSectorShape(rInner + wallWidth * 0.85, rOuter - wallWidth * 0.85, a0 + dAng * 0.85, a1 - dAng * 0.85),
              {
                depth: 0.14,
                bevelEnabled: false,
                curveSegments: 10,
              }
            ).rotateX(-Math.PI / 2),
            0x79c64b,
            0.035,
            registry
          ),
          palette.grass
        );
        turfMesh.position.y = turfY - 0.12;
        turfMesh.receiveShadow = true;
        g.add(turfMesh);
        return { root: g };
      },
    });
  };

  registerCurvedPlanterPocket(0, 294, 336, 20.1, 25.5, 1.54, 1.36);
  registerCurvedPlanterPocket(1, 20, 38, 20.1, 24.8, 1.48, 1.32);
  registerCurvedPlanterPocket(2, 56, 74, 20.1, 24.8, 1.48, 1.32);
  registerCurvedPlanterPocket(3, 114, 156, 20.1, 25.0, 1.38, 1.18);
  registerCurvedPlanterPocket(4, 198, 215, 20.1, 24.8, 1.48, 1.32);
  registerCurvedPlanterPocket(5, 233, 252, 20.1, 25.0, 1.48, 1.32);

  // Shared helper for building a detailed park bench into a parent group
  const addDetailedBench = (
    registry: ResourceRegistry,
    parent: THREE.Group,
    bx: number,
    by: number,
    bz: number,
    yaw: number
  ) => {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    bg.rotation.y = yaw;
    const seat = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(2.05, 0.14, 0.62), 0x99633c, 0.03, registry),
      palette.wood
    );
    seat.name = 'plaza_bench';
    seat.position.y = 0.44;
    seat.castShadow = true;
    seat.receiveShadow = true;
    const back = new THREE.Mesh(
      colorizeGeometry(new THREE.BoxGeometry(2.05, 0.44, 0.12), 0x855331, 0.03, registry),
      palette.wood
    );
    back.name = 'plaza_bench';
    back.position.set(0, 0.78, -0.28);
    back.rotation.x = -0.16;
    back.castShadow = true;
    const legGeo = colorizeGeometry(new THREE.BoxGeometry(0.10, 0.46, 0.56), 0x3b4f45, 0.02, registry);
    const armGeo = colorizeGeometry(new THREE.BoxGeometry(0.08, 0.22, 0.52), 0x3b4f45, 0.02, registry);
    for (const lx of [-0.84, 0.84]) {
      const leg = new THREE.Mesh(legGeo, palette.metal);
      leg.position.set(lx, 0.23, 0);
      leg.castShadow = true;
      const arm = new THREE.Mesh(armGeo, palette.metal);
      arm.position.set(lx, 0.56, -0.02);
      bg.add(leg, arm);
    }
    bg.add(seat, back);
    parent.add(bg);
  };

  // =========================================================================
  // 3. Rizal Monument Court & Ceremonial Philippine Flagpole
  // =========================================================================
  lobbyColliders.push({ cx: rizalX, cz: rizalZ, halfW: 2.05, halfD: 2.05, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'plaza_rizal_monument',
    zone: 'park_lobby',
    minX: rizalX - 6.4,
    maxX: rizalX + 6.4,
    minZ: rizalZ - 6.4,
    maxZ: rizalZ + 6.4,
    maxY: 6.0,
    build: (registry) => {
      const rizalGroup = new THREE.Group();
      rizalGroup.position.set(rizalX, 0.48, rizalZ);

      const rizalPad = new THREE.Mesh(
        scaleGeometryUVs(colorizeGeometry(new THREE.CylinderGeometry(5.8, 6.0, 0.16, 8), 0xefe3ce, 0.02, registry), 2.8, 2.8),
        plazaPavingMat
      );
      rizalPad.name = 'plaza_tile';
      rizalPad.position.y = 0.08;
      rizalPad.rotation.y = Math.PI / 8;
      rizalPad.receiveShadow = true;
      rizalGroup.add(rizalPad);

      const octOuterPts: THREE.Vector2[] = [];
      const octInnerPts: THREE.Vector2[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        octOuterPts.push(new THREE.Vector2(Math.cos(a) * 6.18, Math.sin(a) * 6.18));
        octInnerPts.push(new THREE.Vector2(Math.cos(a) * 5.62, Math.sin(a) * 5.62));
      }
      const rizalCurbShape = new THREE.Shape(octOuterPts);
      rizalCurbShape.holes.push(new THREE.Path(octInnerPts.reverse()));
      const rizalCurb = new THREE.Mesh(
        colorizeGeometry(
          new THREE.ExtrudeGeometry(rizalCurbShape, {
            depth: 0.22,
            bevelEnabled: true,
            bevelThickness: 0.03,
            bevelSize: 0.04,
            bevelSegments: 1,
          }).rotateX(-Math.PI / 2),
          0xe7d4b5,
          0.02,
          registry
        ),
        palette.stone
      );
      rizalCurb.position.y = 0.02;
      rizalCurb.castShadow = true;
      rizalCurb.receiveShadow = true;
      rizalGroup.add(rizalCurb);

      const monument = new THREE.Group();
      monument.rotation.y = Math.PI * 0.75;
      rizalGroup.add(monument);

      [
        { w: 3.3, h: 0.24, y: 0.24, col: 0xe6d4b7 },
        { w: 2.5, h: 0.24, y: 0.48, col: 0xf1e4ce },
        { w: 1.85, h: 0.16, y: 0.68, col: 0xe7d6b9 },
        { w: 1.55, h: 1.62, y: 1.52, col: 0xf7efe0 },
        { w: 1.78, h: 0.18, y: 2.38, col: 0xefe0c6 },
      ].forEach((st) => {
        const m = new THREE.Mesh(colorizeGeometry(new THREE.BoxGeometry(st.w, st.h, st.w), st.col, 0.025, registry), palette.stone);
        m.name = 'statue_prop';
        m.position.y = st.y;
        m.castShadow = true;
        m.receiveShadow = true;
        monument.add(m);
      });

      const bollardGeo = colorizeGeometry(new THREE.CylinderGeometry(0.06, 0.09, 0.78, 6), 0x8f7141, 0.02, registry);
      const bollardTopGeo = colorizeGeometry(new THREE.SphereGeometry(0.09, 6, 4), 0xd4a64a, 0.02, registry);
      const bOff = 1.95;
      const bCorners: Array<[number, number]> = [
        [-bOff, -bOff],
        [bOff, -bOff],
        [bOff, bOff],
        [-bOff, bOff],
      ];
      bCorners.forEach(([bx, bz], idx) => {
        const post = new THREE.Mesh(bollardGeo, palette.metal);
        post.position.set(bx, 0.54, bz);
        post.castShadow = true;
        const ball = new THREE.Mesh(bollardTopGeo, palette.metal);
        ball.position.set(bx, 0.96, bz);
        monument.add(post, ball);

        if (idx !== 2) {
          const [nx, nz] = bCorners[(idx + 1) % 4];
          const chainCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx, 0.84, bz),
            new THREE.Vector3((bx + nx) * 0.5, 0.58, (bz + nz) * 0.5),
            new THREE.Vector3(nx, 0.84, nz),
          ]);
          const chainMesh = new THREE.Mesh(
            colorizeGeometry(new THREE.TubeGeometry(chainCurve, 8, 0.028, 4, false), 0xb88b44, 0.02, registry),
            palette.metal
          );
          monument.add(chainMesh);
        }
      });

      const wreathBase = new THREE.Mesh(
        colorizeGeometry(new THREE.TorusGeometry(0.46, 0.12, 5, 11).rotateX(Math.PI / 2), 0x438f38, 0.03, registry),
        palette.foliage
      );
      wreathBase.position.set(0, 0.42, 1.48);
      wreathBase.rotation.x = 0.28;
      monument.add(wreathBase);
      for (let w = 0; w < 6; w++) {
        const wa = (w / 6) * Math.PI * 2;
        const wf = new THREE.Mesh(
          colorizeGeometry(new THREE.SphereGeometry(0.09, 6, 4), w % 2 === 0 ? 0xf7cf52 : 0xfff4d4, 0.02, registry),
          palette.blossomFoliage
        );
        wf.position.set(Math.cos(wa) * 0.44, 0.50 - Math.sin(wa) * 0.12, 1.48 + Math.sin(wa) * 0.40);
        monument.add(wf);
      }

      const rizalPlaqueTex = makeSignTexture(registry, 256, 128, (c2d, w, h) => {
        c2d.fillStyle = '#5f4934';
        c2d.fillRect(0, 0, w, h);
        c2d.strokeStyle = '#e7bd65';
        c2d.lineWidth = 6;
        c2d.strokeRect(8, 8, w - 16, h - 16);
        c2d.fillStyle = '#fbe9b8';
        c2d.font = '800 26px "Segoe UI", system-ui, sans-serif';
        c2d.textAlign = 'center';
        c2d.fillText('DR. JOSE RIZAL', w / 2, 52);
        c2d.font = '600 18px "Segoe UI", system-ui, sans-serif';
        c2d.fillStyle = '#e7d5ab';
        c2d.fillText('KIDAPAWAN CITY PLAZA', w / 2, 88);
      });
      const plaqueMesh = new THREE.Mesh(
        registry.trackGeo(new THREE.PlaneGeometry(1.15, 0.58)),
        registry.trackMat(new THREE.MeshStandardMaterial({ map: rizalPlaqueTex, roughness: 0.42, metalness: 0.35, flatShading: true }))
      );
      plaqueMesh.position.set(0, 1.52, 0.79);
      monument.add(plaqueMesh);

      const bronzeMat = registry.trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.38,
          metalness: 0.56,
          flatShading: true,
        })
      );
      bronzeMat.name = 'statue_bronze';
      const coatProfile = [
        new THREE.Vector2(0.42, 0.0),
        new THREE.Vector2(0.38, 0.42),
        new THREE.Vector2(0.29, 0.88),
        new THREE.Vector2(0.33, 1.24),
        new THREE.Vector2(0.22, 1.42),
      ];
      const statueCoat = new THREE.Mesh(colorizeGeometry(new THREE.LatheGeometry(coatProfile, 10), 0x4b5d56, 0.03, registry), bronzeMat);
      statueCoat.name = 'statue_prop';
      statueCoat.position.y = 2.48;
      statueCoat.castShadow = true;
      const statueHead = new THREE.Mesh(colorizeGeometry(new THREE.SphereGeometry(0.22, 9, 7), 0x566a62, 0.025, registry), bronzeMat);
      statueHead.name = 'statue_prop';
      statueHead.position.y = 4.06;
      statueHead.castShadow = true;
      const statueBook = new THREE.Mesh(colorizeGeometry(new THREE.BoxGeometry(0.24, 0.32, 0.12), 0xcda14b, 0.02, registry), palette.metal);
      statueBook.name = 'statue_prop';
      statueBook.position.set(0.2, 3.49, 0.25);
      statueBook.rotation.x = -0.25;
      monument.add(statueCoat, statueHead, statueBook);

      addDetailedBench(registry, rizalGroup, -2.55, 0.16, -2.15, Math.PI * 0.25);
      addDetailedBench(registry, rizalGroup, 2.55, 0.16, 2.15, -Math.PI * 0.75);
      return { root: rizalGroup };
    },
  });

  const flagX = -19.2;
  const flagZ = 30.8;
  lobbyColliders.push({ cx: flagX, cz: flagZ, halfW: 1.25, halfD: 1.25, yawRad: 0, phaseable: true });
  chunkMgr.addFeature({
    id: 'plaza_flagpole',
    zone: 'park_lobby',
    minX: flagX - 1.8,
    maxX: flagX + 2.8,
    minZ: flagZ - 1.8,
    maxZ: flagZ + 1.8,
    maxY: 10.0,
    build: (registry) => {
      const flagGroup = new THREE.Group();
      flagGroup.position.set(flagX, 0.48, flagZ);

      const fpBaseLower = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(1.48, 1.62, 0.22, 8), 0xe6d4b7, 0.02, registry),
        palette.stone
      );
      fpBaseLower.name = 'flagpole_prop';
      fpBaseLower.position.y = 0.11;
      fpBaseLower.castShadow = true;
      fpBaseLower.receiveShadow = true;
      const fpBase = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.95, 1.18, 0.44, 8), 0xf2e4cc, 0.025, registry),
        palette.stone
      );
      fpBase.name = 'flagpole_prop';
      fpBase.position.y = 0.42;
      fpBase.castShadow = true;
      fpBase.receiveShadow = true;
      const fpCollar = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.18, 0.28, 0.26, 7), 0x8f7141, 0.02, registry),
        palette.metal
      );
      fpCollar.position.y = 0.74;
      const fpPole = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.075, 0.12, 8.2, 7), 0xe8edf2, 0.015, registry),
        palette.metal
      );
      fpPole.name = 'flagpole_prop';
      fpPole.position.y = 4.65;
      fpPole.castShadow = true;
      const fpHalyard = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.014, 0.014, 6.8, 4), 0xf5efe0, 0.01, registry),
        palette.cloth
      );
      fpHalyard.position.set(0.14, 4.9, 0);
      const fpFinial = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(0.20, 7, 5), 0xf6c453, 0.02, registry),
        palette.lanternGlow
      );
      fpFinial.position.y = 8.85;
      const phFlagTex = makeSignTexture(registry, 256, 128, (c2d, w, h) => {
        c2d.fillStyle = '#1d4ed8';
        c2d.fillRect(0, 0, w, h / 2);
        c2d.fillStyle = '#dc2626';
        c2d.fillRect(0, h / 2, w, h / 2);
        c2d.fillStyle = '#ffffff';
        c2d.beginPath();
        c2d.moveTo(0, 0);
        c2d.lineTo(106, h / 2);
        c2d.lineTo(0, h);
        c2d.closePath();
        c2d.fill();
        c2d.fillStyle = '#facc15';
        c2d.beginPath();
        c2d.arc(38, h / 2, 13, 0, Math.PI * 2);
        c2d.fill();
        [
          [14, 22],
          [14, h - 22],
          [82, h / 2],
        ].forEach(([sx, sy]) => {
          c2d.beginPath();
          c2d.arc(sx, sy, 5, 0, Math.PI * 2);
          c2d.fill();
        });
      });
      const phFlagGeo = registry.trackGeo(new THREE.PlaneGeometry(2.38, 1.18, 7, 2));
      const fPos = phFlagGeo.attributes.position;
      for (let vi = 0; vi < fPos.count; vi++) {
        const fx = fPos.getX(vi);
        const fy = fPos.getY(vi);
        const u = (fx + 1.19) / 2.38;
        const wave = Math.sin(u * Math.PI * 2.1 + fy * 0.6) * 0.14 * u;
        const droop = -0.10 * u * u;
        fPos.setXYZ(vi, fx, fy + droop, wave);
      }
      phFlagGeo.computeVertexNormals();
      const phFlag = new THREE.Mesh(
        phFlagGeo,
        registry.trackMat(
          new THREE.MeshStandardMaterial({
            map: phFlagTex,
            roughness: 0.72,
            metalness: 0.02,
            side: THREE.DoubleSide,
            flatShading: true,
          })
        )
      );
      phFlag.name = 'flagpole_prop';
      phFlag.position.set(1.24, 7.92, 0);
      phFlag.rotation.y = 0.25;
      phFlag.castShadow = true;
      flagGroup.add(fpBaseLower, fpBase, fpCollar, fpPole, fpHalyard, fpFinial, phFlag);
      return { root: flagGroup };
    },
  });

  // =========================================================================
  // 4. Highland Gazebo, Fruit Market Cart & West Planter
  // =========================================================================
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(ang) * 3.95;
    const pz = Math.sin(ang) * 3.95;
    lobbyColliders.push({ cx: -26 + px, cz: -26 + pz, halfW: 0.38, halfD: 0.38, yawRad: 0, phaseable: true });
  }
  chunkMgr.addFeature({
    id: 'plaza_highland_gazebo',
    zone: 'park_lobby',
    minX: -31.8,
    maxX: -20.2,
    minZ: -31.8,
    maxZ: -20.2,
    maxY: 8.0,
    build: (registry) => {
      const gazeboGroup = new THREE.Group();
      gazeboGroup.position.set(-26, 0.48, -26);

      const gazBaseStep = new THREE.Mesh(
        createBeveledPlinth(5.55, 5.28, 0.16, 6, 2, 0xe6d4b7, registry),
        palette.stone
      );
      gazBaseStep.rotation.y = Math.PI / 8;
      gazBaseStep.receiveShadow = true;
      gazeboGroup.add(gazBaseStep);

      const gazPad = new THREE.Mesh(
        scaleGeometryUVs(colorizeGeometry(new THREE.CylinderGeometry(4.8, 5.05, 0.26, 8), 0xf2e3cb, 0.025, registry), 2.5, 2.5),
        plazaPavingMat
      );
      gazPad.name = 'plaza_tile';
      gazPad.position.y = 0.18;
      gazPad.rotation.y = Math.PI / 8;
      gazPad.receiveShadow = true;
      gazPad.castShadow = true;
      gazeboGroup.add(gazPad);

      const gazPosts: Array<[number, number, number]> = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(ang) * 3.95;
        const pz = Math.sin(ang) * 3.95;
        gazPosts.push([px, pz, ang]);

        const plinth = new THREE.Mesh(
          createBeveledPlinth(0.38, 0.29, 0.96, 6, 2, 0xead8bc, registry),
          palette.stone
        );
        plinth.position.set(px, 0.24, pz);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        const plinthCap = new THREE.Mesh(
          createBeveledBox(0.68, 0.14, 0.68, 0.03, 1, 0xf5e8d1, 0.02, registry),
          palette.stone
        );
        plinthCap.position.set(px, 1.24, pz);
        plinthCap.rotation.y = -ang;
        const post = new THREE.Mesh(
          colorizeGeometry(new THREE.CylinderGeometry(0.16, 0.19, 3.0, 6), 0x8d5837, 0.03, registry),
          palette.wood
        );
        post.position.set(px, 2.68, pz);
        post.castShadow = true;
        const capital = new THREE.Mesh(
          createBeveledBox(0.48, 0.18, 0.48, 0.03, 1, 0x794a2e, 0.02, registry),
          palette.wood
        );
        capital.position.set(px, 4.14, pz);
        capital.rotation.y = -ang;
        gazeboGroup.add(plinth, plinthCap, post, capital);
      }

      for (let i = 0; i < 6; i++) {
        const [x0, z0] = gazPosts[i];
        const [x1, z1] = gazPosts[(i + 1) % 6];
        const dx = x1 - x0;
        const dz = z1 - z0;
        const span = Math.hypot(dx, dz);
        const yaw = Math.atan2(dx, dz);
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;

        const eavesBeam = new THREE.Mesh(
          colorizeGeometry(new THREE.BoxGeometry(0.22, 0.24, span), 0x7c4e30, 0.025, registry),
          palette.wood
        );
        eavesBeam.position.set(mx, 4.16, mz);
        eavesBeam.rotation.y = yaw;
        eavesBeam.castShadow = true;
        gazeboGroup.add(eavesBeam);

        if (i !== 0 && i !== 1) {
          const topRail = new THREE.Mesh(
            colorizeGeometry(new THREE.BoxGeometry(0.14, 0.11, span - 0.35), 0x8d5837, 0.02, registry),
            palette.wood
          );
          topRail.position.set(mx, 1.24, mz);
          topRail.rotation.y = yaw;
          topRail.castShadow = true;
          const botRail = new THREE.Mesh(
            colorizeGeometry(new THREE.BoxGeometry(0.12, 0.10, span - 0.35), 0x794a2e, 0.02, registry),
            palette.wood
          );
          botRail.position.set(mx, 0.52, mz);
          botRail.rotation.y = yaw;
          gazeboGroup.add(topRail, botRail);

          for (let s = 1; s <= 5; s++) {
            const t = s / 6;
            const spindle = new THREE.Mesh(
              colorizeGeometry(new THREE.CylinderGeometry(0.036, 0.04, 0.68, 4), 0x99633c, 0.02, registry),
              palette.wood
            );
            spindle.position.set(x0 + dx * t, 0.88, z0 + dz * t);
            gazeboGroup.add(spindle);
          }
        }
      }

      for (let b = 0; b < 3; b++) {
        const ba = (b * Math.PI * 2) / 3 + 0.3;
        const bSeat = new THREE.Mesh(
          createBeveledBox(2.1, 0.22, 0.68, 0.035, 1, 0x99633c, 0.03, registry),
          palette.wood
        );
        bSeat.position.set(Math.cos(ba) * 2.55, 0.62, Math.sin(ba) * 2.55);
        bSeat.rotation.y = -ba + Math.PI / 2;
        bSeat.castShadow = true;
        bSeat.receiveShadow = true;
        gazeboGroup.add(bSeat);
      }
      const gazRoofLower = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(5.6, 1.9, 6), 0x579264, 0.035, registry),
        palette.roof
      );
      gazRoofLower.position.y = 5.02;
      gazRoofLower.castShadow = true;
      const gazRoofUpper = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(2.65, 1.35, 6), 0xd47644, 0.03, registry),
        palette.roof
      );
      gazRoofUpper.position.y = 6.18;
      gazRoofUpper.castShadow = true;
      const gazFinial = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(0.28, 7, 5), 0xf6c453, 0.02, registry),
        palette.lanternGlow
      );
      gazFinial.position.y = 6.98;
      gazFinial.layers.enable(RENDER_LAYERS.ATTACK_FX);
      const gazChain = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 4), 0x3b4f45, 0.02, registry),
        palette.metal
      );
      gazChain.position.y = 3.92;
      const gazLantern = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(0.28, 7, 5), 0xfff3c4, 0.015, registry),
        palette.lanternGlow
      );
      gazLantern.position.y = 3.42;
      gazLantern.layers.enable(RENDER_LAYERS.ATTACK_FX);
      gazeboGroup.add(gazRoofLower, gazRoofUpper, gazFinial, gazChain, gazLantern);
      return { root: gazeboGroup };
    },
  });

  const cartX = -32.2;
  const cartZ = -20.2;
  const cartYaw = Math.PI * 0.25;
  lobbyColliders.push({ cx: cartX, cz: cartZ, halfW: 1.45, halfD: 0.85, yawRad: cartYaw, phaseable: true });
  chunkMgr.addFeature({
    id: 'plaza_market_cart',
    zone: 'park_lobby',
    minX: cartX - 2.2,
    maxX: cartX + 2.2,
    minZ: cartZ - 2.2,
    maxZ: cartZ + 2.2,
    maxY: 3.5,
    build: (registry) => {
      const cart = new THREE.Group();
      cart.position.set(cartX, 0.48, cartZ);
      cart.rotation.y = cartYaw;

      const counter = new THREE.Mesh(
        colorizeGeometry(new THREE.BoxGeometry(2.45, 0.82, 1.3), 0xa86c42, 0.03, registry),
        palette.wood
      );
      counter.position.y = 0.62;
      counter.castShadow = true;
      counter.receiveShadow = true;
      const counterTop = new THREE.Mesh(
        colorizeGeometry(new THREE.BoxGeometry(2.62, 0.10, 1.46), 0xc48b5c, 0.025, registry),
        palette.wood
      );
      counterTop.position.y = 1.06;
      counterTop.castShadow = true;
      counterTop.receiveShadow = true;
      const wheelTireGeo = colorizeGeometry(new THREE.TorusGeometry(0.40, 0.055, 5, 10), 0x5c3a22, 0.02, registry);
      const wheelHubGeo = colorizeGeometry(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 6).rotateX(Math.PI / 2), 0x3b4f45, 0.02, registry);
      const spokeGeo = colorizeGeometry(new THREE.CylinderGeometry(0.022, 0.022, 0.74, 4), 0x8d5837, 0.02, registry);
      for (const wz of [-0.68, 0.68]) {
        const wg = new THREE.Group();
        wg.position.set(-0.55, 0.42, wz);
        const tire = new THREE.Mesh(wheelTireGeo, palette.wood);
        tire.castShadow = true;
        const hub = new THREE.Mesh(wheelHubGeo, palette.metal);
        wg.add(tire, hub);
        for (let sp = 0; sp < 4; sp++) {
          const spk = new THREE.Mesh(spokeGeo, palette.wood);
          spk.rotation.z = (sp * Math.PI) / 4;
          wg.add(spk);
        }
        cart.add(wg);
      }
      for (const lz of [-0.52, 0.52]) {
        const fLeg = new THREE.Mesh(
          colorizeGeometry(new THREE.CylinderGeometry(0.055, 0.065, 0.48, 5), 0x7c4e30, 0.02, registry),
          palette.wood
        );
        fLeg.position.set(0.95, 0.24, lz);
        const handle = new THREE.Mesh(
          colorizeGeometry(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 5).rotateZ(Math.PI / 2), 0x7c4e30, 0.02, registry),
          palette.wood
        );
        handle.position.set(1.52, 0.86, lz);
        cart.add(fLeg, handle);
      }
      for (const px of [-1.1, 1.1]) {
        for (const pz of [-0.56, 0.56]) {
          const post = new THREE.Mesh(
            colorizeGeometry(new THREE.CylinderGeometry(0.055, 0.065, 1.38, 5), 0x804f2f, 0.02, registry),
            palette.wood
          );
          post.position.set(px, 1.72, pz);
          post.castShadow = true;
          cart.add(post);
        }
      }
      const canopy = new THREE.Mesh(
        colorizeGeometry(new THREE.BoxGeometry(2.75, 0.14, 1.68), 0x4ca168, 0.03, registry),
        palette.cloth
      );
      canopy.position.y = 2.42;
      canopy.rotation.x = 0.12;
      canopy.castShadow = true;
      for (let st = -3; st <= 3; st++) {
        const stripe = new THREE.Mesh(
          colorizeGeometry(new THREE.BoxGeometry(0.34, 0.22, 0.08), st % 2 === 0 ? 0xf7efe0 : 0x3f8c58, 0.02, registry),
          palette.cloth
        );
        stripe.position.set(st * 0.36, 2.24, 0.82);
        cart.add(stripe);
      }
      const fruitCrates: Array<[number, number, number]> = [
        [-0.78, 0xf2a53a, 0xe88d2c],
        [0.0, 0x86b843, 0x6ea034],
        [0.78, 0xc24962, 0xa83850],
      ];
      fruitCrates.forEach(([cx, colA, colB]) => {
        const crate = new THREE.Mesh(
          colorizeGeometry(new THREE.BoxGeometry(0.66, 0.22, 0.78), 0x99633c, 0.025, registry),
          palette.wood
        );
        crate.position.set(cx, 1.22, 0.02);
        crate.castShadow = true;
        cart.add(crate);
        for (let f = 0; f < 4; f++) {
          const fruit = new THREE.Mesh(
            colorizeGeometry(new THREE.SphereGeometry(0.13, 6, 4), f % 2 === 0 ? colA : colB, 0.02, registry),
            palette.blossomFoliage
          );
          fruit.position.set(cx + (f % 2 === 0 ? -0.14 : 0.14), 1.36, f < 2 ? -0.16 : 0.18);
          cart.add(fruit);
        }
      });
      cart.add(counter, counterTop, canopy);
      return { root: cart };
    },
  });

  lobbyColliders.push({ cx: -40.5, cz: -14.5, halfW: 1.42, halfD: 6.22, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'plaza_west_planter',
    zone: 'park_lobby',
    minX: -42.2,
    maxX: -38.8,
    minZ: -21.0,
    maxZ: -8.0,
    maxY: 2.0,
    build: (registry) => {
      const westPlanterGroup = new THREE.Group();
      westPlanterGroup.position.set(-40.5, 0.48, -14.5);
      const wpBase = new THREE.Mesh(
        colorizeGeometry(new THREE.BoxGeometry(2.6, 0.42, 12.2), 0xe6d0af, 0.02, registry),
        palette.stone
      );
      wpBase.position.y = 0.21;
      wpBase.castShadow = true;
      wpBase.receiveShadow = true;
      westPlanterGroup.add(wpBase);
      const wpCopingSpecs: Array<[number, number, number, number, number]> = [
        [2.78, 0.18, 0.36, 0, -6.02],
        [2.78, 0.18, 0.36, 0, 6.02],
        [0.36, 0.18, 12.36, -1.22, 0],
        [0.36, 0.18, 12.36, 1.22, 0],
      ];
      wpCopingSpecs.forEach(([w, h, d, x, z]) => {
        const c = new THREE.Mesh(
          colorizeGeometry(new THREE.BoxGeometry(w, h, d), 0xf5e8d1, 0.018, registry),
          palette.stone
        );
        c.position.set(x, 0.49, z);
        c.castShadow = true;
        c.receiveShadow = true;
        westPlanterGroup.add(c);
      });
      for (const px of [-1.25, 1.25]) {
        for (const pz of [-6.05, 6.05]) {
          const pier = new THREE.Mesh(
            colorizeGeometry(new THREE.BoxGeometry(0.48, 0.66, 0.48), 0xf2e2c8, 0.02, registry),
            palette.stone
          );
          pier.position.set(px, 0.33, pz);
          pier.castShadow = true;
          westPlanterGroup.add(pier);
        }
      }
      const wpSoil = new THREE.Mesh(
        colorizeGeometry(new THREE.BoxGeometry(2.1, 0.10, 11.4), 0x6cb843, 0.03, registry),
        palette.grass
      );
      wpSoil.position.y = 0.44;
      wpSoil.receiveShadow = true;
      westPlanterGroup.add(wpSoil);
      return { root: westPlanterGroup };
    },
  });

  // =========================================================================
  // 5. Flowering Dark-Timber East Pergola, Grounded Lawn Benches & Signpost
  // =========================================================================
  for (const px of [-3.6, 0, 3.6]) {
    for (const pz of [-4.5, 4.5]) {
      lobbyColliders.push({ cx: 38 + px, cz: pz, halfW: 0.38, halfD: 0.38, yawRad: 0, phaseable: true });
    }
  }
  chunkMgr.addFeature({
    id: 'plaza_east_pergola',
    zone: 'park_lobby',
    minX: 33.0,
    maxX: 43.0,
    minZ: -5.8,
    maxZ: 5.8,
    maxY: 5.5,
    build: (registry) => {
      const pergolaGroup = new THREE.Group();
      pergolaGroup.position.set(38, 0.48, 0);
      for (const px of [-3.6, 0, 3.6]) {
        for (const pz of [-4.5, 4.5]) {
          const plinth = new THREE.Mesh(
            colorizeGeometry(new THREE.BoxGeometry(0.68, 0.66, 0.68), 0xebd8bc, 0.02, registry),
            palette.stone
          );
          plinth.position.set(px, 0.33, pz);
          plinth.castShadow = true;
          plinth.receiveShadow = true;
          const pCap = new THREE.Mesh(
            colorizeGeometry(new THREE.BoxGeometry(0.78, 0.12, 0.78), 0xf5e8d1, 0.02, registry),
            palette.stone
          );
          pCap.position.set(px, 0.70, pz);
          const p = new THREE.Mesh(
            colorizeGeometry(new THREE.CylinderGeometry(0.18, 0.21, 3.1, 6), 0x6f4329, 0.03, registry),
            palette.wood
          );
          p.position.set(px, 2.22, pz);
          p.castShadow = true;
          const brace = new THREE.Mesh(
            colorizeGeometry(new THREE.BoxGeometry(0.14, 0.95, 0.16), 0x7c4e30, 0.02, registry),
            palette.wood
          );
          brace.position.set(px, 3.28, pz + (pz < 0 ? 0.48 : -0.48));
          brace.rotation.x = pz < 0 ? 0.68 : -0.68;
          pergolaGroup.add(plinth, pCap, p, brace);
        }
        const crossBeam = new THREE.Mesh(
          colorizeGeometry(new THREE.BoxGeometry(0.32, 0.28, 10.4), 0x794a2e, 0.025, registry),
          palette.wood
        );
        crossBeam.position.set(px, 3.74, 0);
        crossBeam.castShadow = true;
        pergolaGroup.add(crossBeam);
      }
      for (let lz = -3.8; lz <= 3.8; lz += 1.9) {
        const purlin = new THREE.Mesh(
          colorizeGeometry(new THREE.BoxGeometry(9.4, 0.16, 0.22), 0x875434, 0.025, registry),
          palette.wood
        );
        purlin.position.set(0, 3.92, lz);
        purlin.castShadow = true;
        pergolaGroup.add(purlin);
      }
      for (const lx of [-1.8, 1.8]) {
        const pChain = new THREE.Mesh(
          colorizeGeometry(new THREE.CylinderGeometry(0.025, 0.025, 0.58, 4), 0x3b4f45, 0.02, registry),
          palette.metal
        );
        pChain.position.set(lx, 3.55, 0);
        const pGlobe = new THREE.Mesh(
          colorizeGeometry(new THREE.SphereGeometry(0.24, 7, 5), 0xfff3c4, 0.015, registry),
          palette.lanternGlow
        );
        pGlobe.position.set(lx, 3.16, 0);
        const pShade = new THREE.Mesh(
          colorizeGeometry(new THREE.ConeGeometry(0.34, 0.18, 6), 0x3b4f45, 0.02, registry),
          palette.metal
        );
        pShade.position.set(lx, 3.36, 0);
        pergolaGroup.add(pChain, pGlobe, pShade);
      }
      const vineLeafSpots: Array<[number, number, number, number]> = [
        [-3.6, 4.18, -3.4, 1.2], [-3.4, 4.12, -1.4, 1.05], [-3.6, 4.16, 2.2, 1.15],
        [-1.4, 4.22, -3.8, 1.1], [0.2, 4.18, -2.2, 1.25], [1.8, 4.20, -3.6, 1.0],
        [3.5, 4.16, -2.6, 1.18], [3.6, 4.14, 0.6, 1.12], [3.4, 4.18, 3.4, 1.22],
        [1.2, 4.22, 3.6, 1.15], [-1.2, 4.16, 3.4, 1.08], [-3.5, 3.25, -4.4, 0.82],
        [3.5, 3.15, 4.4, 0.85], [-3.5, 2.15, -4.4, 0.68], [3.5, 2.05, 4.4, 0.72],
      ];
      const vineLeafGeo = colorizeGeometry(new THREE.SphereGeometry(0.68, 7, 5), 0x45993b, 0.035, registry);
      const vineBloomGeo = colorizeGeometry(new THREE.SphereGeometry(0.20, 6, 4), 0xffffff, 0.02, registry);
      const vineLeafInst = new THREE.InstancedMesh(vineLeafGeo, palette.foliage, vineLeafSpots.length);
      const vineBloomInst = new THREE.InstancedMesh(vineBloomGeo, palette.blossomFoliage, vineLeafSpots.length * 3);
      vineLeafInst.name = 'tree_foliage';
      vineLeafInst.castShadow = true;
      vineLeafInst.receiveShadow = true;
      const vbCol = new THREE.Color();
      const vbPalette = [0xd95b82, 0xe87b9c, 0xf7cf52];
      let vbIdx = 0;
      vineLeafSpots.forEach(([vx, vy, vz, vs], i) => {
        dummy.position.set(vx, vy, vz);
        dummy.rotation.set(0, i * 0.8, 0);
        dummy.scale.set(vs * 1.25, vs * 0.56, vs * 1.15);
        dummy.updateMatrix();
        vineLeafInst.setMatrixAt(i, dummy.matrix);
        for (let k = 0; k < 3; k++) {
          const ka = i * 1.2 + k * 2.1;
          vbCol.setHex(vbPalette[(i + k) % vbPalette.length]);
          dummy.position.set(vx + Math.cos(ka) * 0.48 * vs, vy + 0.24 * vs, vz + Math.sin(ka) * 0.42 * vs);
          dummy.scale.setScalar(vs * (0.85 + (k % 2) * 0.22));
          dummy.updateMatrix();
          vineBloomInst.setMatrixAt(vbIdx, dummy.matrix);
          vineBloomInst.setColorAt(vbIdx, vbCol);
          vbIdx++;
        }
      });
      vineLeafInst.instanceMatrix.needsUpdate = true;
      vineBloomInst.instanceMatrix.needsUpdate = true;
      if (vineBloomInst.instanceColor) vineBloomInst.instanceColor.needsUpdate = true;
      vineLeafInst.computeBoundingSphere();
      vineBloomInst.computeBoundingSphere();
      pergolaGroup.add(vineLeafInst, vineBloomInst);
      return { root: pergolaGroup };
    },
  });

  const lawnBenchSpecs: Array<[number, number, number]> = [
    [-33.5, -11.5, Math.PI * 0.25],
    [19.5, 26.5, -Math.PI * 0.75],
    [12.5, -35.5, -Math.PI * 0.18],
    [40.5, -15.5, -Math.PI * 0.5],
  ];
  lawnBenchSpecs.forEach(([bx, bz, yaw], idx) => {
    lobbyColliders.push({ cx: bx, cz: bz, halfW: 1.15, halfD: 0.48, yawRad: yaw, phaseable: true });
    chunkMgr.addFeature({
      id: `plaza_lawn_bench_${idx}`,
      zone: 'park_lobby',
      minX: bx - 1.8,
      maxX: bx + 1.8,
      minZ: bz - 1.8,
      maxZ: bz + 1.8,
      maxY: 2.0,
      build: (registry) => {
        const g = new THREE.Group();
        const benchPadGeo = scaleGeometryUVs(
          colorizeGeometry(new THREE.BoxGeometry(2.95, 0.10, 1.55), 0xede0c8, 0.02, registry),
          1.5,
          1.0
        );
        const pad = new THREE.Mesh(benchPadGeo, plazaPavingMat);
        pad.name = 'plaza_tile';
        pad.position.set(bx, 0.48 + 0.05, bz);
        pad.rotation.y = yaw;
        pad.receiveShadow = true;
        g.add(pad);
        addDetailedBench(registry, g, bx, 0.48 + 0.10, bz, yaw);
        return { root: g };
      },
    });
  });

  lobbyColliders.push({ cx: -9.2, cz: 28.0, halfW: 0.42, halfD: 0.42, yawRad: 0, phaseable: true });
  chunkMgr.addFeature({
    id: 'plaza_wayfinding_signpost',
    zone: 'park_lobby',
    minX: -10.5,
    maxX: -7.8,
    minZ: 26.8,
    maxZ: 29.2,
    maxY: 4.0,
    build: (registry) => {
      const signGroup = new THREE.Group();
      signGroup.position.set(-9.2, 0.48, 28.0);
      const signBase = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.32, 0.40, 0.28, 6), 0xead8ba, 0.02, registry),
        palette.stone
      );
      signBase.position.y = 0.14;
      signBase.castShadow = true;
      const signPost = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.09, 0.11, 2.75, 5), 0x7c4e30, 0.025, registry),
        palette.wood
      );
      signPost.position.y = 1.48;
      signPost.castShadow = true;
      const signCap = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(0.16, 0.16, 6), 0xd4a44a, 0.02, registry),
        palette.metal
      );
      signCap.position.y = 2.92;
      const signTex = makeSignTexture(registry, 256, 64, (c2d, w, h) => {
        c2d.fillStyle = '#6f4329';
        c2d.fillRect(0, 0, w, h);
        c2d.strokeStyle = '#e7c98e';
        c2d.lineWidth = 4;
        c2d.strokeRect(5, 5, w - 10, h - 10);
        c2d.fillStyle = '#fbf0d4';
        c2d.font = '700 24px "Segoe UI", system-ui, sans-serif';
        c2d.textAlign = 'center';
        c2d.fillText('RIZAL COURT  •  GAZEBO', w / 2, 41);
      });
      const signMat = registry.trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72, metalness: 0.04, flatShading: true }));
      const signBoardA = new THREE.Mesh(registry.trackGeo(new THREE.BoxGeometry(1.55, 0.36, 0.09)), signMat);
      signBoardA.position.set(0.45, 2.38, 0);
      signBoardA.rotation.y = Math.PI * 0.22;
      signBoardA.castShadow = true;
      const signBoardB = new THREE.Mesh(
        colorizeGeometry(new THREE.BoxGeometry(1.38, 0.32, 0.09), 0x8d5837, 0.025, registry),
        palette.wood
      );
      signBoardB.position.set(-0.38, 1.98, 0.12);
      signBoardB.rotation.y = -Math.PI * 0.28;
      signBoardB.castShadow = true;
      signGroup.add(signBase, signPost, signCap, signBoardA, signBoardB);
      return { root: signGroup };
    },
  });

  // =========================================================================
  // 6. Per-Chunk Instanced Prop Builder
  // =========================================================================
  const buildCell = (
    cx: number,
    cz: number,
    chunkGroup: THREE.Group,
    chunkRegistry: ResourceRegistry
  ): void => {
    const lamps = lampPosBucket.getByCoords(cx, cz);
    if (lamps && lamps.length > 0) {
      const lampPlinthGeo = createBeveledPlinth(0.48, 0.34, 0.38, 6, 2, 0xead8ba, chunkRegistry);
      const lampCapGeo = colorizeGeometry(new THREE.ConeGeometry(0.42, 0.24, 7), 0x3b4f45, 0.02, chunkRegistry);
      const lampPlinthInst = new THREE.InstancedMesh(lampPlinthGeo, palette.stone, lamps.length);
      const lampCapInst = new THREE.InstancedMesh(lampCapGeo, palette.metal, lamps.length);
      lampPlinthInst.castShadow = true;
      lampPlinthInst.receiveShadow = true;
      lampCapInst.castShadow = true;
      lamps.forEach((l, i) => {
        dummy.position.set(l.lx, 0.48, l.lz);
        dummy.rotation.set(0, l.ang, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lampPlinthInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.lx, 0.48 + 4.54, l.lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lampCapInst.setMatrixAt(i, dummy.matrix);
      });
      lampPlinthInst.instanceMatrix.needsUpdate = true;
      lampCapInst.instanceMatrix.needsUpdate = true;
      lampPlinthInst.computeBoundingSphere();
      lampCapInst.computeBoundingSphere();
      chunkGroup.add(lampPlinthInst, lampCapInst);
    }

    const pines = pineBucket.getByCoords(cx, cz);
    if (pines && pines.length > 0) {
      const hpTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.24, 0.38, 3.2, 7), 0x7a4e32, 0.03, chunkRegistry);
      const hpTier1Geo = colorizeGeometry(new THREE.ConeGeometry(2.15, 2.9, 8), 0x357b45, 0.04, chunkRegistry);
      const hpTier2Geo = colorizeGeometry(new THREE.ConeGeometry(1.62, 2.5, 8), 0x459452, 0.04, chunkRegistry);
      const hpTier3Geo = colorizeGeometry(new THREE.ConeGeometry(1.08, 2.0, 7), 0x5cb262, 0.035, chunkRegistry);
      const hpTrunks = new THREE.InstancedMesh(hpTrunkGeo, palette.wood, pines.length);
      const hpT1 = new THREE.InstancedMesh(hpTier1Geo, palette.foliage, pines.length);
      const hpT2 = new THREE.InstancedMesh(hpTier2Geo, palette.foliage, pines.length);
      const hpT3 = new THREE.InstancedMesh(hpTier3Geo, palette.foliage, pines.length);
      hpTrunks.name = 'tree_trunk';
      hpT1.name = 'tree_foliage';
      hpT2.name = 'tree_foliage';
      hpT3.name = 'tree_foliage';
      [hpTrunks, hpT1, hpT2, hpT3].forEach((m) => {
        m.castShadow = true;
        m.receiveShadow = true;
      });
      pines.forEach(([px, py, pz, ps, origIdx], i) => {
        dummy.rotation.set(0, origIdx * 0.85, 0);
        dummy.scale.setScalar(ps);
        dummy.position.set(px, py + 1.6 * ps, pz);
        dummy.updateMatrix();
        hpTrunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 3.6 * ps, pz);
        dummy.updateMatrix();
        hpT1.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 5.2 * ps, pz);
        dummy.updateMatrix();
        hpT2.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 6.6 * ps, pz);
        dummy.updateMatrix();
        hpT3.setMatrixAt(i, dummy.matrix);
      });
      [hpTrunks, hpT1, hpT2, hpT3].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      });
      chunkGroup.add(hpTrunks, hpT1, hpT2, hpT3);
    }

    const palms = palmBucket.getByCoords(cx, cz);
    if (palms && palms.length > 0) {
      const palmTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.18, 0.3, 6.0, 7), 0x8e603f, 0.03, chunkRegistry);
      const palmFrondGeo = colorizeGeometry(
        new THREE.CapsuleGeometry(0.28, 2.0, 2, 6).rotateZ(Math.PI / 2),
        0x55aa3f,
        0.035,
        chunkRegistry
      );
      const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, palette.wood, palms.length);
      const palmFronds = new THREE.InstancedMesh(palmFrondGeo, palette.foliage, palms.length * 6);
      palmTrunks.name = 'palm_prop';
      palmFronds.name = 'palm_prop';
      palmTrunks.castShadow = true;
      palmFronds.castShadow = true;
      let pfIdx = 0;
      palms.forEach(([px, py, pz, ps, origIdx], i) => {
        dummy.position.set(px, py + 2.95 * ps, pz);
        dummy.rotation.set(0, origIdx * 0.9, 0);
        dummy.scale.setScalar(ps);
        dummy.updateMatrix();
        palmTrunks.setMatrixAt(i, dummy.matrix);
        for (let f = 0; f < 6; f++) {
          const fa = (f / 6) * Math.PI * 2 + origIdx * 0.4;
          dummy.position.set(px + Math.cos(fa) * 1.12 * ps, py + 5.75 * ps, pz + Math.sin(fa) * 1.12 * ps);
          dummy.rotation.set(0, -fa, -0.28);
          dummy.scale.set(ps, ps * 0.42, ps * 0.92);
          dummy.updateMatrix();
          palmFronds.setMatrixAt(pfIdx++, dummy.matrix);
        }
      });
      palmTrunks.instanceMatrix.needsUpdate = true;
      palmFronds.instanceMatrix.needsUpdate = true;
      palmTrunks.computeBoundingSphere();
      palmFronds.computeBoundingSphere();
      chunkGroup.add(palmTrunks, palmFronds);
    }

    const shrubs = shrubBucket.getByCoords(cx, cz);
    if (shrubs && shrubs.length > 0) {
      const shrubLeafGeo = createLayeredCanopyGeometry(0.68, 0x6ec94b, 0x2d7a36, cx * 31 + cz * 17 + 7, chunkRegistry);
      const shrubBloomGeo = colorizeGeometry(new THREE.SphereGeometry(0.18, 6, 4), 0xffffff, 0.02, chunkRegistry);
      const shrubLeaves = new THREE.InstancedMesh(shrubLeafGeo, palette.foliage, shrubs.length);
      const shrubBlooms = new THREE.InstancedMesh(shrubBloomGeo, palette.blossomFoliage, shrubs.length * 3);
      shrubLeaves.name = 'tree_foliage';
      shrubLeaves.castShadow = true;
      shrubLeaves.receiveShadow = true;
      const bloomCol = new THREE.Color();
      let bIdx = 0;
      shrubs.forEach(([sx, sz, sy, sc, hex, origIdx], i) => {
        dummy.position.set(sx, sy + 0.42 * sc, sz);
        dummy.rotation.set(0, origIdx * 0.7, 0);
        dummy.scale.set(1.18 * sc, 0.84 * sc, 1.18 * sc);
        dummy.updateMatrix();
        shrubLeaves.setMatrixAt(i, dummy.matrix);

        bloomCol.setHex(origIdx % 2 === 0 ? hex : 0xfff8dc);
        [
          [-0.32 * sc, 0.65 * sc, 0.22 * sc],
          [0.28 * sc, 0.68 * sc, -0.18 * sc],
          [0.06 * sc, 0.74 * sc, 0.28 * sc],
        ].forEach(([ox, oy, oz]) => {
          dummy.position.set(sx + ox, sy + oy, sz + oz);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          shrubBlooms.setMatrixAt(bIdx, dummy.matrix);
          shrubBlooms.setColorAt(bIdx, bloomCol);
          bIdx++;
        });
      });
      shrubLeaves.instanceMatrix.needsUpdate = true;
      shrubBlooms.instanceMatrix.needsUpdate = true;
      if (shrubBlooms.instanceColor) shrubBlooms.instanceColor.needsUpdate = true;
      shrubLeaves.computeBoundingSphere();
      shrubBlooms.computeBoundingSphere();
      chunkGroup.add(shrubLeaves, shrubBlooms);
    }

    const flowers = flowerBucket.getByCoords(cx, cz);
    if (flowers && flowers.length > 0) {
      const mfGeo = colorizeGeometry(new THREE.CylinderGeometry(0.24, 0.16, 0.08, 5), 0xffffff, 0.02, chunkRegistry);
      const mfInst = new THREE.InstancedMesh(mfGeo, palette.blossomFoliage, flowers.length * 3);
      const mfCol = new THREE.Color();
      let mfIdx = 0;
      flowers.forEach(([fx, fy, fz, hex, origIdx]) => {
        mfCol.setHex(hex);
        for (let k = 0; k < 3; k++) {
          const ang = origIdx * 1.4 + k * 2.1;
          const rad = k === 0 ? 0 : 0.65 + k * 0.30;
          dummy.position.set(fx + Math.cos(ang) * rad, fy, fz + Math.sin(ang) * rad);
          dummy.rotation.set(0, ang, 0);
          dummy.scale.setScalar(0.8 + (k % 2) * 0.3);
          dummy.updateMatrix();
          mfInst.setMatrixAt(mfIdx, dummy.matrix);
          mfInst.setColorAt(mfIdx, mfCol);
          mfIdx++;
        }
      });
      mfInst.instanceMatrix.needsUpdate = true;
      if (mfInst.instanceColor) mfInst.instanceColor.needsUpdate = true;
      mfInst.computeBoundingSphere();
      chunkGroup.add(mfInst);
    }

    const stones = stepStoneBucket.getByCoords(cx, cz);
    if (stones && stones.length > 0) {
      const stepStoneGeo = createBeveledPlinth(0.96, 0.86, 0.13, 6, 2, 0xebd9bc, chunkRegistry);
      const stepStoneInst = new THREE.InstancedMesh(stepStoneGeo, palette.stone, stones.length);
      stepStoneInst.name = 'plaza_tile';
      stepStoneInst.receiveShadow = true;
      stones.forEach(([sx, sz, sc, rot], i) => {
        dummy.position.set(sx, 0.48, sz);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.set(sc * 1.08, 1.0, sc * 0.86);
        dummy.updateMatrix();
        stepStoneInst.setMatrixAt(i, dummy.matrix);
      });
      stepStoneInst.instanceMatrix.needsUpdate = true;
      stepStoneInst.computeBoundingSphere();
      chunkGroup.add(stepStoneInst);
    }

    const wells = treeWellBucket.getByCoords(cx, cz);
    if (wells && wells.length > 0) {
      const treeWellRimGeo = createOctagonalTieredRim(1.32, 1.04, 0.16, 0.035, 8, 0xe6d3b4, chunkRegistry);
      const treeWellMulchGeo = colorizeGeometry(new THREE.CylinderGeometry(1.12, 1.14, 0.08, 8), 0x6b4f38, 0.03, chunkRegistry);
      const treeWellRims = new THREE.InstancedMesh(treeWellRimGeo, palette.stone, wells.length);
      const treeWellMulch = new THREE.InstancedMesh(treeWellMulchGeo, palette.wood, wells.length);
      treeWellRims.castShadow = true;
      treeWellRims.receiveShadow = true;
      treeWellMulch.receiveShadow = true;
      wells.forEach(([tx, tz, ts, origIdx], i) => {
        dummy.position.set(tx, 0.48, tz);
        dummy.rotation.set(0, origIdx * 0.6, 0);
        dummy.scale.setScalar(ts);
        dummy.updateMatrix();
        treeWellRims.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tx, 0.48 + 0.04, tz);
        dummy.updateMatrix();
        treeWellMulch.setMatrixAt(i, dummy.matrix);
      });
      treeWellRims.instanceMatrix.needsUpdate = true;
      treeWellMulch.instanceMatrix.needsUpdate = true;
      treeWellRims.computeBoundingSphere();
      treeWellMulch.computeBoundingSphere();
      chunkGroup.add(treeWellRims, treeWellMulch);
    }

    const tufts = tuftBucket.getByCoords(cx, cz);
    if (tufts && tufts.length > 0) {
      const tuftGeo = createGrassTuftGeometry(3, 0.16, 0.44, 0x3b7d31, 0x8ee055, chunkRegistry);
      const tuftInst = new THREE.InstancedMesh(tuftGeo, palette.foliage, tufts.length);
      tuftInst.name = 'tree_foliage';
      tuftInst.receiveShadow = true;
      const tCol = new THREE.Color();
      const tuftTints = [0x9ae070, 0xb2ea80, 0x82cc58];
      tufts.forEach(([gx, gz, origIdx], i) => {
        const sc = 0.85 + (origIdx % 4) * 0.14;
        dummy.position.set(gx, 0.48, gz);
        dummy.rotation.set((origIdx % 3 - 1) * 0.06, origIdx * 1.1, ((origIdx + 1) % 3 - 1) * 0.06);
        dummy.scale.set(sc * 1.15, sc, sc * 1.15);
        dummy.updateMatrix();
        tuftInst.setMatrixAt(i, dummy.matrix);
        tCol.setHex(tuftTints[origIdx % tuftTints.length]);
        tuftInst.setColorAt(i, tCol);
      });
      tuftInst.instanceMatrix.needsUpdate = true;
      if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
      tuftInst.computeBoundingSphere();
      chunkGroup.add(tuftInst);
    }

    const bins = binBucket.getByCoords(cx, cz);
    if (bins && bins.length > 0) {
      const binBodyGeo = colorizeGeometry(new THREE.CylinderGeometry(0.32, 0.28, 0.88, 6), 0x456e53, 0.025, chunkRegistry);
      const binLidGeo = colorizeGeometry(new THREE.CylinderGeometry(0.24, 0.36, 0.20, 6), 0x355440, 0.02, chunkRegistry);
      const binBodies = new THREE.InstancedMesh(binBodyGeo, palette.metal, bins.length);
      const binLids = new THREE.InstancedMesh(binLidGeo, palette.metal, bins.length);
      binBodies.castShadow = true;
      binBodies.receiveShadow = true;
      binLids.castShadow = true;
      bins.forEach(([bx, bz], i) => {
        dummy.position.set(bx, 0.48 + 0.44, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        binBodies.setMatrixAt(i, dummy.matrix);

        dummy.position.set(bx, 0.48 + 0.96, bz);
        dummy.updateMatrix();
        binLids.setMatrixAt(i, dummy.matrix);
      });
      binBodies.instanceMatrix.needsUpdate = true;
      binLids.instanceMatrix.needsUpdate = true;
      binBodies.computeBoundingSphere();
      binLids.computeBoundingSphere();
      chunkGroup.add(binBodies, binLids);
    }
  };

  return { buildCell };
}
