import type { Aabb } from "../../shared/arena.js";
import { rotateRubbleVector } from "../../shared/rubble.js";
import {
  EYE_HEIGHT,
  MAX_SHOT_ORIGIN_ERROR,
  SHOT_RANGE,
  type ShotMessage,
} from "../../shared/protocol.js";

export const PLAYER_HALF_WIDTH = 0.35;
export const PLAYER_HEIGHT = 1.75;

export type Vec3 = { x: number; y: number; z: number };
export type ShotTarget = { id: string; bounds: Aabb };

export function rayPoint(origin: Vec3, direction: Vec3, distance: number): Vec3 {
  return { x: origin.x + direction.x * distance, y: origin.y + direction.y * distance, z: origin.z + direction.z * distance };
}

export function paddedMeleeContact(origin: Vec3, direction: Vec3, bounds: Aabb, radius: number) {
  const distance = rayBoxDistance(origin, direction, {
    minX: bounds.minX - radius, maxX: bounds.maxX + radius,
    minY: bounds.minY - radius, maxY: bounds.maxY + radius,
    minZ: bounds.minZ - radius, maxZ: bounds.maxZ + radius,
  });
  if (distance === undefined) return;
  const sample = rayPoint(origin, direction, distance);
  const point = {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, sample.x)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, sample.y)),
    z: Math.max(bounds.minZ, Math.min(bounds.maxZ, sample.z)),
  };
  return { distance, point };
}

/** Hit box of a player standing at the given feet position. */
export function playerBounds(feet: Vec3): Aabb {
  return {
    minX: feet.x - PLAYER_HALF_WIDTH,
    maxX: feet.x + PLAYER_HALF_WIDTH,
    minY: feet.y,
    maxY: feet.y + PLAYER_HEIGHT,
    minZ: feet.z - PLAYER_HALF_WIDTH,
    maxZ: feet.z + PLAYER_HALF_WIDTH,
  };
}

/** Distance along the ray to the box (slab method), or undefined on a miss. */
export function rayBoxDistance(origin: Vec3, direction: Vec3, box: Aabb): number | undefined {
  if (box.oriented) {
    const shape = box.oriented;
    origin = rotateRubbleVector({ x: origin.x - shape.x, y: origin.y - shape.y, z: origin.z - shape.z }, shape, true);
    direction = rotateRubbleVector(direction, shape, true);
    box = { minX: -shape.sx / 2, maxX: shape.sx / 2, minY: -shape.sy / 2, maxY: shape.sy / 2, minZ: -shape.sz / 2, maxZ: shape.sz / 2 };
  }
  let near = 0;
  let far = Infinity;
  const axes = [
    ["x", box.minX, box.maxX],
    ["y", box.minY, box.maxY],
    ["z", box.minZ, box.maxZ],
  ] as const;
  for (const [axis, min, max] of axes) {
    const o = origin[axis];
    const d = direction[axis];
    if (Math.abs(d) < 1e-9) {
      if (o < min || o > max) return undefined;
      continue;
    }
    let t1 = (min - o) / d;
    let t2 = (max - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    near = Math.max(near, t1);
    far = Math.min(far, t2);
    if (near > far) return undefined;
  }
  return near;
}

/** Validated eye-origin ray of a shot, or undefined when the origin is implausible. */
export function prepareShot(
  shot: ShotMessage,
  shooter: Vec3,
): { origin: Vec3; direction: Vec3 } | undefined {
  const eye = { x: shooter.x, y: shooter.y + EYE_HEIGHT, z: shooter.z };
  const origin = shot.origin;
  if (Math.hypot(origin.x - eye.x, origin.y - eye.y, origin.z - eye.z) > MAX_SHOT_ORIGIN_ERROR) {
    return undefined;
  }
  const length = Math.hypot(shot.direction.x, shot.direction.y, shot.direction.z);
  if (!Number.isFinite(length) || length < 1e-6) return undefined;
  return {
    origin,
    direction: {
      x: shot.direction.x / length,
      y: shot.direction.y / length,
      z: shot.direction.z / length,
    },
  };
}

/** Distance to the nearest blocker along the ray, capped at the shot range. */
export function nearestBlocker(origin: Vec3, direction: Vec3, blockers: readonly Aabb[]): number {
  let wall = SHOT_RANGE;
  for (const blocker of blockers) {
    const distance = rayBoxDistance(origin, direction, blocker);
    if (distance !== undefined && distance < wall) wall = distance;
  }
  return wall;
}

/**
 * Resolves a shot against player hit boxes and static blockers. The reported
 * origin must be near the shooter's known eye position, so a client cannot
 * fire from across the map. Returns the nearest unblocked hit among the given targets (players or AI targets), if any.
 */
export function resolveShot(
  shot: ShotMessage,
  shooter: Vec3,
  targets: readonly ShotTarget[],
  blockers: readonly Aabb[],
): { id: string; distance: number } | undefined {
  const ray = prepareShot(shot, shooter);
  if (!ray) return undefined;
  const { origin, direction } = ray;
  const wall = nearestBlocker(origin, direction, blockers);

  let best: { id: string; distance: number } | undefined;
  for (const target of targets) {
    const distance = rayBoxDistance(origin, direction, target.bounds);
    if (distance === undefined || distance > wall) continue;
    if (!best || distance < best.distance) best = { id: target.id, distance };
  }
  return best;
}
