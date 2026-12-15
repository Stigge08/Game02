import RAPIER from "@dimforge/rapier3d-compat";
import { PLAYER_GROUP, PLAYER_QUERY_GROUP } from "./physicsGroups";
import type { PhysicsPlayerPort } from "../application/ports/physics.js";
import { HQ_STAIR_ASSIST } from "../../shared/baseDestruction.js";

type Position = { x: number; y: number; z: number };
// Flush floor spawns can stall cylinder sweeps; preserve the controller's contact gap.
const CHARACTER_OFFSET = 0.01;

export class PhysicsPlayer implements PhysicsPlayerPort {
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly collisionFilter?: (collider: RAPIER.Collider) => boolean;
  private height: number;
  private stairAssist = false;

  constructor(
    private readonly world: RAPIER.World,
    feet: Position,
    private readonly radius: number,
    height: number,
    isColliderEnabled?: (handle: number) => boolean,
    private readonly allowStairAssist?: (feet: Position) => boolean,
  ) {
    this.collisionFilter = isColliderEnabled && ((collider) => isColliderEnabled(collider.handle));
    this.height = height;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        feet.x,
        feet.y + height / 2 + CHARACTER_OFFSET,
        feet.z,
      ),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.cylinder(height / 2, radius).setCollisionGroups(PLAYER_GROUP),
      this.body,
    );
    this.controller = world.createCharacterController(CHARACTER_OFFSET);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(2);
  }

  canStand(height: number): boolean {
    if (height <= this.height) return true;
    const position = this.body.translation();
    const feetY = position.y - this.height / 2;
    const extraHeight = height - this.height;
    const margin = 0.001;
    let blocked = false;
    this.world.intersectionsWithShape(
      { x: position.x, y: feetY + this.height + extraHeight / 2, z: position.z },
      { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Cylinder(extraHeight / 2 - margin, this.radius - margin),
      () => {
        blocked = true;
        return false;
      },
      undefined,
      PLAYER_QUERY_GROUP,
      this.collider,
      this.body,
      this.collisionFilter,
    );
    return !blocked;
  }

  move(delta: Position, height: number): { feet: Position; grounded: boolean; hitCeiling: boolean } {
    let position = this.body.translation();
    if (height !== this.height) {
      const feetY = position.y - this.height / 2;
      this.height = height;
      this.collider.setShape(new RAPIER.Cylinder(height / 2, this.radius));
      position = { x: position.x, y: feetY + height / 2, z: position.z };
      this.body.setTranslation(position, true);
      this.world.propagateModifiedBodyPositionsToColliders();
    }

    const stairAssist = this.allowStairAssist?.({ ...position, y: position.y - height / 2 }) ?? false;
    if (stairAssist !== this.stairAssist) {
      this.stairAssist = stairAssist;
      if (stairAssist) {
        this.controller.enableAutostep(HQ_STAIR_ASSIST.height, HQ_STAIR_ASSIST.minWidth, false);
        this.controller.enableSnapToGround(HQ_STAIR_ASSIST.height);
      } else {
        this.controller.disableAutostep();
        this.controller.disableSnapToGround();
      }
    }
    this.controller.computeColliderMovement(
      this.collider, delta, undefined, PLAYER_QUERY_GROUP,
      this.collisionFilter,
    );
    const movement = this.controller.computedMovement();
    const next = {
      x: position.x + movement.x,
      y: position.y + movement.y,
      z: position.z + movement.z,
    };
    this.body.setNextKinematicTranslation(next);
    return {
      feet: { x: next.x, y: next.y - this.height / 2, z: next.z },
      grounded: this.controller.computedGrounded(),
      hitCeiling: delta.y > 0 && movement.y < delta.y - 0.0001,
    };
  }

  setEnabled(enabled: boolean): void {
    this.collider.setEnabled(enabled);
  }

  isCollider(handle: number): boolean {
    return this.collider.handle === handle;
  }

  findSpawn(preferred: Position, height: number): Position | undefined {
    const offsets = [0, 1.25, -1.25, 2.5, -2.5, 3.75, -3.75];
    const margin = 0.02;
    const shape = new RAPIER.Cylinder(height / 2 - margin, this.radius - margin);
    for (const z of offsets) {
      for (const x of offsets) {
        const feet = { x: preferred.x + x, y: preferred.y, z: preferred.z + z };
        let blocked = false;
        this.world.intersectionsWithShape(
          { x: feet.x, y: feet.y + height / 2 + margin, z: feet.z },
          { x: 0, y: 0, z: 0, w: 1 },
          shape,
          () => {
            blocked = true;
            return false;
          },
          undefined,
          PLAYER_QUERY_GROUP,
          this.collider,
          this.body,
          this.collisionFilter,
        );
        if (!blocked) return feet;
      }
    }
    return undefined;
  }

  teleport(feet: Position): void {
    const center = { x: feet.x, y: feet.y + this.height / 2 + CHARACTER_OFFSET, z: feet.z };
    this.body.setTranslation(center, true);
    this.body.setNextKinematicTranslation(center);
    this.world.propagateModifiedBodyPositionsToColliders();
  }
}
