import * as THREE from 'three';
import {
  COMBAT_RETURN_PORTAL,
  KIDAPAWAN_ROADS,
  OrientedCollider,
  PARK_EXIT_PORTAL,
  PlayZone,
} from './constants';
import {
  applyAtmosphereGrading,
  colorizeGeometry,
  MaterialPalette,
  ResourceRegistry,
  scaleGeometryUVs,
} from './materials';
import {
  createApocalypseAshShaderMaterial,
  createFairyMistShaderMaterial,
  createFireflyShaderMaterial,
  createFountainMistShaderMaterial,
  createFountainRippleShaderMaterial,
  createFountainStreamShaderMaterial,
  createPlazaAuraShaderMaterial,
  createPortalFieldShaderMaterial,
  createWaterShaderMaterial,
} from './shaders';
import { buildKidapawanPlazaLandmarks } from './plazaLandmarks';
import { buildCombatZoneApocalypse } from './combatApocalypse';
import { wasmKernels } from './wasmKernels';

export interface WorldBuildResult {
  colliders: OrientedCollider[];
  lobbyColliders: OrientedCollider[];
  combatColliders: OrientedCollider[];
  lods: THREE.LOD[];
  fountainDrops: THREE.InstancedMesh;
  setActiveZone: (zone: PlayZone) => void;
  setFountainVisualTier: (tier: number) => void;
  triggerFountainPulse: (colorHex?: number) => void;
  setReturnPortalActive: (active: boolean) => void;
  setBeaconPositions: (bountyPos: [number, number] | null, eventPos: [number, number] | null) => void;
  setPixelRatio: (dpr: number) => void;
  updateWorld: (elapsed: number, dt?: number) => void;
}

function makeSolarTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1d477a';
  ctx.fillRect(0, 0, 128, 128);
  const g = ctx.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, 'rgba(125, 211, 252, 0.32)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  for (let j = 0; j <= 128; j += 32) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(128, j);
    ctx.stroke();
  }
  const tex = registry.trackTex(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCourtTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Warm sunlit clay-terracotta & cream storybook sports court (matching reference bottom-left)
  ctx.fillStyle = '#d4b89a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#be9674';
  ctx.fillRect(16, 16, 224, 224);
  ctx.fillStyle = '#c8a17e';
  ctx.fillRect(28, 28, 200, 200);
  ctx.strokeStyle = '#fbf4e6';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 208, 208);
  ctx.beginPath();
  ctx.moveTo(24, 128);
  ctx.lineTo(232, 128);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 128, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#b48765';
  ctx.fillRect(98, 24, 60, 48);
  ctx.strokeRect(98, 24, 60, 48);
  ctx.fillRect(98, 184, 60, 48);
  ctx.strokeRect(98, 184, 60, 48);
  ctx.beginPath();
  ctx.arc(128, 24, 66, 0.12 * Math.PI, 0.88 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 232, 66, 1.12 * Math.PI, 1.88 * Math.PI);
  ctx.stroke();
  const tex = registry.trackTex(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildKidapawanWorld(
  scene: THREE.Scene,
  palette: MaterialPalette,
  registry: ResourceRegistry
): WorldBuildResult {
  const lobbyColliders: OrientedCollider[] = [];
  const combatColliders: OrientedCollider[] = [];
  const colliders = combatColliders;
  const lods: THREE.LOD[] = [];
  const worldGroup = new THREE.Group();
  const parkGroup = new THREE.Group();
  const combatGroup = new THREE.Group();
  const pvpArenaGroup = new THREE.Group();
  pvpArenaGroup.visible = false;
  worldGroup.add(parkGroup);
  worldGroup.add(combatGroup);
  worldGroup.add(pvpArenaGroup);
  scene.add(worldGroup);

  const dummy = new THREE.Object3D();

  // Deterministic PRNG so procedural blocks & gardens stay identical across runs
  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Shared textured painterly architectural materials (smooth shaded, zero low-poly facets)
  const solarMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: makeSolarTexture(registry),
        roughness: 0.34,
        metalness: 0.36,
        flatShading: false,
      })
    ),
    palette.atmosphereUniforms
  );
  solarMat.name = 'solar_panel';

  const courtMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: makeCourtTexture(registry),
        roughness: 0.84,
        metalness: 0.02,
        flatShading: false,
      })
    ),
    palette.atmosphereUniforms
  );

  const pavingMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: palette.textures.terracottaPath,
        roughness: 0.86,
        metalness: 0.02,
        flatShading: false,
      })
    ),
    palette.atmosphereUniforms,
    { worldPaintScale: 0.075, sunBounce: 0.055 }
  );
  pavingMat.name = 'terracotta_walk';

  const plazaPavingMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: palette.textures.courtyardTile,
        roughness: 0.82,
        metalness: 0.02,
        flatShading: false,
      })
    ),
    palette.atmosphereUniforms,
    { worldPaintScale: 0.065, sunBounce: 0.055 }
  );
  plazaPavingMat.name = 'plaza_paving';

  const terracottaWalkMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: palette.textures.terracottaPath,
        roughness: 0.84,
        metalness: 0.02,
        flatShading: false,
      })
    ),
    palette.atmosphereUniforms,
    { worldPaintScale: 0.08, sunBounce: 0.06 }
  );
  terracottaWalkMat.name = 'terracotta_walk';

  // Unit hip roof with smooth scalloped shingle UVs & warm painterly vertex gradient
  const unitPyramidGeoCache = new Map<number, THREE.BufferGeometry>();
  const getPyramidGeo = (hex: number): THREE.BufferGeometry => {
    let g = unitPyramidGeoCache.get(hex);
    if (!g) {
      const raw = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 2);
      raw.rotateY(Math.PI / 4);
      scaleGeometryUVs(raw, 2.2, 1.6);
      g = colorizeGeometry(raw, hex, 0.045, registry);
      unitPyramidGeoCache.set(hex, g);
    }
    return g;
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    cx: number,
    y: number,
    cz: number,
    color: number,
    mat: THREE.Material = palette.matte,
    opts?: {
      rx?: number;
      yawRad?: number;
      rz?: number;
      collider?: boolean;
      colliderTarget?: 'lobby' | 'combat' | 'both';
      castShadow?: boolean;
      receiveShadow?: boolean;
      jitter?: number;
      parent?: THREE.Object3D;
    }
  ): THREE.Mesh => {
    const rawBox = new THREE.BoxGeometry(w, h, d);
    // Keep hand-painted texture scale crisp on large floors, walls, roads & roofs
    const maxSpan = Math.max(w, h, d);
    if (maxSpan > 6) {
      const tileScale = Math.max(1, Math.min(36, Math.round(maxSpan / 7)));
      scaleGeometryUVs(rawBox, tileScale, tileScale);
    }
    const geo = colorizeGeometry(rawBox, color, opts?.jitter ?? 0.035, registry);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, y, cz);
    if (opts?.rx) mesh.rotation.x = opts.rx;
    if (opts?.yawRad) mesh.rotation.y = opts.yawRad;
    if (opts?.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts?.castShadow ?? false;
    mesh.receiveShadow = opts?.receiveShadow ?? true;
    (opts?.parent ?? combatGroup).add(mesh);
    if (opts?.collider) {
      const boxCol: OrientedCollider = {
        cx,
        cz,
        halfW: w / 2,
        halfD: d / 2,
        yawRad: opts?.yawRad ?? 0,
      };
      const target = opts?.colliderTarget ?? (opts?.parent === parkGroup ? 'lobby' : 'combat');
      if (target === 'lobby' || target === 'both') lobbyColliders.push(boxCol);
      if (target === 'combat' || target === 'both') combatColliders.push(boxCol);
    }
    return mesh;
  };

  // =========================================================================
  // 1. Expanded Sunlit Storybook Meadow Valley Floor
  // =========================================================================
  addBox(1200, 2.0, 1200, 10, -1.1, 40, 0x67ad48, palette.grass, {
    receiveShadow: true,
    jitter: 0.025,
    parent: worldGroup,
  });
  addBox(440, 0.28, 600, 8, -0.02, 45, 0x7ac14f, palette.grass, {
    receiveShadow: true,
    jitter: 0.03,
    parent: worldGroup,
  });

  // =========================================================================
  // 2. Distant Mount Apo Soft Painterly Highland Hills (Smooth Rounded Silhouettes)
  // =========================================================================
  const mountainGroup = new THREE.Group();
  const peaks: Array<[number, number, number, number, number]> = [
    [360, -260, 150, 112, 0x7cb59a],
    [410, -80, 175, 134, 0x6ea892],
    [410, 140, 165, 106, 0x79b29a],
    [390, 340, 160, 92, 0x72ab95],
    [200, -400, 155, 86, 0x85bba4],
    [-70, -410, 145, 70, 0x7cb29e],
  ];
  peaks.forEach(([mx, mz, rad, ph, col], idx) => {
    const body = new THREE.Mesh(
      colorizeGeometry(new THREE.SphereGeometry(rad, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), col, 0.05, registry),
      palette.grass
    );
    body.position.set(mx, -8, mz);
    body.rotation.y = idx * 0.9;
    body.scale.set(1.25, ph / rad, 0.96);
    mountainGroup.add(body);

    if (ph >= 100) {
      const cap = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(rad * 0.56, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), 0xb8ddd2, 0.03, registry),
        palette.stone
      );
      cap.position.set(mx, ph * 0.58 - 8, mz);
      cap.rotation.y = idx * 0.9;
      cap.scale.set(1.15, (ph * 0.45) / (rad * 0.56), 0.92);
      mountainGroup.add(cap);
    }
  });
  worldGroup.add(mountainGroup);

  // =========================================================================
  // 3. Expanded Arterial Road Network, Medians, Planters & Roundabout
  // =========================================================================
  const dashMatrices: THREE.Matrix4[] = [];
  const crosswalkMatrices: THREE.Matrix4[] = [];

  // Dark cracked scorched apocalyptic asphalt & weathered concrete sidewalks/curbs
  for (const road of KIDAPAWAN_ROADS) {
    const isHwy = road.id === 'quezon_blvd';
    const roadCol = isHwy ? 0x3b4046 : 0x454a50;
    const [x1, z1] = road.points[0];
    const [x2, z2] = road.points[1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;

    addBox(road.carriagewayWidth, 0.18, len + 2, mx, 0.06, mz, roadCol, palette.road, {
      yawRad: yaw,
      receiveShadow: true,
      jitter: 0.028,
    });

    const ux = dx / (len || 1);
    const uz = dz / (len || 1);

    if (isHwy) {
      // Cracked soot-stained concrete sidewalks flanking M. L. Quezon Blvd
      addBox(2.8, 0.28, len + 2, -54, 0.14, mz, 0x7a756c, palette.stone, { receiveShadow: true, jitter: 0.035 });
      addBox(2.8, 0.28, len + 2, -82, 0.14, mz, 0x7a756c, palette.stone, { receiveShadow: true, jitter: 0.035 });

      for (let z = -220; z <= 308; z += 9.0) {
        for (const lx of [-74.5, -61.5]) {
          dummy.position.set(lx, 0.16, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dashMatrices.push(dummy.matrix.clone());
        }
      }
    } else {
      // Weathered concrete curbs along ruined streets
      if (Math.abs(dz) < 1) {
        addBox(len + 2, 0.24, 0.6, mx, 0.12, mz - road.carriagewayWidth / 2 - 0.3, 0x78736a, palette.stone, {
          receiveShadow: true,
        });
        addBox(len + 2, 0.24, 0.6, mx, 0.12, mz + road.carriagewayWidth / 2 + 0.3, 0x78736a, palette.stone, {
          receiveShadow: true,
        });
      } else if (Math.abs(dx) < 1) {
        addBox(0.6, 0.24, len + 2, mx - road.carriagewayWidth / 2 - 0.3, 0.12, mz, 0x78736a, palette.stone, {
          receiveShadow: true,
        });
        addBox(0.6, 0.24, len + 2, mx + road.carriagewayWidth / 2 + 0.3, 0.12, mz, 0x78736a, palette.stone, {
          receiveShadow: true,
        });
      }

      for (let d = 6; d < len - 6; d += 8.5) {
        const lx = x1 + ux * d;
        const lz = z1 + uz * d;
        if (road.id === 'tomas_claudio_st' && lx >= -49 && lx <= 50) continue;
        dummy.position.set(lx, 0.16, lz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashMatrices.push(dummy.matrix.clone());
      }
    }
  }

  // Quezon Blvd Divided Median Segments (aligned with crosswalk aperture at z = 0 spawn pad)
  const medianSegments: ReadonlyArray<readonly [number, number]> = [
    [-222, -184],
    [-166, -65],
    [-47, -5.5],
    [5.5, 47],
    [66, 126],
    [144, 256],
    [274, 310],
  ];
  medianSegments.forEach(([z0, z1]) => {
    const segLen = z1 - z0;
    const cz = (z0 + z1) / 2;
    addBox(3.6, 0.34, segLen, -68, 0.19, cz, 0x6f6a62, palette.stone, { castShadow: true, jitter: 0.03 });
    addBox(2.6, 0.4, segLen - 1, -68, 0.23, cz, 0x455436, palette.grass, { jitter: 0.045 });
  });

  // Crosswalks across Quezon Blvd, Tomas Claudio St, Osmeña Dr & Laurel St
  const pushCrosswalk = (cx: number, cz: number, width: number, alongX: boolean) => {
    for (let s = -width / 2 + 0.9; s <= width / 2 - 0.9; s += 1.75) {
      dummy.position.set(alongX ? cx + s : cx, 0.165, alongX ? cz : cz + s);
      dummy.rotation.set(0, alongX ? 0 : Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crosswalkMatrices.push(dummy.matrix.clone());
    }
  };
  pushCrosswalk(-61.5, 0, 9.5, false);
  pushCrosswalk(-74.5, 0, 9.5, false);
  pushCrosswalk(-61.5, -50, 8.5, true);
  pushCrosswalk(-74.5, -50, 8.5, true);
  pushCrosswalk(-61.5, 50, 8.5, true);
  pushCrosswalk(-74.5, 50, 8.5, true);
  pushCrosswalk(-61.5, 130, 8.5, true);
  pushCrosswalk(-74.5, 130, 8.5, true);
  pushCrosswalk(0, 56, 7.0, true);
  pushCrosswalk(36, 56, 5.5, true);
  pushCrosswalk(0, -56, 7.0, true);
  pushCrosswalk(0, 135, 7.0, true);
  pushCrosswalk(66, 135, 6.5, true);

  if (dashMatrices.length > 0) {
    const dashGeo = colorizeGeometry(new THREE.BoxGeometry(0.32, 0.04, 3.4), 0x8f9499, 0.02, registry);
    const dashInst = new THREE.InstancedMesh(dashGeo, palette.roadMarking, dashMatrices.length);
    dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    combatGroup.add(dashInst);
  }

  if (crosswalkMatrices.length > 0) {
    const cwGeo = colorizeGeometry(new THREE.BoxGeometry(0.82, 0.04, 3.6), 0x91959a, 0.02, registry);
    const cwInst = new THREE.InstancedMesh(cwGeo, palette.roadMarking, crosswalkMatrices.length);
    crosswalkMatrices.forEach((m, i) => cwInst.setMatrixAt(i, m));
    cwInst.instanceMatrix.needsUpdate = true;
    cwInst.computeBoundingSphere();
    combatGroup.add(cwInst);
  }

  // Tomas Claudio St Weathered Hedge Planters, Bent Flagpoles & Damaged Dusk Lamps + Scorched Monument
  const tcPlanterXs: number[] = [];
  for (let tx = -44; tx <= 46; tx += 7.5) {
    if (Math.abs(tx) < 3.5 || Math.abs(tx - 36) < 3.2) continue;
    tcPlanterXs.push(tx);
  }
  const planterCurbGeo = colorizeGeometry(new THREE.BoxGeometry(4.2, 0.44, 2.2), 0x6f685f, 0.035, registry);
  // Overgrown withered olive-brown shrubs
  const planterHedgeGeo = colorizeGeometry(
    new THREE.CapsuleGeometry(0.62, 2.4, 8, 16).rotateZ(Math.PI / 2),
    0x3b4d2f,
    0.055,
    registry
  );
  const pCurbs = new THREE.InstancedMesh(planterCurbGeo, palette.stone, tcPlanterXs.length);
  const pHedges = new THREE.InstancedMesh(planterHedgeGeo, palette.foliage, tcPlanterXs.length);

  const combatLampMatrices: THREE.Matrix4[] = [];
  const combatLampHeadMatrices: THREE.Matrix4[] = [];
  const parkLampMatrices: THREE.Matrix4[] = [];
  const parkLampHeadMatrices: THREE.Matrix4[] = [];
  const flagPoleMatrices: THREE.Matrix4[] = [];
  const flagBannerMatrices: THREE.Matrix4[] = [];

  tcPlanterXs.forEach((tx, idx) => {
    dummy.position.set(tx, 0.26, 56);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    pCurbs.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 0.68, 56);
    dummy.updateMatrix();
    pHedges.setMatrixAt(idx, dummy.matrix);

    if (idx % 2 === 0) {
      const lean = (idx % 3 === 0 ? 0.24 : -0.14);
      dummy.position.set(tx, 2.65, 56);
      dummy.rotation.set(lean * 0.5, 0, lean);
      dummy.updateMatrix();
      flagPoleMatrices.push(dummy.matrix.clone());

      dummy.position.set(tx + 0.48 - lean * 1.4, 4.45, 56);
      dummy.rotation.set(lean * 0.5, 0.28, lean);
      dummy.updateMatrix();
      flagBannerMatrices.push(dummy.matrix.clone());
    } else {
      const broken = idx % 3 === 1;
      dummy.position.set(tx, broken ? 2.4 : 2.95, 56);
      dummy.rotation.set(broken ? 0.34 : 0.06, idx * 0.6, broken ? -0.26 : 0);
      dummy.updateMatrix();
      combatLampMatrices.push(dummy.matrix.clone());

      if (!broken) {
        dummy.position.set(tx, 5.5, 56);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        combatLampHeadMatrices.push(dummy.matrix.clone());
      }
    }
  });
  pCurbs.instanceMatrix.needsUpdate = true;
  pHedges.instanceMatrix.needsUpdate = true;
  pCurbs.computeBoundingSphere();
  pHedges.computeBoundingSphere();
  combatGroup.add(pCurbs, pHedges);

  // Tomas Claudio West Cracked Marker Monument (-48, y, 56)
  addBox(1.5, 2.0, 1.4, -48, 1.15, 56, 0x6f6a63, palette.stone, { castShadow: true, collider: true, rz: 0.08 });

  // Ruined Overrun Roundabout at (64, 0, 56) — Cracked Asphalt, Scorched Turf & Snapped Leaning Spire
  const rbAsphalt = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(12.2, 12.4, 0.2, 36), 0x3b4046, 0.025, registry),
    palette.road
  );
  rbAsphalt.position.set(64, 0.07, 56);
  rbAsphalt.receiveShadow = true;
  combatGroup.add(rbAsphalt);

  const rbCurb = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.2, 6.6, 0.48, 36), 0x66625c, 0.03, registry),
    palette.stone
  );
  rbCurb.position.set(64, 0.24, 56);
  rbCurb.castShadow = true;
  rbCurb.receiveShadow = true;
  combatGroup.add(rbCurb);

  const rbTurf = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(5.2, 5.4, 0.58, 36), 0x3b4730, 0.045, registry),
    palette.grass
  );
  rbTurf.position.set(64, 0.3, 56);
  rbTurf.receiveShadow = true;
  combatGroup.add(rbTurf);

  const rbPedestal = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.15, 1.55, 1.6, 20), 0x625d56, 0.035, registry),
    palette.stone
  );
  rbPedestal.position.set(64, 1.25, 56);
  rbPedestal.castShadow = true;
  combatGroup.add(rbPedestal);

  // Bent, half-snapped rusted roundabout spire (orb shattered!)
  const rbSpire = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.11, 0.18, 5.4, 14), 0x3c3f42, 0.03, registry),
    palette.metal
  );
  rbSpire.position.set(64.5, 4.1, 56.2);
  rbSpire.rotation.set(0.18, 0, -0.32);
  rbSpire.castShadow = true;
  combatGroup.add(rbSpire);
  combatColliders.push({ cx: 64, cz: 56, halfW: 5.8, halfD: 5.8, yawRad: 0 });

  // =========================================================================
  // 4. Kidapawan City Plaza Safe Zone & 5-Step 360° Fountain Complex
  // =========================================================================
  const plazaGroup = new THREE.Group();
  parkGroup.add(plazaGroup);

  // Main Plaza Sunlit Meadow Lawn Terrace (x: [-52, 56], z: [-49.5, 49.5])
  addBox(108, 0.48, 99, 2, 0.24, 0, 0x82ca52, palette.grass, {
    receiveShadow: true,
    jitter: 0.03,
    parent: plazaGroup,
  });

  // Perimeter Terracotta Flagstone Sidewalks (matching cozy storybook village walkways)
  const makeTiledSlab = (w: number, h: number, d: number, su: number, sv: number, mat: THREE.Material) => {
    const geo = registry.trackGeo(new THREE.BoxGeometry(w, h, d));
    scaleGeometryUVs(geo, su, sv);
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    return m;
  };
  const pTop = makeTiledSlab(108, 0.52, 4.5, 18, 1.2, terracottaWalkMat);
  pTop.position.set(2, 0.26, -47.2);
  const pBot = makeTiledSlab(108, 0.52, 4.5, 18, 1.2, terracottaWalkMat);
  pBot.position.set(2, 0.26, 47.2);
  const pRight = makeTiledSlab(4.5, 0.52, 99, 1.2, 16, terracottaWalkMat);
  pRight.position.set(53.8, 0.26, 0);
  const pLeft = makeTiledSlab(5.0, 0.52, 99, 1.3, 16, terracottaWalkMat);
  pLeft.position.set(-49.6, 0.26, 0);
  plazaGroup.add(pTop, pBot, pRight, pLeft);

  // Four Cardinal Terracotta Walkways radiating from central fountain terrace
  const wWest = makeTiledSlab(34, 0.56, 15.2, 6, 2.8, terracottaWalkMat);
  wWest.position.set(-34, 0.28, 0);
  const wEast = makeTiledSlab(34, 0.56, 8.2, 6, 1.6, terracottaWalkMat);
  wEast.position.set(36, 0.28, 0);
  const wNorth = makeTiledSlab(8.2, 0.56, 34, 1.6, 5.5, terracottaWalkMat);
  wNorth.position.set(0, 0.28, -32);
  const wSouth = makeTiledSlab(8.2, 0.56, 34, 1.6, 5.5, terracottaWalkMat);
  wSouth.position.set(0, 0.28, 32);
  plazaGroup.add(wWest, wEast, wNorth, wSouth);

  // Grounded Cream-Sandstone Border Curbs flanking cardinal walkways & perimeter sidewalk edges
  const curbSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    // West walkway (-47.1..-25.2, z = ±7.82)
    [22.0, 0.44, -36.1, -7.82, 0.62],
    [22.0, 0.44, -36.1, 7.82, 0.62],
    // East walkway (25.2..51.5, z = ±4.32)
    [26.4, 0.44, 38.35, -4.32, 0.62],
    [26.4, 0.44, 38.35, 4.32, 0.62],
    // North walkway (x = ±4.32, z = -45.0..-25.2)
    [0.44, 19.8, -4.32, -35.1, 0.62],
    [0.44, 19.8, 4.32, -35.1, 0.62],
    // South walkway (x = ±4.32, z = 25.2..45.0)
    [0.44, 19.8, -4.32, 35.1, 0.62],
    [0.44, 19.8, 4.32, 35.1, 0.62],
    // Inner perimeter lawn edge curbs framing all 4 grass quadrants
    [43.0, 0.42, -25.8, -44.85, 0.58],
    [47.2, 0.42, 27.9, -44.85, 0.58],
    [43.0, 0.42, -25.8, 44.85, 0.58],
    [47.2, 0.42, 27.9, 44.85, 0.58],
    [0.42, 37.2, -46.95, -26.3, 0.58],
    [0.42, 37.2, -46.95, 26.3, 0.58],
    [0.42, 40.6, 51.45, -24.6, 0.58],
    [0.42, 40.6, 51.45, 24.6, 0.58],
  ];
  curbSpecs.forEach(([cw, cd, cx, cz, ch]) => {
    addBox(cw, ch, cd, cx, ch * 0.5, cz, 0xebd9bc, palette.stone, {
      castShadow: true,
      receiveShadow: true,
      parent: plazaGroup,
    });
  });

  // Recessed Sandstone Threshold Strips where cardinal walks meet perimeter sidewalks
  const thresholdSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [1.6, 15.2, -46.8, 0],
    [1.6, 8.2, 51.2, 0],
    [8.2, 1.6, 0, -44.8],
    [8.2, 1.6, 0, 44.8],
  ];
  thresholdSpecs.forEach(([tw, td, tx, tz]) => {
    const strip = new THREE.Mesh(
      scaleGeometryUVs(colorizeGeometry(new THREE.BoxGeometry(tw, 0.58, td), 0xf0e1c8, 0.02, registry), 2, 2),
      plazaPavingMat
    );
    strip.name = 'plaza_tile';
    strip.position.set(tx, 0.29, tz);
    strip.receiveShadow = true;
    plazaGroup.add(strip);
  });

  // Complete 360° Smooth Concentric 4-Step Warm Sandstone Terrace Ring stepping up to 1.32m Deck
  const stepSpecs: ReadonlyArray<{ r: number; h: number; col: number }> = [
    { r: 25.8, h: 0.62, col: 0xe3cca8 },
    { r: 24.4, h: 0.80, col: 0xe9d4b4 },
    { r: 23.0, h: 0.98, col: 0xefddc0 },
    { r: 21.6, h: 1.16, col: 0xf4e5cc },
  ];
  stepSpecs.forEach((st) => {
    const cyl = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(st.r, st.r + 0.14, st.h, 64), st.col, 0.02, registry),
      palette.stone
    );
    cyl.name = 'stair_step';
    cyl.position.set(0, st.h / 2, 0);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    plazaGroup.add(cyl);
  });

  // Top 1.32m Cream-Sandstone Circular Fountain Courtyard Deck (64 segments matching reference)
  const starDeckGeo = registry.trackGeo(new THREE.CylinderGeometry(20.2, 20.2, 1.32, 64));
  scaleGeometryUVs(starDeckGeo, 7, 7);
  const starDeck = new THREE.Mesh(starDeckGeo, plazaPavingMat);
  starDeck.name = 'plaza_tile';
  starDeck.position.set(0, 0.66, 0);
  starDeck.receiveShadow = true;
  plazaGroup.add(starDeck);

  // Flush Terracotta Oval Medallions (8) + Sandstone Trim Collars + Radial Divider Ribs + Outer Curb Ring
  const ovalBorderGeo = colorizeGeometry(new THREE.CircleGeometry(1.0, 24).rotateX(-Math.PI / 2), 0xe6d4b7, 0.015, registry);
  const ovalInlayGeo = colorizeGeometry(new THREE.CircleGeometry(1.0, 24).rotateX(-Math.PI / 2), 0xc5855f, 0.02, registry);
  const flushTrimMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: palette.textures.courtyardTile,
      roughness: 0.85,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const flushTerracottaMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: palette.textures.terracottaPath,
      roughness: 0.84,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  const ovalBorderInst = new THREE.InstancedMesh(ovalBorderGeo, flushTrimMat, 8);
  const ovalInlayInst = new THREE.InstancedMesh(ovalInlayGeo, flushTerracottaMat, 8);
  ovalBorderInst.receiveShadow = true;
  ovalInlayInst.receiveShadow = true;

  const ribGeo = colorizeGeometry(new THREE.PlaneGeometry(0.42, 9.8).rotateX(-Math.PI / 2), 0xead8ba, 0.015, registry);
  const ribInst = new THREE.InstancedMesh(ribGeo, flushTrimMat, 8);
  ribInst.receiveShadow = true;

  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const mx = Math.cos(ang) * 14.0;
    const mz = Math.sin(ang) * 14.0;

    dummy.position.set(mx, 1.324, mz);
    dummy.rotation.set(0, -ang + Math.PI / 2, 0);
    dummy.scale.set(1.18, 1, 2.55);
    dummy.updateMatrix();
    ovalBorderInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(mx, 1.327, mz);
    dummy.scale.set(1.02, 1, 2.32);
    dummy.updateMatrix();
    ovalInlayInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(Math.cos(ang) * 14.8, 1.3225, Math.sin(ang) * 14.8);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    ribInst.setMatrixAt(i, dummy.matrix);
  }
  ovalBorderInst.instanceMatrix.needsUpdate = true;
  ovalInlayInst.instanceMatrix.needsUpdate = true;
  ribInst.instanceMatrix.needsUpdate = true;
  ovalBorderInst.computeBoundingSphere();
  ovalInlayInst.computeBoundingSphere();
  ribInst.computeBoundingSphere();
  plazaGroup.add(ovalBorderInst, ovalInlayInst, ribInst);

  const outerRingTrim = new THREE.Mesh(
    colorizeGeometry(new THREE.RingGeometry(19.38, 20.15, 64).rotateX(-Math.PI / 2), 0xebdac0, 0.015, registry),
    flushTrimMat
  );
  outerRingTrim.position.y = 1.323;
  outerRingTrim.receiveShadow = true;
  plazaGroup.add(outerRingTrim);

  // 8 Single-Globe Vintage Dark-Bronze Plaza Lamps at Outer Planter Corners (r = 25.7m, y = 0.48m)
  const plazaLampAnglesDeg = [24, 66, 114, 156, 202, 242, 294, 336];
  plazaLampAnglesDeg.forEach((deg) => {
    const ang = THREE.MathUtils.degToRad(deg);
    const lx = Math.cos(ang) * 25.7;
    const lz = Math.sin(ang) * 25.7;
    dummy.position.set(lx, 0.48 + 2.0, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.86);
    dummy.updateMatrix();
    parkLampMatrices.push(dummy.matrix.clone());

    dummy.position.set(lx, 0.48 + 4.18, lz);
    dummy.scale.setScalar(0.92);
    dummy.updateMatrix();
    parkLampHeadMatrices.push(dummy.matrix.clone());
  });

  // Central 8-Pointed / 16-Wall Star Octagon Fountain at (0, 1.32, 0)
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 1.32, 0);

  const makeStarPolygonPoints = (rPoint: number, rNotch: number): THREE.Vector2[] => {
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k < 16; k++) {
      const ang = (k * Math.PI) / 8;
      const rad = k % 2 === 0 ? rPoint : rNotch;
      pts.push(new THREE.Vector2(Math.cos(ang) * rad, Math.sin(ang) * rad));
    }
    return pts;
  };
  const makeStarRingShape = (
    outerPoint: number,
    outerNotch: number,
    innerPoint?: number,
    innerNotch?: number
  ): THREE.Shape => {
    const s = new THREE.Shape(makeStarPolygonPoints(outerPoint, outerNotch));
    if (innerPoint !== undefined && innerNotch !== undefined) {
      const hole = new THREE.Path(makeStarPolygonPoints(innerPoint, innerNotch).reverse());
      s.holes.push(hole);
    }
    return s;
  };

  // Stepped Star Plinth Base
  const fRimBase = new THREE.Mesh(
    colorizeGeometry(
      new THREE.ExtrudeGeometry(makeStarRingShape(10.25, 8.60), { depth: 0.28, bevelEnabled: false }).rotateX(-Math.PI / 2),
      0xebdac0,
      0.02,
      registry
    ),
    palette.stone
  );
  fRimBase.name = 'fountain_rim';
  fRimBase.castShadow = true;
  fRimBase.receiveShadow = true;
  fountainGroup.add(fRimBase);

  // Main Sculpted 16-Wall Star Basin Exterior Wall
  const fRim = new THREE.Mesh(
    colorizeGeometry(
      new THREE.ExtrudeGeometry(makeStarRingShape(9.75, 8.18, 8.55, 7.17), {
        depth: 0.86,
        bevelEnabled: false,
      }).rotateX(-Math.PI / 2),
      0xf3e4cd,
      0.02,
      registry
    ),
    palette.stone
  );
  fRim.name = 'fountain_rim';
  fRim.position.y = 0.22;
  fRim.castShadow = true;
  fRim.receiveShadow = true;
  fountainGroup.add(fRim);

  // Beveled Sandstone Coping Lip around the 16-Wall Star Basin
  const fRimLip = new THREE.Mesh(
    colorizeGeometry(
      new THREE.ExtrudeGeometry(makeStarRingShape(10.02, 8.41, 8.42, 7.06), {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.06,
        bevelSegments: 2,
      }).rotateX(-Math.PI / 2),
      0xf8ecd9,
      0.018,
      registry
    ),
    palette.stone
  );
  fRimLip.name = 'fountain_rim';
  fRimLip.position.y = 1.06;
  fRimLip.castShadow = true;
  fRimLip.receiveShadow = true;
  fountainGroup.add(fRimLip);

  // Teal-Tiled Interior Basin Wall Liner & Turquoise Star Pool Floor
  const fInnerWallTeal = new THREE.Mesh(
    colorizeGeometry(
      new THREE.ExtrudeGeometry(makeStarRingShape(8.62, 7.23, 8.46, 7.10), {
        depth: 0.58,
        bevelEnabled: false,
      }).rotateX(-Math.PI / 2),
      0x2f9aa4,
      0.02,
      registry
    ),
    palette.stone
  );
  fInnerWallTeal.position.y = 0.44;
  fInnerWallTeal.receiveShadow = true;
  fountainGroup.add(fInnerWallTeal);

  const fInnerPool = new THREE.Mesh(
    colorizeGeometry(
      new THREE.ExtrudeGeometry(makeStarRingShape(8.60, 7.22), { depth: 0.34, bevelEnabled: false }).rotateX(-Math.PI / 2),
      0x218a94,
      0.025,
      registry
    ),
    palette.stone
  );
  fInnerPool.position.y = 0.44;
  fInnerPool.receiveShadow = true;
  fountainGroup.add(fInnerPool);

  // Smooth river pebbles visible along outer star pool rim
  const pebbleGeo = colorizeGeometry(new THREE.SphereGeometry(0.42, 10, 8), 0x7cb0a6, 0.04, registry);
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, palette.stone, 24);
  for (let p = 0; p < 24; p++) {
    const ang = (p / 24) * Math.PI * 2 + (p % 3) * 0.25;
    const rad = 5.75 + ((p * 0.85) % 1.35);
    dummy.position.set(Math.cos(ang) * rad, 0.78, Math.sin(ang) * rad);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(0.8 + (p % 3) * 0.22, 0.22, 0.7 + ((p + 1) % 3) * 0.18);
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(p, dummy.matrix);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  pebbleInst.computeBoundingSphere();
  fountainGroup.add(pebbleInst);

  const fWater = new THREE.Mesh(
    colorizeGeometry(
      new THREE.ExtrudeGeometry(makeStarRingShape(8.56, 7.18), { depth: 0.14, bevelEnabled: false }).rotateX(-Math.PI / 2),
      0x34bcc2,
      0.02,
      registry
    ),
    palette.water
  );
  fWater.position.y = 0.80;
  fountainGroup.add(fWater);

  // Subdivided 8-Point Star Water Mesh matching starPoolNormDist UV mapping (notch ratio = 0.839)
  const createStarWaterGeo = (rPoint: number, rNotch: number, radialSegs: number, thetaSegs = 64): THREE.BufferGeometry => {
    const pos: number[] = [0, 0, 0];
    const norm: number[] = [0, 1, 0];
    const uvs: number[] = [0.5, 0.5];
    const idx: number[] = [];

    const starRadiusAt = (ang: number): number => {
      const sector = Math.PI / 8;
      const aNorm = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const secIdx = Math.floor(aNorm / sector);
      const t = (aNorm - secIdx * sector) / sector;
      const a0 = secIdx * sector;
      const a1 = (secIdx + 1) * sector;
      const r0 = secIdx % 2 === 0 ? rPoint : rNotch;
      const r1 = (secIdx + 1) % 2 === 0 ? rPoint : rNotch;
      const x0 = Math.cos(a0) * r0;
      const z0 = Math.sin(a0) * r0;
      const x1 = Math.cos(a1) * r1;
      const z1 = Math.sin(a1) * r1;
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      const sx = x1 - x0;
      const sz = z1 - z0;
      const denom = dx * sz - dz * sx;
      if (Math.abs(denom) < 1e-6) return r0 + (r1 - r0) * t;
      const rayR = (x0 * sz - z0 * sx) / denom;
      return Math.max(0.1, rayR);
    };

    for (let r = 1; r <= radialSegs; r++) {
      const rn = r / radialSegs;
      for (let t = 0; t <= thetaSegs; t++) {
        const ang = (t / thetaSegs) * Math.PI * 2;
        const rad = starRadiusAt(ang) * rn;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        pos.push(x, 0, z);
        norm.push(0, 1, 0);
        uvs.push(0.5 + 0.5 * (x / rPoint), 0.5 + 0.5 * (z / rPoint));
      }
    }
    const stride = thetaSegs + 1;
    for (let t = 0; t < thetaSegs; t++) {
      idx.push(0, 1 + t + 1, 1 + t);
    }
    for (let r = 1; r < radialSegs; r++) {
      const rowA = 1 + (r - 1) * stride;
      const rowB = 1 + r * stride;
      for (let t = 0; t < thetaSegs; t++) {
        const a = rowA + t;
        const b = rowA + t + 1;
        const c = rowB + t;
        const d = rowB + t + 1;
        idx.push(a, d, c, a, b, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    return registry.trackGeo(geo);
  };

  // Subdivided concentric disc geometry so water vertex waves undulate smoothly across the basin
  const createRadialDiscGeo = (radius: number, radialSegs: number, thetaSegs: number): THREE.BufferGeometry => {
    const pos: number[] = [0, 0, 0];
    const norm: number[] = [0, 0, 1];
    const uvs: number[] = [0.5, 0.5];
    const idx: number[] = [];
    for (let r = 1; r <= radialSegs; r++) {
      const rn = r / radialSegs;
      const rad = radius * rn;
      for (let t = 0; t <= thetaSegs; t++) {
        const ang = (t / thetaSegs) * Math.PI * 2;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        pos.push(c * rad, s * rad, 0);
        norm.push(0, 0, 1);
        uvs.push(0.5 + 0.5 * rn * c, 0.5 + 0.5 * rn * s);
      }
    }
    const ringStride = thetaSegs + 1;
    for (let t = 0; t < thetaSegs; t++) {
      idx.push(0, 1 + t, 1 + t + 1);
    }
    for (let r = 1; r < radialSegs; r++) {
      const rowA = 1 + (r - 1) * ringStride;
      const rowB = 1 + r * ringStride;
      for (let t = 0; t < thetaSegs; t++) {
        const a = rowA + t;
        const b = rowA + t + 1;
        const c = rowB + t;
        const d = rowB + t + 1;
        idx.push(a, c, d, a, d, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.rotateX(-Math.PI / 2);
    return registry.trackGeo(geo);
  };

  // Radial-UV ring (u = angle 0..1, v = inner->outer 0..1) for smooth ripples & mist collars
  const createRadialRingGeo = (
    rInner: number,
    rOuter: number,
    segs: number,
    yInner = 0,
    yMid = 0,
    yOuter = 0
  ): THREE.BufferGeometry => {
    const rings = [
      { r: rInner, y: yInner, v: 0 },
      { r: (rInner + rOuter) * 0.5, y: yMid, v: 0.5 },
      { r: rOuter, y: yOuter, v: 1 },
    ];
    const pos: number[] = [];
    const norm: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j < rings.length; j++) {
      const rg = rings[j];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const ang = u * Math.PI * 2;
        pos.push(Math.cos(ang) * rg.r, rg.y, Math.sin(ang) * rg.r);
        norm.push(0, 1, 0);
        uvs.push(u, rg.v);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < rings.length - 1; j++) {
      const rowA = j * stride;
      const rowB = (j + 1) * stride;
      for (let i = 0; i < segs; i++) {
        idx.push(rowA + i, rowB + i, rowB + i + 1, rowA + i, rowB + i + 1, rowA + i + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    return registry.trackGeo(geo);
  };

  // True ballistic parabolic jet tube swept cleanly from nozzle (v=0) to pool splash entry (v=1)
  const buildParabolicJetGeo = (
    rStart: number,
    yStart: number,
    rEnd: number,
    yEnd: number,
    peakHeight: number,
    tubularSegs = 22,
    radialSegs = 10
  ): THREE.BufferGeometry => {
    const pos: number[] = [];
    const norm: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    const b1 = peakHeight * 4 - 3 * yStart - yEnd;
    const b2 = yEnd - yStart - b1;
    const pAt = (s: number): [number, number] => [
      rStart + (rEnd - rStart) * s,
      yStart + b1 * s + b2 * s * s,
    ];
    for (let i = 0; i <= tubularSegs; i++) {
      const s = i / tubularSegs;
      const [rx, py] = pAt(s);
      const eps = 0.01;
      const sA = Math.max(0, s - eps);
      const sB = Math.min(1, s + eps);
      const [rxA, pyA] = pAt(sA);
      const [rxB, pyB] = pAt(sB);
      let tx = rxB - rxA;
      let ty = pyB - pyA;
      const tLen = Math.hypot(tx, ty) || 1;
      tx /= tLen;
      ty /= tLen;
      const nx = -ty;
      const ny = tx;
      const tubeR = 0.068 + Math.sin(s * Math.PI) * 0.038 + s * 0.028;
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const phi = u * Math.PI * 2;
        const cp = Math.cos(phi);
        const sp = Math.sin(phi);
        const vx = nx * cp * tubeR;
        const vy = ny * cp * tubeR;
        const vz = sp * tubeR;
        pos.push(rx + vx, py + vy, vz);
        const nLen = Math.hypot(vx, vy, vz) || 1;
        norm.push(vx / nLen, vy / nLen, vz / nLen);
        uvs.push(u, s);
      }
    }
    const stride = radialSegs + 1;
    for (let i = 0; i < tubularSegs; i++) {
      const rowA = i * stride;
      const rowB = (i + 1) * stride;
      for (let j = 0; j < radialSegs; j++) {
        idx.push(rowA + j, rowB + j, rowB + j + 1, rowA + j, rowB + j + 1, rowA + j + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    return registry.trackGeo(geo);
  };

  // Lower Star Pool Water Surface (y = 0.96)
  const waterShaderMat = registry.trackMat(createWaterShaderMaterial(0x3a999d, 0xf2fcf9, 0.625, 0.43, 16.0));
  const fWaterSurface = new THREE.Mesh(createStarWaterGeo(8.56, 7.18, 14, 64), waterShaderMat);
  fWaterSurface.name = 'fountain_water_surface';
  fWaterSurface.position.y = 0.96;
  fWaterSurface.renderOrder = 2;
  fountainGroup.add(fWaterSurface);

  // Soft sunlit aqua-gold bounce light radiating gently from the fountain pool
  const fountainGlowLight = new THREE.PointLight(0xfff4d6, 1.15, 22, 1.6);
  fountainGlowLight.position.set(0, 4.4, 0);
  fountainGroup.add(fountainGlowLight);

  // Ring 1: Outer Circular Stepped Sandstone Wall (r = 5.35m, top y = 1.15m)
  const ring1Profile = [
    new THREE.Vector2(5.10, 0.68),
    new THREE.Vector2(5.58, 0.68),
    new THREE.Vector2(5.58, 1.08),
    new THREE.Vector2(5.64, 1.11),
    new THREE.Vector2(5.60, 1.16),
    new THREE.Vector2(5.08, 1.16),
    new THREE.Vector2(5.04, 1.11),
    new THREE.Vector2(5.10, 1.08),
    new THREE.Vector2(5.10, 0.68),
  ];
  const fPoolRingOuter = new THREE.Mesh(
    colorizeGeometry(new THREE.LatheGeometry(ring1Profile, 48), 0xf2e4cc, 0.02, registry),
    palette.stone
  );
  fPoolRingOuter.name = 'fountain_rim';
  fPoolRingOuter.castShadow = true;
  fPoolRingOuter.receiveShadow = true;
  fountainGroup.add(fPoolRingOuter);

  // Ring 2: Middle Circular Raised Sandstone Basin Wall (r = 3.65m, top y = 1.49m)
  const ring2Profile = [
    new THREE.Vector2(3.44, 0.68),
    new THREE.Vector2(3.88, 0.68),
    new THREE.Vector2(3.86, 1.41),
    new THREE.Vector2(3.92, 1.45),
    new THREE.Vector2(3.88, 1.49),
    new THREE.Vector2(3.44, 1.49),
    new THREE.Vector2(3.40, 1.45),
    new THREE.Vector2(3.46, 1.41),
    new THREE.Vector2(3.46, 0.68),
  ];
  const fMidBasinWall = new THREE.Mesh(
    colorizeGeometry(new THREE.LatheGeometry(ring2Profile, 44), 0xf6ead6, 0.02, registry),
    palette.stone
  );
  fMidBasinWall.name = 'fountain_rim';
  fMidBasinWall.castShadow = true;
  fMidBasinWall.receiveShadow = true;
  fountainGroup.add(fMidBasinWall);

  // Terraced Turquoise Water inside Ring 1 (y = 1.05) and Ring 2 (y = 1.38)
  const midWaterShaderMat = registry.trackMat(createWaterShaderMaterial(0x41a4a8, 0xf4ffff, 0.61, 0.56, 12.0));
  const fOuterMidWater = new THREE.Mesh(createRadialDiscGeo(5.16, 8, 40), midWaterShaderMat);
  fOuterMidWater.name = 'fountain_mid_water';
  fOuterMidWater.position.y = 1.05;
  fOuterMidWater.renderOrder = 2;
  fountainGroup.add(fOuterMidWater);

  const fMidWaterSurface = new THREE.Mesh(createRadialDiscGeo(3.52, 8, 36), midWaterShaderMat);
  fMidWaterSurface.name = 'fountain_mid_water';
  fMidWaterSurface.position.y = 1.38;
  fMidWaterSurface.renderOrder = 2;
  fountainGroup.add(fMidWaterSurface);

  // 16 Bronze Nozzles seated along Ring 1 (r = 5.36, y = 1.18) shooting inward arcs into Ring 2
  const nozzleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.07, 0.12, 0.24, 10), 0x9b7042, 0.02, registry);
  const nozzleInst = new THREE.InstancedMesh(nozzleGeo, palette.metal, 28);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    dummy.position.set(Math.cos(ang) * 5.36, 1.18, Math.sin(ang) * 5.36);
    dummy.rotation.set(0, -ang, 0.34);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    nozzleInst.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
    dummy.position.set(Math.cos(ang) * 3.22, 1.40, Math.sin(ang) * 3.22);
    dummy.rotation.set(0, -ang, 0.22);
    dummy.scale.setScalar(0.85);
    dummy.updateMatrix();
    nozzleInst.setMatrixAt(16 + i, dummy.matrix);
  }
  nozzleInst.instanceMatrix.needsUpdate = true;
  nozzleInst.computeBoundingSphere();
  fountainGroup.add(nozzleInst);

  // Ring 3: Central Sandstone Pedestal & Chalice Bowl
  const fPedestal = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.85, 1.25, 1.45, 24), 0xf2e2cb, 0.025, registry),
    palette.stone
  );
  fPedestal.name = 'fountain_rim';
  fPedestal.position.y = 1.42;
  fPedestal.castShadow = true;
  fPedestal.receiveShadow = true;
  fountainGroup.add(fPedestal);

  const bowlProfile = [
    new THREE.Vector2(0.82, 1.94),
    new THREE.Vector2(1.36, 2.08),
    new THREE.Vector2(1.80, 2.26),
    new THREE.Vector2(1.98, 2.43),
    new THREE.Vector2(1.94, 2.49),
    new THREE.Vector2(1.80, 2.48),
    new THREE.Vector2(1.70, 2.34),
    new THREE.Vector2(0.45, 2.30),
    new THREE.Vector2(0.38, 2.48),
    new THREE.Vector2(0.20, 2.74),
    new THREE.Vector2(0.0, 2.76),
  ];
  const fTierBowl = new THREE.Mesh(
    colorizeGeometry(new THREE.LatheGeometry(bowlProfile, 36), 0xf6ead6, 0.025, registry),
    palette.stone
  );
  fTierBowl.name = 'fountain_rim';
  fTierBowl.castShadow = true;
  fTierBowl.receiveShadow = true;
  fountainGroup.add(fTierBowl);

  const fUpperNozzle = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.14, 0.22, 0.22, 16), 0xb88b5a, 0.02, registry),
    palette.metal
  );
  fUpperNozzle.position.y = 2.74;
  fountainGroup.add(fUpperNozzle);

  // Shimmering pool inside the upper tier bowl
  const upperWaterShaderMat = registry.trackMat(createWaterShaderMaterial(0x45aab0, 0xf6ffff, 0.56, 0.18, 0.0));
  const fUpperWaterSurface = new THREE.Mesh(createRadialDiscGeo(1.76, 6, 32), upperWaterShaderMat);
  fUpperWaterSurface.name = 'fountain_upper_water';
  fUpperWaterSurface.position.y = 2.39;
  fUpperWaterSurface.renderOrder = 2;
  fountainGroup.add(fUpperWaterSurface);

  // Waterfall spillover curtain flowing smoothly over the upper bowl rim into Ring 2 pool
  const streamCurtainMat = registry.trackMat(createFountainStreamShaderMaterial(0x5ecdd2, 0xf6ffff, 2.25, 0.016));
  const cascadePts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const s = i / 14;
    cascadePts.push(new THREE.Vector2(1.94 + 0.36 * s, 2.44 - 0.12 * s - 0.96 * s * s));
  }
  const fTierCascade = new THREE.Mesh(registry.trackGeo(new THREE.LatheGeometry(cascadePts, 40)), streamCurtainMat);
  fTierCascade.name = 'fountain_stream_curtain';
  fTierCascade.renderOrder = 3;
  fountainGroup.add(fTierCascade);

  // 16 Outer Parabolic Water Arcs (r=5.36 nozzles -> r=3.05 splash inside Ring 2)
  const streamJetMat = registry.trackMat(createFountainStreamShaderMaterial(0x6ad6da, 0xf9ffff, 2.75, 0.022));
  const sprayJetGeo = buildParabolicJetGeo(5.36, 1.19, 3.05, 1.38, 2.72, 22, 10);
  const sprayCrown = new THREE.InstancedMesh(sprayJetGeo, streamJetMat, 16);
  sprayCrown.name = 'fountain_stream_jet';
  sprayCrown.renderOrder = 3;
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    sprayCrown.setMatrixAt(i, dummy.matrix);
  }
  sprayCrown.instanceMatrix.needsUpdate = true;
  sprayCrown.computeBoundingSphere();
  fountainGroup.add(sprayCrown);

  // 12 Inner Parabolic Water Jets (r=3.22 -> r=2.25 inside Ring 2)
  const innerSprayJetGeo = buildParabolicJetGeo(3.22, 1.40, 2.22, 1.38, 2.66, 18, 8);
  const sprayCrownInner = new THREE.InstancedMesh(innerSprayJetGeo, streamJetMat, 12);
  sprayCrownInner.name = 'fountain_stream_jet';
  sprayCrownInner.renderOrder = 3;
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, -ang, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    sprayCrownInner.setMatrixAt(i, dummy.matrix);
  }
  sprayCrownInner.instanceMatrix.needsUpdate = true;
  sprayCrownInner.computeBoundingSphere();
  fountainGroup.add(sprayCrownInner);

  // Animated Central Geyser Plume anchored cleanly at nozzle y=2.74
  const streamPlumeMat = registry.trackMat(createFountainStreamShaderMaterial(0x7be0e4, 0xffffff, 3.15, 0.022));
  const plumePts = [
    new THREE.Vector2(0.10, 0.0),
    new THREE.Vector2(0.14, 0.35),
    new THREE.Vector2(0.18, 0.90),
    new THREE.Vector2(0.22, 1.48),
    new THREE.Vector2(0.16, 1.88),
    new THREE.Vector2(0.03, 2.06),
  ];
  const fCentralJet = new THREE.Mesh(registry.trackGeo(new THREE.LatheGeometry(plumePts, 24)), streamPlumeMat);
  fCentralJet.name = 'fountain_stream_plume';
  fCentralJet.position.y = 2.74;
  fCentralJet.renderOrder = 3;
  fountainGroup.add(fCentralJet);

  // Blooming Tulip / Umbrella Water Veil arcing from central plume apex down into upper bowl
  const crownPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const s = i / 14;
    const rad = 0.12 + 1.08 * s;
    const yy = 1.66 + 0.52 * s - 2.54 * s * s; // local to fCentralJet base y=2.74 -> ends at 2.38
    crownPts.push(new THREE.Vector2(rad, yy));
  }
  const fCentralCrown = new THREE.Mesh(registry.trackGeo(new THREE.LatheGeometry(crownPts, 28)), streamPlumeMat);
  fCentralCrown.name = 'fountain_stream_crown';
  fCentralCrown.position.y = 2.74;
  fCentralCrown.renderOrder = 3;
  fountainGroup.add(fCentralCrown);

  // Soft aerated splash-mist collar hovering lightly where cascade & jets hit Ring 2 pool
  const mistShaderMat = registry.trackMat(createFountainMistShaderMaterial(0xf5ffff));
  const fSplashMist = new THREE.Mesh(createRadialRingGeo(2.05, 3.35, 44, 1.38, 1.56, 1.38), mistShaderMat);
  fSplashMist.renderOrder = 4;
  fountainGroup.add(fSplashMist);

  // Smooth fading concentric ripple rings
  const rippleDiscs: THREE.Mesh[] = [];
  const rippleMats: THREE.ShaderMaterial[] = [];
  const rippleRingGeo = createRadialRingGeo(1.0, 1.35, 44);
  for (let i = 0; i < 3; i++) {
    const rMat = registry.trackMat(createFountainRippleShaderMaterial(0xf2fcfb));
    const rMesh = new THREE.Mesh(rippleRingGeo, rMat);
    rMesh.position.y = i === 2 ? 2.40 : 1.39;
    rMesh.renderOrder = 3;
    fountainGroup.add(rMesh);
    rippleDiscs.push(rMesh);
    rippleMats.push(rMat);
  }

  // Subtle sunlit floral sanctuary ring around fountain
  const plazaAuraMat = registry.trackMat(createPlazaAuraShaderMaterial(0x7fd4b8));
  const plazaAuraGeo = registry.trackGeo(new THREE.PlaneGeometry(25, 25, 1, 1).rotateX(-Math.PI / 2));
  const plazaAuraMesh = new THREE.Mesh(plazaAuraGeo, plazaAuraMat);
  plazaAuraMesh.position.y = 0.22;
  fountainGroup.add(plazaAuraMesh);

  // Whisper-light sunlit morning breeze sheen over the plaza terrace
  const fairyMistMat = registry.trackMat(createFairyMistShaderMaterial());
  const fairyMistMesh = new THREE.Mesh(
    registry.trackGeo(new THREE.PlaneGeometry(78, 78, 1, 1).rotateX(-Math.PI / 2)),
    fairyMistMat
  );
  fairyMistMesh.position.set(0, 1.48, 0);
  fairyMistMesh.renderOrder = 3;
  plazaGroup.add(fairyMistMesh);

  plazaGroup.add(fountainGroup);
  // Two 45-deg offset squares matching the 8-pointed star plinth (rPoint=10.25, rNotch=8.60) while keeping spawn clear
  lobbyColliders.push({ cx: 0, cz: 0, halfW: 7.45, halfD: 7.45, yawRad: 0 });
  lobbyColliders.push({ cx: 0, cz: 0, halfW: 7.45, halfD: 7.45, yawRad: Math.PI / 4 });

  // Evolving 3D Sacred Fountain Upgrade Visuals (smooth pearl/amber sanctuary orbs & halo rings)
  let fountainTier = 0;
  let fountainPulseTimer = 0;
  let fountainPulseColor = 0xf59e0b;

  const shardCrystalMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xd99b38,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.15,
      flatShading: false,
    })
  );
  const shardCrystalGeo = colorizeGeometry(new THREE.SphereGeometry(0.42, 16, 12), 0xfff0c2, 0.02, registry);
  const maxShardCrystals = 16;
  const fountainShardsInst = new THREE.InstancedMesh(shardCrystalGeo, shardCrystalMat, maxShardCrystals);
  fountainShardsInst.frustumCulled = false;
  fountainGroup.add(fountainShardsInst);

  const milestoneRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6c453,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const milestoneRing = new THREE.Mesh(
    registry.trackGeo(new THREE.RingGeometry(10.8, 12.1, 48).rotateX(-Math.PI / 2)),
    milestoneRingMat
  );
  milestoneRing.position.y = 0.35;
  milestoneRing.visible = false;
  fountainGroup.add(milestoneRing);

  const surgeRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const surgeRing = new THREE.Mesh(
    registry.trackGeo(new THREE.RingGeometry(2.5, 3.6, 48).rotateX(-Math.PI / 2)),
    surgeRingMat
  );
  surgeRing.position.y = 1.45;
  surgeRing.visible = false;
  fountainGroup.add(surgeRing);

  // Smooth glistening ballistic water droplets inside fountainGroup (central crown + splash rebound beads)
  const dropCount = 48;
  const dropGeo = colorizeGeometry(new THREE.SphereGeometry(0.11, 10, 8), 0xf4ffff, 0.01, registry);
  const waterDropMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6fbff,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
      flatShading: false,
    })
  );
  const fountainDrops = new THREE.InstancedMesh(dropGeo, waterDropMat, dropCount);
  fountainDrops.frustumCulled = false;
  fountainDrops.renderOrder = 4;
  fountainGroup.add(fountainDrops);

  // Cozy Storybook Plaza Tourism Cottage with Scalloped Terracotta Roof & 2x4 Blue Solar Array at (30, 0.48, 16)
  const officeGroup = new THREE.Group();
  officeGroup.position.set(30, 0.48, 16);
  plazaGroup.add(officeGroup);
  // Warm cream plaster walls + raised sandstone base plinth & stone skirt trim
  addBox(12.2, 0.36, 15.2, 0, 0.18, 0, 0xe2cfb2, palette.stone, { receiveShadow: true, parent: officeGroup });
  addBox(11.1, 0.24, 14.1, 0, 0.46, 0, 0xd9c2a2, palette.stone, { receiveShadow: true, parent: officeGroup });
  addBox(10.6, 4.0, 13.6, 0, 2.25, 0, 0xf6ebd6, palette.stone, { castShadow: true, receiveShadow: true, parent: officeGroup });

  // Dressed sandstone corner quoins anchoring all 4 cottage corners
  for (const qx of [-5.26, 5.26]) {
    for (const qz of [-6.76, 6.76]) {
      for (let q = 0; q < 5; q++) {
        addBox(0.42, 0.58, 0.42, qx, 0.78 + q * 0.76, qz, q % 2 === 0 ? 0xe7d4b6 : 0xefe0c8, palette.stone, {
          castShadow: true,
          parent: officeGroup,
        });
      }
    }
  }

  // Gable roof slopes + timber fascia eaves + terracotta ridge beam & barrel caps
  addBox(7.2, 0.46, 15.4, -3.15, 5.02, 0, 0xd97d45, palette.roof, { rz: 0.32, castShadow: true, parent: officeGroup });
  addBox(7.2, 0.46, 15.4, 3.15, 5.02, 0, 0xc76c38, palette.roof, { rz: -0.32, castShadow: true, parent: officeGroup });
  addBox(0.68, 0.44, 15.6, 0, 6.16, 0, 0xe8945c, palette.roof, { castShadow: true, parent: officeGroup });
  // Exposed timber eaves fascia boards & rafter tails along front & back eaves
  addBox(0.18, 0.34, 15.5, -6.58, 3.92, 0, 0x7c4e30, palette.wood, { parent: officeGroup });
  addBox(0.18, 0.34, 15.5, 6.58, 3.92, 0, 0x7c4e30, palette.wood, { parent: officeGroup });
  for (let rz = -6.6; rz <= 6.6; rz += 1.65) {
    addBox(0.55, 0.16, 0.14, -6.28, 3.82, rz, 0x6f4329, palette.wood, { rz: 0.32, parent: officeGroup });
    addBox(0.55, 0.16, 0.14, 6.28, 3.82, rz, 0x6f4329, palette.wood, { rz: -0.32, parent: officeGroup });
  }
  // Small stucco & terracotta-capped chimney on rear-right slope
  addBox(1.15, 2.2, 1.15, 2.6, 5.95, -4.4, 0xebdac0, palette.stone, { castShadow: true, parent: officeGroup });
  addBox(1.38, 0.22, 1.38, 2.6, 7.12, -4.4, 0xc76c38, palette.roof, { castShadow: true, parent: officeGroup });

  // Cream triangular gable end walls (front +Z and back -Z) + timber verge bargeboards
  const gableShape = new THREE.Shape([
    new THREE.Vector2(-5.2, 0),
    new THREE.Vector2(5.2, 0),
    new THREE.Vector2(0, 1.85),
  ]);
  const gableGeo = colorizeGeometry(
    new THREE.ExtrudeGeometry(gableShape, { depth: 0.35, bevelEnabled: false }),
    0xf5ead5,
    0.02,
    registry
  );
  const frontGable = new THREE.Mesh(gableGeo, palette.stone);
  frontGable.position.set(0, 4.18, 6.48);
  frontGable.castShadow = true;
  const backGable = new THREE.Mesh(gableGeo, palette.stone);
  backGable.position.set(0, 4.18, -6.82);
  officeGroup.add(frontGable, backGable);
  // Decorative circular timber attic vent on +Z gable
  const gableVent = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.46, 0.46, 0.16, 16).rotateX(Math.PI / 2), 0x7c4e30, 0.02, registry),
    palette.wood
  );
  gableVent.position.set(0, 5.02, 6.86);
  officeGroup.add(gableVent);

  // Shaded Timber Veranda overhang along -X side facing plaza + stone entry steps & railing
  addBox(2.8, 0.34, 13.0, -6.5, 0.17, 0, 0xd8c3a5, palette.stone, { receiveShadow: true, parent: officeGroup });
  addBox(2.5, 0.14, 12.6, -6.45, 0.38, 0, 0xb8895f, palette.wood, { receiveShadow: true, parent: officeGroup });
  // Two stepped sandstone entrance stairs leading off the veranda center toward the plaza
  addBox(0.72, 0.24, 3.4, -8.15, 0.12, 0, 0xe8d5b8, palette.stone, { castShadow: true, receiveShadow: true, parent: officeGroup });
  addBox(0.68, 0.14, 3.6, -8.78, 0.07, 0, 0xefe0c8, palette.stone, { receiveShadow: true, parent: officeGroup });
  // Sloped veranda terracotta canopy
  addBox(3.4, 0.26, 13.6, -6.65, 3.62, 0, 0xc56b38, palette.roof, { rz: 0.24, castShadow: true, parent: officeGroup });
  // Timber veranda posts seated on molded sandstone plinths + side railing bays
  [-5.6, -1.9, 1.9, 5.6].forEach((vz) => {
    addBox(0.42, 0.55, 0.42, -7.55, 0.62, vz, 0xebd8bc, palette.stone, { castShadow: true, parent: officeGroup });
    addBox(0.24, 2.85, 0.24, -7.55, 2.25, vz, 0x7c4e30, palette.wood, { castShadow: true, parent: officeGroup });
  });
  // Veranda wooden balustrade rails flanking the central entrance bay
  [-3.75, 3.75].forEach((rz) => {
    addBox(0.14, 0.12, 3.55, -7.55, 1.32, rz, 0x8a5837, palette.wood, { parent: officeGroup });
    addBox(0.12, 0.10, 3.55, -7.55, 0.56, rz, 0x7c4e30, palette.wood, { parent: officeGroup });
    for (let s = -1.35; s <= 1.35; s += 0.54) {
      addBox(0.08, 0.72, 0.08, -7.55, 0.94, rz + s, 0x99633c, palette.wood, { parent: officeGroup });
    }
  });
  // Recessed warm oak double entrance door with brass handles facing plaza (-X)
  addBox(0.28, 2.65, 2.35, -5.26, 1.78, 0, 0x6f4329, palette.wood, { parent: officeGroup });
  addBox(0.32, 2.38, 1.96, -5.28, 1.72, 0, 0x8f5936, palette.wood, { parent: officeGroup });
  addBox(0.36, 2.38, 0.08, -5.30, 1.72, 0, 0x5c3620, palette.wood, { parent: officeGroup });
  addBox(0.36, 0.24, 0.08, -5.32, 1.62, -0.22, 0xe2b75c, palette.metal, { parent: officeGroup });
  addBox(0.36, 0.24, 0.08, -5.32, 1.62, 0.22, 0xe2b75c, palette.metal, { parent: officeGroup });
  // Small glowing porch lantern above the veranda entrance
  const porchLantern = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(0.22, 12, 10), 0xfff3c4, 0.015, registry),
    palette.lanternGlow
  );
  porchLantern.position.set(-7.55, 3.05, 0);
  officeGroup.add(porchLantern);

  // 2x4 Grid of Framed Blue Photovoltaic Solar Panels on the visible -X roof slope
  const solarFrameGeo = colorizeGeometry(new THREE.BoxGeometry(2.35, 0.12, 2.65), 0xd8dee6, 0.015, registry);
  const solarPanelGeo = registry.trackGeo(new THREE.BoxGeometry(2.18, 0.16, 2.48));
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const px = -1.65 - row * 2.55;
      const py = 5.75 - row * 0.85;
      const pz = -4.35 + col * 2.9;
      const frame = new THREE.Mesh(solarFrameGeo, palette.metal);
      frame.position.set(px, py, pz);
      frame.rotation.z = 0.32;
      const panel = new THREE.Mesh(solarPanelGeo, solarMat);
      panel.name = 'solar_panel';
      panel.position.set(px - 0.02, py + 0.02, pz);
      panel.rotation.z = 0.32;
      officeGroup.add(frame, panel);
    }
  }
  // 2 Detailed Cottage Windows on +Z gable wall with sills, mullions, sage shutters & flower boxes
  [-2.4, 2.4].forEach((wx) => {
    addBox(1.56, 1.76, 0.26, wx, 2.25, 6.84, 0x855331, palette.wood, { parent: officeGroup });
    addBox(1.20, 1.42, 0.28, wx, 2.25, 6.86, 0xfff1b8, palette.windowGlow, { parent: officeGroup });
    // Mullion crossbars
    addBox(1.22, 0.09, 0.32, wx, 2.25, 6.87, 0x7c4e30, palette.wood, { parent: officeGroup });
    addBox(0.09, 1.44, 0.32, wx, 2.25, 6.87, 0x7c4e30, palette.wood, { parent: officeGroup });
    // Sandstone sill & decorative sage-green shutters
    addBox(1.88, 0.18, 0.42, wx, 1.32, 6.90, 0xebd8bc, palette.stone, { castShadow: true, parent: officeGroup });
    addBox(0.46, 1.56, 0.12, wx - 1.02, 2.25, 6.88, 0x4f845e, palette.wood, { castShadow: true, parent: officeGroup });
    addBox(0.46, 1.56, 0.12, wx + 1.02, 2.25, 6.88, 0x4f845e, palette.wood, { castShadow: true, parent: officeGroup });
    // Wooden window flower box with lush green foliage & coral/gold blooms
    addBox(1.62, 0.32, 0.40, wx, 1.12, 7.02, 0x8b5a38, palette.wood, { castShadow: true, parent: officeGroup });
    addBox(1.46, 0.24, 0.30, wx, 1.32, 7.02, 0x4ca13a, palette.foliage, { parent: officeGroup });
    [-0.45, 0, 0.45].forEach((fx, fi) => {
      const fl = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(0.14, 8, 6), fi % 2 === 0 ? 0xf7cf52 : 0xe9725d, 0.02, registry),
        palette.blossomFoliage
      );
      fl.position.set(wx + fx, 1.46, 7.05);
      officeGroup.add(fl);
    });
  });
  // Framed veranda side windows flanking the double oak door
  [-3.4, 3.4].forEach((wz) => {
    addBox(0.24, 1.65, 1.65, -5.28, 2.25, wz, 0x855331, palette.wood, { parent: officeGroup });
    addBox(0.28, 1.34, 1.34, -5.30, 2.25, wz, 0xfff1b8, palette.windowGlow, { parent: officeGroup });
    addBox(0.32, 0.09, 1.36, -5.31, 2.25, wz, 0x7c4e30, palette.wood, { parent: officeGroup });
    addBox(0.32, 1.36, 0.09, -5.31, 2.25, wz, 0x7c4e30, palette.wood, { parent: officeGroup });
    addBox(0.38, 0.16, 1.85, -5.36, 1.36, wz, 0xebd8bc, palette.stone, { parent: officeGroup });
  });
  lobbyColliders.push({ cx: 30, cz: 16, halfW: 6.7, halfD: 7.4, yawRad: 0 });

  // Grounded real-world Kidapawan City Plaza landmarks, jogging track, monuments & flora
  buildKidapawanPlazaLandmarks({
    plazaGroup,
    parkGroup,
    palette,
    registry,
    lobbyColliders,
    terracottaWalkMat,
    plazaPavingMat,
  });

  // Warm Cream-Sandstone Garden Knee Wall, Beveled Coping & Open Wrought-Iron Picket Fence along Park Perimeter
  const picketMatrices: THREE.Matrix4[] = [];
  const pierCapMatrices: THREE.Matrix4[] = [];
  const pierFinialMatrices: THREE.Matrix4[] = [];

  const addMintFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) return;
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;

    // Sandstone base knee wall + overhanging beveled coping cap
    addBox(0.38, 0.88, len, mx, 0.50, mz, 0xe8d3b3, palette.stone, {
      yawRad: yaw,
      receiveShadow: true,
      collider: true,
      colliderTarget: 'lobby',
      parent: parkGroup,
    });
    addBox(0.50, 0.14, len + 0.1, mx, 0.98, mz, 0xf5e8d1, palette.stone, {
      yawRad: yaw,
      castShadow: true,
      receiveShadow: true,
      parent: parkGroup,
    });

    // Open wrought-iron horizontal rails (lower + upper) instead of solid plank
    addBox(0.08, 0.08, len, mx, 1.18, mz, 0x3f664d, palette.metal, { yawRad: yaw, castShadow: true, parent: parkGroup });
    addBox(0.10, 0.09, len, mx, 1.84, mz, 0x3f664d, palette.metal, { yawRad: yaw, castShadow: true, parent: parkGroup });

    // Instanced vertical wrought-iron pickets spaced cleanly along the span
    const picketStep = 0.65;
    const pCount = Math.max(1, Math.floor((len - 0.8) / picketStep));
    for (let k = 1; k <= pCount; k++) {
      const t = k / (pCount + 1);
      dummy.position.set(x1 + dx * t, 1.50, z1 + dz * t);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      picketMatrices.push(dummy.matrix.clone());
    }

    // Dressed stone piers with base plinths, pyramidal stone caps & bronze ball finials
    const count = Math.max(2, Math.floor(len / 8.5) + 1);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      addBox(0.76, 0.28, 0.76, px, 0.24, pz, 0xdfc9a6, palette.stone, { receiveShadow: true, parent: parkGroup });
      addBox(0.60, 1.98, 0.60, px, 1.14, pz, 0xf2e2c8, palette.stone, {
        castShadow: true,
        receiveShadow: true,
        parent: parkGroup,
      });

      dummy.position.set(px, 2.24, pz);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierCapMatrices.push(dummy.matrix.clone());

      dummy.position.set(px, 2.46, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierFinialMatrices.push(dummy.matrix.clone());
    }
  };
  addMintFenceSpan(-51.5, 49.4, -4.5, 49.4);
  addMintFenceSpan(4.5, 49.4, 32.5, 49.4);
  addMintFenceSpan(39.5, 49.4, 55.8, 49.4);
  addMintFenceSpan(55.8, -49.2, 55.8, -4.5);
  addMintFenceSpan(55.8, 4.5, 55.8, 49.4);
  addMintFenceSpan(-51.5, -49.2, 55.8, -49.2);
  addMintFenceSpan(-52.1, -49.2, -52.1, -9.2);
  addMintFenceSpan(-52.1, 9.2, -52.1, 49.4);

  if (picketMatrices.length > 0) {
    const picketGeo = colorizeGeometry(new THREE.CylinderGeometry(0.032, 0.036, 0.82, 6), 0x456f54, 0.02, registry);
    const picketInst = new THREE.InstancedMesh(picketGeo, palette.metal, picketMatrices.length);
    picketInst.castShadow = true;
    picketMatrices.forEach((m, i) => picketInst.setMatrixAt(i, m));
    picketInst.instanceMatrix.needsUpdate = true;
    picketInst.computeBoundingSphere();
    parkGroup.add(picketInst);
  }
  if (pierCapMatrices.length > 0) {
    const pierCapGeo = colorizeGeometry(new THREE.ConeGeometry(0.54, 0.28, 4), 0xf7ecd8, 0.02, registry);
    const pierFinialGeo = colorizeGeometry(new THREE.SphereGeometry(0.11, 8, 6), 0xd4a44a, 0.02, registry);
    const pierCapInst = new THREE.InstancedMesh(pierCapGeo, palette.stone, pierCapMatrices.length);
    const pierFinialInst = new THREE.InstancedMesh(pierFinialGeo, palette.metal, pierFinialMatrices.length);
    pierCapInst.castShadow = true;
    pierCapInst.receiveShadow = true;
    pierCapMatrices.forEach((m, i) => pierCapInst.setMatrixAt(i, m));
    pierFinialMatrices.forEach((m, i) => pierFinialInst.setMatrixAt(i, m));
    pierCapInst.instanceMatrix.needsUpdate = true;
    pierFinialInst.instanceMatrix.needsUpdate = true;
    pierCapInst.computeBoundingSphere();
    pierFinialInst.computeBoundingSphere();
    parkGroup.add(pierCapInst, pierFinialInst);
  }

  // Invisible barrier bars across visual North/East/South gate gaps so Lobby remains strictly a safe enclosure
  lobbyColliders.push({ cx: 0, cz: 49.6, halfW: 6, halfD: 0.6, yawRad: 0 });
  lobbyColliders.push({ cx: 36, cz: 49.6, halfW: 5, halfD: 0.6, yawRad: 0 });
  lobbyColliders.push({ cx: 56.0, cz: 0, halfW: 0.6, halfD: 6, yawRad: 0 });
  lobbyColliders.push({ cx: -52.4, cz: 0, halfW: 0.4, halfD: 12, yawRad: 0 });

  // Park Exit Gate Portal at West Promenade (-49.2, 0) — Sculpted Sandstone & Timber Sanctuary Archway
  const exitPortalGroup = new THREE.Group();
  exitPortalGroup.position.set(PARK_EXIT_PORTAL.x, 0.56, PARK_EXIT_PORTAL.z);
  // Stepped stone pillar plinths, dressed shafts, capitals & corbeled brackets
  for (const pz of [-4.45, 4.45]) {
    addBox(1.85, 0.42, 1.85, 0, 0.21, pz, 0xe5d0b0, palette.stone, { castShadow: true, receiveShadow: true, parent: exitPortalGroup });
    addBox(1.52, 0.48, 1.52, 0, 0.66, pz, 0xecdab9, palette.stone, { castShadow: true, parent: exitPortalGroup });
    addBox(1.18, 4.25, 1.18, 0, 2.95, pz, 0xf4e5cc, palette.stone, { castShadow: true, receiveShadow: true, parent: exitPortalGroup });
    addBox(1.48, 0.34, 1.48, 0, 5.12, pz, 0xf7ebd6, palette.stone, { castShadow: true, parent: exitPortalGroup });
    // Carved timber corbel knee-bracket beneath crossbeam
    addBox(0.55, 0.65, 0.85, 0, 4.86, pz + (pz < 0 ? 0.88 : -0.88), 0x8d5837, palette.wood, {
      castShadow: true,
      parent: exitPortalGroup,
    });
    // Warm hanging brass gateway lantern on plaza-facing (+X) bracket
    addBox(0.75, 0.08, 0.08, 0.82, 4.15, pz, 0x3b4f45, palette.metal, { parent: exitPortalGroup });
    const gLantern = new THREE.Mesh(
      colorizeGeometry(new THREE.SphereGeometry(0.24, 12, 10), 0xfff3c4, 0.015, registry),
      palette.lanternGlow
    );
    gLantern.position.set(1.12, 3.88, pz);
    const gCap = new THREE.Mesh(
      colorizeGeometry(new THREE.ConeGeometry(0.32, 0.2, 8), 0x3b4f45, 0.02, registry),
      palette.metal
    );
    gCap.position.set(1.12, 4.12, pz);
    exitPortalGroup.add(gLantern, gCap);
  }
  // Double-tiered sculpted timber lintel + pitched terracotta tile mini-roof crown
  addBox(1.38, 0.72, 10.6, 0, 5.56, 0, 0x8d5837, palette.wood, { castShadow: true, parent: exitPortalGroup });
  addBox(1.62, 0.32, 11.1, 0, 6.02, 0, 0xa86c42, palette.wood, { castShadow: true, parent: exitPortalGroup });
  addBox(1.48, 0.24, 11.4, -0.58, 6.38, 0, 0xd47644, palette.roof, { rz: 0.34, castShadow: true, parent: exitPortalGroup });
  addBox(1.48, 0.24, 11.4, 0.58, 6.38, 0, 0xc76c38, palette.roof, { rz: -0.34, castShadow: true, parent: exitPortalGroup });
  addBox(0.36, 0.26, 11.6, 0, 6.66, 0, 0xe8945c, palette.roof, { castShadow: true, parent: exitPortalGroup });

  const exitPortalFieldMat = registry.trackMat(
    createPortalFieldShaderMaterial(0xf59e0b, 0xfef08a, 0.72)
  );
  const exitPortalRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const exitPortalField = new THREE.Mesh(registry.trackGeo(new THREE.PlaneGeometry(7.8, 4.8)), exitPortalFieldMat);
  exitPortalField.rotation.y = Math.PI / 2;
  exitPortalField.position.set(0, 2.55, 0);
  const exitPortalFloorRing = new THREE.Mesh(
    registry.trackGeo(new THREE.RingGeometry(2.6, 3.3, 36).rotateX(-Math.PI / 2)),
    exitPortalRingMat
  );
  exitPortalFloorRing.position.set(0, 0.08, 0);
  exitPortalGroup.add(exitPortalField, exitPortalFloorRing);
  parkGroup.add(exitPortalGroup);

  // Combat Zone Exterior Perimeter Seal around hidden Park area (detailed quarantine walls built in combatApocalypse.ts)
  combatColliders.push({ cx: 2, cz: 0, halfW: 54.4, halfD: 50.0, yawRad: 0 });

  const returnPortalGroup = new THREE.Group();
  returnPortalGroup.position.set(COMBAT_RETURN_PORTAL.x, 0.25, COMBAT_RETURN_PORTAL.z);
  addBox(1.25, 5.0, 1.25, 0, 2.5, -3.7, 0x5c6066, palette.stone, { castShadow: true, parent: returnPortalGroup });
  addBox(1.25, 5.0, 1.25, 0, 2.5, 3.7, 0x5c6066, palette.stone, { castShadow: true, parent: returnPortalGroup });
  addBox(1.45, 0.95, 8.9, 0, 5.15, 0, 0x3b484e, palette.metal, { castShadow: true, parent: returnPortalGroup });
  addBox(1.52, 0.24, 8.95, 0, 5.65, 0, 0xc78926, palette.matte, { parent: returnPortalGroup });
  const returnPortalFieldMat = registry.trackMat(
    createPortalFieldShaderMaterial(0x38bdf8, 0xbae6fd, 0.35)
  );
  returnPortalFieldMat.uniforms.uActive.value = 0.25;
  const returnPortalRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const returnPortalField = new THREE.Mesh(registry.trackGeo(new THREE.PlaneGeometry(6.4, 4.4)), returnPortalFieldMat);
  returnPortalField.rotation.y = Math.PI / 2;
  returnPortalField.position.set(0, 2.35, 0);
  const returnPortalFloorRing = new THREE.Mesh(
    registry.trackGeo(new THREE.RingGeometry(2.3, 3.0, 36).rotateX(-Math.PI / 2)),
    returnPortalRingMat
  );
  returnPortalFloorRing.position.set(0, 0.08, 0);
  returnPortalGroup.add(returnPortalField, returnPortalFloorRing);
  combatGroup.add(returnPortalGroup);

  // Bounty & World Event 3D Sky Beacons in Combat Zone
  const makeSkyBeacon = (hex: number): { group: THREE.Group; ring: THREE.Mesh } => {
    const g = new THREE.Group();
    const beamMat = registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beam = new THREE.Mesh(registry.trackGeo(new THREE.CylinderGeometry(0.45, 0.95, 34, 16, 1, true)), beamMat);
    beam.position.y = 17;
    const ring = new THREE.Mesh(
      registry.trackGeo(new THREE.RingGeometry(2.8, 3.4, 36).rotateX(-Math.PI / 2)),
      beamMat
    );
    ring.position.y = 0.38;
    g.add(beam, ring);
    g.visible = false;
    combatGroup.add(g);
    return { group: g, ring };
  };
  const bountyBeacon = makeSkyBeacon(0xf59e0b);
  const eventBeacon = makeSkyBeacon(0xef4444);

  // Osmeña Dr Broken Corner Steps & Ransacked Charred Market Stalls along z = -49.2
  addBox(5.5, 0.65, 5.0, -50.2, 0.35, -49.5, 0x6b6760, palette.stone, { receiveShadow: true });
  for (let sx = -36; sx <= 34; sx += 10) {
    if (Math.abs(sx) < 6.5) continue;
    const stall = new THREE.Group();
    stall.position.set(sx, 0.2, -49.2);
    const tilt = ((sx * 7) % 5 - 2) * 0.04;
    addBox(6.5, 2.6, 4.2, 0, 1.3, 0, 0x6f675d, palette.stone, { castShadow: true, parent: stall });
    // Shattered darkened stall window with diagonal wood plank board-up
    addBox(2.8, 1.0, 0.16, 0, 1.5, -2.14, 0x1a191c, palette.metal, { parent: stall });
    addBox(3.1, 0.22, 0.22, 0, 1.5, -2.2, 0x4a3525, palette.wood, { rz: 0.18, parent: stall });
    const pyr = new THREE.Mesh(getPyramidGeo(0x6b3a2c), palette.roof);
    pyr.position.y = 3.22;
    pyr.rotation.z = tilt;
    pyr.scale.set(7.1, 1.35, 4.8);
    pyr.castShadow = true;
    stall.add(pyr);
    combatGroup.add(stall);
    combatColliders.push({ cx: sx, cz: -49.2, halfW: 3.3, halfD: 2.15, yawRad: 0 });
  }

  // =========================================================================
  // 5. Batched Apocalyptic Battle-Damaged Building System (Instanced Windows/Frames!)
  // =========================================================================
  const winGlassMatrices: THREE.Matrix4[] = [];
  const darkWinMatrices: THREE.Matrix4[] = [];
  const winFrameMatrices: THREE.Matrix4[] = [];
  const _weathCol = new THREE.Color();
  const weatherHex = (hex: number, darken = 0.56, desat = 0.45): number => {
    _weathCol.setHex(hex);
    const hsl = { h: 0, s: 0, l: 0 };
    _weathCol.getHSL(hsl);
    _weathCol.setHSL(hsl.h, hsl.s * (1 - desat), Math.max(0.14, hsl.l * darken));
    return _weathCol.getHex();
  };

  const queueWindow = (wx: number, wy: number, wz: number, sw: number, sh: number, rotY: number) => {
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sw, sh, 1);
    dummy.updateMatrix();
    // Only ~16% of windows still flicker with faint emergency light; rest are shattered & dark!
    if (rand() < 0.16) {
      winGlassMatrices.push(dummy.matrix.clone());
    } else {
      darkWinMatrices.push(dummy.matrix.clone());
    }

    dummy.scale.set(sw + 0.26, sh + 0.24, 0.88);
    dummy.updateMatrix();
    winFrameMatrices.push(dummy.matrix.clone());
  };

  const addDetailedBuilding = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roofHex: number,
    wallHex: number,
    isFlat: boolean
  ): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 0.14, z);
    combatGroup.add(g);

    const wWeath = weatherHex(wallHex, 0.54, 0.48);
    const rWeath = weatherHex(roofHex, 0.52, 0.42);
    const trimWeath = weatherHex(0xd6cbb8, 0.55, 0.45);
    const damaged = rand() < 0.68;

    // Scorched dark concrete plinth & soot-stained cracked masonry walls
    addBox(w + 1.0, 0.36, d + 1.0, 0, 0.18, 0, 0x4b4a48, palette.stone, { receiveShadow: true, parent: g });
    addBox(w, h, d, 0, h / 2 + 0.2, 0, wWeath, palette.stone, { castShadow: true, parent: g, jitter: 0.05 });

    // Soot-streaked story trims & cracked cornice
    const floors = Math.max(1, Math.min(5, Math.floor(h / 3.6)));
    for (let fl = 1; fl < floors; fl++) {
      addBox(w + 0.32, 0.26, d + 0.32, 0, 0.2 + fl * 3.5, 0, trimWeath, palette.stone, { parent: g });
    }
    addBox(w + 0.62, 0.4, d + 0.62, 0, h + 0.2, 0, trimWeath, palette.stone, { parent: g });

    if (isFlat) {
      addBox(w + 0.48, 0.82, d + 0.48, 0, h + 0.62, 0, rWeath, palette.roof, { castShadow: true, parent: g });
      if (h >= 8) {
        addBox(w * 0.24, 2.0, d * 0.24, w * 0.18, h + 1.9, -d * 0.16, trimWeath, palette.stone, { parent: g });
        addBox(2.0, 1.0, 1.6, -w * 0.22, h + 1.4, d * 0.18, 0x454a50, palette.metal, {
          rz: damaged ? 0.18 : 0,
          parent: g,
        });
      }
      if (damaged) {
        // Collapsed jagged roof breach / charred rooftop debris slab
        addBox(w * 0.42, 0.45, d * 0.38, -w * 0.16, h + 1.15, d * 0.12, 0x262324, palette.road, {
          rx: 0.14,
          rz: -0.16,
          parent: g,
        });
      }
    } else {
      const rh = Math.min(3.8, h * 0.44);
      const pyr = new THREE.Mesh(getPyramidGeo(rWeath), palette.roof);
      pyr.position.y = h + rh / 2 + 0.32;
      pyr.scale.set(w + 1.15, rh, d + 1.15);
      if (damaged) {
        pyr.rotation.z = (rand() - 0.5) * 0.14;
        pyr.rotation.x = (rand() - 0.5) * 0.1;
      }
      pyr.castShadow = true;
      g.add(pyr);
    }

    // Broken / sagging entrance canopy + boarded doorway
    addBox(Math.min(5.0, w * 0.35), 0.28, 1.7, 0, 2.85, d / 2 + 0.85, rWeath, palette.roof, {
      rx: damaged ? 0.22 : 0.06,
      rz: damaged ? -0.14 : 0,
      parent: g,
    });
    queueWindow(x, 0.14 + 1.6, z + d / 2 + 0.08, Math.min(3.0, w * 0.22), 2.3, 0);
    if (damaged) {
      // Crossed timber planks boarding up the breached entrance
      addBox(Math.min(3.4, w * 0.26), 0.24, 0.18, 0, 1.85, d / 2 + 0.18, 0x493525, palette.wood, {
        rz: 0.18,
        parent: g,
      });
      addBox(Math.min(3.2, w * 0.24), 0.24, 0.18, 0, 1.32, d / 2 + 0.18, 0x3d2c1e, palette.wood, {
        rz: -0.15,
        parent: g,
      });
    }

    // Batch 4-sided darkened / sparsely flickering windows
    const colsX = Math.max(2, Math.floor(w / 5.4));
    const colsZ = Math.max(2, Math.floor(d / 5.8));
    for (let fl = 0; fl < floors; fl++) {
      const wy = 0.14 + 2.2 + fl * 3.5;
      if (wy > h - 0.7) break;
      for (let c = 0; c < colsX; c++) {
        const wx = x - w * 0.36 + (colsX > 1 ? (c / (colsX - 1)) * w * 0.72 : 0);
        if (!(fl === 0 && Math.abs(wx - x) < 2.2)) {
          queueWindow(wx, wy, z + d / 2 + 0.06, 1.45, 1.55, 0);
        }
        queueWindow(wx, wy, z - d / 2 - 0.06, 1.45, 1.55, 0);
      }
      for (let c = 0; c < colsZ; c++) {
        const wz = z - d * 0.34 + (colsZ > 1 ? (c / (colsZ - 1)) * d * 0.68 : 0);
        queueWindow(x + w / 2 + 0.06, wy, wz, 1.45, 1.55, Math.PI / 2);
        queueWindow(x - w / 2 - 0.06, wy, wz, 1.45, 1.55, Math.PI / 2);
      }
    }

    colliders.push({ cx: x, cz: z, halfW: w / 2 + 0.35, halfD: d / 2 + 0.35, yawRad: 0 });
    return g;
  };

  // =========================================================================
  // 6. Civic Center: City Hall (LOD), Post Office, CSWDO, Police, Church, Hotel, Gym, Pavilion
  // =========================================================================

  // 6A. KIDAPAWAN CITY HALL at (94, 0.2, 56), facing West (-X)
  const hallLod = new THREE.LOD();
  hallLod.position.set(94, 0.2, 56);
  const hallHi = new THREE.Group();

  const chPave = makeTiledSlab(40, 0.34, 62, 6, 9, pavingMat);
  chPave.position.set(-4, 0.17, 0);
  hallHi.add(chPave);

  addBox(17.2, 0.85, 51.2, 2, 0.42, 0, 0x625e58, palette.stone, { receiveShadow: true, parent: hallHi });
  addBox(16, 10.6, 50, 2, 5.6, 0, 0x736c63, palette.stone, { castShadow: true, parent: hallHi });
  addBox(17.4, 0.72, 51.4, 2, 11.1, 0, 0x666058, palette.stone, { parent: hallHi });
  addBox(16.8, 0.4, 50.6, 2, 5.7, 0, 0x5c5750, palette.stone, { parent: hallHi });
  addBox(0.45, 0.88, 50.6, -6.4, 11.8, 0, 0x6a635b, palette.stone, { parent: hallHi });

  // Battle-Scarred Neoclassical Portico + Cracked Columns + Tiered Steps + Pediment
  addBox(6.5, 11.4, 16.8, -7.5, 5.8, 0, 0x766f66, palette.stone, { castShadow: true, parent: hallHi });
  queueWindow(94 - 10.8, 0.2 + 2.6, 56, 3.8, 3.6, Math.PI / 2);
  queueWindow(94 - 10.8, 0.2 + 7.8, 56, 3.8, 2.2, Math.PI / 2);
  for (let cz = -6.2; cz <= 6.2; cz += 2.48) {
    const snapped = Math.abs(cz + 1.24) < 0.5;
    addBox(1.15, 0.7, 1.15, -10.9, 0.7, cz, 0x655f57, palette.stone, { parent: hallHi });
    const colH = snapped ? 4.4 : 9.2;
    const colMesh = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.4, 0.48, colH, 16), 0x7d766d, 0.03, registry),
      palette.stone
    );
    colMesh.position.set(-10.9, 0.9 + colH * 0.5, cz);
    colMesh.castShadow = true;
    hallHi.add(colMesh);
    if (!snapped) {
      addBox(1.2, 0.55, 1.2, -10.9, 10.3, cz, 0x6d665d, palette.stone, { parent: hallHi });
    }
  }
  for (let st = 0; st < 3; st++) {
    addBox(1.4 + st * 1.1, 0.35, 14 + st * 1.2, -12.0 - st * 0.55, 0.9 - st * 0.28, 0, 0x625d56, palette.stone, {
      parent: hallHi,
    });
  }
  const pediment = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.1, 9.2, 3.8, 3).rotateY(Math.PI / 2), 0x6e6860, 0.035, registry),
    palette.stone
  );
  pediment.position.set(-8.4, 13.0, 0);
  pediment.rotation.z = -0.05;
  pediment.castShadow = true;
  hallHi.add(pediment);

  // Scorched Terracotta Central Dome + Bent Finial Spire
  const chDrum = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.6, 3.4, 28), 0x6f6860, 0.03, registry),
    palette.stone
  );
  chDrum.position.set(-1, 12.4, 0);
  hallHi.add(chDrum);
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    queueWindow(94 - 1 + Math.cos(ang) * 6.5, 0.2 + 12.5, 56 + Math.sin(ang) * 6.5, 0.95, 1.65, -ang + Math.PI / 2);
  }
  const chDome = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(6.35, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x6b3228, 0.04, registry),
    palette.roof
  );
  chDome.position.set(-1, 13.8, 0);
  chDome.castShadow = true;
  hallHi.add(chDome);

  const chLantern = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.15, 1.35, 2.2, 16), 0x6d675f, 0.03, registry),
    palette.stone
  );
  chLantern.position.set(-1, 20.5, 0);
  hallHi.add(chLantern);
  const chCupola = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(1.35, 1.9, 16), 0x612e25, 0.035, registry),
    palette.roof
  );
  chCupola.position.set(-1, 22.4, 0);
  chCupola.rotation.z = 0.14;
  hallHi.add(chCupola);
  const chFinial = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.12, 2.2, 12), 0x6b5c42, 0.02, registry),
    palette.metal
  );
  chFinial.position.set(-0.75, 24.0, 0);
  chFinial.rotation.z = -0.35;
  hallHi.add(chFinial);

  for (const wz of [-16.5, 16.5]) {
    addBox(16.6, 1.8, 17, 2, 11.8, wz, 0x693629, palette.roof, { castShadow: true, parent: hallHi });
    for (let sz = -5.4; sz <= 5.4; sz += 3.6) {
      const sl1 = new THREE.Mesh(registry.trackGeo(new THREE.BoxGeometry(5.6, 0.22, 2.9)), solarMat);
      sl1.position.set(-1.5, 12.9, wz + sz);
      sl1.rotation.z = 0.22;
      const sl2 = new THREE.Mesh(registry.trackGeo(new THREE.BoxGeometry(5.6, 0.22, 2.9)), solarMat);
      sl2.position.set(5.2, 12.9, wz + sz);
      sl2.rotation.z = -0.18;
      hallHi.add(sl1, sl2);
    }
    for (let fz = -6; fz <= 6; fz += 3.0) {
      queueWindow(94 - 6.08, 0.2 + 3.6, 56 + wz + fz, 1.45, 2.2, Math.PI / 2);
      queueWindow(94 - 6.08, 0.2 + 7.8, 56 + wz + fz, 1.45, 2.2, Math.PI / 2);
    }
  }
  hallLod.addLevel(hallHi, 0);

  const hallLo = new THREE.Group();
  addBox(16, 10.6, 50, 2, 5.5, 0, 0x736c63, palette.stone, { parent: hallLo });
  const chDomeLo = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(6.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x6b3228, 0.035, registry),
    palette.roof
  );
  chDomeLo.position.set(-1, 13.6, 0);
  hallLo.add(chDomeLo);
  hallLod.addLevel(hallLo, 145);
  combatGroup.add(hallLod);
  lods.push(hallLod);
  combatColliders.push({ cx: 96, cz: 56, halfW: 8.6, halfD: 25.6, yawRad: 0 });
  combatColliders.push({ cx: 86, cz: 56, halfW: 4.6, halfD: 8.4, yawRad: 0 });

  // 6B. Post Office, CSWDO, City Police Station, Baptist Church & Grand Shine Hotel
  addDetailedBuilding(116, 34, 16, 7.5, 22, 0xa84d3c, 0xf2ece1, false);
  addDetailedBuilding(114, 78, 18, 7.2, 24, 0x7c8794, 0xeaeef3, false);
  const policePad = new THREE.Mesh(new THREE.BoxGeometry(36, 0.24, 34), pavingMat);
  policePad.position.set(98, 0.12, 108);
  policePad.receiveShadow = true;
  combatGroup.add(policePad);
  addDetailedBuilding(98, 114, 24, 8.8, 22, 0x2563eb, 0xf1f5f9, true);
  addDetailedBuilding(156, -42, 20, 9.5, 24, 0x9c3b36, 0xf3efe8, false);
  addDetailedBuilding(158, 208, 22, 18.0, 28, 0x334155, 0xf1f5f9, true);

  // 6C. KIDAPAWAN CITY GYMNASIUM at (46, 0.2, 108)
  const gymLod = new THREE.LOD();
  gymLod.position.set(46, 0.2, 108);
  const gymHi = new THREE.Group();
  const gymPad = makeTiledSlab(32, 0.28, 52, 5, 8, pavingMat);
  gymPad.position.set(0, 0.14, -4);
  gymHi.add(gymPad);
  addBox(26, 9.2, 36, 0, 4.7, 4, 0x6f685f, palette.stone, { castShadow: true, parent: gymHi });
  for (let gz = -10; gz <= 18; gz += 7) {
    addBox(26.7, 9.2, 0.9, 0, 4.7, gz, 0x5c5750, palette.stone, { parent: gymHi });
  }
  addBox(14.8, 0.7, 37.6, -6.5, 10.6, 4, 0x693829, palette.roof, { rz: 0.24, castShadow: true, parent: gymHi });
  addBox(14.8, 0.7, 37.6, 6.5, 10.4, 4, 0x5c3023, palette.roof, { rz: -0.32, castShadow: true, parent: gymHi });
  addBox(1.1, 0.5, 37.8, 0, 12.2, 4, 0x666057, palette.stone, { parent: gymHi });
  addBox(26, 6.4, 7.5, 0, 3.3, -17.5, 0x6d665c, palette.stone, { castShadow: true, parent: gymHi });
  const gymArch = new THREE.Mesh(
    colorizeGeometry(
      new THREE.CylinderGeometry(5.2, 5.2, 1.4, 24, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
      0x6b655c,
      0.03,
      registry
    ),
    palette.stone
  );
  gymArch.position.set(6.5, 6.5, -20.8);
  gymHi.add(gymArch);
  addBox(8.5, 4.2, 2.2, -2.5, 2.2, -21.8, 0x354d47, palette.matte, { castShadow: true, parent: gymHi });
  for (let gz = -7; gz <= 15; gz += 7) {
    queueWindow(46 - 13.1, 0.2 + 6.4, 108 + gz, 3.1, 1.75, Math.PI / 2);
    queueWindow(46 + 13.1, 0.2 + 6.4, 108 + gz, 3.1, 1.75, Math.PI / 2);
  }
  gymLod.addLevel(gymHi, 0);

  const gymLo = new THREE.Group();
  addBox(26, 9.5, 42, 0, 4.8, 0, 0x6f685f, palette.stone, { parent: gymLo });
  addBox(27, 1.2, 38, 0, 10.2, 4, 0x693829, palette.roof, { parent: gymLo });
  gymLod.addLevel(gymLo, 145);
  combatGroup.add(gymLod);
  lods.push(gymLod);
  combatColliders.push({ cx: 46, cz: 109, halfW: 13.4, halfD: 21.8, yawRad: 0 });

  // Cracked Planter Island & Scorched Leaning Palms in front of Gymnasium (44, 0.2, 74)
  const blueIsland = new THREE.Group();
  blueIsland.position.set(44, 0.2, 74);
  const blueWall = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.8, 7.1, 1.3, 28, 1, false, 0, Math.PI), 0x42565c, 0.035, registry),
    palette.stone
  );
  blueWall.position.y = 0.65;
  blueWall.rotation.y = Math.PI * 0.75;
  blueWall.castShadow = true;
  blueIsland.add(blueWall);
  const islandLawn = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.4, 0.2, 28, 1, false, 0, Math.PI), 0x3f4c31, 0.04, registry),
    palette.grass
  );
  islandLawn.position.y = 1.32;
  islandLawn.rotation.y = Math.PI * 0.75;
  blueIsland.add(islandLawn);
  for (const [px, pz] of [
    [-1.6, -1.0],
    [1.5, 0.8],
  ]) {
    const pTrk = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.22, 0.34, 6.5, 12), 0x3b2c22, 0.04, registry),
      palette.wood
    );
    pTrk.position.set(px, 4.4, pz);
    pTrk.rotation.z = px < 0 ? 0.14 : -0.18;
    pTrk.castShadow = true;
    blueIsland.add(pTrk);
    for (let f = 0; f < 5; f++) {
      const fa = (f / 5) * Math.PI * 2;
      const frond = new THREE.Mesh(
        colorizeGeometry(new THREE.CapsuleGeometry(0.32, 2.2, 6, 10).rotateZ(Math.PI / 2), 0x3f4c2f, 0.04, registry),
        palette.foliage
      );
      frond.position.set(px + Math.cos(fa) * 1.25, 7.2, pz + Math.sin(fa) * 1.25);
      frond.rotation.y = -fa;
      frond.rotation.z = -0.45;
      frond.scale.set(1, 0.42, 0.9);
      frond.castShadow = true;
      blueIsland.add(frond);
    }
  }
  combatGroup.add(blueIsland);
  combatColliders.push({ cx: 44, cz: 74, halfW: 5.5, halfD: 4.5, yawRad: 0 });

  // 6D. DAMAGED KIDAPAWAN CITY PAVILION (-24, 0.2, 84), CRACKED MULTI-COURTS (4, 0.22, 88), DBP (-36, 118) & KCDOTREMCO (-44, 154)
  const pavGroup = new THREE.Group();
  pavGroup.position.set(-24, 0.2, 84);
  const pavPad = makeTiledSlab(28, 0.5, 22, 4.5, 3.5, pavingMat);
  pavPad.position.set(0, 0.25, 0);
  pavGroup.add(pavPad);
  for (let px = -12; px <= 12; px += 6) {
    for (const pz of [-9.5, 9.5]) {
      addBox(0.85, 6.4, 0.85, px, 3.4, pz, 0x6b655c, palette.stone, { castShadow: true, parent: pavGroup });
      combatColliders.push({ cx: -24 + px, cz: 84 + pz, halfW: 0.55, halfD: 0.55, yawRad: 0 });
    }
  }
  // Caved-in & rusted pavilion roof slopes
  addBox(30.6, 0.65, 13.0, 0, 7.8, -5.6, 0x3b4d3f, palette.roof, { rx: 0.25, rz: 0.04, castShadow: true, parent: pavGroup });
  addBox(30.6, 0.65, 13.0, 0, 7.6, 5.6, 0x344338, palette.roof, { rx: -0.28, rz: -0.05, castShadow: true, parent: pavGroup });
  addBox(14, 1.4, 10, 0, 9.4, 0, 0x415445, palette.roof, { rz: 0.08, castShadow: true, parent: pavGroup });
  addBox(10, 0.5, 4.5, 0, 5.4, -11.5, 0x3b4a3e, palette.roof, { rx: 0.14, parent: pavGroup });
  combatGroup.add(pavGroup);

  addBox(14, 0.22, 30, -12, 0.11, 86, 0x615d56, palette.stone, { receiveShadow: true });
  const courtsGroup = new THREE.Group();
  courtsGroup.position.set(4, 0.22, 88);
  addBox(24, 0.3, 28, 0, 0.15, 0, 0x635e56, palette.stone, { receiveShadow: true, parent: courtsGroup });
  for (const [cx, cz] of [
    [-5.5, -6.8],
    [5.5, -6.8],
    [-5.5, 6.8],
    [5.5, 6.8],
  ]) {
    const cSurface = new THREE.Mesh(registry.trackGeo(new THREE.BoxGeometry(9.6, 0.09, 11.8)), courtMat);
    cSurface.position.set(cx, 0.33, cz);
    cSurface.receiveShadow = true;
    courtsGroup.add(cSurface);
    const pole = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 10), 0x3b4145, 0.02, registry),
      palette.metal
    );
    pole.position.set(cx, 1.35, cz - 5.6);
    pole.rotation.z = cx < 0 ? 0.22 : -0.18;
    courtsGroup.add(pole);
    addBox(1.4, 0.85, 0.12, cx, 2.3, cz - 5.4, 0x706c66, palette.stone, { rz: cx < 0 ? 0.22 : -0.18, parent: courtsGroup });
  }
  combatGroup.add(courtsGroup);

  addDetailedBuilding(-36, 118, 22, 10.5, 16, 0x568cb8, 0xf7efe0, true);
  addDetailedBuilding(-44, 154, 18, 8.2, 18, 0x4ca393, 0xf5ebd6, true);

  // =========================================================================
  // 7. East Expansion: DepEd Division Office & Overrun Pilot Elementary School Oval
  // =========================================================================
  addBox(176, 0.34, 116, 38, 0.17, 200, 0x455138, palette.grass, { receiveShadow: true });

  // DepEd Division Office L-shaped complex
  addDetailedBuilding(110, 156, 30, 8.2, 12, 0x568cb8, 0xf7efe0, false);
  addDetailedBuilding(118, 174, 12, 8.2, 26, 0x568cb8, 0xf7efe0, false);

  // Scorched Pilot Elementary School Athletic Oval at (86, 0.2, 212) — long axis along Z!
  const ovalGroup = new THREE.Group();
  ovalGroup.position.set(86, 0.2, 212);
  addBox(44, 0.22, 46, 0, 0.11, 0, 0x6e5848, palette.stone, { receiveShadow: true, parent: ovalGroup });
  for (const oz of [-23, 23]) {
    const semiTrack = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(22, 22, 0.22, 32), 0x6e5848, 0.03, registry),
      palette.stone
    );
    semiTrack.position.set(0, 0.11, oz);
    semiTrack.receiveShadow = true;
    ovalGroup.add(semiTrack);
  }
  addBox(34, 0.28, 44, 0, 0.15, 0, 0x465239, palette.grass, { receiveShadow: true, parent: ovalGroup });
  for (const oz of [-22, 22]) {
    const semiField = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(17, 17, 0.28, 32), 0x465239, 0.035, registry),
      palette.grass
    );
    semiField.position.set(0, 0.15, oz);
    semiField.receiveShadow = true;
    ovalGroup.add(semiField);
  }
  addBox(32, 0.04, 0.5, 0, 0.31, 0, 0x8d8982, palette.roadMarking, { parent: ovalGroup });
  combatGroup.add(ovalGroup);

  // Pilot Elementary School Classroom Wings
  addDetailedBuilding(24, 166, 12, 5.2, 34, 0x64748b, 0xefeae2, false);
  addDetailedBuilding(24, 218, 12, 5.2, 38, 0x2e8b57, 0xefeae2, false);
  addDetailedBuilding(-6, 172, 16, 6.0, 32, 0x2e8b57, 0xf1f5f9, false);
  addDetailedBuilding(-6, 224, 14, 5.5, 36, 0x3b82f6, 0xf1f5f9, false);
  addDetailedBuilding(-34, 198, 16, 5.5, 44, 0xa84d3c, 0xefeae2, false);
  addDetailedBuilding(-32, 244, 18, 5.5, 22, 0x64748b, 0xefeae2, false);

  // Pedestrian Overpass across M. L. Quezon Blvd at (-68, 0, 146)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-68, 0, 146);
  addBox(1.1, 6.2, 1.4, -13.8, 3.1, 0, 0x94a3b8, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(1.1, 6.2, 1.4, 13.8, 3.1, 0, 0x94a3b8, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(1.0, 6.2, 1.2, 0, 3.1, 0, 0x94a3b8, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(29.5, 0.7, 3.2, 0, 6.3, 0, 0xcbd5e1, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(29.5, 1.3, 0.25, 0, 7.2, -1.5, 0x475569, palette.metal, { parent: bridgeGroup });
  addBox(29.5, 1.3, 0.25, 0, 7.2, 1.5, 0x475569, palette.metal, { parent: bridgeGroup });
  addBox(30.2, 0.4, 3.8, 0, 9.2, 0, 0x3b82f6, palette.matte, { castShadow: true, parent: bridgeGroup });
  addBox(2.2, 0.5, 11, -15.5, 3.3, 5.2, 0x94a3b8, palette.stone, { rx: 0.54, castShadow: true, parent: bridgeGroup });
  addBox(2.2, 0.5, 11, 15.5, 3.3, -5.2, 0x94a3b8, palette.stone, { rx: -0.54, castShadow: true, parent: bridgeGroup });
  combatGroup.add(bridgeGroup);
  combatColliders.push({ cx: -81.8, cz: 146, halfW: 0.75, halfD: 0.9, yawRad: 0 });
  combatColliders.push({ cx: -54.2, cz: 146, halfW: 0.75, halfD: 0.9, yawRad: 0 });
  combatColliders.push({ cx: -68, cz: 146, halfW: 0.7, halfD: 0.8, yawRad: 0 });

  // =========================================================================
  // 8. West Expansion (Midway Hospital, CMC) & Across Quezon Blvd Urban Blocks
  // =========================================================================
  // Midway Hospital (-10, -72) with Glowing Red Cross + Allan's Bookstore (-42, -76)
  const midwayHosp = addDetailedBuilding(-10, -72, 22, 14.5, 14, 0x0f766e, 0xf6ebd2, true);
  addBox(2.6, 0.8, 0.26, 0, 12.2, 7.15, 0xef4444, palette.matte, { parent: midwayHosp });
  addBox(0.8, 2.6, 0.26, 0, 12.2, 7.15, 0xef4444, palette.matte, { parent: midwayHosp });
  addDetailedBuilding(-42, -76, 16, 8.5, 14, 0xa8382b, 0xeaeef3, false);

  // Central Mindanao Colleges (CMC) Campus at (68, -114)
  const cmcPad = new THREE.Mesh(new THREE.BoxGeometry(66, 0.28, 86), pavingMat);
  cmcPad.position.set(68, 0.14, -114);
  cmcPad.receiveShadow = true;
  combatGroup.add(cmcPad);
  addDetailedBuilding(66, -86, 46, 11.5, 14, 0x9c3b36, 0xf2eee6, false);
  addDetailedBuilding(96, -114, 14, 10.5, 58, 0x8f3c2d, 0xf2eee6, false);
  addDetailedBuilding(62, -142, 42, 10.0, 14, 0x9c3b36, 0xf2eee6, false);

  // Cracked Blue Solar Building (-104, 0.2, -4)
  const blueBldg = new THREE.Group();
  blueBldg.position.set(-104, 0.2, -4);
  addBox(28, 10.6, 11, 0, 5.3, 0, 0x6c6c6e, palette.stone, { castShadow: true, parent: blueBldg });
  addBox(29, 1.2, 12, 0, 11.0, 0, 0x263f63, palette.matte, { castShadow: true, parent: blueBldg });
  for (let bx = -11; bx <= 11; bx += 3.6) {
    const s = new THREE.Mesh(registry.trackGeo(new THREE.BoxGeometry(3.0, 0.24, 9.0)), solarMat);
    s.position.set(bx, 11.78, 0);
    s.rotation.z = (bx % 2 === 0 ? 0.12 : -0.08);
    blueBldg.add(s);
  }
  for (let wz = -3.4; wz <= 3.4; wz += 2.2) {
    queueWindow(-104 + 14.08, 0.2 + 3.5, -4 + wz, 1.6, 2.2, Math.PI / 2);
    queueWindow(-104 + 14.08, 0.2 + 7.4, -4 + wz, 1.6, 2.2, Math.PI / 2);
  }
  combatGroup.add(blueBldg);
  combatColliders.push({ cx: -104, cz: -4, halfW: 14.4, halfD: 5.8, yawRad: 0 });

  // Abandoned 6-Story Skeletal Construction Tower (-106, 0.2, 34)
  const constrGroup = new THREE.Group();
  constrGroup.position.set(-106, 0.2, 34);
  addBox(24, 22, 13, 0, 11, -6, 0x3b4047, palette.stone, { castShadow: true, parent: constrGroup });
  for (let fl = 0; fl < 6; fl++) {
    addBox(24.8, 0.55, 13.8, 0, 3.5 + fl * 3.4, -6, 0x52575e, palette.stone, { parent: constrGroup });
    for (let wz = -10.5; wz <= -1.5; wz += 3.0) {
      queueWindow(-106 + 12.1, 0.2 + 2.1 + fl * 3.4, 34 + wz, 2.0, 1.8, Math.PI / 2);
    }
  }
  addBox(22, 0.25, 18, 2, 0.12, 11, 0x5c4f43, palette.stone, { receiveShadow: true, parent: constrGroup });
  addBox(0.4, 1.8, 18.4, 13.2, 0.9, 11, 0x2f435c, palette.matte, { rz: 0.12, parent: constrGroup });
  combatGroup.add(constrGroup);
  combatColliders.push({ cx: -106, cz: 28, halfW: 12.4, halfD: 6.8, yawRad: 0 });
  combatColliders.push({ cx: -92.8, cz: 45, halfW: 0.45, halfD: 9.2, yawRad: 0 });

  // Medical Center across Quezon Blvd (-106, 202) & 4-Roof Commercial Complex (-104/-134, -142/-110)
  addDetailedBuilding(-106, 202, 24, 13.0, 26, 0xdc2626, 0xf1f5f9, true);
  [
    [-104, -142],
    [-104, -110],
    [-134, -142],
    [-134, -110],
  ].forEach(([cx, cz]) => {
    addDetailedBuilding(cx, cz, 22, 7.5, 24, 0xdce1e8, 0xf1f5f9, true);
  });

  // Surrounding Expanded Cozy Storybook Urban Fabric
  const roofPalette = [0xd27244, 0xd99b43, 0x579264, 0x5b8eb4, 0xc75d4a, 0x8c7258];
  const wallPalette = [0xf7efe0, 0xf5e9d3, 0xf9f2df, 0xf2e8d8, 0xf8f0e4];
  const urbanBlocks: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [92, -26, 22, 7.5, 20],
    [116, -24, 16, 6.5, 18],
    [94, 4, 20, 7.0, 20],
    [118, 4, 16, 6.0, 18],
    [156, -86, 20, 7.0, 22],
    [156, -124, 22, 6.5, 22],
    [158, 8, 22, 7.5, 26],
    [158, 52, 20, 8.0, 26],
    [158, 98, 22, 7.0, 24],
    [158, 158, 20, 7.5, 22],
    [158, 250, 22, 6.5, 22],
    [158, 294, 20, 6.0, 24],
    [104, 292, 24, 6.5, 22],
    [68, 292, 22, 6.0, 22],
    [28, 292, 24, 6.5, 20],
    [-14, 292, 22, 7.0, 24],
    [-42, 292, 18, 7.5, 20],
    [-10, -108, 20, 7.0, 20],
    [-40, -112, 18, 6.5, 20],
    [16, -108, 20, 6.5, 20],
    [-28, -148, 22, 6.0, 22],
    [10, -148, 22, 6.5, 22],
    [10, -204, 24, 6.0, 22],
    [-34, -204, 20, 6.5, 22],
    [66, -204, 24, 6.5, 22],
    [-106, -34, 18, 7.5, 16],
    [-136, -28, 20, 6.5, 20],
    [-138, 12, 20, 6.5, 22],
    [-140, 52, 20, 6.0, 22],
    [-106, 78, 22, 8.5, 24],
    [-106, 114, 20, 9.0, 22],
    [-106, 158, 22, 8.5, 22],
    [-106, 246, 22, 7.5, 22],
    [-106, 292, 20, 7.0, 22],
    [-142, 96, 22, 6.5, 24],
    [-142, 152, 22, 6.5, 24],
    [-142, 206, 22, 6.0, 24],
    [-142, 266, 22, 6.0, 24],
    [-106, -204, 22, 7.0, 24],
    [-142, -204, 20, 6.5, 22],
  ];
  urbanBlocks.forEach(([bx, bz, bw, bh, bd]) => {
    const rHex = roofPalette[Math.floor(rand() * roofPalette.length)];
    const wHex = wallPalette[Math.floor(rand() * wallPalette.length)];
    addDetailedBuilding(bx, bz, bw, bh, bd, rHex, wHex, rand() < 0.35);
  });

  // Flush shattered/darkened windows + sparse flickering emergency windows in 3 InstancedMesh draw calls!
  if (winFrameMatrices.length > 0) {
    const wfGeo = colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.12), 0x4b4844, 0.02, registry);
    const wfInst = new THREE.InstancedMesh(wfGeo, palette.stone, winFrameMatrices.length);
    winFrameMatrices.forEach((m, i) => wfInst.setMatrixAt(i, m));
    wfInst.instanceMatrix.needsUpdate = true;
    wfInst.computeBoundingSphere();
    combatGroup.add(wfInst);
  }
  if (darkWinMatrices.length > 0) {
    const darkWinGeo = colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.14), 0x17181c, 0.02, registry);
    const darkWinInst = new THREE.InstancedMesh(darkWinGeo, palette.metal, darkWinMatrices.length);
    darkWinMatrices.forEach((m, i) => darkWinInst.setMatrixAt(i, m));
    darkWinInst.instanceMatrix.needsUpdate = true;
    darkWinInst.computeBoundingSphere();
    combatGroup.add(darkWinInst);
  }
  if (winGlassMatrices.length > 0) {
    const wgGeo = colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.14), 0xe89448, 0.02, registry);
    const wgInst = new THREE.InstancedMesh(wgGeo, palette.windowGlow, winGlassMatrices.length);
    winGlassMatrices.forEach((m, i) => wgInst.setMatrixAt(i, m));
    wgInst.instanceMatrix.needsUpdate = true;
    wgInst.computeBoundingSphere();
    combatGroup.add(wgInst);
  }

  // =========================================================================
  // 9. Instanced Scorched Boulevard Pines & Plaza / Combat Trees
  // =========================================================================
  const pineCoords: Array<{ x: number; z: number; s: number }> = [];
  medianSegments.forEach(([z0, z1]) => {
    for (let z = z0 + 3.2; z <= z1 - 3.2; z += 5.4) {
      pineCoords.push({ x: -68, z, s: 0.96 + rand() * 0.28 });
    }
  });
  const pineTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.24, 0.38, 3.2, 12), 0x3b2c23, 0.04, registry);
  const pineT1Geo = colorizeGeometry(new THREE.ConeGeometry(2.15, 2.9, 14), 0x2b3d28, 0.05, registry);
  const pineT2Geo = colorizeGeometry(new THREE.ConeGeometry(1.62, 2.5, 14), 0x36472e, 0.05, registry);
  const pineT3Geo = colorizeGeometry(new THREE.ConeGeometry(1.08, 2.0, 12), 0x424f35, 0.04, registry);

  const pTrunks = new THREE.InstancedMesh(pineTrunkGeo, palette.wood, pineCoords.length);
  const pT1 = new THREE.InstancedMesh(pineT1Geo, palette.foliage, pineCoords.length);
  const pT2 = new THREE.InstancedMesh(pineT2Geo, palette.foliage, pineCoords.length);
  const pT3 = new THREE.InstancedMesh(pineT3Geo, palette.foliage, pineCoords.length);
  [pTrunks, pT1, pT2, pT3].forEach((m) => (m.castShadow = true));

  pineCoords.forEach((p, idx) => {
    const tiltX = (rand() - 0.5) * 0.16;
    const tiltZ = (rand() - 0.5) * 0.18;
    const charredTop = idx % 3 === 0;
    dummy.rotation.set(tiltX, idx * 0.85, tiltZ);
    dummy.scale.setScalar(p.s);
    dummy.position.set(p.x, 0.48 + 1.6 * p.s, p.z);
    dummy.updateMatrix();
    pTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.48 + 3.6 * p.s, p.z);
    dummy.updateMatrix();
    pT1.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.48 + 5.2 * p.s, p.z);
    dummy.scale.setScalar(charredTop ? 0.001 : p.s);
    dummy.updateMatrix();
    pT2.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.48 + 6.6 * p.s, p.z);
    dummy.scale.setScalar(charredTop ? 0.001 : p.s);
    dummy.updateMatrix();
    pT3.setMatrixAt(idx, dummy.matrix);
  });
  [pTrunks, pT1, pT2, pT3].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  });
  combatGroup.add(pTrunks, pT1, pT2, pT3);

  const degToRad = THREE.MathUtils.degToRad;
  const acaciaSpecs: Array<[number, number, number, number]> = [
    // Raised Top Planter Pocket Trees (3 round shade trees framing 12:00 planter bed at y=1.36)
    [Math.cos(degToRad(299)) * 23.2, 1.36, Math.sin(degToRad(299)) * 23.2, 1.12],
    [Math.cos(degToRad(311)) * 23.2, 1.36, Math.sin(degToRad(311)) * 23.2, 1.16],
    [Math.cos(degToRad(331)) * 23.2, 1.36, Math.sin(degToRad(331)) * 23.2, 1.14],
    // Raised Left-Upper Planter Shade Tree (beside Left-Upper Palm at 248 deg, y=1.32)
    [Math.cos(degToRad(247)) * 23.0, 1.32, Math.sin(degToRad(247)) * 23.0, 1.12],
    // Plaza Top-Right Corner Trees (behind pergola)
    [18, 0.48, -39, 1.15],
    [32, 0.48, -30, 1.12],
    // Plaza Left & Bottom-Left Sidewalk Trees
    [-46, 0.48, -30, 1.12],
    [-44, 0.48, 12, 1.16],
    [-44, 0.48, 22, 1.10],
    [-44, 0.48, 32, 1.12],
    // Plaza Bottom Cluster
    [-34, 0.48, 41, 1.15],
    [-26, 0.48, 41, 1.08],
    [-18, 0.48, 41, 1.12],
    [-5, 0.48, 35, 1.14],
    // Plaza Right & Bottom-Right Shade Trees
    [45, 0.48, -24, 1.15],
    [45, 0.48, 12, 1.14],
    [42, 0.48, 34, 1.16],
    [18, 0.48, 41, 1.12],
    // Combat Zone Streets & Districts
    [-44, 0.14, 72, 1.15],
    [-44, 0.14, 88, 1.1],
    [-10, 0.14, 68, 1.05],
    [12, 0.14, 68, 1.1],
    [74, 0.14, 106, 1.2],
    [74, 0.14, 118, 1.15],
    [76, 0.14, -18, 1.1],
    [84, 0.14, -44, 1.0],
    [52, 0.32, 152, 1.2],
    [52, 0.32, 178, 1.15],
    [52, 0.32, 212, 1.2],
    [52, 0.32, 244, 1.15],
    [118, 0.32, 212, 1.2],
    [118, 0.32, 246, 1.15],
    [88, 0.32, 254, 1.15],
    [-46, 0.32, 172, 1.1],
    [-46, 0.32, 222, 1.1],
    [26, 0.14, -82, 1.15],
    [26, 0.14, -132, 1.1],
    [112, 0.14, -108, 1.15],
    [-86, 0.14, -42, 0.95],
    [-86, 0.14, 18, 0.9],
    [-86, 0.14, 118, 1.0],
    [-86, 0.14, 182, 1.0],
    [-86, 0.14, 242, 1.0],
  ];

  // Smooth plump cloud-cluster storybook trees for Plaza + scorched withered canopies for Combat Zone
  const treeTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.36, 0.56, 3.8, 14), 0x8c5a3c, 0.03, registry);
  const canopyBaseGeo = colorizeGeometry(new THREE.SphereGeometry(2.35, 18, 14), 0x3f8f38, 0.035, registry);
  const canopyMidGeo = colorizeGeometry(new THREE.SphereGeometry(1.95, 16, 12), 0x5cac40, 0.035, registry);
  const canopyCrownGeo = colorizeGeometry(new THREE.SphereGeometry(1.68, 16, 12), 0x89c948, 0.03, registry);
  const orchardFruitGeo = colorizeGeometry(new THREE.SphereGeometry(0.3, 10, 8), 0xe3664b, 0.025, registry);

  const combatTreeTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.34, 0.56, 3.8, 12), 0x362820, 0.04, registry);
  const combatCanopyBaseGeo = colorizeGeometry(new THREE.SphereGeometry(2.15, 14, 10), 0x354229, 0.045, registry);
  const combatCanopyMidGeo = colorizeGeometry(new THREE.SphereGeometry(1.75, 12, 10), 0x454f30, 0.045, registry);
  const combatCanopyCrownGeo = colorizeGeometry(new THREE.SphereGeometry(1.42, 12, 10), 0x565736, 0.04, registry);

  const buildAcaciaBatch = (
    specs: Array<[number, number, number, number]>,
    targetGroup: THREE.Group,
    targetColliders: OrientedCollider[],
    withFruits: boolean,
    withered = false
  ) => {
    if (specs.length === 0) return;
    const trunks = new THREE.InstancedMesh(withered ? combatTreeTrunkGeo : treeTrunkGeo, palette.wood, specs.length);
    const cBase = new THREE.InstancedMesh(withered ? combatCanopyBaseGeo : canopyBaseGeo, palette.foliage, specs.length);
    const cLeft = new THREE.InstancedMesh(withered ? combatCanopyMidGeo : canopyMidGeo, palette.foliage, specs.length);
    const cRight = new THREE.InstancedMesh(withered ? combatCanopyMidGeo : canopyMidGeo, palette.foliage, specs.length);
    const cTop = new THREE.InstancedMesh(withered ? combatCanopyCrownGeo : canopyCrownGeo, palette.foliage, specs.length);
    trunks.name = 'tree_trunk';
    cBase.name = 'tree_foliage';
    cLeft.name = 'tree_foliage';
    cRight.name = 'tree_foliage';
    cTop.name = 'tree_foliage';
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    cBase.castShadow = true;
    cLeft.castShadow = true;
    cRight.castShadow = true;
    cTop.castShadow = true;
    cBase.receiveShadow = true;
    cLeft.receiveShadow = true;
    cRight.receiveShadow = true;
    cTop.receiveShadow = true;

    const fruitOffsets: Array<[number, number, number]> = [
      [-1.45, 4.55, 1.35],
      [1.35, 4.75, 1.2],
      [0.15, 5.85, 1.35],
      [-1.1, 4.65, -1.4],
    ];
    const fruits = withFruits
      ? new THREE.InstancedMesh(orchardFruitGeo, palette.blossomFoliage, specs.length * fruitOffsets.length)
      : null;

    specs.forEach(([ax, ay, az, as], idx) => {
      const yaw = idx * 1.15;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      dummy.position.set(ax, ay + 1.85 * as, az);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(as);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ax, ay + 4.45 * as, az);
      dummy.scale.set(as * 1.18, as * 0.86, as * 1.18);
      dummy.updateMatrix();
      cBase.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ax + (1.45 * cosY - 0.6 * sinY) * as, ay + 4.75 * as, az + (1.45 * sinY + 0.6 * cosY) * as);
      dummy.scale.set(as * 1.05, as * 0.88, as * 1.05);
      dummy.updateMatrix();
      cLeft.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ax + (-1.35 * cosY + 0.75 * sinY) * as, ay + 4.65 * as, az + (-1.35 * sinY - 0.75 * cosY) * as);
      dummy.scale.set(as * 1.0, as * 0.86, as * 1.0);
      dummy.updateMatrix();
      cRight.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ax + 0.15 * as, ay + 5.75 * as, az - 0.1 * as);
      dummy.scale.set(as * 1.08, as * 0.9, as * 1.08);
      dummy.updateMatrix();
      cTop.setMatrixAt(idx, dummy.matrix);

      if (fruits) {
        fruitOffsets.forEach(([fx, fy, fz], fi) => {
          const rx = fx * cosY - fz * sinY;
          const rz = fx * sinY + fz * cosY;
          dummy.position.set(ax + rx * as, ay + fy * as, az + rz * as);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(as * (0.9 + (fi % 2) * 0.18));
          dummy.updateMatrix();
          fruits.setMatrixAt(idx * fruitOffsets.length + fi, dummy.matrix);
        });
      }

      targetColliders.push({ cx: ax, cz: az, halfW: 0.58 * as, halfD: 0.58 * as, yawRad: 0 });
    });

    [trunks, cBase, cLeft, cRight, cTop].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    });
    targetGroup.add(trunks, cBase, cLeft, cRight, cTop);
    if (fruits) {
      fruits.instanceMatrix.needsUpdate = true;
      fruits.computeBoundingSphere();
      targetGroup.add(fruits);
    }
  };

  const parkAcaciaSpecs = acaciaSpecs.filter(([ax, , az]) => ax >= -52 && ax <= 56 && az >= -49.5 && az <= 49.5);
  const combatAcaciaSpecs = acaciaSpecs.filter(([ax, , az]) => !(ax >= -52 && ax <= 56 && az >= -49.5 && az <= 49.5));
  buildAcaciaBatch(parkAcaciaSpecs, parkGroup, lobbyColliders, false, false);
  buildAcaciaBatch(combatAcaciaSpecs, combatGroup, combatColliders, false, true);

  // =========================================================================
  // 10. Instanced Flags, Vintage Sage Lamps, Carved Oak Benches & Parked Vehicles
  // =========================================================================
  if (flagPoleMatrices.length > 0) {
    const fPoleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 10), 0xe8dcc4, 0.02, registry);
    const fFlagGeo = colorizeGeometry(new THREE.BoxGeometry(0.95, 0.55, 0.08), 0xd9614a, 0.02, registry);
    const fPoles = new THREE.InstancedMesh(fPoleGeo, palette.metal, flagPoleMatrices.length);
    const fFlags = new THREE.InstancedMesh(fFlagGeo, palette.cloth, flagBannerMatrices.length);
    fPoles.name = 'flagpole';
    fFlags.name = 'flagpole';
    flagPoleMatrices.forEach((m, i) => fPoles.setMatrixAt(i, m));
    flagBannerMatrices.forEach((m, i) => fFlags.setMatrixAt(i, m));
    fPoles.instanceMatrix.needsUpdate = true;
    fFlags.instanceMatrix.needsUpdate = true;
    fPoles.computeBoundingSphere();
    fFlags.computeBoundingSphere();
    combatGroup.add(fPoles, fFlags);
  }

  const lPoleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.11, 0.16, 4.8, 12), 0x4b745a, 0.02, registry);
  const parkPoleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.11, 0.16, 4.8, 12), 0x4b745a, 0.02, registry);
  const lHeadGeo = colorizeGeometry(new THREE.SphereGeometry(0.38, 14, 12), 0xfff3c4, 0.015, registry);
  if (combatLampMatrices.length > 0) {
    const lPoles = new THREE.InstancedMesh(lPoleGeo, palette.metal, combatLampMatrices.length);
    const lHeads = new THREE.InstancedMesh(lHeadGeo, palette.lanternGlow, combatLampHeadMatrices.length);
    lPoles.name = 'lamp_post';
    lPoles.castShadow = true;
    combatLampMatrices.forEach((m, i) => lPoles.setMatrixAt(i, m));
    combatLampHeadMatrices.forEach((m, i) => lHeads.setMatrixAt(i, m));
    lPoles.instanceMatrix.needsUpdate = true;
    lHeads.instanceMatrix.needsUpdate = true;
    lPoles.computeBoundingSphere();
    lHeads.computeBoundingSphere();
    combatGroup.add(lPoles, lHeads);
  }
  if (parkLampMatrices.length > 0) {
    const pPoles = new THREE.InstancedMesh(parkPoleGeo, palette.metal, parkLampMatrices.length);
    const pHeads = new THREE.InstancedMesh(lHeadGeo, palette.lanternGlow, parkLampHeadMatrices.length);
    pPoles.name = 'lamp_post';
    pPoles.castShadow = true;
    parkLampMatrices.forEach((m, i) => pPoles.setMatrixAt(i, m));
    parkLampHeadMatrices.forEach((m, i) => pHeads.setMatrixAt(i, m));
    pPoles.instanceMatrix.needsUpdate = true;
    pHeads.instanceMatrix.needsUpdate = true;
    pPoles.computeBoundingSphere();
    pHeads.computeBoundingSphere();
    parkGroup.add(pPoles, pHeads);
  }

  // Carved Warm Oak Park Benches with Backrests around 1.32m Circular Fountain Deck (r = 18.2m)
  const benchAnglesDeg = [315, 45, 135, 162, 202, 225];
  const benchSpecs: Array<[number, number, number]> = benchAnglesDeg.map((deg) => {
    const ang = THREE.MathUtils.degToRad(deg);
    const bx = Math.cos(ang) * 18.2;
    const bz = Math.sin(ang) * 18.2;
    return [bx, bz, Math.atan2(-bx, -bz)];
  });
  const benchGeo = colorizeGeometry(new THREE.BoxGeometry(2.1, 0.42, 0.76), 0x99633c, 0.03, registry);
  const benchBackGeo = colorizeGeometry(new THREE.BoxGeometry(2.1, 0.52, 0.16), 0x855331, 0.03, registry);
  const benchInst = new THREE.InstancedMesh(benchGeo, palette.wood, benchSpecs.length);
  const benchBackInst = new THREE.InstancedMesh(benchBackGeo, palette.wood, benchSpecs.length);
  benchInst.name = 'plaza_bench';
  benchBackInst.name = 'plaza_bench';
  benchInst.castShadow = true;
  benchInst.receiveShadow = true;
  benchBackInst.castShadow = true;
  benchSpecs.forEach(([bx, bz, byaw], idx) => {
    dummy.position.set(bx, 1.32 + 0.24, bz);
    dummy.rotation.set(0, byaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    benchInst.setMatrixAt(idx, dummy.matrix);

    const backOffX = -Math.sin(byaw) * 0.34;
    const backOffZ = -Math.cos(byaw) * 0.34;
    dummy.position.set(bx + backOffX, 1.32 + 0.62, bz + backOffZ);
    dummy.rotation.set(-0.14, byaw, 0);
    dummy.updateMatrix();
    benchBackInst.setMatrixAt(idx, dummy.matrix);
  });
  benchInst.instanceMatrix.needsUpdate = true;
  benchBackInst.instanceMatrix.needsUpdate = true;
  benchInst.computeBoundingSphere();
  benchBackInst.computeBoundingSphere();
  parkGroup.add(benchInst, benchBackInst);

  // Abandoned Damaged & Rusted Vehicles (City Hall Forecourt, Police Pad, Gym Courtyard & Osmeña Dr)
  const vehicleSpecs: Array<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    kind: 'multicab' | 'etrike' | 'suv' | 'moto';
  }> = [
    { x: 80, y: 0.34, z: 38, yaw: Math.PI / 2 + 0.32, kind: 'suv' },
    { x: 80, y: 0.34, z: 74, yaw: Math.PI / 2 - 0.28, kind: 'multicab' },
    { x: 90, y: 0.24, z: 96, yaw: 0.42, kind: 'suv' },
    { x: 35, y: 0.32, z: 86, yaw: -0.35, kind: 'suv' },
    { x: 56, y: 0.32, z: 86, yaw: 0.55, kind: 'etrike' },
    { x: -32, y: 0.14, z: -60.5, yaw: Math.PI / 2 + 0.4, kind: 'etrike' },
    { x: 10, y: 0.14, z: -60.5, yaw: Math.PI / 2 - 0.25, kind: 'multicab' },
    { x: 34, y: 0.14, z: -60.5, yaw: Math.PI / 2 + 0.85, kind: 'moto' },
  ];

  vehicleSpecs.forEach(({ x, y, z, yaw, kind }, idx) => {
    const v = new THREE.Group();
    v.position.set(x, y, z);
    v.rotation.set(0, yaw, idx % 3 === 0 ? 0.16 : -0.1);
    if (kind === 'multicab') {
      addBox(1.5, 0.85, 3.4, 0, 0.6, 0, 0x5c574f, palette.stone, { castShadow: true, parent: v });
      addBox(1.45, 0.72, 1.5, 0, 1.32, 0.85, 0x544f48, palette.stone, { castShadow: true, parent: v });
      addBox(1.3, 0.5, 0.15, 0, 1.25, 1.62, 0x1a1c20, palette.metal, { parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.85, halfD: 1.75, yawRad: yaw });
    } else if (kind === 'etrike') {
      addBox(1.3, 1.15, 2.6, 0, 0.75, 0, 0x3b4d3e, palette.matte, { castShadow: true, parent: v });
      addBox(1.34, 0.18, 2.5, 0, 1.55, 0, 0x5b574f, palette.stone, { rz: 0.12, parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.75, halfD: 1.35, yawRad: yaw });
    } else if (kind === 'suv') {
      addBox(1.8, 0.72, 4.3, 0, 0.55, 0, 0x59342d, palette.matte, { castShadow: true, parent: v });
      addBox(1.65, 0.68, 2.35, 0, 1.25, -0.2, 0x4d2e28, palette.matte, { castShadow: true, parent: v });
      addBox(1.5, 0.48, 0.2, 0, 1.2, 1.0, 0x1a1c20, palette.metal, { parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.98, halfD: 2.2, yawRad: yaw });
    } else {
      addBox(0.65, 0.75, 1.85, 0, 0.42, 0, 0x3b4248, palette.metal, { rz: 0.95, castShadow: true, parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.45, halfD: 0.95, yawRad: yaw });
    }
    combatGroup.add(v);
  });

  // Build Apocalyptic Overrun Combat Zone Set-Pieces, Gap-Filling Ruins, Monster Hives, Debris & Fires
  const combatApocalypse = buildCombatZoneApocalypse({
    combatGroup,
    palette,
    registry,
    combatColliders,
  });

  // Gentle Warm Sunlit-Lantern Fill Lights around the Kidapawan Plaza Ring (Park Lobby)
  const plazaLampLightCoords: Array<[number, number, number]> = [
    [22, 5.2, 22],
    [-22, 5.2, 22],
    [22, 5.2, -22],
    [-22, 5.2, -22],
  ];
  plazaLampLightCoords.forEach(([lx, ly, lz]) => {
    const pLight = new THREE.PointLight(0xffe9b5, 0.9, 20, 1.65);
    pLight.position.set(lx, ly, lz);
    parkGroup.add(pLight);
  });

  // Smoldering Ember-Lit Street Pools across the Overrun Combat District
  const combatLampLightSpecs: Array<[number, number, number, number]> = [
    [-68, 5.6, 0, 0xff9d54],
    [76, 5.6, 36, 0xff7b36],
    [0, 5.6, 68, 0xff8b42],
    [0, 5.6, -66, 0xff7838],
  ];
  combatLampLightSpecs.forEach(([lx, ly, lz, hex]) => {
    const cLight = new THREE.PointLight(hex, 1.25, 24, 1.6);
    cLight.position.set(lx, ly, lz);
    combatGroup.add(cLight);
  });

  // Sunlit Floating Dandelion Wisps & Blossom Petals in Kidapawan Plaza (180 GPU particles via Rust/Wasm)
  const fireflyCount = 180;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffColor = new Float32Array(fireflyCount * 3);
  const ffPhase = new Float32Array(fireflyCount);
  const ffDrift = new Float32Array(fireflyCount * 3);
  const ffSize = new Float32Array(fireflyCount);
  const ffTmpCol = new THREE.Color();
  const ffPalette = [0xfff6c4, 0xfde68a, 0xffdbe6, 0xd9f99d, 0xffffff];

  seed = wasmKernels.generateAmbientPoints(0, fireflyCount, seed);
  ffPos.set(wasmKernels.wgAmbPos.subarray(0, fireflyCount * 3));
  ffDrift.set(wasmKernels.wgAmbDrift.subarray(0, fireflyCount * 3));
  ffPhase.set(wasmKernels.wgAmbPhase.subarray(0, fireflyCount));
  ffSize.set(wasmKernels.wgAmbSize.subarray(0, fireflyCount));
  for (let i = 0; i < fireflyCount; i++) {
    ffTmpCol.setHex(ffPalette[wasmKernels.wgAmbPalIdx[i]] ?? 0xffffff);
    ffColor[i * 3] = ffTmpCol.r;
    ffColor[i * 3 + 1] = ffTmpCol.g;
    ffColor[i * 3 + 2] = ffTmpCol.b;
  }

  const fireflyGeo = registry.trackGeo(new THREE.BufferGeometry());
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  fireflyGeo.setAttribute('aColor', new THREE.BufferAttribute(ffColor, 3));
  fireflyGeo.setAttribute('aPhase', new THREE.BufferAttribute(ffPhase, 1));
  fireflyGeo.setAttribute('aDrift', new THREE.BufferAttribute(ffDrift, 3));
  fireflyGeo.setAttribute('aSize', new THREE.BufferAttribute(ffSize, 1));

  const fireflyShaderMat = registry.trackMat(createFireflyShaderMaterial(1));
  const parkFireflies = new THREE.Points(fireflyGeo, fireflyShaderMat);
  parkFireflies.frustumCulled = false;
  parkFireflies.renderOrder = 4;
  parkGroup.add(parkFireflies);

  // Rising Glowing Fire Embers & Drifting Soot Ash across Overrun Combat Streets (240 GPU particles via Rust/Wasm)
  const ashCount = 240;
  const ashPos = new Float32Array(ashCount * 3);
  const ashColor = new Float32Array(ashCount * 3);
  const ashPhase = new Float32Array(ashCount);
  const ashDrift = new Float32Array(ashCount * 3);
  const ashSize = new Float32Array(ashCount);
  const ashPalette = [0xff5e1a, 0xff9a3c, 0xef4444, 0x3b3538];

  seed = wasmKernels.generateAmbientPoints(1, ashCount, seed);
  ashPos.set(wasmKernels.wgAmbPos.subarray(0, ashCount * 3));
  ashDrift.set(wasmKernels.wgAmbDrift.subarray(0, ashCount * 3));
  ashPhase.set(wasmKernels.wgAmbPhase.subarray(0, ashCount));
  ashSize.set(wasmKernels.wgAmbSize.subarray(0, ashCount));
  for (let i = 0; i < ashCount; i++) {
    ffTmpCol.setHex(ashPalette[wasmKernels.wgAmbPalIdx[i]] ?? 0xff7a2e);
    ashColor[i * 3] = ffTmpCol.r;
    ashColor[i * 3 + 1] = ffTmpCol.g;
    ashColor[i * 3 + 2] = ffTmpCol.b;
  }

  const ashGeo = registry.trackGeo(new THREE.BufferGeometry());
  ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
  ashGeo.setAttribute('aColor', new THREE.BufferAttribute(ashColor, 3));
  ashGeo.setAttribute('aPhase', new THREE.BufferAttribute(ashPhase, 1));
  ashGeo.setAttribute('aDrift', new THREE.BufferAttribute(ashDrift, 3));
  ashGeo.setAttribute('aSize', new THREE.BufferAttribute(ashSize, 1));

  const ashShaderMat = registry.trackMat(createApocalypseAshShaderMaterial(1));
  const combatAsh = new THREE.Points(ashGeo, ashShaderMat);
  combatAsh.frustumCulled = false;
  combatAsh.renderOrder = 4;
  combatGroup.add(combatAsh);

  // ---------------- COZY FLOATING SKY GARDEN PVP ARENA (32m x 32m symmetrical duel deck) ----------------
  const arenaStoneGeo = colorizeGeometry(new THREE.BoxGeometry(32, 1.4, 32, 4, 1, 4), 0xeddcc2, 0.025, registry);
  scaleGeometryUVs(arenaStoneGeo, 6, 6);
  const arenaStoneMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: palette.textures.courtyardTile,
      roughness: 0.84,
      metalness: 0.02,
      flatShading: false,
    })
  );
  const arenaDeck = new THREE.Mesh(arenaStoneGeo, arenaStoneMat);
  arenaDeck.position.set(0, -0.7, 0);
  arenaDeck.receiveShadow = true;
  pvpArenaGroup.add(arenaDeck);

  // Smooth sculpted sunlit sandstone & mossy underside island keel
  const arenaKeelGeo = colorizeGeometry(new THREE.CylinderGeometry(16.2, 4.4, 8.8, 28, 2), 0xc7a37e, 0.03, registry);
  const arenaKeel = new THREE.Mesh(arenaKeelGeo, palette.stone);
  arenaKeel.position.set(0, -5.8, 0);
  pvpArenaGroup.add(arenaKeel);

  // Inner inlaid warm terracotta combat courtyard + center golden crest
  const arenaInnerGeo = colorizeGeometry(new THREE.BoxGeometry(26.4, 0.12, 26.4), 0xf4e6ce, 0.02, registry);
  scaleGeometryUVs(arenaInnerGeo, 5, 5);
  const arenaInner = new THREE.Mesh(arenaInnerGeo, arenaStoneMat);
  arenaInner.position.set(0, 0.01, 0);
  arenaInner.receiveShadow = true;
  pvpArenaGroup.add(arenaInner);

  const arenaCenterRing = new THREE.Mesh(
    registry.trackGeo(new THREE.RingGeometry(4.4, 4.95, 48).rotateX(-Math.PI / 2)),
    registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd98a3c,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  arenaCenterRing.position.set(0, 0.09, 0);
  pvpArenaGroup.add(arenaCenterRing);

  // Coral-amber knockout boundary warning perimeter (13.2m -> 16m edge)
  const warnBorderMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe66552,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const edgeBars: Array<[number, number, number, number]> = [
    [0, -15.65, 32, 0.65],
    [0, 15.65, 32, 0.65],
    [-15.65, 0, 0.65, 30.7],
    [15.65, 0, 0.65, 30.7],
  ];
  for (const [bx, bz, bw, bd] of edgeBars) {
    const bar = new THREE.Mesh(registry.trackGeo(new THREE.PlaneGeometry(bw, bd).rotateX(-Math.PI / 2)), warnBorderMat);
    bar.position.set(bx, 0.1, bz);
    pvpArenaGroup.add(bar);
  }

  // 4 symmetrical smooth sandstone corner columns with floating gilded sun-orbs
  const arenaPillarGeo = colorizeGeometry(new THREE.CylinderGeometry(0.68, 0.94, 4.4, 20), 0xf4e7d2, 0.025, registry);
  const arenaCrystalGeo = colorizeGeometry(new THREE.SphereGeometry(0.68, 18, 14), 0xffe49e, 0.02, registry);
  const arenaCrystalMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffdf8c,
      emissive: 0xe09f3e,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.18,
      flatShading: false,
    })
  );
  const arenaCrystals: THREE.Mesh[] = [];
  const corners: Array<[number, number]> = [
    [-14.6, -14.6],
    [14.6, -14.6],
    [-14.6, 14.6],
    [14.6, 14.6],
  ];
  for (const [cx, cz] of corners) {
    const pillar = new THREE.Mesh(arenaPillarGeo, palette.stone);
    pillar.position.set(cx, 2.2, cz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    pvpArenaGroup.add(pillar);

    const crys = new THREE.Mesh(arenaCrystalGeo, arenaCrystalMat);
    crys.position.set(cx, 5.5, cz);
    pvpArenaGroup.add(crys);
    arenaCrystals.push(crys);
  }

  // Fluffy smooth cotton-white storybook sky clouds drifting beneath the floating arena
  const cloudGeo = registry.trackGeo(new THREE.SphereGeometry(3.2, 16, 12));
  const cloudMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe6f4fb,
      emissiveIntensity: 0.35,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: false,
      transparent: true,
      opacity: 0.86,
    })
  );
  const arenaCloudGroup = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const rad = 16 + (i % 4) * 11;
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.position.set(Math.cos(ang) * rad, -13 - (i % 3) * 4.5, Math.sin(ang) * rad);
    cloud.scale.set(2.4 + (i % 3) * 0.9, 0.58, 1.8 + (i % 2) * 0.8);
    arenaCloudGroup.add(cloud);
  }
  pvpArenaGroup.add(arenaCloudGroup);

  function setActiveZone(zone: PlayZone): void {
    parkGroup.visible = zone === 'park_lobby';
    combatGroup.visible = zone === 'combat_zone';
    pvpArenaGroup.visible = zone === 'pvp_arena';
  }

  function setFountainVisualTier(tier: number): void {
    fountainTier = Math.max(0, Math.min(4, Math.floor(tier)));
    const tierColors = [0x7fd4b8, 0x52c4b8, 0xf6c453, 0xf29f4b, 0xf28db2];
    const col = tierColors[fountainTier] ?? 0x7fd4b8;
    plazaAuraMat.uniforms.uColor.value.setHex(col);
    shardCrystalMat.color.setHex(col);
    shardCrystalMat.emissive.setHex(col);
    shardCrystalMat.emissiveIntensity = 0.42 + fountainTier * 0.14;
    fCentralJet.scale.set(1 + fountainTier * 0.10, 1 + fountainTier * 0.16, 1 + fountainTier * 0.10);
    fCentralCrown.scale.set(1 + fountainTier * 0.05, 1 + fountainTier * 0.14, 1 + fountainTier * 0.05);
    milestoneRing.visible = fountainTier >= 2;
    milestoneRingMat.color.setHex(col);
    milestoneRingMat.opacity = fountainTier >= 4 ? 0.5 : fountainTier >= 3 ? 0.36 : 0.24;
  }

  function triggerFountainPulse(colorHex = 0xf59e0b): void {
    fountainPulseColor = colorHex;
    fountainPulseTimer = 0.85;
    surgeRing.visible = true;
    surgeRingMat.color.setHex(fountainPulseColor);
  }

  function setReturnPortalActive(active: boolean): void {
    returnPortalFieldMat.uniforms.uColor.value.setHex(active ? 0x10b981 : 0x38bdf8);
    returnPortalFieldMat.uniforms.uSecondaryColor.value.setHex(active ? 0xa7f3d0 : 0xbae6fd);
    returnPortalFieldMat.uniforms.uOpacity.value = active ? 0.85 : 0.35;
    returnPortalFieldMat.uniforms.uActive.value = active ? 1.0 : 0.25;
    returnPortalRingMat.color.setHex(active ? 0x10b981 : 0x38bdf8);
    returnPortalRingMat.opacity = active ? 0.62 : 0.24;
    returnPortalFloorRing.scale.setScalar(active ? 1.18 : 0.92);
  }

  function setBeaconPositions(bountyPos: [number, number] | null, eventPos: [number, number] | null): void {
    if (bountyPos) {
      bountyBeacon.group.visible = true;
      bountyBeacon.group.position.set(bountyPos[0], 0, bountyPos[1]);
    } else {
      bountyBeacon.group.visible = false;
    }
    if (eventPos) {
      eventBeacon.group.visible = true;
      eventBeacon.group.position.set(eventPos[0], 0, eventPos[1]);
    } else {
      eventBeacon.group.visible = false;
    }
  }

  function setPixelRatio(dpr: number): void {
    const clamped = Math.min(2, Math.max(1, dpr));
    fireflyShaderMat.uniforms.uPixelRatio.value = clamped;
    ashShaderMat.uniforms.uPixelRatio.value = clamped;
  }

  function updateWorld(elapsed: number, dt = 0.016): void {
    if (parkGroup.visible) {
      wasmKernels.stepFountainDrops(dropCount, elapsed);
      (fountainDrops.instanceMatrix.array as Float32Array).set(
        wasmKernels.fMatOut.subarray(0, dropCount * 16)
      );
      fountainDrops.instanceMatrix.needsUpdate = true;

      // Smooth fading concentric ripple waves radiating from cascade & jet splash zones
      for (let i = 0; i < 2; i++) {
        const rp = (elapsed * 0.52 + i * 0.5) % 1;
        rippleMats[i].uniforms.uProgress.value = rp;
        rippleDiscs[i].scale.setScalar(2.05 + rp * 1.35);
      }
      const upperRp = (elapsed * 0.72) % 1;
      rippleMats[2].uniforms.uProgress.value = upperRp;
      rippleDiscs[2].scale.setScalar(0.55 + upperRp * 0.75);

      // Gentle rhythmic water-pressure breathing on central plume & tulip crown
      const pressureWave = 1 + Math.sin(elapsed * 2.85) * 0.04 + Math.sin(elapsed * 6.2) * 0.018;
      const baseXZ = 1 + fountainTier * 0.1;
      const baseY = 1 + fountainTier * 0.16;
      fCentralJet.scale.set(baseXZ, baseY * pressureWave, baseXZ);
      fCentralCrown.scale.set(
        1 + fountainTier * 0.05,
        (1 + fountainTier * 0.14) * (0.98 + pressureWave * 0.02),
        1 + fountainTier * 0.05
      );
      fountainGlowLight.intensity = 1.08 + Math.sin(elapsed * 3.1) * 0.09;

      // Orbiting Apo Shard Crystals around fountain (0, 4, 8, 12, or 16 crystals depending on tier)
      const activeShards = fountainTier * 4;
      wasmKernels.stepFountainShards(maxShardCrystals, activeShards, elapsed, fountainTier);
      (fountainShardsInst.instanceMatrix.array as Float32Array).set(
        wasmKernels.fMatOut.subarray(0, maxShardCrystals * 16)
      );
      fountainShardsInst.instanceMatrix.needsUpdate = true;

      if (fountainPulseTimer > 0) {
        fountainPulseTimer = Math.max(0, fountainPulseTimer - dt);
        const prog = 1 - fountainPulseTimer / 0.85;
        surgeRing.scale.setScalar(1 + prog * 6.5);
        surgeRingMat.opacity = Math.max(0, (1 - prog) * 0.78);
        if (fountainPulseTimer === 0) surgeRing.visible = false;
      }

      exitPortalFloorRing.scale.setScalar(0.95 + Math.sin(elapsed * 3.2) * 0.08);
      plazaAuraMat.uniforms.uTime.value = elapsed;
      fairyMistMat.uniforms.uTime.value = elapsed;
      waterShaderMat.uniforms.uTime.value = elapsed;
      midWaterShaderMat.uniforms.uTime.value = elapsed;
      upperWaterShaderMat.uniforms.uTime.value = elapsed;
      streamCurtainMat.uniforms.uTime.value = elapsed;
      streamJetMat.uniforms.uTime.value = elapsed;
      streamPlumeMat.uniforms.uTime.value = elapsed;
      mistShaderMat.uniforms.uTime.value = elapsed;
      exitPortalFieldMat.uniforms.uTime.value = elapsed;
      fireflyShaderMat.uniforms.uTime.value = elapsed;
    }

    if (combatGroup.visible) {
      if (bountyBeacon.group.visible) {
        bountyBeacon.ring.scale.setScalar(0.9 + Math.sin(elapsed * 3.4) * 0.14);
      }
      if (eventBeacon.group.visible) {
        eventBeacon.ring.scale.setScalar(0.9 + Math.cos(elapsed * 4.2) * 0.16);
      }
      returnPortalFloorRing.scale.setScalar(0.96 + Math.sin(elapsed * 3.0) * 0.1);
      returnPortalFieldMat.uniforms.uTime.value = elapsed;
      ashShaderMat.uniforms.uTime.value = elapsed;
      combatApocalypse.update(elapsed);
    }

    if (pvpArenaGroup.visible) {
      warnBorderMat.opacity = 0.42 + Math.sin(elapsed * 4.2) * 0.18;
      arenaCloudGroup.rotation.y = elapsed * 0.025;
      for (let i = 0; i < arenaCrystals.length; i++) {
        const c = arenaCrystals[i];
        c.rotation.y = elapsed * 1.4 + i;
        c.position.y = 5.5 + Math.sin(elapsed * 2.4 + i * 1.5) * 0.35;
      }
    }
  }

  fountainDrops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fountainShardsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  setActiveZone('park_lobby');
  setFountainVisualTier(0);
  updateWorld(0, 0.016);

  // Freeze static architectural & terrain world matrices so scene.updateMatrixWorld() skips static meshes every frame
  const dynamicObjects = new Set<THREE.Object3D>([
    worldGroup,
    parkGroup,
    combatGroup,
    pvpArenaGroup,
    arenaCloudGroup,
    ...arenaCrystals,
    fountainGroup,
    fountainDrops,
    fountainShardsInst,
    fCentralJet,
    fCentralCrown,
    fTierCascade,
    fSplashMist,
    sprayCrown,
    sprayCrownInner,
    milestoneRing,
    surgeRing,
    exitPortalFloorRing,
    returnPortalFloorRing,
    parkFireflies,
    combatAsh,
    bountyBeacon.group,
    bountyBeacon.ring,
    eventBeacon.group,
    eventBeacon.ring,
    ...rippleDiscs,
    ...lods,
    ...combatApocalypse.dynamicObjects,
  ]);
  for (let i = 0; i < lods.length; i++) {
    for (let c = 0; c < lods[i].children.length; c++) {
      dynamicObjects.add(lods[i].children[c]);
    }
  }
  worldGroup.updateMatrixWorld(true);
  worldGroup.traverse((obj) => {
    if (!dynamicObjects.has(obj)) {
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
    }
  });

  return {
    colliders: lobbyColliders,
    lobbyColliders,
    combatColliders,
    lods,
    fountainDrops,
    setActiveZone,
    setFountainVisualTier,
    triggerFountainPulse,
    setReturnPortalActive,
    setBeaconPositions,
    setPixelRatio,
    updateWorld,
  };
}
