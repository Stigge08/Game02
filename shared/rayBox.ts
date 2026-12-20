import type { Aabb } from "./arena.js";
import { rotateRubbleVector } from "./rubble.js";

type Vec3 = { x: number; y: number; z: number };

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
  // Avoid allocating axis tuples for every node, brick and actor on a ray.
  for (let axis = 0; axis < 3; axis++) {
    const o = axis === 0 ? origin.x : axis === 1 ? origin.y : origin.z;
    const d = axis === 0 ? direction.x : axis === 1 ? direction.y : direction.z;
    const min = axis === 0 ? box.minX : axis === 1 ? box.minY : box.minZ;
    const max = axis === 0 ? box.maxX : axis === 1 ? box.maxY : box.maxZ;
    if (Math.abs(d) < 1e-9) {
      if (o < min || o > max) return undefined;
      continue;
    }
    let t1 = (min - o) / d;
    let t2 = (max - o) / d;
    if (t1 > t2) { const swap = t1; t1 = t2; t2 = swap; }
    near = Math.max(near, t1);
    far = Math.min(far, t2);
    if (near > far) return undefined;
  }
  return near;
}
