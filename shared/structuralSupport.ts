import type { Aabb } from "./arena.js";
import type { Brick } from "./fracture.js";
import { structuralDensity } from "./structures.js";

type Point = { x: number; z: number };
type Footprint = Pick<Aabb, "minX" | "maxX" | "minZ" | "maxZ">;
type Contact = { footprint: Footprint; strength: number };
/** Replicated initial fall direction for the island containing this brick; zero means straight down. */
export type CollapseMotion = { brick: number; x: number; z: number };
type Collapse = { bricks: number[]; motion: CollapseMotion };

// Prototype tuning: masonry has a small overhang allowance and capacity proportional to its bearing area.
const BALANCE_MARGIN = 0.35;
const MASS_CAPACITY_PER_SQUARE_METRE = 9_000;

const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

function supportHull(contacts: readonly Contact[]): Point[] {
  const points = contacts.flatMap(({ footprint: { minX, maxX, minZ, maxZ } }) =>
    [{ x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ }])
    .sort((a, b) => a.x - b.x || a.z - b.z);
  const half = (ordered: readonly Point[]) => {
    const result: Point[] = [];
    for (const point of ordered) {
      while (result.length >= 2 && cross(result[result.length - 2], result[result.length - 1], point) <= 0) result.pop();
      result.push(point);
    }
    return result;
  };
  return [...half(points).slice(0, -1), ...half(points.reverse()).slice(0, -1)];
}

function overhang(center: Point, contacts: readonly Contact[]): Point {
  const hull = supportHull(contacts);
  let inside = true;
  let nearest = { x: 0, z: 0 };
  let distanceSquared = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    if (cross(a, b, center) < 0) inside = false;
    const dx = b.x - a.x, dz = b.z - a.z;
    const projection = Math.max(0, Math.min(1, ((center.x - a.x) * dx + (center.z - a.z) * dz) / (dx * dx + dz * dz)));
    const x = center.x - a.x - projection * dx, z = center.z - a.z - projection * dz;
    const squared = x * x + z * z;
    if (squared < distanceSquared) {
      distanceSquared = squared;
      nearest = { x, z };
    }
  }
  return inside ? { x: 0, z: 0 } : nearest;
}

export class StructuralSupport {
  private readonly roots = new Map<number, number[]>();
  private readonly masses: number[];
  private readonly adjacency: readonly number[][];

  constructor(
    private readonly bricks: readonly Brick[],
    private readonly bounds: readonly Aabb[],
    adjacency: readonly number[][],
    private readonly tolerance: number,
  ) {
    this.masses = bricks.map(({ size: [x, y, z], materialId }) => x * y * z * structuralDensity(materialId));
    this.adjacency = bricks.some(({ kind }) => kind === "pane")
      ? adjacency.map((neighbors, index) => bricks[index].kind === "pane" ? [] : neighbors.filter((neighbor) => bricks[neighbor].kind !== "pane"))
      : adjacency;
  }

  *collapse(values: readonly number[], destroyed: readonly number[]): Iterable<Collapse> {
    const removed = new Set(destroyed);
    const planes = new Map<number, number[]>();
    for (const index of destroyed) {
      // Round before grouping tessellated faces whose authored heights differ only by float error.
      const top = Math.round(this.bounds[index].maxY * 1_000) / 1_000;
      for (const plane of this.bricks[index].grounded ? [0, top] : [top]) {
        const cuts = planes.get(plane);
        if (cuts) cuts.push(index);
        else planes.set(plane, [index]);
      }
    }
    for (const [plane, cuts] of [...planes].sort((a, b) => a[0] - b[0])) {
      const ground = plane === 0;
      const above = (index: number) => values[index] > 0 && this.bounds[index].maxY > plane + this.tolerance;
      const seeds = new Set<number>();
      for (const cut of cuts) for (const neighbor of this.adjacency[cut]) {
        if (above(neighbor) && (ground || Math.abs(this.bounds[neighbor].minY - plane) <= this.tolerance)) seeds.add(neighbor);
      }
      if (!seeds.size) continue;
      const below = ground ? undefined : this.groundedBelow(values, plane, seeds);
      const visited = new Set<number>();
      for (const seed of seeds) {
        if (!above(seed) || visited.has(seed)) continue;
        const section = [seed];
        visited.add(seed);
        const supports = new Map<number, Contact>();
        const faceSupports: Contact[] = [];
        const lost = new Map<number, Contact>();
        for (let i = 0; i < section.length; i++) {
          const index = section[i];
          const bounds = this.bounds[index];
          if (ground ? this.bricks[index].grounded : below?.has(index)) {
            supports.set(index, this.contact(index, bounds));
          }
          for (const neighbor of this.adjacency[index]) {
            if (above(neighbor)) {
              if (!visited.has(neighbor)) {
                visited.add(neighbor);
                section.push(neighbor);
              }
              continue;
            }
            const base = this.bounds[neighbor];
            if (ground) {
              if (removed.has(neighbor) && this.bricks[neighbor].grounded) lost.set(neighbor, this.contact(neighbor, base));
            } else if (Math.abs(base.maxY - bounds.minY) <= this.tolerance && Math.abs(base.maxY - plane) <= this.tolerance) {
              // Lower bricks may meet several upper bricks. Each face pair contributes only its overlap.
              const footprint = {
                minX: Math.max(base.minX, bounds.minX), maxX: Math.min(base.maxX, bounds.maxX),
                minZ: Math.max(base.minZ, bounds.minZ), maxZ: Math.min(base.maxZ, bounds.maxZ),
              };
              if (footprint.maxX - footprint.minX <= this.tolerance || footprint.maxZ - footprint.minZ <= this.tolerance) continue;
              if (removed.has(neighbor)) lost.set(neighbor, this.contact(neighbor, base));
              else if (below?.has(neighbor)) faceSupports.push(this.contact(neighbor, footprint));
            }
          }
        }
        if (!lost.size || (!supports.size && !faceSupports.length)) continue;
        const falling = section.filter((index) => ground ? !this.bricks[index].grounded : !below?.has(index));
        if (!falling.length) continue;
        let mass = 0, x = 0, z = 0;
        for (const index of falling) {
          const weight = this.masses[index];
          mass += weight;
          x += this.bricks[index].position[0] * weight;
          z += this.bricks[index].position[2] * weight;
        }
        const center = { x: x / mass, z: z / mass };
        const contacts = [...supports.values(), ...faceSupports];
        const capacity = contacts.reduce((sum, { footprint: f, strength }) =>
          sum + (f.maxX - f.minX) * (f.maxZ - f.minZ) * strength, 0) * MASS_CAPACITY_PER_SQUARE_METRE;
        const lean = overhang(center, contacts);
        const distance = Math.hypot(lean.x, lean.z);
        const before = overhang(center, [...contacts, ...lost.values()]);
        // Don't penalize an authored overhang unless losing a support made its balance worse.
        const tips = distance > BALANCE_MARGIN && distance > Math.hypot(before.x, before.z) + this.tolerance;
        if (tips || mass > capacity) yield {
          bricks: falling,
          motion: { brick: falling[0], x: tips ? lean.x / distance : 0, z: tips ? lean.z / distance : 0 },
        };
      }
    }
  }

  private contact(index: number, footprint: Footprint): Contact {
    return { footprint, strength: this.bricks[index].maxIntegrity / 100 };
  }

  // Static connectivity is a conservative boundary even after damage or repairs.
  // Cache only the foundations of islands reached by an actual structural cut.
  private foundations(seed: number) {
    const known = this.roots.get(seed);
    if (known) return known;
    const roots: number[] = [];
    const queue = [seed];
    this.roots.set(seed, roots);
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      if (this.bricks[current].grounded) roots.push(current);
      for (const neighbor of this.adjacency[current]) {
        if (this.roots.has(neighbor)) continue;
        this.roots.set(neighbor, roots);
        queue.push(neighbor);
      }
    }
    return roots;
  }

  private groundedBelow(values: readonly number[], plane: number, seeds: Set<number>): Set<number> {
    const grounded = new Set<number>();
    const queue: number[] = [];
    const islands = new Set([...seeds].map(seed => this.foundations(seed)));
    for (const roots of islands) for (const index of roots) if (values[index] > 0) {
      grounded.add(index);
      queue.push(index);
    }
    for (let i = 0; i < queue.length; i++) for (const neighbor of this.adjacency[queue[i]]) {
      if (grounded.has(neighbor) || values[neighbor] <= 0 || this.bounds[neighbor].minY >= plane - this.tolerance) continue;
      grounded.add(neighbor);
      queue.push(neighbor);
    }
    return grounded;
  }
}
