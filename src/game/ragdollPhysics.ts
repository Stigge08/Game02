import RAPIER from "@dimforge/rapier3d-compat";
import {
  RAGDOLL_BUDGET,
  RAGDOLL_JOINTS,
  RAGDOLL_LIFETIME_SECONDS,
  RAGDOLL_PARTS,
  clampRagdollImpulse,
  ragdollJointAnchors,
  type RagdollPartName,
  type RagdollJointDef,
  type RagdollShape,
} from "../../shared/ragdolls.js";
import { RAGDOLL_GROUP } from "./physicsGroups.js";
import {
  RagdollAnimationController,
  type RagdollMovementInput,
  type RagdollJointAngles,
} from "./ragdollAnimation.js";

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
  /**
   * Powered rigs stand: the pelvis is kinematic (driven by setRootPose) and joint position motors
   * hold the rest pose, so hits shove the body and it springs back. Powered rigs are persistent:
   * outside the death-ragdoll budget and lifetime until removed.
   */
  powered?: boolean;
};

export type RagdollBodyPart = { name: RagdollPartName; body: RAPIER.RigidBody; collider: RAPIER.Collider };

type Rig = {
  parts: RagdollBodyPart[];
  joints: {
    joint: RAPIER.ImpulseJoint;
    definition: RagdollJointDef;
    childMass: number;
    motorTarget: RagdollJointAngles;
  }[];
  remaining: number;
  persistent: boolean;
  powered: boolean;
  animation: RagdollAnimationController;
};

const SPAWN_LIFT = 0.02;
const LINEAR_DAMPING = 0.05;
const ANGULAR_DAMPING = 0.8;
// Joint velocity motors with a zero target act as damping, scaled by the driven part's mass.
const JOINT_DAMPING_PER_KG = 0.12;
// Acceleration-based position motors (Rapier's default motor model) holding a standing pose.
const POWERED_STIFFNESS = 900;
const POWERED_DAMPING = 45;
const KILL_Y = -20;

function colliderFor(shape: RagdollShape): RAPIER.ColliderDesc {
  if (shape.kind === "box") return RAPIER.ColliderDesc.cuboid(...shape.half);
  if (shape.kind === "capsule") return RAPIER.ColliderDesc.capsule(shape.halfHeight, shape.radius);
  return RAPIER.ColliderDesc.ball(shape.radius);
}

type RawJointSet = {
  jointSetLimits(handle: number, axis: number, min: number, max: number): void;
  jointConfigureMotorVelocity(handle: number, axis: number, targetVel: number, factor: number): void;
  jointConfigureMotor(handle: number, axis: number, targetPos: number, targetVel: number, stiffness: number, damping: number): void;
};

/**
 * In @dimforge/rapier3d-compat 0.21 `createImpulseJoint` returns spherical joints as the base
 * `ImpulseJoint` class at runtime, so the declared `SphericalImpulseJoint` motor methods are missing
 * and no spherical limit API is exposed. The raw impulse-joint set supports per-axis limits and
 * motors for any joint; ragdollPhysics.test.ts verifies the resulting behaviour.
 */
function rawJointSet(joint: RAPIER.ImpulseJoint): RawJointSet {
  const raw = (joint as unknown as { rawSet?: Partial<RawJointSet> }).rawSet;
  if (typeof raw?.jointSetLimits !== "function" || typeof raw.jointConfigureMotorVelocity !== "function" ||
      typeof raw.jointConfigureMotor !== "function") {
    throw new Error("Rapier spherical joint limits/motors are unavailable");
  }
  return raw as RawJointSet;
}

const SPHERICAL_AXES = [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ] as const;

/** Rest-pose world transform of one part for a rig standing at `position` with `yaw`. */
function restTransform(part: (typeof RAGDOLL_PARTS)[number], position: Vector, yaw: number) {
  const angle = -yaw;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const [x, y, z] = part.center;
  return {
    translation: { x: position.x + x * cos + z * sin, y: position.y + y + SPAWN_LIFT, z: position.z - x * sin + z * cos },
    rotation: { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) },
  };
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

  isPowered(id: string): boolean {
    return this.rigs.get(id)?.powered ?? false;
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

  /** Spawns a rig; when the death-ragdoll budget is full the oldest one is evicted. Returns evicted ids. */
  spawn(id: string, start: RagdollStart): string[] {
    if (this.rigs.has(id)) return [];
    const persistent = start.powered ?? false;
    const evicted: string[] = [];
    const transient = () => [...this.rigs].filter(([, rig]) => !rig.persistent);
    while (!persistent && transient().length >= RAGDOLL_BUDGET) {
      const oldest = transient().sort((a, b) => a[1].remaining - b[1].remaining)[0][0];
      this.remove(oldest);
      evicted.push(oldest);
    }
    const yaw = start.yaw ?? 0;
    const velocity = start.velocity ?? { x: 0, y: 0, z: 0 };
    const bodies = new Map<RagdollPartName, RAPIER.RigidBody>();
    const parts: RagdollBodyPart[] = RAGDOLL_PARTS.map((part) => {
      const rest = restTransform(part, start.position, yaw);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(rest.translation.x, rest.translation.y, rest.translation.z)
          .setRotation(rest.rotation)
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
      let joint: RAPIER.ImpulseJoint;
      if (definition.kind === "revolute") {
        const [ax, ay, az] = definition.axis;
        const revolute = this.world.createImpulseJoint(
          RAPIER.JointData.revolute(anchors.parent, anchors.child, { x: ax, y: ay, z: az }),
          parent, child, true,
        ) as RAPIER.RevoluteImpulseJoint;
        revolute.setLimits(...definition.limits);
        joint = revolute;
      } else {
        joint = this.world.createImpulseJoint(RAPIER.JointData.spherical(anchors.parent, anchors.child), parent, child, true);
        const raw = rawJointSet(joint);
        const limits = [definition.limits.x, definition.limits.y, definition.limits.z];
        SPHERICAL_AXES.forEach((axis, index) => raw.jointSetLimits(joint.handle, axis, limits[index][0], limits[index][1]));
      }
      joint.setContactsEnabled(false);
      return { joint, definition, childMass, motorTarget: { x: 0, y: 0, z: 0 } };
    });

    const rig: Rig = {
      parts,
      joints,
      remaining: persistent ? Infinity : start.remaining ?? RAGDOLL_LIFETIME_SECONDS,
      persistent,
      powered: false,
      animation: new RagdollAnimationController(),
    };
    this.rigs.set(id, rig);
    this.setPowered(rig, persistent);
    const impulse = clampRagdollImpulse(start.impulse ?? { x: 0, y: 0, z: 0 });
    if (impulse.x || impulse.y || impulse.z) bodies.get("chest")!.applyImpulse(impulse, true);
    return evicted;
  }

  /** Moves the kinematic pelvis of a powered rig; the rest of the body follows through its joints. */
  setRootPose(id: string, position: Vector, yaw: number): void {
    const rig = this.rigs.get(id);
    if (!rig?.powered) return;
    const rest = restTransform(RAGDOLL_PARTS[0], position, yaw);
    rig.parts[0].body.setNextKinematicTranslation(rest.translation);
    rig.parts[0].body.setNextKinematicRotation(rest.rotation);
  }

  /** Updates a powered rig's locomotion pose from world velocity, stance and grounded state. */
  setMovement(id: string, input: RagdollMovementInput, delta: number): void {
    const rig = this.rigs.get(id);
    if (!rig?.powered) return;
    const frame = rig.animation.update(input, delta);
    for (const { joint, definition, motorTarget } of rig.joints) {
      const target = frame.pose[definition.child] ?? { x: 0, y: 0, z: 0 };
      if (definition.kind === "revolute") {
        if (Math.abs(target.x - motorTarget.x) > 0.001) {
          (joint as RAPIER.RevoluteImpulseJoint).configureMotorPosition(
            target.x,
            POWERED_STIFFNESS,
            POWERED_DAMPING,
          );
          motorTarget.x = target.x;
        }
        continue;
      }
      const raw = rawJointSet(joint);
      if (Math.abs(target.x - motorTarget.x) > 0.001) {
        raw.jointConfigureMotor(joint.handle, RAPIER.JointAxis.AngX, target.x, 0, POWERED_STIFFNESS, POWERED_DAMPING);
        motorTarget.x = target.x;
      }
      if (Math.abs(target.y - motorTarget.y) > 0.001) {
        raw.jointConfigureMotor(joint.handle, RAPIER.JointAxis.AngY, target.y, 0, POWERED_STIFFNESS, POWERED_DAMPING);
        motorTarget.y = target.y;
      }
      if (Math.abs(target.z - motorTarget.z) > 0.001) {
        raw.jointConfigureMotor(joint.handle, RAPIER.JointAxis.AngZ, target.z, 0, POWERED_STIFFNESS, POWERED_DAMPING);
        motorTarget.z = target.z;
      }
    }
  }

  movementState(id: string) {
    return this.rigs.get(id)?.animation.state;
  }

  /** Applies a hit impulse at a world point to the nearest part of a rig (e.g. a bullet impact). */
  hitAt(id: string, point: Vector, impulse: Vector): boolean {
    const rig = this.rigs.get(id);
    if (!rig) return false;
    let nearest = rig.parts[0];
    let best = Infinity;
    for (const part of rig.parts) {
      if (part.body.isKinematic()) continue;
      const center = part.body.translation();
      const distance = Math.hypot(center.x - point.x, center.y - point.y, center.z - point.z);
      if (distance < best) {
        best = distance;
        nearest = part;
      }
    }
    const clamped = clampRagdollImpulse(impulse);
    nearest.body.applyImpulseAtPoint(clamped, point, true);
    return true;
  }

  /**
   * Turns a powered rig limp (death) and applies the killing impulse to the chest. The impulse is
   * applied even when the rig is already limp, because online the death state and the ragdoll
   * trigger carrying the impulse can arrive separately.
   */
  kill(id: string, impulse?: Vector): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    if (rig.powered) this.setPowered(rig, false);
    const clamped = clampRagdollImpulse(impulse ?? { x: 0, y: 0, z: 0 });
    if (clamped.x || clamped.y || clamped.z) rig.parts.find((part) => part.name === "chest")!.body.applyImpulse(clamped, true);
  }

  /** Snaps a rig back into its standing rest pose and powers it again (respawn). */
  revive(id: string, position: Vector, yaw: number): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    rig.parts.forEach((part, index) => {
      const rest = restTransform(RAGDOLL_PARTS[index], position, yaw);
      part.body.setTranslation(rest.translation, true);
      part.body.setRotation(rest.rotation, true);
      part.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      part.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    });
    this.setPowered(rig, true);
    this.setRootPose(id, position, yaw);
  }

  private setPowered(rig: Rig, powered: boolean): void {
    rig.powered = powered;
    if (powered) rig.animation.reset();
    const pelvis = rig.parts[0].body;
    pelvis.setBodyType(powered ? RAPIER.RigidBodyType.KinematicPositionBased : RAPIER.RigidBodyType.Dynamic, true);
    for (const { joint, definition, childMass, motorTarget } of rig.joints) {
      if (powered) {
        motorTarget.x = 0;
        motorTarget.y = 0;
        motorTarget.z = 0;
      }
      const damping = JOINT_DAMPING_PER_KG * childMass;
      if (definition.kind === "revolute") {
        const revolute = joint as RAPIER.RevoluteImpulseJoint;
        if (powered) revolute.configureMotorPosition(0, POWERED_STIFFNESS, POWERED_DAMPING);
        else revolute.configureMotorVelocity(0, damping);
        continue;
      }
      const raw = rawJointSet(joint);
      for (const axis of SPHERICAL_AXES) {
        if (powered) raw.jointConfigureMotor(joint.handle, axis, 0, 0, POWERED_STIFFNESS, POWERED_DAMPING);
        else raw.jointConfigureMotorVelocity(joint.handle, axis, 0, damping);
      }
    }
    for (const part of rig.parts) part.body.wakeUp();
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

  /** Ages death ragdolls and removes expired or fallen ones. Returns removed ids. */
  step(delta: number): string[] {
    const removed: string[] = [];
    for (const [id, rig] of this.rigs) {
      if (rig.persistent) continue;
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
    for (const { joint } of rig.joints) this.world.removeImpulseJoint(joint, true);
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
