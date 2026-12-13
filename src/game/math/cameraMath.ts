export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * Frame-rate independent exponential damping for 3D vectors.
 * Pure-TS helper with zero DOM, React, or Three.js dependencies.
 */
export function dampVector3<T extends Vec3Like>(
  current: T,
  target: Readonly<Vec3Like>,
  lambda: number,
  dt: number
): T {
  const t = 1 - Math.exp(-Math.max(0, lambda) * Math.max(0, dt));
  current.x += (target.x - current.x) * t;
  current.y += (target.y - current.y) * t;
  current.z += (target.z - current.z) * t;
  return current;
}
