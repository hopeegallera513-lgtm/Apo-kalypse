import * as THREE from 'three';
import {
  COMBAT_RETURN_PORTAL,
  KIDAPAWAN_ROADS,
  OrientedCollider,
  PARK_EXIT_PORTAL,
  PlayZone,
} from './constants';
import { applyAtmosphereGrading, colorizeGeometry, MaterialPalette, ResourceRegistry } from './materials';
import {
  createApocalypseAshShaderMaterial,
  createFairyMistShaderMaterial,
  createFireflyShaderMaterial,
  createPlazaAuraShaderMaterial,
  createPortalFieldShaderMaterial,
  createWaterShaderMaterial,
} from './shaders';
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
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(16, 16, 224, 224);
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(28, 28, 200, 200);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 208, 208);
  ctx.beginPath();
  ctx.moveTo(24, 128);
  ctx.lineTo(232, 128);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(128, 128, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0369a1';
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

function makePavingTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d6cbb8';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(71, 62, 54, 0.2)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = registry.trackTex(new THREE.CanvasTexture(c));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  worldGroup.add(parkGroup);
  worldGroup.add(combatGroup);
  scene.add(worldGroup);

  const dummy = new THREE.Object3D();

  // Deterministic PRNG so procedural blocks & gardens stay identical across runs
  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Shared textured architectural materials (mobile-optimized, atmosphere-graded)
  const solarMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: makeSolarTexture(registry),
        roughness: 0.26,
        metalness: 0.45,
        flatShading: true,
      })
    ),
    palette.atmosphereUniforms
  );
  const courtMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: makeCourtTexture(registry),
        roughness: 0.72,
        metalness: 0.04,
        flatShading: true,
      })
    ),
    palette.atmosphereUniforms
  );
  const pavingMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: makePavingTexture(registry),
        roughness: 0.88,
        metalness: 0.02,
        flatShading: true,
      })
    ),
    palette.atmosphereUniforms
  );

  // Unit pyramid with 45 deg Y rotation baked in so non-uniform scaling creates crisp hip/gable roofs
  const unitPyramidGeoCache = new Map<number, THREE.BufferGeometry>();
  const getPyramidGeo = (hex: number): THREE.BufferGeometry => {
    let g = unitPyramidGeoCache.get(hex);
    if (!g) {
      const raw = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
      raw.rotateY(Math.PI / 4);
      g = colorizeGeometry(raw, hex, 0.04, registry);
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
    const geo = colorizeGeometry(new THREE.BoxGeometry(w, h, d), color, opts?.jitter ?? 0.035, registry);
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
  // 1. Expanded Highland Valley Floor & Cozy Dusk District Turf
  // =========================================================================
  addBox(1200, 2.0, 1200, 10, -1.1, 40, 0x456b38, palette.foliage, {
    receiveShadow: true,
    jitter: 0.025,
    parent: worldGroup,
  });
  addBox(440, 0.28, 600, 8, -0.02, 45, 0x578342, palette.foliage, {
    receiveShadow: true,
    jitter: 0.03,
    parent: worldGroup,
  });

  // =========================================================================
  // 2. Distant Mount Apo Dusk-Shaded Highland Horizon
  // =========================================================================
  const mountainGroup = new THREE.Group();
  const peaks: Array<[number, number, number, number, number]> = [
    [360, -260, 150, 112, 0x52587a],
    [410, -80, 175, 134, 0x474e6d],
    [410, 140, 165, 106, 0x505677],
    [390, 340, 160, 92, 0x48506e],
    [200, -400, 155, 86, 0x565d7f],
    [-70, -410, 145, 70, 0x4d5472],
  ];
  peaks.forEach(([mx, mz, rad, ph, col], idx) => {
    const body = new THREE.Mesh(
      colorizeGeometry(new THREE.ConeGeometry(rad, ph, 7), col, 0.05, registry, 3.2),
      palette.stone
    );
    body.position.set(mx, ph * 0.45 - 4, mz);
    body.rotation.y = idx * 0.9;
    body.scale.set(1.25, 1, 0.94);
    mountainGroup.add(body);

    if (ph >= 100) {
      const capH = ph * 0.26;
      const cap = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(rad * 0.28, capH, 7), 0x9498b8, 0.025, registry, 0.7),
        palette.stone
      );
      cap.position.set(mx, ph * 0.8 - 4, mz);
      cap.rotation.y = idx * 0.9;
      cap.scale.set(1.25, 1, 0.94);
      mountainGroup.add(cap);
    }
  });
  worldGroup.add(mountainGroup);

  // =========================================================================
  // 3. Expanded Arterial Road Network, Medians, Planters & Roundabout
  // =========================================================================
  const dashMatrices: THREE.Matrix4[] = [];
  const crosswalkMatrices: THREE.Matrix4[] = [];

  for (const road of KIDAPAWAN_ROADS) {
    const isHwy = road.id === 'quezon_blvd';
    const roadCol = isHwy ? 0x353b44 : 0x3f4650;
    const [x1, z1] = road.points[0];
    const [x2, z2] = road.points[1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;

    addBox(road.carriagewayWidth, 0.18, len + 2, mx, 0.06, mz, roadCol, palette.stone, {
      yawRad: yaw,
      receiveShadow: true,
      jitter: 0.015,
    });

    const ux = dx / (len || 1);
    const uz = dz / (len || 1);

    if (isHwy) {
      // Raised concrete sidewalks flanking M. L. Quezon Blvd
      addBox(2.8, 0.28, len + 2, -54, 0.14, mz, 0xd6cfc2, palette.stone, { receiveShadow: true, jitter: 0.02 });
      addBox(2.8, 0.28, len + 2, -82, 0.14, mz, 0xd6cfc2, palette.stone, { receiveShadow: true, jitter: 0.02 });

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
      // Raised curbs along horizontal/vertical arterial streets
      if (Math.abs(dz) < 1) {
        addBox(len + 2, 0.24, 0.6, mx, 0.12, mz - road.carriagewayWidth / 2 - 0.3, 0xd6cfc2, palette.stone, {
          receiveShadow: true,
        });
        addBox(len + 2, 0.24, 0.6, mx, 0.12, mz + road.carriagewayWidth / 2 + 0.3, 0xd6cfc2, palette.stone, {
          receiveShadow: true,
        });
      } else if (Math.abs(dx) < 1) {
        addBox(0.6, 0.24, len + 2, mx - road.carriagewayWidth / 2 - 0.3, 0.12, mz, 0xd6cfc2, palette.stone, {
          receiveShadow: true,
        });
        addBox(0.6, 0.24, len + 2, mx + road.carriagewayWidth / 2 + 0.3, 0.12, mz, 0xd6cfc2, palette.stone, {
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
    addBox(3.6, 0.34, segLen, -68, 0.19, cz, 0xd6cfc2, palette.stone, { castShadow: true, jitter: 0.02 });
    addBox(2.6, 0.4, segLen - 1, -68, 0.23, cz, 0x4b7f36, palette.foliage, { jitter: 0.035 });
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
    const dashGeo = colorizeGeometry(new THREE.BoxGeometry(0.32, 0.04, 3.4), 0xf1f5f9, 0.01, registry);
    const dashInst = new THREE.InstancedMesh(dashGeo, palette.roadMarking, dashMatrices.length);
    dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    combatGroup.add(dashInst);
  }

  if (crosswalkMatrices.length > 0) {
    const cwGeo = colorizeGeometry(new THREE.BoxGeometry(0.82, 0.04, 3.6), 0xf1f5f9, 0.01, registry);
    const cwInst = new THREE.InstancedMesh(cwGeo, palette.roadMarking, crosswalkMatrices.length);
    crosswalkMatrices.forEach((m, i) => cwInst.setMatrixAt(i, m));
    cwInst.instanceMatrix.needsUpdate = true;
    cwInst.computeBoundingSphere();
    combatGroup.add(cwInst);
  }

  // Tomas Claudio St Center Hedge Planters, Alternating Flagpoles & Warm Dusk Lamps + Marker Monument
  const tcPlanterXs: number[] = [];
  for (let tx = -44; tx <= 46; tx += 7.5) {
    if (Math.abs(tx) < 3.5 || Math.abs(tx - 36) < 3.2) continue;
    tcPlanterXs.push(tx);
  }
  const planterCurbGeo = colorizeGeometry(new THREE.BoxGeometry(4.2, 0.44, 2.2), 0xd6cfc2, 0.025, registry);
  const planterHedgeGeo = colorizeGeometry(new THREE.BoxGeometry(3.6, 0.65, 1.6), 0x3f7b30, 0.045, registry);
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
      dummy.position.set(tx, 2.8, 56);
      dummy.updateMatrix();
      flagPoleMatrices.push(dummy.matrix.clone());

      dummy.position.set(tx + 0.48, 4.65, 56);
      dummy.rotation.set(0, 0.14, 0);
      dummy.updateMatrix();
      flagBannerMatrices.push(dummy.matrix.clone());
    } else {
      dummy.position.set(tx, 2.95, 56);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      combatLampMatrices.push(dummy.matrix.clone());

      dummy.position.set(tx, 5.55, 56);
      dummy.updateMatrix();
      combatLampHeadMatrices.push(dummy.matrix.clone());
    }
  });
  pCurbs.instanceMatrix.needsUpdate = true;
  pHedges.instanceMatrix.needsUpdate = true;
  pCurbs.computeBoundingSphere();
  pHedges.computeBoundingSphere();
  combatGroup.add(pCurbs, pHedges);

  // Tomas Claudio West White Marker Monument (-48, y, 56)
  addBox(1.5, 2.2, 1.4, -48, 1.25, 56, 0xf1ece1, palette.stone, { castShadow: true, collider: true });
  const markerCrest = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.65, 0.65, 0.5, 10).rotateZ(Math.PI / 2), 0xfbbf24, 0.02, registry),
    palette.lanternGlow
  );
  markerCrest.position.set(-48, 2.55, 56);
  combatGroup.add(markerCrest);

  // Roundabout at (64, 0, 56)
  const rbAsphalt = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(12.2, 12.4, 0.2, 24), 0x3b424c, 0.02, registry),
    palette.stone
  );
  rbAsphalt.position.set(64, 0.07, 56);
  rbAsphalt.receiveShadow = true;
  combatGroup.add(rbAsphalt);

  const rbCurb = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.2, 6.6, 0.48, 20), 0xd6cfc2, 0.025, registry),
    palette.stone
  );
  rbCurb.position.set(64, 0.24, 56);
  rbCurb.castShadow = true;
  rbCurb.receiveShadow = true;
  combatGroup.add(rbCurb);

  const rbTurf = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(5.2, 5.4, 0.58, 20), 0x4f9038, 0.04, registry),
    palette.foliage
  );
  rbTurf.position.set(64, 0.3, 56);
  rbTurf.receiveShadow = true;
  combatGroup.add(rbTurf);

  const rbPedestal = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.1, 1.5, 1.6, 10), 0xebe6dc, 0.03, registry),
    palette.stone
  );
  rbPedestal.position.set(64, 1.25, 56);
  rbPedestal.castShadow = true;
  combatGroup.add(rbPedestal);

  const rbSpire = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.1, 0.16, 8.5, 6), 0xe2e8f0, 0.02, registry),
    palette.metal
  );
  rbSpire.position.set(64, 5.6, 56);
  combatGroup.add(rbSpire);

  const rbGem = new THREE.Mesh(
    colorizeGeometry(new THREE.OctahedronGeometry(0.95, 0), 0xfef08a, 0.02, registry),
    palette.lanternGlow
  );
  rbGem.position.set(64, 10.2, 56);
  combatGroup.add(rbGem);
  combatColliders.push({ cx: 64, cz: 56, halfW: 5.8, halfD: 5.8, yawRad: 0 });

  // =========================================================================
  // 4. Kidapawan City Plaza Safe Zone & 5-Step 360° Fountain Complex
  // =========================================================================
  const plazaGroup = new THREE.Group();
  parkGroup.add(plazaGroup);

  // Main Plaza Emerald Dusk Lawn Terrace (x: [-52, 56], z: [-49.5, 49.5])
  addBox(108, 0.48, 99, 2, 0.24, 0, 0x5c963d, palette.foliage, {
    receiveShadow: true,
    jitter: 0.04,
    parent: plazaGroup,
  });

  // Perimeter Paved Sidewalks using procedural grid paving texture
  const pTop = new THREE.Mesh(new THREE.BoxGeometry(108, 0.52, 4.5), pavingMat);
  pTop.position.set(2, 0.26, -47.2);
  pTop.receiveShadow = true;
  const pBot = new THREE.Mesh(new THREE.BoxGeometry(108, 0.52, 4.5), pavingMat);
  pBot.position.set(2, 0.26, 47.2);
  pBot.receiveShadow = true;
  const pRight = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.52, 99), pavingMat);
  pRight.position.set(53.8, 0.26, 0);
  pRight.receiveShadow = true;
  const pLeft = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.52, 99), pavingMat);
  pLeft.position.set(-49.6, 0.26, 0);
  pLeft.receiveShadow = true;
  plazaGroup.add(pTop, pBot, pRight, pLeft);

  // Four Cardinal Walkways radiating from central fountain terrace
  const wWest = new THREE.Mesh(new THREE.BoxGeometry(34, 0.56, 18), pavingMat);
  wWest.position.set(-33, 0.28, 0);
  wWest.receiveShadow = true;
  const wEast = new THREE.Mesh(new THREE.BoxGeometry(34, 0.56, 8), pavingMat);
  wEast.position.set(36, 0.28, 0);
  wEast.receiveShadow = true;
  const wNorth = new THREE.Mesh(new THREE.BoxGeometry(8, 0.56, 32), pavingMat);
  wNorth.position.set(0, 0.28, -32);
  wNorth.receiveShadow = true;
  const wSouth = new THREE.Mesh(new THREE.BoxGeometry(8, 0.56, 32), pavingMat);
  wSouth.position.set(0, 0.28, 32);
  wSouth.receiveShadow = true;
  plazaGroup.add(wWest, wEast, wNorth, wSouth);

  // Complete 360° Concentric 5-Step Terrace Ring stepping up to 1.32m Star Deck
  const stepSpecs: ReadonlyArray<{ r: number; h: number; col: number }> = [
    { r: 29.9, h: 0.54, col: 0xcac2b4 },
    { r: 28.0, h: 0.68, col: 0xd8d0c3 },
    { r: 26.1, h: 0.85, col: 0xcac2b4 },
    { r: 24.2, h: 1.04, col: 0xdcd4c6 },
    { r: 22.3, h: 1.24, col: 0xe6ded1 },
  ];
  stepSpecs.forEach((st) => {
    const cyl = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(st.r, st.r + 0.14, st.h, 32), st.col, 0.022, registry),
      palette.stone
    );
    cyl.position.set(0, st.h / 2, 0);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    plazaGroup.add(cyl);
  });

  // Top 1.32m Fountain Deck
  const starDeck = new THREE.Mesh(new THREE.CylinderGeometry(20.2, 20.2, 1.32, 32), pavingMat);
  starDeck.position.set(0, 0.66, 0);
  starDeck.receiveShadow = true;
  plazaGroup.add(starDeck);

  // 8-Point Radial Star Paved Inlay atop the 1.32m Central Fountain Apron
  const starGeo = colorizeGeometry(new THREE.ConeGeometry(3.8, 0.06, 3), 0xb8ad9b, 0.02, registry);
  const starInst = new THREE.InstancedMesh(starGeo, palette.stone, 8);
  starInst.receiveShadow = true;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    dummy.position.set(Math.cos(ang) * 15.8, 1.33, Math.sin(ang) * 15.8);
    dummy.rotation.set(0, -ang + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1.35);
    dummy.updateMatrix();
    starInst.setMatrixAt(i, dummy.matrix);
  }
  starInst.instanceMatrix.needsUpdate = true;
  starInst.computeBoundingSphere();
  plazaGroup.add(starInst);

  // Triple-Globe Plaza Lamps around outer amphitheater edge (r = 28.2m)
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const lx = Math.cos(ang) * 28.2;
    const lz = Math.sin(ang) * 28.2;
    dummy.position.set(lx, 0.65 + 2.2, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    parkLampMatrices.push(dummy.matrix.clone());

    dummy.position.set(lx, 0.65 + 4.9, lz);
    dummy.updateMatrix();
    parkLampHeadMatrices.push(dummy.matrix.clone());

    dummy.position.set(lx + 0.55, 0.65 + 4.5, lz);
    dummy.scale.setScalar(0.76);
    dummy.updateMatrix();
    parkLampHeadMatrices.push(dummy.matrix.clone());

    dummy.position.set(lx - 0.55, 0.65 + 4.5, lz);
    dummy.scale.setScalar(0.76);
    dummy.updateMatrix();
    parkLampHeadMatrices.push(dummy.matrix.clone());
  }

  // Central Whole Octagonal Fountain at (0, 1.32, 0)
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 1.32, 0);

  const fHedgeCollar = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(11.4, 11.8, 0.72, 8), 0x3b762a, 0.04, registry),
    palette.foliage
  );
  fHedgeCollar.position.y = 0.36;
  fHedgeCollar.rotation.y = Math.PI / 8;
  fHedgeCollar.castShadow = true;
  fHedgeCollar.receiveShadow = true;
  fountainGroup.add(fHedgeCollar);

  const fRim = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(10.0, 10.3, 1.15, 8), 0xebe3d5, 0.03, registry),
    palette.stone
  );
  fRim.position.y = 0.58;
  fRim.rotation.y = Math.PI / 8;
  fRim.castShadow = true;
  fRim.receiveShadow = true;
  fountainGroup.add(fRim);

  const fInnerPool = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(8.9, 8.9, 1.18, 8), 0x0369a1, 0.025, registry),
    palette.stone
  );
  fInnerPool.position.y = 0.59;
  fInnerPool.rotation.y = Math.PI / 8;
  fountainGroup.add(fInnerPool);

  const fWater = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(8.5, 8.5, 0.14, 8), 0x0284c7, 0.025, registry),
    palette.water
  );
  fWater.position.y = 1.14;
  fWater.rotation.y = Math.PI / 8;
  fountainGroup.add(fWater);

  // Shimmering animated water caustics & ripples surface shader over fountain pool
  const waterShaderMat = registry.trackMat(createWaterShaderMaterial(0x083b6e, 0x67e8f9));
  const fWaterSurface = new THREE.Mesh(
    registry.trackGeo(new THREE.CircleGeometry(8.45, 24).rotateX(-Math.PI / 2)),
    waterShaderMat
  );
  fWaterSurface.position.y = 1.225;
  fWaterSurface.renderOrder = 2;
  fountainGroup.add(fWaterSurface);

  // Bioluminescent fairy cyan glow radiating from the Sacred Fountain basin
  const fountainGlowLight = new THREE.PointLight(0x38bdf8, 3.4, 29, 1.4);
  fountainGlowLight.position.set(0, 4.4, 0);
  fountainGroup.add(fountainGlowLight);

  // Concentric Chrome Jet Rings matching HTML map
  [5.8, 3.4, 1.4].forEach((rad) => {
    const ring = new THREE.Mesh(
      colorizeGeometry(new THREE.TorusGeometry(rad, 0.16, 6, 8).rotateX(Math.PI / 2), 0x94a3b8, 0.02, registry),
      palette.metal
    );
    ring.position.y = 1.24;
    ring.rotation.y = Math.PI / 8;
    fountainGroup.add(ring);
  });

  const fPedestal = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.15, 1.55, 1.35, 8), 0xf1ece1, 0.03, registry),
    palette.stone
  );
  fPedestal.position.y = 1.35;
  fPedestal.castShadow = true;
  fountainGroup.add(fPedestal);

  const fTierBowl = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(2.6, 1.6, 0.45, 8), 0xe8dfd0, 0.03, registry),
    palette.stone
  );
  fTierBowl.position.y = 2.15;
  fTierBowl.castShadow = true;
  fountainGroup.add(fTierBowl);

  const sprayJetGeo = colorizeGeometry(new THREE.ConeGeometry(0.28, 1.95, 5), 0xe0f2fe, 0.02, registry);
  const sprayCrown = new THREE.InstancedMesh(sprayJetGeo, palette.water, 12);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    dummy.position.set(Math.cos(ang) * 4.5, 2.05, Math.sin(ang) * 4.5);
    dummy.rotation.set(0, -ang, 0.18);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    sprayCrown.setMatrixAt(i, dummy.matrix);
  }
  sprayCrown.instanceMatrix.needsUpdate = true;
  sprayCrown.computeBoundingSphere();
  fountainGroup.add(sprayCrown);

  const fCentralJet = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(0.55, 3.2, 6), 0xe0f2fe, 0.02, registry),
    palette.water
  );
  fCentralJet.position.y = 3.55;
  fountainGroup.add(fCentralJet);

  const rippleDiscs: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const rMesh = new THREE.Mesh(
      colorizeGeometry(new THREE.RingGeometry(2.2, 2.6, 20).rotateX(-Math.PI / 2), 0xbae6fd, 0.02, registry),
      palette.water
    );
    rMesh.position.y = 1.23;
    fountainGroup.add(rMesh);
    rippleDiscs.push(rMesh);
  }

  // Safe-zone animated arcane sanctuary aura ring around fountain
  const plazaAuraMat = registry.trackMat(createPlazaAuraShaderMaterial(0x38bdf8));
  const plazaAuraGeo = registry.trackGeo(new THREE.PlaneGeometry(25, 25, 1, 1).rotateX(-Math.PI / 2));
  const plazaAuraMesh = new THREE.Mesh(plazaAuraGeo, plazaAuraMat);
  plazaAuraMesh.position.y = 0.22;
  fountainGroup.add(plazaAuraMesh);

  // Ground-hugging dreamy fairy sanctuary mist around the plaza amphitheater & lawns
  const fairyMistMat = registry.trackMat(createFairyMistShaderMaterial());
  const fairyMistMesh = new THREE.Mesh(
    registry.trackGeo(new THREE.PlaneGeometry(78, 78, 1, 1).rotateX(-Math.PI / 2)),
    fairyMistMat
  );
  fairyMistMesh.position.set(0, 1.48, 0);
  fairyMistMesh.renderOrder = 3;
  plazaGroup.add(fairyMistMesh);

  plazaGroup.add(fountainGroup);
  lobbyColliders.push({ cx: 0, cz: 0, halfW: 10.6, halfD: 10.6, yawRad: 0 });

  // Evolving 3D Sacred Fountain Upgrade Visuals (Tier 0..4 crystals, milestone halo rings & surge wave)
  let fountainTier = 0;
  let fountainPulseTimer = 0;
  let fountainPulseColor = 0xf59e0b;

  const shardCrystalMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.45,
      flatShading: true,
    })
  );
  const shardCrystalGeo = colorizeGeometry(new THREE.OctahedronGeometry(0.46, 0), 0x7dd3fc, 0.04, registry);
  const maxShardCrystals = 16;
  const fountainShardsInst = new THREE.InstancedMesh(shardCrystalGeo, shardCrystalMat, maxShardCrystals);
  fountainShardsInst.frustumCulled = false;
  fountainGroup.add(fountainShardsInst);

  const milestoneRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const milestoneRing = new THREE.Mesh(
    registry.trackGeo(new THREE.RingGeometry(10.8, 12.1, 32).rotateX(-Math.PI / 2)),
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
    registry.trackGeo(new THREE.RingGeometry(2.5, 3.6, 32).rotateX(-Math.PI / 2)),
    surgeRingMat
  );
  surgeRing.position.y = 1.45;
  surgeRing.visible = false;
  fountainGroup.add(surgeRing);

  // Animated water droplets
  const dropCount = 20;
  const dropGeo = colorizeGeometry(new THREE.OctahedronGeometry(0.22, 0), 0xe0f2fe, 0.02, registry);
  const fountainDrops = new THREE.InstancedMesh(dropGeo, palette.water, dropCount);
  fountainDrops.frustumCulled = false;
  parkGroup.add(fountainDrops);

  // Linear Hedge & Flowerbeds flanking West Promenade (x = -42, z = ±24)
  for (const side of [-1, 1]) {
    const hz = side * 24;
    addBox(2.6, 0.62, 22, -42, 0.72, hz, 0xd6cfc2, palette.stone, {
      castShadow: true,
      collider: true,
      colliderTarget: 'lobby',
      parent: plazaGroup,
    });
    for (let f = -9; f <= 9; f += 3) {
      const bush = new THREE.Mesh(
        colorizeGeometry(
          new THREE.DodecahedronGeometry(0.76, 0),
          f % 6 === 0 ? 0xf59e0b : 0x3b782c,
          0.045,
          registry
        ),
        f % 6 === 0 ? palette.lanternGlow : palette.foliage
      );
      bush.position.set(-42, 1.32, hz + f);
      bush.castShadow = true;
      plazaGroup.add(bush);
    }
  }

  // Colorful 9-Letter "KIDAPAWAN" Monument + City Seal Medallion + White-Rose Garden (22, 0.52, -24)
  const signGroup = new THREE.Group();
  signGroup.position.set(22, 0.52, -24);
  signGroup.rotation.y = -Math.PI * 0.25;
  plazaGroup.add(signGroup);

  addBox(26, 1.35, 3.1, 0, 0.675, 0, 0xebe6dc, palette.stone, { castShadow: true, parent: signGroup });
  addBox(25, 0.36, 2.35, 0, 1.48, 0, 0x334155, palette.metal, { parent: signGroup });
  // City Seal Medallion on Left
  const sealOuter = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(2.0, 2.0, 0.55, 14).rotateX(Math.PI / 2), 0xf8fafc, 0.02, registry),
    palette.stone
  );
  sealOuter.position.set(-11.4, 3.2, 0);
  const sealMid = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.42, 1.42, 0.65, 12).rotateX(Math.PI / 2), 0x2563eb, 0.02, registry),
    palette.matte
  );
  sealMid.position.set(-11.4, 3.2, 0);
  const sealCore = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.68, 0.68, 0.72, 8).rotateX(Math.PI / 2), 0xfbbf24, 0.02, registry),
    palette.lanternGlow
  );
  sealCore.position.set(-11.4, 3.2, 0);
  signGroup.add(sealOuter, sealMid, sealCore);

  const letterColors = [0x1d4ed8, 0x0284c7, 0x06b6d4, 0xf59e0b, 0xef4444, 0x16a34a, 0xeab308, 0xec4899, 0xdc2626];
  letterColors.forEach((col, idx) => {
    const lx = -7.6 + idx * 2.25;
    addBox(1.65, 3.05, 0.76, lx, 3.2, 0, col, palette.matte, { castShadow: true, parent: signGroup });
    addBox(1.18, 0.55, 0.86, lx, 4.86, 0, 0xf8fafc, palette.stone, { parent: signGroup });
  });
  colliders.push({ cx: 22, cz: -24, halfW: 12.8, halfD: 1.7, yawRad: -Math.PI * 0.25 });
  void colliders;
  lobbyColliders.push({ cx: 22, cz: -24, halfW: 12.8, halfD: 1.7, yawRad: -Math.PI * 0.25 });

  // Fenced White-Rose Garden Bed in front of KIDAPAWAN sign
  addBox(22, 0.16, 10.2, 0, 0.08, 7.2, 0x4d8e35, palette.foliage, { receiveShadow: true, parent: signGroup });
  addBox(22.4, 0.68, 0.2, 0, 0.45, 12.4, 0x64748b, palette.metal, { parent: signGroup });
  const rosePositions: Array<[number, number, number]> = [];
  for (let rx = -9.2; rx <= 9.2; rx += 1.85) {
    for (let rz = 3.2; rz <= 11.2; rz += 1.8) {
      rosePositions.push([rx, 0.32, rz]);
    }
  }
  const roseGeo = colorizeGeometry(new THREE.OctahedronGeometry(0.28, 0), 0xfefce8, 0.02, registry);
  const roseInst = new THREE.InstancedMesh(roseGeo, palette.stone, rosePositions.length);
  rosePositions.forEach(([rx, ry, rz], idx) => {
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(0, idx * 1.3, 0);
    dummy.scale.setScalar(0.9 + (idx % 3) * 0.12);
    dummy.updateMatrix();
    roseInst.setMatrixAt(idx, dummy.matrix);
  });
  roseInst.instanceMatrix.needsUpdate = true;
  roseInst.computeBoundingSphere();
  signGroup.add(roseInst);

  // Plaza Mayor's Office / Tourism Building with Pitched Roof & Rooftop Solar Grid at (28, 0.48, 28)
  const officeGroup = new THREE.Group();
  officeGroup.position.set(28, 0.48, 28);
  plazaGroup.add(officeGroup);
  addBox(11, 4.2, 14, 0, 2.1, 0, 0xeae2d2, palette.stone, { castShadow: true, parent: officeGroup });
  addBox(6.8, 0.46, 15.2, -3.1, 5.15, 0, 0x9c3b2f, palette.matte, { rz: 0.28, castShadow: true, parent: officeGroup });
  addBox(6.8, 0.46, 15.2, 3.1, 5.15, 0, 0x8a3227, palette.matte, { rz: -0.28, castShadow: true, parent: officeGroup });
  const sol1 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 11.2), solarMat);
  sol1.position.set(-2.9, 5.58, 0);
  sol1.rotation.z = 0.28;
  const sol2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.18, 11.2), solarMat);
  sol2.position.set(2.9, 5.58, 0);
  sol2.rotation.z = -0.28;
  officeGroup.add(sol1, sol2);
  [-4, 0, 4].forEach((wz) => {
    addBox(0.24, 1.6, 1.5, -5.56, 2.1, wz, 0xfef08a, palette.windowGlow, { parent: officeGroup });
  });
  lobbyColliders.push({ cx: 28, cz: 28, halfW: 5.7, halfD: 7.2, yawRad: 0 });

  // Mint-Green Wall & Wrought-Iron Fence along Park Plaza perimeter (sealing off North/East/South while keeping West Exit Portal open)
  const addMintFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) return;
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    addBox(0.32, 0.92, len, mx, 0.52, mz, 0x74b88e, palette.stone, {
      yawRad: yaw,
      collider: true,
      colliderTarget: 'lobby',
      parent: parkGroup,
    });
    addBox(0.12, 0.85, len, mx, 1.42, mz, 0x263238, palette.metal, { yawRad: yaw, parent: parkGroup });
    const count = Math.max(2, Math.floor(len / 8) + 1);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      addBox(0.55, 2.05, 0.55, x1 + dx * t, 1.02, z1 + dz * t, 0x74b88e, palette.stone, {
        castShadow: true,
        parent: parkGroup,
      });
    }
  };
  addMintFenceSpan(-51.5, 49.4, -4.5, 49.4);
  addMintFenceSpan(4.5, 49.4, 32.5, 49.4);
  addMintFenceSpan(39.5, 49.4, 55.8, 49.4);
  addMintFenceSpan(55.8, -49.2, 55.8, -4.5);
  addMintFenceSpan(55.8, 4.5, 55.8, 49.4);
  addMintFenceSpan(-51.5, -49.2, 55.8, -49.2);
  addBox(0.35, 1.1, 36, -52.2, 0.9, -29.5, 0xcbd5e1, palette.stone, {
    collider: true,
    colliderTarget: 'lobby',
    parent: parkGroup,
  });
  addBox(0.35, 1.1, 36, -52.2, 0.9, 29.5, 0xcbd5e1, palette.stone, {
    collider: true,
    colliderTarget: 'lobby',
    parent: parkGroup,
  });
  // Invisible barrier bars across visual North/East/South gate gaps so Lobby remains strictly a safe enclosure
  lobbyColliders.push({ cx: 0, cz: 49.6, halfW: 6, halfD: 0.6, yawRad: 0 });
  lobbyColliders.push({ cx: 36, cz: 49.6, halfW: 5, halfD: 0.6, yawRad: 0 });
  lobbyColliders.push({ cx: 56.0, cz: 0, halfW: 0.6, halfD: 6, yawRad: 0 });
  lobbyColliders.push({ cx: -52.4, cz: 0, halfW: 0.4, halfD: 12, yawRad: 0 });

  // Park Exit Gate Portal at West Promenade (-49.2, 0)
  const exitPortalGroup = new THREE.Group();
  exitPortalGroup.position.set(PARK_EXIT_PORTAL.x, 0.56, PARK_EXIT_PORTAL.z);
  addBox(1.1, 5.2, 1.1, 0, 2.6, -4.4, 0x334155, palette.metal, { castShadow: true, parent: exitPortalGroup });
  addBox(1.1, 5.2, 1.1, 0, 2.6, 4.4, 0x334155, palette.metal, { castShadow: true, parent: exitPortalGroup });
  addBox(1.3, 0.95, 10.2, 0, 5.4, 0, 0xd97706, palette.lanternGlow, { parent: exitPortalGroup });
  const exitPortalFieldMat = registry.trackMat(
    createPortalFieldShaderMaterial(0xf59e0b, 0xfef08a, 0.78)
  );
  const exitPortalRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const exitPortalField = new THREE.Mesh(registry.trackGeo(new THREE.PlaneGeometry(7.8, 4.8)), exitPortalFieldMat);
  exitPortalField.rotation.y = Math.PI / 2;
  exitPortalField.position.set(0, 2.55, 0);
  const exitPortalFloorRing = new THREE.Mesh(
    registry.trackGeo(new THREE.RingGeometry(2.6, 3.3, 24).rotateX(-Math.PI / 2)),
    exitPortalRingMat
  );
  exitPortalFloorRing.position.set(0, 0.08, 0);
  exitPortalGroup.add(exitPortalField, exitPortalFloorRing);
  parkGroup.add(exitPortalGroup);

  // Combat Zone Exterior Perimeter Seal around hidden Park area + Combat Return Portal at (-57.2, 0)
  combatColliders.push({ cx: 2, cz: 0, halfW: 54.4, halfD: 50.0, yawRad: 0 });
  addBox(108, 1.2, 99, 2, 0.6, 0, 0x3b444f, palette.stone, { receiveShadow: true, parent: combatGroup });
  addBox(108.6, 2.0, 1.2, 2, 1.0, -49.6, 0x64748b, palette.metal, { parent: combatGroup });
  addBox(108.6, 2.0, 1.2, 2, 1.0, 49.6, 0x64748b, palette.metal, { parent: combatGroup });
  addBox(1.2, 2.0, 99.2, -52.2, 1.0, 0, 0x64748b, palette.metal, { parent: combatGroup });
  addBox(1.2, 2.0, 99.2, 56.2, 1.0, 0, 0x64748b, palette.metal, { parent: combatGroup });

  const returnPortalGroup = new THREE.Group();
  returnPortalGroup.position.set(COMBAT_RETURN_PORTAL.x, 0.25, COMBAT_RETURN_PORTAL.z);
  addBox(1.0, 4.8, 1.0, 0, 2.4, -3.6, 0x1e293b, palette.metal, { castShadow: true, parent: returnPortalGroup });
  addBox(1.0, 4.8, 1.0, 0, 2.4, 3.6, 0x1e293b, palette.metal, { castShadow: true, parent: returnPortalGroup });
  addBox(1.2, 0.85, 8.4, 0, 4.95, 0, 0x0ea5e9, palette.water, { parent: returnPortalGroup });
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
    registry.trackGeo(new THREE.RingGeometry(2.3, 3.0, 24).rotateX(-Math.PI / 2)),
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
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const beam = new THREE.Mesh(registry.trackGeo(new THREE.CylinderGeometry(0.45, 0.95, 34, 8, 1, true)), beamMat);
    beam.position.y = 17;
    const ring = new THREE.Mesh(
      registry.trackGeo(new THREE.RingGeometry(2.8, 3.4, 24).rotateX(-Math.PI / 2)),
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

  // Osmeña Dr Corner Steps & Terracotta-Roofed Plaza Food Stalls along z = -49.2
  addBox(5.5, 0.65, 5.0, -50.2, 0.35, -49.5, 0xd6cfc2, palette.stone, { receiveShadow: true });
  for (let sx = -36; sx <= 34; sx += 10) {
    if (Math.abs(sx) < 6.5) continue;
    const stall = new THREE.Group();
    stall.position.set(sx, 0.2, -49.2);
    addBox(6.5, 2.6, 4.2, 0, 1.3, 0, 0xefe9de, palette.stone, { castShadow: true, parent: stall });
    addBox(2.8, 1.0, 0.16, 0, 1.5, -2.14, 0xfef08a, palette.windowGlow, { parent: stall });
    const pyr = new THREE.Mesh(getPyramidGeo(0xc95b36), palette.matte);
    pyr.position.y = 3.3;
    pyr.scale.set(7.1, 1.4, 4.8);
    pyr.castShadow = true;
    stall.add(pyr);
    combatGroup.add(stall);
    combatColliders.push({ cx: sx, cz: -49.2, halfW: 3.3, halfD: 2.15, yawRad: 0 });
  }

  // =========================================================================
  // 5. Batched Detailed Building System (Instanced Windows/Frames for 60 FPS!)
  // =========================================================================
  const winGlassMatrices: THREE.Matrix4[] = [];
  const winFrameMatrices: THREE.Matrix4[] = [];

  const queueWindow = (wx: number, wy: number, wz: number, sw: number, sh: number, rotY: number) => {
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sw, sh, 1);
    dummy.updateMatrix();
    winGlassMatrices.push(dummy.matrix.clone());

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

    // Grounded foundation plinth & subtle dusk stone mass
    addBox(w + 1.0, 0.36, d + 1.0, 0, 0.18, 0, 0xa8b0ba, palette.stone, { receiveShadow: true, parent: g });
    addBox(w, h, d, 0, h / 2 + 0.2, 0, wallHex, palette.stone, { castShadow: true, parent: g });

    // Horizontal story stringcourses & top cornice
    const floors = Math.max(1, Math.min(5, Math.floor(h / 3.6)));
    for (let fl = 1; fl < floors; fl++) {
      addBox(w + 0.32, 0.26, d + 0.32, 0, 0.2 + fl * 3.5, 0, 0xd0d6df, palette.stone, { parent: g });
    }
    addBox(w + 0.62, 0.4, d + 0.62, 0, h + 0.2, 0, 0xd0d6df, palette.stone, { parent: g });

    if (isFlat) {
      addBox(w + 0.48, 0.82, d + 0.48, 0, h + 0.62, 0, roofHex, palette.matte, { castShadow: true, parent: g });
      if (h >= 8) {
        addBox(w * 0.24, 2.0, d * 0.24, w * 0.18, h + 1.9, -d * 0.16, 0xd8dee6, palette.stone, { parent: g });
        addBox(2.0, 1.0, 1.6, -w * 0.22, h + 1.4, d * 0.18, 0x7c8694, palette.metal, { parent: g });
      }
    } else {
      const rh = Math.min(3.8, h * 0.44);
      const pyr = new THREE.Mesh(getPyramidGeo(roofHex), palette.matte);
      pyr.position.y = h + rh / 2 + 0.32;
      pyr.scale.set(w + 1.15, rh, d + 1.15);
      pyr.castShadow = true;
      g.add(pyr);
    }

    // Ground-floor entrance canopy + warm lit entry door
    addBox(Math.min(5.0, w * 0.35), 0.28, 1.7, 0, 2.95, d / 2 + 0.85, roofHex, palette.matte, { parent: g });
    queueWindow(x, 0.14 + 1.6, z + d / 2 + 0.08, Math.min(3.0, w * 0.22), 2.3, 0);

    // Batch 4-sided warm amber lit dusk windows into global instanced arrays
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

  const chPave = new THREE.Mesh(new THREE.BoxGeometry(40, 0.34, 62), pavingMat);
  chPave.position.set(-4, 0.17, 0);
  chPave.receiveShadow = true;
  hallHi.add(chPave);

  addBox(17.2, 0.85, 51.2, 2, 0.42, 0, 0xcbd5e1, palette.stone, { receiveShadow: true, parent: hallHi });
  addBox(16, 10.6, 50, 2, 5.6, 0, 0xf1ece3, palette.stone, { castShadow: true, parent: hallHi });
  addBox(17.4, 0.72, 51.4, 2, 11.1, 0, 0xdce1e8, palette.stone, { parent: hallHi });
  addBox(16.8, 0.4, 50.6, 2, 5.7, 0, 0xcbd5e1, palette.stone, { parent: hallHi });
  addBox(0.45, 0.88, 50.6, -6.4, 11.8, 0, 0xe8ecf2, palette.stone, { parent: hallHi });

  // Central Projecting Neoclassical Portico + Columns + Tiered Steps + Pediment
  addBox(6.5, 11.4, 16.8, -7.5, 5.8, 0, 0xf8f6f2, palette.stone, { castShadow: true, parent: hallHi });
  queueWindow(94 - 10.8, 0.2 + 2.6, 56, 3.8, 3.6, Math.PI / 2);
  queueWindow(94 - 10.8, 0.2 + 7.8, 56, 3.8, 2.2, Math.PI / 2);
  for (let cz = -6.2; cz <= 6.2; cz += 2.48) {
    addBox(1.15, 0.7, 1.15, -10.9, 0.7, cz, 0xdce1e8, palette.stone, { parent: hallHi });
    const colMesh = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.4, 0.48, 9.2, 10), 0xf8fafc, 0.02, registry),
      palette.stone
    );
    colMesh.position.set(-10.9, 5.5, cz);
    colMesh.castShadow = true;
    hallHi.add(colMesh);
    addBox(1.2, 0.55, 1.2, -10.9, 10.3, cz, 0xe5e7eb, palette.stone, { parent: hallHi });
  }
  for (let st = 0; st < 3; st++) {
    addBox(1.4 + st * 1.1, 0.35, 14 + st * 1.2, -12.0 - st * 0.55, 0.9 - st * 0.28, 0, 0xd6d3cb, palette.stone, {
      parent: hallHi,
    });
  }
  const pediment = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.1, 9.2, 3.8, 3).rotateY(Math.PI / 2), 0xe8e2d5, 0.025, registry),
    palette.stone
  );
  pediment.position.set(-8.4, 13.0, 0);
  pediment.castShadow = true;
  hallHi.add(pediment);

  // Ribbed Maroon Central Dome + Lit Drum Windows + Golden Finial Spire
  const chDrum = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.6, 3.4, 16), 0xf1ece3, 0.025, registry),
    palette.stone
  );
  chDrum.position.set(-1, 12.4, 0);
  hallHi.add(chDrum);
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    queueWindow(94 - 1 + Math.cos(ang) * 6.5, 0.2 + 12.5, 56 + Math.sin(ang) * 6.5, 0.95, 1.65, -ang + Math.PI / 2);
  }
  const chDome = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(6.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x8c312e, 0.035, registry),
    palette.matte
  );
  chDome.position.set(-1, 13.8, 0);
  chDome.castShadow = true;
  hallHi.add(chDome);

  const chLantern = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.15, 1.35, 2.2, 8), 0xf1f5f9, 0.02, registry),
    palette.stone
  );
  chLantern.position.set(-1, 20.5, 0);
  hallHi.add(chLantern);
  const chCupola = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(1.35, 1.9, 8), 0x8c312e, 0.03, registry),
    palette.matte
  );
  chCupola.position.set(-1, 22.4, 0);
  hallHi.add(chCupola);
  const chFinial = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.12, 2.2, 6), 0xfbbf24, 0.02, registry),
    palette.lanternGlow
  );
  chFinial.position.set(-1, 24.2, 0);
  hallHi.add(chFinial);

  for (const wz of [-16.5, 16.5]) {
    addBox(16.6, 1.8, 17, 2, 11.8, wz, 0xa84d3c, palette.matte, { castShadow: true, parent: hallHi });
    for (let sz = -5.4; sz <= 5.4; sz += 3.6) {
      const sl1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 2.9), solarMat);
      sl1.position.set(-1.5, 12.9, wz + sz);
      sl1.rotation.z = 0.15;
      const sl2 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 2.9), solarMat);
      sl2.position.set(5.2, 12.9, wz + sz);
      sl2.rotation.z = -0.15;
      hallHi.add(sl1, sl2);
    }
    for (let fz = -6; fz <= 6; fz += 3.0) {
      queueWindow(94 - 6.08, 0.2 + 3.6, 56 + wz + fz, 1.45, 2.2, Math.PI / 2);
      queueWindow(94 - 6.08, 0.2 + 7.8, 56 + wz + fz, 1.45, 2.2, Math.PI / 2);
    }
  }
  hallLod.addLevel(hallHi, 0);

  const hallLo = new THREE.Group();
  addBox(16, 10.6, 50, 2, 5.5, 0, 0xf1ece3, palette.stone, { parent: hallLo });
  const chDomeLo = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(6.35, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x8c312e, 0.03, registry),
    palette.matte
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
  const gymPad = new THREE.Mesh(new THREE.BoxGeometry(32, 0.28, 52), pavingMat);
  gymPad.position.set(0, 0.14, -4);
  gymPad.receiveShadow = true;
  gymHi.add(gymPad);
  addBox(26, 9.2, 36, 0, 4.7, 4, 0xf1ece3, palette.stone, { castShadow: true, parent: gymHi });
  for (let gz = -10; gz <= 18; gz += 7) {
    addBox(26.7, 9.2, 0.9, 0, 4.7, gz, 0xdde1e7, palette.stone, { parent: gymHi });
  }
  addBox(14.8, 0.7, 37.6, -6.5, 10.6, 4, 0xa84d3c, palette.matte, { rz: 0.24, castShadow: true, parent: gymHi });
  addBox(14.8, 0.7, 37.6, 6.5, 10.6, 4, 0x8f3c2d, palette.matte, { rz: -0.24, castShadow: true, parent: gymHi });
  addBox(1.1, 0.5, 37.8, 0, 12.2, 4, 0xe2e8f0, palette.stone, { parent: gymHi });
  addBox(26, 6.4, 7.5, 0, 3.3, -17.5, 0xeceae4, palette.stone, { castShadow: true, parent: gymHi });
  const gymArch = new THREE.Mesh(
    colorizeGeometry(
      new THREE.CylinderGeometry(5.2, 5.2, 1.4, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
      0xf8fafc,
      0.02,
      registry
    ),
    palette.stone
  );
  gymArch.position.set(6.5, 6.5, -20.8);
  gymHi.add(gymArch);
  addBox(8.5, 4.2, 2.2, -2.5, 2.2, -21.8, 0x1f7a72, palette.matte, { castShadow: true, parent: gymHi });
  for (let gz = -7; gz <= 15; gz += 7) {
    queueWindow(46 - 13.1, 0.2 + 6.4, 108 + gz, 3.1, 1.75, Math.PI / 2);
    queueWindow(46 + 13.1, 0.2 + 6.4, 108 + gz, 3.1, 1.75, Math.PI / 2);
  }
  gymLod.addLevel(gymHi, 0);

  const gymLo = new THREE.Group();
  addBox(26, 9.5, 42, 0, 4.8, 0, 0xf1ece3, palette.stone, { parent: gymLo });
  addBox(27, 1.2, 38, 0, 10.2, 4, 0xa84d3c, palette.matte, { parent: gymLo });
  gymLod.addLevel(gymLo, 145);
  combatGroup.add(gymLod);
  lods.push(gymLod);
  combatColliders.push({ cx: 46, cz: 109, halfW: 13.4, halfD: 21.8, yawRad: 0 });

  // Curved Sky-Blue Retaining Wall & Dual Palm Island in front of Gymnasium (44, 0.2, 74)
  const blueIsland = new THREE.Group();
  blueIsland.position.set(44, 0.2, 74);
  const blueWall = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.8, 7.1, 1.3, 16, 1, false, 0, Math.PI), 0x38bdf8, 0.03, registry),
    palette.matte
  );
  blueWall.position.y = 0.65;
  blueWall.rotation.y = Math.PI * 0.75;
  blueWall.castShadow = true;
  blueIsland.add(blueWall);
  const islandLawn = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.4, 0.2, 16, 1, false, 0, Math.PI), 0x528f34, 0.04, registry),
    palette.foliage
  );
  islandLawn.position.y = 1.32;
  islandLawn.rotation.y = Math.PI * 0.75;
  blueIsland.add(islandLawn);
  for (const [px, pz] of [
    [-1.6, -1.0],
    [1.5, 0.8],
  ]) {
    const pTrk = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.22, 0.34, 6.5, 7), 0x7c5a44, 0.04, registry),
      palette.matte
    );
    pTrk.position.set(px, 4.4, pz);
    pTrk.castShadow = true;
    blueIsland.add(pTrk);
    for (let f = 0; f < 6; f++) {
      const fa = (f / 6) * Math.PI * 2;
      addBox(2.8, 0.16, 0.68, px + Math.cos(fa) * 1.25, 7.5, pz + Math.sin(fa) * 1.25, 0x357c30, palette.foliage, {
        yawRad: -fa,
        rz: -0.28,
        parent: blueIsland,
      });
    }
  }
  combatGroup.add(blueIsland);
  combatColliders.push({ cx: 44, cz: 74, halfW: 5.5, halfD: 4.5, yawRad: 0 });

  // 6D. KIDAPAWAN CITY PAVILION (-24, 0.2, 84), MULTI-COURTS (4, 0.22, 88), DBP (-36, 118) & KCDOTREMCO (-44, 154)
  const pavGroup = new THREE.Group();
  pavGroup.position.set(-24, 0.2, 84);
  const pavPad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.5, 22), pavingMat);
  pavPad.position.set(0, 0.25, 0);
  pavPad.receiveShadow = true;
  pavGroup.add(pavPad);
  for (let px = -12; px <= 12; px += 6) {
    for (const pz of [-9.5, 9.5]) {
      addBox(0.85, 6.4, 0.85, px, 3.4, pz, 0xf1ece3, palette.stone, { castShadow: true, parent: pavGroup });
      combatColliders.push({ cx: -24 + px, cz: 84 + pz, halfW: 0.55, halfD: 0.55, yawRad: 0 });
    }
  }
  addBox(30.6, 0.65, 13.0, 0, 7.9, -5.6, 0x4ca678, palette.matte, { rx: 0.22, castShadow: true, parent: pavGroup });
  addBox(30.6, 0.65, 13.0, 0, 7.9, 5.6, 0x408e66, palette.matte, { rx: -0.22, castShadow: true, parent: pavGroup });
  addBox(14, 1.4, 10, 0, 9.6, 0, 0x58b887, palette.matte, { castShadow: true, parent: pavGroup });
  addBox(10, 0.5, 4.5, 0, 5.6, -11.5, 0x4da075, palette.matte, { parent: pavGroup });
  combatGroup.add(pavGroup);

  addBox(14, 0.22, 30, -12, 0.11, 86, 0xb8a488, palette.stone, { receiveShadow: true });
  const courtsGroup = new THREE.Group();
  courtsGroup.position.set(4, 0.22, 88);
  addBox(24, 0.3, 28, 0, 0.15, 0, 0xeaeff5, palette.stone, { receiveShadow: true, parent: courtsGroup });
  for (const [cx, cz] of [
    [-5.5, -6.8],
    [5.5, -6.8],
    [-5.5, 6.8],
    [5.5, 6.8],
  ]) {
    const cSurface = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.09, 11.8), courtMat);
    cSurface.position.set(cx, 0.33, cz);
    cSurface.receiveShadow = true;
    courtsGroup.add(cSurface);
    const pole = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 5), 0x475569, 0.02, registry),
      palette.metal
    );
    pole.position.set(cx, 1.4, cz - 5.6);
    courtsGroup.add(pole);
    addBox(1.4, 0.85, 0.12, cx, 2.4, cz - 5.4, 0xf8fafc, palette.stone, { parent: courtsGroup });
  }
  combatGroup.add(courtsGroup);

  addDetailedBuilding(-36, 118, 22, 10.5, 16, 0x1d4ed8, 0xf1f5f9, true);
  addDetailedBuilding(-44, 154, 18, 8.2, 18, 0x0f766e, 0xedeae4, true);

  // =========================================================================
  // 7. East Expansion: DepEd Division Office & Pilot Elementary School Oval
  // =========================================================================
  addBox(176, 0.34, 116, 38, 0.17, 200, 0x6ba045, palette.foliage, { receiveShadow: true });

  // DepEd Division Office L-shaped complex
  addDetailedBuilding(110, 156, 30, 8.2, 12, 0x2563eb, 0xf1f5f9, false);
  addDetailedBuilding(118, 174, 12, 8.2, 26, 0x2563eb, 0xf1f5f9, false);

  // Pilot Elementary School Athletic Oval at (86, 0.2, 212) — long axis along Z!
  const ovalGroup = new THREE.Group();
  ovalGroup.position.set(86, 0.2, 212);
  addBox(44, 0.22, 46, 0, 0.11, 0, 0xd8d0c2, palette.stone, { receiveShadow: true, parent: ovalGroup });
  for (const oz of [-23, 23]) {
    const semiTrack = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(22, 22, 0.22, 20), 0xd8d0c2, 0.025, registry),
      palette.stone
    );
    semiTrack.position.set(0, 0.11, oz);
    semiTrack.receiveShadow = true;
    ovalGroup.add(semiTrack);
  }
  addBox(34, 0.28, 44, 0, 0.15, 0, 0x569636, palette.foliage, { receiveShadow: true, parent: ovalGroup });
  for (const oz of [-22, 22]) {
    const semiField = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(17, 17, 0.28, 20), 0x569636, 0.035, registry),
      palette.foliage
    );
    semiField.position.set(0, 0.15, oz);
    semiField.receiveShadow = true;
    ovalGroup.add(semiField);
  }
  addBox(32, 0.04, 0.5, 0, 0.31, 0, 0xf8fafc, palette.roadMarking, { parent: ovalGroup });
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

  // Blue Solar Building (-104, 0.2, -4)
  const blueBldg = new THREE.Group();
  blueBldg.position.set(-104, 0.2, -4);
  addBox(28, 10.6, 11, 0, 5.3, 0, 0xedeff3, palette.stone, { castShadow: true, parent: blueBldg });
  addBox(29, 1.2, 12, 0, 11.0, 0, 0x2563eb, palette.matte, { castShadow: true, parent: blueBldg });
  for (let bx = -11; bx <= 11; bx += 3.6) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.24, 9.0), solarMat);
    s.position.set(bx, 11.78, 0);
    blueBldg.add(s);
  }
  for (let wz = -3.4; wz <= 3.4; wz += 2.2) {
    queueWindow(-104 + 14.08, 0.2 + 3.5, -4 + wz, 1.6, 2.2, Math.PI / 2);
    queueWindow(-104 + 14.08, 0.2 + 7.4, -4 + wz, 1.6, 2.2, Math.PI / 2);
  }
  combatGroup.add(blueBldg);
  combatColliders.push({ cx: -104, cz: -4, halfW: 14.4, halfD: 5.8, yawRad: 0 });

  // 6-Story Construction Building (-106, 0.2, 34)
  const constrGroup = new THREE.Group();
  constrGroup.position.set(-106, 0.2, 34);
  addBox(24, 22, 13, 0, 11, -6, 0x525c68, palette.stone, { castShadow: true, parent: constrGroup });
  for (let fl = 0; fl < 6; fl++) {
    addBox(24.8, 0.55, 13.8, 0, 3.5 + fl * 3.4, -6, 0x7c8794, palette.stone, { parent: constrGroup });
    for (let wz = -10.5; wz <= -1.5; wz += 3.0) {
      queueWindow(-106 + 12.1, 0.2 + 2.1 + fl * 3.4, 34 + wz, 2.0, 1.8, Math.PI / 2);
    }
  }
  addBox(22, 0.25, 18, 2, 0.12, 11, 0xa8825a, palette.stone, { receiveShadow: true, parent: constrGroup });
  addBox(0.4, 1.8, 18.4, 13.2, 0.9, 11, 0x2563eb, palette.matte, { parent: constrGroup });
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

  // Surrounding Expanded Urban Fabric (from expanded HTML map)
  const roofPalette = [0xb34739, 0x2f74c0, 0x3b8f64, 0x64748b, 0xc27038, 0x4b5563];
  const wallPalette = [0xf2eee6, 0xe8e2d7, 0xf4ecd6, 0xe4ebf2, 0xefede8];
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

  // Flush ALL 4-sided warm amber lit building windows in just 2 InstancedMesh draw calls!
  if (winGlassMatrices.length > 0) {
    const wgGeo = colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.14), 0xfef08a, 0.02, registry);
    const wfGeo = colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.12), 0xe2e8f0, 0.02, registry);
    const wgInst = new THREE.InstancedMesh(wgGeo, palette.windowGlow, winGlassMatrices.length);
    const wfInst = new THREE.InstancedMesh(wfGeo, palette.stone, winFrameMatrices.length);
    winGlassMatrices.forEach((m, i) => wgInst.setMatrixAt(i, m));
    winFrameMatrices.forEach((m, i) => wfInst.setMatrixAt(i, m));
    wgInst.instanceMatrix.needsUpdate = true;
    wfInst.instanceMatrix.needsUpdate = true;
    wgInst.computeBoundingSphere();
    wfInst.computeBoundingSphere();
    combatGroup.add(wfInst, wgInst);
  }

  // =========================================================================
  // 9. Instanced Boulevard Pines & Multi-Lobe District Acacias (Partitioned Park vs Combat)
  // =========================================================================
  const pineCoords: Array<{ x: number; z: number; s: number }> = [];
  medianSegments.forEach(([z0, z1]) => {
    for (let z = z0 + 3.2; z <= z1 - 3.2; z += 5.4) {
      pineCoords.push({ x: -68, z, s: 0.92 + rand() * 0.25 });
    }
  });
  const pineTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.22, 0.34, 2.6, 5), 0x5c3f2c, 0.04, registry);
  const pineC1Geo = colorizeGeometry(new THREE.ConeGeometry(1.85, 4.0, 6), 0x215429, 0.06, registry);
  const pineC2Geo = colorizeGeometry(new THREE.ConeGeometry(1.45, 3.4, 6), 0x2d6d34, 0.06, registry);
  const pineC3Geo = colorizeGeometry(new THREE.ConeGeometry(1.0, 2.8, 6), 0x3f8a3c, 0.06, registry);
  const pTrunks = new THREE.InstancedMesh(pineTrunkGeo, palette.matte, pineCoords.length);
  const pC1 = new THREE.InstancedMesh(pineC1Geo, palette.foliage, pineCoords.length);
  const pC2 = new THREE.InstancedMesh(pineC2Geo, palette.foliage, pineCoords.length);
  const pC3 = new THREE.InstancedMesh(pineC3Geo, palette.foliage, pineCoords.length);
  pTrunks.castShadow = true;
  pC1.castShadow = true;
  pC2.castShadow = true;

  pineCoords.forEach((p, idx) => {
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.setScalar(p.s);
    dummy.position.set(p.x, 0.35 + 1.3 * p.s, p.z);
    dummy.updateMatrix();
    pTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.35 + 3.8 * p.s, p.z);
    dummy.updateMatrix();
    pC1.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.35 + 5.8 * p.s, p.z);
    dummy.updateMatrix();
    pC2.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.35 + 7.6 * p.s, p.z);
    dummy.updateMatrix();
    pC3.setMatrixAt(idx, dummy.matrix);
  });
  pTrunks.instanceMatrix.needsUpdate = true;
  pC1.instanceMatrix.needsUpdate = true;
  pC2.instanceMatrix.needsUpdate = true;
  pC3.instanceMatrix.needsUpdate = true;
  pTrunks.computeBoundingSphere();
  pC1.computeBoundingSphere();
  pC2.computeBoundingSphere();
  pC3.computeBoundingSphere();
  combatGroup.add(pTrunks, pC1, pC2, pC3);

  const acaciaSpecs: Array<[number, number, number, number]> = [
    [-49, 0.48, -40, 1.1],
    [-49, 0.48, -30, 1.0],
    [-49, 0.48, -20, 1.15],
    [-49, 0.48, 20, 1.15],
    [-49, 0.48, 30, 1.05],
    [-49, 0.48, 40, 1.1],
    [-18, 0.48, -36, 1.1],
    [-32, 0.48, -36, 1.0],
    [10, 0.48, -38, 1.2],
    [24, 0.48, -40, 1.15],
    [38, 0.48, -38, 1.15],
    [46, 0.48, -24, 1.2],
    [44, 0.48, -12, 1.05],
    [44, 0.48, 24, 1.2],
    [44, 0.48, 38, 1.1],
    [-36, 0.48, 38, 0.95],
    [-6, 0.48, 38, 1.0],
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

  const aTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.32, 0.54, 3.8, 6), 0x5c3f2c, 0.04, registry);
  const aCanopy1Geo = colorizeGeometry(new THREE.IcosahedronGeometry(2.6, 1), 0x458a30, 0.07, registry, 0.24);
  const aCanopy2Geo = colorizeGeometry(new THREE.IcosahedronGeometry(1.9, 1), 0x6ba63b, 0.07, registry, 0.18);

  const buildAcaciaBatch = (
    specs: Array<[number, number, number, number]>,
    targetGroup: THREE.Group,
    targetColliders: OrientedCollider[]
  ) => {
    if (specs.length === 0) return;
    const trunks = new THREE.InstancedMesh(aTrunkGeo, palette.matte, specs.length);
    const c1 = new THREE.InstancedMesh(aCanopy1Geo, palette.foliage, specs.length);
    const c2 = new THREE.InstancedMesh(aCanopy2Geo, palette.foliage, specs.length);
    trunks.castShadow = true;
    c1.castShadow = true;
    c2.castShadow = true;

    specs.forEach(([ax, ay, az, as], idx) => {
      dummy.position.set(ax, ay + 1.85 * as, az);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.setScalar(as);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ax, ay + 4.9 * as, az);
      dummy.scale.set(as * 1.25, as * 0.82, as * 1.25);
      dummy.updateMatrix();
      c1.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(ax + 1.5 * as, ay + 4.3 * as, az - 1.0 * as);
      dummy.scale.set(as * 1.1, as * 0.78, as * 1.1);
      dummy.updateMatrix();
      c2.setMatrixAt(idx, dummy.matrix);

      targetColliders.push({ cx: ax, cz: az, halfW: 0.58 * as, halfD: 0.58 * as, yawRad: 0 });
    });
    trunks.instanceMatrix.needsUpdate = true;
    c1.instanceMatrix.needsUpdate = true;
    c2.instanceMatrix.needsUpdate = true;
    trunks.computeBoundingSphere();
    c1.computeBoundingSphere();
    c2.computeBoundingSphere();
    targetGroup.add(trunks, c1, c2);
  };

  const parkAcaciaSpecs = acaciaSpecs.filter(([ax, , az]) => ax >= -52 && ax <= 56 && az >= -49.5 && az <= 49.5);
  const combatAcaciaSpecs = acaciaSpecs.filter(([ax, , az]) => !(ax >= -52 && ax <= 56 && az >= -49.5 && az <= 49.5));
  buildAcaciaBatch(parkAcaciaSpecs, parkGroup, lobbyColliders);
  buildAcaciaBatch(combatAcaciaSpecs, combatGroup, combatColliders);

  // =========================================================================
  // 10. Instanced Flags, Lamps, Park Benches & Ambient Parked Vehicles
  // =========================================================================
  if (flagPoleMatrices.length > 0) {
    const fPoleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 5), 0xcbd5e1, 0.02, registry);
    const fFlagGeo = colorizeGeometry(new THREE.BoxGeometry(0.95, 0.55, 0.08), 0xdc2626, 0.02, registry);
    const fPoles = new THREE.InstancedMesh(fPoleGeo, palette.metal, flagPoleMatrices.length);
    const fFlags = new THREE.InstancedMesh(fFlagGeo, palette.cloth, flagBannerMatrices.length);
    flagPoleMatrices.forEach((m, i) => fPoles.setMatrixAt(i, m));
    flagBannerMatrices.forEach((m, i) => fFlags.setMatrixAt(i, m));
    fPoles.instanceMatrix.needsUpdate = true;
    fFlags.instanceMatrix.needsUpdate = true;
    fPoles.computeBoundingSphere();
    fFlags.computeBoundingSphere();
    combatGroup.add(fPoles, fFlags);
  }

  const lPoleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.11, 0.16, 4.8, 6), 0x374151, 0.025, registry);
  const lHeadGeo = colorizeGeometry(new THREE.OctahedronGeometry(0.38, 0), 0xfef08a, 0.02, registry);
  if (combatLampMatrices.length > 0) {
    const lPoles = new THREE.InstancedMesh(lPoleGeo, palette.metal, combatLampMatrices.length);
    const lHeads = new THREE.InstancedMesh(lHeadGeo, palette.lanternGlow, combatLampHeadMatrices.length);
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
    const pPoles = new THREE.InstancedMesh(lPoleGeo, palette.metal, parkLampMatrices.length);
    const pHeads = new THREE.InstancedMesh(lHeadGeo, palette.lanternGlow, parkLampHeadMatrices.length);
    pPoles.castShadow = true;
    parkLampMatrices.forEach((m, i) => pPoles.setMatrixAt(i, m));
    parkLampHeadMatrices.forEach((m, i) => pHeads.setMatrixAt(i, m));
    pPoles.instanceMatrix.needsUpdate = true;
    pHeads.instanceMatrix.needsUpdate = true;
    pPoles.computeBoundingSphere();
    pHeads.computeBoundingSphere();
    parkGroup.add(pPoles, pHeads);
  }

  // Park Benches around 1.32m Star Fountain Deck (Park Lobby)
  const benchSpecs: Array<[number, number, number]> = [
    [-13.5, 13.5, Math.PI * 0.75],
    [13.5, 13.5, -Math.PI * 0.75],
    [-13.5, -13.5, Math.PI * 0.25],
    [13.5, -13.5, -Math.PI * 0.25],
    [-18.8, 6.5, Math.PI / 2],
    [-18.8, -6.5, Math.PI / 2],
  ];
  const benchGeo = colorizeGeometry(new THREE.BoxGeometry(2.0, 0.55, 0.72), 0x8c4a1c, 0.04, registry);
  const benchInst = new THREE.InstancedMesh(benchGeo, palette.matte, benchSpecs.length);
  benchInst.castShadow = true;
  benchInst.receiveShadow = true;
  benchSpecs.forEach(([bx, bz, byaw], idx) => {
    dummy.position.set(bx, 1.32 + 0.28, bz);
    dummy.rotation.set(0, byaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    benchInst.setMatrixAt(idx, dummy.matrix);
  });
  benchInst.instanceMatrix.needsUpdate = true;
  benchInst.computeBoundingSphere();
  parkGroup.add(benchInst);

  // Ambient Parked Vehicles (City Hall Forecourt, Police Pad, Gym Courtyard & Osmeña Dr)
  const vehicleSpecs: Array<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    kind: 'multicab' | 'etrike' | 'suv' | 'moto';
  }> = [
    { x: 80, y: 0.34, z: 38, yaw: Math.PI / 2, kind: 'suv' },
    { x: 80, y: 0.34, z: 74, yaw: Math.PI / 2, kind: 'multicab' },
    { x: 90, y: 0.24, z: 96, yaw: 0, kind: 'suv' },
    { x: 35, y: 0.32, z: 86, yaw: 0, kind: 'suv' },
    { x: 56, y: 0.32, z: 86, yaw: 0, kind: 'etrike' },
    { x: -32, y: 0.14, z: -60.5, yaw: Math.PI / 2, kind: 'etrike' },
    { x: 10, y: 0.14, z: -60.5, yaw: Math.PI / 2, kind: 'multicab' },
    { x: 34, y: 0.14, z: -60.5, yaw: Math.PI / 2, kind: 'moto' },
  ];

  vehicleSpecs.forEach(({ x, y, z, yaw, kind }) => {
    const v = new THREE.Group();
    v.position.set(x, y, z);
    v.rotation.y = yaw;
    if (kind === 'multicab') {
      addBox(1.5, 0.85, 3.4, 0, 0.6, 0, 0xf1f5f9, palette.stone, { castShadow: true, parent: v });
      addBox(1.45, 0.72, 1.5, 0, 1.32, 0.85, 0xf1f5f9, palette.stone, { castShadow: true, parent: v });
      addBox(1.3, 0.5, 0.15, 0, 1.25, 1.62, 0x7eb6c9, palette.water, { parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.85, halfD: 1.75, yawRad: yaw });
    } else if (kind === 'etrike') {
      addBox(1.3, 1.15, 2.6, 0, 0.75, 0, 0x16a34a, palette.matte, { castShadow: true, parent: v });
      addBox(1.34, 0.18, 2.5, 0, 1.55, 0, 0xf1f5f9, palette.stone, { parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.75, halfD: 1.35, yawRad: yaw });
    } else if (kind === 'suv') {
      addBox(1.8, 0.72, 4.3, 0, 0.55, 0, 0xdc2626, palette.matte, { castShadow: true, parent: v });
      addBox(1.65, 0.68, 2.35, 0, 1.25, -0.2, 0xef4444, palette.matte, { castShadow: true, parent: v });
      addBox(1.5, 0.48, 0.2, 0, 1.2, 1.0, 0x7eb6c9, palette.water, { parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.98, halfD: 2.2, yawRad: yaw });
    } else {
      addBox(0.65, 0.75, 1.85, 0, 0.55, 0, 0x334155, palette.metal, { castShadow: true, parent: v });
      combatColliders.push({ cx: x, cz: z, halfW: 0.45, halfD: 0.95, yawRad: yaw });
    }
    combatGroup.add(v);
  });

  // Warm Dusk Amber Point Lights for the 4 Cardinal Kidapawan Plaza Ring Lamps (Park Lobby)
  const plazaLampLightCoords: Array<[number, number, number]> = [
    [22, 5.2, 22],
    [-22, 5.2, 22],
    [22, 5.2, -22],
    [-22, 5.2, -22],
  ];
  plazaLampLightCoords.forEach(([lx, ly, lz]) => {
    const pLight = new THREE.PointLight(0xf59e0b, 2.25, 24, 1.45);
    pLight.position.set(lx, ly, lz);
    parkGroup.add(pLight);
  });

  // Sparse Stark Streetlamp & Hazard Pools across the Dark Zombie Apocalypse Streets
  const combatLampLightSpecs: Array<[number, number, number, number]> = [
    [-68, 5.6, 0, 0xf59e0b],
    [76, 5.6, 36, 0xd97706],
    [0, 5.6, 68, 0xea580c],
    [0, 5.6, -66, 0xf59e0b],
  ];
  combatLampLightSpecs.forEach(([lx, ly, lz, hex]) => {
    const cLight = new THREE.PointLight(hex, 2.75, 26, 1.45);
    cLight.position.set(lx, ly, lz);
    combatGroup.add(cLight);
  });

  // Dreamy Fairy-Sanctuary Fireflies & Bioluminescent Dust (216 GPU-animated particles in 1 draw call)
  const fireflyCount = 216;
  const ffPos = new Float32Array(fireflyCount * 3);
  const ffColor = new Float32Array(fireflyCount * 3);
  const ffPhase = new Float32Array(fireflyCount);
  const ffDrift = new Float32Array(fireflyCount * 3);
  const ffSize = new Float32Array(fireflyCount);
  const ffTmpCol = new THREE.Color();
  const ffPalette = [0x67e8f9, 0x6ee7b7, 0xf0abfc, 0xfde047, 0xa5b4fc];

  for (let i = 0; i < fireflyCount; i++) {
    let fx = 0;
    let fy = 2.0;
    let fz = 0;
    let hex = ffPalette[i % ffPalette.length];

    if (i < 84) {
      // Sacred Fountain & Star Deck Fairy Ring
      const ang = (i / 84) * Math.PI * 2 + rand() * 0.4;
      const rad = 6.5 + rand() * 19.0;
      fx = Math.cos(ang) * rad;
      fz = Math.sin(ang) * rad;
      fy = 1.65 + rand() * 3.4;
      hex = i % 3 === 0 ? 0x67e8f9 : i % 3 === 1 ? 0xf0abfc : 0x6ee7b7;
    } else if (i < 134) {
      // White-Rose Garden & Hedge Flowerbeds
      if (i < 108) {
        fx = 22 + (rand() - 0.5) * 20;
        fz = -20 + (rand() - 0.5) * 14;
      } else {
        fx = -42 + (rand() - 0.5) * 8;
        fz = (i % 2 === 0 ? 24 : -24) + (rand() - 0.5) * 18;
      }
      fy = 1.15 + rand() * 2.9;
      hex = i % 3 === 0 ? 0xfde047 : i % 2 === 0 ? 0xa5b4fc : 0xf0abfc;
    } else {
      // Park Lawns & beneath Acacia Canopies
      fx = -46 + rand() * 94;
      fz = -44 + rand() * 88;
      fy = 1.1 + rand() * 4.4;
      hex = ffPalette[i % ffPalette.length];
    }

    ffPos[i * 3] = fx;
    ffPos[i * 3 + 1] = fy;
    ffPos[i * 3 + 2] = fz;

    ffTmpCol.setHex(hex);
    ffColor[i * 3] = ffTmpCol.r;
    ffColor[i * 3 + 1] = ffTmpCol.g;
    ffColor[i * 3 + 2] = ffTmpCol.b;

    ffPhase[i] = rand() * Math.PI * 2;
    ffDrift[i * 3] = 0.42 + rand() * 0.82; // drift speed X/Z
    ffDrift[i * 3 + 1] = 0.65 + rand() * 1.25; // bob & blink rate
    ffDrift[i * 3 + 2] = 0.6 + rand() * 1.5; // wander radius
    ffSize[i] = 7.5 + rand() * 7.0;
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

  // Dark Zombie Apocalypse Floating Ash & Dying Ember Motes (180 GPU particles in 1 draw call)
  const ashCount = 180;
  const ashPos = new Float32Array(ashCount * 3);
  const ashColor = new Float32Array(ashCount * 3);
  const ashPhase = new Float32Array(ashCount);
  const ashDrift = new Float32Array(ashCount * 3);
  const ashSize = new Float32Array(ashCount);
  const ashPalette = [0x94a3b8, 0x64748b, 0x78716c, 0xef4444, 0xf97316];

  for (let i = 0; i < ashCount; i++) {
    // Distribute around perimeter streets outside plaza box
    const ringSide = i % 4;
    let ax = 0;
    let az = 0;
    if (ringSide === 0) {
      ax = -110 + rand() * 54;
      az = -105 + rand() * 210;
    } else if (ringSide === 1) {
      ax = 60 + rand() * 54;
      az = -105 + rand() * 210;
    } else if (ringSide === 2) {
      ax = -105 + rand() * 210;
      az = -110 + rand() * 56;
    } else {
      ax = -105 + rand() * 210;
      az = 54 + rand() * 58;
    }
    ashPos[i * 3] = ax;
    ashPos[i * 3 + 1] = 0.8 + rand() * 5.2;
    ashPos[i * 3 + 2] = az;

    // 80% cold dead ash flakes, 20% smoldering outbreak embers
    const isEmber = i % 5 === 0;
    ffTmpCol.setHex(isEmber ? (i % 10 === 0 ? 0xef4444 : 0xf97316) : ashPalette[i % 3]);
    ashColor[i * 3] = ffTmpCol.r;
    ashColor[i * 3 + 1] = ffTmpCol.g;
    ashColor[i * 3 + 2] = ffTmpCol.b;

    ashPhase[i] = rand() * Math.PI * 2;
    ashDrift[i * 3] = 0.35 + rand() * 0.7;
    ashDrift[i * 3 + 1] = 0.4 + rand() * 0.9;
    ashDrift[i * 3 + 2] = 0.9 + rand() * 1.9;
    ashSize[i] = isEmber ? 5.5 + rand() * 3.5 : 4.2 + rand() * 4.5;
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

  function setActiveZone(zone: PlayZone): void {
    parkGroup.visible = zone === 'park_lobby';
    combatGroup.visible = zone === 'combat_zone';
  }

  function setFountainVisualTier(tier: number): void {
    fountainTier = Math.max(0, Math.min(4, Math.floor(tier)));
    const tierColors = [0x38bdf8, 0x22d3ee, 0xfbbf24, 0xf59e0b, 0xe879f9];
    const col = tierColors[fountainTier] ?? 0x38bdf8;
    plazaAuraMat.uniforms.uColor.value.setHex(col);
    shardCrystalMat.color.setHex(col);
    shardCrystalMat.emissive.setHex(col);
    shardCrystalMat.emissiveIntensity = 0.95 + fountainTier * 0.35;
    fCentralJet.scale.set(1 + fountainTier * 0.14, 1 + fountainTier * 0.22, 1 + fountainTier * 0.14);
    milestoneRing.visible = fountainTier >= 2;
    milestoneRingMat.color.setHex(col);
    milestoneRingMat.opacity = fountainTier >= 4 ? 0.58 : fountainTier >= 3 ? 0.42 : 0.26;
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

      for (let i = 0; i < rippleDiscs.length; i++) {
        const rp = (elapsed * 0.62 + i * 0.5) % 1;
        rippleDiscs[i].scale.setScalar(0.65 + rp * 2.35);
      }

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
    fountainDrops,
    fountainShardsInst,
    fCentralJet,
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
