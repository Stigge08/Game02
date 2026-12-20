import type { Aabb } from "./arena.js";
import { rotateRubbleVector, SMALL_REMNANT_MAX_BRICKS } from "./rubble.js";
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
  yaw?: number;
  maxIntegrity: number;
  grounded: boolean;
};

export type BrickChange = { index: number; value: number; previous: number; collapse?: CollapseMotion };
export type BrickHit = { index: number; damage: number };

/** An intact rectangular tile of a single authored wall, support, pane or roof. */
export type FractureRegion = { members: number[]; shape: Brick };

export function fractureComponent(component: StructuralComponent, firstIndex = 0,
    brickSize: number | readonly [number, number, number] = BRICK_SIZE,
    maxIntegrity = BRICK_INTEGRITY[component.kind], regions?: FractureRegion[]): Brick[] {
  const counts = component.kind === "pane" ? [1, 1, 1] : component.size.map((extent, axis) =>
    Math.max(1, Math.round(extent / (typeof brickSize === "number" ? brickSize : brickSize[axis]))));
  const size = component.size.map((extent, axis) => extent / counts[axis]) as [number, number, number];
  const roll = component.roll ?? 0;
  const yaw = component.yaw ?? 0;
  const halfRoll = roll / 2, halfYaw = yaw / 2;
  const q = {
    x: Math.sin(halfYaw) * Math.sin(halfRoll),
    y: Math.sin(halfYaw) * Math.cos(halfRoll),
    z: Math.cos(halfYaw) * Math.sin(halfRoll),
    w: Math.cos(halfYaw) * Math.cos(halfRoll),
  };
  const bricks: Brick[] = [];
  for (let iy = 0; iy < counts[1]; iy += 1) {
    for (let iz = 0; iz < counts[2]; iz += 1) {
      for (let ix = 0; ix < counts[0]; ix += 1) {
        const local = {
          x: size[0] * (ix + 0.5) - component.size[0] / 2,
          y: size[1] * (iy + 0.5) - component.size[1] / 2,
          z: size[2] * (iz + 0.5) - component.size[2] / 2,
        };
        const rotated = rotateRubbleVector(local, { qx: q.x, qy: q.y, qz: q.z, qw: q.w });
        const position: [number, number, number] = [
          component.position[0] + rotated.x,
          component.position[1] + rotated.y,
          component.position[2] + rotated.z,
        ];
        const extentY = (Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) * size[1] +
          Math.abs(2 * (q.x * q.y + q.z * q.w)) * size[0] +
          Math.abs(2 * (q.y * q.z - q.x * q.w)) * size[2]) / 2;
        bricks.push({
          index: firstIndex + bricks.length,
          key: `${component.id}/${ix},${iy},${iz}`,
          componentId: component.id,
          kind: component.kind,
          materialId: component.materialId,
          position,
          size,
          ...(roll ? { roll } : {}),
          ...(yaw ? { yaw } : {}),
          maxIntegrity,
          grounded: component.kind !== "pane" && position[1] - extentY <= GROUND_TOLERANCE,
        });
      }
    }
  }
  if (regions) {
    const [nx, ny, nz] = counts;
    const edge = 4;
    for (let y = 0; y < ny; y += edge) for (let z = 0; z < nz; z += edge) for (let x = 0; x < nx; x += edge) {
      const w = Math.min(edge, nx - x), h = Math.min(edge, ny - y), d = Math.min(edge, nz - z);
      const members: number[] = [];
      for (let j = y; j < y + h; j++) for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) {
        members.push(firstIndex + (j * nz + k) * nx + i);
      }
      const first = bricks[members[0] - firstIndex], last = bricks[members[members.length - 1] - firstIndex];
      const position = first.position.map((v, axis) => (v + last.position[axis]) / 2) as Brick["position"];
      regions.push({ members, shape: { ...first, position, size: [size[0] * w, size[1] * h, size[2] * d] } });
    }
  }
  return bricks;
}

export function fractureStructure(components: readonly StructuralComponent[]): Brick[] {
  const bricks: Brick[] = [];
  for (const component of components) bricks.push(...fractureComponent(component, bricks.length));
  return bricks;
}

export function brickQuaternion(brick: Pick<Brick, "roll" | "yaw">) {
  const halfRoll = (brick.roll ?? 0) / 2, halfYaw = (brick.yaw ?? 0) / 2;
  return {
    qx: Math.sin(halfYaw) * Math.sin(halfRoll),
    qy: Math.sin(halfYaw) * Math.cos(halfRoll),
    qz: Math.cos(halfYaw) * Math.sin(halfRoll),
    qw: Math.cos(halfYaw) * Math.cos(halfRoll),
  };
}

export function brickBounds(brick: Pick<Brick, "position" | "size" | "roll" | "yaw">): Aabb {
  const [x, y, z] = brick.position;
  const [sx, sy, sz] = brick.size;
  const { qx, qy, qz, qw } = brickQuaternion(brick);
  const ex = (Math.abs(1 - 2 * (qy * qy + qz * qz)) * sx +
    Math.abs(2 * (qx * qy - qz * qw)) * sy +
    Math.abs(2 * (qx * qz + qy * qw)) * sz) / 2;
  const ey = (Math.abs(2 * (qx * qy + qz * qw)) * sx +
    Math.abs(1 - 2 * (qx * qx + qz * qz)) * sy +
    Math.abs(2 * (qy * qz - qx * qw)) * sz) / 2;
  const ez = (Math.abs(2 * (qx * qz - qy * qw)) * sx +
    Math.abs(2 * (qy * qz + qx * qw)) * sy +
    Math.abs(1 - 2 * (qx * qx + qy * qy)) * sz) / 2;
  return { minX: x - ex, maxX: x + ex, minY: y - ey, maxY: y + ey, minZ: z - ez, maxZ: z + ez };
}

export function brickColliderBounds(brick: Brick): Aabb {
  const { minX, maxX, minY, maxY, minZ, maxZ } = brickBounds(brick);
  const seam = 0.00005;
  const bounds: Aabb = { minX: minX - seam, maxX: maxX + seam, minY: minY - seam, maxY: maxY + seam, minZ: minZ - seam, maxZ: maxZ + seam };
  if (brick.kind === "pane") bounds.blocksBlast = false;
  if (!brick.roll && !brick.yaw) return bounds;
  const { qx, qy, qz, qw } = brickQuaternion(brick);
  const [x, y, z] = brick.position;
  const [sx, sy, sz] = brick.size.map((extent) => extent + seam * 2);
  return { ...bounds, oriented: { x, y, z, sx, sy, sz, qx, qy, qz, qw } };
}


function brickAxes(brick: Brick): { axes: [number, number, number][]; half: [number, number, number] } {
  const { qx, qy, qz, qw } = brickQuaternion(brick);
  return {
    axes: [
      [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qz * qw), 2 * (qx * qz - qy * qw)],
      [2 * (qx * qy - qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qx * qw)],
      [2 * (qx * qz + qy * qw), 2 * (qy * qz - qx * qw), 1 - 2 * (qx * qx + qy * qy)],
    ],
    half: [brick.size[0] / 2, brick.size[1] / 2, brick.size[2] / 2],
  };
}

function pitchedNeighbors(a: Brick, b: Brick, overlapZ: number): boolean {
  const dx = b.position[0] - a.position[0], dy = b.position[1] - a.position[1];
  const angleA = a.roll ?? 0, angleB = b.roll ?? 0;
  const radius = (brick: Brick, axis: number) => {
    const angle = axis - (brick.roll ?? 0);
    return (Math.abs(Math.cos(angle)) * brick.size[0] + Math.abs(Math.sin(angle)) * brick.size[1]) / 2;
  };
  const axes = angleA === angleB ? [angleA, angleA + Math.PI / 2]
    : [angleA, angleA + Math.PI / 2, angleB, angleB + Math.PI / 2];
  const overlaps = axes.map((axis) => radius(a, axis) + radius(b, axis) -
    Math.abs(dx * Math.cos(axis) + dy * Math.sin(axis)));
  if (overlaps.some((overlap) => overlap < -CONTACT_TOLERANCE)) return false;
  const xyTouch = overlaps.filter((overlap) => overlap <= CONTACT_TOLERANCE).length;
  return overlapZ <= CONTACT_TOLERANCE ? xyTouch === 0 : xyTouch <= 1;
}

function faceConnected(a: Brick, b: Brick): boolean {
  // Keep the original, tested adjacency path for existing upright/rolled official structures.
  // The full 3D separating-axis test is only needed when the new Y-axis building rotation is used.
  if (!a.yaw && !b.yaw) {
    const ba = brickBounds(a), bb = brickBounds(b);
    const x = Math.min(ba.maxX, bb.maxX) - bb.minX;
    const y = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
    const z = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
    if (y < -CONTACT_TOLERANCE || z < -CONTACT_TOLERANCE) return false;
    if (a.roll || b.roll) return pitchedNeighbors(a, b, z);
    const faceAxes = Number(x <= CONTACT_TOLERANCE) + Number(y <= CONTACT_TOLERANCE) + Number(z <= CONTACT_TOLERANCE);
    return faceAxes === 1;
  }
  const aa = brickAxes(a), bb = brickAxes(b);
  const delta = [b.position[0] - a.position[0], b.position[1] - a.position[1], b.position[2] - a.position[2]];
  const axes = [...aa.axes, ...bb.axes].filter((axis, index, all) =>
    all.findIndex((other) => Math.abs(axis[0] * other[0] + axis[1] * other[1] + axis[2] * other[2]) > 0.999) === index);
  let touching = 0;
  for (const axis of axes) {
    const distance = Math.abs(delta[0] * axis[0] + delta[1] * axis[1] + delta[2] * axis[2]);
    const radius = (half: number[], localAxes: number[][]) =>
      half.reduce((sum, extent, i) => sum + extent * Math.abs(localAxes[i][0] * axis[0] +
        localAxes[i][1] * axis[1] + localAxes[i][2] * axis[2]), 0);
    const overlap = radius(aa.half, aa.axes) + radius(bb.half, bb.axes) - distance;
    if (overlap < -CONTACT_TOLERANCE) return false;
    if (overlap <= CONTACT_TOLERANCE) touching += 1;
  }
  return touching === 1;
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
      const y = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
      if (y < -CONTACT_TOLERANCE) continue;
      const z = Math.min(ba.maxZ, bb.maxZ) - Math.max(ba.minZ, bb.minZ);
      if (z < -CONTACT_TOLERANCE) continue;
      if (!faceConnected(bricks[a], bricks[b])) continue;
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

export function fractureMapStructures(components: readonly StructuralComponent[], firstIndex = 0, regions?: FractureRegion[]): Brick[] {
  const bricks: Brick[] = [];
  for (const part of components) {
    const [width, , depth] = part.size;
    const brickSize: Parameters<typeof fractureComponent>[2] = part.materialId !== "material-boundary" ? MAP_BRICK_SIZE
      : [width < depth ? width : PERIMETER_BRICK_SIZE, PERIMETER_BRICK_SIZE, depth < width ? depth : PERIMETER_BRICK_SIZE];
    bricks.push(...fractureComponent(part, firstIndex + bricks.length, brickSize, part.maxIntegrity, regions));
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
      changes.push(...this.detachUnsupported(changes));
      this.support ??= new StructuralSupport(this.bricks, this.bricks.map(brickBounds), this.adjacency, CONTACT_TOLERANCE);
      let failed = false;
      for (const collapse of this.support.collapse(this.values, destroyed)) {
        const detached = this.detach(collapse.bricks.sort((a, b) => a - b));
        const witness = detached.find(({ index }) => index === collapse.motion.brick);
        if (witness) witness.collapse = collapse.motion;
        if (detached.length) failed = true;
        changes.push(...detached);
      }
      if (failed) changes.push(...this.detachUnsupported(changes));
      const remnants = this.clearSmallRemnants(changes);
      if (remnants.length) changes.push(...remnants, ...this.detachUnsupported([...changes, ...remnants]));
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
        // A small grounded sill can still be meaningful support for an attached pane.
        // Do not auto-clear that support merely because a neighbouring jamb was broken.
        const supportsPane = [...group].some((member) =>
          this.adjacency[member].some((neighbor) =>
            this.bricks[neighbor].kind === "pane" && this.values[neighbor] > 0,
          ),
        );
        if (supportsPane) continue;
        for (const member of group) {
          cleared.push({ index: member, value: BRICK_DESTROYED, previous: this.values[member] });
          this.values[member] = BRICK_DESTROYED;
        }
      }
    }
    return cleared;
  }

  /**
   * Re-evaluates only the connected structural groups touched by this damage update.
   * A global scan would detach every pre-existing floating/unconnected authored group
   * whenever an unrelated wall anywhere on the map was destroyed.
   */
  private detachUnsupported(causes: readonly BrickChange[]): BrickChange[] {
    const candidates = new Set<number>();
    const queue: number[] = [];
    for (const { index, previous, value } of causes) {
      if (previous <= 0 || value > 0) continue;
      for (const neighbor of this.adjacency[index]) {
        if (this.values[neighbor] <= 0 || candidates.has(neighbor)) continue;
        candidates.add(neighbor);
        queue.push(neighbor);
      }
    }
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const index = queue[cursor];
      // Panes may be supported by a structural neighbor, but never connect two groups.
      if (this.bricks[index].kind === "pane") continue;
      for (const neighbor of this.adjacency[index]) {
        if (this.values[neighbor] <= 0 || candidates.has(neighbor)) continue;
        candidates.add(neighbor);
        queue.push(neighbor);
      }
    }

    const supported = new Set<number>();
    const supportQueue: number[] = [];
    // Panes are non-load-bearing, but remain attached while any adjacent structural
    // support (such as a sill) is intact. They never enter the structural support queue.
    for (const index of candidates) {
      if (this.values[index] <= 0) continue;
      if (this.bricks[index].kind === "pane") {
        if (this.adjacency[index].some((neighbor) =>
          this.values[neighbor] > 0 && this.bricks[neighbor].kind !== "pane",
        )) supported.add(index);
        continue;
      }
      if (!this.bricks[index].grounded) continue;
      supported.add(index);
      supportQueue.push(index);
    }
    for (let cursor = 0; cursor < supportQueue.length; cursor += 1) {
      for (const neighbor of this.adjacency[supportQueue[cursor]]) {
        if (!candidates.has(neighbor) || supported.has(neighbor) || this.values[neighbor] <= 0) continue;
        supported.add(neighbor);
        if (this.bricks[neighbor].kind !== "pane") supportQueue.push(neighbor);
      }
    }

    const changes: BrickChange[] = [];
    for (const index of candidates) {
      const previous = this.values[index];
      if (previous <= 0 || supported.has(index)) continue;
      const value = this.bricks[index].kind === "pane" ? BRICK_DESTROYED : BRICK_DETACHED;
      this.values[index] = value;
      changes.push({ index, value, previous });
    }
    return changes;
  }
}

export function closestPointOnBrick(brick: Brick, point: Vector): Vector {
  if (brick.roll || brick.yaw) {
    const [x, y, z] = brick.position;
    const local = rotateRubbleVector({ x: point.x - x, y: point.y - y, z: point.z - z }, brickQuaternion(brick), true);
    const clamped = {
      x: Math.max(-brick.size[0] / 2, Math.min(brick.size[0] / 2, local.x)),
      y: Math.max(-brick.size[1] / 2, Math.min(brick.size[1] / 2, local.y)),
      z: Math.max(-brick.size[2] / 2, Math.min(brick.size[2] / 2, local.z)),
    };
    const world = rotateRubbleVector(clamped, brickQuaternion(brick));
    return { x: x + world.x, y: y + world.y, z: z + world.z };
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
