export type OrientedBox = {
  x: number; y: number; z: number;
  sx: number; sy: number; sz: number;
  qx: number; qy?: number; qz: number; qw: number;
};

/** A fixed, server-owned remnant of a fallen structural island. */
export type RubbleChunk = Omit<OrientedBox, "qy"> & { source: number; qy: number };

export const MAX_SETTLED_RUBBLE = 96;
export const RUBBLE_INTEGRITY = 45;
export const SMALL_REMNANT_MAX_BRICKS = 3;

/** Require both a meaningful hit speed and enough kinetic energy to break the section. */
export function shattersOnLanding(mass: number, speed: number): boolean {
  return speed >= 2 && 0.5 * mass * speed * speed >= 100 + mass;
}

export function rotateRubbleVector<T extends { x: number; y: number; z: number }>(
  { x, y, z }: T, { qx, qy = 0, qz, qw }: Pick<RubbleChunk, "qx" | "qz" | "qw"> & { qy?: number }, inverse = false,
) {
  const sign = inverse ? -1 : 1;
  const ax = qx * sign, ay = qy * sign, az = qz * sign;
  const tx = 2 * (ay * z - az * y);
  const ty = 2 * (az * x - ax * z);
  const tz = 2 * (ax * y - ay * x);
  return {
    x: x + qw * tx + ay * tz - az * ty,
    y: y + qw * ty + az * tx - ax * tz,
    z: z + qw * tz + ax * ty - ay * tx,
  };
}
