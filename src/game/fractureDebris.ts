import RAPIER from "@dimforge/rapier3d-compat";
import {
  FRACTURE_PIECE_LIFETIME,
  MAX_FRACTURE_PIECES,
  type Brick,
} from "../../shared/fracture.js";
import { STRUCTURAL_MATERIALS, structuralDensity } from "../../shared/structures.js";
import { PHYSICS_GRAVITY } from "../../shared/physicsBoxes.js";
import { rotateRubbleVector, SMALL_REMNANT_MAX_BRICKS, shattersOnLanding } from "../../shared/rubble.js";
import { DEBRIS_GROUP } from "./physicsGroups.js";
import type { FractureDebrisPort } from "../application/ports/physics.js";

type Vector = { x: number; y: number; z: number };
type Tuple = [number, number, number];

export { MAX_FRACTURE_PIECES } from "../../shared/fracture.js";
// Islands shatter into single bricks when a contact pushes harder than this many times a brick's weight.
const SHATTER_WEIGHT_FACTOR = 12;
const SHATTER_MIN_AGE = 0.15;
// Detached colliders are slightly smaller than their brick so they do not wedge against neighbours.
const DETACHED_SCALE = 0.98;
const CHIP_SCALE = 0.86;
const KILL_Y = -20;

export type PieceShape =
  | { kind: "cuboid" | "shard"; half: Tuple }
  | { kind: "ball"; radius: number }
  | { kind: "cylinder"; halfHeight: number; radius: number }
  | { kind: "cone"; halfHeight: number; radius: number };

export type PiecePart = { shape: PieceShape; offset: Tuple; materialId: string; brick: number; roll?: number; yaw?: number };
export type FracturePiece = {
  id: number;
  body: RAPIER.RigidBody;
  parts: readonly PiecePart[];
  remaining: number;
  age: number;
  islandSource?: number;
  impactSpeed: number;
  radius: number;
};
export type FractureImpact = { origin: Vector; strength: number };

const FRICTION = new Map(STRUCTURAL_MATERIALS.map((material) => [material.id, material.friction]));

function random(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function colliderDesc(shape: PieceShape): RAPIER.ColliderDesc {
  switch (shape.kind) {
    case "shard":
    case "cuboid": return RAPIER.ColliderDesc.cuboid(...shape.half);
    case "ball": return RAPIER.ColliderDesc.ball(shape.radius);
    case "cylinder": return RAPIER.ColliderDesc.cylinder(shape.halfHeight, shape.radius);
    case "cone": return RAPIER.ColliderDesc.cone(shape.halfHeight, shape.radius);
  }
}

/** Splits a destroyed brick into small primitive chips, deterministic per brick. */
export function chipParts(brick: Brick, count: 1 | 2 | 4 | 8): { center: Tuple; part: PiecePart }[] {
  const order = [0, 1, 2].sort((a, b) => brick.size[b] - brick.size[a]);
  const divisions: Tuple = [1, 1, 1];
  for (let split = 1, i = 0; split < count; split *= 2, i += 1) divisions[order[i % 3]] *= 2;
  const cell = brick.size.map((extent, axis) => extent / divisions[axis]) as Tuple;
  const rng = random(brick.index + 1);
  const chips: { center: Tuple; part: PiecePart }[] = [];
  for (let ix = 0; ix < divisions[0]; ix += 1) {
    for (let iy = 0; iy < divisions[1]; iy += 1) {
      for (let iz = 0; iz < divisions[2]; iz += 1) {
        const local = {
          x: -brick.size[0] / 2 + cell[0] * (ix + 0.5),
          y: -brick.size[1] / 2 + cell[1] * (iy + 0.5),
          z: -brick.size[2] / 2 + cell[2] * (iz + 0.5),
        };
        const halfRoll = (brick.roll ?? 0) / 2, halfYaw = (brick.yaw ?? 0) / 2;
        const rotated = rotateRubbleVector(local, {
          qx: Math.sin(halfYaw) * Math.sin(halfRoll),
          qy: Math.sin(halfYaw) * Math.cos(halfRoll),
          qz: Math.cos(halfYaw) * Math.sin(halfRoll),
          qw: Math.cos(halfYaw) * Math.cos(halfRoll),
        });
        const center: Tuple = [
          brick.position[0] + rotated.x,
          brick.position[1] + rotated.y,
          brick.position[2] + rotated.z,
        ];
        const half = cell.map((extent) => (extent / 2) * CHIP_SCALE) as Tuple;
        const smallest = Math.min(...half);
        const roll = count === 1 ? 0 : rng();
        const shape: PieceShape =
          brick.kind === "pane" ? { kind: "shard", half: [half[0] * (0.65 + rng() * 0.35), half[1], half[2]] } :
          roll < 0.55 ? { kind: "cuboid", half } :
          roll < 0.7 ? { kind: "ball", radius: smallest } :
          roll < 0.88 ? { kind: "cylinder", halfHeight: half[1], radius: Math.min(half[0], half[2]) } :
          { kind: "cone", halfHeight: half[1], radius: Math.min(half[0], half[2]) };
        chips.push({ center, part: { shape, offset: [0, 0, 0], materialId: brick.materialId, brick: brick.index, roll: brick.roll, yaw: brick.yaw } });
      }
    }
  }
  return chips;
}

/**
 * Client-local fracture pieces. They are presentation-only physics: they collide with the world,
 * boxes, ragdolls and each other but never with players or gameplay queries (DEBRIS_GROUP).
 */
export class FractureDebris implements FractureDebrisPort {
  private readonly pieces = new Map<number, FracturePiece>();
  private readonly colliderPieces = new Map<number, number>();
  private nextId = 1;
  private readonly bricks: (Brick | undefined)[];
  private readonly firstDynamicBrickIndex: number;
  private readonly reusableBrickSlots: number[] = [];

  constructor(
    private readonly world: RAPIER.World,
    bricks: readonly Brick[],
  ) {
    this.bricks = [...bricks];
    this.firstDynamicBrickIndex = bricks.length;
  }

  registerBricks(bricks: readonly Brick[]): readonly Brick[] {
    return bricks.map((brick) => {
      const index = this.reusableBrickSlots.pop() ?? this.bricks.length;
      const registered = { ...brick, index, key: `developer/${brick.key}` };
      this.bricks[index] = registered;
      return registered;
    });
  }

  get size(): number {
    return this.pieces.size;
  }

  values(): IterableIterator<FracturePiece> {
    return this.pieces.values();
  }

  /** Chips for bricks destroyed together; large batches use fewer, larger chips to respect the budget. */
  spawnDestroyed(indexes: readonly number[], impact?: FractureImpact): number {
    const count: 1 | 2 | 4 = indexes.length <= 8 ? 4 : indexes.length <= 24 ? 2 : 1;
    let spawned = 0;
    for (const index of indexes) {
      const brick = this.brick(index);
      const rng = random(index * 7 + 3);
      for (const { center, part } of chipParts(brick, brick.kind === "pane" && count === 4 ? 8 : count)) {
        const position = { x: center[0], y: center[1], z: center[2] };
        this.spawnBody(position, [part], this.launchVelocity(position, impact, rng), {
          x: (rng() - 0.5) * 16, y: (rng() - 0.5) * 16, z: (rng() - 0.5) * 16,
        }, false);
        spawned += 1;
      }
    }
    return spawned;
  }

  /** Drops a detached section as one body unless it is small enough to chip apart. */
  spawnIsland(indexes: readonly number[], impact?: FractureImpact, fall?: { x: number; z: number }): void {
    if (indexes.length === 0) return;
    if (indexes.length <= SMALL_REMNANT_MAX_BRICKS) {
      this.spawnDestroyed(indexes, impact);
      return;
    }
    const bricks = indexes.map((index) => this.brick(index));
    let volume = 0;
    const center = { x: 0, y: 0, z: 0 };
    for (const brick of bricks) {
      const v = brick.size[0] * brick.size[1] * brick.size[2];
      volume += v;
      center.x += brick.position[0] * v;
      center.y += brick.position[1] * v;
      center.z += brick.position[2] * v;
    }
    center.x /= volume;
    center.y /= volume;
    center.z /= volume;
    const parts = bricks.map((brick): PiecePart => ({
      shape: { kind: "cuboid", half: brick.size.map((extent) => (extent / 2) * DETACHED_SCALE) as Tuple },
      offset: [brick.position[0] - center.x, brick.position[1] - center.y, brick.position[2] - center.z],
      materialId: brick.materialId,
      brick: brick.index,
      roll: brick.roll,
      yaw: brick.yaw,
    }));
    const rng = random(indexes[0] * 13 + 5);
    const velocity = fall ? { x: fall.x * 0.6, y: 0, z: fall.z * 0.6 }
      : impact ? this.launchVelocity(center, { ...impact, strength: impact.strength * 0.35 }, rng) : { x: 0, y: 0, z: 0 };
    const angular = fall ? { x: fall.z * 0.8, y: 0, z: -fall.x * 0.8 } : { x: 0, y: 0, z: 0 };
    this.spawnBody(center, parts, velocity, angular, parts.length > 1, indexes[0]);
  }

  clearIsland(source: number): void {
    for (const [id, piece] of this.pieces) if (piece.islandSource === source) this.remove(id);
  }

  /** Breaks islands that hit something hard into individual bricks while the budget allows. */
  afterStep(events: RAPIER.EventQueue, delta: number): void {
    const shatter = new Set<number>();
    events.drainContactForceEvents((event) => {
      const id = this.colliderPieces.get(event.collider1()) ?? this.colliderPieces.get(event.collider2());
      if (id !== undefined) shatter.add(id);
    });
    for (const id of shatter) {
      const piece = this.pieces.get(id);
      if (!piece || piece.parts.length < 2 || piece.age < SHATTER_MIN_AGE) continue;
      if (!shattersOnLanding(piece.body.mass(), piece.impactSpeed)) continue;
      const count = Math.min(piece.parts.length, MAX_FRACTURE_PIECES - this.pieces.size + 1);
      if (count >= 2) this.shatter(piece, count);
    }
    for (const piece of this.pieces.values()) {
      piece.age += delta;
      if (piece.body.isSleeping()) { piece.impactSpeed = 0; continue; }
      if (piece.parts.length < 2) continue;
      const { x, y, z } = piece.body.linvel();
      const spin = piece.body.angvel();
      piece.impactSpeed = Math.hypot(x, y, z) + Math.hypot(spin.x, spin.y, spin.z) * piece.radius;
    }
  }

  applyBlast(origin: Vector, radius: number, maxSpeedChange: number): void {
    for (const piece of this.pieces.values()) {
      const position = piece.body.translation();
      const dx = position.x - origin.x;
      const dy = position.y - origin.y;
      const dz = position.z - origin.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance >= radius) continue;
      const speed = maxSpeedChange * (1 - distance / radius) * piece.body.mass();
      const direction = distance < 1e-3 ? { x: 0, y: 1, z: 0 } : { x: dx / distance, y: dy / distance + 0.3, z: dz / distance };
      piece.body.applyImpulse({ x: direction.x * speed, y: direction.y * speed, z: direction.z * speed }, true);
    }
  }

  /** Ages pieces and removes expired or fallen ones. */
  step(delta: number): number[] {
    const removed: number[] = [];
    for (const [id, piece] of this.pieces) {
      piece.remaining -= delta;
      if (piece.remaining > 0 && piece.body.translation().y > KILL_Y) continue;
      this.remove(id);
      removed.push(id);
    }
    return removed;
  }

  remove(id: number): void {
    const piece = this.pieces.get(id);
    if (!piece) return;
    for (let i = 0; i < piece.body.numColliders(); i += 1) this.colliderPieces.delete(piece.body.collider(i).handle);
    this.world.removeRigidBody(piece.body);
    this.pieces.delete(id);
  }

  clear(): void {
    for (const id of [...this.pieces.keys()]) this.remove(id);
  }

  clearBricks(indexes: Iterable<number>): void {
    const targets = new Set(indexes);
    for (const [id, piece] of this.pieces) {
      if (piece.parts.some((part) => targets.has(part.brick))) this.remove(id);
    }
  }

  unregisterBricks(indexes: Iterable<number>): void {
    const registered = [...new Set(indexes)];
    this.clearBricks(registered);
    for (const index of registered) {
      if (index < this.firstDynamicBrickIndex || !this.bricks[index]) continue;
      this.bricks[index] = undefined;
      this.reusableBrickSlots.push(index);
    }
  }

  private brick(index: number): Brick {
    const brick = this.bricks[index];
    if (!brick) throw new RangeError(`Unknown brick: ${index}`);
    return brick;
  }

  private launchVelocity(position: Vector, impact: FractureImpact | undefined, rng: () => number): Vector {
    if (!impact) return { x: (rng() - 0.5) * 0.6, y: rng() * 0.4, z: (rng() - 0.5) * 0.6 };
    const dx = position.x - impact.origin.x;
    const dy = position.y - impact.origin.y;
    const dz = position.z - impact.origin.z;
    const distance = Math.max(0.05, Math.hypot(dx, dy, dz));
    const speed = impact.strength * (0.6 + rng() * 0.8);
    return {
      x: (dx / distance) * speed + (rng() - 0.5) * 1.5,
      y: (dy / distance) * speed + 1 + rng() * 2,
      z: (dz / distance) * speed + (rng() - 0.5) * 1.5,
    };
  }

  private spawnBody(position: Vector, parts: readonly PiecePart[], linvel: Vector, angvel: Vector, shatterable: boolean,
    islandSource?: number): FracturePiece {
    while (this.pieces.size >= MAX_FRACTURE_PIECES) {
      // Reclaim settled fragments before interrupting an active collapse.
      const oldest = [...this.pieces.values()].find(piece => piece.body.isSleeping())?.id ??
        this.pieces.keys().next().value;
      if (oldest === undefined) break;
      this.remove(oldest);
    }
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setLinvel(linvel.x, linvel.y, linvel.z)
        .setAngvel(angvel)
        .setAngularDamping(0.4)
        .setCcdEnabled(true)
        .setCanSleep(true),
    );
    const id = this.nextId++;
    for (const part of parts) {
      const density = structuralDensity(part.materialId);
      const desc = colliderDesc(part.shape)
        .setTranslation(...part.offset)
        .setDensity(density)
        .setFriction(FRICTION.get(part.materialId) ?? 0.7)
        .setRestitution(0.05)
        .setCollisionGroups(DEBRIS_GROUP);
      if (part.roll || part.yaw) {
        const halfRoll = (part.roll ?? 0) / 2, halfYaw = (part.yaw ?? 0) / 2;
        desc.setRotation({
          x: Math.sin(halfYaw) * Math.sin(halfRoll),
          y: Math.sin(halfYaw) * Math.cos(halfRoll),
          z: Math.cos(halfYaw) * Math.sin(halfRoll),
          w: Math.cos(halfYaw) * Math.cos(halfRoll),
        });
      }
      if (shatterable) {
        const brick = this.brick(part.brick);
        const weight = brick.size[0] * brick.size[1] * brick.size[2] * density * -PHYSICS_GRAVITY;
        desc.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(weight * SHATTER_WEIGHT_FACTOR);
      }
      const collider = this.world.createCollider(desc, body);
      this.colliderPieces.set(collider.handle, id);
    }
    const radius = parts.reduce((largest, { offset }) => Math.max(largest, Math.hypot(...offset)), 0);
    const piece: FracturePiece = { id, body, parts, remaining: FRACTURE_PIECE_LIFETIME, age: 0, islandSource, impactSpeed: 0, radius };
    this.pieces.set(id, piece);
    return piece;
  }

  private shatter(piece: FracturePiece, count: number): void {
    const position = piece.body.translation();
    const rotation = piece.body.rotation();
    const linvel = piece.body.linvel();
    const angvel = piece.body.angvel();
    this.remove(piece.id);
    for (let i = 0; i < count; i++) {
      const part = piece.parts[Math.floor(i * piece.parts.length / count)];
      const offset = rotateVector(rotation, { x: part.offset[0], y: part.offset[1], z: part.offset[2] });
      const brickPosition = { x: position.x + offset.x, y: position.y + offset.y, z: position.z + offset.z };
      const spread = Math.min(3, piece.impactSpeed * 0.2) / Math.max(0.2, Math.hypot(offset.x, offset.z));
      // Rigid-body velocity at the brick: v + ω × r.
      const velocity = {
        x: linvel.x + angvel.y * offset.z - angvel.z * offset.y + offset.x * spread,
        y: linvel.y + angvel.z * offset.x - angvel.x * offset.z,
        z: linvel.z + angvel.x * offset.y - angvel.y * offset.x + offset.z * spread,
      };
      const created = this.spawnBody(brickPosition, [{ ...part, offset: [0, 0, 0] }], velocity, angvel, false, piece.islandSource);
      created.body.setRotation(rotation, true);
    }
  }
}

export function rotateVector(q: { x: number; y: number; z: number; w: number }, v: Vector): Vector {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}
