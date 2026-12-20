import RAPIER from "@dimforge/rapier3d-compat";
import {
  SENTRY,
  advanceSentry,
  createSentryRuntime,
  isSentryVariant,
  type SentryResult,
  type SentryShot,
  type SentrySnapshot,
  type SentryTarget,
  type SentryVariant,
  type SentryVector,
} from "../../shared/sentry.js";
import {
  transitionPortableDeployable,
  type PortableDeployableState,
} from "../../shared/portableDeployables.js";
import { PHYSICS_ASSET_TUNING } from "../../shared/physicsAssetTuning.js";
import { RANGE_PERIMETER } from "../../shared/structures.js";
import type { RuntimeMapDefinition } from "../../shared/runtimeMap.js";
import { GRAB_REACH } from "../../shared/protocol.js";
import {
  ENEMY_PROJECTILE_GROUP,
  PLAYER_GROUP,
  PROJECTILE_GROUP,
  SENTRY_PROJECTILE_GROUP,
  TARGET_GROUP,
  isCosmeticGroup,
} from "./physicsGroups.js";

type Aabb = { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
type SpatialEntry = {
  collider: RAPIER.Collider;
  bounds?: Aabb;
  position: SentryVector;
  rotation: RAPIER.Rotation;
};
type SupportSample = { point: SentryVector; collider: RAPIER.Collider };
type SupportCheck = { reason?: string; handles: Set<number>; samples: SupportSample[] };
type PlacementCheck = { reason?: string; support?: SupportCheck };

type Sentry = {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  portable: PortableDeployableState;
  runtime: ReturnType<typeof createSentryRuntime>;
  runtimeVariant: SentryVariant;
  groundPoint: SentryVector;
  supportSamples: SupportSample[];
  needsPlacement: boolean;
  replicated: boolean;
};

type RayHit = {
  collider: RAPIER.Collider;
  distance: number;
  normal: SentryVector;
};

type RayOptions = {
  ignoreId?: string;
  actorId?: string;
  ignoreEyeActor?: boolean;
  excludeTargets?: boolean;
  excludeProjectiles?: boolean;
  fixedOnly?: boolean;
};

const TUNING = PHYSICS_ASSET_TUNING.sentry;
const QUERY_CELL_SIZE = 2;
const MAX_INDEXED_CELLS = 512;
const INDEX_PADDING = 1e-4;
const HALF_EXTENTS: SentryVector = {
  x: TUNING.halfExtents[0],
  y: TUNING.halfExtents[1],
  z: TUNING.halfExtents[2],
};
const PLAYER_MEMBERSHIP = PLAYER_GROUP >>> 16;
const DEFAULT_MEMBERSHIP = 0xffff;
const TARGET_MEMBERSHIP = TARGET_GROUP >>> 16;
const PROJECTILE_MEMBERSHIPS = new Set([
  PROJECTILE_GROUP >>> 16,
  ENEMY_PROJECTILE_GROUP >>> 16,
  SENTRY_PROJECTILE_GROUP >>> 16,
]);

function boundsForCollider(collider: RAPIER.Collider): Aabb | undefined {
  const type = collider.shapeType();
  let local: SentryVector;
  if (type === RAPIER.ShapeType.Cuboid) {
    const half = collider.halfExtents();
    if (!half) return undefined;
    local = half;
  } else if (type === RAPIER.ShapeType.Ball) {
    const radius = collider.radius();
    local = { x: radius, y: radius, z: radius };
  } else if (type === RAPIER.ShapeType.Capsule) {
    const radius = collider.radius();
    local = { x: radius, y: collider.halfHeight() + radius, z: radius };
  } else if (type === RAPIER.ShapeType.Cylinder || type === RAPIER.ShapeType.Cone) {
    local = { x: collider.radius(), y: collider.halfHeight(), z: collider.radius() };
  } else {
    return undefined;
  }

  const position = collider.translation();
  const rotation = collider.rotation();
  const { x, y, z, w } = rotation;
  const extentX = Math.abs(1 - 2 * (y * y + z * z)) * local.x +
    Math.abs(2 * (x * y - z * w)) * local.y +
    Math.abs(2 * (x * z + y * w)) * local.z;
  const extentY = Math.abs(2 * (x * y + z * w)) * local.x +
    Math.abs(1 - 2 * (x * x + z * z)) * local.y +
    Math.abs(2 * (y * z - x * w)) * local.z;
  const extentZ = Math.abs(2 * (x * z - y * w)) * local.x +
    Math.abs(2 * (y * z + x * w)) * local.y +
    Math.abs(1 - 2 * (x * x + y * y)) * local.z;
  return {
    minX: position.x - extentX - INDEX_PADDING,
    maxX: position.x + extentX + INDEX_PADDING,
    minY: position.y - extentY - INDEX_PADDING,
    maxY: position.y + extentY + INDEX_PADDING,
    minZ: position.z - extentZ - INDEX_PADDING,
    maxZ: position.z + extentZ + INDEX_PADDING,
  };
}

function spatialKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function cellRange(bounds: Aabb): { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number } {
  return {
    minX: Math.floor(bounds.minX / QUERY_CELL_SIZE),
    maxX: Math.floor(bounds.maxX / QUERY_CELL_SIZE),
    minY: Math.floor(bounds.minY / QUERY_CELL_SIZE),
    maxY: Math.floor(bounds.maxY / QUERY_CELL_SIZE),
    minZ: Math.floor(bounds.minZ / QUERY_CELL_SIZE),
    maxZ: Math.floor(bounds.maxZ / QUERY_CELL_SIZE),
  };
}

function rotationChanged(a: RAPIER.Rotation, b: RAPIER.Rotation): boolean {
  return a.x !== b.x || a.y !== b.y || a.z !== b.z || a.w !== b.w;
}

function positionChanged(a: SentryVector, b: SentryVector): boolean {
  return a.x !== b.x || a.y !== b.y || a.z !== b.z;
}

function isFiniteVector(value: SentryVector): boolean {
  return Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z);
}

function distance(a: SentryVector, b: SentryVector): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function bodyRotation(yaw: number): RAPIER.Rotation {
  const half = -yaw / 2;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}

function isTargetCollider(collider: RAPIER.Collider): boolean {
  return (collider.collisionGroups() >>> 16) === TARGET_MEMBERSHIP;
}

function isProjectileCollider(collider: RAPIER.Collider): boolean {
  return PROJECTILE_MEMBERSHIPS.has(collider.collisionGroups() >>> 16);
}

function innerArenaBounds(): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const left = RANGE_PERIMETER.find((box) => box.id === "arena-wall-left");
  const right = RANGE_PERIMETER.find((box) => box.id === "arena-wall-right");
  const back = RANGE_PERIMETER.find((box) => box.id === "arena-wall-back");
  const front = RANGE_PERIMETER.find((box) => box.id === "arena-wall-front");
  if (!left || !right || !back || !front) throw new Error("Arena boundary colliders are missing");
  return {
    minX: left.position[0] + left.size[0] / 2,
    maxX: right.position[0] - right.size[0] / 2,
    minZ: back.position[2] + back.size[2] / 2,
    maxZ: front.position[2] - front.size[2] / 2,
  };
}

const ARENA = innerArenaBounds();

/** Owns sentry bodies and queries; the enclosing simulation remains the sole world-step owner. */
export class SentryPhysics {
  get size(): number { return this.sentries.size; }
  private readonly sentries = new Map<string, Sentry>();
  private fixedEntries = new Map<number, SpatialEntry>();
  private movingEntries = new Map<number, SpatialEntry>();
  private readonly fixedGrid = new Map<string, Set<number>>();
  private readonly movingGrid = new Map<string, Set<number>>();
  private fixedAlways: number[] = [];
  private movingAlways: number[] = [];
  private queryIndexReady = false;
  private nextId = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly isColliderEnabled: (handle: number) => boolean = () => true,
    private readonly isActorCollider: (actorId: string, colliderHandle: number) => boolean = () => false,
    private readonly activeBounds?: () => RuntimeMapDefinition["bounds"] | undefined,
  ) {}

  private refreshSpatialIndex(): void {
    const fixed = new Map<number, SpatialEntry>();
    const moving = new Map<number, SpatialEntry>();
    let fixedChanged = !this.queryIndexReady;
    this.world.forEachCollider((collider) => {
      const handle = collider.handle;
      const parent = collider.parent();
      const isFixed = !parent || parent.bodyType() === RAPIER.RigidBodyType.Fixed;
      if (isFixed) {
        const previous = this.fixedEntries.get(handle);
        const position = collider.translation();
        const rotation = collider.rotation();
        if (
          previous &&
          !positionChanged(previous.position, position) &&
          !rotationChanged(previous.rotation, rotation)
        ) {
          fixed.set(handle, previous);
        } else {
          fixedChanged = true;
          fixed.set(handle, {
            collider,
            position: { x: position.x, y: position.y, z: position.z },
            rotation: { x: rotation.x, y: rotation.y, z: rotation.z, w: rotation.w },
            bounds: boundsForCollider(collider),
          });
        }
      } else {
        moving.set(handle, {
          collider,
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0, w: 1 },
          bounds: boundsForCollider(collider),
        });
      }
    });
    if (fixed.size !== this.fixedEntries.size) fixedChanged = true;
    if (fixedChanged) {
      this.fixedGrid.clear();
      this.fixedAlways = this.indexEntries(fixed, this.fixedGrid);
    }
    this.movingGrid.clear();
    this.movingAlways = this.indexEntries(moving, this.movingGrid);
    this.fixedEntries = fixed;
    this.movingEntries = moving;
    this.queryIndexReady = true;
  }

  private indexEntries(entries: ReadonlyMap<number, SpatialEntry>, grid: Map<string, Set<number>>): number[] {
    const always: number[] = [];
    for (const [handle, entry] of entries) {
      if (!entry.bounds) {
        always.push(handle);
        continue;
      }
      const range = cellRange(entry.bounds);
      const cellCount = (range.maxX - range.minX + 1) *
        (range.maxY - range.minY + 1) *
        (range.maxZ - range.minZ + 1);
      if (cellCount > MAX_INDEXED_CELLS) {
        always.push(handle);
        continue;
      }
      for (let x = range.minX; x <= range.maxX; x += 1) {
        for (let y = range.minY; y <= range.maxY; y += 1) {
          for (let z = range.minZ; z <= range.maxZ; z += 1) {
            const key = spatialKey(x, y, z);
            let cell = grid.get(key);
            if (!cell) {
              cell = new Set<number>();
              grid.set(key, cell);
            }
            cell.add(handle);
          }
        }
      }
    }
    return always;
  }

  private rayCandidates(origin: SentryVector, direction: SentryVector, reach: number): Set<number> {
    const candidates = new Set<number>([...this.fixedAlways, ...this.movingAlways]);
    let x = Math.floor(origin.x / QUERY_CELL_SIZE);
    let y = Math.floor(origin.y / QUERY_CELL_SIZE);
    let z = Math.floor(origin.z / QUERY_CELL_SIZE);
    const stepX = Math.sign(direction.x);
    const stepY = Math.sign(direction.y);
    const stepZ = Math.sign(direction.z);
    const deltaX = stepX === 0 ? Infinity : QUERY_CELL_SIZE / Math.abs(direction.x);
    const deltaY = stepY === 0 ? Infinity : QUERY_CELL_SIZE / Math.abs(direction.y);
    const deltaZ = stepZ === 0 ? Infinity : QUERY_CELL_SIZE / Math.abs(direction.z);
    let maxX = stepX === 0 ? Infinity :
      ((x + (stepX > 0 ? 1 : 0)) * QUERY_CELL_SIZE - origin.x) / direction.x;
    let maxY = stepY === 0 ? Infinity :
      ((y + (stepY > 0 ? 1 : 0)) * QUERY_CELL_SIZE - origin.y) / direction.y;
    let maxZ = stepZ === 0 ? Infinity :
      ((z + (stepZ > 0 ? 1 : 0)) * QUERY_CELL_SIZE - origin.z) / direction.z;
    let travelled = 0;
    while (travelled <= reach) {
      this.addCellCandidates(this.fixedGrid, spatialKey(x, y, z), candidates);
      this.addCellCandidates(this.movingGrid, spatialKey(x, y, z), candidates);
      const next = Math.min(maxX, maxY, maxZ);
      if (next > reach || !Number.isFinite(next)) break;
      travelled = next;
      if (maxX <= next + 1e-10) {
        x += stepX;
        maxX += deltaX;
      }
      if (maxY <= next + 1e-10) {
        y += stepY;
        maxY += deltaY;
      }
      if (maxZ <= next + 1e-10) {
        z += stepZ;
        maxZ += deltaZ;
      }
    }
    return candidates;
  }

  private aabbCandidates(bounds: Aabb): Set<number> {
    const candidates = new Set<number>([...this.fixedAlways, ...this.movingAlways]);
    const range = cellRange(bounds);
    const cellCount = (range.maxX - range.minX + 1) *
      (range.maxY - range.minY + 1) *
      (range.maxZ - range.minZ + 1);
    if (cellCount > MAX_INDEXED_CELLS) {
      for (const handle of this.fixedEntries.keys()) candidates.add(handle);
      for (const handle of this.movingEntries.keys()) candidates.add(handle);
      return candidates;
    }
    for (let x = range.minX; x <= range.maxX; x += 1) {
      for (let y = range.minY; y <= range.maxY; y += 1) {
        for (let z = range.minZ; z <= range.maxZ; z += 1) {
          const key = spatialKey(x, y, z);
          this.addCellCandidates(this.fixedGrid, key, candidates);
          this.addCellCandidates(this.movingGrid, key, candidates);
        }
      }
    }
    return candidates;
  }

  private addCellCandidates(grid: Map<string, Set<number>>, key: string, candidates: Set<number>): void {
    const cell = grid.get(key);
    if (!cell) return;
    for (const handle of cell) candidates.add(handle);
  }

  snapshots(): SentrySnapshot[] {
    return [...this.sentries.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, sentry]) => {
        const position = sentry.body.translation();
        const rotation = sentry.body.rotation();
        return {
          id,
          variant: sentry.runtimeVariant,
          ownerId: sentry.portable.ownerId,
          holder: sentry.portable.holderId ?? "",
          x: position.x,
          y: position.y,
          z: position.z,
          qx: rotation.x,
          qy: rotation.y,
          qz: rotation.z,
          qw: rotation.w,
          aimYaw: sentry.runtime.aimYaw,
          aimPitch: sentry.runtime.aimPitch,
          health: sentry.runtime.health,
          rounds: sentry.runtime.rounds,
          age: sentry.runtime.age,
          state: this.snapshotState(sentry),
        };
      });
  }

  validatePlacement(
    eye: SentryVector,
    point: SentryVector,
    yaw: number,
    ignoreId?: string,
    actorId?: string,
    halfExtents = HALF_EXTENTS,
  ): string | undefined {
    this.refreshSpatialIndex();
    return this.checkPlacement(eye, point, yaw, ignoreId, actorId, halfExtents).reason;
  }

  private checkPlacement(
    eye: SentryVector,
    point: SentryVector,
    yaw: number,
    ignoreId?: string,
    actorId?: string,
    halfExtents = HALF_EXTENTS,
    fixedSightOnly = false,
  ): PlacementCheck {
    if (!isFiniteVector(eye) || !isFiniteVector(point) || !Number.isFinite(yaw)) {
      return { reason: "invalid-position" };
    }
    const bounds = this.activeBounds?.() ?? ARENA;
    if (
      point.x - halfExtents.x < bounds.minX ||
      point.x + halfExtents.x > bounds.maxX ||
      point.z - halfExtents.z < bounds.minZ ||
      point.z + halfExtents.z > bounds.maxZ
    ) return { reason: "out-of-bounds" };
    if (distance(eye, point) > SENTRY.placementReach) return { reason: "out-of-range" };
    if (!this.visibleCurrent(eye, point, ignoreId, actorId, fixedSightOnly)) return { reason: "blocked" };

    const support = this.findSupport(point, yaw, ignoreId, halfExtents);
    if (support.reason) return { reason: support.reason };
    if (this.overlapsPlacement(point, yaw, ignoreId, support.handles, halfExtents)) return { reason: "overlap" };
    return { support };
  }

  findPlacement(
    eye: SentryVector,
    direction: SentryVector,
    yaw: number,
    ignoreId?: string,
    actorId?: string,
    halfExtents = HALF_EXTENTS,
  ): { point: SentryVector; reason?: string } {
    this.refreshSpatialIndex();
    if (!isFiniteVector(eye) || !isFiniteVector(direction) || !Number.isFinite(yaw)) {
      return { point: { x: 0, y: 0, z: 0 }, reason: "invalid-position" };
    }
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (length < 1e-6) return { point: { ...eye }, reason: "invalid-direction" };
    const normalized = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
    const carriedId = ignoreId ?? this.nearestHeldSentry(eye);
    const rayOptions: RayOptions = {
      ignoreId: carriedId,
      actorId,
      ignoreEyeActor: actorId === undefined,
      excludeProjectiles: true,
    };
    const hit = this.firstRayHit(eye, normalized, SENTRY.placementReach, rayOptions);
    if (hit) {
      const point = {
        x: eye.x + normalized.x * hit.distance,
        y: eye.y + normalized.y * hit.distance,
        z: eye.z + normalized.z * hit.distance,
      };
      return { point, reason: this.checkPlacement(eye, point, yaw, carriedId, actorId, halfExtents).reason };
    }

    const horizontalLength = Math.hypot(normalized.x, normalized.z);
    const horizontal = horizontalLength > 1e-6
      ? { x: normalized.x / horizontalLength, z: normalized.z / horizontalLength }
      : { x: Math.sin(yaw), z: -Math.cos(yaw) };
    const probeDistance = Math.min(SENTRY.holdDistance, SENTRY.placementReach);
    const probeOrigin = {
      x: eye.x + horizontal.x * probeDistance,
      y: eye.y,
      z: eye.z + horizontal.z * probeDistance,
    };
    const point = this.placementSurfaceBelow(probeOrigin, rayOptions);
    if (!point) {
      const point = {
        x: probeOrigin.x,
        y: eye.y - SENTRY.placementReach,
        z: probeOrigin.z,
      };
      return { point, reason: "no-surface" };
    }
    return { point, reason: this.checkPlacement(eye, point, yaw, carriedId, actorId, halfExtents).reason };
  }

  findOpenPlacementAhead(
    eye: SentryVector,
    yaw: number,
    actorId: string,
    halfExtents: SentryVector,
    clearance: number,
    occupied: (point: SentryVector) => boolean,
  ): SentryVector | undefined {
    this.refreshSpatialIndex();
    const headings = [0, -1, 1, -2, 2].map(offset => yaw + offset * Math.PI / 6);
    for (let radius = clearance; radius <= SENTRY.placementReach; radius += halfExtents.x / 2) {
      for (const heading of headings) {
        const probe = { x: eye.x + Math.sin(heading) * radius, y: eye.y, z: eye.z - Math.cos(heading) * radius };
        const point = this.placementSurfaceBelow(probe, { actorId, excludeProjectiles: true });
        // Nearby props block overlap and support, but only fixed cover blocks sight for Spawn ahead.
        if (point && !occupied(point) && !this.checkPlacement(eye, point, 0, undefined, actorId, halfExtents, true).reason) return point;
      }
    }
  }

  private placementSurfaceBelow(origin: SentryVector, options: RayOptions): SentryVector | undefined {
    const hit = this.firstRayHit(origin, { x: 0, y: -1, z: 0 }, SENTRY.placementReach, options);
    if (hit) return { ...origin, y: origin.y - hit.distance };
  }

  place(
    actorId: string,
    variant: SentryVariant,
    eye: SentryVector,
    point: SentryVector,
    yaw: number,
    id?: string,
  ): SentryResult {
    if (!actorId || !isSentryVariant(variant)) return { ok: false, reason: "invalid-request" };
    this.refreshSpatialIndex();
    const placement = this.checkPlacement(eye, point, yaw, id, actorId);
    if (placement.reason) return { ok: false, reason: placement.reason, ...(id ? { id } : {}) };
    const supportSamples = placement.support!.samples;

    if (id) {
      const sentry = this.sentries.get(id);
      if (!sentry) return { ok: false, reason: "not-found", id };
      if (sentry.replicated) return { ok: false, reason: "replicated", id };
      if (sentry.portable.holderId !== actorId || sentry.runtime.enabled) {
        return { ok: false, reason: "not-held", id };
      }
      if (sentry.runtimeVariant !== variant) return { ok: false, reason: "variant-mismatch", id };
      if (sentry.runtime.age >= SENTRY.lifetime) return { ok: false, reason: "expired", id };
      const dropped = transitionPortableDeployable(sentry.portable, { type: "drop", actorId });
      const placed = dropped && transitionPortableDeployable(dropped, { type: "place" });
      if (!placed) return { ok: false, reason: "invalid-lifecycle", id };
      const active = sentry.runtime.rounds > 0
        ? transitionPortableDeployable(placed, { type: "activate", actorId })
        : undefined;
      if (sentry.runtime.rounds > 0 && !active) return { ok: false, reason: "invalid-lifecycle", id };
      this.anchor(sentry, point, yaw, supportSamples);
      sentry.portable = active ?? placed;
      sentry.needsPlacement = false;
      sentry.runtime.enabled = Boolean(active);
      sentry.runtime.arming = active ? SENTRY.activationDelay : 0;
      Object.assign(sentry.runtime, { baseYaw: yaw, aimYaw: 0, aimPitch: 0,
        targetId: undefined, scanCountdown: 0, alignedFor: undefined });
      return { ok: true, reason: "ok", id };
    }

    if ([...this.sentries.values()].some((sentry) => sentry.portable.ownerId === actorId)) {
      return { ok: false, reason: "owner-limit" };
    }
    const sentryId = this.nextSentryId();
    const initial: PortableDeployableState = {
      id: sentryId,
      kind: "sentry-gun",
      ownerId: actorId,
      placementMode: "anchored",
      lifecycle: "in-flight",
    };
    const placed = transitionPortableDeployable(initial, { type: "place" });
    const active = placed && transitionPortableDeployable(placed, { type: "activate", actorId });
    if (!active) return { ok: false, reason: "invalid-lifecycle" };

    const rotation = bodyRotation(yaw);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(point.x, point.y + HALF_EXTENTS.y, point.z)
        .setRotation(rotation),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(HALF_EXTENTS.x, HALF_EXTENTS.y, HALF_EXTENTS.z)
        .setMass(TUNING.mass)
        .setFriction(TUNING.friction)
        .setRestitution(TUNING.restitution)
        .setCollisionGroups(0xffffffff),
      body,
    );
    const sentry: Sentry = {
      body,
      collider,
      portable: active,
      runtime: createSentryRuntime(variant, yaw),
      runtimeVariant: variant,
      groundPoint: { ...point },
      supportSamples,
      needsPlacement: false,
      replicated: false,
    };
    this.sentries.set(sentryId, sentry);
    return { ok: true, reason: "ok", id: sentryId };
  }

  toggle(id: string, actorId: string, eye: SentryVector): SentryResult {
    this.refreshSpatialIndex();
    const sentry = this.sentries.get(id);
    if (!sentry) return { ok: false, reason: "not-found", id };
    if (sentry.replicated) return { ok: false, reason: "replicated", id };
    if (sentry.portable.ownerId !== actorId) return { ok: false, reason: "not-owner", id };
    if (!this.withinInteraction(id, sentry, eye, actorId)) return { ok: false, reason: "blocked-or-out-of-range", id };
    if (sentry.portable.holderId) return { ok: false, reason: "held", id };

    this.refreshSupport(id, sentry);
    if (sentry.runtime.enabled) {
      const inactive = transitionPortableDeployable(sentry.portable, { type: "deactivate", actorId });
      if (!inactive) return { ok: false, reason: "invalid-lifecycle", id };
      sentry.portable = inactive;
      sentry.runtime.enabled = false;
      return { ok: true, reason: "ok", id };
    }
    if (sentry.needsPlacement) return { ok: false, reason: "needs-placement", id };
    if (sentry.runtime.rounds <= 0) return { ok: false, reason: "empty", id };
    if (sentry.runtime.age >= SENTRY.lifetime) return { ok: false, reason: "expired", id };
    if (!this.hasSupport(sentry)) {
      return { ok: false, reason: "unsupported", id };
    }
    const active = transitionPortableDeployable(sentry.portable, { type: "activate", actorId });
    if (!active) return { ok: false, reason: "invalid-lifecycle", id };
    sentry.portable = active;
    sentry.runtime.enabled = true;
    sentry.runtime.arming = SENTRY.activationDelay;
    return { ok: true, reason: "ok", id };
  }

  grab(id: string, actorId: string, eye: SentryVector): SentryResult {
    this.refreshSpatialIndex();
    const sentry = this.sentries.get(id);
    if (!sentry) return { ok: false, reason: "not-found", id };
    if (sentry.replicated) return { ok: false, reason: "replicated", id };
    if (!actorId || this.heldBy(actorId)) return { ok: false, reason: "hands-occupied", id };
    this.refreshSupport(id, sentry);
    if (!this.withinInteraction(id, sentry, eye, actorId)) return { ok: false, reason: "blocked-or-out-of-range", id };
    if (sentry.runtime.enabled || sentry.portable.lifecycle === "active") {
      if (sentry.portable.ownerId !== actorId) return { ok: false, reason: "active", id };
      const inactive = transitionPortableDeployable(sentry.portable, { type: "deactivate", actorId });
      if (!inactive) return { ok: false, reason: "invalid-lifecycle", id };
      sentry.portable = inactive;
      sentry.runtime.enabled = false;
      sentry.runtime.arming = 0;
    }
    const held = transitionPortableDeployable(sentry.portable, { type: "pick-up", actorId });
    if (!held) return { ok: false, reason: "invalid-lifecycle", id };
    sentry.portable = held;
    sentry.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    sentry.body.setGravityScale(0, true);
    sentry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    sentry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    sentry.needsPlacement = true;
    return { ok: true, reason: "ok", id };
  }

  heldBy(actorId: string): string | undefined {
    for (const [id, sentry] of this.sentries) {
      if (sentry.portable.holderId === actorId) return id;
    }
    return undefined;
  }

  release(actorId: string): boolean {
    const id = this.heldBy(actorId);
    const sentry = id ? this.sentries.get(id) : undefined;
    if (!sentry || sentry.replicated) return false;
    const dropped = transitionPortableDeployable(sentry.portable, { type: "drop", actorId });
    const placed = dropped && transitionPortableDeployable(dropped, { type: "place" });
    if (!placed) return false;
    sentry.portable = placed;
    sentry.runtime.enabled = false;
    sentry.runtime.arming = 0;
    sentry.needsPlacement = true;
    const velocity = sentry.body.linvel();
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    if (speed > SENTRY.holdSpeed) {
      const scale = SENTRY.holdSpeed / speed;
      sentry.body.setLinvel({ x: velocity.x * scale, y: velocity.y * scale, z: velocity.z * scale }, true);
    }
    sentry.body.setGravityScale(1, true);
    sentry.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    return true;
  }

  moveHeld(actorId: string, eye: SentryVector, direction: SentryVector): void {
    const id = this.heldBy(actorId);
    const sentry = id ? this.sentries.get(id) : undefined;
    if (!sentry || sentry.replicated || !isFiniteVector(eye) || !isFiniteVector(direction)) return;
    const position = sentry.body.translation();
    const current = { x: position.x, y: position.y, z: position.z };
    if (distance(current, eye) > SENTRY.holdReach) {
      this.release(actorId);
      return;
    }
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (length < 1e-6) return;
    const target = {
      x: eye.x + direction.x / length * SENTRY.holdDistance,
      y: eye.y + direction.y / length * SENTRY.holdDistance,
      z: eye.z + direction.z / length * SENTRY.holdDistance,
    };
    const difference = {
      x: target.x - current.x,
      y: target.y - current.y,
      z: target.z - current.z,
    };
    const deltaLength = Math.hypot(difference.x, difference.y, difference.z);
    const scale = deltaLength > 0
      ? Math.min(SENTRY.holdSpeed / deltaLength, SENTRY.holdSpeed)
      : 0;
    sentry.body.setLinvel({
      x: difference.x * scale,
      y: difference.y * scale,
      z: difference.z * scale,
    }, true);
    sentry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  step(dt: number, targets: readonly SentryTarget[], fire: (shot: SentryShot) => boolean,
    depleted: (point: SentryVector) => void = () => {},
    canTarget: (ownerId: string, targetId: string) => boolean = () => true): void {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError("Invalid sentry timestep");
    if (!this.sentries.size) return;
    this.refreshSpatialIndex();
    for (const [id, sentry] of [...this.sentries]) {
      if (sentry.replicated) continue;
      if (!sentry.portable.holderId && !sentry.needsPlacement) this.refreshSupport(id, sentry);
      const position = sentry.body.translation();
      const origin = {
        x: position.x,
        y: position.y - HALF_EXTENTS.y + TUNING.muzzleHeight,
        z: position.z,
      };
      advanceSentry(
        sentry.runtime,
        sentry.runtimeVariant,
        dt,
        origin,
        targets.filter((target) => canTarget(sentry.portable.ownerId, target.id)),
        (target) => this.visibleCurrent(origin, target, id, target.id),
        (direction) => fire({
          id,
          ownerId: sentry.portable.ownerId,
          variant: sentry.runtimeVariant,
          origin,
          direction,
          damage: SENTRY.variants[sentry.runtimeVariant].damage,
          range: SENTRY.variants[sentry.runtimeVariant].range,
          impulse: SENTRY.variants[sentry.runtimeVariant].impulse,
        }),
      );
      if (sentry.runtime.rounds <= 0) {
        this.remove(id);
        depleted(position);
        continue;
      }
      if (sentry.runtime.age >= SENTRY.lifetime) this.remove(id);
    }
  }

  visible(origin: SentryVector, point: SentryVector, ignoreId?: string): boolean {
    this.refreshSpatialIndex();
    return this.visibleCurrent(origin, point, ignoreId);
  }

  private visibleCurrent(
    origin: SentryVector,
    point: SentryVector,
    ignoreId?: string,
    actorId?: string,
    fixedOnly = false,
  ): boolean {
    if (!isFiniteVector(origin) || !isFiniteVector(point)) return false;
    const length = distance(origin, point);
    if (length < 1e-6) return true;
    const direction = {
      x: (point.x - origin.x) / length,
      y: (point.y - origin.y) / length,
      z: (point.z - origin.z) / length,
    };
    const hit = this.firstRayHit(origin, direction, length, {
      ignoreId,
      actorId,
      ignoreEyeActor: actorId === undefined,
      excludeTargets: true,
      excludeProjectiles: true,
      fixedOnly,
    });
    return !hit || hit.distance >= length - 0.02;
  }

  cast(
    origin: SentryVector,
    direction: SentryVector,
    reach: number,
    ignoreId?: string,
  ): { id: string; distance: number } | undefined {
    if (!isFiniteVector(origin) || !isFiniteVector(direction) || !Number.isFinite(reach) || reach < 0) {
      return undefined;
    }
    if (!this.sentries.size) return;
    this.refreshSpatialIndex();
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (length < 1e-6 || reach <= 0) return undefined;
    const normalized = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
    const hit = this.firstRayHit(origin, normalized, reach, {
      ignoreId,
      ignoreEyeActor: true,
      excludeProjectiles: true,
    });
    if (!hit) return undefined;
    const id = this.sentryIdForCollider(hit.collider.handle);
    return id ? { id, distance: hit.distance } : undefined;
  }

  castToolRay(actorId: string, eye: SentryVector, direction: SentryVector, reach: number) {
    this.refreshSpatialIndex();
    const hit = this.firstRayHit(eye, direction, reach, { actorId, excludeProjectiles: true });
    if (!hit) return undefined;
    const handle = hit.collider.handle;
    return { handle, sentryId: this.sentryIdForCollider(handle), distance: hit.distance, normal: hit.normal };
  }

  repair(id: string, amount: number, canRepairOwner: (ownerId: string) => boolean): boolean {
    const sentry = this.sentries.get(id);
    if (!sentry || sentry.replicated || sentry.portable.holderId || !canRepairOwner(sentry.portable.ownerId) ||
      !Number.isInteger(amount) || amount <= 0 || sentry.runtime.health >= SENTRY.health) return false;
    sentry.runtime.health = Math.min(SENTRY.health, sentry.runtime.health + amount);
    return true;
  }

  damage(id: string, amount: number): void {
    const sentry = this.sentries.get(id);
    if (!sentry || sentry.replicated || !Number.isFinite(amount) || amount <= 0) return;
    sentry.runtime.health = Math.max(0, sentry.runtime.health - amount);
    if (sentry.runtime.health <= 0) this.remove(id);
  }

  hitCollider(handle: number, damage: number): boolean {
    const id = this.sentryIdForCollider(handle);
    if (!id) return false;
    this.damage(id, damage);
    return true;
  }

  colliderHandle(id: string): number | undefined {
    return this.sentries.get(id)?.collider.handle;
  }

  removeOwned(actorId: string): void {
    for (const [id, sentry] of this.sentries) {
      if (!sentry.replicated && sentry.portable.ownerId === actorId) this.remove(id);
    }
  }

  remove(id: string): void {
    const sentry = this.sentries.get(id);
    if (!sentry) return;
    this.sentries.delete(id);
    this.world.removeRigidBody(sentry.body);
  }

  clear(): void {
    for (const id of this.sentries.keys()) this.remove(id);
  }

  syncNetwork(snapshots: readonly SentrySnapshot[]): void {
    const incoming = new Map(
      snapshots.filter((snapshot) =>
        typeof snapshot.id === "string" && snapshot.id.length > 0 &&
        typeof snapshot.ownerId === "string" && snapshot.ownerId.length > 0 &&
        isSentryVariant(snapshot.variant) &&
        [snapshot.x, snapshot.y, snapshot.z, snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw,
          snapshot.aimYaw, snapshot.aimPitch, snapshot.health, snapshot.rounds, snapshot.age].every(Number.isFinite),
      ).map((snapshot) => [snapshot.id, snapshot]),
    );
    for (const [id, sentry] of [...this.sentries]) {
      if (sentry.replicated && !incoming.has(id)) this.remove(id);
    }
    for (const [id, snapshot] of incoming) {
      let sentry = this.sentries.get(id);
      if (sentry && !sentry.replicated) continue;
      const rotation = {
        x: snapshot.qx,
        y: snapshot.qy,
        z: snapshot.qz,
        w: snapshot.qw,
      };
      if (!sentry) {
        const body = this.world.createRigidBody(
          RAPIER.RigidBodyDesc.kinematicPositionBased()
            .setTranslation(snapshot.x, snapshot.y, snapshot.z)
            .setRotation(rotation),
        );
        const collider = this.world.createCollider(
          RAPIER.ColliderDesc.cuboid(HALF_EXTENTS.x, HALF_EXTENTS.y, HALF_EXTENTS.z)
            .setMass(TUNING.mass)
            .setFriction(TUNING.friction)
            .setRestitution(TUNING.restitution)
            .setCollisionGroups(0xffffffff),
          body,
        );
        sentry = {
          body,
          collider,
          portable: {
            id,
            kind: "sentry-gun",
            ownerId: snapshot.ownerId,
            holderId: snapshot.holder || undefined,
            placementMode: "anchored",
            lifecycle: snapshot.holder ? "held" : snapshot.state === "active" || snapshot.state === "arming" ? "active" : "placed",
          },
          runtime: createSentryRuntime(snapshot.variant),
          runtimeVariant: snapshot.variant,
          groundPoint: { x: snapshot.x, y: snapshot.y - HALF_EXTENTS.y, z: snapshot.z },
          supportSamples: [],
          needsPlacement: snapshot.state === "fallen",
          replicated: true,
        };
        this.sentries.set(id, sentry);
      } else {
        sentry.body.setTranslation({ x: snapshot.x, y: snapshot.y, z: snapshot.z }, true);
        sentry.body.setRotation(rotation, true);
        sentry.body.setNextKinematicTranslation({ x: snapshot.x, y: snapshot.y, z: snapshot.z });
        sentry.body.setNextKinematicRotation(rotation);
        sentry.portable = {
          ...sentry.portable,
          ownerId: snapshot.ownerId,
          holderId: snapshot.holder || undefined,
          lifecycle: snapshot.holder ? "held" : snapshot.state === "active" || snapshot.state === "arming" ? "active" : "placed",
        };
        sentry.runtimeVariant = snapshot.variant;
      }
      sentry.runtime.health = snapshot.health;
      sentry.runtime.rounds = snapshot.rounds;
      sentry.runtime.age = snapshot.age;
      sentry.runtime.aimYaw = snapshot.aimYaw;
      sentry.runtime.aimPitch = snapshot.aimPitch;
      sentry.runtime.enabled = snapshot.state === "active" || snapshot.state === "arming";
      sentry.runtime.arming = snapshot.state === "arming" ? SENTRY.activationDelay : 0;
      sentry.groundPoint = { x: snapshot.x, y: snapshot.y - HALF_EXTENTS.y, z: snapshot.z };
      sentry.needsPlacement = snapshot.state === "fallen";
    }
  }

  private nextSentryId(): string {
    let id: string;
    do {
      this.nextId += 1;
      id = `sentry-${this.nextId}`;
    } while (this.sentries.has(id));
    return id;
  }

  private snapshotState(sentry: Sentry): string {
    if (sentry.portable.holderId) return "held";
    if (sentry.needsPlacement) return "fallen";
    if (sentry.runtime.rounds <= 0) return "empty";
    if (sentry.runtime.enabled) return sentry.runtime.arming > 0 ? "arming" : "active";
    return "inactive";
  }

  private sentryIdForCollider(handle: number): string | undefined {
    for (const [id, sentry] of this.sentries) {
      if (sentry.collider.handle === handle) return id;
    }
    return undefined;
  }

  private nearestHeldSentry(eye: SentryVector): string | undefined {
    let selected: string | undefined;
    let closest: number = SENTRY.holdReach;
    for (const [id, sentry] of this.sentries) {
      if (!sentry.portable.holderId) continue;
      const position = sentry.body.translation();
      const current = distance(eye, position);
      if (current <= closest) {
        selected = id;
        closest = current;
      }
    }
    return selected;
  }

  private withinInteraction(id: string, sentry: Sentry, eye: SentryVector, actorId: string): boolean {
    if (!isFiniteVector(eye)) return false;
    const position = sentry.body.translation();
    const center = { x: position.x, y: position.y, z: position.z };
    return distance(eye, center) <= GRAB_REACH && this.visibleCurrent(eye, center, id, actorId);
  }

  private anchor(sentry: Sentry, point: SentryVector, yaw: number, supportSamples: SupportSample[]): void {
    sentry.body.setGravityScale(1, true);
    sentry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    sentry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    sentry.body.setTranslation({
      x: point.x,
      y: point.y + HALF_EXTENTS.y,
      z: point.z,
    }, true);
    sentry.body.setRotation(bodyRotation(yaw), true);
    sentry.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    sentry.groundPoint = { ...point };
    sentry.supportSamples = supportSamples;
  }

  private refreshSupport(id: string, sentry: Sentry): void {
    if (sentry.replicated || sentry.portable.holderId || sentry.needsPlacement) return;
    const translation = sentry.body.translation();
    sentry.groundPoint = {
      x: translation.x,
      y: translation.y - HALF_EXTENTS.y,
      z: translation.z,
    };
    if (this.hasSupport(sentry)) return;
    if (sentry.runtime.enabled) {
      const inactive = transitionPortableDeployable(sentry.portable, {
        type: "deactivate",
        actorId: sentry.portable.ownerId,
      });
      if (inactive) sentry.portable = inactive;
    }
    sentry.runtime.enabled = false;
    sentry.runtime.arming = 0;
    sentry.needsPlacement = true;
    sentry.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    sentry.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    sentry.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  private hasSupport(sentry: Sentry): boolean {
    if (sentry.supportSamples.length !== 5) return false;
    for (const sample of sentry.supportSamples) {
      const { collider, point } = sample;
      if (!this.colliderUsable(collider) || (collider.parent() &&
          collider.parent()!.bodyType() !== RAPIER.RigidBodyType.Fixed)) return false;
      const origin = { x: point.x, y: point.y + SENTRY.supportProbe, z: point.z };
      const hit = collider.castRayAndGetNormal(
        new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 }),
        SENTRY.supportProbe * 2 + SENTRY.supportTolerance,
        true,
      );
      if (!hit || hit.timeOfImpact < 0 || hit.normal.y < SENTRY.minimumSupportNormal) return false;
      if (Math.abs(origin.y - hit.timeOfImpact - point.y) > SENTRY.supportTolerance) return false;
    }
    return true;
  }

  private findSupport(point: SentryVector, yaw: number, ignoreId?: string, halfExtents = HALF_EXTENTS): SupportCheck {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const offsets = [
      { x: 0, z: 0 },
      { x: -halfExtents.x, z: -halfExtents.z },
      { x: -halfExtents.x, z: halfExtents.z },
      { x: halfExtents.x, z: -halfExtents.z },
      { x: halfExtents.x, z: halfExtents.z },
    ];
    const heights: number[] = [];
    const handles = new Set<number>();
    const samples: SupportSample[] = [];
    for (const offset of offsets) {
      const x = point.x + offset.x * cos - offset.z * sin;
      const z = point.z + offset.x * sin + offset.z * cos;
      const origin = { x, y: point.y + SENTRY.supportProbe, z };
      const hit = this.firstRayHit(
        origin,
        { x: 0, y: -1, z: 0 },
        SENTRY.supportProbe * 2 + SENTRY.supportTolerance,
        { excludeProjectiles: true, ignoreId },
      );
      if (!hit) return { reason: "unsupported", handles, samples };
      if (hit.normal.y < SENTRY.minimumSupportNormal) return { reason: "slope", handles, samples };
      const parent = hit.collider.parent();
      if (parent && parent.bodyType() !== RAPIER.RigidBodyType.Fixed) {
        return { reason: "moving-support", handles, samples };
      }
      const height = origin.y - hit.distance;
      if (Math.abs(height - point.y) > SENTRY.supportTolerance) {
        return { reason: "uneven-support", handles, samples };
      }
      heights.push(height);
      handles.add(hit.collider.handle);
      samples.push({ point: { x, y: point.y, z }, collider: hit.collider });
    }
    if (heights.some((height) => Math.abs(height - heights[0]) > SENTRY.supportTolerance)) {
      return { reason: "uneven-support", handles, samples };
    }
    return { handles, samples };
  }

  private overlapsPlacement(
    point: SentryVector,
    yaw: number,
    ignoreId: string | undefined,
    supportHandles: ReadonlySet<number>,
    halfExtents = HALF_EXTENTS,
  ): boolean {
    const rotation = bodyRotation(yaw);
    const center = { x: point.x, y: point.y + halfExtents.y, z: point.z };
    const shape = new RAPIER.Cuboid(halfExtents.x, halfExtents.y, halfExtents.z);
    const ignored = new Set(supportHandles);
    const ignoredSentry = ignoreId ? this.sentries.get(ignoreId)?.collider.handle : undefined;
    if (ignoredSentry !== undefined) ignored.add(ignoredSentry);
    const bounds = {
      minX: center.x - halfExtents.x,
      maxX: center.x + halfExtents.x,
      minY: center.y - halfExtents.y,
      maxY: center.y + halfExtents.y,
      minZ: center.z - halfExtents.z,
      maxZ: center.z + halfExtents.z,
    };
    let overlap = false;
    for (const handle of this.aabbCandidates(bounds)) {
      if (overlap || ignored.has(handle)) continue;
      const collider = this.spatialCollider(handle);
      if (!collider || !this.colliderUsable(collider)) continue;
      if (isCosmeticGroup(collider.collisionGroups()) || isProjectileCollider(collider)) continue;
      if (collider.intersectsShape(shape, center, rotation)) overlap = true;
    }
    return overlap;
  }

  private firstRayHit(
    origin: SentryVector,
    direction: SentryVector,
    reach: number,
    options: RayOptions = {},
  ): RayHit | undefined {
    if (reach <= 0) return undefined;
    const ray = new RAPIER.Ray(origin, direction);
    const ignoreEye = options.ignoreEyeActor ? this.eyeActorColliders(origin) : new Set<number>();
    const ignoredSentry = options.ignoreId ? this.sentries.get(options.ignoreId)?.collider.handle : undefined;
    const actorCollider = options.actorId
      ? (handle: number) => this.isActorCollider(options.actorId!, handle)
      : () => false;
    let closest: RayHit | undefined;
    for (const handle of this.rayCandidates(origin, direction, reach)) {
      if (ignoreEye.has(handle) || handle === ignoredSentry || actorCollider(handle)) continue;
      const collider = this.spatialCollider(handle);
      if (!collider || !this.colliderUsable(collider)) continue;
      const parent = collider.parent();
      if (options.fixedOnly && parent && parent.bodyType() !== RAPIER.RigidBodyType.Fixed) continue;
      const groups = collider.collisionGroups();
      if (isCosmeticGroup(groups)) continue;
      if (options.excludeTargets && isTargetCollider(collider)) continue;
      if (options.excludeProjectiles && isProjectileCollider(collider)) continue;
      const hit = collider.castRayAndGetNormal(ray, reach, true);
      if (!hit || hit.timeOfImpact < 0 || hit.timeOfImpact > reach) continue;
      if (!closest || hit.timeOfImpact < closest.distance) {
        closest = {
          collider,
          distance: hit.timeOfImpact,
          normal: { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z },
        };
      }
    }
    return closest;
  }

  private eyeActorColliders(eye: SentryVector): Set<number> {
    const result = new Set<number>();
    const nearby = this.aabbCandidates({
      minX: eye.x - INDEX_PADDING,
      maxX: eye.x + INDEX_PADDING,
      minY: eye.y - INDEX_PADDING,
      maxY: eye.y + INDEX_PADDING,
      minZ: eye.z - INDEX_PADDING,
      maxZ: eye.z + INDEX_PADDING,
    });
    for (const handle of nearby) {
      const collider = this.spatialCollider(handle);
      if (!collider || !this.colliderUsable(collider) || !collider.containsPoint(eye)) continue;
      const membership = collider.collisionGroups() >>> 16;
      const parent = collider.parent();
      if (
        membership === PLAYER_MEMBERSHIP ||
        (membership === DEFAULT_MEMBERSHIP && parent?.bodyType() !== RAPIER.RigidBodyType.Fixed)
      ) result.add(handle);
    }
    return result;
  }

  private spatialCollider(handle: number): RAPIER.Collider | undefined {
    return this.fixedEntries.get(handle)?.collider ?? this.movingEntries.get(handle)?.collider;
  }

  private colliderUsable(collider: RAPIER.Collider): boolean {
    return collider.isValid() && collider.isEnabled() &&
      (collider.parent()?.isEnabled() ?? true) &&
      this.isColliderEnabled(collider.handle);
  }
}
