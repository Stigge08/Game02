import type { Aabb } from "../../shared/arena.js";
import { rayBoxDistance } from "../../shared/rayBox.js";
export { rayBoxDistance };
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
export function writePlayerBounds(feet: Vec3, out: Aabb): Aabb {
  out.minX = feet.x - PLAYER_HALF_WIDTH;
  out.maxX = feet.x + PLAYER_HALF_WIDTH;
  out.minY = feet.y;
  out.maxY = feet.y + PLAYER_HEIGHT;
  out.minZ = feet.z - PLAYER_HALF_WIDTH;
  out.maxZ = feet.z + PLAYER_HALF_WIDTH;
  return out;
}

export function playerBounds(feet: Vec3): Aabb {
  return writePlayerBounds(feet, { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 });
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
  let tree = indexes.get(blockers);
  if (tree === null || (tree && tree.size !== blockers.length)) {
    tree = new RayIndex(blockers);
    indexes.set(blockers, tree);
  }
  if (tree) return tree.first(origin, direction, SHOT_RANGE)?.distance ?? SHOT_RANGE;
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

type Branch = { bounds: Aabb; indices?: number[]; children?: Branch[] };

/** Broad phase only. Keep exact oriented slab tests and original order for ties. */
export class RayIndex {
  private readonly root: Branch;
  readonly size: number;

  constructor(private readonly boxes: readonly Aabb[]) {
    this.size = boxes.length;
    const build = (indices: number[]): Branch => {
      const bounds = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
      for (const i of indices) {
        const b = boxes[i];
        // Rotated seam padding can project farther than the axis-aligned seam.
        const margin = b.oriented ? 0.001 : 0;
        bounds.minX = Math.min(bounds.minX, b.minX - margin);
        bounds.minY = Math.min(bounds.minY, b.minY - margin);
        bounds.minZ = Math.min(bounds.minZ, b.minZ - margin);
        bounds.maxX = Math.max(bounds.maxX, b.maxX + margin);
        bounds.maxY = Math.max(bounds.maxY, b.maxY + margin);
        bounds.maxZ = Math.max(bounds.maxZ, b.maxZ + margin);
      }
      if (indices.length <= 12) return { bounds, indices };
      const x = bounds.maxX - bounds.minX, y = bounds.maxY - bounds.minY, z = bounds.maxZ - bounds.minZ;
      const axis = x >= y && x >= z ? "minX" : y >= z ? "minY" : "minZ";
      indices.sort((a, b) => boxes[a][axis] - boxes[b][axis]);
      const mid = indices.length >> 1;
      return { bounds, children: [build(indices.slice(0, mid)), build(indices.slice(mid))] };
    };
    this.root = build(boxes.map((_, i) => i));
  }

  first(origin: Vec3, direction: Vec3, reach: number, accept?: (index: number) => boolean) {
    let index = -1;
    const visit = (node: Branch) => {
      const entry = rayBoxDistance(origin, direction, node.bounds);
      if (entry === undefined || entry > reach) return;
      if (node.children) for (const child of node.children) visit(child);
      if (node.indices) for (const i of node.indices) {
        if (accept && !accept(i)) continue;
        const d = rayBoxDistance(origin, direction, this.boxes[i]);
        if (d !== undefined && (d < reach || (d === reach && (index < 0 || i < index)))) {
          reach = d;
          index = i;
        }
      }
    };
    if (this.boxes.length) visit(this.root);
    return index < 0 ? undefined : { index, distance: reach };
  }
}

// Only arrays with explicit mutation hooks opt in.
const indexes = new WeakMap<readonly Aabb[], RayIndex | null>();
export function invalidateBlockers(boxes: readonly Aabb[]) {
  indexes.set(boxes, null);
}
