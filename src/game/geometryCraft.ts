import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { colorizeGeometry, ResourceRegistry } from './materials';
import { freezeStaticMatrices } from './worldChunks';

export { freezeStaticMatrices };

const _colBottom = new THREE.Color();
const _colTop = new THREE.Color();
const _colMix = new THREE.Color();

function makeDeterministicRng(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function applyBoxPlanarUVs(geo: THREE.BufferGeometry, uvScale = 1): void {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos) return;
  if (!norm) {
    geo.computeVertexNormals();
  }
  const n = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = n ? Math.abs(n.getX(i)) : 0;
    const ny = n ? Math.abs(n.getY(i)) : 1;
    const nz = n ? Math.abs(n.getZ(i)) : 0;
    if (ny >= nx && ny >= nz) {
      uv[i * 2] = x * uvScale;
      uv[i * 2 + 1] = z * uvScale;
    } else if (nx >= nz) {
      uv[i * 2] = z * uvScale;
      uv[i * 2 + 1] = y * uvScale;
    } else {
      uv[i * 2] = x * uvScale;
      uv[i * 2 + 1] = y * uvScale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function normalizeForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (nonIndexed !== geo) {
    geo.dispose();
  }
  const count = nonIndexed.attributes.position.count;
  if (!nonIndexed.attributes.uv) {
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!nonIndexed.attributes.color) {
    const colors = new Float32Array(count * 3);
    colors.fill(1);
    nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return nonIndexed;
}

/**
 * Creates a centered chamfered/beveled box so architectural walls, steps, piers,
 * and trim catch warm sunlit edge highlights instead of reading as sharp unchamfered cubes.
 */
export function createBeveledBox(
  width: number,
  height: number,
  depth: number,
  bevel = 0.055,
  segments = 2,
  colorHex: number | null = null,
  jitter = 0.025,
  registry?: ResourceRegistry
): THREE.BufferGeometry {
  const b = Math.max(0.004, Math.min(bevel, width * 0.28, height * 0.28, depth * 0.28));
  const coreW = Math.max(0.01, width - b * 2);
  const coreH = Math.max(0.01, height - b * 2);
  const coreD = Math.max(0.01, depth - b * 2);

  const shape = new THREE.Shape();
  shape.moveTo(-coreW * 0.5, -coreH * 0.5);
  shape.lineTo(coreW * 0.5, -coreH * 0.5);
  shape.lineTo(coreW * 0.5, coreH * 0.5);
  shape.lineTo(-coreW * 0.5, coreH * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreD,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: Math.max(1, segments),
    curveSegments: 1,
    steps: 1,
  });
  geo.center();
  const invSpan = 1 / Math.max(1, Math.max(width, height, depth) * 0.5);
  applyBoxPlanarUVs(geo, invSpan);

  if (colorHex !== null) {
    return colorizeGeometry(geo, colorHex, jitter, registry);
  }
  geo.computeVertexNormals();
  return registry ? registry.trackGeo(geo) : geo;
}

/**
 * Builds a stepped beveled stone base plinth rising cleanly from y = 0 to y = height,
 * grounding fountain pedestals, pillars, lamp posts, and stepping stones.
 */
export function createBeveledPlinth(
  bottomRadius: number,
  topRadius: number,
  height: number,
  radialSegments = 8,
  tiers = 2,
  colorHex = 0xead8bc,
  registry?: ResourceRegistry
): THREE.BufferGeometry {
  const safeTiers = Math.max(1, Math.min(5, Math.floor(tiers)));
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  const stepBev = Math.min(height * 0.08, Math.abs(bottomRadius - topRadius) * 0.35 + 0.02);

  for (let i = 0; i < safeTiers; i++) {
    const t0 = i / safeTiers;
    const t1 = (i + 1) / safeTiers;
    const y0 = t0 * height;
    const y1 = t1 * height;
    const r0 = THREE.MathUtils.lerp(bottomRadius, topRadius, t0 * 0.85);
    const rTop = THREE.MathUtils.lerp(bottomRadius, topRadius, (i + 0.85) / safeTiers);
    pts.push(new THREE.Vector2(Math.max(0.02, r0), y0));
    pts.push(new THREE.Vector2(Math.max(0.02, r0), Math.max(y0 + 0.005, y1 - stepBev)));
    pts.push(new THREE.Vector2(Math.max(0.02, rTop), y1));
  }
  pts.push(new THREE.Vector2(0, height));

  const geo = new THREE.LatheGeometry(pts, Math.max(4, radialSegments));
  applyBoxPlanarUVs(geo, 1 / Math.max(0.5, bottomRadius));
  return colorizeGeometry(geo, colorHex, 0.024, registry);
}

/**
 * Extrudes an octagonal/polygonal beveled stone rim coping around an inner hollow
 * for fountains, tree wells, and raised planters. Base sits at y = 0.
 */
export function createOctagonalTieredRim(
  outerR: number,
  innerR: number,
  height: number,
  bevel = 0.045,
  segments = 8,
  colorHex = 0xf5e8d1,
  registry?: ResourceRegistry
): THREE.BufferGeometry {
  const segs = Math.max(4, Math.floor(segments));
  const b = Math.max(0.004, Math.min(bevel, height * 0.35, (outerR - innerR) * 0.25));
  const coreOuter = Math.max(innerR + 0.02, outerR - b);
  const coreInner = Math.max(0.02, innerR + b);
  const coreDepth = Math.max(0.01, height - b * 2);

  const outerPts: THREE.Vector2[] = [];
  const innerPts: THREE.Vector2[] = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2 + Math.PI / segs;
    outerPts.push(new THREE.Vector2(Math.cos(a) * coreOuter, Math.sin(a) * coreOuter));
    innerPts.push(new THREE.Vector2(Math.cos(a) * coreInner, Math.sin(a) * coreInner));
  }

  const shape = new THREE.Shape(outerPts);
  shape.holes.push(new THREE.Path(innerPts.reverse()));

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  applyBoxPlanarUVs(geo, 1 / Math.max(1, outerR));
  return colorizeGeometry(geo, colorHex, 0.022, registry);
}

/**
 * Builds a stylized gabled tiled roof with overhanging eaves and raised ridge beam,
 * grounded cleanly at y = 0 up to y = ridgeHeight.
 */
export function createTiledRoofGeometry(
  width: number,
  depth: number,
  ridgeHeight: number,
  overhang = 0.32,
  colorHex = 0xd47644,
  registry?: ResourceRegistry
): THREE.BufferGeometry {
  const halfW = width * 0.5 + overhang;
  const fullD = depth + overhang * 2;
  const slopeLen = Math.hypot(halfW, ridgeHeight);
  const pitch = Math.atan2(ridgeHeight, halfW);
  const thickness = Math.max(0.18, Math.min(0.45, ridgeHeight * 0.24));

  const leftSlope = normalizeForMerge(
    createBeveledBox(slopeLen + 0.12, thickness, fullD, 0.04, 1, colorHex, 0.02)
  );
  leftSlope.rotateZ(pitch);
  leftSlope.translate(-halfW * 0.5, ridgeHeight * 0.5, 0);

  const rightSlope = normalizeForMerge(
    createBeveledBox(slopeLen + 0.12, thickness, fullD, 0.04, 1, colorHex, 0.02)
  );
  rightSlope.rotateZ(-pitch);
  rightSlope.translate(halfW * 0.5, ridgeHeight * 0.5, 0);

  const ridgeCap = normalizeForMerge(
    createBeveledBox(thickness * 1.35, thickness * 0.9, fullD + 0.18, 0.04, 1, colorHex, 0.015)
  );
  ridgeCap.translate(0, ridgeHeight + thickness * 0.25, 0);

  const merged = mergeGeometries([leftSlope, rightSlope, ridgeCap], false) ?? leftSlope.clone();
  leftSlope.dispose();
  rightSlope.dispose();
  ridgeCap.dispose();
  return colorizeGeometry(merged, colorHex, 0.032, registry);
}

/**
 * Creates a rounded multi-lobe stylized foliage canopy with smooth normals (computed
 * before non-indexed merging) and a top-to-bottom vertex color gradient for lush
 * sunlit crowns and cool shaded undersides.
 */
export function createLayeredCanopyGeometry(
  baseRadius: number,
  topColorHex = 0x76c94b,
  bottomColorHex = 0x2f7a38,
  seed = 1,
  registry?: ResourceRegistry
): THREE.BufferGeometry {
  const rng = makeDeterministicRng(seed);
  const lobes: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number]> = [
    [0, baseRadius * 0.04, 0, baseRadius * 0.92, 0.82],
    [0, baseRadius * 0.42, 0, baseRadius * 0.68, 0.84],
  ];
  const ringCount = 4;
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2 + rng() * 0.35;
    const dist = baseRadius * (0.48 + rng() * 0.12);
    const r = baseRadius * (0.56 + rng() * 0.1);
    const yOff = baseRadius * (-0.06 + rng() * 0.18);
    specs.push([Math.cos(a) * dist, yOff, Math.sin(a) * dist, r, 0.8 + rng() * 0.08]);
  }

  for (let i = 0; i < specs.length; i++) {
    const [lx, ly, lz, lr, yScale] = specs[i];
    const sphere = new THREE.IcosahedronGeometry(lr, 2);
    sphere.scale(1, yScale, 1);
    sphere.translate(lx, ly, lz);
    sphere.computeVertexNormals();
    lobes.push(normalizeForMerge(sphere));
  }

  const merged = mergeGeometries(lobes, false) ?? normalizeForMerge(new THREE.SphereGeometry(baseRadius, 14, 10));
  for (let i = 0; i < lobes.length; i++) {
    lobes[i].dispose();
  }

  merged.computeBoundingBox();
  const bb = merged.boundingBox;
  const minY = bb ? bb.min.y : -baseRadius;
  const spanY = bb ? Math.max(0.001, bb.max.y - bb.min.y) : baseRadius * 2;

  _colBottom.setHex(bottomColorHex);
  _colTop.setHex(topColorHex);

  const pos = merged.attributes.position;
  const norm = merged.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const hNorm = THREE.MathUtils.clamp((pos.getY(i) - minY) / spanY, 0, 1);
    const ny = norm ? THREE.MathUtils.clamp(norm.getY(i) * 0.5 + 0.5, 0, 1) : hNorm;
    const grad = THREE.MathUtils.clamp(hNorm * 0.72 + ny * 0.28, 0, 1);
    _colMix.copy(_colBottom).lerp(_colTop, grad);
    colors[i * 3] = _colMix.r;
    colors[i * 3 + 1] = _colMix.g;
    colors[i * 3 + 2] = _colMix.b;
  }
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return registry ? registry.trackGeo(merged) : merged;
}

/**
 * Creates a stylized 3-blade arched grass tuft resting at y = 0 with a dark root
 * to bright tip vertex color gradient and outward radial faces safe from culling.
 */
export function createGrassTuftGeometry(
  bladeCount = 3,
  width = 0.15,
  height = 0.44,
  rootHex = 0x3b7d31,
  tipHex = 0x8ee055,
  registry?: ResourceRegistry
): THREE.BufferGeometry {
  const count = Math.max(2, Math.min(5, Math.floor(bladeCount)));
  const segs = 4;
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];

  _colBottom.setHex(rootHex);
  _colTop.setHex(tipHex);

  const pushVert = (vx: number, vy: number, vz: number, u: number, t: number) => {
    pos.push(vx, vy, vz);
    uv.push(u, t);
    _colMix.copy(_colBottom).lerp(_colTop, Math.pow(t, 0.85));
    col.push(_colMix.r, _colMix.g, _colMix.b);
  };

  for (let b = 0; b < count; b++) {
    const yaw = (b / count) * Math.PI * 2 + (b % 2) * 0.22;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const bH = height * (0.86 + (b % 3) * 0.14);
    const lean = width * (1.2 + (b % 2) * 0.45);
    const hwBase = width * 0.5;
    const spineDepth = hwBase * 0.35;

    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      lx * cosY + lz * sinY,
      ly,
      -lx * sinY + lz * cosY,
    ];

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const y0 = t0 * bH;
      const y1 = t1 * bH;
      const z0 = t0 * t0 * lean;
      const z1 = t1 * t1 * lean;
      const w0 = hwBase * (1 - t0 * 0.92);
      const w1 = hwBase * (1 - t1 * 0.92);
      const d0 = spineDepth * (1 - t0);
      const d1 = spineDepth * (1 - t1);

      const l0 = toWorld(-w0, y0, z0);
      const r0 = toWorld(w0, y0, z0);
      const b0 = toWorld(0, y0, z0 - d0);
      const l1 = toWorld(-w1, y1, z1);
      const r1 = toWorld(w1, y1, z1);
      const b1 = toWorld(0, y1, z1 - d1);

      // Front face (L -> R -> upper)
      pushVert(l0[0], l0[1], l0[2], 0, t0);
      pushVert(r0[0], r0[1], r0[2], 1, t0);
      pushVert(r1[0], r1[1], r1[2], 1, t1);

      pushVert(l0[0], l0[1], l0[2], 0, t0);
      pushVert(r1[0], r1[1], r1[2], 1, t1);
      pushVert(l1[0], l1[1], l1[2], 0, t1);

      // Left back bevel (closes triangular cross section for 360-deg visibility)
      pushVert(b0[0], b0[1], b0[2], 0.5, t0);
      pushVert(l0[0], l0[1], l0[2], 0, t0);
      pushVert(l1[0], l1[1], l1[2], 0, t1);

      pushVert(b0[0], b0[1], b0[2], 0.5, t0);
      pushVert(l1[0], l1[1], l1[2], 0, t1);
      pushVert(b1[0], b1[1], b1[2], 0.5, t1);

      // Right back bevel
      pushVert(r0[0], r0[1], r0[2], 1, t0);
      pushVert(b0[0], b0[1], b0[2], 0.5, t0);
      pushVert(b1[0], b1[1], b1[2], 0.5, t1);

      pushVert(r0[0], r0[1], r0[2], 1, t0);
      pushVert(b1[0], b1[1], b1[2], 0.5, t1);
      pushVert(r1[0], r1[1], r1[2], 1, t1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return registry ? registry.trackGeo(geo) : geo;
}
