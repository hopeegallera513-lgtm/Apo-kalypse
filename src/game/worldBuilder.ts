import * as THREE from 'three';
import { KIDAPAWAN_ROADS, OrientedCollider } from './constants';
import { colorizeGeometry, MaterialPalette, ResourceRegistry } from './materials';

export interface WorldBuildResult {
  colliders: OrientedCollider[];
  lods: THREE.LOD[];
  fountainDrops: THREE.InstancedMesh;
  updateWorld: (elapsed: number) => void;
}

export function buildKidapawanWorld(
  scene: THREE.Scene,
  palette: MaterialPalette,
  registry: ResourceRegistry
): WorldBuildResult {
  const colliders: OrientedCollider[] = [];
  const lods: THREE.LOD[] = [];
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const dummy = new THREE.Object3D();

  // Deterministic PRNG so procedural blocks & gardens stay rock-solid across runs
  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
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
      castShadow?: boolean;
      receiveShadow?: boolean;
      jitter?: number;
      parent?: THREE.Object3D;
    }
  ): THREE.Mesh => {
    const geo = colorizeGeometry(new THREE.BoxGeometry(w, h, d), color, opts?.jitter ?? 0.04, registry);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, y, cz);
    if (opts?.rx) mesh.rotation.x = opts.rx;
    if (opts?.yawRad) mesh.rotation.y = opts.yawRad;
    if (opts?.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts?.castShadow ?? false;
    mesh.receiveShadow = opts?.receiveShadow ?? true;
    (opts?.parent ?? worldGroup).add(mesh);
    if (opts?.collider) {
      colliders.push({
        cx,
        cz,
        halfW: w / 2,
        halfD: d / 2,
        yawRad: opts?.yawRad ?? 0,
      });
    }
    return mesh;
  };

  // =========================================================================
  // 1. Highland Piedmont Base & District Turf
  // =========================================================================
  addBox(760, 1.6, 760, 5, -0.9, 25, 0x6b9a52, palette.foliage, {
    receiveShadow: true,
    jitter: 0.025,
  });
  addBox(350, 0.24, 380, 4, 0.0, 28, 0x84ad64, palette.foliage, {
    receiveShadow: true,
    jitter: 0.03,
  });

  // =========================================================================
  // 2. Distant Mount Apo Snow/Mist-Capped Highland Horizon (East / Northeast)
  // =========================================================================
  const mountainGroup = new THREE.Group();
  const peaks: Array<[number, number, number, number, number]> = [
    [280, -240, 115, 92, 0x7d96a6],
    [330, -130, 130, 118, 0x6c8599],
    [340, 20, 110, 86, 0x7b93a4],
    [310, 160, 120, 76, 0x6f889b],
    [150, -300, 120, 70, 0x8399a8],
    [-40, -320, 115, 56, 0x7990a1],
  ];
  peaks.forEach(([mx, mz, rad, ph, col], idx) => {
    const body = new THREE.Mesh(
      colorizeGeometry(new THREE.ConeGeometry(rad, ph, 6), col, 0.05, registry, 2.8),
      palette.stone
    );
    body.position.set(mx, ph * 0.46 - 4, mz);
    body.rotation.y = idx * 0.85;
    body.scale.set(1.2, 1, 0.92);
    mountainGroup.add(body);

    if (ph >= 84) {
      const capH = ph * 0.28;
      const cap = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(rad * 0.29, capH, 6), 0xf8fafc, 0.02, registry, 0.7),
        palette.stone
      );
      cap.position.set(mx, ph * 0.82 - 4, mz);
      cap.rotation.y = idx * 0.85;
      cap.scale.set(1.2, 1, 0.92);
      mountainGroup.add(cap);
    }
  });
  worldGroup.add(mountainGroup);

  // =========================================================================
  // 3. Satellite-Aligned Road Network, Medians, Planters & Roundabout
  // =========================================================================
  const dashMatrices: THREE.Matrix4[] = [];
  const crosswalkMatrices: THREE.Matrix4[] = [];

  for (const road of KIDAPAWAN_ROADS) {
    const isHwy = road.id === 'quezon_blvd';
    const roadCol = isHwy ? 0x3e444e : 0x484f59;
    const [x1, z1] = road.points[0];
    const [x2, z2] = road.points[1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;

    addBox(road.carriagewayWidth, 0.16, len + 2, mx, 0.06, mz, roadCol, palette.stone, {
      yawRad: yaw,
      receiveShadow: true,
      jitter: 0.015,
    });

    const ux = dx / (len || 1);
    const uz = dz / (len || 1);

    if (isHwy) {
      // Raised concrete sidewalks flanking Quezon Blvd
      addBox(2.8, 0.26, len + 2, -54, 0.13, mz, 0xded6c6, palette.stone, { receiveShadow: true, jitter: 0.02 });
      addBox(2.8, 0.26, len + 2, -82, 0.13, mz, 0xded6c6, palette.stone, { receiveShadow: true, jitter: 0.02 });

      for (let z = -116; z <= 188; z += 8.5) {
        for (const lx of [-74.5, -61.5]) {
          dummy.position.set(lx, 0.15, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dashMatrices.push(dummy.matrix.clone());
        }
      }
    } else {
      for (let d = 6; d < len - 6; d += 7.5) {
        const lx = x1 + ux * d;
        const lz = z1 + uz * d;
        // Skip center of Tomas Claudio where planters sit
        if (road.id === 'tomas_claudio_st' && lx >= -49 && lx <= 50) continue;
        dummy.position.set(lx, 0.15, lz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashMatrices.push(dummy.matrix.clone());
      }
    }
  }

  // Quezon Blvd Divided Median Segments (leaving intersections clear)
  const medianSegments: ReadonlyArray<readonly [number, number]> = [
    [-118, -64],
    [-47, 47],
    [66, 126],
    [144, 190],
  ];
  medianSegments.forEach(([z0, z1]) => {
    const segLen = z1 - z0;
    const cz = (z0 + z1) / 2;
    addBox(3.4, 0.32, segLen, -68, 0.18, cz, 0xe2dcd0, palette.stone, { castShadow: true, jitter: 0.02 });
    addBox(2.4, 0.36, segLen - 1, -68, 0.21, cz, 0x5c9642, palette.foliage, { jitter: 0.035 });
  });

  // Crosswalks across Quezon Blvd, Tomas Claudio St & Osmeña Dr
  const pushCrosswalk = (cx: number, cz: number, width: number, alongX: boolean) => {
    for (let s = -width / 2 + 0.9; s <= width / 2 - 0.9; s += 1.75) {
      dummy.position.set(alongX ? cx + s : cx, 0.155, alongX ? cz : cz + s);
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
  pushCrosswalk(0, 56, 7.0, true);
  pushCrosswalk(36, 56, 5.5, true);
  pushCrosswalk(0, -56, 7.0, true);

  if (dashMatrices.length > 0) {
    const dashGeo = colorizeGeometry(new THREE.BoxGeometry(0.3, 0.04, 3.2), 0xf8fafc, 0.01, registry);
    const dashInst = new THREE.InstancedMesh(dashGeo, palette.roadMarking, dashMatrices.length);
    dashMatrices.forEach((m, i) => dashInst.setMatrixAt(i, m));
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    worldGroup.add(dashInst);
  }

  if (crosswalkMatrices.length > 0) {
    const cwGeo = colorizeGeometry(new THREE.BoxGeometry(0.8, 0.04, 3.6), 0xf8fafc, 0.01, registry);
    const cwInst = new THREE.InstancedMesh(cwGeo, palette.roadMarking, crosswalkMatrices.length);
    crosswalkMatrices.forEach((m, i) => cwInst.setMatrixAt(i, m));
    cwInst.instanceMatrix.needsUpdate = true;
    cwInst.computeBoundingSphere();
    worldGroup.add(cwInst);
  }

  // Tomas Claudio St Center Hedge Planters, Alternating Flagpoles & Globe Lamps + Marker Monument
  const tcPlanterXs: number[] = [];
  for (let tx = -44; tx <= 46; tx += 7.5) {
    if (Math.abs(tx) < 3.5 || Math.abs(tx - 36) < 3.2) continue; // Keep gate crosswalks open
    tcPlanterXs.push(tx);
  }
  const planterCurbGeo = colorizeGeometry(new THREE.BoxGeometry(4.0, 0.42, 2.0), 0xe2dcd0, 0.025, registry);
  const planterHedgeGeo = colorizeGeometry(new THREE.BoxGeometry(3.4, 0.62, 1.45), 0x4f9139, 0.045, registry);
  const pCurbs = new THREE.InstancedMesh(planterCurbGeo, palette.stone, tcPlanterXs.length);
  const pHedges = new THREE.InstancedMesh(planterHedgeGeo, palette.foliage, tcPlanterXs.length);

  const lampMatrices: THREE.Matrix4[] = [];
  const lampHeadMatrices: THREE.Matrix4[] = [];
  const flagPoleMatrices: THREE.Matrix4[] = [];
  const flagBannerMatrices: THREE.Matrix4[] = [];

  tcPlanterXs.forEach((tx, idx) => {
    dummy.position.set(tx, 0.26, 56);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    pCurbs.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tx, 0.64, 56);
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
      lampMatrices.push(dummy.matrix.clone());

      dummy.position.set(tx, 5.55, 56);
      dummy.updateMatrix();
      lampHeadMatrices.push(dummy.matrix.clone());
    }
  });
  pCurbs.instanceMatrix.needsUpdate = true;
  pHedges.instanceMatrix.needsUpdate = true;
  pCurbs.computeBoundingSphere();
  pHedges.computeBoundingSphere();
  worldGroup.add(pCurbs, pHedges);

  // Tomas Claudio West White Marker Monument (-48, y, 56)
  addBox(1.5, 2.2, 1.4, -48, 1.2, 56, 0xf8fafc, palette.stone, { castShadow: true, collider: true });
  const markerCrest = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.62, 0.62, 0.48, 8).rotateZ(Math.PI / 2), 0xfef08a, 0.02, registry),
    palette.metal
  );
  markerCrest.position.set(-48, 2.55, 56);
  worldGroup.add(markerCrest);

  // Roundabout at (64, 0, 56) connecting Tomas Claudio St, East Perimeter Rd & City Hall Forecourt
  const rbAsphalt = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(12.2, 12.4, 0.18, 22), 0x454c56, 0.02, registry),
    palette.stone
  );
  rbAsphalt.position.set(64, 0.07, 56);
  rbAsphalt.receiveShadow = true;
  worldGroup.add(rbAsphalt);

  const rbCurb = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(5.8, 6.2, 0.44, 16), 0xe2dcd0, 0.025, registry),
    palette.stone
  );
  rbCurb.position.set(64, 0.24, 56);
  rbCurb.castShadow = true;
  rbCurb.receiveShadow = true;
  worldGroup.add(rbCurb);

  const rbTurf = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(4.8, 5.0, 0.54, 16), 0x62a344, 0.04, registry),
    palette.foliage
  );
  rbTurf.position.set(64, 0.3, 56);
  rbTurf.receiveShadow = true;
  worldGroup.add(rbTurf);

  const rbPedestal = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.9, 1.3, 2.2, 8), 0xf1ece1, 0.03, registry),
    palette.stone
  );
  rbPedestal.position.set(64, 1.45, 56);
  rbPedestal.castShadow = true;
  worldGroup.add(rbPedestal);

  const rbGem = new THREE.Mesh(
    colorizeGeometry(new THREE.OctahedronGeometry(1.15, 0), 0xf59e0b, 0.03, registry),
    palette.metal
  );
  rbGem.position.set(64, 3.15, 56);
  rbGem.castShadow = true;
  worldGroup.add(rbGem);
  colliders.push({ cx: 64, cz: 56, halfW: 5.6, halfD: 5.6, yawRad: 0 });

  // =========================================================================
  // 4. Kidapawan City Plaza Safe Zone & Whole 360° Stepped Fountain Complex
  // =========================================================================
  const plazaGroup = new THREE.Group();
  worldGroup.add(plazaGroup);

  // Main Plaza Emerald Lawn Terrace (x: [-52, 56] => w=108, cx=2; z: [-49.5, 49.5] => d=99, cz=0)
  addBox(108, 0.48, 99, 2, 0.24, 0, 0x6db349, palette.foliage, {
    receiveShadow: true,
    jitter: 0.04,
    parent: plazaGroup,
  });

  // Perimeter Raised Sidewalks
  addBox(108, 0.52, 4.4, 2, 0.26, -47.3, 0xe7dcc8, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });
  addBox(108, 0.52, 4.4, 2, 0.26, 47.3, 0xe7dcc8, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });
  addBox(4.4, 0.52, 99, 53.8, 0.26, 0, 0xe7dcc8, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });
  addBox(4.8, 0.52, 99, -49.6, 0.26, 0, 0xe7dcc8, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });

  // Four Cardinal Walkways radiating from the central 360° fountain terrace
  addBox(30, 0.55, 18, -37, 0.275, 0, 0xede3d2, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });
  addBox(30, 0.55, 8, 41, 0.275, 0, 0xede3d2, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });
  addBox(8, 0.55, 24, 0, 0.275, -37.5, 0xede3d2, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });
  addBox(8, 0.55, 24, 0, 0.275, 37.5, 0xede3d2, palette.stone, { receiveShadow: true, jitter: 0.02, parent: plazaGroup });

  // Complete 360° Concentric 4-Step Terrace Ring stepping UP to the 1.25m Star Deck!
  const stepSpecs: ReadonlyArray<{ r: number; h: number; col: number }> = [
    { r: 29.9, h: 0.66, col: 0xd8cfc0 },
    { r: 27.8, h: 0.85, col: 0xe6ddd0 },
    { r: 25.7, h: 1.04, col: 0xd8cfc0 },
    { r: 23.6, h: 1.25, col: 0xefe7da },
  ];
  stepSpecs.forEach((st) => {
    const cyl = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(st.r, st.r + 0.18, st.h, 24), st.col, 0.022, registry),
      palette.stone
    );
    cyl.position.set(0, st.h / 2, 0);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    plazaGroup.add(cyl);
  });

  // 8-Point Radial Star Paved Inlay atop the 1.25m Central Fountain Apron
  const starGeo = colorizeGeometry(new THREE.ConeGeometry(3.8, 0.06, 3), 0xc7bba6, 0.02, registry);
  const starInst = new THREE.InstancedMesh(starGeo, palette.stone, 8);
  starInst.receiveShadow = true;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    dummy.position.set(Math.cos(ang) * 16.2, 1.26, Math.sin(ang) * 16.2);
    dummy.rotation.set(0, -ang + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1.35);
    dummy.updateMatrix();
    starInst.setMatrixAt(i, dummy.matrix);
  }
  starInst.instanceMatrix.needsUpdate = true;
  starInst.computeBoundingSphere();
  plazaGroup.add(starInst);

  // Plaza Ring Lamps around outer terrace edge (r = 22.8m)
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 + Math.PI / 8;
    const lx = Math.cos(ang) * 22.4;
    const lz = Math.sin(ang) * 22.4;
    dummy.position.set(lx, 1.25 + 2.6, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    lampMatrices.push(dummy.matrix.clone());

    dummy.position.set(lx, 1.25 + 5.25, lz);
    dummy.updateMatrix();
    lampHeadMatrices.push(dummy.matrix.clone());
  }

  // Central Whole Octagonal Fountain at (0, 1.25, 0)
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 1.25, 0);

  const fRim = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(9.8, 10.4, 1.15, 8), 0xede5d8, 0.03, registry),
    palette.stone
  );
  fRim.position.y = 0.58;
  fRim.rotation.y = Math.PI / 8;
  fRim.castShadow = true;
  fRim.receiveShadow = true;
  fountainGroup.add(fRim);

  const fInnerPool = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(8.7, 8.7, 1.18, 8), 0x0284c7, 0.025, registry),
    palette.stone
  );
  fInnerPool.position.y = 0.59;
  fInnerPool.rotation.y = Math.PI / 8;
  fountainGroup.add(fInnerPool);

  const fWater = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(8.35, 8.35, 0.14, 8), 0x38bdf8, 0.025, registry),
    palette.water
  );
  fWater.position.y = 1.12;
  fWater.rotation.y = Math.PI / 8;
  fountainGroup.add(fWater);

  const fNozzleRing = new THREE.Mesh(
    colorizeGeometry(new THREE.TorusGeometry(4.6, 0.22, 6, 12).rotateX(Math.PI / 2), 0x64748b, 0.02, registry),
    palette.metal
  );
  fNozzleRing.position.y = 1.22;
  fountainGroup.add(fNozzleRing);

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

  // Low-poly water spray crown + central jet spire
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
    rMesh.position.y = 1.21;
    fountainGroup.add(rMesh);
    rippleDiscs.push(rMesh);
  }

  // Custom GLSL ShaderMaterial: animated safe-zone energy/water pulse ring around the fountain
  const plazaAuraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x42b6e6) },
      uFoamColor: { value: new THREE.Color(0xd9f7ff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered) * 2.0;
        float ring = smoothstep(0.95, 0.88, dist) * smoothstep(0.55, 0.72, dist);
        float pulse = 0.55 + 0.45 * sin(dist * 18.0 - uTime * 3.2);
        float alpha = ring * pulse * 0.42;
        gl_FragColor = vec4(uColor * (0.9 + 0.3 * pulse), alpha);
      }
    `,
  });
  const plazaAuraGeo = new THREE.PlaneGeometry(24, 24, 1, 1).rotateX(-Math.PI / 2);
  const plazaAuraMesh = new THREE.Mesh(plazaAuraGeo, plazaAuraMat);
  plazaAuraMesh.position.y = 0.22;
  fountainGroup.add(plazaAuraMesh);

  plazaGroup.add(fountainGroup);
  colliders.push({ cx: 0, cz: 0, halfW: 9.8, halfD: 9.8, yawRad: 0 });

  // Animated water droplets
  const dropCount = 20;
  const dropGeo = colorizeGeometry(new THREE.OctahedronGeometry(0.22, 0), 0xe0f2fe, 0.02, registry);
  const fountainDrops = new THREE.InstancedMesh(dropGeo, palette.water, dropCount);
  fountainDrops.frustumCulled = false;
  worldGroup.add(fountainDrops);

  // Linear Hedge & Flowerbeds flanking West Promenade (x = -42, z = ±24)
  for (const side of [-1, 1]) {
    const hz = side * 24;
    addBox(2.6, 0.62, 22, -42, 0.72, hz, 0xe7dcc8, palette.stone, {
      castShadow: true,
      collider: true,
      parent: plazaGroup,
    });
    for (let f = -9; f <= 9; f += 3) {
      const bush = new THREE.Mesh(
        colorizeGeometry(
          new THREE.DodecahedronGeometry(0.76, 0),
          f % 6 === 0 ? 0xf59e0b : 0x4d8c3a,
          0.045,
          registry
        ),
        f % 6 === 0 ? palette.matte : palette.foliage
      );
      bush.position.set(-42, 1.32, hz + f);
      bush.castShadow = true;
      plazaGroup.add(bush);
    }
  }

  // Colorful 9-Letter "KIDAPAWAN" 3D Monument & White-Rose Garden at (22, 0.52, -24)
  const signGroup = new THREE.Group();
  signGroup.position.set(22, 0.52, -24);
  signGroup.rotation.y = -Math.PI * 0.25;
  plazaGroup.add(signGroup);

  addBox(23.5, 1.35, 3.0, 0, 0.675, 0, 0xf1ece1, palette.stone, { castShadow: true, parent: signGroup });
  addBox(22.5, 0.36, 2.3, 0, 1.48, 0, 0x334155, palette.metal, { parent: signGroup });
  const letterColors = [0x0284c7, 0x06b6d4, 0x2563eb, 0xf59e0b, 0xef4444, 0x22c55e, 0xeab308, 0xec4899, 0x8b5cf6];
  letterColors.forEach((col, idx) => {
    const lx = -9.6 + idx * 2.4;
    addBox(1.7, 3.0, 0.75, lx, 3.16, 0, col, palette.matte, { castShadow: true, parent: signGroup });
    addBox(1.22, 0.55, 0.85, lx, 4.82, 0, 0xf8fafc, palette.stone, { parent: signGroup });
  });
  colliders.push({ cx: 22, cz: -24, halfW: 11.6, halfD: 1.6, yawRad: -Math.PI * 0.25 });

  // White-Rose Garden Bed in front of KIDAPAWAN sign
  addBox(20.5, 0.16, 9.2, 0, 0.08, 6.8, 0x4da343, palette.foliage, { receiveShadow: true, parent: signGroup });
  const rosePositions: Array<[number, number, number]> = [];
  for (let rx = -8.8; rx <= 8.8; rx += 1.95) {
    for (let rz = 3.0; rz <= 10.4; rz += 1.85) {
      rosePositions.push([rx, 0.32, rz]);
    }
  }
  const roseGeo = colorizeGeometry(new THREE.OctahedronGeometry(0.28, 0), 0xf8fafc, 0.02, registry);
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

  // Plaza Mayor's Office / Tourism Building with Rooftop Solar Panels at (28, 0.52, 28)
  const officeGroup = new THREE.Group();
  officeGroup.position.set(28, 0.52, 28);
  plazaGroup.add(officeGroup);
  addBox(11, 4.0, 14, 0, 2.0, 0, 0xf2e9d8, palette.stone, { castShadow: true, parent: officeGroup });
  addBox(12, 0.75, 15, 0, 4.35, 0, 0x64748b, palette.matte, { castShadow: true, parent: officeGroup });
  for (let sz = -4.5; sz <= 4.5; sz += 3.0) {
    addBox(8.4, 0.2, 2.1, 0, 4.82, sz, 0x1e3a5f, palette.metal, { parent: officeGroup });
  }
  colliders.push({ cx: 28, cz: 28, halfW: 5.7, halfD: 7.2, yawRad: 0 });

  // Mint-Green Wall & Black Wrought-Iron Fence along Tomas Claudio St border (z = 49.4)
  // Leaving wide gate openings at x = 0 ([-4.5, 4.5]) and x = 36 ([32.5, 39.5])!
  const addMintFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) return;
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    addBox(0.32, 0.92, len, mx, 0.52, mz, 0x86efac, palette.stone, { yawRad: yaw, collider: true });
    addBox(0.12, 0.85, len, mx, 1.42, mz, 0x1e293b, palette.metal, { yawRad: yaw });
    const count = Math.max(2, Math.floor(len / 7.5) + 1);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      addBox(0.55, 2.05, 0.55, x1 + dx * t, 1.02, z1 + dz * t, 0x86efac, palette.stone, { castShadow: true });
    }
  };
  addMintFenceSpan(-51.5, 49.4, -4.5, 49.4);
  addMintFenceSpan(4.5, 49.4, 32.5, 49.4);
  addMintFenceSpan(39.5, 49.4, 55.8, 49.4);
  // East Perimeter Fence (leaving East gate at z = 0 open!)
  addMintFenceSpan(55.8, -49.2, 55.8, -4.5);
  addMintFenceSpan(55.8, 4.5, 55.8, 49.4);
  // West Balustrade flanking main West Promenade (leaving [-9.5, 9.5] open!)
  addBox(0.35, 1.1, 36, -52.2, 0.9, -29.5, 0xcbd5e1, palette.stone, { collider: true });
  addBox(0.35, 1.1, 36, -52.2, 0.9, 29.5, 0xcbd5e1, palette.stone, { collider: true });

  // Osmeña Dr Corner Steps & White Pyramid-Roofed Food Stalls along z = -49.2 (leaving x = 0 North gate open!)
  addBox(5.5, 0.52, 4.8, -49.5, 0.28, -49.5, 0xf1ece1, palette.stone, { receiveShadow: true });
  for (let sx = -38; sx <= 42; sx += 11) {
    if (Math.abs(sx) < 6.5) continue;
    const stall = new THREE.Group();
    stall.position.set(sx, 0.2, -49.2);
    addBox(6.2, 2.5, 3.8, 0, 1.25, 0, 0xf8fafc, palette.stone, { castShadow: true, parent: stall });
    const pyr = new THREE.Mesh(
      colorizeGeometry(new THREE.ConeGeometry(4.1, 1.35, 4).rotateY(Math.PI / 4), 0xe2e8f0, 0.03, registry),
      palette.matte
    );
    pyr.position.y = 3.15;
    pyr.castShadow = true;
    stall.add(pyr);
    worldGroup.add(stall);
    colliders.push({ cx: sx, cz: -49.2, halfW: 3.2, halfD: 2.0, yawRad: 0 });
  }

  // =========================================================================
  // 5. Major Satellite-Aligned Surrounding Landmarks (with LOD!)
  // =========================================================================
  const sharedWinGeo = colorizeGeometry(new THREE.BoxGeometry(0.3, 2.1, 1.4), 0x263244, 0.02, registry);

  // 5A. KIDAPAWAN CITY HALL at (94, 0.2, 56), centered East of Roundabout, facing West (-X)
  const hallLod = new THREE.LOD();
  hallLod.position.set(94, 0.2, 56);
  const hallHi = new THREE.Group();

  // Concrete forecourt & 2-story white wings
  addBox(42, 0.3, 62, -4, 0.15, 0, 0xe2dcd0, palette.stone, { receiveShadow: true, parent: hallHi });
  addBox(16, 10.5, 50, 2, 5.4, 0, 0xf8fafc, palette.stone, { castShadow: true, parent: hallHi });
  // Projecting neoclassical portico + 6 columns + pediment
  addBox(6.5, 11.2, 16, -7.5, 5.7, 0, 0xffffff, palette.stone, { castShadow: true, parent: hallHi });
  addBox(3.2, 0.85, 14, -12.2, 0.42, 0, 0xd8cfc0, palette.stone, { parent: hallHi });
  for (let cz = -6.2; cz <= 6.2; cz += 2.48) {
    const colMesh = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(0.42, 0.48, 9.6, 8), 0xf1f5f9, 0.02, registry),
      palette.stone
    );
    colMesh.position.set(-10.5, 5.0, cz);
    colMesh.castShadow = true;
    hallHi.add(colMesh);
  }
  const pediment = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(0.1, 8.6, 3.5, 3).rotateY(Math.PI / 2), 0xe8e2d5, 0.025, registry),
    palette.stone
  );
  pediment.position.set(-8.2, 12.5, 0);
  pediment.castShadow = true;
  hallHi.add(pediment);

  // Iconic Maroon Central Dome + Drum + Cupola (0x882936)
  const chDrum = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.6, 3.2, 12), 0xf1f5f9, 0.025, registry),
    palette.stone
  );
  chDrum.position.set(-1, 12.2, 0);
  hallHi.add(chDrum);

  const chDome = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(6.3, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x882936, 0.035, registry),
    palette.matte
  );
  chDome.position.set(-1, 13.6, 0);
  chDome.castShadow = true;
  hallHi.add(chDome);

  const chLantern = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(1.1, 1.3, 2.1, 8), 0xf8fafc, 0.02, registry),
    palette.stone
  );
  chLantern.position.set(-1, 20.3, 0);
  hallHi.add(chLantern);

  const chCupola = new THREE.Mesh(
    colorizeGeometry(new THREE.ConeGeometry(1.35, 1.7, 8), 0x882936, 0.03, registry),
    palette.matte
  );
  chCupola.position.set(-1, 22.1, 0);
  hallHi.add(chCupola);

  // Terracotta wing parapets, rooftop solar arrays & instanced windows
  const chWinMatrices: THREE.Matrix4[] = [];
  for (const wz of [-16.5, 16.5]) {
    addBox(16.6, 1.5, 17, 2, 11.4, wz, 0xb93b3b, palette.matte, { castShadow: true, parent: hallHi });
    for (let sz = -5.4; sz <= 5.4; sz += 3.6) {
      addBox(5.4, 0.2, 2.7, -1.4, 12.35, wz + sz, 0x1e3a5f, palette.metal, { rz: 0.14, parent: hallHi });
      addBox(5.4, 0.2, 2.7, 5.2, 12.35, wz + sz, 0x1e3a5f, palette.metal, { rz: -0.14, parent: hallHi });
    }
    for (let fz = -6; fz <= 6; fz += 3.0) {
      for (const wy of [3.6, 7.6]) {
        dummy.position.set(-6.1, wy, wz + fz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        chWinMatrices.push(dummy.matrix.clone());
      }
    }
  }
  const chWinInst = new THREE.InstancedMesh(sharedWinGeo, palette.metal, chWinMatrices.length);
  chWinMatrices.forEach((m, i) => chWinInst.setMatrixAt(i, m));
  chWinInst.instanceMatrix.needsUpdate = true;
  chWinInst.computeBoundingSphere();
  hallHi.add(chWinInst);
  hallLod.addLevel(hallHi, 0);

  const hallLo = new THREE.Group();
  addBox(16, 10.5, 50, 2, 5.4, 0, 0xf8fafc, palette.stone, { parent: hallLo });
  const chDomeLo = new THREE.Mesh(
    colorizeGeometry(new THREE.SphereGeometry(6.3, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x882936, 0.03, registry),
    palette.matte
  );
  chDomeLo.position.set(-1, 13.4, 0);
  hallLo.add(chDomeLo);
  hallLod.addLevel(hallLo, 125);

  worldGroup.add(hallLod);
  lods.push(hallLod);
  colliders.push({ cx: 96, cz: 56, halfW: 8.4, halfD: 25.4, yawRad: 0 });
  colliders.push({ cx: 86, cz: 56, halfW: 4.5, halfD: 8.2, yawRad: 0 });

  // 5B. KIDAPAWAN CITY GYMNASIUM at (46, 0.2, 108), facing -Z toward Tomas Claudio St
  const gymLod = new THREE.LOD();
  gymLod.position.set(46, 0.2, 108);
  const gymHi = new THREE.Group();
  addBox(32, 0.24, 52, 0, 0.12, -4, 0xd8d5cc, palette.stone, { receiveShadow: true, parent: gymHi });
  addBox(26, 9.2, 36, 0, 4.7, 4, 0xf8fafc, palette.stone, { castShadow: true, parent: gymHi });
  addBox(14.5, 0.7, 37.5, -6.5, 10.6, 4, 0xa54032, palette.matte, { rz: 0.24, castShadow: true, parent: gymHi });
  addBox(14.5, 0.7, 37.5, 6.5, 10.6, 4, 0x8e3326, palette.matte, { rz: -0.24, castShadow: true, parent: gymHi });
  addBox(26, 6.4, 7.5, 0, 3.3, -17.5, 0xf1f5f9, palette.stone, { castShadow: true, parent: gymHi });
  const gymArch = new THREE.Mesh(
    colorizeGeometry(
      new THREE.CylinderGeometry(5.2, 5.2, 1.4, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
      0xffffff,
      0.02,
      registry
    ),
    palette.stone
  );
  gymArch.position.set(6.5, 6.5, -20.8);
  gymHi.add(gymArch);
  addBox(8.5, 4.2, 2.2, -2.5, 2.2, -21.8, 0x0f766e, palette.matte, { castShadow: true, parent: gymHi });
  gymLod.addLevel(gymHi, 0);

  const gymLo = new THREE.Group();
  addBox(26, 9.5, 42, 0, 4.8, 0, 0xf8fafc, palette.stone, { parent: gymLo });
  addBox(27, 1.2, 38, 0, 10.2, 4, 0xa54032, palette.matte, { parent: gymLo });
  gymLod.addLevel(gymLo, 125);

  worldGroup.add(gymLod);
  lods.push(gymLod);
  colliders.push({ cx: 46, cz: 109, halfW: 13.4, halfD: 21.8, yawRad: 0 });

  // Curved Sky-Blue Retaining Wall & Palm Island in front of Gymnasium (44, 0.2, 74)
  const blueIsland = new THREE.Group();
  blueIsland.position.set(44, 0.2, 74);
  const blueWall = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.8, 7.1, 1.3, 12, 1, false, 0, Math.PI), 0x38bdf8, 0.03, registry),
    palette.matte
  );
  blueWall.position.y = 0.65;
  blueWall.rotation.y = Math.PI * 0.75;
  blueWall.castShadow = true;
  blueIsland.add(blueWall);

  const islandLawn = new THREE.Mesh(
    colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.4, 0.22, 12, 1, false, 0, Math.PI), 0x62a344, 0.04, registry),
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
      colorizeGeometry(new THREE.CylinderGeometry(0.22, 0.34, 6.5, 6), 0x8d6e63, 0.04, registry),
      palette.matte
    );
    pTrk.position.set(px, 4.4, pz);
    pTrk.castShadow = true;
    blueIsland.add(pTrk);

    const pCrn = new THREE.Mesh(
      colorizeGeometry(new THREE.ConeGeometry(2.5, 1.4, 6), 0x3d8c40, 0.05, registry),
      palette.foliage
    );
    pCrn.position.set(px, 7.7, pz);
    pCrn.rotation.x = Math.PI;
    blueIsland.add(pCrn);
  }
  worldGroup.add(blueIsland);
  colliders.push({ cx: 44, cz: 74, halfW: 5.5, halfD: 4.5, yawRad: 0 });

  // 5C. KIDAPAWAN CITY PAVILION at (-24, 0.2, 84) — open-air green-roofed community pavilion
  const pavGroup = new THREE.Group();
  pavGroup.position.set(-24, 0.2, 84);
  addBox(28, 0.45, 22, 0, 0.22, 0, 0xded6c6, palette.stone, { receiveShadow: true, parent: pavGroup });
  for (let px = -12; px <= 12; px += 6) {
    for (const pz of [-9.5, 9.5]) {
      addBox(0.75, 6.5, 0.75, px, 3.5, pz, 0xf1ece1, palette.stone, { castShadow: true, parent: pavGroup });
      colliders.push({ cx: -24 + px, cz: 84 + pz, halfW: 0.55, halfD: 0.55, yawRad: 0 });
    }
  }
  addBox(30.5, 0.6, 12.5, 0, 7.7, -5.6, 0x2e8b57, palette.matte, { rx: 0.22, castShadow: true, parent: pavGroup });
  addBox(30.5, 0.6, 12.5, 0, 7.7, 5.6, 0x27784b, palette.matte, { rx: -0.22, castShadow: true, parent: pavGroup });
  addBox(29.8, 1.6, 0.45, 0, 7.5, 0, 0x3ca36a, palette.matte, { parent: pavGroup });
  worldGroup.add(pavGroup);

  // 5D. MULTI-COURT COMPLEX at (4, 0.22, 88) — 4 outdoor courts with nets
  addBox(12, 0.2, 28, -9, 0.1, 86, 0xcab899, palette.stone, { receiveShadow: true });
  const courtsGroup = new THREE.Group();
  courtsGroup.position.set(4, 0.22, 88);
  addBox(24, 0.26, 28, 0, 0.13, 0, 0xf1ece1, palette.stone, { receiveShadow: true, parent: courtsGroup });
  for (const [cx, cz] of [
    [-5.5, -6.8],
    [5.5, -6.8],
    [-5.5, 6.8],
    [5.5, 6.8],
  ]) {
    addBox(9.2, 0.08, 11.2, cx, 0.29, cz, 0x0ea5e9, palette.stone, { receiveShadow: true, parent: courtsGroup });
    addBox(6.0, 0.1, 7.6, cx, 0.31, cz, 0x0284c7, palette.stone, { receiveShadow: true, parent: courtsGroup });
    addBox(9.3, 0.88, 0.14, cx, 0.74, cz, 0xe2e8f0, palette.cloth, { parent: courtsGroup });
  }
  worldGroup.add(courtsGroup);

  // 5E. KIDAPAWAN CITY PILOT ELEMENTARY SCHOOL OVAL at (64, 0.15, 162)
  const ovalGroup = new THREE.Group();
  ovalGroup.position.set(64, 0.15, 162);
  addBox(44, 0.2, 40, 0, 0.1, 0, 0xd8cfc0, palette.stone, { receiveShadow: true, parent: ovalGroup });
  for (const ox of [-22, 22]) {
    const semiTrack = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(20, 20, 0.2, 16), 0xd8cfc0, 0.025, registry),
      palette.stone
    );
    semiTrack.position.set(ox, 0.1, 0);
    semiTrack.receiveShadow = true;
    ovalGroup.add(semiTrack);
  }
  addBox(42, 0.26, 32, 0, 0.14, 0, 0x5da844, palette.foliage, { receiveShadow: true, parent: ovalGroup });
  for (const ox of [-21, 21]) {
    const semiField = new THREE.Mesh(
      colorizeGeometry(new THREE.CylinderGeometry(16, 16, 0.26, 16), 0x5da844, 0.035, registry),
      palette.foliage
    );
    semiField.position.set(ox, 0.14, 0);
    semiField.receiveShadow = true;
    ovalGroup.add(semiField);
  }
  addBox(0.5, 0.05, 30, 0, 0.29, 0, 0xf8fafc, palette.roadMarking, { parent: ovalGroup });
  // School classroom wings
  addBox(36, 4.4, 7.5, -8, 2.2, -25, 0xf1ece1, palette.stone, { castShadow: true, parent: ovalGroup });
  addBox(37, 0.8, 8.5, -8, 4.7, -25, 0x2563eb, palette.matte, { castShadow: true, parent: ovalGroup });
  addBox(8, 4.4, 28, -47, 2.2, 0, 0xf1ece1, palette.stone, { castShadow: true, parent: ovalGroup });
  addBox(9, 0.8, 29, -47, 4.7, 0, 0x2e8b57, palette.matte, { castShadow: true, parent: ovalGroup });
  worldGroup.add(ovalGroup);
  colliders.push({ cx: 56, cz: 137, halfW: 18.2, halfD: 4.0, yawRad: 0 });
  colliders.push({ cx: 17, cz: 162, halfW: 4.3, halfD: 14.3, yawRad: 0 });

  // 5F. PEDESTRIAN OVERPASS ACROSS QUEZON BLVD at (-68, 0, 62)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-68, 0, 62);
  addBox(1.1, 6.2, 1.4, -13.8, 3.1, 0, 0x94a3b8, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(1.1, 6.2, 1.4, 13.8, 3.1, 0, 0x94a3b8, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(1.0, 6.2, 1.2, 0, 3.1, 0, 0x94a3b8, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(29.5, 0.7, 3.2, 0, 6.3, 0, 0xe2dcd0, palette.stone, { castShadow: true, parent: bridgeGroup });
  addBox(29.5, 1.3, 0.25, 0, 7.2, -1.5, 0x475569, palette.metal, { parent: bridgeGroup });
  addBox(29.5, 1.3, 0.25, 0, 7.2, 1.5, 0x475569, palette.metal, { parent: bridgeGroup });
  addBox(30.2, 0.42, 3.8, 0, 9.2, 0, 0x2563eb, palette.matte, { castShadow: true, parent: bridgeGroup });
  addBox(2.2, 0.5, 11, -15.5, 3.3, 5.2, 0xcbd5e1, palette.stone, { rx: 0.54, castShadow: true, parent: bridgeGroup });
  addBox(2.2, 0.5, 11, 15.5, 3.3, -5.2, 0xcbd5e1, palette.stone, { rx: -0.54, castShadow: true, parent: bridgeGroup });
  worldGroup.add(bridgeGroup);
  // Pier-only colliders so the highway underneath remains 100% navigable!
  colliders.push({ cx: -81.8, cz: 62, halfW: 0.75, halfD: 0.9, yawRad: 0 });
  colliders.push({ cx: -54.2, cz: 62, halfW: 0.75, halfD: 0.9, yawRad: 0 });
  colliders.push({ cx: -68, cz: 62, halfW: 0.7, halfD: 0.8, yawRad: 0 });

  // 5G. WEST SIDE OF QUEZON BLVD: Solar Commercial Bldg (-104, 0.2, -4) & 6-Story Construction Bldg (-106, 0.2, 34)
  const blueBldg = new THREE.Group();
  blueBldg.position.set(-104, 0.2, -4);
  addBox(28, 10.5, 11, 0, 5.25, 0, 0xf1f5f9, palette.stone, { castShadow: true, parent: blueBldg });
  addBox(29, 1.2, 12, 0, 11.0, 0, 0x2563eb, palette.matte, { castShadow: true, parent: blueBldg });
  for (let bx = -11; bx <= 11; bx += 3.6) {
    addBox(2.8, 0.24, 8.6, bx, 11.72, 0, 0x1e3a5f, palette.metal, { parent: blueBldg });
  }
  addBox(0.35, 7.4, 8.2, 14.1, 5.4, 0, 0x263244, palette.metal, { parent: blueBldg });
  worldGroup.add(blueBldg);
  colliders.push({ cx: -104, cz: -4, halfW: 14.3, halfD: 5.8, yawRad: 0 });

  const constrGroup = new THREE.Group();
  constrGroup.position.set(-106, 0.2, 34);
  addBox(24, 21.5, 13, 0, 10.75, -6, 0x64748b, palette.stone, { castShadow: true, parent: constrGroup });
  for (let fl = 0; fl < 6; fl++) {
    addBox(24.6, 0.55, 13.6, 0, 3.4 + fl * 3.35, -6, 0x94a3b8, palette.stone, { parent: constrGroup });
    addBox(0.35, 1.85, 10.4, 12.1, 2.15 + fl * 3.35, -6, 0x1e293b, palette.metal, { parent: constrGroup });
  }
  addBox(22, 0.24, 18, 2, 0.12, 11, 0xb68d5e, palette.stone, { receiveShadow: true, parent: constrGroup });
  addBox(0.4, 1.85, 18.4, 13.2, 0.92, 11, 0x1d4ed8, palette.matte, { parent: constrGroup });
  worldGroup.add(constrGroup);
  colliders.push({ cx: -106, cz: 28, halfW: 12.4, halfD: 6.8, yawRad: 0 });
  colliders.push({ cx: -92.8, cz: 45, halfW: 0.45, halfD: 9.2, yawRad: 0 });

  // =========================================================================
  // 6. Midway Hospital, Wings Box & Surrounding District Blocks
  // =========================================================================
  const roofPalette = [0xa8382b, 0x2563eb, 0x2e8b57, 0x64748b, 0xb45309, 0x475569, 0x991b1b];
  const wallPalette = [0xf2e9d8, 0xe7e5e4, 0xfef3c7, 0xe2e8f0, 0xf8fafc, 0xede5d8];

  const addBuildingBlock = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roofHex?: number,
    wallHex?: number
  ): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 0.12, z);
    const wCol = wallHex ?? wallPalette[Math.floor(rand() * wallPalette.length)];
    const rCol = roofHex ?? roofPalette[Math.floor(rand() * roofPalette.length)];
    addBox(w, h, d, 0, h / 2, 0, wCol, palette.stone, { castShadow: true, parent: g });
    if (rand() > 0.35) {
      const rH = Math.min(3.4, h * 0.44);
      const pyr = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(Math.max(w, d) * 0.72, rH, 4).rotateY(Math.PI / 4), rCol, 0.04, registry),
        palette.matte
      );
      pyr.position.y = h + rH / 2;
      pyr.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      pyr.castShadow = true;
      g.add(pyr);
    } else {
      addBox(w + 0.6, 0.6, d + 0.6, 0, h + 0.3, 0, rCol, palette.matte, { castShadow: true, parent: g });
    }
    if (h >= 5.5) {
      addBox(w * 0.68, 1.3, d + 0.18, 0, h * 0.62, 0, 0x263244, palette.metal, { parent: g });
    }
    worldGroup.add(g);
    colliders.push({ cx: x, cz: z, halfW: w / 2 + 0.3, halfD: d / 2 + 0.3, yawRad: 0 });
    return g;
  };

  // Midway Hospital (-10, -72) with Red Cross + Wings Box (-38, -71) on Osmeña Dr
  const midwayHosp = addBuildingBlock(-10, -72, 22, 13.5, 13, 0x0f766e, 0xfef3c7);
  addBox(2.4, 0.75, 0.25, 0, 11.2, 6.65, 0xef4444, palette.matte, { parent: midwayHosp });
  addBox(0.75, 2.4, 0.25, 0, 11.2, 6.65, 0xef4444, palette.matte, { parent: midwayHosp });
  addBuildingBlock(-38, -71, 16, 8.5, 12, 0xa8382b, 0xf8fafc);

  const surroundingBlocks: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [14, -74, 16, 8, 12],
    [38, -74, 20, 6, 14],
    [-38, -98, 22, 5.5, 14],
    [-8, -98, 18, 7.5, 16],
    [22, -98, 24, 6, 15],
    [46, -98, 14, 5, 12],
    [92, -74, 24, 7, 15],
    [124, -74, 18, 5.5, 14],
    [96, -104, 26, 6, 16],
    [128, -104, 20, 5, 14],
    [-104, -74, 20, 7.5, 14],
    [-132, -74, 18, 6, 14],
    [-108, -102, 22, 6, 16],
    [-136, -102, 18, 5, 14],
    [-104, -26, 16, 6.5, 12],
    [-132, -22, 18, 5.5, 14],
    [-134, 4, 18, 6, 14],
    [-136, 36, 16, 5.5, 16],
    [-104, 152, 20, 6.5, 14],
    [-134, 152, 18, 5.5, 14],
    [-106, 178, 22, 5.5, 14],
    [88, -22, 18, 5.5, 14],
    [112, -22, 16, 5.0, 14],
    [90, 8, 20, 5.5, 16],
    [116, 8, 16, 5.0, 14],
    [138, -24, 18, 6, 16],
    [138, 12, 16, 5.5, 20],
    [132, 92, 18, 6.0, 16],
    [132, 118, 18, 5.5, 14],
    [134, 154, 20, 5.5, 16],
    [-28, 114, 18, 5.5, 12],
    [-32, 154, 20, 6, 14],
    [-6, 154, 16, 5.5, 12],
    [-28, 178, 22, 5, 14],
  ];
  surroundingBlocks.forEach(([bx, bz, bw, bh, bd]) => addBuildingBlock(bx, bz, bw, bh, bd));

  // =========================================================================
  // 7. Instanced Trees (Quezon Blvd Pine Median + Plaza & Street Acacias)
  // =========================================================================
  const pineCoords: Array<{ x: number; z: number; s: number }> = [];
  medianSegments.forEach(([z0, z1]) => {
    for (let z = z0 + 3.5; z <= z1 - 3.5; z += 5.4) {
      pineCoords.push({ x: -68, z, s: 0.92 + rand() * 0.24 });
    }
  });
  const pineTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.2, 0.32, 2.8, 5), 0x7c5e4d, 0.04, registry);
  const pineC1Geo = colorizeGeometry(new THREE.ConeGeometry(1.65, 3.8, 6), 0x3b7a3d, 0.06, registry);
  const pineC2Geo = colorizeGeometry(new THREE.ConeGeometry(1.25, 3.2, 6), 0x4d924e, 0.06, registry);
  const pineC3Geo = colorizeGeometry(new THREE.ConeGeometry(0.85, 2.4, 6), 0x5ca458, 0.06, registry);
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
    dummy.position.set(p.x, 0.3 + 1.3 * p.s, p.z);
    dummy.updateMatrix();
    pTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.3 + 3.7 * p.s, p.z);
    dummy.updateMatrix();
    pC1.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.3 + 5.7 * p.s, p.z);
    dummy.updateMatrix();
    pC2.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, 0.3 + 7.4 * p.s, p.z);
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
  worldGroup.add(pTrunks, pC1, pC2, pC3);

  const acaciaSpecs: Array<[number, number, number, number]> = [
    // Plaza interior & perimeter shade canopy
    [-48, 0.5, -40, 1.1],
    [-48, 0.5, -30, 1.0],
    [-48, 0.5, -18, 1.15],
    [-48, 0.5, 18, 1.15],
    [-48, 0.5, 30, 1.05],
    [-48, 0.5, 40, 1.1],
    [-18, 0.5, -36, 1.1],
    [-32, 0.5, -36, 1.0],
    [10, 0.5, -38, 1.2],
    [24, 0.5, -40, 1.15],
    [38, 0.5, -38, 1.15],
    [46, 0.5, -24, 1.2],
    [45, 0.5, -12, 1.05],
    [45, 0.5, 24, 1.2],
    [45, 0.5, 38, 1.1],
    [-34, 0.5, 38, 1.0],
    [-14, 0.5, 38, 1.05],
    [14, 0.5, 38, 1.1],
    // Surrounding streets & compounds
    [-44, 0.15, 72, 1.15],
    [-44, 0.15, 88, 1.1],
    [-10, 0.15, 68, 1.05],
    [12, 0.15, 68, 1.1],
    [76, 0.15, -18, 1.1],
    [84, 0.15, -30, 1.0],
    [116, 0.15, -28, 1.1],
    [74, 0.15, 106, 1.2],
    [74, 0.15, 118, 1.15],
    [104, 0.15, 114, 1.1],
    [104, 0.15, 146, 1.15],
    [-86, 0.15, -42, 0.95],
    [-86, 0.15, 18, 0.9],
    [-86, 0.15, 118, 1.0],
    [-50, 0.15, 122, 1.1],
  ];

  const aTrunkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.34, 0.54, 4.2, 6), 0x846858, 0.04, registry);
  const aCanopy1Geo = colorizeGeometry(new THREE.IcosahedronGeometry(3.2, 1), 0x7ec23c, 0.07, registry, 0.28);
  const aCanopy2Geo = colorizeGeometry(new THREE.IcosahedronGeometry(2.3, 1), 0x92d149, 0.07, registry, 0.22);
  const aTrunks = new THREE.InstancedMesh(aTrunkGeo, palette.matte, acaciaSpecs.length);
  const aC1 = new THREE.InstancedMesh(aCanopy1Geo, palette.foliage, acaciaSpecs.length);
  const aC2 = new THREE.InstancedMesh(aCanopy2Geo, palette.foliage, acaciaSpecs.length);
  aTrunks.castShadow = true;
  aC1.castShadow = true;
  aC2.castShadow = true;

  acaciaSpecs.forEach(([ax, ay, az, as], idx) => {
    dummy.position.set(ax, ay + 2.1 * as, az);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.scale.setScalar(as);
    dummy.updateMatrix();
    aTrunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(ax, ay + 5.1 * as, az);
    dummy.scale.set(as * 1.3, as * 0.7, as * 1.25);
    dummy.updateMatrix();
    aC1.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(ax + 1.5 * as, ay + 4.5 * as, az - 1.0 * as);
    dummy.scale.set(as * 1.15, as * 0.72, as * 1.1);
    dummy.updateMatrix();
    aC2.setMatrixAt(idx, dummy.matrix);

    colliders.push({ cx: ax, cz: az, halfW: 0.58 * as, halfD: 0.58 * as, yawRad: 0 });
  });
  aTrunks.instanceMatrix.needsUpdate = true;
  aC1.instanceMatrix.needsUpdate = true;
  aC2.instanceMatrix.needsUpdate = true;
  aTrunks.computeBoundingSphere();
  aC1.computeBoundingSphere();
  aC2.computeBoundingSphere();
  worldGroup.add(aTrunks, aC1, aC2);

  // =========================================================================
  // 8. Instanced Flags, Streetlamps, Park Benches & Ambient Local Vehicles
  // =========================================================================
  if (flagPoleMatrices.length > 0) {
    const fPoleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.07, 0.11, 4.6, 5), 0xcbd5e1, 0.02, registry);
    const fFlagGeo = colorizeGeometry(new THREE.BoxGeometry(0.95, 0.55, 0.06), 0xdc2626, 0.02, registry);
    const fPoles = new THREE.InstancedMesh(fPoleGeo, palette.metal, flagPoleMatrices.length);
    const fFlags = new THREE.InstancedMesh(fFlagGeo, palette.cloth, flagBannerMatrices.length);
    flagPoleMatrices.forEach((m, i) => fPoles.setMatrixAt(i, m));
    flagBannerMatrices.forEach((m, i) => fFlags.setMatrixAt(i, m));
    fPoles.instanceMatrix.needsUpdate = true;
    fFlags.instanceMatrix.needsUpdate = true;
    fPoles.computeBoundingSphere();
    fFlags.computeBoundingSphere();
    worldGroup.add(fPoles, fFlags);
  }

  if (lampMatrices.length > 0) {
    const lPoleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.1, 0.15, 5.1, 6), 0x334155, 0.025, registry);
    const lHeadGeo = colorizeGeometry(new THREE.OctahedronGeometry(0.36, 0), 0xfef08a, 0.02, registry);
    const lPoles = new THREE.InstancedMesh(lPoleGeo, palette.metal, lampMatrices.length);
    const lHeads = new THREE.InstancedMesh(lHeadGeo, palette.lanternGlow, lampHeadMatrices.length);
    lampMatrices.forEach((m, i) => lPoles.setMatrixAt(i, m));
    lampHeadMatrices.forEach((m, i) => lHeads.setMatrixAt(i, m));
    lPoles.instanceMatrix.needsUpdate = true;
    lHeads.instanceMatrix.needsUpdate = true;
    lPoles.computeBoundingSphere();
    lHeads.computeBoundingSphere();
    worldGroup.add(lPoles, lHeads);
  }

  // Park Benches around the 1.25m Star Fountain Deck
  const benchSpecs: Array<[number, number, number]> = [
    [-13.5, 13.5, Math.PI * 0.75],
    [13.5, 13.5, -Math.PI * 0.75],
    [-13.5, -13.5, Math.PI * 0.25],
    [13.5, -13.5, -Math.PI * 0.25],
    [-19.5, 6.5, Math.PI / 2],
    [-19.5, -6.5, Math.PI / 2],
  ];
  const benchGeo = colorizeGeometry(new THREE.BoxGeometry(2.0, 0.55, 0.72), 0x8c4a1c, 0.04, registry);
  const benchInst = new THREE.InstancedMesh(benchGeo, palette.matte, benchSpecs.length);
  benchSpecs.forEach(([bx, bz, byaw], idx) => {
    dummy.position.set(bx, 1.25 + 0.28, bz);
    dummy.rotation.set(0, byaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    benchInst.setMatrixAt(idx, dummy.matrix);
  });
  benchInst.instanceMatrix.needsUpdate = true;
  benchInst.computeBoundingSphere();
  worldGroup.add(benchInst);

  // Local Vehicles parked at City Hall Forecourt, Gym Courtyard & Osmeña Dr
  const vehicleSpecs: Array<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    kind: 'multicab' | 'etrike' | 'suv' | 'moto';
  }> = [
    { x: 80, y: 0.35, z: 38, yaw: Math.PI / 2, kind: 'suv' },
    { x: 80, y: 0.35, z: 74, yaw: Math.PI / 2, kind: 'multicab' },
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
      addBox(1.5, 0.85, 3.4, 0, 0.6, 0, 0xf8fafc, palette.stone, { castShadow: true, parent: v });
      addBox(1.45, 0.72, 1.5, 0, 1.32, 0.85, 0xf8fafc, palette.stone, { castShadow: true, parent: v });
      addBox(1.3, 0.5, 0.15, 0, 1.25, 1.62, 0x7eb6c9, palette.water, { parent: v });
      colliders.push({ cx: x, cz: z, halfW: 0.85, halfD: 1.75, yawRad: yaw });
    } else if (kind === 'etrike') {
      addBox(1.3, 1.15, 2.6, 0, 0.75, 0, 0x16a34a, palette.matte, { castShadow: true, parent: v });
      addBox(1.34, 0.18, 2.5, 0, 1.55, 0, 0xf8fafc, palette.stone, { parent: v });
      colliders.push({ cx: x, cz: z, halfW: 0.75, halfD: 1.35, yawRad: yaw });
    } else if (kind === 'suv') {
      addBox(1.8, 0.72, 4.3, 0, 0.55, 0, 0xdc2626, palette.matte, { castShadow: true, parent: v });
      addBox(1.65, 0.68, 2.35, 0, 1.25, -0.2, 0xef4444, palette.matte, { castShadow: true, parent: v });
      addBox(1.5, 0.48, 0.2, 0, 1.2, 1.0, 0x7eb6c9, palette.water, { parent: v });
      colliders.push({ cx: x, cz: z, halfW: 0.98, halfD: 2.2, yawRad: yaw });
    } else {
      addBox(0.65, 0.75, 1.85, 0, 0.55, 0, 0x334155, palette.metal, { castShadow: true, parent: v });
      colliders.push({ cx: x, cz: z, halfW: 0.45, halfD: 0.95, yawRad: yaw });
    }
    worldGroup.add(v);
  });

  const animDummy = new THREE.Object3D();

  function updateWorld(elapsed: number): void {
    for (let i = 0; i < dropCount; i++) {
      const phase = (elapsed * 1.45 + i / dropCount) % 1;
      const angle = (i / dropCount) * Math.PI * 2 + elapsed * 0.42;
      const rad = 0.6 + phase * 4.8;
      const arcY = 4.2 + Math.sin(phase * Math.PI) * 1.65 - phase * 1.8;
      const s = 0.65 + Math.sin(phase * Math.PI) * 0.55;

      animDummy.position.set(Math.cos(angle) * rad, Math.max(2.4, arcY), Math.sin(angle) * rad);
      animDummy.rotation.set(elapsed * 2 + i, elapsed * 3, 0);
      animDummy.scale.setScalar(s);
      animDummy.updateMatrix();
      fountainDrops.setMatrixAt(i, animDummy.matrix);
    }
    fountainDrops.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < rippleDiscs.length; i++) {
      const rp = (elapsed * 0.62 + i * 0.5) % 1;
      rippleDiscs[i].scale.setScalar(0.65 + rp * 2.35);
    }

    plazaAuraMat.uniforms.uTime.value = elapsed;
  }

  updateWorld(0);

  return {
    colliders,
    lods,
    fountainDrops,
    updateWorld,
  };
}
