import type { Aabb } from "./arena.js";
import { SMALL_REMNANT_MAX_BRICKS } from "./rubble.js";
import { ARENA_STRUCTURE, RANGE_COVER, RANGE_PERIMETER, WINDOW_PANE_INTEGRITY, type StructuralComponent } from "./structures.js";
import { StructuralSupport, type CollapseMotion } from "./structuralSupport.js";

type Vector = { x: number; y: number; z: number };

/** Target edge length of one fracture brick; each component axis is split into whole bricks. */
export const BRICK_SIZE = 0.25;
export const MAP_BRICK_SIZE = 0.45;
const PERIMETER_BRICK_SIZE = 0.6;
/** Structural damage dealt by a firearm hit is the weapon damage scaled by this factor. */
export const FIREARM_BRICK_DAMAGE_FACTOR = 0.4;
export const BRICK_BLAST_RADIUS = 2.5;
export const BRICK_BLAST_DAMAGE = 140;
/** Client-local falling pieces (chips and detached islands) alive at once. */
export const MAX_FRACTURE_PIECES = 256;
export const FRACTURE_PIECE_LIFETIME = 20;
/** Remaining seconds over which a piece shrinks away before removal. */
export const FRACTURE_FADE_SECONDS = 1;
const BRICK_INTEGRITY: Record<StructuralComponent["kind"], number> = { support: 120, wall: 80, roof: 80, pane: WINDOW_PANE_INTEGRITY };
const GROUND_TOLERANCE = 0.05;
const CONTACT_TOLERANCE = 0.03;

/** Network encoding of a brick: a positive value is remaining integrity. */
export const BRICK_DESTROYED = 0;
export const BRICK_DETACHED = -1;

export type Brick = {
  index: number;
  key: string;
  componentId: string;
  kind: StructuralComponent["kind"];
  materialId: string;
  position: [number, number, number];
  size: [number, number, number];
  roll?: number;
  maxIntegrity: number;
  grounded: boolean;
};

export type BrickChange = { index: number; value: number; previous: number; collapse?: CollapseMotion };
export type BrickHit = { index: number; damage: number };

export function fractureComponent(component: StructuralComponent, firstIndex = 0,
    brickSize: number | readonly [number, number, number] = BRICK_SIZE,
    maxIntegrity = BRICK_INTEGRITY[component.kind]): Brick[] {
  const counts = component.kind === "pane" ? [1, 1, 1] : component.size.map((extent, axis) =>
    Math.max(1, Math.round(extent / (typeof brickSize === "number" ? brickSize : brickSize[axis]))));
  const size = component.size.map((extent, axis) => extent / counts[axis]) as [number, number, number];
  const min = component.position.map((center, axis) => center - component.size[axis] / 2);
  const roll = component.roll;
  const cos = Math.cos(roll ?? 0), sin = Math.sin(roll ?? 0);
  const bricks: Brick[] = [];
  for (let iy = 0; iy < counts[1]; iy += 1) {
    for (let iz = 0; iz < counts[2]; iz += 1) {
      for (let ix = 0; ix < counts[0]; ix += 1) {
        const position: [number, number, number] = [
          min[0] + size[0] * (ix + 0.5),
          min[1] + size[1] * (iy + 0.5),
          min[2] + size[2] * (iz + 0.5),
        ];
        if (roll) {
          const dx = position[0] - component.position[0], dy = position[1] - component.position[1];
          position[0] = component.position[0] + dx * cos - dy * sin;
          position[1] = component.position[1] + dx * sin + dy * cos;
        }
        bricks.push({
          index: firstIndex + bricks.length,
          key: `${component.id}/${ix},${iy},${iz}`,
          componentId: component.id,
          kind: component.kind,
          materialId: component.materialId,
          position,
          size,
          ...(roll ? { roll } : {}),
          maxIntegrity,
          grounded: component.kind !== "pane" && position[1] - (Math.abs(sin) * size[0] + Math.abs(cos) * size[1]) / 2 <= GROUND_TOLERANCE,
        });
      }
    }
  }
  return bricks;
}

export function fractureStructure(components: readonly StructuralComponent[]): Brick[] {
  const bricks: Brick[] = [];
  for (const component of components) bricks.push(...fractureComponent(component, bricks.length));
  return bricks;
}

export function brickBounds(brick: Pick<Brick, "position" | "size" | "roll">): Aabb {
  const [x, y, z] = brick.position;
  const [sx, sy, sz] = brick.size;
  const cos = brick.roll ? Math.abs(Math.cos(brick.roll)) : 1, sin = brick.roll ? Math.abs(Math.sin(brick.roll)) : 0;
  const ex = (sx * cos + sy * sin) / 2, ey = (sx * sin + sy * cos) / 2;
  return { minX: x - ex, maxX: x + ex, minY: y - ey, maxY: y + ey, minZ: z - sz / 2, maxZ: z + sz / 2 };
}

export function brickColliderBounds(brick: Brick): Aabb {
  const { minX, maxX, minY, maxY, minZ, maxZ } = brickBounds(brick);
  // Rapier's float32 cuboids can leave ray-sized gaps between mathematically flush bricks.
  const seam = 0.00005;
  const bounds: Aabb = { minX: minX - seam, maxX: maxX + seam, minY: minY - seam, maxY: maxY + seam, minZ: minZ - seam, maxZ: maxZ + seam };
  if (brick.kind === "pane") bounds.blocksBlast = false;
  if (!brick.roll) return bounds;
  const [x, y, z] = brick.position;
  const [sx, sy, sz] = brick.size.map((extent) => extent + seam * 2);
  return { ...bounds, oriented: { x, y, z, sx, sy, sz, qx: 0, qz: Math.sin(brick.roll / 2), qw: Math.cos(brick.roll / 2) } };
}

function pitchedNeighbors(a: Brick, b: Brick, overlapZ: number): boolean {
  const dx = b.position[0] - a.position[0], dy = b.position[1] - a.position[1];
  const angleA = a.roll ?? 0, angleB = b.roll ?? 0;
  const radius = (brick: Brick, axis: number) => {
    const angle = axis - (brick.roll ?? 0);
    return (Math.abs(Math.cos(angle)) * brick.size[0] + Math.abs(Math.sin(angle)) * brick.size[1]) / 2;
  };
  const axes = angleA === angleB ? [angleA, angleA + Math.PI / 2] : [angleA, angleA + Math.PI / 2, angleB, angleB + Math.PI / 2];
  const overlaps = axes.map((axis) => radius(a, axis) + radius(b, axis) - Math.abs(dx * Math.cos(axis) + dy * Math.sin(axis)));
  if (overlaps.some((overlap) => overlap < -CONTACT_TOLERANCE)) return false;
  const xyTouch = overlaps.filter((overlap) => overlap <= CONTACT_TOLERANCE).length;
  return overlapZ <= CONTACT_TOLERANCE ? xyTouch === 0 : xyTouch <= 1;
}

/** Bricks are connected when they share a face: touching on one axis and overlapping on the other two. */
export function brickAdjacency(bricks: readonly Brick[]): number[][] {
  const bounds = bricks.map(brickBounds);
  const neighbors = bricks.map((): number[] => []);
  const sortedByX = bounds.map((_, index) => index).sort((a, b) => bounds[a].minX - bounds[b].minX);
  for (let i = 0; i < sortedByX.length; i += 1) {
    const a = sortedByX[i];
    const ba = bounds[a];
    for (let j = i + 1; j < sortedByX.length; j += 1) {
      const b = sortedByX[j];
      const bb = bounds[b];
      if (bb.minX - ba.maxX > CONTACT_TOLERANCE) break;
      const x = Math.min(ba.maxX, bb.maxX) - bb.minX;
      const y = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
      if (y < -CONTACT_TOLERANCE) continue;
      const z = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
      if (z < -CONTACT_TOLERANCE) continue;
      const faceAxes = Number(x <= CONTACT_TOLERANCE) + Number(y <= CONTACT_TOLERANCE) + Number(z <= CONTACT_TOLERANCE);
      if (bricks[a].roll || bricks[b].roll ? !pitchedNeighbors(bricks[a], bricks[b], z) : faceAxes !== 1) continue;
      neighbors[a].push(b);
      neighbors[b].push(a);
    }
  }
  for (const list of neighbors) list.sort((a, b) => a - b);
  return neighbors;
}

/** Groups brick indexes into face-connected islands. */
export function connectedGroups(indexes: Iterable<number>, adjacency: readonly number[][]): number[][] {
  const pending = new Set(indexes);
  const groups: number[][] = [];
  for (const start of [...pending].sort((a, b) => a - b)) {
    if (!pending.has(start)) continue;
    pending.delete(start);
    const group = [start];
    for (let i = 0; i < group.length; i += 1) {
      for (const neighbor of adjacency[group[i]]) {
        if (!pending.has(neighbor)) continue;
        pending.delete(neighbor);
        group.push(neighbor);
      }
    }
    groups.push(group.sort((a, b) => a - b));
  }
  return groups;
}

export function fractureMapStructures(components: readonly StructuralComponent[], firstIndex = 0): Brick[] {
  const bricks: Brick[] = [];
  for (const part of components) {
    const [width, , depth] = part.size;
    const brickSize: Parameters<typeof fractureComponent>[2] = part.materialId !== "material-boundary" ? MAP_BRICK_SIZE
      : [width < depth ? width : PERIMETER_BRICK_SIZE, PERIMETER_BRICK_SIZE, depth < width ? depth : PERIMETER_BRICK_SIZE];
    bricks.push(...fractureComponent(part, firstIndex + bricks.length, brickSize, part.maxIntegrity));
  }
  return bricks;
}

export const RANGE_PERIMETER_BRICKS: readonly Brick[] = fractureMapStructures(RANGE_PERIMETER);
const rangeBuildings = fractureStructure(ARENA_STRUCTURE.components);
export const ARENA_BRICKS: readonly Brick[] = [
  ...rangeBuildings,
  ...fractureMapStructures([...RANGE_COVER, ...RANGE_PERIMETER], rangeBuildings.length),
];
let arenaAdjacency: number[][] | undefined;
export function arenaBrickAdjacency(): readonly number[][] {
  arenaAdjacency ??= brickAdjacency(ARENA_BRICKS);
  return arenaAdjacency;
}

/**
 * Authoritative brick state: damage, destruction, connectivity and load-bearing failure.
 * Values follow the network encoding (integrity > 0, BRICK_DESTROYED or BRICK_DETACHED).
 */
export class BrickIntegrity {
  private readonly values: number[];
  private support?: StructuralSupport;

  constructor(
    readonly bricks: readonly Brick[] = ARENA_BRICKS,
    readonly adjacency: readonly number[][] = bricks === ARENA_BRICKS ? arenaBrickAdjacency() : brickAdjacency(bricks),
  ) {
    this.values = bricks.map((brick) => brick.maxIntegrity);
  }

  value(index: number): number {
    const value = this.values[index];
    if (value === undefined) throw new RangeError(`Unknown brick: ${index}`);
    return value;
  }

  isIntact(index: number): boolean {
    return this.value(index) > 0;
  }

  detach(indexes: readonly number[]): BrickChange[] {
    return this.write(indexes.filter((index) => this.isIntact(index)).map((index) => ({
      index, value: this.bricks[index].kind === "pane" ? BRICK_DESTROYED : BRICK_DETACHED,
    })));
  }

  get intactCount(): number {
    return this.values.reduce((count, value) => count + (value > 0 ? 1 : 0), 0);
  }

  repair(index: number, amount: number): BrickChange | undefined {
    const previous = this.value(index);
    if (previous <= 0 || !Number.isInteger(amount) || amount <= 0) return undefined;
    const value = Math.min(this.bricks[index].maxIntegrity, previous + amount);
    if (value === previous) return undefined;
    this.values[index] = value;
    return { index, previous, value };
  }

  /** Bricks that differ from their pristine state, for replication and late joiners. */
  snapshot(): { index: number; value: number }[] {
    const changed: { index: number; value: number }[] = [];
    this.values.forEach((value, index) => {
      if (value !== this.bricks[index].maxIntegrity) changed.push({ index, value });
    });
    return changed;
  }

  applyDamages(hits: readonly BrickHit[]): BrickChange[] {
    const totals = new Map<number, number>();
    for (const { index, damage } of hits) {
      this.value(index);
      if (!Number.isFinite(damage) || damage <= 0) throw new RangeError("Invalid brick damage");
      totals.set(index, (totals.get(index) ?? 0) + damage);
    }
    const changes: BrickChange[] = [];
    for (const [index, damage] of [...totals].sort((a, b) => a[0] - b[0])) {
      const previous = this.values[index];
      if (previous <= 0) continue;
      const value = Math.max(BRICK_DESTROYED, Math.round(previous - damage));
      if (value === previous) continue;
      this.values[index] = value;
      changes.push({ index, value, previous });
    }
    const destroyed = changes.filter(({ index, value }) => value === BRICK_DESTROYED && this.bricks[index].kind !== "pane").map(({ index }) => index);
    if (destroyed.length) {
      changes.push(...this.detachUnsupported());
      this.support ??= new StructuralSupport(this.bricks, this.bricks.map(brickBounds), this.adjacency, CONTACT_TOLERANCE);
      let failed = false;
      for (const collapse of this.support.collapse(this.values, destroyed)) {
        const detached = this.detach(collapse.bricks.sort((a, b) => a - b));
        const witness = detached.find(({ index }) => index === collapse.motion.brick);
        if (witness) witness.collapse = collapse.motion;
        if (detached.length) failed = true;
        changes.push(...detached);
      }
      if (failed) changes.push(...this.detachUnsupported());
      const remnants = this.clearSmallRemnants(changes);
      if (remnants.length) changes.push(...remnants, ...this.detachUnsupported());
    }
    return changes;
  }

  /** Replaces the full state with an authoritative snapshot and returns every brick that changed. */
  restore(entries: Iterable<{ index: number; value: number }>): BrickChange[] {
    const next = this.bricks.map((brick) => brick.maxIntegrity);
    for (const entry of entries) next[entry.index] = this.validated(entry);
    return this.write(next.map((value, index) => ({ index, value })));
  }

  /** Applies a partial authoritative update (one replication patch) without re-deriving support. */
  assign(entries: Iterable<{ index: number; value: number }>): BrickChange[] {
    return this.write([...entries].map((entry) => ({ index: entry.index, value: this.validated(entry) })));
  }

  private validated({ index, value }: { index: number; value: number }): number {
    const brick = this.bricks[index];
    if (!brick || !Number.isInteger(value) || value < BRICK_DETACHED || value > brick.maxIntegrity) {
      throw new Error(`Invalid brick snapshot: ${index}=${value}`);
    }
    return value;
  }

  private write(entries: readonly { index: number; value: number }[]): BrickChange[] {
    const changes: BrickChange[] = [];
    for (const { index, value } of entries) {
      const previous = this.values[index];
      if (value === previous) continue;
      this.values[index] = value;
      changes.push({ index, value, previous });
    }
    return changes;
  }

  private clearSmallRemnants(changes: readonly BrickChange[]): BrickChange[] {
    const cleared: BrickChange[] = [];
    const structural = (index: number) => this.values[index] > 0 && this.bricks[index].kind !== "pane";
    // Only islands next to a fresh break can be debris; keep authored standalone cover.
    for (const { index, value } of changes) {
      if (value > 0 || this.bricks[index].kind === "pane") continue;
      for (const neighbor of this.adjacency[index]) {
        if (!structural(neighbor)) continue;
        const group = new Set([neighbor]);
        for (const member of group) {
          for (const next of this.adjacency[member]) {
            if (structural(next)) group.add(next);
            if (group.size > SMALL_REMNANT_MAX_BRICKS) break;
          }
          if (group.size > SMALL_REMNANT_MAX_BRICKS) break;
        }
        if (group.size > SMALL_REMNANT_MAX_BRICKS) continue;
        for (const member of group) {
          cleared.push({ index: member, value: BRICK_DESTROYED, previous: this.values[member] });
          this.values[member] = BRICK_DESTROYED;
        }
      }
    }
    return cleared;
  }

  private detachUnsupported(): BrickChange[] {
    const supported = new Set<number>();
    const queue: number[] = [];
    this.bricks.forEach((brick, index) => {
      if (brick.grounded && this.values[index] > 0) {
        supported.add(index);
        queue.push(index);
      }
    });
    for (let i = 0; i < queue.length; i += 1) {
      for (const neighbor of this.adjacency[queue[i]]) {
        if (supported.has(neighbor) || this.values[neighbor] <= 0) continue;
        supported.add(neighbor);
        if (this.bricks[neighbor].kind !== "pane") queue.push(neighbor);
      }
    }
    const changes: BrickChange[] = [];
    this.values.forEach((previous, index) => {
      if (previous <= 0 || supported.has(index)) return;
      const value = this.bricks[index].kind === "pane" ? BRICK_DESTROYED : BRICK_DETACHED;
      this.values[index] = value;
      changes.push({ index, value, previous });
    });
    return changes;
  }
}

export function closestPointOnBrick(brick: Brick, point: Vector): Vector {
  if (brick.roll) {
    const [x, y, z] = brick.position;
    const [sx, sy, sz] = brick.size;
    const dx = point.x - x, dy = point.y - y;
    const sin = Math.sin(brick.roll), cos = Math.cos(brick.roll);
    const localX = Math.max(-sx / 2, Math.min(sx / 2, dx * cos + dy * sin));
    const localY = Math.max(-sy / 2, Math.min(sy / 2, dy * cos - dx * sin));
    return { x: x + localX * cos - localY * sin, y: y + localX * sin + localY * cos, z: Math.max(z - sz / 2, Math.min(z + sz / 2, point.z)) };
  }
  const bounds = brickBounds(brick);
  return {
    x: Math.max(bounds.minX, Math.min(point.x, bounds.maxX)),
    y: Math.max(bounds.minY, Math.min(point.y, bounds.maxY)),
    z: Math.max(bounds.minZ, Math.min(point.z, bounds.maxZ)),
  };
}

export function structuralBlastDamage(distance: number, multiplier: number): number {
  return distance >= BRICK_BLAST_RADIUS ? 0
    : Math.max(1, Math.round(BRICK_BLAST_DAMAGE * multiplier * (1 - distance / BRICK_BLAST_RADIUS)));
}

/** Blast damage per exposed intact brick, with linear distance falloff; `exposed` performs cover checks. */
export function brickBlastHits(
  origin: Vector,
  integrity: BrickIntegrity,
  exposed: (index: number, point: Vector) => boolean,
  damageMultiplier = 1,
): BrickHit[] {
  const hits: BrickHit[] = [];
  for (const brick of integrity.bricks) {
    if (!integrity.isIntact(brick.index)) continue;
    const point = closestPointOnBrick(brick, origin);
    const damage = structuralBlastDamage(Math.hypot(point.x - origin.x, point.y - origin.y, point.z - origin.z), damageMultiplier);
    if (damage === 0 || !exposed(brick.index, point)) continue;
    hits.push({ index: brick.index, damage });
  }
  return hits;
}

export function firearmBrickDamage(weaponDamage: number): number {
  return Math.max(1, Math.round(weaponDamage * FIREARM_BRICK_DAMAGE_FACTOR));
}
