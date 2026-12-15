import RAPIER from "@dimforge/rapier3d-compat";
import { boxBounds, type Aabb } from "../../shared/arena.js";
import { BRICK_DETACHED, connectedGroups, structuralBlastDamage, type Brick, type BrickChange } from "../../shared/fracture.js";
import { GROUND_HALF_EXTENT, PHYSICS_GRAVITY } from "../../shared/physicsBoxes.js";
import { MAX_SETTLED_RUBBLE, RUBBLE_INTEGRITY, rotateRubbleVector, shattersOnLanding, type RubbleChunk } from "../../shared/rubble.js";
import { structuralDensity } from "../../shared/structures.js";
import { rayBoxDistance } from "./hitscan.js";
import type { BoxSim } from "./boxSim.js";

type Point = { x: number; y: number; z: number };
type Pending = { chunk: RubbleChunk; remaining: number; retries: number; health: number };
type Placed = { chunk: RubbleChunk; bounds: Aabb; collider: RAPIER.Collider; support: number; health: number };
type RubbleChanges = { added: [string, RubbleChunk][]; removed: string[] };
const MAX_PER_FALL = 8;
const CELL = 0.9;
const CLEARANCE = 0.01;

const overlaps = (a: Aabb, b: Aabb) => a.minX < b.maxX && a.maxX > b.minX &&
  a.minY < b.maxY && a.maxY > b.minY && a.minZ < b.maxZ && a.maxZ > b.minZ;

export class SettledRubble {
  private readonly placed = new Map<string, Placed>();
  private pending: Pending[] = [];
  private nextId = 0;

  schedule(changes: readonly BrickChange[], bricks: readonly Brick[], adjacency: readonly number[][], sim: BoxSim, strength = 0): void {
    let remaining = MAX_SETTLED_RUBBLE - this.placed.size - this.pending.length;
    if (remaining <= 0) return;
    const detached = changes.filter(({ value }) => value === BRICK_DETACHED);
    const motion = new Map(detached.flatMap(({ collapse }) => collapse ? [[collapse.brick, collapse] as const] : []));
    for (const island of connectedGroups(detached.map(({ index }) => index), adjacency).sort((a, b) => b.length - a.length)) {
      if (remaining <= 0) break;
      const witness = island.find((index) => motion.has(index));
      const fall = witness === undefined ? undefined : motion.get(witness);
      const cells = new Map<string, RubbleChunk>();
      let mass = 0, massX = 0, massZ = 0, bottom = Infinity, top = -Infinity;
      for (const index of island) {
        const brick = bricks[index];
        const [x, y, z] = brick.position;
        const [width, height, depth] = brick.size;
        const weight = width * height * depth * structuralDensity(brick.materialId);
        mass += weight;
        massX += x * weight;
        massZ += z * weight;
        bottom = Math.min(bottom, y - height / 2);
        top = Math.max(top, y + height / 2);
        const drift = Math.min(1.6, y * 0.25);
        const px = x + (fall?.x ?? 0) * drift;
        const pz = z + (fall?.z ?? 0) * drift;
        const key = `${Math.floor(px / CELL)}:${Math.floor(pz / CELL)}`;
        const prior = cells.get(key);
        if (prior && prior.y <= y) continue;
        cells.set(key, {
          source: island[0], x: px, y, z: pz,
          sx: Math.max(0.35, Math.min(0.75, brick.size[0] * 1.4)),
          sy: Math.max(0.2, Math.min(0.45, brick.size[1] * 0.8)),
          sz: Math.max(0.35, Math.min(0.75, brick.size[2] * 1.4)),
          qx: 0, qz: 0, qw: 1,
        });
      }
      const candidates = [...cells.values()];
      const sample = candidates[Math.floor(candidates.length / 2)];
      const support = sim.sandbox.fixedSurfaceBelow({ ...sample, y: bottom + CLEARANCE }, bottom + 0.5) ?? 0;
      const tipping = fall && (fall.x !== 0 || fall.z !== 0);
      const speed = Math.hypot(Math.sqrt(Math.max(0, bottom - support) * -2 * PHYSICS_GRAVITY),
        tipping ? (top - bottom) * 0.65 : 0, fall ? 0 : strength * 0.25);
      const shatter = shattersOnLanding(mass, speed);
      const count = Math.min(shatter ? MAX_PER_FALL : 1, candidates.length, remaining);
      for (let i = 0; i < count; i++) {
        const chunk = { ...(shatter ? candidates[Math.floor(i * candidates.length / count)] : sample) };
        if (shatter) {
          const dx = chunk.x - massX / mass, dz = chunk.z - massZ / mass;
          const spread = Math.min(0.65, speed * 0.06) / Math.max(0.4, Math.hypot(dx, dz));
          chunk.x += dx * spread;
          chunk.z += dz * spread;
        } else {
          chunk.sx = Math.min(1.35, chunk.sx * 1.5);
          chunk.sy = Math.min(1.1, Math.max(chunk.sy, (top - bottom) * 0.7));
          chunk.sz = Math.min(1.35, chunk.sz * 1.5);
          if (tipping) {
            chunk.qw = Math.cos(0.4);
            if (Math.abs(fall.x) >= Math.abs(fall.z)) chunk.qz = -Math.sign(fall.x) * Math.sin(0.4);
            else chunk.qx = Math.sign(fall.z) * Math.sin(0.4);
          }
        }
        this.pending.push({ chunk, remaining: 1.2 + Math.min(0.8, chunk.y * 0.1), retries: 4, health: RUBBLE_INTEGRITY });
      }
      remaining -= count;
    }
  }

  step(delta: number, sim: BoxSim): RubbleChanges {
    const added: RubbleChanges["added"] = [];
    const removed: string[] = [];
    const { sandbox } = sim;
    for (const [id, piece] of this.placed) {
      if (sandbox.isColliderEnabled(piece.support) && sandbox.world.getCollider(piece.support)?.isEnabled()) continue;
      this.remove(id, sim);
      removed.push(id);
      this.pending.push({ chunk: piece.chunk, remaining: 0.65, retries: 4, health: piece.health });
    }
    this.pending = this.pending.filter((candidate) => {
      candidate.remaining -= delta;
      if (candidate.remaining > 0) return true;
      const piece = this.place(candidate, sim);
      if (piece) {
        const id = String(this.nextId++);
        this.placed.set(id, piece);
        added.push([id, piece.chunk]);
      } else if (candidate.retries-- > 0) {
        candidate.remaining = 0.25;
        return true;
      }
      return false;
    });
    return { added, removed };
  }

  private place({ chunk, health }: Pending, { sandbox }: BoxSim): Placed | undefined {
    const { x, y, z, sx, sy, sz, qx, qz, qw } = chunk;
    const xAxis = rotateRubbleVector({ x: sx / 2, y: 0, z: 0 }, chunk);
    const yAxis = rotateRubbleVector({ x: 0, y: sy / 2, z: 0 }, chunk);
    const zAxis = rotateRubbleVector({ x: 0, y: 0, z: sz / 2 }, chunk);
    const extent = (axis: "x" | "y" | "z") => Math.abs(xAxis[axis]) + Math.abs(yAxis[axis]) + Math.abs(zAxis[axis]);
    if (Math.abs(x) + extent("x") >= GROUND_HALF_EXTENT || Math.abs(z) + extent("z") >= GROUND_HALF_EXTENT) return;
    const rubbleHandles = new Set([...this.placed.values()].map(({ collider }) => collider.handle));
    const hit = sandbox.world.castRayAndGetNormal(
      new RAPIER.Ray({ x, y: y + CLEARANCE, z }, { x: 0, y: -1, z: 0 }), y + 0.5, false,
      RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined,
      (collider) => sandbox.isColliderEnabled(collider.handle) && !rubbleHandles.has(collider.handle),
    );
    if (!hit || hit.normal.y <= 0) return;
    const center = { x, y: y + CLEARANCE - hit.timeOfImpact + extent("y") + CLEARANCE, z };
    const size = { x: sx, y: sy, z: sz };
    const settled = { ...chunk, y: center.y };
    const bounds = boxBounds({ position: [x, center.y, z], size: [2 * extent("x"), 2 * extent("y"), 2 * extent("z")] });
    if (qx || qz) bounds.oriented = settled;
    for (const piece of this.placed.values()) if (overlaps(bounds, piece.bounds)) return;
    const rotation = { x: qx, y: 0, z: qz, w: qw };
    const occupied = sandbox.world.intersectionWithShape(center, rotation,
      new RAPIER.Cuboid(sx / 2, sy / 2, sz / 2), RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined, undefined, undefined, (collider) => sandbox.isColliderEnabled(collider.handle));
    if (occupied) return;
    const collider = sandbox.addStaticBoxCollider(center, size);
    if (qx || qz) collider.setRotation(rotation);
    return { chunk: settled, bounds, collider, support: hit.collider.handle, health };
  }

  *blockers(): Iterable<Aabb> {
    for (const { bounds } of this.placed.values()) yield bounds;
  }

  cast(origin: Point, direction: Point, reach: number): string | undefined {
    let nearest: string | undefined;
    for (const [id, { bounds }] of this.placed) {
      const distance = rayBoxDistance(origin, direction, bounds);
      if (distance === undefined || distance > reach) continue;
      reach = distance;
      nearest = id;
    }
    return nearest;
  }

  blastHits(origin: Point, sim: BoxSim, sourceCollider: number | undefined, multiplier: number): [string, number][] {
    const hits: [string, number][] = [];
    for (const [id, { collider }] of this.placed) {
      const projection = collider.projectPoint(origin, true);
      if (!projection) throw new Error(`Missing surface for rubble chunk: ${id}`);
      const point = projection.point;
      const damage = structuralBlastDamage(Math.hypot(point.x - origin.x, point.y - origin.y, point.z - origin.z), multiplier);
      if (damage > 0 && sim.blastStrength(origin, point, undefined, collider.handle, sourceCollider) > 0) hits.push([id, damage]);
    }
    return hits;
  }

  damage(id: string, damage: number, sim: BoxSim): boolean {
    const piece = this.placed.get(id);
    if (!piece) return false;
    piece.health -= damage;
    if (piece.health > 0) return false;
    this.remove(id, sim);
    return true;
  }

  clear(sim: BoxSim): void {
    this.pending = [];
    for (const id of this.placed.keys()) this.remove(id, sim);
  }

  private remove(id: string, { sandbox }: BoxSim): void {
    const piece = this.placed.get(id);
    if (!piece) throw new Error(`Unknown rubble chunk: ${id}`);
    sandbox.removeStaticBoxCollider(piece.collider);
    this.placed.delete(id);
  }
}
