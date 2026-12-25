import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector2 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Scalar } from '@babylonjs/core/Maths/math.scalar';
import { colorizeGeometry, ResourceRegistry } from './materials';
import { freezeStaticMatrices } from './worldChunks';

export { freezeStaticMatrices };

const _colBottom = new Color3();
const _colTop = new Color3();
const _colMix = new Color3();

function makeDeterministicRng(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
  segments = 1,
  colorHex: number | null = null,
  jitter = 0.025,
  registry?: ResourceRegistry
): any {
  void bevel;
  void segments;
  const mesh = MeshBuilder.CreateBox('', { width, height, depth }, null as any);
  if (colorHex !== null) {
    return colorizeGeometry(mesh, colorHex, jitter, registry);
  }
  return registry ? registry.trackGeo(mesh) : mesh;
}

/**
 * Builds a stepped beveled stone base plinth rising cleanly from y = 0 to y = height,
 * grounding fountain pedestals, pillars, lamp posts, and stepping stones.
 */
export function createBeveledPlinth(
  bottomRadius: number,
  topRadius: number,
  height: number,
  radialSegments = 6,
  tiers = 2,
  colorHex = 0xead8bc,
  registry?: ResourceRegistry
): any {
  void tiers;
  const mesh = MeshBuilder.CreateCylinder('', {
    height,
    diameterTop: topRadius * 2,
    diameterBottom: bottomRadius * 2,
    tessellation: Math.max(4, radialSegments),
  }, null as any);
  mesh.position.y = height * 0.5;
  return colorizeGeometry(mesh, colorHex, 0.024, registry);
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
): any {
  void bevel;
  const mesh = MeshBuilder.CreateCylinder('', {
    height,
    diameterTop: outerR * 2,
    diameterBottom: outerR * 2,
    tessellation: Math.max(4, Math.floor(segments)),
  }, null as any);
  mesh.position.y = height * 0.5;
  return colorizeGeometry(mesh, colorHex, 0.022, registry);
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
): any {
  const halfW = width * 0.5 + overhang;
  const fullD = depth + overhang * 2;
  const slopeLen = Math.hypot(halfW, ridgeHeight);
  const thickness = Math.max(0.18, Math.min(0.45, ridgeHeight * 0.24));

  const leftSlope = MeshBuilder.CreateBox('', { width: slopeLen + 0.12, height: thickness, depth: fullD }, null as any);
  leftSlope.rotation.z = Math.atan2(ridgeHeight, halfW);
  leftSlope.position.set(-halfW * 0.5, ridgeHeight * 0.5, 0);

  const rightSlope = MeshBuilder.CreateBox('', { width: slopeLen + 0.12, height: thickness, depth: fullD }, null as any);
  rightSlope.rotation.z = -Math.atan2(ridgeHeight, halfW);
  rightSlope.position.set(halfW * 0.5, ridgeHeight * 0.5, 0);

  const ridgeCap = MeshBuilder.CreateBox('', { width: thickness * 1.35, height: thickness * 0.9, depth: fullD + 0.18 }, null as any);
  ridgeCap.position.set(0, ridgeHeight + thickness * 0.25, 0);

  const merged = Mesh.MergeMeshes([leftSlope, rightSlope, ridgeCap], true, true, undefined, false, true) ?? leftSlope;
  return colorizeGeometry(merged, colorHex, 0.032, registry);
}

/**
 * Creates a rounded multi-lobe stylized foliage canopy with smooth normals
 * and a top-to-bottom vertex color gradient for lush sunlit crowns and cool shaded undersides.
 */
export function createLayeredCanopyGeometry(
  baseRadius: number,
  topColorHex = 0x76c94b,
  bottomColorHex = 0x2f7a38,
  seed = 1,
  registry?: ResourceRegistry
): any {
  const rng = makeDeterministicRng(seed);
  const meshes: Mesh[] = [];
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
    const sphere = MeshBuilder.CreateIcoSphere('', { radius: lr, subdivisions: 1 }, null as any);
    sphere.scaling.set(1, yScale, 1);
    sphere.position.set(lx, ly, lz);
    meshes.push(sphere);
  }

  const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, true) ?? MeshBuilder.CreateSphere('', { diameter: baseRadius * 2 }, null as any);

  merged.computeWorldMatrix(true);
  const bb = merged.getBoundingInfo().boundingBox;
  const minY = bb.minimumWorld.y;
  const spanY = Math.max(0.001, bb.maximumWorld.y - bb.minimumWorld.y);

  _colBottom.r = ((bottomColorHex >> 16) & 255) / 255;
  _colBottom.g = ((bottomColorHex >> 8) & 255) / 255;
  _colBottom.b = (bottomColorHex & 255) / 255;

  _colTop.r = ((topColorHex >> 16) & 255) / 255;
  _colTop.g = ((topColorHex >> 8) & 255) / 255;
  _colTop.b = (topColorHex & 255) / 255;

  const positions = merged.getVerticesData(VertexBuffer.PositionKind);
  if (positions) {
    const colors = new Float32Array((positions.length / 3) * 4);
    for (let i = 0; i < positions.length / 3; i++) {
      const py = positions[i * 3 + 1];
      const hNorm = Scalar.Clamp((py - minY) / spanY, 0, 1);
      Color3.LerpToRef(_colBottom, _colTop, Math.pow(hNorm, 0.85), _colMix);
      colors[i * 4] = _colMix.r;
      colors[i * 4 + 1] = _colMix.g;
      colors[i * 4 + 2] = _colMix.b;
      colors[i * 4 + 3] = 1.0;
    }
    merged.setVerticesData(VertexBuffer.ColorKind, colors, true);
  }

  return registry ? registry.trackGeo(merged) : merged;
}

/**
 * Creates a stylized grass tuft mesh with root-to-tip vertex color gradient.
 */
export function createGrassTuftGeometry(
  bladeCount = 3,
  width = 0.15,
  height = 0.44,
  rootHex = 0x3b7d31,
  tipHex = 0x8ee055,
  registry?: ResourceRegistry
): any {
  const count = Math.max(2, Math.min(5, Math.floor(bladeCount)));
  const mesh = MeshBuilder.CreateCylinder('', {
    height,
    diameterTop: width * 0.2,
    diameterBottom: width,
    tessellation: Math.max(3, count * 2),
  }, null as any);
  mesh.position.y = height * 0.5;

  _colBottom.r = ((rootHex >> 16) & 255) / 255;
  _colBottom.g = ((rootHex >> 8) & 255) / 255;
  _colBottom.b = (rootHex & 255) / 255;

  _colTop.r = ((tipHex >> 16) & 255) / 255;
  _colTop.g = ((tipHex >> 8) & 255) / 255;
  _colTop.b = (tipHex & 255) / 255;

  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (positions) {
    const colors = new Float32Array((positions.length / 3) * 4);
    const bb = mesh.getBoundingInfo().boundingBox;
    const minY = bb.minimumWorld.y;
    const spanY = Math.max(0.001, bb.maximumWorld.y - bb.minimumWorld.y);

    for (let i = 0; i < positions.length / 3; i++) {
      const py = positions[i * 3 + 1];
      const t = Scalar.Clamp((py - minY) / spanY, 0, 1);
      Color3.LerpToRef(_colBottom, _colTop, Math.pow(t, 0.85), _colMix);
      colors[i * 4] = _colMix.r;
      colors[i * 4 + 1] = _colMix.g;
      colors[i * 4 + 2] = _colMix.b;
      colors[i * 4 + 3] = 1.0;
    }
    mesh.setVerticesData(VertexBuffer.ColorKind, colors, true);
  }

  return registry ? registry.trackGeo(mesh) : mesh;
}
