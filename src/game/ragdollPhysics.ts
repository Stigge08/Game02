import RAPIER from "@dimforge/rapier3d-compat";
import {
  RAGDOLL_BUDGET,
  RAGDOLL_JOINTS,
  RAGDOLL_LIFETIME_SECONDS,
  RAGDOLL_PARTS,
  clampRagdollImpulse,
  ragdollJointAnchors,
  type RagdollPartName,
  type RagdollShape,
} from "../../shared/ragdolls.js";
import { RAGDOLL_GROUP } from "./physicsGroups.js";

type Vector = { x: number; y: number; z: number };

export type RagdollStart = {
  /** Feet position of the standing body. */
  position: Vector;
  /** Player-convention yaw: forward is (sin yaw, 0, -cos yaw). */
  yaw?: number;
  velocity?: Vector;
  /** Impulse applied to the chest (N·s), e.g. the killing hit. */
  impulse?: Vector;
  remaining?: number;
};

export type RagdollBodyPart = { name: RagdollPartName; body: RAPIER.RigidBody; collider: RAPIER.Collider };

type Rig = { parts: RagdollBodyPart[]; joints: RAPIER.ImpulseJoint[]; remaining: number };

const SPAWN_LIFT = 0.02;
const LINEAR_DAMPING = 0.05;
const ANGULAR_DAMPING = 0.8;
// Joint velocity motors with a zero target act as damping, scaled by the driven part's mass.
const JOINT_DAMPING_PER_KG = 0.12;
const KILL_Y = -20;

function colliderFor(shape: RagdollShape): RAPIER.ColliderDesc {
  if (shape.kind === "box") return RAPIER.ColliderDesc.cuboid(...shape.half);
  if (shape.kind === "capsule") return RAPIER.ColliderDesc.capsule(shape.halfHeight, shape.radius);
  return RAPIER.ColliderDesc.ball(shape.radius);
}

type RawJointSet = {
  jointSetLimits(handle: number, axis: number, min: number, max: number): void;
  jointConfigureMotorVelocity(handle: number, axis: number, targetVel: number, factor: number): void;
};

/**
 * In @dimforge/rapier3d-compat 0.21 `createImpulseJoint` returns spherical joints as the base
 * `ImpulseJoint` class at runtime, so the declared `SphericalImpulseJoint` motor methods are missing
 * and no spherical limit API is exposed. The raw impulse-joint set supports per-axis limits and
 * motors for any joint; ragdollPhysics.test.ts verifies the resulting behaviour.
 */
function rawJointSet(joint: RAPIER.ImpulseJoint): RawJointSet {
  const raw = (joint as unknown as { rawSet?: Partial<RawJointSet> }).rawSet;
  if (typeof raw?.jointSetLimits !== "function" || typeof raw.jointConfigureMotorVelocity !== "function") {
    throw new Error("Rapier spherical joint limits/motors are unavailable");
  }
  return raw as RawJointSet;
}

/** Physics-only ragdolls built from the shared rig: spherical/revolute joints with limits and damping. */
export class RagdollPhysics {
  private readonly rigs = new Map<string, Rig>();
  private readonly colliderOwners = new Map<number, string>();

  constructor(private readonly world: RAPIER.World) {}

  get size(): number {
    return this.rigs.size;
  }

  has(id: string): boolean {
    return this.rigs.has(id);
  }

  ids(): string[] {
    return [...this.rigs.keys()];
  }

  parts(id: string): readonly RagdollBodyPart[] | undefined {
    return this.rigs.get(id)?.parts;
  }

  ownerOf(colliderHandle: number): string | undefined {
    return this.colliderOwners.get(colliderHandle);
  }

  /** Spawns a rig; when the budget is full the oldest rig is evicted. Returns evicted ids. */
  spawn(id: string, start: RagdollStart): string[] {
    if (this.rigs.has(id)) return [];
    const evicted: string[] = [];
    while (this.rigs.size >= RAGDOLL_BUDGET) {
      const oldest = [...this.rigs].sort((a, b) => a[1].remaining - b[1].remaining)[0][0];
      this.remove(oldest);
      evicted.push(oldest);
    }
    const angle = -(start.yaw ?? 0);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rotation = { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) };
    const velocity = start.velocity ?? { x: 0, y: 0, z: 0 };
    const bodies = new Map<RagdollPartName, RAPIER.RigidBody>();
    const parts: RagdollBodyPart[] = RAGDOLL_PARTS.map((part) => {
      const [x, y, z] = part.center;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(start.position.x + x * cos + z * sin, start.position.y + y + SPAWN_LIFT, start.position.z - x * sin + z * cos)
          .setRotation(rotation)
          .setLinvel(velocity.x, velocity.y, velocity.z)
          .setLinearDamping(LINEAR_DAMPING)
          .setAngularDamping(ANGULAR_DAMPING)
          .setCcdEnabled(true)
          .setCanSleep(true),
      );
      const collider = this.world.createCollider(
        colliderFor(part.shape)
          .setMass(part.mass)
          .setFriction(0.8)
          .setRestitution(0)
          .setCollisionGroups(RAGDOLL_GROUP),
        body,
      );
      bodies.set(part.name, body);
      this.colliderOwners.set(collider.handle, id);
      return { name: part.name, body, collider };
    });

    const joints = RAGDOLL_JOINTS.map((definition) => {
      const anchors = ragdollJointAnchors(definition);
      const parent = bodies.get(definition.parent)!;
      const child = bodies.get(definition.child)!;
      const childMass = RAGDOLL_PARTS.find((part) => part.name === definition.child)!.mass;
      const damping = JOINT_DAMPING_PER_KG * childMass;
      if (definition.kind === "revolute") {
        const [ax, ay, az] = definition.axis;
        const joint = this.world.createImpulseJoint(
          RAPIER.JointData.revolute(anchors.parent, anchors.child, { x: ax, y: ay, z: az }),
          parent, child, true,
        ) as RAPIER.RevoluteImpulseJoint;
        joint.setLimits(...definition.limits);
        joint.configureMotorVelocity(0, damping);
        joint.setContactsEnabled(false);
        return joint;
      }
      const joint = this.world.createImpulseJoint(
        RAPIER.JointData.spherical(anchors.parent, anchors.child),
        parent, child, true,
      );
      const raw = rawJointSet(joint);
      const limits: [RAPIER.JointAxis, [number, number]][] = [
        [RAPIER.JointAxis.AngX, definition.limits.x],
        [RAPIER.JointAxis.AngY, definition.limits.y],
        [RAPIER.JointAxis.AngZ, definition.limits.z],
      ];
      for (const [axis, [min, max]] of limits) {
        raw.jointSetLimits(joint.handle, axis, min, max);
        raw.jointConfigureMotorVelocity(joint.handle, axis, 0, damping);
      }
      joint.setContactsEnabled(false);
      return joint;
    });

    const impulse = clampRagdollImpulse(start.impulse ?? { x: 0, y: 0, z: 0 });
    if (impulse.x || impulse.y || impulse.z) bodies.get("chest")!.applyImpulse(impulse, true);
    this.rigs.set(id, { parts, joints, remaining: start.remaining ?? RAGDOLL_LIFETIME_SECONDS });
    return evicted;
  }

  /** Pushes the part owning `colliderHandle`, e.g. a bullet hitting a lying ragdoll. */
  applyImpulse(colliderHandle: number, impulse: Vector, point?: Vector): boolean {
    const id = this.colliderOwners.get(colliderHandle);
    const part = id ? this.rigs.get(id)?.parts.find((candidate) => candidate.collider.handle === colliderHandle) : undefined;
    if (!part) return false;
    if (point) part.body.applyImpulseAtPoint(impulse, point, true);
    else part.body.applyImpulse(impulse, true);
    return true;
  }

  /** Radial velocity change for every part within `radius`, e.g. a later explosion near a body. */
  applyBlast(origin: Vector, radius: number, maxSpeedChange: number): void {
    for (const rig of this.rigs.values()) {
      for (const { body } of rig.parts) {
        const position = body.translation();
        const dx = position.x - origin.x;
        const dy = position.y - origin.y;
        const dz = position.z - origin.z;
        const distance = Math.hypot(dx, dy, dz);
        if (distance >= radius) continue;
        const impulse = maxSpeedChange * (1 - distance / radius) * body.mass();
        const direction = distance < 1e-3 ? { x: 0, y: 1, z: 0 } : { x: dx / distance, y: dy / distance + 0.3, z: dz / distance };
        body.applyImpulse({ x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse }, true);
      }
    }
  }

  /** Ages rigs and removes expired or fallen ones. Returns removed ids. */
  step(delta: number): string[] {
    const removed: string[] = [];
    for (const [id, rig] of this.rigs) {
      rig.remaining -= delta;
      if (rig.remaining > 0 && rig.parts[0].body.translation().y > KILL_Y) continue;
      this.remove(id);
      removed.push(id);
    }
    return removed;
  }

  remove(id: string): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    // Joints go first, then bodies (which removes their attached colliders).
    for (const joint of rig.joints) this.world.removeImpulseJoint(joint, true);
    for (const part of rig.parts) {
      this.colliderOwners.delete(part.collider.handle);
      this.world.removeRigidBody(part.body);
    }
    this.rigs.delete(id);
  }

  clear(): void {
    for (const id of [...this.rigs.keys()]) this.remove(id);
  }
}
