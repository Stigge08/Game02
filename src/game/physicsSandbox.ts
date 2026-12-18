import RAPIER from "@dimforge/rapier3d-compat";
import type { Aabb } from "../../shared/arena.js";
import { mapTerrainHeightsForRapier, validateMapTerrain, type MapTerrainData } from "../../shared/mapTerrain.js";
import type { PhysicsSandboxPort } from "../application/ports/physics.js";
import {
  BOXES,
  DEFAULT_BOX_FRICTION,
  DEFAULT_BOX_MATERIAL,
  DEFAULT_BOX_RESTITUTION,
  GROUND_HALF_EXTENT,
  MAX_STRESS_BOXES,
  PHYSICS_GRAVITY,
  PHYSICS_TIMESTEP,
  STRESS_BOX_MASS,
  STRESS_BOX_SIZE,
} from "../../shared/physicsBoxes.js";
import {
  BARREL_RADIUS,
  BARREL_HEIGHT,
  type BarrelKind,
} from "../../shared/barrels.js";
import { PHYSICS_ASSET_TUNING as ASSET } from "../../shared/physicsAssetTuning.js";

export {
  DEFAULT_BOX_FRICTION,
  DEFAULT_BOX_MATERIAL,
  DEFAULT_BOX_RESTITUTION,
  MAX_STRESS_BOXES,
  PHYSICS_TIMESTEP,
  SANDBOX_BOX_SIZE,
  STRESS_BOX_SIZE,
} from "../../shared/physicsBoxes.js";

const MAX_STEPS_PER_FRAME = 5;

type BoxMaterial = { friction?: number; restitution?: number; barrel?: BarrelKind; radius?: number };
export type StressBoxKind = "box" | "barrel";
export type PhysicsSandboxOptions = Readonly<{ terrain?: MapTerrainData }>;

export class PhysicsSandbox implements PhysicsSandboxPort {
  private accumulator = 0;
  readonly bodies: RAPIER.RigidBody[];
  readonly staticColliders: RAPIER.Collider[] = [];
  readonly groundColliders: RAPIER.Collider[] = [];
  terrainCollider?: RAPIER.Collider;
  private readonly disabledColliders = new Set<number>();
  readonly boxSizes: number[];
  readonly boxIds: string[];
  readonly boxMaterials: string[];
  readonly boxKinds: StressBoxKind[];
  readonly boxBarrels: (BarrelKind | undefined)[];
  /** Explosive state is separate from shape: boxes can be explosive without becoming cylinders. */
  readonly boxExplosives: boolean[];
  readonly baseBoxCount: number;
  private stressCounter = 0;
  private stepTotalMs = 0;
  private stepMaxMs = 0;
  private stepCount = 0;

  get timestep(): number {
    return this.world.timestep;
  }

  get interpolationAlpha(): number {
    return this.accumulator / this.world.timestep;
  }

  constructor(
    readonly world: RAPIER.World,
    colliders: readonly Aabb[],
    boxes = BOXES,
    options: PhysicsSandboxOptions = {},
  ) {
    this.boxSizes = boxes.map((box) => box.size);
    this.boxIds = boxes.map((box) => box.id);
    this.boxMaterials = boxes.map((box) => box.materialId ?? DEFAULT_BOX_MATERIAL);
    this.boxKinds = boxes.map((box) => box.barrel ? "barrel" : "box");
    this.boxBarrels = boxes.map((box) => box.barrel);
    this.boxExplosives = boxes.map((box) => box.barrel === "explosive" || box.explosive === true);
    this.baseBoxCount = boxes.length;
    world.timestep = PHYSICS_TIMESTEP;
    this.setTerrain(options.terrain);
    for (const box of colliders) {
      const shape = box.oriented;
      const collider = shape
        ? RAPIER.ColliderDesc.cuboid(shape.sx / 2, shape.sy / 2, shape.sz / 2)
          .setTranslation(shape.x, shape.y, shape.z).setRotation({ x: shape.qx, y: shape.qy ?? 0, z: shape.qz, w: shape.qw })
        : RAPIER.ColliderDesc.cuboid(
          (box.maxX - box.minX) / 2,
          (box.maxY - box.minY) / 2,
          (box.maxZ - box.minZ) / 2,
        ).setTranslation(
          (box.minX + box.maxX) / 2,
          (box.minY + box.maxY) / 2,
          (box.minZ + box.maxZ) / 2,
        );
      this.staticColliders.push(world.createCollider(collider));
    }
    this.bodies = boxes.map(({ position, mass, size, friction, restitution, barrel, barrelRadius }) =>
      this.createBox(position, mass, size, { friction, restitution, barrel, radius: barrelRadius }),
    );
    boxes.forEach((box, index) => { if (box.initiallyDisabled) this.setBoxEnabled(index, false); });
  }

  /** Replaces the ground surface when the active runtime map changes. */
  setTerrain(terrainData?: MapTerrainData): void {
    if (this.terrainCollider) {
      this.world.removeCollider(this.terrainCollider, true);
      this.terrainCollider = undefined;
    }
    for (const collider of this.groundColliders.splice(0)) this.world.removeCollider(collider, true);

    if (terrainData) {
      const terrain = validateMapTerrain(terrainData);
      this.groundColliders.push(...createGroundOutsideTerrain(this.world, terrain));
      this.terrainCollider = this.world.createCollider(
        RAPIER.ColliderDesc.heightfield(
          terrain.resolutionZ - 1,
          terrain.resolutionX - 1,
          mapTerrainHeightsForRapier(terrain),
          { x: terrain.width, y: 1, z: terrain.depth },
        ).setTranslation(terrain.originX + terrain.width / 2, 0, terrain.originZ + terrain.depth / 2),
      );
      return;
    }
    this.groundColliders.push(this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(GROUND_HALF_EXTENT, 0.1, GROUND_HALF_EXTENT).setTranslation(0, -0.1, 0),
    ));
  }

  setStaticColliderEnabled(index: number, enabled: boolean): void {
    const collider = this.staticColliders[index];
    if (!collider) throw new RangeError(`Unknown static collider: ${index}`);
    collider.setEnabled(enabled);
    if (enabled) this.disabledColliders.delete(collider.handle);
    else this.disabledColliders.add(collider.handle);
  }

  /** Enables or disables an independently registered static collider and tracks it for queries. */
  setColliderEnabled(collider: RAPIER.Collider, enabled: boolean): void {
    collider.setEnabled(enabled);
    if (enabled) this.disabledColliders.delete(collider.handle);
    else this.disabledColliders.add(collider.handle);
  }

  isColliderEnabled(handle: number): boolean {
    return !this.disabledColliders.has(handle);
  }

  fixedSurfaceBelow(origin: RAPIER.Vector, distance: number): number | undefined {
    const hit = this.world.castRayAndGetNormal(
      new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 }), distance, false,
      RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined, undefined, undefined, collider => this.isColliderEnabled(collider.handle),
    );
    if (hit && hit.normal.y > 0) return origin.y - hit.timeOfImpact;
  }

  /** Removes a box from simulation and queries, e.g. a detonated explosive barrel, or restores it. */
  setBoxEnabled(index: number, enabled: boolean): void {
    const body = this.bodies[index];
    if (!body) throw new RangeError(`Unknown box: ${index}`);
    const collider = body.collider(0);
    body.setEnabled(enabled);
    collider.setEnabled(enabled);
    // Rapier keeps disabled colliders in scene queries until the next step; see isColliderEnabled.
    if (enabled) this.disabledColliders.delete(collider.handle);
    else this.disabledColliders.add(collider.handle);
  }

  /** Networked boxes are driven by server snapshots, so locally they only act as obstacles. */
  setNetworked(on: boolean): void {
    for (let i = 0; i < this.baseBoxCount; i += 1) {
      const body = this.bodies[i];
      body.setBodyType(on ? RAPIER.RigidBodyType.KinematicPositionBased : RAPIER.RigidBodyType.Dynamic, true);
      if (!on) {
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
  }

  get stressBoxCount(): number {
    return this.bodies.length - this.baseBoxCount;
  }

  addStressBox(position: { x: number; y: number; z: number }, kind: StressBoxKind = "box", barrelKind: BarrelKind = "wooden"): boolean {
    if (this.stressBoxCount >= MAX_STRESS_BOXES) return false;
    this.stressCounter += 1;
    const size = kind === "barrel" ? BARREL_HEIGHT : ASSET.stressBox.size;
    const materialId = barrelKind === "explosive"
      ? ASSET.barrels.materialId.explosive
      : kind === "barrel" ? ASSET.barrels.materialId.wooden : DEFAULT_BOX_MATERIAL;
    const mass = kind === "barrel" ? ASSET.barrels.mass : ASSET.stressBox.mass;
    this.bodies.push(this.createBox(position, mass, size, kind === "barrel"
      ? { barrel: barrelKind, friction: ASSET.barrels.friction, restitution: ASSET.barrels.restitution }
      : {}));
    this.boxSizes.push(size);
    this.boxIds.push(`physics-stress-${this.stressCounter}`);
    this.boxMaterials.push(materialId);
    this.boxKinds.push(kind);
    this.boxBarrels.push(kind === "barrel" ? barrelKind : undefined);
    this.boxExplosives.push(barrelKind === "explosive");
    return true;
  }

  /** Adds a server-driven barrel mirror as a kinematic cylinder. */
  addRuntimeBarrel(
    id: string,
    position: { x: number; y: number; z: number },
    kind: BarrelKind,
    radius: number,
    height: number,
  ): number {
    if (this.boxIds.includes(id)) throw new Error(`Duplicate physics box id: ${id}`);
    const body = this.createBox(position, ASSET.barrels.mass, height, {
      barrel: kind,
      radius,
      friction: ASSET.barrels.friction,
      restitution: ASSET.barrels.restitution,
    });
    body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    this.bodies.push(body);
    this.boxSizes.push(height);
    this.boxIds.push(id);
    this.boxMaterials.push(ASSET.barrels.materialId[kind]);
    this.boxKinds.push("barrel");
    this.boxBarrels.push(kind);
    this.boxExplosives.push(kind === "explosive");
    return this.bodies.length - 1;
  }

  /** Removes one appended runtime box and keeps every parallel box array aligned. */
  removeRuntimeBox(index: number): void {
    if (!Number.isInteger(index) || index < this.baseBoxCount || index >= this.bodies.length) {
      throw new RangeError(`Unknown runtime box: ${index}`);
    }
    this.disabledColliders.delete(this.bodies[index].collider(0).handle);
    this.world.removeRigidBody(this.bodies[index]);
    this.bodies.splice(index, 1);
    this.boxSizes.splice(index, 1);
    this.boxIds.splice(index, 1);
    this.boxMaterials.splice(index, 1);
    this.boxKinds.splice(index, 1);
    this.boxBarrels.splice(index, 1);
    this.boxExplosives.splice(index, 1);
  }

  /** Adds a fixed world collider for an offline blockout prop. */
  addStaticBoxCollider(position: { x: number; y: number; z: number }, size: { x: number; y: number; z: number }): RAPIER.Collider {
    return this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setTranslation(position.x, position.y, position.z),
    );
  }

  removeStaticBoxCollider(collider: RAPIER.Collider): void {
    this.disabledColliders.delete(collider.handle);
    this.world.removeCollider(collider, true);
  }

  removeStressBoxes(): number {
    const removed = this.stressBoxCount;
    for (const body of this.bodies.splice(this.baseBoxCount)) {
      this.world.removeRigidBody(body);
    }
    this.boxSizes.length = this.baseBoxCount;
    this.boxIds.length = this.baseBoxCount;
    this.boxMaterials.length = this.baseBoxCount;
    this.boxKinds.length = this.baseBoxCount;
    this.boxBarrels.length = this.baseBoxCount;
    this.boxExplosives.length = this.baseBoxCount;
    return removed;
  }

  takeStepStats(): { averageMs: number; maxMs: number; steps: number } {
    const stats = {
      averageMs: this.stepCount ? this.stepTotalMs / this.stepCount : 0,
      maxMs: this.stepMaxMs,
      steps: this.stepCount,
    };
    this.stepTotalMs = 0;
    this.stepMaxMs = 0;
    this.stepCount = 0;
    return stats;
  }

  private createBox(
    position: { x: number; y: number; z: number },
    mass: number,
    size: number,
    material: BoxMaterial = {},
  ): RAPIER.RigidBody {
    const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(
      position.x,
      position.y,
      position.z,
    );
    const body = this.world.createRigidBody(desc);
    this.world.createCollider(
      (material.barrel
        ? RAPIER.ColliderDesc.cylinder(size / 2, material.radius ?? BARREL_RADIUS)
        : RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2))
        .setMass(mass)
        .setFriction(material.friction ?? DEFAULT_BOX_FRICTION)
        .setRestitution(material.restitution ?? DEFAULT_BOX_RESTITUTION)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    return body;
  }

  step(
    delta: number,
    beforeStep?: () => void,
    afterStep?: () => void,
    events?: RAPIER.EventQueue,
    hooks?: RAPIER.PhysicsHooks,
  ): void {
    if (!Number.isFinite(delta) || delta < 0) {
      throw new RangeError("Physics delta must be non-negative and finite");
    }
    this.accumulator = Math.min(
      this.accumulator + delta,
      PHYSICS_TIMESTEP * MAX_STEPS_PER_FRAME,
    );
    while (this.accumulator >= PHYSICS_TIMESTEP) {
      beforeStep?.();
      const startedAt = performance.now();
      this.world.step(events, hooks);
      const elapsed = performance.now() - startedAt;
      this.stepTotalMs += elapsed;
      this.stepMaxMs = Math.max(this.stepMaxMs, elapsed);
      this.stepCount += 1;
      afterStep?.();
      this.accumulator -= PHYSICS_TIMESTEP;
    }
  }
}


/**
 * Keeps the legacy sandbox floor everywhere except the authored terrain footprint.
 * Four non-overlapping strips avoid a coplanar Y=0 collider beneath the heightfield.
 */
function createGroundOutsideTerrain(world: RAPIER.World, terrain: MapTerrainData): RAPIER.Collider[] {
  const min = -GROUND_HALF_EXTENT;
  const max = GROUND_HALF_EXTENT;
  const left = Math.max(min, Math.min(max, terrain.originX));
  const right = Math.max(min, Math.min(max, terrain.originX + terrain.width));
  const near = Math.max(min, Math.min(max, terrain.originZ));
  const far = Math.max(min, Math.min(max, terrain.originZ + terrain.depth));
  if (right <= left || far <= near) return [world.createCollider(
    RAPIER.ColliderDesc.cuboid(GROUND_HALF_EXTENT, 0.1, GROUND_HALF_EXTENT).setTranslation(0, -0.1, 0),
  )];
  const rectangles: Array<{ x: number; z: number; halfX: number; halfZ: number }> = [];
  if (left > min) rectangles.push({ x: (min + left) / 2, z: 0, halfX: (left - min) / 2, halfZ: GROUND_HALF_EXTENT });
  if (right < max) rectangles.push({ x: (right + max) / 2, z: 0, halfX: (max - right) / 2, halfZ: GROUND_HALF_EXTENT });
  if (near > min) rectangles.push({ x: (left + right) / 2, z: (min + near) / 2, halfX: (right - left) / 2, halfZ: (near - min) / 2 });
  if (far < max) rectangles.push({ x: (left + right) / 2, z: (far + max) / 2, halfX: (right - left) / 2, halfZ: (max - far) / 2 });
  return rectangles.map(({ x, z, halfX, halfZ }) => world.createCollider(
    RAPIER.ColliderDesc.cuboid(halfX, 0.1, halfZ).setTranslation(x, -0.1, z),
  ));
}

export async function createPhysicsSandbox(
  colliders: readonly Aabb[],
  boxes = BOXES,
  options: PhysicsSandboxOptions = {},
): Promise<PhysicsSandbox> {
  await RAPIER.init();
  return new PhysicsSandbox(
    new RAPIER.World({ x: 0, y: PHYSICS_GRAVITY, z: 0 }),
    colliders,
    boxes,
    options,
  );
}
