import * as THREE from 'three';
import { getGroundElevation, OrientedCollider } from './constants';
import { colorizeGeometry, MaterialPalette, ResourceRegistry, scaleGeometryUVs } from './materials';
import {
  createApocalypticFireShaderMaterial,
  createApocalypticSmokeShaderMaterial,
  createCorruptionPoolShaderMaterial,
} from './shaders';

export interface CombatApocalypseParams {
  combatGroup: THREE.Group;
  palette: MaterialPalette;
  registry: ResourceRegistry;
  combatColliders: OrientedCollider[];
}

export interface CombatApocalypseController {
  update: (elapsed: number) => void;
  dynamicObjects: THREE.Object3D[];
}

/**
 * Builds the apocalyptic, monster-overrun combat zone environment strictly inside `combatGroup`
 * (never touches `parkGroup`, `plazaGroup`, or `fountainGroup`).
 *
 * Includes:
 * - Fortified Quarantine Containment Wall replacing the blank plaza box in combat mode
 * - Gap-filling bombed-out & collapsed ruined buildings across every empty district lot
 * - Overturned, smashed & burning vehicle wrecks along major battle avenues
 * - Concrete Jersey barriers, sandbag bunkers, rusted burning oil barrels & barricades
 * - Monster-overrun infestation hives (pulsing corruption fissures, bone rib spires, glowing egg sacs)
 * - Blast craters, scorched road burns, cracked debris, bent rebar & dead charred trees
 * - GPU-animated instanced fire clusters, billowing smoke columns & flickering firelight
 */
export function buildCombatZoneApocalypse(
  params: CombatApocalypseParams
): CombatApocalypseController {
  const { combatGroup, palette, registry, combatColliders } = params;
  const apocGroup = new THREE.Group();
  apocGroup.name = 'combat_apocalypse_group';
  combatGroup.add(apocGroup);

  const dummy = new THREE.Object3D();
  const dynamicObjects: THREE.Object3D[] = [apocGroup];

  // Deterministic PRNG for reproducible ruins, rubble & infestation layout
  let seed = 88421;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Helper to keep spawn (-68, 0), return portal (-57.2, 0), and plaza interior clear of blocking props
  const isNearProtectedSpot = (x: number, z: number, pad = 0): boolean => {
    // Combat spawn & return portal corridor
    if (Math.hypot(x - -68, z - 0) < 9.5 + pad) return true;
    if (Math.hypot(x - -57.2, z - 0) < 6.8 + pad) return true;
    // Boss spawn candidates
    if (Math.hypot(x - -68, z - 32) < 5.5 + pad) return true;
    if (Math.hypot(x - -68, z - -32) < 5.5 + pad) return true;
    if (Math.hypot(x - 0, z - 62) < 5.5 + pad) return true;
    if (Math.hypot(x - 66, z - 12) < 5.5 + pad) return true;
    return false;
  };

  // Shared apocalyptic materials
  const bioFleshMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: palette.textures.plasterWall,
      roughness: 0.56,
      metalness: 0.08,
      emissive: new THREE.Color(0x4a0d24),
      emissiveIntensity: 0.42,
    })
  );

  const eggGlowMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.05,
      emissive: new THREE.Color(0xd9385a),
      emissiveIntensity: 1.15,
    })
  );

  const scorchDecalMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const hazardMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.14,
    })
  );

  // Batching collectors for high-FPS instanced rendering
  const fireMatrices: THREE.Matrix4[] = [];
  const smokeMatrices: THREE.Matrix4[] = [];
  const corruptionMatrices: THREE.Matrix4[] = [];
  const rubbleDarkMatrices: THREE.Matrix4[] = [];
  const rubbleBrickMatrices: THREE.Matrix4[] = [];
  const rebarMatrices: THREE.Matrix4[] = [];
  const plankMatrices: THREE.Matrix4[] = [];
  const barrelMatrices: THREE.Matrix4[] = [];
  const barrierMatrices: THREE.Matrix4[] = [];
  const barrierStripeMatrices: THREE.Matrix4[] = [];
  const sandbagMatrices: THREE.Matrix4[] = [];
  const boneSpikeMatrices: THREE.Matrix4[] = [];
  const eggSacMatrices: THREE.Matrix4[] = [];
  const bioPodMatrices: THREE.Matrix4[] = [];
  const scorchMatrices: THREE.Matrix4[] = [];
  const craterRimMatrices: THREE.Matrix4[] = [];
  const deadTrunkMatrices: THREE.Matrix4[] = [];
  const deadBranchMatrices: THREE.Matrix4[] = [];

  const queueFire = (x: number, y: number, z: number, scaleXZ = 1.6, scaleY = 2.6, withSmoke = true) => {
    // 2 crossed vertical flame cards per fire source for full 360-degree volume
    for (let k = 0; k < 2; k++) {
      dummy.position.set(x, y + scaleY * 0.48, z);
      dummy.rotation.set(0, k * (Math.PI * 0.5) + (rand() - 0.5) * 0.35, 0);
      dummy.scale.set(scaleXZ, scaleY, 1);
      dummy.updateMatrix();
      fireMatrices.push(dummy.matrix.clone());
    }
    if (withSmoke) {
      const smokeW = scaleXZ * 2.15;
      const smokeH = scaleY * 3.1;
      for (let k = 0; k < 2; k++) {
        dummy.position.set(x, y + scaleY * 0.65 + smokeH * 0.45, z);
        dummy.rotation.set(0, k * (Math.PI * 0.5) + 0.35, 0);
        dummy.scale.set(smokeW, smokeH, 1);
        dummy.updateMatrix();
        smokeMatrices.push(dummy.matrix.clone());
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
        rubbleBrickMatrices.push(dummy.matrix.clone());
      } else {
        rubbleDarkMatrices.push(dummy.matrix.clone());
      }
    }
  };

  const queueRebarBurst = (cx: number, cy: number, cz: number, count = 4) => {
    for (let i = 0; i < count; i++) {
      dummy.position.set(cx + (rand() - 0.5) * 1.2, cy + 0.5 + rand() * 0.7, cz + (rand() - 0.5) * 1.2);
      dummy.rotation.set((rand() - 0.5) * 0.9, rand() * Math.PI * 2, (rand() - 0.5) * 0.9);
      dummy.scale.set(1, 0.7 + rand() * 0.9, 1);
      dummy.updateMatrix();
      rebarMatrices.push(dummy.matrix.clone());
    }
  };

  const queuePlankScatter = (cx: number, cz: number, radius: number, count: number, yBase?: number) => {
    const gy = yBase ?? getGroundElevation(cx, cz);
    for (let i = 0; i < count; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = rand() * radius;
      dummy.position.set(cx + Math.cos(ang) * rad, gy + 0.08 + rand() * 0.08, cz + Math.sin(ang) * rad);
      dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI, (rand() - 0.5) * 0.18);
      dummy.scale.set(0.75 + rand() * 0.85, 1, 0.8 + rand() * 0.6);
      dummy.updateMatrix();
      plankMatrices.push(dummy.matrix.clone());
    }
  };

  const addLocalBox = (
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
    const geo = colorizeGeometry(raw, hex, 0.045, registry);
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
  // 1. Fortified Quarantine Containment Wall around the Hidden Plaza Box
  //    (x ∈ [-52, 56], z ∈ [-49.5, 49.5] — strictly inside combatGroup!)
  // =========================================================================
  const qGroup = new THREE.Group();
  apocGroup.add(qGroup);

  // Dark scorched quarantine interior apron (replaces bright green plaza box visually in combat mode)
  addLocalBox(107.6, 0.36, 98.6, 2, 1.24, 0, 0x3b3e33, palette.grass, qGroup, { castShadow: false, uvTile: 14 });
  // Concrete blast pad & abandoned quarantine command tents inside the sealed compound
  addLocalBox(34, 0.24, 28, -24, 1.44, -22, 0x56595d, palette.stone, qGroup, { castShadow: false, uvTile: 4 });
  addLocalBox(28, 0.24, 26, 26, 1.44, 20, 0x52555a, palette.stone, qGroup, { castShadow: false, uvTile: 4 });
  // Torn olive-drab military triage tents inside quarantine yard (gives skyline depth over the wall)
  const tentSpots: ReadonlyArray<readonly [number, number, number]> = [
    [-28, -24, 0.15],
    [-16, -24, -0.08],
    [22, 22, 0.3],
    [32, 14, -0.22],
    [0, -28, 0.0],
    [4, 26, 0.12],
  ];
  tentSpots.forEach(([tx, tz, yaw]) => {
    const tg = new THREE.Group();
    tg.position.set(tx, 1.42, tz);
    tg.rotation.y = yaw;
    addLocalBox(7.2, 2.2, 4.6, 0, 1.1, 0, 0x4b5542, palette.cloth, tg);
    addLocalBox(7.6, 0.26, 2.9, 0, 2.65, -1.18, 0x3f4938, palette.cloth, tg, { rx: 0.38 });
    addLocalBox(7.6, 0.26, 2.9, 0, 2.65, 1.18, 0x394233, palette.cloth, tg, { rx: -0.38 });
    qGroup.add(tg);
  });

  // Heavy Reinforced Concrete Containment Wall, Buttresses, Hazard Bands & Barbed Fencing
  const qWalls: ReadonlyArray<{ x: number; z: number; len: number; alongX: boolean }> = [
    { x: 2, z: -49.6, len: 108.6, alongX: true },
    { x: 2, z: 49.6, len: 108.6, alongX: true },
    { x: -52.2, z: 0, len: 99.2, alongX: false },
    { x: 56.2, z: 0, len: 99.2, alongX: false },
  ];
  qWalls.forEach((w) => {
    const bw = w.alongX ? w.len : 1.5;
    const bd = w.alongX ? 1.5 : w.len;
    // Lower dark reinforced blast wall
    addLocalBox(bw, 2.8, bd, w.x, 1.4, w.z, 0x5c6066, palette.stone, qGroup);
    // Hazard yellow-black warning stripe near top of concrete wall
    addLocalBox(
      w.alongX ? w.len + 0.1 : 1.66,
      0.34,
      w.alongX ? 1.66 : w.len + 0.1,
      w.x,
      2.55,
      w.z,
      0xc78926,
      hazardMat,
      qGroup,
      { castShadow: false }
    );
    // Sloped barbed-wire overhang metal rails on top
    addLocalBox(
      w.alongX ? w.len : 0.14,
      0.14,
      w.alongX ? 0.14 : w.len,
      w.x,
      3.55,
      w.z,
      0x4b5158,
      palette.metal,
      qGroup,
      { castShadow: false }
    );
    addLocalBox(
      w.alongX ? w.len : 0.12,
      0.12,
      w.alongX ? 0.12 : w.len,
      w.x,
      4.15,
      w.z,
      0x3d4248,
      palette.metal,
      qGroup,
      { castShadow: false }
    );

    // Concrete buttress ribs & fence posts every 12m
    const count = Math.floor(w.len / 12);
    for (let i = 0; i <= count; i++) {
      const offset = -w.len / 2 + (i / count) * w.len;
      const bx = w.alongX ? w.x + offset : w.x;
      const bz = w.alongX ? w.z : w.z + offset;
      addLocalBox(
        w.alongX ? 0.9 : 2.35,
        3.0,
        w.alongX ? 2.35 : 0.9,
        bx,
        1.5,
        bz,
        0x4d5157,
        palette.stone,
        qGroup
      );
      addLocalBox(0.16, 1.55, 0.16, bx, 3.65, bz, 0x3b4046, palette.metal, qGroup, { castShadow: false });
    }
  });

  // 4 Corner Quarantine Guard Watchtowers (dramatic silhouettes framing the streets!)
  const towerCorners: ReadonlyArray<readonly [number, number]> = [
    [-51.2, -48.6],
    [55.2, -48.6],
    [55.2, 48.6],
    [-51.2, 48.6],
  ];
  towerCorners.forEach(([tx, tz], idx) => {
    const tw = new THREE.Group();
    tw.position.set(tx, 0.2, tz);
    // Steel support stilts
    for (const [lx, lz] of [
      [-1.5, -1.5],
      [1.5, -1.5],
      [-1.5, 1.5],
      [1.5, 1.5],
    ]) {
      addLocalBox(0.32, 6.4, 0.32, lx, 3.2, lz, 0x3e444c, palette.metal, tw);
    }
    // Armored lookout cab with tilted damaged roof
    addLocalBox(3.9, 0.32, 3.9, 0, 6.2, 0, 0x4b5158, palette.metal, tw);
    addLocalBox(3.7, 1.35, 3.7, 0, 7.0, 0, 0x5c5d54, palette.stone, tw);
    addLocalBox(4.3, 0.24, 4.3, 0, 8.65, 0, 0x5e4135, palette.roof, tw, {
      rx: idx % 2 === 0 ? 0.1 : -0.08,
      rz: idx < 2 ? -0.07 : 0.09,
    });
    // Corner red warning beacon on top (2 still glowing, 2 broken)
    if (idx === 0 || idx === 3) {
      const bLight = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(0.28, 10, 8), 0xef4444, 0.02, registry),
        eggGlowMat
      );
      bLight.position.set(0, 9.1, 0);
      tw.add(bLight);
    }
    qGroup.add(tw);
  });

  // Smoldering Watch-Fires & Monster Breaches clawing up the outer Quarantine Wall
  queueFire(-52.8, 0.2, -26, 1.7, 3.0, true);
  queueFire(-52.8, 0.2, 24, 1.5, 2.5, true);
  queueFire(20, 0.2, 50.4, 1.6, 2.7, true);
  queueFire(57.0, 0.2, -16, 1.8, 3.1, true);
  queueRubbleCluster(-53.2, -26, 3.2, 12, 0.16);
  queueRubbleCluster(-53.2, 24, 3.0, 10, 0.16);
  queueRubbleCluster(20, 50.8, 3.4, 11, 0.16);
  queueRubbleCluster(57.2, -16, 3.2, 12, 0.16);

  // Military Checkpoint Sandbag Bunkers flanking the Combat Return Portal (-57.2, 0) at z = ±6.6 (wide clear lane!)
  for (const sz of [-6.8, 6.8]) {
    for (let i = 0; i < 4; i++) {
      dummy.position.set(-55.6 - i * 0.95, 0.32, sz);
      dummy.rotation.set(0, 0.12 * (i - 1.5), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sandbagMatrices.push(dummy.matrix.clone());

      dummy.position.set(-55.8 - i * 0.92, 0.68, sz);
      dummy.rotation.set(0, -0.08 * (i - 1.5), 0);
      dummy.updateMatrix();
      sandbagMatrices.push(dummy.matrix.clone());
    }
    // Burning oil barrel warming each checkpoint flank
    const bx = -54.8;
    const bz = sz + (sz < 0 ? -1.4 : 1.4);
    dummy.position.set(bx, 0.62, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    barrelMatrices.push(dummy.matrix.clone());
    queueFire(bx, 1.05, bz, 0.85, 1.55, false);
  }

  // =========================================================================
  // 2. Gap-Filling Bombed-Out & Collapsed Ruined Buildings
  //    (Fills every open empty grass gap across West, North, East & South districts!)
  // =========================================================================
  const addRuinedBuilding = (spec: {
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
  }) => {
    const { x, z, w, h, d, wallHex, roofHex, yaw = 0, burning = false, overrun = false } = spec;
    const gy = getGroundElevation(x, z);
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    g.rotation.y = yaw;

    // Cracked dark concrete foundation slab
    addLocalBox(w + 1.4, 0.36, d + 1.4, 0, 0.18, 0, 0x4b4e52, palette.stone, g, { castShadow: false });

    // Hollow blown-out shell: 4 jagged broken walls of uneven heights (collapsed corners!)
    const wallT = 0.85;
    // Back wall (-Z) — mostly standing but jagged
    addLocalBox(w * 0.62, h, wallT, -w * 0.19, h * 0.5 + 0.2, -d * 0.5 + wallT * 0.5, wallHex, palette.stone, g);
    addLocalBox(w * 0.36, h * 0.52, wallT, w * 0.32, h * 0.26 + 0.2, -d * 0.5 + wallT * 0.5, wallHex, palette.stone, g);
    // Left wall (-X) — tall back tapering down toward front collapse
    addLocalBox(wallT, h * 0.88, d * 0.56, -w * 0.5 + wallT * 0.5, h * 0.44 + 0.2, -d * 0.22, wallHex, palette.stone, g);
    addLocalBox(wallT, h * 0.38, d * 0.38, -w * 0.5 + wallT * 0.5, h * 0.19 + 0.2, d * 0.31, wallHex, palette.stone, g);
    // Right wall (+X) — heavily breached in the middle
    addLocalBox(wallT, h * 0.62, d * 0.42, w * 0.5 - wallT * 0.5, h * 0.31 + 0.2, -d * 0.29, wallHex, palette.stone, g);
    addLocalBox(wallT, h * 0.44, d * 0.30, w * 0.5 - wallT * 0.5, h * 0.22 + 0.2, d * 0.35, wallHex, palette.stone, g);
    // Front wall (+Z) — blown open entrance breach with jagged flanking piers
    addLocalBox(w * 0.28, h * 0.58, wallT, -w * 0.36, h * 0.29 + 0.2, d * 0.5 - wallT * 0.5, wallHex, palette.stone, g);
    addLocalBox(w * 0.24, h * 0.42, wallT, w * 0.38, h * 0.21 + 0.2, d * 0.5 - wallT * 0.5, wallHex, palette.stone, g);

    // Dark charred interior floor & collapsed mid-floor concrete slab tilted into the ruin
    addLocalBox(w - 1.4, 0.26, d - 1.4, 0, 0.42, 0, 0x262426, palette.road, g, { castShadow: false });
    addLocalBox(w * 0.68, 0.42, d * 0.62, -w * 0.08, h * 0.42, -d * 0.08, 0x5c5c5e, palette.stone, g, {
      rx: 0.24,
      rz: -0.18,
    });

    // Caved-in corrugated / terracotta roof slab resting diagonally across the broken walls
    addLocalBox(w * 0.72, 0.32, d * 0.72, -w * 0.12, h * 0.78, -d * 0.12, roofHex, palette.roof, g, {
      rx: 0.32,
      rz: -0.22,
    });

    // Exposed blackened timber rafters & shattered wall trim
    for (let r = -1; r <= 1; r++) {
      addLocalBox(0.28, 0.28, d * 0.82, r * (w * 0.22), h * 0.72, -d * 0.04, 0x2c2019, palette.wood, g, {
        rx: 0.12 * r,
        rz: -0.16,
      });
    }

    // Broken dark hollow window frames on standing back/left facade
    addLocalBox(1.8, 1.9, 0.22, -w * 0.25, Math.min(h - 1.2, 2.8), -d * 0.5 - 0.06, 0x1a191c, palette.metal, g, {
      castShadow: false,
    });
    addLocalBox(0.22, 1.9, 1.8, -w * 0.5 - 0.06, Math.min(h - 1.2, 2.8), -d * 0.22, 0x1a191c, palette.metal, g, {
      castShadow: false,
    });

    apocGroup.add(g);
    combatColliders.push({ cx: x, cz: z, halfW: w * 0.5 + 0.35, halfD: d * 0.5 + 0.35, yawRad: yaw });

    // Spilled rubble apron, jagged rebar & splintered planks around collapsed front/right edges
    queueRubbleCluster(x + w * 0.24, z + d * 0.42, Math.min(w, d) * 0.45, 16, gy);
    queueRubbleCluster(x - w * 0.22, z + d * 0.46, Math.min(w, d) * 0.32, 10, gy);
    queueRebarBurst(x + w * 0.32, gy + h * 0.46, z - d * 0.46, 4);
    queueRebarBurst(x - w * 0.42, gy + h * 0.34, z + d * 0.32, 3);
    queuePlankScatter(x, z + d * 0.52, 4.2, 5, gy);

    if (burning) {
      queueFire(x + (rand() - 0.5) * w * 0.22, gy + 0.65, z + (rand() - 0.5) * d * 0.22, 2.2, 3.9, true);
      // Secondary smaller flame licking from collapsed roof
      queueFire(x - w * 0.18, gy + h * 0.62, z - d * 0.14, 1.35, 2.3, false);
    }

    if (overrun) {
      // Monster corruption spilling out of the ruined building breach!
      dummy.position.set(x + w * 0.15, gy + 0.06, z + d * 0.52);
      dummy.rotation.set(-Math.PI / 2, rand() * Math.PI * 2, 0);
      dummy.scale.set(4.6, 4.6, 1);
      dummy.updateMatrix();
      corruptionMatrices.push(dummy.matrix.clone());

      for (let b = 0; b < 5; b++) {
        const ba = rand() * Math.PI * 2;
        const br = 0.8 + rand() * 2.4;
        dummy.position.set(x + w * 0.15 + Math.cos(ba) * br, gy + 0.9, z + d * 0.45 + Math.sin(ba) * br);
        dummy.rotation.set((rand() - 0.5) * 0.5, ba, (rand() - 0.5) * 0.55);
        dummy.scale.set(0.8 + rand() * 0.5, 0.9 + rand() * 0.9, 0.8 + rand() * 0.5);
        dummy.updateMatrix();
        boneSpikeMatrices.push(dummy.matrix.clone());
      }
    }
  };

  // Fill every empty district lot around the combat zone with atmospheric broken buildings
  const ruinedBuildingSpecs: Array<Parameters<typeof addRuinedBuilding>[0]> = [
    // West of Quezon Blvd gaps (immediately visible when fighting on Quezon Blvd!)
    { x: -104, z: -74, w: 18, h: 7.4, d: 18, wallHex: 0x6b645c, roofHex: 0x5c362c, burning: true, overrun: true },
    { x: -136, z: -70, w: 20, h: 6.2, d: 18, wallHex: 0x5e5b58, roofHex: 0x4b423c, burning: false },
    { x: -105, z: 54, w: 17, h: 7.2, d: 14, wallHex: 0x67615a, roofHex: 0x623b2f, burning: true },
    { x: -106, z: 179, w: 18, h: 6.8, d: 15, wallHex: 0x625d56, roofHex: 0x4c545b, overrun: true },
    { x: -138, z: -6, w: 18, h: 6.4, d: 18, wallHex: 0x5c5854, roofHex: 0x553b31, burning: false },
    // North of Osmeña Dr gaps (huge empty block between Midway Hospital & Aluyot St + East of CMC)
    { x: 20, z: -76, w: 20, h: 7.6, d: 16, wallHex: 0x6e665d, roofHex: 0x61382c, burning: true, overrun: true },
    { x: 24, z: -128, w: 16, h: 6.2, d: 18, wallHex: 0x5f5b56, roofHex: 0x4d433d, burning: false },
    { x: 118, z: -84, w: 16, h: 7.0, d: 20, wallHex: 0x66615b, roofHex: 0x5b352c, burning: true },
    { x: 118, z: -136, w: 16, h: 6.6, d: 20, wallHex: 0x5e5954, roofHex: 0x495057, overrun: true },
    // East of East Perimeter Rd gaps (north of City Hall & south of Police Station)
    { x: 78, z: -12, w: 14, h: 6.8, d: 18, wallHex: 0x696259, roofHex: 0x5c362c, burning: true, overrun: true },
    { x: 80, z: 14, w: 14, h: 6.0, d: 14, wallHex: 0x5d5a56, roofHex: 0x4b4642, burning: false },
    { x: 118, z: 108, w: 16, h: 6.8, d: 20, wallHex: 0x635e58, roofHex: 0x4e423a, burning: true },
    { x: 82, z: 152, w: 16, h: 6.4, d: 14, wallHex: 0x645e57, roofHex: 0x563930, overrun: true },
    // South of Tomas Claudio St gaps (between DBP, Multi-Court, Gym & Laurel St)
    { x: -10, z: 114, w: 18, h: 7.2, d: 16, wallHex: 0x6b645c, roofHex: 0x5c3a2e, burning: true, overrun: true },
    { x: 12, z: 116, w: 15, h: 6.4, d: 16, wallHex: 0x5f5b55, roofHex: 0x4a544e, burning: false },
    { x: -42, z: 68, w: 11, h: 5.2, d: 10, wallHex: 0x686058, roofHex: 0x5e382b, burning: true },
  ];
  ruinedBuildingSpecs.forEach(addRuinedBuilding);

  // =========================================================================
  // 3. Overrun Pilot Elementary Oval Evacuation Camp & Crashed Transport Wreck
  //    (Transforms the huge open green field at (86, 212) into a dramatic hive site!)
  // =========================================================================
  const ovalX = 86;
  const ovalZ = 212;
  const ovalY = getGroundElevation(ovalX, ovalZ);
  const heliGroup = new THREE.Group();
  heliGroup.position.set(ovalX, ovalY, ovalZ + 2);
  heliGroup.rotation.y = 0.62;
  // Crashed dark-olive armored transport fuselage tilted into the turf
  addLocalBox(3.4, 2.5, 9.2, 0, 1.35, 0, 0x3b443b, palette.metal, heliGroup, { rx: 0.14, rz: -0.26 });
  // Broken tail boom snapped off behind
  addLocalBox(1.2, 1.1, 6.2, -0.5, 1.4, -7.2, 0x353d35, palette.metal, heliGroup, { rx: -0.18, ry: 0.28 });
  // Bent rotor blades splayed across the crater
  addLocalBox(10.5, 0.14, 0.55, 0.2, 2.75, 0.6, 0x25282c, palette.metal, heliGroup, { ry: 0.45, rz: -0.22 });
  addLocalBox(0.55, 0.14, 9.4, 0.2, 2.75, 0.6, 0x25282c, palette.metal, heliGroup, { ry: 0.45, rx: 0.18 });
  // Dark smashed cockpit canopy
  addLocalBox(2.6, 1.2, 2.2, 0, 1.65, 4.2, 0x16191e, palette.metal, heliGroup, { rx: 0.22, rz: -0.26 });
  apocGroup.add(heliGroup);
  combatColliders.push({ cx: ovalX, cz: ovalZ + 2, halfW: 2.6, halfD: 5.2, yawRad: 0.62 });
  queueFire(ovalX + 0.5, ovalY + 1.5, ovalZ + 3.2, 2.8, 4.8, true);
  queueFire(ovalX - 1.8, ovalY + 0.5, ovalZ - 1.5, 1.9, 3.2, true);
  queueRubbleCluster(ovalX, ovalZ + 2, 8.5, 22, ovalY);

  // Torn field evacuation tents around the oval perimeter
  for (const [tx, tz, yaw] of [
    [71, 198, 0.4],
    [101, 200, -0.35],
    [72, 226, -0.25],
    [100, 226, 0.5],
  ] as const) {
    const et = new THREE.Group();
    et.position.set(tx, ovalY, tz);
    et.rotation.y = yaw;
    addLocalBox(5.6, 1.9, 3.8, 0, 0.95, 0, 0x565a4a, palette.cloth, et, { rz: 0.08 });
    addLocalBox(6.0, 0.22, 2.5, 0, 2.15, -0.95, 0x45493b, palette.cloth, et, { rx: 0.42, rz: 0.12 });
    addLocalBox(6.0, 0.22, 2.5, 0, 2.0, 0.95, 0x3b3f33, palette.cloth, et, { rx: -0.52, rz: 0.06 });
    apocGroup.add(et);
    combatColliders.push({ cx: tx, cz: tz, halfW: 2.9, halfD: 2.0, yawRad: yaw });
  }

  // =========================================================================
  // 4. Overturned, Smashed & Burning Vehicle Wrecks along Battle Streets
  // =========================================================================
  const addWreckedVehicle = (spec: {
    x: number;
    z: number;
    yaw: number;
    kind: 'truck' | 'suv' | 'jeepney' | 'sedan';
    flipped?: boolean;
    burning?: boolean;
  }) => {
    const { x, z, yaw, kind, flipped = false, burning = false } = spec;
    const gy = getGroundElevation(x, z);
    const v = new THREE.Group();
    v.position.set(x, gy + (flipped ? 0.82 : 0.1), z);
    v.rotation.set(flipped ? 0.12 : (rand() - 0.5) * 0.06, yaw, flipped ? Math.PI * 0.88 : (rand() - 0.5) * 0.14);

    if (kind === 'truck') {
      // Scorched military/delivery cargo truck wreck
      addLocalBox(2.2, 1.05, 5.4, 0, 0.65, 0, 0x4a453f, palette.metal, v);
      addLocalBox(2.1, 1.15, 1.9, 0, 1.55, 1.65, 0x584c42, palette.metal, v);
      addLocalBox(2.15, 1.65, 3.3, 0, 1.85, -1.05, 0x42473d, palette.stone, v, { rz: 0.08 });
      addLocalBox(1.85, 0.7, 0.16, 0, 1.55, 2.62, 0x15181c, palette.metal, v, { castShadow: false });
      combatColliders.push({ cx: x, cz: z, halfW: 1.25, halfD: 2.75, yawRad: yaw });
    } else if (kind === 'jeepney') {
      // Charred Kidapawan multicab/jeepney wreck
      addLocalBox(1.65, 0.9, 3.9, 0, 0.58, 0, 0x694238, palette.metal, v);
      addLocalBox(1.58, 0.82, 2.4, 0, 1.38, -0.25, 0x544a42, palette.metal, v, { rz: -0.09 });
      addLocalBox(1.4, 0.55, 0.14, 0, 1.32, 1.02, 0x15181c, palette.metal, v, { castShadow: false });
      combatColliders.push({ cx: x, cz: z, halfW: 0.95, halfD: 2.05, yawRad: yaw });
    } else if (kind === 'suv') {
      addLocalBox(1.85, 0.75, 4.2, 0, 0.52, 0, 0x523b38, palette.metal, v);
      addLocalBox(1.68, 0.68, 2.25, 0, 1.18, -0.2, 0x453533, palette.metal, v);
      addLocalBox(1.5, 0.48, 0.15, 0, 1.15, 0.95, 0x15181c, palette.metal, v, { castShadow: false });
      combatColliders.push({ cx: x, cz: z, halfW: 1.02, halfD: 2.15, yawRad: yaw });
    } else {
      addLocalBox(1.7, 0.66, 3.8, 0, 0.45, 0, 0x4b5159, palette.metal, v);
      addLocalBox(1.54, 0.58, 1.9, 0, 1.02, -0.15, 0x3f444b, palette.metal, v);
      combatColliders.push({ cx: x, cz: z, halfW: 0.92, halfD: 1.95, yawRad: yaw });
    }

    // 4 charred rubber tires
    for (const [wx, wz] of [
      [-0.86, 1.35],
      [0.86, 1.35],
      [-0.86, -1.35],
      [0.86, -1.35],
    ]) {
      const wheel = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 10).rotateZ(Math.PI / 2), 0x1b1c1f, 0.02, registry),
        palette.road
      );
      wheel.position.set(wx, 0.34, wz);
      v.add(wheel);
    }

    apocGroup.add(v);
    queueRubbleCluster(x, z, 2.8, 6, gy);

    // Dark oil/soot scorch stain beneath the wreck
    dummy.position.set(x, gy + 0.04, z);
    dummy.rotation.set(-Math.PI / 2, yaw, 0);
    dummy.scale.set(2.9, 3.6, 1);
    dummy.updateMatrix();
    scorchMatrices.push(dummy.matrix.clone());

    if (burning) {
      queueFire(x, gy + 0.9, z, 1.75, 3.1, true);
    }
  };

  const wreckSpecs: Array<Parameters<typeof addWreckedVehicle>[0]> = [
    // Immediately framing Quezon Blvd north & south of player spawn (-68, 0)
    { x: -75.8, z: -15.5, yaw: 0.52, kind: 'truck', flipped: false, burning: true },
    { x: -60.5, z: 17.5, yaw: -0.78, kind: 'suv', flipped: true, burning: true },
    { x: -74.5, z: -42.0, yaw: 1.15, kind: 'jeepney', flipped: false, burning: true },
    { x: -61.2, z: -78.0, yaw: -0.35, kind: 'sedan', flipped: true, burning: false },
    { x: -75.0, z: 43.0, yaw: -0.42, kind: 'jeepney', flipped: false, burning: false },
    { x: -60.8, z: 86.0, yaw: 0.68, kind: 'truck', flipped: false, burning: true },
    { x: -74.5, z: 118.0, yaw: 2.1, kind: 'suv', flipped: true, burning: false },
    // Tomas Claudio St (South Plaza Artery)
    { x: -28.0, z: 53.2, yaw: 1.42, kind: 'jeepney', flipped: false, burning: true },
    { x: 18.0, z: 59.0, yaw: -1.85, kind: 'suv', flipped: true, burning: true },
    { x: 52.0, z: 53.5, yaw: 1.28, kind: 'sedan', flipped: false, burning: false },
    // Roundabout (64, 56) & East Perimeter Rd (x = 64)
    { x: 64.0, z: 44.5, yaw: 0.92, kind: 'truck', flipped: false, burning: true },
    { x: 67.2, z: -16.0, yaw: -0.25, kind: 'suv', flipped: false, burning: true },
    { x: 60.8, z: -38.0, yaw: 0.55, kind: 'sedan', flipped: true, burning: false },
    { x: 67.0, z: 26.0, yaw: 0.18, kind: 'jeepney', flipped: false, burning: false },
    // City Hall Forecourt
    { x: 79.0, z: 56.0, yaw: 1.95, kind: 'truck', flipped: false, burning: true },
    // Osmeña Dr (North Plaza Artery)
    { x: -26.0, z: -58.8, yaw: 1.38, kind: 'suv', flipped: false, burning: true },
    { x: 24.0, z: -53.4, yaw: -1.32, kind: 'jeepney', flipped: true, burning: true },
    { x: 84.0, z: -58.5, yaw: 1.65, kind: 'sedan', flipped: false, burning: false },
    // Laurel St & Quirino Dr
    { x: -12.0, z: 132.4, yaw: 1.22, kind: 'truck', flipped: false, burning: true },
    { x: 48.0, z: 137.8, yaw: -1.48, kind: 'suv', flipped: false, burning: false },
    { x: 131.5, z: 36.0, yaw: 0.35, kind: 'jeepney', flipped: false, burning: true },
  ];
  wreckSpecs.forEach(addWreckedVehicle);

  // =========================================================================
  // 5. Military Barricades, Concrete Jersey Barriers, Sandbags & Burning Barrels
  //    (Leaves wide 9-12m navigable corridors so players & hordes flow smoothly!)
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
      barrierMatrices.push(dummy.matrix.clone());

      dummy.position.set(bx, gy + 1.06, bz);
      dummy.updateMatrix();
      barrierStripeMatrices.push(dummy.matrix.clone());
    }
    combatColliders.push({
      cx,
      cz,
      halfW: (count * 2.55) * 0.5 + 0.15,
      halfD: 0.58,
      yawRad: yaw,
    });

    if (withFireBarrel) {
      const fx = cx + cosY * (count * 1.35 + 0.6);
      const fz = cz - sinY * (count * 1.35 + 0.6);
      dummy.position.set(fx, gy + 0.55, fz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      barrelMatrices.push(dummy.matrix.clone());
      queueFire(fx, gy + 1.02, fz, 0.85, 1.65, false);
    }
  };

  const barricadeSpecs: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
    // Quezon Blvd defensive shoulders (leaving center & spawn wide open!)
    [-77.2, -5.0, 0.22, 2, true],
    [-77.2, 14.0, -0.18, 2, true],
    [-58.5, -24.0, -0.35, 2, false],
    [-58.5, 34.0, 0.25, 2, true],
    [-76.5, -64.0, 0.12, 2, true],
    [-58.5, 68.0, -0.22, 2, true],
    // Tomas Claudio St flanks
    [-38.0, 52.0, 0.15, 2, true],
    [-12.0, 60.2, -0.18, 2, false],
    [28.0, 52.2, 0.2, 2, true],
    // Osmeña Dr flanks
    [-38.0, -52.2, -0.15, 2, true],
    [8.0, -60.2, 0.12, 2, true],
    [48.0, -52.2, -0.22, 2, false],
    // East Perimeter Rd & City Hall approaches
    [60.2, -26.0, Math.PI * 0.5 + 0.18, 2, true],
    [68.0, 4.0, Math.PI * 0.5 - 0.14, 2, true],
    [76.0, 44.0, Math.PI * 0.5 + 0.22, 2, true],
    [76.0, 68.0, Math.PI * 0.5 - 0.22, 2, true],
    // Laurel St & South Gym intersection
    [32.0, 131.5, 0.16, 2, true],
    [-26.0, 138.8, -0.14, 2, true],
  ];
  barricadeSpecs.forEach(([x, z, yaw, cnt, fire]) => addBarricadeCluster(x, z, yaw, cnt, fire));

  // Extra scattered rusted oil barrels & tipped drums along alleys and sidewalks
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
    barrelMatrices.push(dummy.matrix.clone());
    if (burning) {
      queueFire(bx, gy + 1.02, bz, 0.82, 1.55, false);
    }
  });

  // =========================================================================
  // 6. Monster-Overrun Infestation Hives, Bone Rib Spires, Egg Sacs & Blast Craters
  // =========================================================================
  const addMonsterHive = (hx: number, hz: number, scale = 1.0, hasCollider = false) => {
    const gy = getGroundElevation(hx, hz);

    // Pulsing necrotic corruption pool decal beneath the hive
    dummy.position.set(hx, gy + 0.055, hz);
    dummy.rotation.set(-Math.PI / 2, rand() * Math.PI * 2, 0);
    dummy.scale.set(4.8 * scale, 4.8 * scale, 1);
    dummy.updateMatrix();
    corruptionMatrices.push(dummy.matrix.clone());

    // Fleshy organic base mound pods (2-3 overlapping grotesque nodes)
    const podCount = 3;
    for (let p = 0; p < podCount; p++) {
      const pa = (p / podCount) * Math.PI * 2 + rand() * 0.7;
      const pr = (0.4 + rand() * 0.75) * scale;
      dummy.position.set(hx + Math.cos(pa) * pr, gy + 0.28 * scale, hz + Math.sin(pa) * pr);
      dummy.rotation.set((rand() - 0.5) * 0.3, pa, (rand() - 0.5) * 0.3);
      dummy.scale.set((0.9 + rand() * 0.5) * scale, (0.55 + rand() * 0.35) * scale, (0.9 + rand() * 0.5) * scale);
      dummy.updateMatrix();
      bioPodMatrices.push(dummy.matrix.clone());
    }

    // Ring of jagged curved bone spires / monster ribs bursting outward
    const spikeCount = Math.round(5 + scale * 3);
    for (let s = 0; s < spikeCount; s++) {
      const sa = (s / spikeCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const sr = (0.75 + rand() * 1.1) * scale;
      const hScale = (0.85 + rand() * 1.15) * scale;
      dummy.position.set(hx + Math.cos(sa) * sr, gy + hScale * 0.95, hz + Math.sin(sa) * sr);
      dummy.rotation.set(Math.sin(sa) * 0.42, -sa, -Math.cos(sa) * 0.42);
      dummy.scale.set(0.75 * scale, hScale, 0.75 * scale);
      dummy.updateMatrix();
      boneSpikeMatrices.push(dummy.matrix.clone());
    }

    // Glowing bioluminescent monster egg sacs nestled inside the hive
    const eggCount = Math.round(4 + scale * 2);
    for (let e = 0; e < eggCount; e++) {
      const ea = rand() * Math.PI * 2;
      const er = (0.35 + rand() * 1.25) * scale;
      const es = (0.55 + rand() * 0.55) * scale;
      dummy.position.set(hx + Math.cos(ea) * er, gy + 0.36 * es, hz + Math.sin(ea) * er);
      dummy.rotation.set((rand() - 0.5) * 0.4, ea, (rand() - 0.5) * 0.4);
      dummy.scale.set(es * 0.85, es * 1.18, es * 0.85);
      dummy.updateMatrix();
      eggSacMatrices.push(dummy.matrix.clone());
    }

    queueRubbleCluster(hx, hz, 3.2 * scale, 7, gy);

    if (hasCollider && !isNearProtectedSpot(hx, hz, 1.5)) {
      combatColliders.push({ cx: hx, cz: hz, halfW: 1.45 * scale, halfD: 1.45 * scale, yawRad: 0 });
    }
  };

  // Place 16 dramatic monster hives along street shoulders, breached walls, parks & courtyards
  const hiveSpecs: ReadonlyArray<readonly [number, number, number, boolean]> = [
    // Right along the Quezon Blvd median & sidewalk near spawn (instant "overrun" read!)
    [-68.0, -23.0, 1.1, false],
    [-82.8, 19.5, 1.05, true],
    [-53.2, -36.0, 1.15, true],
    [-53.2, 36.0, 1.0, true],
    [-83.0, -50.0, 1.2, true],
    [-83.5, 92.0, 1.15, true],
    // Tomas Claudio St & Roundabout (monster corruption taking over the roundabout!)
    [-16.0, 51.0, 1.0, false],
    [32.0, 62.0, 1.1, true],
    [64.0, 56.0, 1.55, false], // Massive infestation wrapping the Roundabout island!
    // East Perimeter Rd & City Hall Forecourt
    [57.2, 18.0, 1.15, true],
    [76.0, 28.0, 1.2, true],
    [78.0, 80.0, 1.1, true],
    // Osmeña Dr & North Sector
    [-22.0, -51.0, 1.05, false],
    [34.0, -51.0, 1.15, false],
    [66.0, -70.0, 1.2, true],
    // Pilot Elementary School Oval (massive central monster crater hive beside crashed transport!)
    [86.0, 194.0, 1.65, true],
    [86.0, 232.0, 1.35, true],
    // Pavilion & Multi-Court overrun
    [4.0, 88.0, 1.25, true],
    [-24.0, 84.0, 1.1, false],
  ];
  hiveSpecs.forEach(([hx, hz, sc, col]) => addMonsterHive(hx, hz, sc, col));

  // Road Blast Craters & Scorch Rings across key battle intersections (zero colliders — smooth combat!)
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
    // Blackened scorched blast center
    dummy.position.set(cx, gy + 0.045, cz);
    dummy.rotation.set(-Math.PI / 2, rand() * Math.PI * 2, 0);
    dummy.scale.set(rad, rad, 1);
    dummy.updateMatrix();
    scorchMatrices.push(dummy.matrix.clone());

    // Cracked raised asphalt crater rim ring
    dummy.position.set(cx, gy + 0.08, cz);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.set(rad * 0.92, rad * 0.92, 1);
    dummy.updateMatrix();
    craterRimMatrices.push(dummy.matrix.clone());

    // Ring of blasted asphalt chunks around crater edge
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + rand() * 0.4;
      const rr = rad * (0.78 + rand() * 0.35);
      const s = 0.25 + rand() * 0.38;
      dummy.position.set(cx + Math.cos(a) * rr, gy + s * 0.22, cz + Math.sin(a) * rr);
      dummy.rotation.set(rand(), rand() * Math.PI, rand());
      dummy.scale.set(s * 1.2, s * 0.45, s);
      dummy.updateMatrix();
      rubbleDarkMatrices.push(dummy.matrix.clone());
    }

    if (burning) {
      queueFire(cx + (rand() - 0.5) * 0.6, gy + 0.15, cz + (rand() - 0.5) * 0.6, 1.5, 2.6, true);
    }
  });

  // =========================================================================
  // 7. Ambient Street Debris Scatter & Charred Dead Trees Filling Bare Lots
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

  // Dead, Twisted, Charred Apocalyptic Trees filling remaining outer lawns & ruined yards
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
    // Charred leaning trunk
    dummy.position.set(tx, gy + 1.8 * sc, tz);
    dummy.rotation.set((rand() - 0.5) * 0.18, yaw, (rand() - 0.5) * 0.18);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    deadTrunkMatrices.push(dummy.matrix.clone());

    // 3 jagged leafless twisted limbs
    for (let b = 0; b < 3; b++) {
      const ba = yaw + (b * Math.PI * 2) / 3 + (rand() - 0.5) * 0.4;
      dummy.position.set(
        tx + Math.cos(ba) * 0.72 * sc,
        gy + (2.75 + b * 0.35) * sc,
        tz + Math.sin(ba) * 0.72 * sc
      );
      dummy.rotation.set(Math.sin(ba) * 0.78, -ba, -Math.cos(ba) * 0.78);
      dummy.scale.set(sc * 0.85, sc * (0.75 + b * 0.15), sc * 0.85);
      dummy.updateMatrix();
      deadBranchMatrices.push(dummy.matrix.clone());
    }
    combatColliders.push({ cx: tx, cz: tz, halfW: 0.48 * sc, halfD: 0.48 * sc, yawRad: 0 });
  });

  // =========================================================================
  // 8. Flush All Batched Instanced Meshes (Minimal Draw Calls, 60-120 FPS!)
  // =========================================================================
  const flushInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    mats: THREE.Matrix4[],
    opts?: { castShadow?: boolean; receiveShadow?: boolean; renderOrder?: number; name?: string }
  ): THREE.InstancedMesh | null => {
    if (mats.length === 0) return null;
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
    apocGroup.add(inst);
    return inst;
  };

  // Concrete & Brick Rubble
  const rubbleDarkGeo = colorizeGeometry(new THREE.DodecahedronGeometry(0.65, 0), 0x4b4e54, 0.055, registry);
  const rubbleBrickGeo = colorizeGeometry(new THREE.BoxGeometry(0.72, 0.38, 0.48), 0x7b4535, 0.05, registry);
  flushInst(rubbleDarkGeo, palette.stone, rubbleDarkMatrices, { castShadow: true });
  flushInst(rubbleBrickGeo, palette.roof, rubbleBrickMatrices, { castShadow: true });

  // Bent Steel Rebar & Splintered Charred Timber Planks
  const rebarGeo = colorizeGeometry(new THREE.CylinderGeometry(0.035, 0.04, 1.9, 5), 0x5c3728, 0.03, registry);
  const plankGeo = colorizeGeometry(new THREE.BoxGeometry(2.1, 0.09, 0.34), 0x3b281c, 0.04, registry);
  flushInst(rebarGeo, palette.metal, rebarMatrices);
  flushInst(plankGeo, palette.wood, plankMatrices);

  // Rusted Oil Barrels
  const barrelGeo = colorizeGeometry(new THREE.CylinderGeometry(0.38, 0.4, 1.08, 12), 0x6b3a2b, 0.045, registry);
  flushInst(barrelGeo, palette.metal, barrelMatrices, { castShadow: true });

  // Concrete Jersey Barriers + Hazard Stripes + Sandbags
  const barrierGeo = colorizeGeometry(new THREE.BoxGeometry(2.35, 1.05, 0.72), 0x676b70, 0.035, registry);
  const barrierStripeGeo = colorizeGeometry(new THREE.BoxGeometry(2.38, 0.18, 0.76), 0xd49626, 0.02, registry);
  const sandbagGeo = colorizeGeometry(
    new THREE.CapsuleGeometry(0.24, 0.56, 5, 8).rotateZ(Math.PI / 2),
    0x7c7056,
    0.04,
    registry
  );
  flushInst(barrierGeo, palette.stone, barrierMatrices, { castShadow: true });
  flushInst(barrierStripeGeo, hazardMat, barrierStripeMatrices);
  flushInst(sandbagGeo, palette.cloth, sandbagMatrices, { castShadow: true });

  // Monster Infestation: Bone Rib Spires, Organic Base Pods, Glowing Egg Sacs
  const boneSpikeGeo = colorizeGeometry(new THREE.ConeGeometry(0.28, 2.25, 7), 0xd2c4ab, 0.05, registry);
  const bioPodGeo = colorizeGeometry(new THREE.DodecahedronGeometry(0.88, 1), 0x451a2e, 0.05, registry);
  const eggSacGeo = colorizeGeometry(new THREE.SphereGeometry(0.46, 10, 8), 0xc73659, 0.04, registry);
  flushInst(boneSpikeGeo, palette.zombieBone, boneSpikeMatrices, { castShadow: true });
  flushInst(bioPodGeo, bioFleshMat, bioPodMatrices, { castShadow: true });
  flushInst(eggSacGeo, eggGlowMat, eggSacMatrices, { castShadow: false });

  // Scorch Marks & Raised Crater Rims
  const scorchGeo = colorizeGeometry(new THREE.CircleGeometry(1.0, 20), 0x1a1719, 0.03, registry);
  const craterRimGeo = colorizeGeometry(new THREE.RingGeometry(0.72, 1.08, 20), 0x474548, 0.04, registry);
  flushInst(scorchGeo, scorchDecalMat, scorchMatrices, { castShadow: false, receiveShadow: true });
  flushInst(craterRimGeo, scorchDecalMat, craterRimMatrices, { castShadow: false, receiveShadow: true });

  // Charred Dead Trees
  const deadTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.16, 0.42, 3.8, 8), 0x2a221f, 0.04, registry);
  const deadBranchGeo = colorizeGeometry(new THREE.CylinderGeometry(0.05, 0.14, 2.1, 6), 0x261f1c, 0.04, registry);
  flushInst(deadTrunkGeo, palette.wood, deadTrunkMatrices, { castShadow: true });
  flushInst(deadBranchGeo, palette.wood, deadBranchMatrices, { castShadow: true });

  // Pulsing Monster Corruption Ground Pools
  const corruptionShaderMat = registry.trackMat(createCorruptionPoolShaderMaterial());
  const corruptionPlaneGeo = registry.trackGeo(new THREE.PlaneGeometry(2.0, 2.0));
  flushInst(corruptionPlaneGeo, corruptionShaderMat, corruptionMatrices, {
    castShadow: false,
    receiveShadow: false,
    renderOrder: 1,
    name: 'combat_corruption_pools',
  });

  // GPU-Animated Apocalyptic Fire & Billowing Smoke Plumes
  const fireShaderMat = registry.trackMat(createApocalypticFireShaderMaterial());
  const smokeShaderMat = registry.trackMat(createApocalypticSmokeShaderMaterial());
  const cardGeo = registry.trackGeo(new THREE.PlaneGeometry(1.0, 1.0));
  flushInst(cardGeo, fireShaderMat, fireMatrices, {
    castShadow: false,
    receiveShadow: false,
    renderOrder: 3,
    name: 'combat_apoc_fires',
  });
  flushInst(cardGeo, smokeShaderMat, smokeMatrices, {
    castShadow: false,
    receiveShadow: false,
    renderOrder: 4,
    name: 'combat_apoc_smoke',
  });

  // =========================================================================
  // 9. Flickering Warm Firelight PointLights along Primary Combat Corridors
  // =========================================================================
  const fireLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
  const fireLightSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-75.5, 3.2, -15.5, 0xff6b26, 2.6], // Burning truck north of spawn
    [-60.5, 3.0, 17.5, 0xff7b2e, 2.5],  // Burning flipped SUV south of spawn
    [-28.0, 3.1, 53.2, 0xff621e, 2.3],  // Tomas Claudio burning jeepney
    [18.0, 3.0, 59.0, 0xff7029, 2.3],   // Tomas Claudio east burning wreck
    [64.0, 3.6, 46.0, 0xff6520, 2.5],   // Roundabout burning truck
    [79.0, 3.4, 56.0, 0xff6b26, 2.4],   // City Hall forecourt fire
    [20.0, 3.4, -55.0, 0xff6d28, 2.2],  // Osmeña Dr burning wreck
    [86.0, 4.2, 214.0, 0xff5e1c, 2.8],  // Pilot Oval crashed transport blaze
  ];
  fireLightSpecs.forEach(([lx, ly, lz, hex, intensity], idx) => {
    const fl = new THREE.PointLight(hex, intensity, 26, 1.65);
    fl.position.set(lx, ly, lz);
    apocGroup.add(fl);
    fireLights.push({ light: fl, baseIntensity: intensity, phase: idx * 1.93 });
  });

  return {
    dynamicObjects,
    update(elapsed: number) {
      fireShaderMat.uniforms.uTime.value = elapsed;
      smokeShaderMat.uniforms.uTime.value = elapsed;
      corruptionShaderMat.uniforms.uTime.value = elapsed;

      // Subtle organic firelight flicker (zero allocations)
      for (let i = 0; i < fireLights.length; i++) {
        const entry = fireLights[i];
        const flick =
          1.0 +
          Math.sin(elapsed * 7.8 + entry.phase) * 0.14 +
          Math.cos(elapsed * 13.4 + entry.phase * 1.7) * 0.08;
        entry.light.intensity = entry.baseIntensity * flick;
      }
    },
  };
}
