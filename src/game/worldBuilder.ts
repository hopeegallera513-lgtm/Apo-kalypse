import * as THREE from 'three';
import {
  COMBAT_RETURN_PORTAL,
  KIDAPAWAN_ROADS,
  OrientedCollider,
  PARK_EXIT_PORTAL,
  PlayZone,
  RENDER_LAYERS,
} from './constants';
import {
  createBeveledBox,
  createBeveledPlinth,
  createLayeredCanopyGeometry,
} from './geometryCraft';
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
  createRibbonTrailShaderMaterial,
  createWaterShaderMaterial,
} from './shaders';
import { registerKidapawanPlazaLandmarks } from './plazaLandmarks';
import { registerCombatZoneApocalypse } from './combatApocalypse';
import { wasmKernels } from './wasmKernels';
import {
  CHUNK_SIZE,
  ChunkBucketMap,
  ChunkStreamingOptions,
  clipRectToChunk,
  makeWorldAlignedBoxGeo,
  WorldChunkManager,
} from './worldChunks';
import { FixedPointLightPool, WORLD_POINT_LIGHT_SLOTS } from './pointLightPool';

export function createPortalSpiralRibbonGeo(
  radius = 2.6,
  turns = 1.65,
  heightSpan = 3.8,
  stripWidth = 0.24,
  segments = 36
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = u * turns * Math.PI * 2;
    const radialTaper = 1.0 - 0.14 * Math.sin(u * Math.PI);
    const r = radius * radialTaper;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const cy = (u - 0.5) * heightSpan;
    const taper = Math.sin(u * Math.PI) * stripWidth * 0.5;
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);

    const vIdx = i * 2;
    positions[vIdx * 3] = cx - nx * taper * 0.35;
    positions[vIdx * 3 + 1] = cy - taper;
    positions[vIdx * 3 + 2] = cz - nz * taper * 0.35;
    positions[(vIdx + 1) * 3] = cx + nx * taper * 0.35;
    positions[(vIdx + 1) * 3 + 1] = cy + taper;
    positions[(vIdx + 1) * 3 + 2] = cz + nz * taper * 0.35;

    uvs[vIdx * 2] = u;
    uvs[vIdx * 2 + 1] = 0;
    uvs[(vIdx + 1) * 2] = u;
    uvs[(vIdx + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface WorldBuildResult {
  colliders: OrientedCollider[];
  lobbyColliders: OrientedCollider[];
  combatColliders: OrientedCollider[];
  lods: THREE.LOD[];
  setActiveZone: (zone: PlayZone, focusX?: number, focusZ?: number, aspect?: number) => void;
  updateStreaming: (
    focusX: number,
    focusZ: number,
    aspect: number,
    onSubtreeBuilt?: (root: THREE.Object3D) => void,
    options?: ChunkStreamingOptions
  ) => boolean;
  hasPendingStreaming: () => boolean;
  getLoadedChunkCount: () => number;
  setFountainVisualTier: (tier: number) => void;
  triggerFountainPulse: (colorHex?: number) => void;
  setReturnPortalActive: (active: boolean) => void;
  setBeaconPositions: (bountyPos: [number, number] | null, eventPos: [number, number] | null) => void;
  setPixelRatio: (dpr: number) => void;
  updateWorld: (elapsed: number, dt?: number, focusX?: number, focusZ?: number) => void;
  dispose: () => void;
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

interface AmbientPointEntry {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  phase: number;
  dx: number;
  dy: number;
  dz: number;
  size: number;
}

interface ActiveFountainRefs {
  root: THREE.Group;
  fCentralJet: THREE.Mesh;
  fCentralCrown: THREE.Mesh;
  rippleDiscs: THREE.Mesh[];
  fountainShardsInst: THREE.InstancedMesh;
  milestoneRing: THREE.Mesh;
  surgeRing: THREE.Mesh;
  fountainDrops: THREE.InstancedMesh;
}

export function buildKidapawanWorld(
  scene: THREE.Scene,
  palette: MaterialPalette,
  registry: ResourceRegistry,
  options?: { deferInitialZone?: boolean }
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

  // Permanent scene-root PointLight pool keeps NUM_POINT_LIGHTS invariant across zones & chunk borders
  const worldLightPool = new FixedPointLightPool(scene, WORLD_POINT_LIGHT_SLOTS);
  let fountainGlowIntensity = 1.15;

  const chunkMgr = new WorldChunkManager(
    {
      park_lobby: parkGroup,
      combat_zone: combatGroup,
      pvp_arena: pvpArenaGroup,
    },
    lods
  );

  const dummy = new THREE.Object3D();

  // Deterministic PRNG so procedural blocks & gardens stay identical across runs
  let seed = 4219;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Shared textured painterly architectural materials (kept in top-level registry so shaders never recompile)
  const solarMat = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        map: makeSolarTexture(registry),
        roughness: 0.34,
        metalness: 0.36,
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
      })
    ),
    palette.atmosphereUniforms,
    { worldPaintScale: 0.08, sunBounce: 0.06 }
  );
  terracottaWalkMat.name = 'terracotta_walk';

  const flushTrimMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: palette.textures.courtyardTile,
      roughness: 0.85,
      metalness: 0.02,
      flatShading: true,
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
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // Shared fountain / portal / particle shader materials
  const waterShaderMat = registry.trackMat(createWaterShaderMaterial(0x3a999d, 0xf2fcf9, 0.625, 0.43, 16.0));
  const midWaterShaderMat = registry.trackMat(createWaterShaderMaterial(0x41a4a8, 0xf4ffff, 0.61, 0.56, 12.0));
  const upperWaterShaderMat = registry.trackMat(createWaterShaderMaterial(0x45aab0, 0xf6ffff, 0.56, 0.18, 0.0));
  const streamCurtainMat = registry.trackMat(createFountainStreamShaderMaterial(0x5ecdd2, 0xf6ffff, 2.25, 0.016));
  const streamJetMat = registry.trackMat(createFountainStreamShaderMaterial(0x6ad6da, 0xf9ffff, 2.75, 0.022));
  const streamPlumeMat = registry.trackMat(createFountainStreamShaderMaterial(0x7be0e4, 0xffffff, 3.15, 0.022));
  const mistShaderMat = registry.trackMat(createFountainMistShaderMaterial(0xf5ffff));
  const rippleMats: THREE.ShaderMaterial[] = [
    registry.trackMat(createFountainRippleShaderMaterial(0xf2fcfb)),
    registry.trackMat(createFountainRippleShaderMaterial(0xf2fcfb)),
    registry.trackMat(createFountainRippleShaderMaterial(0xf2fcfb)),
  ];
  const plazaAuraMat = registry.trackMat(createPlazaAuraShaderMaterial(0x7fd4b8));
  const fairyMistMat = registry.trackMat(createFairyMistShaderMaterial());
  const shardCrystalMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xd99b38,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.15,
      flatShading: true,
    })
  );
  const milestoneRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6c453,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const surgeRingMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const waterDropMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6fbff,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    })
  );

  const exitPortalFieldMat = registry.trackMat(createPortalFieldShaderMaterial(0xf59e0b, 0xfef08a, 0.72));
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

  const returnPortalFieldMat = registry.trackMat(createPortalFieldShaderMaterial(0x38bdf8, 0xbae6fd, 0.35));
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
  const exitPortalRibbonMat = registry.trackMat(createRibbonTrailShaderMaterial(0xf59e0b, 0xfef08a));
  exitPortalRibbonMat.uniforms.uOpacity.value = 0.78;
  const returnPortalRibbonMat = registry.trackMat(createRibbonTrailShaderMaterial(0x38bdf8, 0xa7f3d0));
  returnPortalRibbonMat.uniforms.uOpacity.value = 0.32;

  const fireflyShaderMat = registry.trackMat(createFireflyShaderMaterial(1));
  const ashShaderMat = registry.trackMat(createApocalypseAshShaderMaterial(1));

  // Helper that tracks box geometries in the active chunk/feature registry
  const addLocalBox = (
    reg: ResourceRegistry,
    w: number,
    h: number,
    d: number,
    cx: number,
    y: number,
    cz: number,
    color: number,
    mat: THREE.Material,
    parent: THREE.Object3D,
    opts?: {
      rx?: number;
      yawRad?: number;
      rz?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      jitter?: number;
    }
  ): THREE.Mesh => {
    const rawBox = new THREE.BoxGeometry(w, h, d);
    const maxSpan = Math.max(w, h, d);
    if (maxSpan > 6) {
      const tileScale = Math.max(1, Math.min(36, Math.round(maxSpan / 7)));
      scaleGeometryUVs(rawBox, tileScale, tileScale);
    }
    const geo = colorizeGeometry(rawBox, color, opts?.jitter ?? 0.035, reg);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, y, cz);
    if (opts?.rx) mesh.rotation.x = opts.rx;
    if (opts?.yawRad) mesh.rotation.y = opts.yawRad;
    if (opts?.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts?.castShadow ?? false;
    mesh.receiveShadow = opts?.receiveShadow ?? true;
    parent.add(mesh);
    return mesh;
  };

  const makeLocalPyramidGeo = (hex: number, reg: ResourceRegistry): THREE.BufferGeometry => {
    const raw = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    raw.rotateY(Math.PI / 4);
    scaleGeometryUVs(raw, 2.2, 1.6);
    return colorizeGeometry(raw, hex, 0.045, reg);
  };

  const makeLocalTiledSlab = (
    w: number,
    h: number,
    d: number,
    su: number,
    sv: number,
    mat: THREE.Material,
    reg: ResourceRegistry
  ): THREE.Mesh => {
    const geo = reg.trackGeo(new THREE.BoxGeometry(w, h, d));
    scaleGeometryUVs(geo, su, sv);
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    return m;
  };

  // Shared cache for repeated static chunk prop geometries (built once, owned by global registry)
  const sharedChunkGeos = new Map<string, THREE.BufferGeometry>();
  const getSharedChunkGeo = (key: string, makeGeo: () => THREE.BufferGeometry): THREE.BufferGeometry => {
    let geo = sharedChunkGeos.get(key);
    if (!geo) {
      geo = registry.trackGeo(makeGeo());
      sharedChunkGeos.set(key, geo);
    }
    return geo;
  };

  // Helper to flush chunk-bucketed InstancedMesh using cached global prop geometry
  const flushInst = (
    parent: THREE.Group,
    geoKey: string,
    makeGeo: () => THREE.BufferGeometry,
    mat: THREE.Material,
    mats: readonly THREE.Matrix4[] | undefined,
    opts?: { castShadow?: boolean; receiveShadow?: boolean; name?: string; layer?: number }
  ): THREE.InstancedMesh | null => {
    if (!mats || mats.length === 0) return null;
    const geo = getSharedChunkGeo(geoKey, makeGeo);
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    inst.castShadow = opts?.castShadow ?? false;
    inst.receiveShadow = opts?.receiveShadow ?? true;
    if (opts?.name) inst.name = opts.name;
    if (opts?.layer !== undefined) inst.layers.enable(opts.layer);
    for (let i = 0; i < mats.length; i++) {
      inst.setMatrixAt(i, mats[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    parent.add(inst);
    return inst;
  };

  // Helper to build a chunk-sliced ground tile (replaces monolithic 1200x1200 + 440x600 slabs)
  const buildChunkTerrainTile = (
    cx: number,
    cz: number,
    chunkGroup: THREE.Group,
    chunkRegistry: ResourceRegistry
  ) => {
    const minX = cx * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE;
    const tileCenterX = (minX + maxX) * 0.5;
    const tileCenterZ = (minZ + maxZ) * 0.5;

    // Inner bright meadow bounds: x in [-212, 228], z in [-255, 345]
    const inInner = tileCenterX >= -212 && tileCenterX <= 228 && tileCenterZ >= -255 && tileCenterZ <= 345;
    const baseHex = inInner ? 0x7ac14f : 0x67ad48;
    const baseY = inInner ? -0.02 : -0.17;
    const baseH = inInner ? 0.28 : 0.4;

    const geo = makeWorldAlignedBoxGeo(
      CHUNK_SIZE + 0.04,
      baseH,
      CHUNK_SIZE + 0.04,
      tileCenterX,
      tileCenterZ,
      11.5,
      baseHex,
      inInner ? 0.03 : 0.025,
      chunkRegistry
    );
    const mesh = new THREE.Mesh(geo, palette.grass);
    mesh.position.set(tileCenterX, baseY, tileCenterZ);
    mesh.receiveShadow = true;
    chunkGroup.add(mesh);
  };

  // =========================================================================
  // 1. Distant Mount Apo Hills (Combat Zone Features — only built if touching 0.7x view)
  // =========================================================================
  const peaks: Array<[number, number, number, number, number]> = [
    [360, -260, 150, 112, 0x7cb59a],
    [410, -80, 175, 134, 0x6ea892],
    [410, 140, 165, 106, 0x79b29a],
    [390, 340, 160, 92, 0x72ab95],
    [200, -400, 155, 86, 0x85bba4],
    [-70, -410, 145, 70, 0x7cb29e],
  ];
  peaks.forEach(([mx, mz, rad, ph, col], idx) => {
    chunkMgr.addFeature({
      id: `apo_peak_${idx}`,
      zone: 'combat_zone',
      minX: mx - rad * 1.25,
      maxX: mx + rad * 1.25,
      minZ: mz - rad * 1.0,
      maxZ: mz + rad * 1.0,
      minY: -8,
      maxY: ph,
      build: (reg) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          colorizeGeometry(new THREE.SphereGeometry(rad, 15, 9, 0, Math.PI * 2, 0, Math.PI * 0.52), col, 0.05, reg),
          palette.grass
        );
        body.position.set(mx, -8, mz);
        body.rotation.y = idx * 0.9;
        body.scale.set(1.25, ph / rad, 0.96);
        g.add(body);
        if (ph >= 100) {
          const cap = new THREE.Mesh(
            colorizeGeometry(new THREE.SphereGeometry(rad * 0.56, 13, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), 0xb8ddd2, 0.03, reg),
            palette.stone
          );
          cap.position.set(mx, ph * 0.58 - 8, mz);
          cap.rotation.y = idx * 0.9;
          cap.scale.set(1.15, (ph * 0.45) / (rad * 0.56), 0.92);
          g.add(cap);
        }
        return { root: g };
      },
    });
  });

  // =========================================================================
  // 2. Arterial Road Network, Medians, Planters & Bucketed Props (Combat Zone)
  // =========================================================================
  const dashBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const crosswalkBuckets = new ChunkBucketMap<THREE.Matrix4>();

  interface AxisAlignedSlabSpec {
    cx: number;
    y: number;
    cz: number;
    w: number;
    h: number;
    d: number;
    hex: number;
    mat: THREE.Material;
    uvMeters: number;
    jitter: number;
    castShadow?: boolean;
  }
  const combatRoadSlabs: AxisAlignedSlabSpec[] = [];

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

    const alongZ = Math.abs(dx) < 1;
    const slabW = alongZ ? road.carriagewayWidth : len + 2;
    const slabD = alongZ ? len + 2 : road.carriagewayWidth;
    combatRoadSlabs.push({
      cx: mx,
      y: 0.06,
      cz: mz,
      w: slabW,
      h: 0.18,
      d: slabD,
      hex: roadCol,
      mat: palette.road,
      uvMeters: 9.0,
      jitter: 0.028,
    });

    const ux = dx / (len || 1);
    const uz = dz / (len || 1);

    if (isHwy) {
      combatRoadSlabs.push({
        cx: -54,
        y: 0.14,
        cz: mz,
        w: 2.8,
        h: 0.28,
        d: len + 2,
        hex: 0x7a756c,
        mat: palette.stone,
        uvMeters: 6.5,
        jitter: 0.035,
      });
      combatRoadSlabs.push({
        cx: -82,
        y: 0.14,
        cz: mz,
        w: 2.8,
        h: 0.28,
        d: len + 2,
        hex: 0x7a756c,
        mat: palette.stone,
        uvMeters: 6.5,
        jitter: 0.035,
      });

      for (let z = -220; z <= 308; z += 9.0) {
        for (const lx of [-74.5, -61.5]) {
          dummy.position.set(lx, 0.16, z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dashBuckets.push(lx, z, dummy.matrix.clone());
        }
      }
    } else {
      if (Math.abs(dz) < 1) {
        combatRoadSlabs.push({
          cx: mx,
          y: 0.12,
          cz: mz - road.carriagewayWidth / 2 - 0.3,
          w: len + 2,
          h: 0.24,
          d: 0.6,
          hex: 0x78736a,
          mat: palette.stone,
          uvMeters: 6.0,
          jitter: 0.035,
        });
        combatRoadSlabs.push({
          cx: mx,
          y: 0.12,
          cz: mz + road.carriagewayWidth / 2 + 0.3,
          w: len + 2,
          h: 0.24,
          d: 0.6,
          hex: 0x78736a,
          mat: palette.stone,
          uvMeters: 6.0,
          jitter: 0.035,
        });
      } else if (Math.abs(dx) < 1) {
        combatRoadSlabs.push({
          cx: mx - road.carriagewayWidth / 2 - 0.3,
          y: 0.12,
          cz: mz,
          w: 0.6,
          h: 0.24,
          d: len + 2,
          hex: 0x78736a,
          mat: palette.stone,
          uvMeters: 6.0,
          jitter: 0.035,
        });
        combatRoadSlabs.push({
          cx: mx + road.carriagewayWidth / 2 + 0.3,
          y: 0.12,
          cz: mz,
          w: 0.6,
          h: 0.24,
          d: len + 2,
          hex: 0x78736a,
          mat: palette.stone,
          uvMeters: 6.0,
          jitter: 0.035,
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
        dashBuckets.push(lx, lz, dummy.matrix.clone());
      }
    }
  }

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
    combatRoadSlabs.push({
      cx: -68,
      y: 0.19,
      cz,
      w: 3.6,
      h: 0.34,
      d: segLen,
      hex: 0x6f6a62,
      mat: palette.stone,
      uvMeters: 5.5,
      jitter: 0.03,
      castShadow: true,
    });
    combatRoadSlabs.push({
      cx: -68,
      y: 0.23,
      cz,
      w: 2.6,
      h: 0.4,
      d: segLen - 1,
      hex: 0x455436,
      mat: palette.grass,
      uvMeters: 5.5,
      jitter: 0.045,
    });
  });

  // Combat ground pads (Pavilion apron, Police pad, DepEd grass pad, CMC pad)
  combatRoadSlabs.push(
    { cx: -12, y: 0.11, cz: 86, w: 14, h: 0.22, d: 30, hex: 0x615d56, mat: palette.stone, uvMeters: 6.5, jitter: 0.035 },
    { cx: 98, y: 0.12, cz: 108, w: 36, h: 0.24, d: 34, hex: 0xffffff, mat: pavingMat, uvMeters: 6.0, jitter: 0.0 },
    { cx: 38, y: 0.17, cz: 200, w: 176, h: 0.34, d: 116, hex: 0x455138, mat: palette.grass, uvMeters: 9.0, jitter: 0.035 },
    { cx: 68, y: 0.14, cz: -114, w: 66, h: 0.28, d: 86, hex: 0xffffff, mat: pavingMat, uvMeters: 6.5, jitter: 0.0 }
  );

  const pushCrosswalk = (cx: number, cz: number, width: number, alongX: boolean) => {
    for (let s = -width / 2 + 0.9; s <= width / 2 - 0.9; s += 1.75) {
      const x = alongX ? cx + s : cx;
      const z = alongX ? cz : cz + s;
      dummy.position.set(x, 0.165, z);
      dummy.rotation.set(0, alongX ? 0 : Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crosswalkBuckets.push(x, z, dummy.matrix.clone());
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

  // Tomas Claudio planters, flagpoles & lamps
  const tcPlanterBuckets = new ChunkBucketMap<{ curb: THREE.Matrix4; hedge: THREE.Matrix4 }>();
  const combatLampBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const combatLampHeadBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const flagPoleBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const flagBannerBuckets = new ChunkBucketMap<THREE.Matrix4>();

  const tcPlanterXs: number[] = [];
  for (let tx = -44; tx <= 46; tx += 7.5) {
    if (Math.abs(tx) < 3.5 || Math.abs(tx - 36) < 3.2) continue;
    tcPlanterXs.push(tx);
  }
  tcPlanterXs.forEach((tx, idx) => {
    dummy.position.set(tx, 0.26, 56);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    const curb = dummy.matrix.clone();

    dummy.position.set(tx, 0.68, 56);
    dummy.updateMatrix();
    const hedge = dummy.matrix.clone();
    tcPlanterBuckets.push(tx, 56, { curb, hedge });

    if (idx % 2 === 0) {
      const lean = idx % 3 === 0 ? 0.24 : -0.14;
      dummy.position.set(tx, 2.65, 56);
      dummy.rotation.set(lean * 0.5, 0, lean);
      dummy.updateMatrix();
      flagPoleBuckets.push(tx, 56, dummy.matrix.clone());

      dummy.position.set(tx + 0.48 - lean * 1.4, 4.45, 56);
      dummy.rotation.set(lean * 0.5, 0.28, lean);
      dummy.updateMatrix();
      flagBannerBuckets.push(tx, 56, dummy.matrix.clone());
    } else {
      const broken = idx % 3 === 1;
      dummy.position.set(tx, broken ? 2.4 : 2.95, 56);
      dummy.rotation.set(broken ? 0.34 : 0.06, idx * 0.6, broken ? -0.26 : 0);
      dummy.updateMatrix();
      combatLampBuckets.push(tx, 56, dummy.matrix.clone());

      if (!broken) {
        dummy.position.set(tx, 5.5, 56);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        combatLampHeadBuckets.push(tx, 56, dummy.matrix.clone());
      }
    }
  });

  // Tomas Claudio marker monument (-48, 56)
  combatColliders.push({ cx: -48, cz: 56, halfW: 0.75, halfD: 0.7, yawRad: 0, phaseable: true });
  chunkMgr.addFeature({
    id: 'combat_tc_marker',
    zone: 'combat_zone',
    minX: -50,
    maxX: -46,
    minZ: 54,
    maxZ: 58,
    minY: 0,
    maxY: 3,
    build: (reg) => {
      const g = new THREE.Group();
      addLocalBox(reg, 1.5, 2.0, 1.4, -48, 1.15, 56, 0x6f6a63, palette.stone, g, { castShadow: true, rz: 0.08 });
      return { root: g };
    },
  });

  // Roundabout (64, 56)
  combatColliders.push({ cx: 64, cz: 56, halfW: 5.8, halfD: 5.8, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'combat_roundabout',
    zone: 'combat_zone',
    minX: 51.5,
    maxX: 76.5,
    minZ: 43.5,
    maxZ: 68.5,
    minY: 0,
    maxY: 8,
    build: (reg) => {
      const g = new THREE.Group();
      const rbAsphalt = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(12.2, 12.4, 0.2, 22), 0x3b4046, 0.025, reg),
        palette.road
      );
      rbAsphalt.position.set(64, 0.07, 56);
      rbAsphalt.receiveShadow = true;
      g.add(rbAsphalt);

      const rbCurb = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(6.2, 6.6, 0.48, 22), 0x66625c, 0.03, reg),
        palette.stone
      );
      rbCurb.position.set(64, 0.24, 56);
      rbCurb.castShadow = true;
      rbCurb.receiveShadow = true;
      g.add(rbCurb);

      const rbTurf = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(5.2, 5.4, 0.58, 22), 0x3b4730, 0.045, reg),
        palette.grass
      );
      rbTurf.position.set(64, 0.3, 56);
      rbTurf.receiveShadow = true;
      g.add(rbTurf);

      const rbPedestal = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(1.15, 1.55, 1.6, 12), 0x625d56, 0.035, reg),
        palette.stone
      );
      rbPedestal.position.set(64, 1.25, 56);
      rbPedestal.castShadow = true;
      g.add(rbPedestal);

      const rbSpire = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.11, 0.18, 5.4, 8), 0x3c3f42, 0.03, reg),
        palette.metal
      );
      rbSpire.position.set(64.5, 4.1, 56.2);
      rbSpire.rotation.set(0.18, 0, -0.32);
      rbSpire.castShadow = true;
      g.add(rbSpire);
      return { root: g };
    },
  });

  // =========================================================================
  // 3. Kidapawan City Plaza Safe Zone (Chunks + Fountain / Cottage / Portal Features)
  // =========================================================================
  const parkLampBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const parkLampHeadBuckets = new ChunkBucketMap<THREE.Matrix4>();

  const plazaLampAnglesDeg = [24, 66, 114, 156, 202, 242, 294, 336];
  plazaLampAnglesDeg.forEach((deg) => {
    const ang = THREE.MathUtils.degToRad(deg);
    const lx = Math.cos(ang) * 25.7;
    const lz = Math.sin(ang) * 25.7;
    dummy.position.set(lx, 0.48 + 2.0, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.86);
    dummy.updateMatrix();
    parkLampBuckets.push(lx, lz, dummy.matrix.clone());

    dummy.position.set(lx, 0.48 + 4.18, lz);
    dummy.scale.setScalar(0.92);
    dummy.updateMatrix();
    parkLampHeadBuckets.push(lx, lz, dummy.matrix.clone());
  });

  // Plaza Terracotta Walkways, Curbs & Threshold Slabs (sliced per chunk)
  const plazaWalkSlabs: Array<{
    cx: number;
    y: number;
    cz: number;
    w: number;
    h: number;
    d: number;
    hex: number | null;
    mat: THREE.Material;
    uvMeters: number;
    castShadow?: boolean;
    name?: string;
  }> = [
    { cx: 2, y: 0.24, cz: 0, w: 108, h: 0.48, d: 99, hex: 0x82ca52, mat: palette.grass, uvMeters: 10.0 },
    { cx: 2, y: 0.26, cz: -47.2, w: 108, h: 0.52, d: 4.5, hex: null, mat: terracottaWalkMat, uvMeters: 5.0 },
    { cx: 2, y: 0.26, cz: 47.2, w: 108, h: 0.52, d: 4.5, hex: null, mat: terracottaWalkMat, uvMeters: 5.0 },
    { cx: 53.8, y: 0.26, cz: 0, w: 4.5, h: 0.52, d: 99, hex: null, mat: terracottaWalkMat, uvMeters: 5.0 },
    { cx: -49.6, y: 0.26, cz: 0, w: 5.0, h: 0.52, d: 99, hex: null, mat: terracottaWalkMat, uvMeters: 5.0 },
    { cx: -34, y: 0.28, cz: 0, w: 34, h: 0.56, d: 15.2, hex: null, mat: terracottaWalkMat, uvMeters: 5.5 },
    { cx: 36, y: 0.28, cz: 0, w: 34, h: 0.56, d: 8.2, hex: null, mat: terracottaWalkMat, uvMeters: 5.5 },
    { cx: 0, y: 0.28, cz: -32, w: 8.2, h: 0.56, d: 34, hex: null, mat: terracottaWalkMat, uvMeters: 5.5 },
    { cx: 0, y: 0.28, cz: 32, w: 8.2, h: 0.56, d: 34, hex: null, mat: terracottaWalkMat, uvMeters: 5.5 },
  ];

  const curbSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [22.0, 0.44, -36.1, -7.82, 0.62],
    [22.0, 0.44, -36.1, 7.82, 0.62],
    [26.4, 0.44, 38.35, -4.32, 0.62],
    [26.4, 0.44, 38.35, 4.32, 0.62],
    [0.44, 19.8, -4.32, -35.1, 0.62],
    [0.44, 19.8, 4.32, -35.1, 0.62],
    [0.44, 19.8, -4.32, 35.1, 0.62],
    [0.44, 19.8, 4.32, 35.1, 0.62],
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
    plazaWalkSlabs.push({
      cx,
      y: ch * 0.5,
      cz,
      w: cw,
      h: ch,
      d: cd,
      hex: 0xebd9bc,
      mat: palette.stone,
      uvMeters: 5.5,
      castShadow: true,
    });
  });

  const thresholdSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [1.6, 15.2, -46.8, 0],
    [1.6, 8.2, 51.2, 0],
    [8.2, 1.6, 0, -44.8],
    [8.2, 1.6, 0, 44.8],
  ];
  thresholdSpecs.forEach(([tw, td, tx, tz]) => {
    plazaWalkSlabs.push({
      cx: tx,
      y: 0.29,
      cz: tz,
      w: tw,
      h: 0.58,
      d: td,
      hex: 0xf0e1c8,
      mat: plazaPavingMat,
      uvMeters: 3.0,
      name: 'plaza_tile',
    });
  });

  // Central Star Fountain Complex Feature ([-26.2..26.2] x [-26.2..26.2])
  lobbyColliders.push({ cx: 0, cz: 0, halfW: 7.45, halfD: 7.45, yawRad: 0 });
  lobbyColliders.push({ cx: 0, cz: 0, halfW: 7.45, halfD: 7.45, yawRad: Math.PI / 4 });

  let fountainTier = 0;
  let fountainPulseTimer = 0;
  let fountainPulseColor = 0xf59e0b;
  let activeFountain: ActiveFountainRefs | null = null;

  const dropCount = 48;
  const maxShardCrystals = 16;

  const applyFountainTierToRefs = (refs: ActiveFountainRefs) => {
    const tierColors = [0x7fd4b8, 0x52c4b8, 0xf6c453, 0xf29f4b, 0xf28db2];
    const col = tierColors[fountainTier] ?? 0x7fd4b8;
    plazaAuraMat.uniforms.uColor.value.setHex(col);
    shardCrystalMat.color.setHex(col);
    shardCrystalMat.emissive.setHex(col);
    shardCrystalMat.emissiveIntensity = 0.42 + fountainTier * 0.14;
    refs.fCentralJet.scale.set(1 + fountainTier * 0.1, 1 + fountainTier * 0.16, 1 + fountainTier * 0.1);
    refs.fCentralCrown.scale.set(1 + fountainTier * 0.05, 1 + fountainTier * 0.14, 1 + fountainTier * 0.05);
    refs.milestoneRing.visible = fountainTier >= 2;
    milestoneRingMat.color.setHex(col);
    milestoneRingMat.opacity = fountainTier >= 4 ? 0.5 : fountainTier >= 3 ? 0.36 : 0.24;
    refs.surgeRing.visible = fountainPulseTimer > 0;
    surgeRingMat.color.setHex(fountainPulseColor);
  };

  chunkMgr.addFeature({
    id: 'plaza_central_fountain',
    zone: 'park_lobby',
    minX: -26.5,
    maxX: 26.5,
    minZ: -26.5,
    maxZ: 26.5,
    minY: 0,
    maxY: 8,
    build: (fReg) => {
      const featureRoot = new THREE.Group();
      const dmy = new THREE.Object3D();

      // 4 Concentric Sandstone Terrace Steps
      const stepSpecs: ReadonlyArray<{ r: number; h: number; col: number }> = [
        { r: 25.8, h: 0.62, col: 0xe3cca8 },
        { r: 24.4, h: 0.8, col: 0xe9d4b4 },
        { r: 23.0, h: 0.98, col: 0xefddc0 },
        { r: 21.6, h: 1.16, col: 0xf4e5cc },
      ];
      stepSpecs.forEach((st) => {
        const cyl = new THREE.Mesh(
          colorizeGeometry(new THREE.CylinderGeometry(st.r, st.r + 0.14, st.h, 40), st.col, 0.02, fReg),
          palette.stone
        );
        cyl.name = 'stair_step';
        cyl.position.set(0, st.h / 2, 0);
        cyl.castShadow = true;
        cyl.receiveShadow = true;
        featureRoot.add(cyl);
      });

      const starDeckGeo = fReg.trackGeo(new THREE.CylinderGeometry(20.2, 20.2, 1.32, 40));
      scaleGeometryUVs(starDeckGeo, 7, 7);
      const starDeck = new THREE.Mesh(starDeckGeo, plazaPavingMat);
      starDeck.name = 'plaza_tile';
      starDeck.position.set(0, 0.66, 0);
      starDeck.receiveShadow = true;
      featureRoot.add(starDeck);

      // Flush Terracotta Oval Medallions & Ribs
      const ovalBorderGeo = colorizeGeometry(
        new THREE.CircleGeometry(1.0, 14).rotateX(-Math.PI / 2),
        0xe6d4b7,
        0.015,
        fReg
      );
      const ovalInlayGeo = colorizeGeometry(
        new THREE.CircleGeometry(1.0, 14).rotateX(-Math.PI / 2),
        0xc5855f,
        0.02,
        fReg
      );
      const ovalBorderInst = new THREE.InstancedMesh(ovalBorderGeo, flushTrimMat, 8);
      const ovalInlayInst = new THREE.InstancedMesh(ovalInlayGeo, flushTerracottaMat, 8);
      ovalBorderInst.receiveShadow = true;
      ovalInlayInst.receiveShadow = true;

      const ribGeo = colorizeGeometry(
        new THREE.PlaneGeometry(0.42, 9.8).rotateX(-Math.PI / 2),
        0xead8ba,
        0.015,
        fReg
      );
      const ribInst = new THREE.InstancedMesh(ribGeo, flushTrimMat, 8);
      ribInst.receiveShadow = true;

      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const mx = Math.cos(ang) * 14.0;
        const mz = Math.sin(ang) * 14.0;

        dmy.position.set(mx, 1.324, mz);
        dmy.rotation.set(0, -ang + Math.PI / 2, 0);
        dmy.scale.set(1.18, 1, 2.55);
        dmy.updateMatrix();
        ovalBorderInst.setMatrixAt(i, dmy.matrix);

        dmy.position.set(mx, 1.327, mz);
        dmy.scale.set(1.02, 1, 2.32);
        dmy.updateMatrix();
        ovalInlayInst.setMatrixAt(i, dmy.matrix);

        dmy.position.set(Math.cos(ang) * 14.8, 1.3225, Math.sin(ang) * 14.8);
        dmy.scale.setScalar(1);
        dmy.updateMatrix();
        ribInst.setMatrixAt(i, dmy.matrix);
      }
      ovalBorderInst.instanceMatrix.needsUpdate = true;
      ovalInlayInst.instanceMatrix.needsUpdate = true;
      ribInst.instanceMatrix.needsUpdate = true;
      ovalBorderInst.computeBoundingSphere();
      ovalInlayInst.computeBoundingSphere();
      ribInst.computeBoundingSphere();
      featureRoot.add(ovalBorderInst, ovalInlayInst, ribInst);

      const outerRingTrim = new THREE.Mesh(
        colorizeGeometry(new THREE.RingGeometry(19.38, 20.15, 40).rotateX(-Math.PI / 2), 0xebdac0, 0.015, fReg),
        flushTrimMat
      );
      outerRingTrim.position.y = 1.323;
      outerRingTrim.receiveShadow = true;
      featureRoot.add(outerRingTrim);

      // Carved Oak Benches around Circular Fountain Deck (r = 18.2m)
      const benchAnglesDeg = [315, 45, 135, 162, 202, 225];
      const benchGeo = colorizeGeometry(new THREE.BoxGeometry(2.1, 0.42, 0.76), 0x99633c, 0.03, fReg);
      const benchBackGeo = colorizeGeometry(new THREE.BoxGeometry(2.1, 0.52, 0.16), 0x855331, 0.03, fReg);
      const benchInst = new THREE.InstancedMesh(benchGeo, palette.wood, benchAnglesDeg.length);
      const benchBackInst = new THREE.InstancedMesh(benchBackGeo, palette.wood, benchAnglesDeg.length);
      benchInst.name = 'plaza_bench';
      benchBackInst.name = 'plaza_bench';
      benchInst.castShadow = true;
      benchInst.receiveShadow = true;
      benchBackInst.castShadow = true;
      benchAnglesDeg.forEach((deg, idx) => {
        const ang = THREE.MathUtils.degToRad(deg);
        const bx = Math.cos(ang) * 18.2;
        const bz = Math.sin(ang) * 18.2;
        const byaw = Math.atan2(-bx, -bz);
        dmy.position.set(bx, 1.32 + 0.24, bz);
        dmy.rotation.set(0, byaw, 0);
        dmy.scale.setScalar(1);
        dmy.updateMatrix();
        benchInst.setMatrixAt(idx, dmy.matrix);

        const backOffX = -Math.sin(byaw) * 0.34;
        const backOffZ = -Math.cos(byaw) * 0.34;
        dmy.position.set(bx + backOffX, 1.32 + 0.62, bz + backOffZ);
        dmy.rotation.set(-0.14, byaw, 0);
        dmy.updateMatrix();
        benchBackInst.setMatrixAt(idx, dmy.matrix);
      });
      benchInst.instanceMatrix.needsUpdate = true;
      benchBackInst.instanceMatrix.needsUpdate = true;
      benchInst.computeBoundingSphere();
      benchBackInst.computeBoundingSphere();
      featureRoot.add(benchInst, benchBackInst);

      // Sunlit Morning Breeze Sheen
      const fairyMistMesh = new THREE.Mesh(
        fReg.trackGeo(new THREE.PlaneGeometry(78, 78, 1, 1).rotateX(-Math.PI / 2)),
        fairyMistMat
      );
      fairyMistMesh.position.set(0, 1.48, 0);
      fairyMistMesh.renderOrder = 3;
      featureRoot.add(fairyMistMesh);

      // Central 8-Pointed Star Octagon Fountain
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

      const fRimBase = new THREE.Mesh(
        colorizeGeometry(
          new THREE.ExtrudeGeometry(makeStarRingShape(10.25, 8.6), {
            depth: 0.24,
            bevelEnabled: true,
            bevelThickness: 0.04,
            bevelSize: 0.05,
            bevelSegments: 1,
          }).rotateX(-Math.PI / 2),
          0xebdac0,
          0.02,
          fReg
        ),
        palette.stone
      );
      fRimBase.name = 'fountain_rim';
      fRimBase.castShadow = true;
      fRimBase.receiveShadow = true;
      fountainGroup.add(fRimBase);

      const fRim = new THREE.Mesh(
        colorizeGeometry(
          new THREE.ExtrudeGeometry(makeStarRingShape(9.75, 8.18, 8.55, 7.17), {
            depth: 0.82,
            bevelEnabled: true,
            bevelThickness: 0.035,
            bevelSize: 0.04,
            bevelSegments: 1,
          }).rotateX(-Math.PI / 2),
          0xf3e4cd,
          0.02,
          fReg
        ),
        palette.stone
      );
      fRim.name = 'fountain_rim';
      fRim.position.y = 0.22;
      fRim.castShadow = true;
      fRim.receiveShadow = true;
      fountainGroup.add(fRim);

      const fRimLip = new THREE.Mesh(
        colorizeGeometry(
          new THREE.ExtrudeGeometry(makeStarRingShape(10.02, 8.41, 8.42, 7.06), {
            depth: 0.14,
            bevelEnabled: true,
            bevelThickness: 0.04,
            bevelSize: 0.06,
            bevelSegments: 1,
          }).rotateX(-Math.PI / 2),
          0xf8ecd9,
          0.018,
          fReg
        ),
        palette.stone
      );
      fRimLip.name = 'fountain_rim';
      fRimLip.position.y = 1.06;
      fRimLip.castShadow = true;
      fRimLip.receiveShadow = true;
      fountainGroup.add(fRimLip);

      const fInnerWallTeal = new THREE.Mesh(
        colorizeGeometry(
          new THREE.ExtrudeGeometry(makeStarRingShape(8.62, 7.23, 8.46, 7.1), {
            depth: 0.58,
            bevelEnabled: false,
          }).rotateX(-Math.PI / 2),
          0x2f9aa4,
          0.02,
          fReg
        ),
        palette.stone
      );
      fInnerWallTeal.position.y = 0.44;
      fInnerWallTeal.receiveShadow = true;
      fountainGroup.add(fInnerWallTeal);

      const fInnerPool = new THREE.Mesh(
        colorizeGeometry(
          new THREE.ExtrudeGeometry(makeStarRingShape(8.6, 7.22), { depth: 0.34, bevelEnabled: false }).rotateX(
            -Math.PI / 2
          ),
          0x218a94,
          0.025,
          fReg
        ),
        palette.stone
      );
      fInnerPool.position.y = 0.44;
      fInnerPool.receiveShadow = true;
      fountainGroup.add(fInnerPool);

      const pebbleGeo = colorizeGeometry(new THREE.SphereGeometry(0.42, 6, 4), 0x7cb0a6, 0.04, fReg);
      const pebbleInst = new THREE.InstancedMesh(pebbleGeo, palette.stone, 24);
      for (let p = 0; p < 24; p++) {
        const ang = (p / 24) * Math.PI * 2 + (p % 3) * 0.25;
        const rad = 5.75 + ((p * 0.85) % 1.35);
        dmy.position.set(Math.cos(ang) * rad, 0.78, Math.sin(ang) * rad);
        dmy.rotation.set(0, ang, 0);
        dmy.scale.set(0.8 + (p % 3) * 0.22, 0.22, 0.7 + ((p + 1) % 3) * 0.18);
        dmy.updateMatrix();
        pebbleInst.setMatrixAt(p, dmy.matrix);
      }
      pebbleInst.instanceMatrix.needsUpdate = true;
      pebbleInst.computeBoundingSphere();
      fountainGroup.add(pebbleInst);

      const fWater = new THREE.Mesh(
        colorizeGeometry(
          new THREE.ExtrudeGeometry(makeStarRingShape(8.56, 7.18), { depth: 0.14, bevelEnabled: false }).rotateX(
            -Math.PI / 2
          ),
          0x34bcc2,
          0.02,
          fReg
        ),
        palette.water
      );
      fWater.position.y = 0.8;
      fountainGroup.add(fWater);

      const createStarWaterGeo = (
        rPoint: number,
        rNotch: number,
        radialSegs: number,
        thetaSegs = 40
      ): THREE.BufferGeometry => {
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
          return Math.max(0.1, (x0 * sz - z0 * sx) / denom);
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
        for (let t = 0; t < thetaSegs; t++) idx.push(0, 1 + t + 1, 1 + t);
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
        return fReg.trackGeo(geo);
      };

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
        for (let t = 0; t < thetaSegs; t++) idx.push(0, 1 + t, 1 + t + 1);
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
        return fReg.trackGeo(geo);
      };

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
        return fReg.trackGeo(geo);
      };

      const buildParabolicJetGeo = (
        rStart: number,
        yStart: number,
        rEnd: number,
        yEnd: number,
        peakHeight: number,
        tubularSegs = 14,
        radialSegs = 6
      ): THREE.BufferGeometry => {
        const pos: number[] = [];
        const norm: number[] = [];
        const uvs: number[] = [];
        const idx: number[] = [];
        const b1 = peakHeight * 4 - 3 * yStart - yEnd;
        const b2 = yEnd - yStart - b1;
        const pAt = (s: number): [number, number] => [rStart + (rEnd - rStart) * s, yStart + b1 * s + b2 * s * s];
        for (let i = 0; i <= tubularSegs; i++) {
          const s = i / tubularSegs;
          const [rx, py] = pAt(s);
          const eps = 0.01;
          const [rxA, pyA] = pAt(Math.max(0, s - eps));
          const [rxB, pyB] = pAt(Math.min(1, s + eps));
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
        return fReg.trackGeo(geo);
      };

      const fWaterSurface = new THREE.Mesh(createStarWaterGeo(8.56, 7.18, 9, 40), waterShaderMat);
      fWaterSurface.name = 'fountain_water_surface';
      fWaterSurface.position.y = 0.96;
      fWaterSurface.renderOrder = 2;
      fountainGroup.add(fWaterSurface);

      const ring1Profile = [
        new THREE.Vector2(5.1, 0.68),
        new THREE.Vector2(5.58, 0.68),
        new THREE.Vector2(5.58, 1.08),
        new THREE.Vector2(5.64, 1.11),
        new THREE.Vector2(5.6, 1.16),
        new THREE.Vector2(5.08, 1.16),
        new THREE.Vector2(5.04, 1.11),
        new THREE.Vector2(5.1, 1.08),
        new THREE.Vector2(5.1, 0.68),
      ];
      const fPoolRingOuter = new THREE.Mesh(
        colorizeGeometry(new THREE.LatheGeometry(ring1Profile, 30), 0xf2e4cc, 0.02, fReg),
        palette.stone
      );
      fPoolRingOuter.name = 'fountain_rim';
      fPoolRingOuter.castShadow = true;
      fPoolRingOuter.receiveShadow = true;
      fountainGroup.add(fPoolRingOuter);

      const ring2Profile = [
        new THREE.Vector2(3.44, 0.68),
        new THREE.Vector2(3.88, 0.68),
        new THREE.Vector2(3.86, 1.41),
        new THREE.Vector2(3.92, 1.45),
        new THREE.Vector2(3.88, 1.49),
        new THREE.Vector2(3.44, 1.49),
        new THREE.Vector2(3.4, 1.45),
        new THREE.Vector2(3.46, 1.41),
        new THREE.Vector2(3.46, 0.68),
      ];
      const fMidBasinWall = new THREE.Mesh(
        colorizeGeometry(new THREE.LatheGeometry(ring2Profile, 28), 0xf6ead6, 0.02, fReg),
        palette.stone
      );
      fMidBasinWall.name = 'fountain_rim';
      fMidBasinWall.castShadow = true;
      fMidBasinWall.receiveShadow = true;
      fountainGroup.add(fMidBasinWall);

      const fOuterMidWater = new THREE.Mesh(createRadialDiscGeo(5.16, 5, 26), midWaterShaderMat);
      fOuterMidWater.name = 'fountain_mid_water';
      fOuterMidWater.position.y = 1.05;
      fOuterMidWater.renderOrder = 2;
      fountainGroup.add(fOuterMidWater);

      const fMidWaterSurface = new THREE.Mesh(createRadialDiscGeo(3.52, 5, 24), midWaterShaderMat);
      fMidWaterSurface.name = 'fountain_mid_water';
      fMidWaterSurface.position.y = 1.38;
      fMidWaterSurface.renderOrder = 2;
      fountainGroup.add(fMidWaterSurface);

      const nozzleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.07, 0.12, 0.24, 6), 0x9b7042, 0.02, fReg);
      const nozzleInst = new THREE.InstancedMesh(nozzleGeo, palette.metal, 28);
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        dmy.position.set(Math.cos(ang) * 5.36, 1.18, Math.sin(ang) * 5.36);
        dmy.rotation.set(0, -ang, 0.34);
        dmy.scale.setScalar(1);
        dmy.updateMatrix();
        nozzleInst.setMatrixAt(i, dmy.matrix);
      }
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
        dmy.position.set(Math.cos(ang) * 3.22, 1.4, Math.sin(ang) * 3.22);
        dmy.rotation.set(0, -ang, 0.22);
        dmy.scale.setScalar(0.85);
        dmy.updateMatrix();
        nozzleInst.setMatrixAt(16 + i, dmy.matrix);
      }
      nozzleInst.instanceMatrix.needsUpdate = true;
      nozzleInst.computeBoundingSphere();
      fountainGroup.add(nozzleInst);

      const fPedestal = new THREE.Mesh(
        createBeveledPlinth(1.32, 0.86, 1.48, 10, 2, 0xf2e2cb, fReg),
        palette.stone
      );
      fPedestal.name = 'fountain_rim';
      fPedestal.position.y = 0.68;
      fPedestal.castShadow = true;
      fPedestal.receiveShadow = true;
      fountainGroup.add(fPedestal);

      const bowlProfile = [
        new THREE.Vector2(0.82, 1.94),
        new THREE.Vector2(1.36, 2.08),
        new THREE.Vector2(1.8, 2.26),
        new THREE.Vector2(1.98, 2.43),
        new THREE.Vector2(1.94, 2.49),
        new THREE.Vector2(1.8, 2.48),
        new THREE.Vector2(1.7, 2.34),
        new THREE.Vector2(0.45, 2.3),
        new THREE.Vector2(0.38, 2.48),
        new THREE.Vector2(0.2, 2.74),
        new THREE.Vector2(0.0, 2.76),
      ];
      const fTierBowl = new THREE.Mesh(
        colorizeGeometry(new THREE.LatheGeometry(bowlProfile, 22), 0xf6ead6, 0.025, fReg),
        palette.stone
      );
      fTierBowl.name = 'fountain_rim';
      fTierBowl.castShadow = true;
      fTierBowl.receiveShadow = true;
      fountainGroup.add(fTierBowl);

      const fUpperNozzle = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.14, 0.22, 0.22, 10), 0xb88b5a, 0.02, fReg),
        palette.metal
      );
      fUpperNozzle.position.y = 2.74;
      fountainGroup.add(fUpperNozzle);

      const fUpperWaterSurface = new THREE.Mesh(createRadialDiscGeo(1.76, 4, 20), upperWaterShaderMat);
      fUpperWaterSurface.name = 'fountain_upper_water';
      fUpperWaterSurface.position.y = 2.39;
      fUpperWaterSurface.renderOrder = 2;
      fountainGroup.add(fUpperWaterSurface);

      const cascadePts: THREE.Vector2[] = [];
      for (let i = 0; i <= 9; i++) {
        const s = i / 9;
        cascadePts.push(new THREE.Vector2(1.94 + 0.36 * s, 2.44 - 0.12 * s - 0.96 * s * s));
      }
      const fTierCascade = new THREE.Mesh(fReg.trackGeo(new THREE.LatheGeometry(cascadePts, 24)), streamCurtainMat);
      fTierCascade.name = 'fountain_stream_curtain';
      fTierCascade.layers.enable(RENDER_LAYERS.ATTACK_FX);
      fTierCascade.renderOrder = 3;
      fountainGroup.add(fTierCascade);

      const sprayJetGeo = buildParabolicJetGeo(5.36, 1.19, 3.05, 1.38, 2.72, 14, 6);
      const sprayCrown = new THREE.InstancedMesh(sprayJetGeo, streamJetMat, 16);
      sprayCrown.name = 'fountain_stream_jet';
      sprayCrown.layers.enable(RENDER_LAYERS.ATTACK_FX);
      sprayCrown.renderOrder = 3;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        dmy.position.set(0, 0, 0);
        dmy.rotation.set(0, -ang, 0);
        dmy.scale.setScalar(1);
        dmy.updateMatrix();
        sprayCrown.setMatrixAt(i, dmy.matrix);
      }
      sprayCrown.instanceMatrix.needsUpdate = true;
      sprayCrown.computeBoundingSphere();
      fountainGroup.add(sprayCrown);

      const innerSprayJetGeo = buildParabolicJetGeo(3.22, 1.4, 2.22, 1.38, 2.66, 12, 5);
      const sprayCrownInner = new THREE.InstancedMesh(innerSprayJetGeo, streamJetMat, 12);
      sprayCrownInner.name = 'fountain_stream_jet';
      sprayCrownInner.layers.enable(RENDER_LAYERS.ATTACK_FX);
      sprayCrownInner.renderOrder = 3;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.PI / 12;
        dmy.position.set(0, 0, 0);
        dmy.rotation.set(0, -ang, 0);
        dmy.scale.setScalar(1);
        dmy.updateMatrix();
        sprayCrownInner.setMatrixAt(i, dmy.matrix);
      }
      sprayCrownInner.instanceMatrix.needsUpdate = true;
      sprayCrownInner.computeBoundingSphere();
      fountainGroup.add(sprayCrownInner);

      const plumePts = [
        new THREE.Vector2(0.1, 0.0),
        new THREE.Vector2(0.14, 0.35),
        new THREE.Vector2(0.18, 0.9),
        new THREE.Vector2(0.22, 1.48),
        new THREE.Vector2(0.16, 1.88),
        new THREE.Vector2(0.03, 2.06),
      ];
      const fCentralJet = new THREE.Mesh(fReg.trackGeo(new THREE.LatheGeometry(plumePts, 14)), streamPlumeMat);
      fCentralJet.name = 'fountain_stream_plume';
      fCentralJet.layers.enable(RENDER_LAYERS.ATTACK_FX);
      fCentralJet.position.y = 2.74;
      fCentralJet.renderOrder = 3;
      fountainGroup.add(fCentralJet);

      const crownPts: THREE.Vector2[] = [];
      for (let i = 0; i <= 9; i++) {
        const s = i / 9;
        crownPts.push(new THREE.Vector2(0.12 + 1.08 * s, 1.66 + 0.52 * s - 2.54 * s * s));
      }
      const fCentralCrown = new THREE.Mesh(fReg.trackGeo(new THREE.LatheGeometry(crownPts, 18)), streamPlumeMat);
      fCentralCrown.name = 'fountain_stream_crown';
      fCentralCrown.layers.enable(RENDER_LAYERS.ATTACK_FX);
      fCentralCrown.position.y = 2.74;
      fCentralCrown.renderOrder = 3;
      fountainGroup.add(fCentralCrown);

      const fSplashMist = new THREE.Mesh(createRadialRingGeo(2.05, 3.35, 28, 1.38, 1.56, 1.38), mistShaderMat);
      fSplashMist.renderOrder = 4;
      fountainGroup.add(fSplashMist);

      const rippleDiscs: THREE.Mesh[] = [];
      const rippleRingGeo = createRadialRingGeo(1.0, 1.35, 28);
      for (let i = 0; i < 3; i++) {
        const rMesh = new THREE.Mesh(rippleRingGeo, rippleMats[i]);
        rMesh.position.y = i === 2 ? 2.4 : 1.39;
        rMesh.renderOrder = 3;
        fountainGroup.add(rMesh);
        rippleDiscs.push(rMesh);
      }

      const plazaAuraMesh = new THREE.Mesh(
        fReg.trackGeo(new THREE.PlaneGeometry(25, 25, 1, 1).rotateX(-Math.PI / 2)),
        plazaAuraMat
      );
      plazaAuraMesh.position.y = 0.22;
      fountainGroup.add(plazaAuraMesh);

      const shardCrystalGeo = colorizeGeometry(new THREE.SphereGeometry(0.42, 8, 6), 0xfff0c2, 0.02, fReg);
      const fountainShardsInst = new THREE.InstancedMesh(shardCrystalGeo, shardCrystalMat, maxShardCrystals);
      fountainShardsInst.frustumCulled = false;
      fountainShardsInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      fountainGroup.add(fountainShardsInst);

      const milestoneRing = new THREE.Mesh(
        fReg.trackGeo(new THREE.RingGeometry(10.8, 12.1, 28).rotateX(-Math.PI / 2)),
        milestoneRingMat
      );
      milestoneRing.position.y = 0.35;
      milestoneRing.visible = false;
      fountainGroup.add(milestoneRing);

      const surgeRing = new THREE.Mesh(
        fReg.trackGeo(new THREE.RingGeometry(2.5, 3.6, 28).rotateX(-Math.PI / 2)),
        surgeRingMat
      );
      surgeRing.position.y = 1.45;
      surgeRing.visible = false;
      fountainGroup.add(surgeRing);

      const dropGeo = colorizeGeometry(new THREE.SphereGeometry(0.11, 6, 4), 0xf4ffff, 0.01, fReg);
      const fountainDrops = new THREE.InstancedMesh(dropGeo, waterDropMat, dropCount);
      fountainDrops.frustumCulled = false;
      fountainDrops.renderOrder = 4;
      fountainDrops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      fountainGroup.add(fountainDrops);

      featureRoot.add(fountainGroup);

      const refs: ActiveFountainRefs = {
        root: featureRoot,
        fCentralJet,
        fCentralCrown,
        rippleDiscs,
        fountainShardsInst,
        milestoneRing,
        surgeRing,
        fountainDrops,
      };
      activeFountain = refs;
      applyFountainTierToRefs(refs);

      const updateFountain = (elapsed: number, dt: number) => {
        wasmKernels.stepFountainDrops(dropCount, elapsed);
        (fountainDrops.instanceMatrix.array as Float32Array).set(
          wasmKernels.fMatOut.subarray(0, dropCount * 16)
        );
        fountainDrops.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < 2; i++) {
          const rp = (elapsed * 0.52 + i * 0.5) % 1;
          rippleMats[i].uniforms.uProgress.value = rp;
          rippleDiscs[i].scale.setScalar(2.05 + rp * 1.35);
        }
        const upperRp = (elapsed * 0.72) % 1;
        rippleMats[2].uniforms.uProgress.value = upperRp;
        rippleDiscs[2].scale.setScalar(0.55 + upperRp * 0.75);

        const pressureWave = 1 + Math.sin(elapsed * 2.85) * 0.04 + Math.sin(elapsed * 6.2) * 0.018;
        fCentralJet.scale.set(1 + fountainTier * 0.1, (1 + fountainTier * 0.16) * pressureWave, 1 + fountainTier * 0.1);
        fCentralCrown.scale.set(
          1 + fountainTier * 0.05,
          (1 + fountainTier * 0.14) * (0.98 + pressureWave * 0.02),
          1 + fountainTier * 0.05
        );
        fountainGlowIntensity = 1.08 + Math.sin(elapsed * 3.1) * 0.09;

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
      };

      updateFountain(0, 0.016);

      return {
        root: featureRoot,
        dynamicObjects: [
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
          ...rippleDiscs,
        ],
        update: updateFountain,
      };
    },
  });

  // Plaza Tourism Cottage Feature at (30, 0.48, 16)
  lobbyColliders.push({ cx: 30, cz: 16, halfW: 6.7, halfD: 7.4, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'plaza_tourism_cottage',
    zone: 'park_lobby',
    minX: 20.5,
    maxX: 37.5,
    minZ: 7.5,
    maxZ: 24.5,
    minY: 0.4,
    maxY: 8.5,
    build: (reg) => {
      const officeGroup = new THREE.Group();
      officeGroup.position.set(30, 0.48, 16);
      const basePlinthLower = new THREE.Mesh(
        createBeveledBox(12.2, 0.36, 15.2, 0.06, 1, 0xe2cfb2, 0.02, reg),
        palette.stone
      );
      basePlinthLower.position.set(0, 0.18, 0);
      basePlinthLower.receiveShadow = true;
      const basePlinthUpper = new THREE.Mesh(
        createBeveledBox(11.1, 0.24, 14.1, 0.05, 1, 0xd9c2a2, 0.02, reg),
        palette.stone
      );
      basePlinthUpper.position.set(0, 0.46, 0);
      basePlinthUpper.receiveShadow = true;
      officeGroup.add(basePlinthLower, basePlinthUpper);
      addLocalBox(reg, 10.6, 4.0, 13.6, 0, 2.25, 0, 0xf6ebd6, palette.stone, officeGroup, { castShadow: true });

      for (const qx of [-5.26, 5.26]) {
        for (const qz of [-6.76, 6.76]) {
          for (let q = 0; q < 5; q++) {
            addLocalBox(reg, 0.42, 0.58, 0.42, qx, 0.78 + q * 0.76, qz, q % 2 === 0 ? 0xe7d4b6 : 0xefe0c8, palette.stone, officeGroup, {
              castShadow: true,
            });
          }
        }
      }

      addLocalBox(reg, 7.2, 0.46, 15.4, -3.15, 5.02, 0, 0xd97d45, palette.roof, officeGroup, { rz: 0.32, castShadow: true });
      addLocalBox(reg, 7.2, 0.46, 15.4, 3.15, 5.02, 0, 0xc76c38, palette.roof, officeGroup, { rz: -0.32, castShadow: true });
      const ridgeCap = new THREE.Mesh(
        createBeveledBox(0.72, 0.46, 15.65, 0.06, 1, 0xe8945c, 0.02, reg),
        palette.roof
      );
      ridgeCap.position.set(0, 6.16, 0);
      ridgeCap.castShadow = true;
      officeGroup.add(ridgeCap);
      addLocalBox(reg, 0.18, 0.34, 15.5, -6.58, 3.92, 0, 0x7c4e30, palette.wood, officeGroup);
      addLocalBox(reg, 0.18, 0.34, 15.5, 6.58, 3.92, 0, 0x7c4e30, palette.wood, officeGroup);
      for (let rz = -6.6; rz <= 6.6; rz += 1.65) {
        addLocalBox(reg, 0.55, 0.16, 0.14, -6.28, 3.82, rz, 0x6f4329, palette.wood, officeGroup, { rz: 0.32 });
        addLocalBox(reg, 0.55, 0.16, 0.14, 6.28, 3.82, rz, 0x6f4329, palette.wood, officeGroup, { rz: -0.32 });
      }
      addLocalBox(reg, 1.15, 2.2, 1.15, 2.6, 5.95, -4.4, 0xebdac0, palette.stone, officeGroup, { castShadow: true });
      const chimneyCap = new THREE.Mesh(
        createBeveledBox(1.42, 0.24, 1.42, 0.04, 1, 0xc76c38, 0.02, reg),
        palette.roof
      );
      chimneyCap.position.set(2.6, 7.12, -4.4);
      chimneyCap.castShadow = true;
      officeGroup.add(chimneyCap);

      const gableShape = new THREE.Shape([new THREE.Vector2(-5.2, 0), new THREE.Vector2(5.2, 0), new THREE.Vector2(0, 1.85)]);
      const gableGeo = colorizeGeometry(
        new THREE.ExtrudeGeometry(gableShape, { depth: 0.35, bevelEnabled: false }),
        0xf5ead5,
        0.02,
        reg
      );
      const frontGable = new THREE.Mesh(gableGeo, palette.stone);
      frontGable.position.set(0, 4.18, 6.48);
      frontGable.castShadow = true;
      const backGable = new THREE.Mesh(gableGeo, palette.stone);
      backGable.position.set(0, 4.18, -6.82);
      officeGroup.add(frontGable, backGable);

      const gableVent = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.46, 0.46, 0.16, 10).rotateX(Math.PI / 2), 0x7c4e30, 0.02, reg),
        palette.wood
      );
      gableVent.position.set(0, 5.02, 6.86);
      officeGroup.add(gableVent);

      const porchPlinth = new THREE.Mesh(
        createBeveledBox(2.8, 0.34, 13.0, 0.05, 1, 0xd8c3a5, 0.02, reg),
        palette.stone
      );
      porchPlinth.position.set(-6.5, 0.17, 0);
      porchPlinth.receiveShadow = true;
      officeGroup.add(porchPlinth);
      addLocalBox(reg, 2.5, 0.14, 12.6, -6.45, 0.38, 0, 0xb8895f, palette.wood, officeGroup);
      addLocalBox(reg, 0.72, 0.24, 3.4, -8.15, 0.12, 0, 0xe8d5b8, palette.stone, officeGroup, { castShadow: true });
      addLocalBox(reg, 0.68, 0.14, 3.6, -8.78, 0.07, 0, 0xefe0c8, palette.stone, officeGroup);
      addLocalBox(reg, 3.4, 0.26, 13.6, -6.65, 3.62, 0, 0xc56b38, palette.roof, officeGroup, { rz: 0.24, castShadow: true });

      [-5.6, -1.9, 1.9, 5.6].forEach((vz) => {
        addLocalBox(reg, 0.42, 0.55, 0.42, -7.55, 0.62, vz, 0xebd8bc, palette.stone, officeGroup, { castShadow: true });
        addLocalBox(reg, 0.24, 2.85, 0.24, -7.55, 2.25, vz, 0x7c4e30, palette.wood, officeGroup, { castShadow: true });
      });
      [-3.75, 3.75].forEach((rz) => {
        addLocalBox(reg, 0.14, 0.12, 3.55, -7.55, 1.32, rz, 0x8a5837, palette.wood, officeGroup);
        addLocalBox(reg, 0.12, 0.1, 3.55, -7.55, 0.56, rz, 0x7c4e30, palette.wood, officeGroup);
        for (let s = -1.35; s <= 1.35; s += 0.54) {
          addLocalBox(reg, 0.08, 0.72, 0.08, -7.55, 0.94, rz + s, 0x99633c, palette.wood, officeGroup);
        }
      });

      addLocalBox(reg, 0.28, 2.65, 2.35, -5.26, 1.78, 0, 0x6f4329, palette.wood, officeGroup);
      addLocalBox(reg, 0.32, 2.38, 1.96, -5.28, 1.72, 0, 0x8f5936, palette.wood, officeGroup);
      addLocalBox(reg, 0.36, 2.38, 0.08, -5.3, 1.72, 0, 0x5c3620, palette.wood, officeGroup);
      addLocalBox(reg, 0.36, 0.24, 0.08, -5.32, 1.62, -0.22, 0xe2b75c, palette.metal, officeGroup);
      addLocalBox(reg, 0.36, 0.24, 0.08, -5.32, 1.62, 0.22, 0xe2b75c, palette.metal, officeGroup);

      const porchLantern = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(0.22, 7, 5), 0xfff3c4, 0.015, reg),
        palette.lanternGlow
      );
      porchLantern.position.set(-7.55, 3.05, 0);
      porchLantern.layers.enable(RENDER_LAYERS.ATTACK_FX);
      officeGroup.add(porchLantern);

      const solarFrameGeo = colorizeGeometry(new THREE.BoxGeometry(2.35, 0.12, 2.65), 0xd8dee6, 0.015, reg);
      const solarPanelGeo = reg.trackGeo(new THREE.BoxGeometry(2.18, 0.16, 2.48));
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

      [-2.4, 2.4].forEach((wx) => {
        addLocalBox(reg, 1.56, 1.76, 0.26, wx, 2.25, 6.84, 0x855331, palette.wood, officeGroup);
        addLocalBox(reg, 1.2, 1.42, 0.28, wx, 2.25, 6.86, 0xfff1b8, palette.windowGlow, officeGroup);
        addLocalBox(reg, 1.22, 0.09, 0.32, wx, 2.25, 6.87, 0x7c4e30, palette.wood, officeGroup);
        addLocalBox(reg, 0.09, 1.44, 0.32, wx, 2.25, 6.87, 0x7c4e30, palette.wood, officeGroup);
        addLocalBox(reg, 1.88, 0.18, 0.42, wx, 1.32, 6.9, 0xebd8bc, palette.stone, officeGroup, { castShadow: true });
        addLocalBox(reg, 0.46, 1.56, 0.12, wx - 1.02, 2.25, 6.88, 0x4f845e, palette.wood, officeGroup, { castShadow: true });
        addLocalBox(reg, 0.46, 1.56, 0.12, wx + 1.02, 2.25, 6.88, 0x4f845e, palette.wood, officeGroup, { castShadow: true });
        addLocalBox(reg, 1.62, 0.32, 0.4, wx, 1.12, 7.02, 0x8b5a38, palette.wood, officeGroup, { castShadow: true });
        addLocalBox(reg, 1.46, 0.24, 0.3, wx, 1.32, 7.02, 0x4ca13a, palette.foliage, officeGroup);
        [-0.45, 0, 0.45].forEach((fx, fi) => {
          const fl = new THREE.Mesh(
            colorizeGeometry(new THREE.SphereGeometry(0.14, 6, 4), fi % 2 === 0 ? 0xf7cf52 : 0xe9725d, 0.02, reg),
            palette.blossomFoliage
          );
          fl.position.set(wx + fx, 1.46, 7.05);
          officeGroup.add(fl);
        });
      });

      [-3.4, 3.4].forEach((wz) => {
        addLocalBox(reg, 0.24, 1.65, 1.65, -5.28, 2.25, wz, 0x855331, palette.wood, officeGroup);
        addLocalBox(reg, 0.28, 1.34, 1.34, -5.3, 2.25, wz, 0xfff1b8, palette.windowGlow, officeGroup);
        addLocalBox(reg, 0.32, 0.09, 1.36, -5.31, 2.25, wz, 0x7c4e30, palette.wood, officeGroup);
        addLocalBox(reg, 0.32, 1.36, 0.09, -5.31, 2.25, wz, 0x7c4e30, palette.wood, officeGroup);
        addLocalBox(reg, 0.38, 0.16, 1.85, -5.36, 1.36, wz, 0xebd8bc, palette.stone, officeGroup);
      });

      return { root: officeGroup };
    },
  });

  // Grounded Plaza landmarks registered into chunkMgr
  const plazaLandmarks = registerKidapawanPlazaLandmarks({
    chunkMgr,
    palette,
    lobbyColliders,
    plazaPavingMat,
  });

  // Plaza Perimeter Fence Spans (sliced slabs + bucketed pickets/piers/caps/finials)
  const fenceAxisSlabs: Array<{
    cx: number;
    y: number;
    cz: number;
    w: number;
    h: number;
    d: number;
    hex: number;
    mat: THREE.Material;
    castShadow?: boolean;
  }> = [];
  const picketBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const pierCapBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const pierFinialBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const pierBoxBuckets = new ChunkBucketMap<{ px: number; pz: number }>();

  const registerMintFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) return;
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const slabW = (thickness: number) => (alongX ? len : thickness);
    const slabD = (thickness: number) => (alongX ? thickness : len);

    // Upfront collision box
    lobbyColliders.push({
      cx: mx,
      cz: mz,
      halfW: 0.19,
      halfD: len / 2,
      yawRad: yaw,
    });

    fenceAxisSlabs.push(
      { cx: mx, y: 0.5, cz: mz, w: slabW(0.38), h: 0.88, d: slabD(0.38), hex: 0xe8d3b3, mat: palette.stone },
      {
        cx: mx,
        y: 0.98,
        cz: mz,
        w: alongX ? len + 0.1 : 0.5,
        h: 0.14,
        d: alongX ? 0.5 : len + 0.1,
        hex: 0xf5e8d1,
        mat: palette.stone,
        castShadow: true,
      },
      { cx: mx, y: 1.18, cz: mz, w: slabW(0.08), h: 0.08, d: slabD(0.08), hex: 0x3f664d, mat: palette.metal, castShadow: true },
      { cx: mx, y: 1.84, cz: mz, w: slabW(0.1), h: 0.09, d: slabD(0.1), hex: 0x3f664d, mat: palette.metal, castShadow: true }
    );

    const pCount = Math.max(1, Math.floor((len - 0.8) / 0.65));
    for (let k = 1; k <= pCount; k++) {
      const t = k / (pCount + 1);
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      dummy.position.set(px, 1.5, pz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      picketBuckets.push(px, pz, dummy.matrix.clone());
    }

    const count = Math.max(2, Math.floor(len / 8.5) + 1);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      pierBoxBuckets.push(px, pz, { px, pz });

      dummy.position.set(px, 2.24, pz);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierCapBuckets.push(px, pz, dummy.matrix.clone());

      dummy.position.set(px, 2.46, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierFinialBuckets.push(px, pz, dummy.matrix.clone());
    }
  };
  registerMintFenceSpan(-51.5, 49.4, -4.5, 49.4);
  registerMintFenceSpan(4.5, 49.4, 32.5, 49.4);
  registerMintFenceSpan(39.5, 49.4, 55.8, 49.4);
  registerMintFenceSpan(55.8, -49.2, 55.8, -4.5);
  registerMintFenceSpan(55.8, 4.5, 55.8, 49.4);
  registerMintFenceSpan(-51.5, -49.2, 55.8, -49.2);
  registerMintFenceSpan(-52.1, -49.2, -52.1, -9.2);
  registerMintFenceSpan(-52.1, 9.2, -52.1, 49.4);

  lobbyColliders.push({ cx: 0, cz: 49.6, halfW: 6, halfD: 0.6, yawRad: 0 });
  lobbyColliders.push({ cx: 36, cz: 49.6, halfW: 5, halfD: 0.6, yawRad: 0 });
  lobbyColliders.push({ cx: 56.0, cz: 0, halfW: 0.6, halfD: 6, yawRad: 0 });
  lobbyColliders.push({ cx: -52.4, cz: 0, halfW: 0.4, halfD: 12, yawRad: 0 });

  // Park Exit Gate Portal Feature at West Promenade (-49.2, 0)
  chunkMgr.addFeature({
    id: 'plaza_exit_portal',
    zone: 'park_lobby',
    minX: PARK_EXIT_PORTAL.x - 2.5,
    maxX: PARK_EXIT_PORTAL.x + 2.5,
    minZ: PARK_EXIT_PORTAL.z - 6.2,
    maxZ: PARK_EXIT_PORTAL.z + 6.2,
    minY: 0,
    maxY: 7.5,
    build: (reg) => {
      const exitPortalGroup = new THREE.Group();
      exitPortalGroup.position.set(PARK_EXIT_PORTAL.x, 0.56, PARK_EXIT_PORTAL.z);
      const pPlinthGeo = createBeveledBox(1.88, 0.44, 1.88, 0.06, 1, 0xe5d0b0, 0.02, reg);
      const pTierGeo = createBeveledBox(1.54, 0.48, 1.54, 0.05, 1, 0xecdab9, 0.02, reg);
      const pCapGeo = createBeveledBox(1.50, 0.36, 1.50, 0.05, 1, 0xf7ebd6, 0.02, reg);
      for (const pz of [-4.45, 4.45]) {
        const pPlinth = new THREE.Mesh(pPlinthGeo, palette.stone);
        pPlinth.position.set(0, 0.21, pz);
        pPlinth.castShadow = true;
        pPlinth.receiveShadow = true;
        const pTier = new THREE.Mesh(pTierGeo, palette.stone);
        pTier.position.set(0, 0.66, pz);
        pTier.castShadow = true;
        pTier.receiveShadow = true;
        addLocalBox(reg, 1.18, 4.25, 1.18, 0, 2.95, pz, 0xf4e5cc, palette.stone, exitPortalGroup, { castShadow: true });
        const pCap = new THREE.Mesh(pCapGeo, palette.stone);
        pCap.position.set(0, 5.12, pz);
        pCap.castShadow = true;
        pCap.receiveShadow = true;
        exitPortalGroup.add(pPlinth, pTier, pCap);
        addLocalBox(reg, 0.55, 0.65, 0.85, 0, 4.86, pz + (pz < 0 ? 0.88 : -0.88), 0x8d5837, palette.wood, exitPortalGroup, {
          castShadow: true,
        });
        addLocalBox(reg, 0.75, 0.08, 0.08, 0.82, 4.15, pz, 0x3b4f45, palette.metal, exitPortalGroup);
        const gLantern = new THREE.Mesh(
          colorizeGeometry(new THREE.SphereGeometry(0.24, 7, 5), 0xfff3c4, 0.015, reg),
          palette.lanternGlow
        );
        gLantern.position.set(1.12, 3.88, pz);
        gLantern.layers.enable(RENDER_LAYERS.ATTACK_FX);
        const gCap = new THREE.Mesh(
          colorizeGeometry(new THREE.ConeGeometry(0.32, 0.2, 5), 0x3b4f45, 0.02, reg),
          palette.metal
        );
        gCap.position.set(1.12, 4.12, pz);
        exitPortalGroup.add(gLantern, gCap);
      }
      addLocalBox(reg, 1.38, 0.72, 10.6, 0, 5.56, 0, 0x8d5837, palette.wood, exitPortalGroup, { castShadow: true });
      addLocalBox(reg, 1.62, 0.32, 11.1, 0, 6.02, 0, 0xa86c42, palette.wood, exitPortalGroup, { castShadow: true });
      addLocalBox(reg, 1.48, 0.24, 11.4, -0.58, 6.38, 0, 0xd47644, palette.roof, exitPortalGroup, {
        rz: 0.34,
        castShadow: true,
      });
      addLocalBox(reg, 1.48, 0.24, 11.4, 0.58, 6.38, 0, 0xc76c38, palette.roof, exitPortalGroup, {
        rz: -0.34,
        castShadow: true,
      });
      addLocalBox(reg, 0.36, 0.26, 11.6, 0, 6.66, 0, 0xe8945c, palette.roof, exitPortalGroup, { castShadow: true });

      const exitPortalField = new THREE.Mesh(reg.trackGeo(new THREE.PlaneGeometry(7.8, 4.8)), exitPortalFieldMat);
      exitPortalField.rotation.y = Math.PI / 2;
      exitPortalField.position.set(0, 2.55, 0);
      exitPortalField.layers.enable(RENDER_LAYERS.ATTACK_FX);
      const exitHelixGeo = reg.trackGeo(createPortalSpiralRibbonGeo(2.85, 1.5, 4.2, 0.24, 30));
      const exitHelixA = new THREE.Mesh(exitHelixGeo, exitPortalRibbonMat);
      exitHelixA.position.set(0, 2.55, 0);
      exitHelixA.layers.enable(RENDER_LAYERS.ATTACK_FX);
      const exitHelixB = new THREE.Mesh(exitHelixGeo, exitPortalRibbonMat);
      exitHelixB.position.set(0, 2.55, 0);
      exitHelixB.rotation.y = Math.PI;
      exitHelixB.scale.set(0.84, 0.9, 0.84);
      exitHelixB.layers.enable(RENDER_LAYERS.ATTACK_FX);
      const exitPortalFloorRing = new THREE.Mesh(
        reg.trackGeo(new THREE.RingGeometry(2.6, 3.3, 22).rotateX(-Math.PI / 2)),
        exitPortalRingMat
      );
      exitPortalFloorRing.position.set(0, 0.08, 0);
      exitPortalFloorRing.layers.enable(RENDER_LAYERS.ATTACK_FX);
      exitPortalGroup.add(exitPortalField, exitHelixA, exitHelixB, exitPortalFloorRing);
      return {
        root: exitPortalGroup,
        dynamicObjects: [exitPortalFloorRing, exitHelixA, exitHelixB],
        update: (elapsed) => {
          exitPortalFloorRing.scale.setScalar(0.95 + Math.sin(elapsed * 3.2) * 0.08);
          exitHelixA.rotation.y = elapsed * 1.45;
          exitHelixB.rotation.y = Math.PI - elapsed * 1.85;
        },
      };
    },
  });

  // Combat Zone Exterior Seal & Return Portal Feature
  combatColliders.push({ cx: 2, cz: 0, halfW: 54.4, halfD: 50.0, yawRad: 0 });
  let returnPortalFloorRingRef: THREE.Mesh | null = null;
  let returnPortalActiveState = false;

  const applyReturnPortalState = () => {
    const active = returnPortalActiveState;
    returnPortalFieldMat.uniforms.uColor.value.setHex(active ? 0x10b981 : 0x38bdf8);
    returnPortalFieldMat.uniforms.uSecondaryColor.value.setHex(active ? 0xa7f3d0 : 0xbae6fd);
    returnPortalFieldMat.uniforms.uOpacity.value = active ? 0.85 : 0.35;
    returnPortalFieldMat.uniforms.uActive.value = active ? 1.0 : 0.25;
    returnPortalRingMat.color.setHex(active ? 0x10b981 : 0x38bdf8);
    returnPortalRingMat.opacity = active ? 0.62 : 0.24;
    returnPortalRibbonMat.uniforms.uColor.value.setHex(active ? 0x10b981 : 0x38bdf8);
    returnPortalRibbonMat.uniforms.uSecondaryColor.value.setHex(active ? 0xa7f3d0 : 0xbae6fd);
    returnPortalRibbonMat.uniforms.uOpacity.value = active ? 0.78 : 0.32;
    if (returnPortalFloorRingRef) {
      returnPortalFloorRingRef.scale.setScalar(active ? 1.18 : 0.92);
    }
  };

  chunkMgr.addFeature({
    id: 'combat_return_portal',
    zone: 'combat_zone',
    minX: COMBAT_RETURN_PORTAL.x - 2.5,
    maxX: COMBAT_RETURN_PORTAL.x + 2.5,
    minZ: COMBAT_RETURN_PORTAL.z - 5.2,
    maxZ: COMBAT_RETURN_PORTAL.z + 5.2,
    minY: 0,
    maxY: 6.5,
    build: (reg) => {
      const returnPortalGroup = new THREE.Group();
      returnPortalGroup.position.set(COMBAT_RETURN_PORTAL.x, 0.25, COMBAT_RETURN_PORTAL.z);
      const rPlinthGeo = createBeveledBox(1.68, 0.44, 1.68, 0.05, 1, 0x4a4e54, 0.02, reg);
      for (const rz of [-3.7, 3.7]) {
        const rp = new THREE.Mesh(rPlinthGeo, palette.stone);
        rp.position.set(0, 0.22, rz);
        rp.castShadow = true;
        rp.receiveShadow = true;
        returnPortalGroup.add(rp);
        addLocalBox(reg, 1.25, 5.0, 1.25, 0, 2.5, rz, 0x5c6066, palette.stone, returnPortalGroup, { castShadow: true });
      }
      addLocalBox(reg, 1.45, 0.95, 8.9, 0, 5.15, 0, 0x3b484e, palette.metal, returnPortalGroup, { castShadow: true });
      const lintelCap = new THREE.Mesh(
        createBeveledBox(1.56, 0.28, 9.05, 0.05, 1, 0xc78926, 0.02, reg),
        palette.matte
      );
      lintelCap.position.set(0, 5.65, 0);
      lintelCap.castShadow = true;
      returnPortalGroup.add(lintelCap);

      const returnPortalField = new THREE.Mesh(reg.trackGeo(new THREE.PlaneGeometry(6.4, 4.4)), returnPortalFieldMat);
      returnPortalField.rotation.y = Math.PI / 2;
      returnPortalField.position.set(0, 2.35, 0);
      returnPortalField.layers.enable(RENDER_LAYERS.ATTACK_FX);
      const returnHelixGeo = reg.trackGeo(createPortalSpiralRibbonGeo(2.45, 1.5, 3.8, 0.22, 30));
      const returnHelixA = new THREE.Mesh(returnHelixGeo, returnPortalRibbonMat);
      returnHelixA.position.set(0, 2.35, 0);
      returnHelixA.layers.enable(RENDER_LAYERS.ATTACK_FX);
      const returnHelixB = new THREE.Mesh(returnHelixGeo, returnPortalRibbonMat);
      returnHelixB.position.set(0, 2.35, 0);
      returnHelixB.rotation.y = Math.PI;
      returnHelixB.scale.set(0.84, 0.9, 0.84);
      returnHelixB.layers.enable(RENDER_LAYERS.ATTACK_FX);
      const returnPortalFloorRing = new THREE.Mesh(
        reg.trackGeo(new THREE.RingGeometry(2.3, 3.0, 22).rotateX(-Math.PI / 2)),
        returnPortalRingMat
      );
      returnPortalFloorRing.position.set(0, 0.08, 0);
      returnPortalFloorRing.layers.enable(RENDER_LAYERS.ATTACK_FX);
      returnPortalGroup.add(returnPortalField, returnHelixA, returnHelixB, returnPortalFloorRing);
      returnPortalFloorRingRef = returnPortalFloorRing;
      applyReturnPortalState();
      return {
        root: returnPortalGroup,
        dynamicObjects: [returnPortalFloorRing, returnHelixA, returnHelixB],
        update: (elapsed) => {
          returnPortalFloorRing.scale.setScalar(0.96 + Math.sin(elapsed * 3.0) * 0.1);
          returnHelixA.rotation.y = elapsed * 1.4;
          returnHelixB.rotation.y = Math.PI - elapsed * 1.8;
        },
      };
    },
  });

  // Bounty & World Event Sky Beacons (2 lightweight shared groups in combatGroup)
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
    const beam = new THREE.Mesh(registry.trackGeo(new THREE.CylinderGeometry(0.45, 0.95, 34, 10, 1, true)), beamMat);
    beam.position.y = 17;
    const ring = new THREE.Mesh(
      registry.trackGeo(new THREE.RingGeometry(2.8, 3.4, 22).rotateX(-Math.PI / 2)),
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

  // =========================================================================
  // 4. Batched Window & Apocalyptic Building Feature System
  // =========================================================================
  const winGlassBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const darkWinBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const winFrameBuckets = new ChunkBucketMap<THREE.Matrix4>();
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
    if (rand() < 0.16) {
      winGlassBuckets.push(wx, wz, dummy.matrix.clone());
    } else {
      darkWinBuckets.push(wx, wz, dummy.matrix.clone());
    }

    dummy.scale.set(sw + 0.26, sh + 0.24, 0.88);
    dummy.updateMatrix();
    winFrameBuckets.push(wx, wz, dummy.matrix.clone());
  };

  let buildingCounter = 0;
  const registerDetailedBuilding = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roofHex: number,
    wallHex: number,
    isFlat: boolean,
    extraDecorator?: (g: THREE.Group, reg: ResourceRegistry) => void
  ) => {
    const id = `combat_bldg_${buildingCounter++}`;
    const wWeath = weatherHex(wallHex, 0.54, 0.48);
    const rWeath = weatherHex(roofHex, 0.52, 0.42);
    const trimWeath = weatherHex(0xd6cbb8, 0.55, 0.45);
    const damaged = rand() < 0.68;
    const roofTiltZ = damaged ? (rand() - 0.5) * 0.14 : 0;
    const roofTiltX = damaged ? (rand() - 0.5) * 0.1 : 0;

    // Queue windows & collider upfront deterministically
    const floors = Math.max(1, Math.min(5, Math.floor(h / 3.6)));
    queueWindow(x, 0.14 + 1.6, z + d / 2 + 0.08, Math.min(3.0, w * 0.22), 2.3, 0);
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

    chunkMgr.addFeature({
      id,
      zone: 'combat_zone',
      minX: x - w * 0.5 - 1.2,
      maxX: x + w * 0.5 + 1.2,
      minZ: z - d * 0.5 - 1.8,
      maxZ: z + d * 0.5 + 1.8,
      minY: 0,
      maxY: h + 5,
      build: (reg) => {
        const g = new THREE.Group();
        g.position.set(x, 0.14, z);
        addLocalBox(reg, w + 1.0, 0.36, d + 1.0, 0, 0.18, 0, 0x4b4a48, palette.stone, g);
        addLocalBox(reg, w, h, d, 0, h / 2 + 0.2, 0, wWeath, palette.stone, g, { castShadow: true, jitter: 0.05 });
        for (let fl = 1; fl < floors; fl++) {
          addLocalBox(reg, w + 0.32, 0.26, d + 0.32, 0, 0.2 + fl * 3.5, 0, trimWeath, palette.stone, g);
        }
        addLocalBox(reg, w + 0.62, 0.4, d + 0.62, 0, h + 0.2, 0, trimWeath, palette.stone, g);

        if (isFlat) {
          addLocalBox(reg, w + 0.48, 0.82, d + 0.48, 0, h + 0.62, 0, rWeath, palette.roof, g, { castShadow: true });
          if (h >= 8) {
            addLocalBox(reg, w * 0.24, 2.0, d * 0.24, w * 0.18, h + 1.9, -d * 0.16, trimWeath, palette.stone, g);
            addLocalBox(reg, 2.0, 1.0, 1.6, -w * 0.22, h + 1.4, d * 0.18, 0x454a50, palette.metal, g, {
              rz: damaged ? 0.18 : 0,
            });
          }
          if (damaged) {
            addLocalBox(reg, w * 0.42, 0.45, d * 0.38, -w * 0.16, h + 1.15, d * 0.12, 0x262324, palette.road, g, {
              rx: 0.14,
              rz: -0.16,
            });
          }
        } else {
          const rh = Math.min(3.8, h * 0.44);
          const pyr = new THREE.Mesh(makeLocalPyramidGeo(rWeath, reg), palette.roof);
          pyr.position.y = h + rh / 2 + 0.32;
          pyr.scale.set(w + 1.15, rh, d + 1.15);
          if (damaged) {
            pyr.rotation.z = roofTiltZ;
            pyr.rotation.x = roofTiltX;
          }
          pyr.castShadow = true;
          g.add(pyr);
        }

        addLocalBox(reg, Math.min(5.0, w * 0.35), 0.28, 1.7, 0, 2.85, d / 2 + 0.85, rWeath, palette.roof, g, {
          rx: damaged ? 0.22 : 0.06,
          rz: damaged ? -0.14 : 0,
        });
        if (damaged) {
          addLocalBox(reg, Math.min(3.4, w * 0.26), 0.24, 0.18, 0, 1.85, d / 2 + 0.18, 0x493525, palette.wood, g, {
            rz: 0.18,
          });
          addLocalBox(reg, Math.min(3.2, w * 0.24), 0.24, 0.18, 0, 1.32, d / 2 + 0.18, 0x3d2c1e, palette.wood, g, {
            rz: -0.15,
          });
        }

        if (extraDecorator) {
          extraDecorator(g, reg);
        }
        return { root: g };
      },
    });
  };

  // Osmeña Dr Broken Corner Steps & Ransacked Market Stalls
  chunkMgr.addFeature({
    id: 'combat_osmena_steps',
    zone: 'combat_zone',
    minX: -53.5,
    maxX: -47,
    minZ: -52.5,
    maxZ: -46.5,
    minY: 0,
    maxY: 1,
    build: (reg) => {
      const g = new THREE.Group();
      addLocalBox(reg, 5.5, 0.65, 5.0, -50.2, 0.35, -49.5, 0x6b6760, palette.stone, g);
      return { root: g };
    },
  });
  for (let sx = -36; sx <= 34; sx += 10) {
    if (Math.abs(sx) < 6.5) continue;
    combatColliders.push({ cx: sx, cz: -49.2, halfW: 3.3, halfD: 2.15, yawRad: 0 });
    chunkMgr.addFeature({
      id: `combat_stall_${sx}`,
      zone: 'combat_zone',
      minX: sx - 4,
      maxX: sx + 4,
      minZ: -52,
      maxZ: -46.5,
      minY: 0,
      maxY: 5,
      build: (reg) => {
        const stall = new THREE.Group();
        stall.position.set(sx, 0.2, -49.2);
        const tilt = (((sx * 7) % 5) - 2) * 0.04;
        addLocalBox(reg, 6.5, 2.6, 4.2, 0, 1.3, 0, 0x6f675d, palette.stone, stall, { castShadow: true });
        addLocalBox(reg, 2.8, 1.0, 0.16, 0, 1.5, -2.14, 0x1a191c, palette.metal, stall);
        addLocalBox(reg, 3.1, 0.22, 0.22, 0, 1.5, -2.2, 0x4a3525, palette.wood, stall, { rz: 0.18 });
        const pyr = new THREE.Mesh(makeLocalPyramidGeo(0x6b3a2c, reg), palette.roof);
        pyr.position.y = 3.22;
        pyr.rotation.z = tilt;
        pyr.scale.set(7.1, 1.35, 4.8);
        pyr.castShadow = true;
        stall.add(pyr);
        return { root: stall };
      },
    });
  }

  // =========================================================================
  // 5. Civic Center Landmarks (City Hall LOD, Gym LOD, Pavilion, Multi-Courts, Oval, Overpass, etc.)
  // =========================================================================

  // 5A. Kidapawan City Hall (94, 0.2, 56) — upfront window queueing + colliders
  queueWindow(94 - 10.8, 0.2 + 2.6, 56, 3.8, 3.6, Math.PI / 2);
  queueWindow(94 - 10.8, 0.2 + 7.8, 56, 3.8, 2.2, Math.PI / 2);
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    queueWindow(94 - 1 + Math.cos(ang) * 6.5, 0.2 + 12.5, 56 + Math.sin(ang) * 6.5, 0.95, 1.65, -ang + Math.PI / 2);
  }
  for (const wz of [-16.5, 16.5]) {
    for (let fz = -6; fz <= 6; fz += 3.0) {
      queueWindow(94 - 6.08, 0.2 + 3.6, 56 + wz + fz, 1.45, 2.2, Math.PI / 2);
      queueWindow(94 - 6.08, 0.2 + 7.8, 56 + wz + fz, 1.45, 2.2, Math.PI / 2);
    }
  }
  combatColliders.push({ cx: 96, cz: 56, halfW: 8.6, halfD: 25.6, yawRad: 0 });
  combatColliders.push({ cx: 86, cz: 56, halfW: 4.6, halfD: 8.4, yawRad: 0 });

  chunkMgr.addFeature({
    id: 'combat_city_hall',
    zone: 'combat_zone',
    minX: 70,
    maxX: 112,
    minZ: 24,
    maxZ: 88,
    minY: 0,
    maxY: 26,
    build: (reg) => {
      const hallLod = new THREE.LOD();
      hallLod.position.set(94, 0.2, 56);
      const hallHi = new THREE.Group();

      const chPave = makeLocalTiledSlab(40, 0.34, 62, 6, 9, pavingMat, reg);
      chPave.position.set(-4, 0.17, 0);
      hallHi.add(chPave);

      addLocalBox(reg, 17.2, 0.85, 51.2, 2, 0.42, 0, 0x625e58, palette.stone, hallHi);
      addLocalBox(reg, 16, 10.6, 50, 2, 5.6, 0, 0x736c63, palette.stone, hallHi, { castShadow: true });
      addLocalBox(reg, 17.4, 0.72, 51.4, 2, 11.1, 0, 0x666058, palette.stone, hallHi);
      addLocalBox(reg, 16.8, 0.4, 50.6, 2, 5.7, 0, 0x5c5750, palette.stone, hallHi);
      addLocalBox(reg, 0.45, 0.88, 50.6, -6.4, 11.8, 0, 0x6a635b, palette.stone, hallHi);

      addLocalBox(reg, 6.5, 11.4, 16.8, -7.5, 5.8, 0, 0x766f66, palette.stone, hallHi, { castShadow: true });
      for (let cz = -6.2; cz <= 6.2; cz += 2.48) {
        const snapped = Math.abs(cz + 1.24) < 0.5;
        addLocalBox(reg, 1.15, 0.7, 1.15, -10.9, 0.7, cz, 0x655f57, palette.stone, hallHi);
        const colH = snapped ? 4.4 : 9.2;
        const colMesh = new THREE.Mesh(
          colorizeGeometry(new THREE.CylinderGeometry(0.4, 0.48, colH, 9), 0x7d766d, 0.03, reg),
          palette.stone
        );
        colMesh.position.set(-10.9, 0.9 + colH * 0.5, cz);
        colMesh.castShadow = true;
        hallHi.add(colMesh);
        if (!snapped) {
          addLocalBox(reg, 1.2, 0.55, 1.2, -10.9, 10.3, cz, 0x6d665d, palette.stone, hallHi);
        }
      }
      for (let st = 0; st < 3; st++) {
        addLocalBox(reg, 1.4 + st * 1.1, 0.35, 14 + st * 1.2, -12.0 - st * 0.55, 0.9 - st * 0.28, 0, 0x625d56, palette.stone, hallHi);
      }
      const pediment = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.1, 9.2, 3.8, 3).rotateY(Math.PI / 2), 0x6e6860, 0.035, reg),
        palette.stone
      );
      pediment.position.set(-8.4, 13.0, 0);
      pediment.rotation.z = -0.05;
      pediment.castShadow = true;
      hallHi.add(pediment);

      const chDrum = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.6, 3.4, 16), 0x6f6860, 0.03, reg),
        palette.stone
      );
      chDrum.position.set(-1, 12.4, 0);
      hallHi.add(chDrum);

      const chDome = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(6.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x6b3228, 0.04, reg),
        palette.roof
      );
      chDome.position.set(-1, 13.8, 0);
      chDome.castShadow = true;
      hallHi.add(chDome);

      const chLantern = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(1.15, 1.35, 2.2, 10), 0x6d675f, 0.03, reg),
        palette.stone
      );
      chLantern.position.set(-1, 20.5, 0);
      hallHi.add(chLantern);
      const chCupola = new THREE.Mesh(
        colorizeGeometry(new THREE.ConeGeometry(1.35, 1.9, 10), 0x612e25, 0.035, reg),
        palette.roof
      );
      chCupola.position.set(-1, 22.4, 0);
      chCupola.rotation.z = 0.14;
      hallHi.add(chCupola);
      const chFinial = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.12, 2.2, 6), 0x6b5c42, 0.02, reg),
        palette.metal
      );
      chFinial.position.set(-0.75, 24.0, 0);
      chFinial.rotation.z = -0.35;
      hallHi.add(chFinial);

      const hallSolarGeo = reg.trackGeo(new THREE.BoxGeometry(5.6, 0.22, 2.9));
      for (const wz of [-16.5, 16.5]) {
        addLocalBox(reg, 16.6, 1.8, 17, 2, 11.8, wz, 0x693629, palette.roof, hallHi, { castShadow: true });
        for (let sz = -5.4; sz <= 5.4; sz += 3.6) {
          const sl1 = new THREE.Mesh(hallSolarGeo, solarMat);
          sl1.position.set(-1.5, 12.9, wz + sz);
          sl1.rotation.z = 0.22;
          const sl2 = new THREE.Mesh(hallSolarGeo, solarMat);
          sl2.position.set(5.2, 12.9, wz + sz);
          sl2.rotation.z = -0.18;
          hallHi.add(sl1, sl2);
        }
      }
      hallLod.addLevel(hallHi, 0);

      const hallLo = new THREE.Group();
      addLocalBox(reg, 16, 10.6, 50, 2, 5.5, 0, 0x736c63, palette.stone, hallLo);
      const chDomeLo = new THREE.Mesh(
        colorizeGeometry(new THREE.SphereGeometry(6.35, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x6b3228, 0.035, reg),
        palette.roof
      );
      chDomeLo.position.set(-1, 13.6, 0);
      hallLo.add(chDomeLo);
      hallLod.addLevel(hallLo, 145);

      return { root: hallLod, lods: [hallLod] };
    },
  });

  // 5B. Post Office, CSWDO, Police, Baptist Church, Grand Shine Hotel
  registerDetailedBuilding(116, 34, 16, 7.5, 22, 0xa84d3c, 0xf2ece1, false);
  registerDetailedBuilding(114, 78, 18, 7.2, 24, 0x7c8794, 0xeaeef3, false);
  registerDetailedBuilding(98, 114, 24, 8.8, 22, 0x2563eb, 0xf1f5f9, true);
  registerDetailedBuilding(156, -42, 20, 9.5, 24, 0x9c3b36, 0xf3efe8, false);
  registerDetailedBuilding(158, 208, 22, 18.0, 28, 0x334155, 0xf1f5f9, true);

  // 5C. Kidapawan City Gymnasium (46, 0.2, 108)
  for (let gz = -7; gz <= 15; gz += 7) {
    queueWindow(46 - 13.1, 0.2 + 6.4, 108 + gz, 3.1, 1.75, Math.PI / 2);
    queueWindow(46 + 13.1, 0.2 + 6.4, 108 + gz, 3.1, 1.75, Math.PI / 2);
  }
  combatColliders.push({ cx: 46, cz: 109, halfW: 13.4, halfD: 21.8, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'combat_gym',
    zone: 'combat_zone',
    minX: 29,
    maxX: 63,
    minZ: 81,
    maxZ: 135,
    minY: 0,
    maxY: 14,
    build: (reg) => {
      const gymLod = new THREE.LOD();
      gymLod.position.set(46, 0.2, 108);
      const gymHi = new THREE.Group();
      const gymPad = makeLocalTiledSlab(32, 0.28, 52, 5, 8, pavingMat, reg);
      gymPad.position.set(0, 0.14, -4);
      gymHi.add(gymPad);
      addLocalBox(reg, 26, 9.2, 36, 0, 4.7, 4, 0x6f685f, palette.stone, gymHi, { castShadow: true });
      for (let gz = -10; gz <= 18; gz += 7) {
        addLocalBox(reg, 26.7, 9.2, 0.9, 0, 4.7, gz, 0x5c5750, palette.stone, gymHi);
      }
      addLocalBox(reg, 14.8, 0.7, 37.6, -6.5, 10.6, 4, 0x693829, palette.roof, gymHi, { rz: 0.24, castShadow: true });
      addLocalBox(reg, 14.8, 0.7, 37.6, 6.5, 10.4, 4, 0x5c3023, palette.roof, gymHi, { rz: -0.32, castShadow: true });
      addLocalBox(reg, 1.1, 0.5, 37.8, 0, 12.2, 4, 0x666057, palette.stone, gymHi);
      addLocalBox(reg, 26, 6.4, 7.5, 0, 3.3, -17.5, 0x6d665c, palette.stone, gymHi, { castShadow: true });
      const gymArch = new THREE.Mesh(
        colorizeGeometry(
          new THREE.CylinderGeometry(5.2, 5.2, 1.4, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
          0x6b655c,
          0.03,
          reg
        ),
        palette.stone
      );
      gymArch.position.set(6.5, 6.5, -20.8);
      gymHi.add(gymArch);
      addLocalBox(reg, 8.5, 4.2, 2.2, -2.5, 2.2, -21.8, 0x354d47, palette.matte, gymHi, { castShadow: true });
      gymLod.addLevel(gymHi, 0);

      const gymLo = new THREE.Group();
      addLocalBox(reg, 26, 9.5, 42, 0, 4.8, 0, 0x6f685f, palette.stone, gymLo);
      addLocalBox(reg, 27, 1.2, 38, 0, 10.2, 4, 0x693829, palette.roof, gymLo);
      gymLod.addLevel(gymLo, 145);
      return { root: gymLod, lods: [gymLod] };
    },
  });

  // Cracked Planter Island & Scorched Palms in front of Gymnasium (44, 0.2, 74)
  combatColliders.push({ cx: 44, cz: 74, halfW: 5.5, halfD: 4.5, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'combat_blue_island',
    zone: 'combat_zone',
    minX: 36,
    maxX: 52,
    minZ: 66,
    maxZ: 82,
    minY: 0,
    maxY: 9,
    build: (reg) => {
      const blueIsland = new THREE.Group();
      blueIsland.position.set(44, 0.2, 74);
      const blueWall = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(6.8, 7.1, 1.3, 16, 1, false, 0, Math.PI), 0x42565c, 0.035, reg),
        palette.stone
      );
      blueWall.position.y = 0.65;
      blueWall.rotation.y = Math.PI * 0.75;
      blueWall.castShadow = true;
      blueIsland.add(blueWall);
      const islandLawn = new THREE.Mesh(
        colorizeGeometry(new THREE.CylinderGeometry(6.4, 6.4, 0.2, 16, 1, false, 0, Math.PI), 0x3f4c31, 0.04, reg),
        palette.grass
      );
      islandLawn.position.y = 1.32;
      islandLawn.rotation.y = Math.PI * 0.75;
      blueIsland.add(islandLawn);
      const frondGeo = colorizeGeometry(
        new THREE.CapsuleGeometry(0.32, 2.2, 2, 6).rotateZ(Math.PI / 2),
        0x3f4c2f,
        0.04,
        reg
      );
      const trkGeo = colorizeGeometry(new THREE.CylinderGeometry(0.22, 0.34, 6.5, 7), 0x3b2c22, 0.04, reg);
      for (const [px, pz] of [
        [-1.6, -1.0],
        [1.5, 0.8],
      ]) {
        const pTrk = new THREE.Mesh(trkGeo, palette.wood);
        pTrk.position.set(px, 4.4, pz);
        pTrk.rotation.z = px < 0 ? 0.14 : -0.18;
        pTrk.castShadow = true;
        blueIsland.add(pTrk);
        for (let f = 0; f < 5; f++) {
          const fa = (f / 5) * Math.PI * 2;
          const frond = new THREE.Mesh(frondGeo, palette.foliage);
          frond.position.set(px + Math.cos(fa) * 1.25, 7.2, pz + Math.sin(fa) * 1.25);
          frond.rotation.y = -fa;
          frond.rotation.z = -0.45;
          frond.scale.set(1, 0.42, 0.9);
          frond.castShadow = true;
          blueIsland.add(frond);
        }
      }
      return { root: blueIsland };
    },
  });

  // 5D. Pavilion, Multi-Courts, DBP & KCDOTREMCO
  for (let px = -12; px <= 12; px += 6) {
    for (const pz of [-9.5, 9.5]) {
      combatColliders.push({ cx: -24 + px, cz: 84 + pz, halfW: 0.55, halfD: 0.55, yawRad: 0, phaseable: true });
    }
  }
  chunkMgr.addFeature({
    id: 'combat_pavilion',
    zone: 'combat_zone',
    minX: -40,
    maxX: -8,
    minZ: 70,
    maxZ: 98,
    minY: 0,
    maxY: 11,
    build: (reg) => {
      const pavGroup = new THREE.Group();
      pavGroup.position.set(-24, 0.2, 84);
      const pavPad = makeLocalTiledSlab(28, 0.5, 22, 4.5, 3.5, pavingMat, reg);
      pavPad.position.set(0, 0.25, 0);
      pavGroup.add(pavPad);
      const colPlinthGeo = createBeveledPlinth(0.68, 0.50, 0.54, 6, 2, 0x80796f, reg);
      const colShaftGeo = createBeveledBox(0.85, 6.0, 0.85, 0.05, 1, 0x6b655c, 0.025, reg);
      for (let px = -12; px <= 12; px += 6) {
        for (const pz of [-9.5, 9.5]) {
          const plinthMesh = new THREE.Mesh(colPlinthGeo, palette.stone);
          plinthMesh.position.set(px, 0.48, pz);
          plinthMesh.castShadow = true;
          plinthMesh.receiveShadow = true;
          const colMesh = new THREE.Mesh(colShaftGeo, palette.stone);
          colMesh.position.set(px, 3.6, pz);
          colMesh.castShadow = true;
          colMesh.receiveShadow = true;
          pavGroup.add(plinthMesh, colMesh);
        }
      }
      addLocalBox(reg, 30.6, 0.65, 13.0, 0, 7.8, -5.6, 0x3b4d3f, palette.roof, pavGroup, {
        rx: 0.25,
        rz: 0.04,
        castShadow: true,
      });
      addLocalBox(reg, 30.6, 0.65, 13.0, 0, 7.6, 5.6, 0x344338, palette.roof, pavGroup, {
        rx: -0.28,
        rz: -0.05,
        castShadow: true,
      });
      const ridgeClerestory = new THREE.Mesh(
        createBeveledBox(14, 1.4, 10, 0.08, 1, 0x415445, 0.02, reg),
        palette.roof
      );
      ridgeClerestory.position.set(0, 9.4, 0);
      ridgeClerestory.rotation.z = 0.08;
      ridgeClerestory.castShadow = true;
      ridgeClerestory.receiveShadow = true;
      pavGroup.add(ridgeClerestory);
      addLocalBox(reg, 10, 0.5, 4.5, 0, 5.4, -11.5, 0x3b4a3e, palette.roof, pavGroup, { rx: 0.14 });
      return { root: pavGroup };
    },
  });

  chunkMgr.addFeature({
    id: 'combat_multi_courts',
    zone: 'combat_zone',
    minX: -9,
    maxX: 17,
    minZ: 73,
    maxZ: 103,
    minY: 0,
    maxY: 4,
    build: (reg) => {
      const courtsGroup = new THREE.Group();
      courtsGroup.position.set(4, 0.22, 88);
      addLocalBox(reg, 24, 0.3, 28, 0, 0.15, 0, 0x635e56, palette.stone, courtsGroup);
      const surfGeo = reg.trackGeo(new THREE.BoxGeometry(9.6, 0.09, 11.8));
      const poleGeo = colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 6), 0x3b4145, 0.02, reg);
      for (const [cx, cz] of [
        [-5.5, -6.8],
        [5.5, -6.8],
        [-5.5, 6.8],
        [5.5, 6.8],
      ]) {
        const cSurface = new THREE.Mesh(surfGeo, courtMat);
        cSurface.position.set(cx, 0.33, cz);
        cSurface.receiveShadow = true;
        courtsGroup.add(cSurface);
        const pole = new THREE.Mesh(poleGeo, palette.metal);
        pole.position.set(cx, 1.35, cz - 5.6);
        pole.rotation.z = cx < 0 ? 0.22 : -0.18;
        courtsGroup.add(pole);
        addLocalBox(reg, 1.4, 0.85, 0.12, cx, 2.3, cz - 5.4, 0x706c66, palette.stone, courtsGroup, {
          rz: cx < 0 ? 0.22 : -0.18,
        });
      }
      return { root: courtsGroup };
    },
  });

  registerDetailedBuilding(-36, 118, 22, 10.5, 16, 0x568cb8, 0xf7efe0, true);
  registerDetailedBuilding(-44, 154, 18, 8.2, 18, 0x4ca393, 0xf5ebd6, true);

  // DepEd Division Office & Pilot Oval
  registerDetailedBuilding(110, 156, 30, 8.2, 12, 0x568cb8, 0xf7efe0, false);
  registerDetailedBuilding(118, 174, 12, 8.2, 26, 0x568cb8, 0xf7efe0, false);

  chunkMgr.addFeature({
    id: 'combat_pilot_oval',
    zone: 'combat_zone',
    minX: 62,
    maxX: 110,
    minZ: 165,
    maxZ: 259,
    minY: 0,
    maxY: 2,
    build: (reg) => {
      const ovalGroup = new THREE.Group();
      ovalGroup.position.set(86, 0.2, 212);
      addLocalBox(reg, 44, 0.22, 46, 0, 0.11, 0, 0x6e5848, palette.stone, ovalGroup);
      const trackSemiGeo = colorizeGeometry(new THREE.CylinderGeometry(22, 22, 0.22, 18), 0x6e5848, 0.03, reg);
      for (const oz of [-23, 23]) {
        const semiTrack = new THREE.Mesh(trackSemiGeo, palette.stone);
        semiTrack.position.set(0, 0.11, oz);
        semiTrack.receiveShadow = true;
        ovalGroup.add(semiTrack);
      }
      addLocalBox(reg, 34, 0.28, 44, 0, 0.15, 0, 0x465239, palette.grass, ovalGroup);
      const fieldSemiGeo = colorizeGeometry(new THREE.CylinderGeometry(17, 17, 0.28, 18), 0x465239, 0.035, reg);
      for (const oz of [-22, 22]) {
        const semiField = new THREE.Mesh(fieldSemiGeo, palette.grass);
        semiField.position.set(0, 0.15, oz);
        semiField.receiveShadow = true;
        ovalGroup.add(semiField);
      }
      addLocalBox(reg, 32, 0.04, 0.5, 0, 0.31, 0, 0x8d8982, palette.roadMarking, ovalGroup);
      return { root: ovalGroup };
    },
  });

  registerDetailedBuilding(24, 166, 12, 5.2, 34, 0x64748b, 0xefeae2, false);
  registerDetailedBuilding(24, 218, 12, 5.2, 38, 0x2e8b57, 0xefeae2, false);
  registerDetailedBuilding(-6, 172, 16, 6.0, 32, 0x2e8b57, 0xf1f5f9, false);
  registerDetailedBuilding(-6, 224, 14, 5.5, 36, 0x3b82f6, 0xf1f5f9, false);
  registerDetailedBuilding(-34, 198, 16, 5.5, 44, 0xa84d3c, 0xefeae2, false);
  registerDetailedBuilding(-32, 244, 18, 5.5, 22, 0x64748b, 0xefeae2, false);

  // Pedestrian Overpass
  combatColliders.push({ cx: -81.8, cz: 146, halfW: 0.75, halfD: 0.9, yawRad: 0, phaseable: true });
  combatColliders.push({ cx: -54.2, cz: 146, halfW: 0.75, halfD: 0.9, yawRad: 0, phaseable: true });
  combatColliders.push({ cx: -68, cz: 146, halfW: 0.7, halfD: 0.8, yawRad: 0, phaseable: true });
  chunkMgr.addFeature({
    id: 'combat_overpass',
    zone: 'combat_zone',
    minX: -87,
    maxX: -49,
    minZ: 138,
    maxZ: 154,
    minY: 0,
    maxY: 11,
    build: (reg) => {
      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(-68, 0, 146);
      addLocalBox(reg, 1.1, 6.2, 1.4, -13.8, 3.1, 0, 0x94a3b8, palette.stone, bridgeGroup, { castShadow: true });
      addLocalBox(reg, 1.1, 6.2, 1.4, 13.8, 3.1, 0, 0x94a3b8, palette.stone, bridgeGroup, { castShadow: true });
      addLocalBox(reg, 1.0, 6.2, 1.2, 0, 3.1, 0, 0x94a3b8, palette.stone, bridgeGroup, { castShadow: true });
      addLocalBox(reg, 29.5, 0.7, 3.2, 0, 6.3, 0, 0xcbd5e1, palette.stone, bridgeGroup, { castShadow: true });
      addLocalBox(reg, 29.5, 1.3, 0.25, 0, 7.2, -1.5, 0x475569, palette.metal, bridgeGroup);
      addLocalBox(reg, 29.5, 1.3, 0.25, 0, 7.2, 1.5, 0x475569, palette.metal, bridgeGroup);
      addLocalBox(reg, 30.2, 0.4, 3.8, 0, 9.2, 0, 0x3b82f6, palette.matte, bridgeGroup, { castShadow: true });
      addLocalBox(reg, 2.2, 0.5, 11, -15.5, 3.3, 5.2, 0x94a3b8, palette.stone, bridgeGroup, { rx: 0.54, castShadow: true });
      addLocalBox(reg, 2.2, 0.5, 11, 15.5, 3.3, -5.2, 0x94a3b8, palette.stone, bridgeGroup, {
        rx: -0.54,
        castShadow: true,
      });
      return { root: bridgeGroup };
    },
  });

  // Midway Hospital, Allan's Bookstore, CMC, Blue Solar, Construction Tower, Medical Center, Commercial Complex
  registerDetailedBuilding(-10, -72, 22, 14.5, 14, 0x0f766e, 0xf6ebd2, true, (g, reg) => {
    addLocalBox(reg, 2.6, 0.8, 0.26, 0, 12.2, 7.15, 0xef4444, palette.matte, g);
    addLocalBox(reg, 0.8, 2.6, 0.26, 0, 12.2, 7.15, 0xef4444, palette.matte, g);
  });
  registerDetailedBuilding(-42, -76, 16, 8.5, 14, 0xa8382b, 0xeaeef3, false);
  registerDetailedBuilding(66, -86, 46, 11.5, 14, 0x9c3b36, 0xf2eee6, false);
  registerDetailedBuilding(96, -114, 14, 10.5, 58, 0x8f3c2d, 0xf2eee6, false);
  registerDetailedBuilding(62, -142, 42, 10.0, 14, 0x9c3b36, 0xf2eee6, false);

  for (let wz = -3.4; wz <= 3.4; wz += 2.2) {
    queueWindow(-104 + 14.08, 0.2 + 3.5, -4 + wz, 1.6, 2.2, Math.PI / 2);
    queueWindow(-104 + 14.08, 0.2 + 7.4, -4 + wz, 1.6, 2.2, Math.PI / 2);
  }
  combatColliders.push({ cx: -104, cz: -4, halfW: 14.4, halfD: 5.8, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'combat_blue_solar',
    zone: 'combat_zone',
    minX: -120,
    maxX: -88,
    minZ: -12,
    maxZ: 4,
    minY: 0,
    maxY: 13,
    build: (reg) => {
      const blueBldg = new THREE.Group();
      blueBldg.position.set(-104, 0.2, -4);
      addLocalBox(reg, 28, 10.6, 11, 0, 5.3, 0, 0x6c6c6e, palette.stone, blueBldg, { castShadow: true });
      addLocalBox(reg, 29, 1.2, 12, 0, 11.0, 0, 0x263f63, palette.matte, blueBldg, { castShadow: true });
      const bSolarGeo = reg.trackGeo(new THREE.BoxGeometry(3.0, 0.24, 9.0));
      for (let bx = -11; bx <= 11; bx += 3.6) {
        const s = new THREE.Mesh(bSolarGeo, solarMat);
        s.position.set(bx, 11.78, 0);
        s.rotation.z = bx % 2 === 0 ? 0.12 : -0.08;
        blueBldg.add(s);
      }
      return { root: blueBldg };
    },
  });

  for (let fl = 0; fl < 6; fl++) {
    for (let wz = -10.5; wz <= -1.5; wz += 3.0) {
      queueWindow(-106 + 12.1, 0.2 + 2.1 + fl * 3.4, 34 + wz, 2.0, 1.8, Math.PI / 2);
    }
  }
  combatColliders.push({ cx: -106, cz: 28, halfW: 12.4, halfD: 6.8, yawRad: 0 });
  combatColliders.push({ cx: -92.8, cz: 45, halfW: 0.45, halfD: 9.2, yawRad: 0 });
  chunkMgr.addFeature({
    id: 'combat_construction_tower',
    zone: 'combat_zone',
    minX: -120,
    maxX: -91,
    minZ: 20,
    maxZ: 56,
    minY: 0,
    maxY: 23,
    build: (reg) => {
      const constrGroup = new THREE.Group();
      constrGroup.position.set(-106, 0.2, 34);
      addLocalBox(reg, 24, 22, 13, 0, 11, -6, 0x3b4047, palette.stone, constrGroup, { castShadow: true });
      for (let fl = 0; fl < 6; fl++) {
        addLocalBox(reg, 24.8, 0.55, 13.8, 0, 3.5 + fl * 3.4, -6, 0x52575e, palette.stone, constrGroup);
      }
      addLocalBox(reg, 22, 0.25, 18, 2, 0.12, 11, 0x5c4f43, palette.stone, constrGroup);
      addLocalBox(reg, 0.4, 1.8, 18.4, 13.2, 0.9, 11, 0x2f435c, palette.matte, constrGroup, { rz: 0.12 });
      return { root: constrGroup };
    },
  });

  registerDetailedBuilding(-106, 202, 24, 13.0, 26, 0xdc2626, 0xf1f5f9, true);
  (
    [
      [-104, -142],
      [-104, -110],
      [-134, -142],
      [-134, -110],
    ] as const
  ).forEach(([cx, cz]) => {
    registerDetailedBuilding(cx, cz, 22, 7.5, 24, 0xdce1e8, 0xf1f5f9, true);
  });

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
    registerDetailedBuilding(bx, bz, bw, bh, bd, rHex, wHex, rand() < 0.35);
  });

  // =========================================================================
  // 6. Pines, Acacias, Lights, Ambient Particles & Parked Vehicles
  // =========================================================================
  const pineTrunkBuckets = new ChunkBucketMap<THREE.Matrix4>();
  const pineT1Buckets = new ChunkBucketMap<THREE.Matrix4>();
  const pineT2Buckets = new ChunkBucketMap<THREE.Matrix4>();
  const pineT3Buckets = new ChunkBucketMap<THREE.Matrix4>();

  let pineIdx = 0;
  medianSegments.forEach(([z0, z1]) => {
    for (let z = z0 + 3.2; z <= z1 - 3.2; z += 5.4) {
      const s = 0.96 + rand() * 0.28;
      const tiltX = (rand() - 0.5) * 0.16;
      const tiltZ = (rand() - 0.5) * 0.18;
      const charredTop = pineIdx % 3 === 0;
      dummy.rotation.set(tiltX, pineIdx * 0.85, tiltZ);
      dummy.scale.setScalar(s);
      dummy.position.set(-68, 0.48 + 1.6 * s, z);
      dummy.updateMatrix();
      pineTrunkBuckets.push(-68, z, dummy.matrix.clone());

      dummy.position.set(-68, 0.48 + 3.6 * s, z);
      dummy.updateMatrix();
      pineT1Buckets.push(-68, z, dummy.matrix.clone());

      dummy.position.set(-68, 0.48 + 5.2 * s, z);
      dummy.scale.setScalar(charredTop ? 0.001 : s);
      dummy.updateMatrix();
      pineT2Buckets.push(-68, z, dummy.matrix.clone());

      dummy.position.set(-68, 0.48 + 6.6 * s, z);
      dummy.scale.setScalar(charredTop ? 0.001 : s);
      dummy.updateMatrix();
      pineT3Buckets.push(-68, z, dummy.matrix.clone());
      pineIdx++;
    }
  });

  const degToRad = THREE.MathUtils.degToRad;
  const acaciaSpecs: Array<[number, number, number, number]> = [
    [Math.cos(degToRad(299)) * 23.2, 1.36, Math.sin(degToRad(299)) * 23.2, 1.12],
    [Math.cos(degToRad(311)) * 23.2, 1.36, Math.sin(degToRad(311)) * 23.2, 1.16],
    [Math.cos(degToRad(331)) * 23.2, 1.36, Math.sin(degToRad(331)) * 23.2, 1.14],
    [Math.cos(degToRad(247)) * 23.0, 1.32, Math.sin(degToRad(247)) * 23.0, 1.12],
    [18, 0.48, -39, 1.15],
    [32, 0.48, -30, 1.12],
    [-46, 0.48, -30, 1.12],
    [-44, 0.48, 12, 1.16],
    [-44, 0.48, 22, 1.1],
    [-44, 0.48, 32, 1.12],
    [-34, 0.48, 41, 1.15],
    [-26, 0.48, 41, 1.08],
    [-18, 0.48, 41, 1.12],
    [-5, 0.48, 35, 1.14],
    [45, 0.48, -24, 1.15],
    [45, 0.48, 12, 1.14],
    [42, 0.48, 34, 1.16],
    [18, 0.48, 41, 1.12],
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

  interface AcaciaBucket {
    trunks: ChunkBucketMap<THREE.Matrix4>;
    cBase: ChunkBucketMap<THREE.Matrix4>;
    cLeft: ChunkBucketMap<THREE.Matrix4>;
    cRight: ChunkBucketMap<THREE.Matrix4>;
    cTop: ChunkBucketMap<THREE.Matrix4>;
  }
  const makeAcaciaBucket = (): AcaciaBucket => ({
    trunks: new ChunkBucketMap(),
    cBase: new ChunkBucketMap(),
    cLeft: new ChunkBucketMap(),
    cRight: new ChunkBucketMap(),
    cTop: new ChunkBucketMap(),
  });
  const parkAcacia = makeAcaciaBucket();
  const combatAcacia = makeAcaciaBucket();

  const populateAcacia = (
    specs: Array<[number, number, number, number]>,
    bucket: AcaciaBucket,
    targetColliders: OrientedCollider[]
  ) => {
    specs.forEach(([ax, ay, az, as], idx) => {
      const yaw = idx * 1.15;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      dummy.position.set(ax, ay + 1.85 * as, az);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(as);
      dummy.updateMatrix();
      bucket.trunks.push(ax, az, dummy.matrix.clone());

      dummy.position.set(ax, ay + 4.45 * as, az);
      dummy.scale.set(as * 1.18, as * 0.86, as * 1.18);
      dummy.updateMatrix();
      bucket.cBase.push(ax, az, dummy.matrix.clone());

      dummy.position.set(ax + (1.45 * cosY - 0.6 * sinY) * as, ay + 4.75 * as, az + (1.45 * sinY + 0.6 * cosY) * as);
      dummy.scale.set(as * 1.05, as * 0.88, as * 1.05);
      dummy.updateMatrix();
      bucket.cLeft.push(ax, az, dummy.matrix.clone());

      dummy.position.set(ax + (-1.35 * cosY + 0.75 * sinY) * as, ay + 4.65 * as, az + (-1.35 * sinY - 0.75 * cosY) * as);
      dummy.scale.set(as * 1.0, as * 0.86, as * 1.0);
      dummy.updateMatrix();
      bucket.cRight.push(ax, az, dummy.matrix.clone());

      dummy.position.set(ax + 0.15 * as, ay + 5.75 * as, az - 0.1 * as);
      dummy.scale.set(as * 1.08, as * 0.9, as * 1.08);
      dummy.updateMatrix();
      bucket.cTop.push(ax, az, dummy.matrix.clone());

      targetColliders.push({ cx: ax, cz: az, halfW: 0.58 * as, halfD: 0.58 * as, yawRad: 0, phaseable: true });
    });
  };
  const parkAcaciaSpecs = acaciaSpecs.filter(([ax, , az]) => ax >= -52 && ax <= 56 && az >= -49.5 && az <= 49.5);
  const combatAcaciaSpecs = acaciaSpecs.filter(([ax, , az]) => !(ax >= -52 && ax <= 56 && az >= -49.5 && az <= 49.5));
  populateAcacia(parkAcaciaSpecs, parkAcacia, lobbyColliders);
  populateAcacia(combatAcaciaSpecs, combatAcacia, combatColliders);

  // Abandoned Vehicles (Spatial features + upfront colliders)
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
    const rz = idx % 3 === 0 ? 0.16 : -0.1;
    if (kind === 'multicab') {
      combatColliders.push({ cx: x, cz: z, halfW: 0.85, halfD: 1.75, yawRad: yaw });
    } else if (kind === 'etrike') {
      combatColliders.push({ cx: x, cz: z, halfW: 0.75, halfD: 1.35, yawRad: yaw });
    } else if (kind === 'suv') {
      combatColliders.push({ cx: x, cz: z, halfW: 0.98, halfD: 2.2, yawRad: yaw });
    } else {
      combatColliders.push({ cx: x, cz: z, halfW: 0.45, halfD: 0.95, yawRad: yaw });
    }
    chunkMgr.addFeature({
      id: `combat_vehicle_${idx}`,
      zone: 'combat_zone',
      minX: x - 2.6,
      maxX: x + 2.6,
      minZ: z - 2.6,
      maxZ: z + 2.6,
      minY: y,
      maxY: y + 2.4,
      build: (reg) => {
        const v = new THREE.Group();
        v.position.set(x, y, z);
        v.rotation.set(0, yaw, rz);
        if (kind === 'multicab') {
          addLocalBox(reg, 1.5, 0.85, 3.4, 0, 0.6, 0, 0x5c574f, palette.stone, v, { castShadow: true });
          addLocalBox(reg, 1.45, 0.72, 1.5, 0, 1.32, 0.85, 0x544f48, palette.stone, v, { castShadow: true });
          addLocalBox(reg, 1.3, 0.5, 0.15, 0, 1.25, 1.62, 0x1a1c20, palette.metal, v);
        } else if (kind === 'etrike') {
          addLocalBox(reg, 1.3, 1.15, 2.6, 0, 0.75, 0, 0x3b4d3e, palette.matte, v, { castShadow: true });
          addLocalBox(reg, 1.34, 0.18, 2.5, 0, 1.55, 0, 0x5b574f, palette.stone, v, { rz: 0.12 });
        } else if (kind === 'suv') {
          addLocalBox(reg, 1.8, 0.72, 4.3, 0, 0.55, 0, 0x59342d, palette.matte, v, { castShadow: true });
          addLocalBox(reg, 1.65, 0.68, 2.35, 0, 1.25, -0.2, 0x4d2e28, palette.matte, v, { castShadow: true });
          addLocalBox(reg, 1.5, 0.48, 0.2, 0, 1.2, 1.0, 0x1a1c20, palette.metal, v);
        } else {
          addLocalBox(reg, 0.65, 0.75, 1.85, 0, 0.42, 0, 0x3b4248, palette.metal, v, { rz: 0.95, castShadow: true });
        }
        return { root: v };
      },
    });
  });

  // Register Combat Zone Apocalypse into chunkMgr
  const combatApocalypse = registerCombatZoneApocalypse({
    chunkMgr,
    palette,
    globalRegistry: registry,
    combatColliders,
  });

  // Pooled PointLight specs (routed through worldLightPool so NUM_POINT_LIGHTS never changes)
  const parkLightSpecs: ReadonlyArray<readonly [number, number, number]> = [
    [22, 5.2, 22],
    [-22, 5.2, 22],
    [22, 5.2, -22],
    [-22, 5.2, -22],
  ];

  const combatLightSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-68, 5.6, 0, 0xff9d54],
    [76, 5.6, 36, 0xff7b36],
    [0, 5.6, 68, 0xff8b42],
    [0, 5.6, -66, 0xff7838],
  ];

  // Bucketed Ambient Points (park fireflies & combat ash via Rust/Wasm)
  const ffTmpCol = new THREE.Color();
  const bucketAmbientParticles = (
    mode: 0 | 1,
    count: number,
    paletteHex: readonly number[],
    fallbackHex: number
  ): ChunkBucketMap<AmbientPointEntry> => {
    const map = new ChunkBucketMap<AmbientPointEntry>();
    seed = wasmKernels.generateAmbientPoints(mode, count, seed);
    const pos = wasmKernels.wgAmbPos;
    const drift = wasmKernels.wgAmbDrift;
    const phase = wasmKernels.wgAmbPhase;
    const size = wasmKernels.wgAmbSize;
    const palIdx = wasmKernels.wgAmbPalIdx;
    for (let i = 0; i < count; i++) {
      ffTmpCol.setHex(paletteHex[palIdx[i]] ?? fallbackHex);
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const z = pos[i * 3 + 2];
      map.push(x, z, {
        x,
        y,
        z,
        r: ffTmpCol.r,
        g: ffTmpCol.g,
        b: ffTmpCol.b,
        phase: phase[i],
        dx: drift[i * 3],
        dy: drift[i * 3 + 1],
        dz: drift[i * 3 + 2],
        size: size[i],
      });
    }
    return map;
  };

  const parkFireflyBuckets = bucketAmbientParticles(0, 180, [0xfff6c4, 0xfde68a, 0xffdbe6, 0xd9f99d, 0xffffff], 0xffffff);
  const combatAshBuckets = bucketAmbientParticles(1, 240, [0xff5e1a, 0xff9a3c, 0xef4444, 0x3b3538], 0xff7a2e);

  const buildChunkPoints = (
    list: readonly AmbientPointEntry[] | undefined,
    mat: THREE.ShaderMaterial,
    parent: THREE.Group,
    reg: ResourceRegistry
  ): void => {
    if (!list || list.length === 0) return;
    const n = list.length;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const drift = new Float32Array(n * 3);
    const size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const e = list[i];
      pos[i * 3] = e.x;
      pos[i * 3 + 1] = e.y;
      pos[i * 3 + 2] = e.z;
      col[i * 3] = e.r;
      col[i * 3 + 1] = e.g;
      col[i * 3 + 2] = e.b;
      phase[i] = e.phase;
      drift[i * 3] = e.dx;
      drift[i * 3 + 1] = e.dy;
      drift[i * 3 + 2] = e.dz;
      size[i] = e.size;
    }
    const geo = reg.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aDrift', new THREE.BufferAttribute(drift, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 4;
    parent.add(pts);
  };

  // =========================================================================
  // 7. Zone Per-Chunk Builders (park_lobby & combat_zone)
  // =========================================================================
  chunkMgr.setCellBuilder('park_lobby', (cx, cz, chunkGroup, chunkRegistry, dynamicObjects) => {
    buildChunkTerrainTile(cx, cz, chunkGroup, chunkRegistry);

    const minX = cx * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE;

    // Sliced plaza terrace, sidewalks, cardinal walkways, curbs & thresholds
    for (let i = 0; i < plazaWalkSlabs.length; i++) {
      const s = plazaWalkSlabs[i];
      const clip = clipRectToChunk(s.cx, s.cz, s.w, s.d, minX, maxX, minZ, maxZ);
      if (!clip) continue;
      const geo = makeWorldAlignedBoxGeo(
        clip.w,
        s.h,
        clip.d,
        clip.cx,
        clip.cz,
        s.uvMeters,
        s.hex,
        s.hex !== null ? 0.03 : 0,
        chunkRegistry
      );
      const mesh = new THREE.Mesh(geo, s.mat);
      mesh.position.set(clip.cx, s.y, clip.cz);
      if (s.name) mesh.name = s.name;
      mesh.castShadow = s.castShadow ?? false;
      mesh.receiveShadow = true;
      chunkGroup.add(mesh);
    }

    // Sliced Mint Fence Spans (knee walls, copings, rails)
    for (let i = 0; i < fenceAxisSlabs.length; i++) {
      const s = fenceAxisSlabs[i];
      const clip = clipRectToChunk(s.cx, s.cz, s.w, s.d, minX, maxX, minZ, maxZ);
      if (!clip) continue;
      const geo = makeWorldAlignedBoxGeo(clip.w, s.h, clip.d, clip.cx, clip.cz, 5.0, s.hex, 0.03, chunkRegistry);
      const mesh = new THREE.Mesh(geo, s.mat);
      mesh.position.set(clip.cx, s.y, clip.cz);
      mesh.castShadow = s.castShadow ?? false;
      mesh.receiveShadow = true;
      chunkGroup.add(mesh);
    }

    // Fence Piers, Caps, Finials & Pickets
    const piers = pierBoxBuckets.getByCoords(cx, cz);
    if (piers) {
      const pierBaseGeo = getSharedChunkGeo('pierBase', () =>
        createBeveledBox(0.82, 0.30, 0.82, 0.045, 1, 0xdfc9a6, 0.02, registry)
      );
      const pierShaftGeo = getSharedChunkGeo('pierShaft', () =>
        createBeveledBox(0.62, 1.98, 0.62, 0.04, 1, 0xf2e2c8, 0.02, registry)
      );
      for (let i = 0; i < piers.length; i++) {
        const p = piers[i];
        const baseMesh = new THREE.Mesh(pierBaseGeo, palette.stone);
        baseMesh.position.set(p.px, 0.24, p.pz);
        baseMesh.receiveShadow = true;
        const shaftMesh = new THREE.Mesh(pierShaftGeo, palette.stone);
        shaftMesh.position.set(p.px, 1.14, p.pz);
        shaftMesh.castShadow = true;
        shaftMesh.receiveShadow = true;
        chunkGroup.add(baseMesh, shaftMesh);
      }
    }
    flushInst(
      chunkGroup,
      'parkPicket',
      () => colorizeGeometry(new THREE.CylinderGeometry(0.032, 0.036, 0.82, 4), 0x456f54, 0.02, registry),
      palette.metal,
      picketBuckets.getByCoords(cx, cz),
      { castShadow: true }
    );
    flushInst(
      chunkGroup,
      'parkPierCap',
      () => colorizeGeometry(new THREE.ConeGeometry(0.54, 0.28, 4), 0xf7ecd8, 0.02, registry),
      palette.stone,
      pierCapBuckets.getByCoords(cx, cz),
      { castShadow: true }
    );
    flushInst(
      chunkGroup,
      'parkPierFinial',
      () => colorizeGeometry(new THREE.SphereGeometry(0.11, 6, 4), 0xd4a44a, 0.02, registry),
      palette.metal,
      pierFinialBuckets.getByCoords(cx, cz)
    );

    // Park Lamps
    flushInst(
      chunkGroup,
      'lampPost',
      () => colorizeGeometry(new THREE.CylinderGeometry(0.11, 0.16, 4.8, 7), 0x4b745a, 0.02, registry),
      palette.metal,
      parkLampBuckets.getByCoords(cx, cz),
      { castShadow: true, name: 'lamp_post' }
    );
    flushInst(
      chunkGroup,
      'lampHead',
      () => colorizeGeometry(new THREE.SphereGeometry(0.38, 8, 6), 0xfff3c4, 0.015, registry),
      palette.lanternGlow,
      parkLampHeadBuckets.getByCoords(cx, cz),
      { layer: RENDER_LAYERS.ATTACK_FX }
    );

    // Park Acacias
    flushInst(
      chunkGroup,
      'parkAcaciaTrunk',
      () => colorizeGeometry(new THREE.CylinderGeometry(0.36, 0.56, 3.8, 8), 0x8c5a3c, 0.03, registry),
      palette.wood,
      parkAcacia.trunks.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_trunk' }
    );
    flushInst(
      chunkGroup,
      'parkAcaciaBase',
      () => createLayeredCanopyGeometry(1.92, 0x6ac84a, 0x2c7834, 101, registry),
      palette.foliage,
      parkAcacia.cBase.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );
    flushInst(
      chunkGroup,
      'parkAcaciaLeft',
      () => createLayeredCanopyGeometry(1.58, 0x7fd456, 0x36883f, 102, registry),
      palette.foliage,
      parkAcacia.cLeft.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );
    flushInst(
      chunkGroup,
      'parkAcaciaRight',
      () => createLayeredCanopyGeometry(1.58, 0x7fd456, 0x36883f, 103, registry),
      palette.foliage,
      parkAcacia.cRight.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );
    flushInst(
      chunkGroup,
      'parkAcaciaTop',
      () => createLayeredCanopyGeometry(1.38, 0x99e163, 0x4ca144, 104, registry),
      palette.foliage,
      parkAcacia.cTop.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );

    // Plaza Fireflies (plaza PointLights are served via FixedPointLightPool)
    buildChunkPoints(parkFireflyBuckets.getByCoords(cx, cz), fireflyShaderMat, chunkGroup, chunkRegistry);

    plazaLandmarks.buildCell(cx, cz, chunkGroup, chunkRegistry);
    return undefined;
  });

  chunkMgr.setCellBuilder('combat_zone', (cx, cz, chunkGroup, chunkRegistry, dynamicObjects) => {
    buildChunkTerrainTile(cx, cz, chunkGroup, chunkRegistry);

    const minX = cx * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE;
    const minZ = cz * CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE;

    // Sliced Road Carriageways, Curbs, Medians & District Pads
    for (let i = 0; i < combatRoadSlabs.length; i++) {
      const s = combatRoadSlabs[i];
      const clip = clipRectToChunk(s.cx, s.cz, s.w, s.d, minX, maxX, minZ, maxZ);
      if (!clip) continue;
      const geo = makeWorldAlignedBoxGeo(
        clip.w,
        s.h,
        clip.d,
        clip.cx,
        clip.cz,
        s.uvMeters,
        s.hex === 0xffffff ? null : s.hex,
        s.jitter,
        chunkRegistry
      );
      const mesh = new THREE.Mesh(geo, s.mat);
      mesh.position.set(clip.cx, s.y, clip.cz);
      mesh.castShadow = s.castShadow ?? false;
      mesh.receiveShadow = true;
      chunkGroup.add(mesh);
    }

    // Road Dashes & Crosswalks
    flushInst(
      chunkGroup,
      'roadDash',
      () => colorizeGeometry(new THREE.BoxGeometry(0.32, 0.04, 3.4), 0x8f9499, 0.02, registry),
      palette.roadMarking,
      dashBuckets.getByCoords(cx, cz)
    );
    flushInst(
      chunkGroup,
      'roadCrosswalk',
      () => colorizeGeometry(new THREE.BoxGeometry(0.82, 0.04, 3.6), 0x91959a, 0.02, registry),
      palette.roadMarking,
      crosswalkBuckets.getByCoords(cx, cz)
    );

    // Tomas Claudio Planters & Hedges
    const tcList = tcPlanterBuckets.getByCoords(cx, cz);
    if (tcList && tcList.length > 0) {
      const curbMats = tcList.map((e) => e.curb);
      const hedgeMats = tcList.map((e) => e.hedge);
      flushInst(
        chunkGroup,
        'tcCurb',
        () => colorizeGeometry(new THREE.BoxGeometry(4.2, 0.44, 2.2), 0x6f685f, 0.035, registry),
        palette.stone,
        curbMats
      );
      flushInst(
        chunkGroup,
        'tcHedge',
        () =>
          colorizeGeometry(
            new THREE.CapsuleGeometry(0.62, 2.4, 3, 9).rotateZ(Math.PI / 2),
            0x3b4d2f,
            0.055,
            registry
          ),
        palette.foliage,
        hedgeMats
      );
    }

    // Flags & Combat Lamps
    flushInst(
      chunkGroup,
      'flagPole',
      () => colorizeGeometry(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 6), 0xe8dcc4, 0.02, registry),
      palette.metal,
      flagPoleBuckets.getByCoords(cx, cz),
      { name: 'flagpole' }
    );
    flushInst(
      chunkGroup,
      'flagBanner',
      () => colorizeGeometry(new THREE.BoxGeometry(0.95, 0.55, 0.08), 0xd9614a, 0.02, registry),
      palette.cloth,
      flagBannerBuckets.getByCoords(cx, cz),
      { name: 'flagpole' }
    );
    flushInst(
      chunkGroup,
      'lampPost',
      () => colorizeGeometry(new THREE.CylinderGeometry(0.11, 0.16, 4.8, 7), 0x4b745a, 0.02, registry),
      palette.metal,
      combatLampBuckets.getByCoords(cx, cz),
      { castShadow: true, name: 'lamp_post' }
    );
    flushInst(
      chunkGroup,
      'lampHead',
      () => colorizeGeometry(new THREE.SphereGeometry(0.38, 8, 6), 0xfff3c4, 0.015, registry),
      palette.lanternGlow,
      combatLampHeadBuckets.getByCoords(cx, cz)
    );

    // Building Windows (Batched per chunk)
    flushInst(
      chunkGroup,
      'winFrame',
      () => colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.12), 0x4b4844, 0.02, registry),
      palette.stone,
      winFrameBuckets.getByCoords(cx, cz)
    );
    flushInst(
      chunkGroup,
      'darkWin',
      () => colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.14), 0x17181c, 0.02, registry),
      palette.metal,
      darkWinBuckets.getByCoords(cx, cz)
    );
    flushInst(
      chunkGroup,
      'winGlass',
      () => colorizeGeometry(new THREE.BoxGeometry(1.0, 1.0, 0.14), 0xe89448, 0.02, registry),
      palette.windowGlow,
      winGlassBuckets.getByCoords(cx, cz)
    );

    // Median Pines
    flushInst(
      chunkGroup,
      'pineTrunk',
      () => colorizeGeometry(new THREE.CylinderGeometry(0.24, 0.38, 3.2, 7), 0x3b2c23, 0.04, registry),
      palette.wood,
      pineTrunkBuckets.getByCoords(cx, cz),
      { castShadow: true }
    );
    flushInst(
      chunkGroup,
      'pineT1',
      () => colorizeGeometry(new THREE.ConeGeometry(2.15, 2.9, 8), 0x2b3d28, 0.05, registry),
      palette.foliage,
      pineT1Buckets.getByCoords(cx, cz),
      { castShadow: true }
    );
    flushInst(
      chunkGroup,
      'pineT2',
      () => colorizeGeometry(new THREE.ConeGeometry(1.62, 2.5, 8), 0x36472e, 0.05, registry),
      palette.foliage,
      pineT2Buckets.getByCoords(cx, cz),
      { castShadow: true }
    );
    flushInst(
      chunkGroup,
      'pineT3',
      () => colorizeGeometry(new THREE.ConeGeometry(1.08, 2.0, 7), 0x424f35, 0.04, registry),
      palette.foliage,
      pineT3Buckets.getByCoords(cx, cz),
      { castShadow: true }
    );

    // Combat Withered Acacias
    flushInst(
      chunkGroup,
      'combatAcaciaTrunk',
      () => colorizeGeometry(new THREE.CylinderGeometry(0.34, 0.56, 3.8, 7), 0x362820, 0.04, registry),
      palette.wood,
      combatAcacia.trunks.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_trunk' }
    );
    flushInst(
      chunkGroup,
      'combatAcaciaBase',
      () => createLayeredCanopyGeometry(1.75, 0x4b5632, 0x26311d, 201, registry),
      palette.foliage,
      combatAcacia.cBase.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );
    flushInst(
      chunkGroup,
      'combatAcaciaLeft',
      () => createLayeredCanopyGeometry(1.42, 0x565f37, 0x2d3722, 202, registry),
      palette.foliage,
      combatAcacia.cLeft.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );
    flushInst(
      chunkGroup,
      'combatAcaciaRight',
      () => createLayeredCanopyGeometry(1.42, 0x565f37, 0x2d3722, 203, registry),
      palette.foliage,
      combatAcacia.cRight.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );
    flushInst(
      chunkGroup,
      'combatAcaciaTop',
      () => createLayeredCanopyGeometry(1.18, 0x676b3e, 0x353f27, 204, registry),
      palette.foliage,
      combatAcacia.cTop.getByCoords(cx, cz),
      { castShadow: true, name: 'tree_foliage' }
    );

    // Combat Ash (street & fire PointLights are served via FixedPointLightPool)
    buildChunkPoints(combatAshBuckets.getByCoords(cx, cz), ashShaderMat, chunkGroup, chunkRegistry);

    return combatApocalypse.buildCell(cx, cz, chunkGroup, chunkRegistry, dynamicObjects);
  });

  // =========================================================================
  // 8. Floating Sky Garden PvP Arena (Only in RAM while in 'pvp_arena' zone!)
  // =========================================================================
  chunkMgr.addFeature({
    id: 'pvp_arena_sky_deck',
    zone: 'pvp_arena',
    minX: -48,
    maxX: 48,
    minZ: -48,
    maxZ: 48,
    minY: -20,
    maxY: 12,
    build: (reg) => {
      const root = new THREE.Group();
      const arenaStoneGeo = colorizeGeometry(new THREE.BoxGeometry(32, 1.4, 32, 2, 1, 2), 0xeddcc2, 0.025, reg);
      scaleGeometryUVs(arenaStoneGeo, 6, 6);
      const arenaStoneMat = reg.trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          map: palette.textures.courtyardTile,
          roughness: 0.84,
          metalness: 0.02,
          flatShading: true,
        })
      );
      const arenaDeck = new THREE.Mesh(arenaStoneGeo, arenaStoneMat);
      arenaDeck.position.set(0, -0.7, 0);
      arenaDeck.receiveShadow = true;
      root.add(arenaDeck);

      const arenaKeelGeo = colorizeGeometry(new THREE.CylinderGeometry(16.2, 4.4, 8.8, 16, 1), 0xc7a37e, 0.03, reg);
      const arenaKeel = new THREE.Mesh(arenaKeelGeo, palette.stone);
      arenaKeel.position.set(0, -5.8, 0);
      root.add(arenaKeel);

      const arenaInnerGeo = colorizeGeometry(new THREE.BoxGeometry(26.4, 0.12, 26.4), 0xf4e6ce, 0.02, reg);
      scaleGeometryUVs(arenaInnerGeo, 5, 5);
      const arenaInner = new THREE.Mesh(arenaInnerGeo, arenaStoneMat);
      arenaInner.position.set(0, 0.01, 0);
      arenaInner.receiveShadow = true;
      root.add(arenaInner);

      const arenaCenterRing = new THREE.Mesh(
        reg.trackGeo(new THREE.RingGeometry(4.4, 4.95, 28).rotateX(-Math.PI / 2)),
        reg.trackMat(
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
      root.add(arenaCenterRing);

      const warnBorderMat = reg.trackMat(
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
        const bar = new THREE.Mesh(reg.trackGeo(new THREE.PlaneGeometry(bw, bd).rotateX(-Math.PI / 2)), warnBorderMat);
        bar.position.set(bx, 0.1, bz);
        root.add(bar);
      }

      const arenaPillarGeo = colorizeGeometry(new THREE.CylinderGeometry(0.68, 0.94, 4.4, 12), 0xf4e7d2, 0.025, reg);
      const arenaCrystalGeo = colorizeGeometry(new THREE.SphereGeometry(0.68, 10, 7), 0xffe49e, 0.02, reg);
      const arenaCrystalMat = reg.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffdf8c,
          emissive: 0xe09f3e,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.18,
          flatShading: true,
        })
      );
      const arenaCrystals: THREE.Mesh[] = [];
      for (const [cx, cz] of [
        [-14.6, -14.6],
        [14.6, -14.6],
        [-14.6, 14.6],
        [14.6, 14.6],
      ] as const) {
        const pillar = new THREE.Mesh(arenaPillarGeo, palette.stone);
        pillar.position.set(cx, 2.2, cz);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        root.add(pillar);

        const crys = new THREE.Mesh(arenaCrystalGeo, arenaCrystalMat);
        crys.position.set(cx, 5.5, cz);
        root.add(crys);
        arenaCrystals.push(crys);
      }

      const cloudGeo = reg.trackGeo(new THREE.SphereGeometry(3.2, 9, 6));
      const cloudMat = reg.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xe6f4fb,
          emissiveIntensity: 0.35,
          roughness: 0.95,
          metalness: 0.0,
          flatShading: true,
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
      root.add(arenaCloudGroup);

      return {
        root,
        dynamicObjects: [arenaCloudGroup, ...arenaCrystals],
        update: (elapsed) => {
          warnBorderMat.opacity = 0.42 + Math.sin(elapsed * 4.2) * 0.18;
          arenaCloudGroup.rotation.y = elapsed * 0.025;
          for (let i = 0; i < arenaCrystals.length; i++) {
            const c = arenaCrystals[i];
            c.rotation.y = elapsed * 1.4 + i;
            c.position.y = 5.5 + Math.sin(elapsed * 2.4 + i * 1.5) * 0.35;
          }
        },
      };
    },
  });

  // =========================================================================
  // 9. World Lifecycle & Control Methods
  // =========================================================================
  function setActiveZone(
    zone: PlayZone,
    focusX?: number,
    focusZ?: number,
    aspect = typeof window !== 'undefined' ? window.innerWidth / Math.max(1, window.innerHeight) : 16 / 9
  ): void {
    const defaultFx = focusX ?? (zone === 'combat_zone' ? -68 : 0);
    const defaultFz = focusZ ?? (zone === 'combat_zone' ? 0 : zone === 'park_lobby' ? 14 : 0);
    chunkMgr.setActiveZone(zone, defaultFx, defaultFz, aspect);
  }

  function updateStreaming(
    focusX: number,
    focusZ: number,
    aspect: number,
    onSubtreeBuilt?: (root: THREE.Object3D) => void,
    options?: ChunkStreamingOptions
  ): boolean {
    return chunkMgr.updateStreaming(focusX, focusZ, aspect, onSubtreeBuilt, options);
  }

  function hasPendingStreaming(): boolean {
    return chunkMgr.hasPendingBuilds();
  }

  function getLoadedChunkCount(): number {
    return chunkMgr.getLoadedChunkCount();
  }

  function setFountainVisualTier(tier: number): void {
    fountainTier = Math.max(0, Math.min(4, Math.floor(tier)));
    if (activeFountain && activeFountain.root.parent) {
      applyFountainTierToRefs(activeFountain);
    }
  }

  function triggerFountainPulse(colorHex = 0xf59e0b): void {
    fountainPulseColor = colorHex;
    fountainPulseTimer = 0.85;
    if (activeFountain && activeFountain.root.parent) {
      activeFountain.surgeRing.visible = true;
      surgeRingMat.color.setHex(fountainPulseColor);
    }
  }

  function setReturnPortalActive(active: boolean): void {
    returnPortalActiveState = active;
    applyReturnPortalState();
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

  function updateWorld(elapsed: number, dt = 0.016, focusX?: number, focusZ?: number): void {
    if (parkGroup.visible) {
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
      exitPortalRibbonMat.uniforms.uTime.value = elapsed;
      fireflyShaderMat.uniforms.uTime.value = elapsed;
    }

    if (combatGroup.visible) {
      if (bountyBeacon.group.visible) {
        bountyBeacon.ring.scale.setScalar(0.9 + Math.sin(elapsed * 3.4) * 0.14);
      }
      if (eventBeacon.group.visible) {
        eventBeacon.ring.scale.setScalar(0.9 + Math.cos(elapsed * 4.2) * 0.16);
      }
      returnPortalFieldMat.uniforms.uTime.value = elapsed;
      returnPortalRibbonMat.uniforms.uTime.value = elapsed;
      ashShaderMat.uniforms.uTime.value = elapsed;
      combatApocalypse.updateShared(elapsed);
    }

    chunkMgr.updateDynamic(elapsed, dt);

    // Update fixed world PointLight pool (zero shader recompiles across zones/chunks)
    const fx = focusX ?? (combatGroup.visible ? -68 : 0);
    const fz = focusZ ?? (combatGroup.visible ? 0 : 14);
    worldLightPool.beginFrame(fx, fz);
    if (parkGroup.visible) {
      if (activeFountain && activeFountain.root.parent) {
        worldLightPool.submit(0, 4.4, 0, 0xfff4d6, fountainGlowIntensity, 22, 1.6, 4);
      }
      for (let i = 0; i < parkLightSpecs.length; i++) {
        const [lx, ly, lz] = parkLightSpecs[i];
        worldLightPool.submit(lx, ly, lz, 0xffe9b5, 0.9, 20, 1.65, 2);
      }
    } else if (combatGroup.visible) {
      for (let i = 0; i < combatLightSpecs.length; i++) {
        const [lx, ly, lz, hex] = combatLightSpecs[i];
        worldLightPool.submit(lx, ly, lz, hex, 1.25, 24, 1.6, 3);
      }
      combatApocalypse.submitFireLights(worldLightPool);
    }
    worldLightPool.commit(elapsed);
  }

  function dispose(): void {
    chunkMgr.unloadAllActive();
    worldLightPool.dispose();
  }

  if (!options?.deferInitialZone) {
    // Initial spawn chunk view
    const initAspect = typeof window !== 'undefined' ? window.innerWidth / Math.max(1, window.innerHeight) : 16 / 9;
    setActiveZone('park_lobby', 0, 14, initAspect);
    setFountainVisualTier(0);
    updateWorld(0, 0.016);
  }

  return {
    colliders: lobbyColliders,
    lobbyColliders,
    combatColliders,
    lods,
    setActiveZone,
    updateStreaming,
    hasPendingStreaming,
    getLoadedChunkCount,
    setFountainVisualTier,
    triggerFountainPulse,
    setReturnPortalActive,
    setBeaconPositions,
    setPixelRatio,
    updateWorld,
    dispose,
  };
}
