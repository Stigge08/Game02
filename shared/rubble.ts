export type OrientedBox = {
  x: number; y: number; z: number;
  sx: number; sy: number; sz: number;
  qx: number; qz: number; qw: number;
};

/** A fixed, server-owned remnant of a fallen structural island. */
export type RubbleChunk = OrientedBox & { source: number };

export const MAX_SETTLED_RUBBLE = 96;
export const RUBBLE_INTEGRITY = 45;
export const SMALL_REMNANT_MAX_BRICKS = 3;

/** Require both a meaningful hit speed and enough kinetic energy to break the section. */
export function shattersOnLanding(mass: number, speed: number): boolean {
  return speed >= 2 && 0.5 * mass * speed * speed >= 100 + mass;
}

export function rotateRubbleVector<T extends { x: number; y: number; z: number }>(
  { x, y, z }: T, { qx, qz, qw }: Pick<RubbleChunk, "qx" | "qz" | "qw">, inverse = false,
) {
  const a = inverse ? -qx : qx, c = inverse ? -qz : qz;
  const tx = -2 * c * y, ty = 2 * (c * x - a * z), tz = 2 * a * y;
  return { x: x + qw * tx - c * ty, y: y + qw * ty + c * tx - a * tz, z: z + qw * tz + a * ty };
}
