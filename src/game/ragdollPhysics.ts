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
import { RAGDOLL_GROUP, PLAYER_GROUP, PLAYER_QUERY_GROUP, isCosmeticGroup } from "./physicsGroups.js";
import {
  RagdollAnimationController,
  type RagdollMovementInput,
  type RagdollAnimationFrame,
} from "./ragdollAnimation.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import { PUNCH } from "../../shared/melee.js";
import { SHOT_RAGDOLL_IMPULSE } from "../../shared/weapons.js";
import { add, rotate, scale, length, subtract, blendCharacterPoses, type CharacterPose } from "./characterPose.js";
import type { FootSupport, FootSupportQueries } from "./characterFootPlant.js";

type Vector = { x: number; y: number; z: number };
type Quaternion = Vector & { w:number };
const RIG_CONTACT_TOLERANCE = 0.28;
const FIREARM_RIG_DEPTH = 0.75;

export type RagdollStart = {
  /** Feet position of the standing body. */
  position: Vector;
  /** Player-convention yaw: forward is (sin yaw, 0, -cos yaw). */
  yaw?: number;
  velocity?: Vector;
  /** Impulse applied to the chest (N·s), e.g. the killing hit. */
  impulse?: Vector;
  remaining?: number;
  /** Animated living rigs are persistent and excluded from the timed death-ragdoll budget. */
  powered?: boolean;
  presentationOnly?: boolean;
};

export type RagdollBodyPart = { name: RagdollPartName; body: RAPIER.RigidBody; collider: RAPIER.Collider };

type Rig = {
  parts: RagdollBodyPart[];
  joints: {
    joint: RAPIER.ImpulseJoint;
    definition: RagdollJointDef;
    childMass: number;
  }[];
  remaining: number;
  persistent: boolean;
  powered: boolean;
  animation: RagdollAnimationController;
  root: Vector;
  yaw: number;
  input: RagdollMovementInput;
  frame?: RagdollAnimationFrame;
  deathImpulseApplied: boolean;
  downedElapsed?: number;
  recovery?: { source: CharacterPose; elapsed: number };
  wasDowned: boolean;
  posePaused?: boolean;
  deferred?: number;
  quiet?: number;
};


function colliderFor(shape: RagdollShape): RAPIER.ColliderDesc {
  if (shape.kind === "box") return RAPIER.ColliderDesc.cuboid(...shape.half);
  if (shape.kind === "capsule") return RAPIER.ColliderDesc.capsule(shape.halfHeight, shape.radius);
  return RAPIER.ColliderDesc.ball(shape.radius);
}

// Standalone shapes use the same dimensions as dynamic bodies without registering
// colliders, joints or broad-phase entries for an animated soldier.
const hitShapes = new Map<RagdollPartName,RAPIER.Shape>();
export function hitAnimatedParts(parts: ReadonlyMap<RagdollPartName,{position:Vector;quaternion:Quaternion}>,
  origin:Vector, direction:Vector, impact:Vector, punchReach?:number) {
  const ray = new RAPIER.Ray(origin,direction);
  const reach = punchReach ?? length(subtract(impact,origin))+FIREARM_RIG_DEPTH;
  let best = Infinity;
  let result: {part:RagdollPartName;point:Vector} | undefined;
  for (const [part,mesh] of parts) {
    let shape = hitShapes.get(part);
    if (!shape) {
      shape = colliderFor(RAGDOLL_PARTS.find(p=>p.name===part)!.shape).shape;
      hitShapes.set(part,shape);
    }
    const t = shape.castRay(ray,mesh.position,mesh.quaternion,reach,true);
    if (t>=0 && t<best) {
      best=t;
      result={part,point:ray.pointAt(t)};
    }
  }
  if (result) return result;
  best = RIG_CONTACT_TOLERANCE+(punchReach===undefined ? 0 : PUNCH.contactRadius);
  for (const [part,mesh] of parts) {
    const point = hitShapes.get(part)!.projectPoint(mesh.position,mesh.quaternion,impact,false).point;
    const distance = length(subtract(point,impact));
    if (distance<best) { best=distance; result={part,point}; }
  }
  return result;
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
    translation: { x: position.x + x * cos + z * sin, y: position.y + y + T.spawnLift, z: position.z - x * sin + z * cos },
    rotation: { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) },
  };
}

/** Physics-only ragdolls built from the shared rig: spherical/revolute joints with limits and damping. */
export class RagdollPhysics {
  private readonly rigs = new Map<string, Rig>();
  private readonly colliderOwners = new Map<number, string>();

  constructor(private readonly world: RAPIER.World) {}

  readonly supportQueries: FootSupportQueries = {
    probe: (position) => {
      const ray = new RAPIER.Ray({ ...position, y: position.y + T.probeHeight }, { x: 0, y: -1, z: 0 });
      const hit = this.world.castRayAndGetNormal(
        ray, T.probeDepth, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        PLAYER_QUERY_GROUP, undefined, undefined,
        collider => this.isSupportCollider(collider),
      );
      if (!hit || hit.normal.y < T.minSupportNormalY) return undefined;
      return this.support(hit.collider, ray.pointAt(hit.timeOfImpact), hit.normal);
    },
    resolve: (id, localPosition, localNormal) => {
      const collider = this.world.getCollider(id);
      if (!collider?.isValid() || !this.isSupportCollider(collider)) return undefined;
      const rotation = collider.rotation();
      const normal = rotate(rotation, localNormal);
      if (normal.y < T.minSupportNormalY) return undefined;
      return this.support(collider, add(collider.translation(), rotate(rotation, localPosition)), normal);
    },
  };

  private isSupportCollider(collider: RAPIER.Collider): boolean {
    return collider.isEnabled() && (collider.parent()?.isEnabled() ?? true) &&
      collider.collisionGroups() !== PLAYER_GROUP && !isCosmeticGroup(collider.collisionGroups());
  }

  private support(collider: RAPIER.Collider, position: Vector, normal: Vector): FootSupport {
    return { id: collider.handle, position, normal, origin: collider.translation(), rotation: collider.rotation() };
  }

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

  remaining(id: string): number | undefined {
    return this.rigs.get(id)?.remaining;
  }

  isPersistent(id: string): boolean {
    return this.rigs.get(id)?.persistent ?? false;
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
          .setLinearDamping(T.linearDamping)
          .setAngularDamping(T.angularDamping)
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
      if (start.presentationOnly) collider.setEnabled(false);
      else this.colliderOwners.set(collider.handle, id);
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
      return { joint, definition, childMass };
    });

    const rig: Rig = {
      parts,
      joints,
      remaining: persistent ? Infinity : start.remaining ?? RAGDOLL_LIFETIME_SECONDS,
      persistent,
      powered: false,
      animation: new RagdollAnimationController(),
      root: { ...start.position },
      yaw,
      input: { velocity, yaw, grounded: true },
      deathImpulseApplied: false,
      wasDowned: false,
    };
    this.rigs.set(id, rig);
    this.setPowered(rig, persistent);
    const impulse = clampRagdollImpulse(start.impulse ?? { x: 0, y: 0, z: 0 });
    if (impulse.x || impulse.y || impulse.z) {
      if (rig.powered) this.react(rig, parts.find(part => part.name === "chest")!, impulse);
      else {
        bodies.get("chest")!.applyImpulse(impulse, true);
        rig.deathImpulseApplied = true;
      }
    }
    return evicted;
  }

  /** Stores the accepted gameplay feet origin; animation never modifies it. */
  setRootPose(id: string, position: Vector, yaw: number): void {
    const rig = this.rigs.get(id);
    if (!rig || (!rig.powered && rig.downedElapsed === undefined && !rig.recovery)) return;
    rig.root = { ...position };
    rig.yaw = yaw;
  }

  /** Stores presentation intent; prepareStep evaluates it exactly once per physics step. */
  setMovement(id: string, input: RagdollMovementInput, _delta: number): void {
    const rig = this.rigs.get(id);
    if (!rig || (!rig.powered && rig.downedElapsed === undefined && !rig.recovery)) return;
    rig.input = { ...input };
  }

  setPosePaused(id: string, paused: boolean): void {
    const rig = this.rigs.get(id);
    if (rig) rig.posePaused = paused;
  }

  prepareStep(delta: number, viewer?: Vector): void {
    for (const rig of this.rigs.values()) {
      if (rig.powered && rig.input.downed && !rig.wasDowned) {
        this.setPowered(rig, false);
        rig.downedElapsed = 0;
        rig.recovery = undefined;
        const impulse = rotate({ x: 0, y: Math.sin(-rig.yaw / 2), z: 0, w: Math.cos(-rig.yaw / 2) },
          { x: 0, y: T.downedImpulse.up, z: -T.downedImpulse.forward });
        rig.parts.find(part => part.name === "chest")!.body.applyImpulse(impulse, true);
      }
      rig.wasDowned = rig.input.downed ?? false;
      if (rig.downedElapsed !== undefined) {
        if (rig.input.downed && rig.downedElapsed < T.downedRagdollDuration) {
          rig.downedElapsed += delta;
          continue;
        }
        const source = Object.fromEntries(rig.parts.map(part => [part.name, {
          position: { ...part.body.translation() }, rotation: { ...part.body.rotation() },
        }])) as CharacterPose;
        this.setPowered(rig, true);
        rig.recovery = { source, elapsed: 0 };
        rig.downedElapsed = undefined;
      }
      if (!rig.powered) {
        // Never freeze a moving limb, a downed transition or an impulse response.
        if (viewer && !rig.input.downed && !rig.parts.every(p => p.body.isSleeping())) {
          const quiet = rig.parts.every(p => length(p.body.linvel()) < 0.06 && length(p.body.angvel()) < 0.15);
          rig.quiet = quiet ? (rig.quiet ?? 0) + delta : 0;
          if (rig.quiet > 0.6) {
            for (const part of rig.parts) part.body.sleep();
            rig.quiet = 0;
          }
        }
        continue;
      }
      if (rig.posePaused && rig.frame && !rig.input.discontinuity && !rig.recovery) continue;
      const previous = rig.frame;
      const input = { ...rig.input, position: rig.root, yaw: rig.yaw };
      const discontinuity = input.discontinuity || (!rig.recovery && previous && length({
        x: rig.root.x - previous.transforms.pelvis.position.x,
        y: 0, z: rig.root.z - previous.transforms.pelvis.position.z,
      }) > T.teleportDistance);
      const distance = viewer ? length(subtract(viewer, rig.root)) : 0;
      const interval = distance > 65 ? 1 / 20 : distance > 30 ? 1 / 30 : 0;
      const elapsed = delta + (rig.deferred ?? 0);
      if (previous && !discontinuity && !rig.recovery && !input.downed && elapsed + 1e-8 < interval) {
        rig.deferred = elapsed;
        continue;
      }
      rig.deferred = 0;
      rig.frame = rig.animation.update({ ...input, discontinuity }, elapsed, this.supportQueries);
      if (rig.recovery) {
        const weight = Math.min(1, rig.recovery.elapsed / T.downedRecoveryDuration);
        rig.frame.transforms = blendCharacterPoses(rig.recovery.source, rig.frame.transforms, weight * weight * (3 - 2 * weight));
        rig.recovery.elapsed += delta;
        if (weight >= 1) rig.recovery = undefined;
      }
      rig.input.discontinuity = false;
      for (const part of rig.parts) {
        const transform = rig.frame.transforms[part.name];
        if (discontinuity) {
          part.body.setTranslation(transform.position, true);
          part.body.setRotation(transform.rotation, true);
          part.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          part.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
        part.body.setNextKinematicTranslation(transform.position);
        part.body.setNextKinematicRotation(transform.rotation);
      }
    }
  }

  animationFrame(id: string): RagdollAnimationFrame | undefined { return this.rigs.get(id)?.frame; }

  movementState(id: string) {
    return this.rigs.get(id)?.animation.state;
  }

  hitActorAlong(
    id: string, origin: Vector, direction: Vector, impact: Vector, punchReach?: number,
  ): { part: RagdollPartName; point: Vector } | undefined {
    const rig = this.rigs.get(id);
    if (!rig) return;
    const melee = punchReach !== undefined;
    const reach = punchReach ?? length(subtract(impact, origin)) + FIREARM_RIG_DEPTH;
    const ray = new RAPIER.Ray(origin, direction);
    let contact: { part: RagdollBodyPart; point: Vector } | undefined;
    let nearestRay = Infinity;
    for (const part of rig.parts) {
      const distance = part.collider.castRay(ray, reach, true);
      if (distance < 0 || distance >= nearestRay) continue;
      nearestRay = distance;
      contact = { part, point: ray.pointAt(distance) };
    }
    if (!contact) {
      // The confirmed gameplay bounds and rendered limb colliders don't always line up.
      let nearestPoint = melee ? RIG_CONTACT_TOLERANCE + PUNCH.contactRadius : RIG_CONTACT_TOLERANCE;
      for (const part of rig.parts) {
        const projection = part.collider.projectPoint(impact, false);
        if (!projection) continue;
        const distance = length(subtract(projection.point, impact));
        if (distance >= nearestPoint) continue;
        nearestPoint = distance;
        contact = { part, point: projection.point };
      }
    }
    if (!contact) return;
    const { part, point } = contact;
    this.strikePart(rig, part, point, direction, melee);
    return { part: part.name, point };
  }

  hitDownedAlong(
    origin: Vector, end: Vector, exclude: string, kind: "punch" | "firearm",
  ): { id: string; part: RagdollPartName; point: Vector } | undefined {
    const delta = subtract(end, origin);
    const distance = length(delta);
    if (distance <= 1e-6) return;
    const direction = scale(delta, 1 / distance);
    const ray = new RAPIER.Ray(origin, direction);
    const hit = this.world.castRay(ray, distance, true, undefined, undefined, undefined, undefined, (collider) => {
      const id = this.colliderOwners.get(collider.handle);
      const rig = id === undefined ? undefined : this.rigs.get(id);
      return id !== exclude && !!rig && (!rig.powered || rig.input.downed === true);
    });
    if (!hit) return;
    const owner = this.colliderOwners.get(hit.collider.handle);
    const rig = owner === undefined ? undefined : this.rigs.get(owner);
    const part = rig?.parts.find(({ collider }) => collider.handle === hit.collider.handle);
    if (owner !== undefined && rig && part) {
      const point = ray.pointAt(hit.timeOfImpact);
      this.strikePart(rig, part, point, direction, kind === "punch");
      return { id: owner, part: part.name, point };
    }
  }

  private strikePart(rig: Rig, part: RagdollBodyPart, point: Vector, direction: Vector, melee: boolean): void {
    const strength = melee ? PUNCH.limbImpulse : SHOT_RAGDOLL_IMPULSE;
    const impulse = clampRagdollImpulse(add(scale(direction, strength), { x: 0, y: melee ? 1.5 : 0, z: 0 }));
    if (rig.powered) rig.animation.reactToImpact(part.name, impulse, rig.yaw);
    else part.body.applyImpulseAtPoint(impulse, point, true);
  }

  /**
   * Turns a powered rig limp (death) and applies the killing impulse to the chest. The impulse is
   * applied once even if the rig is already limp, because online the state and impulse can arrive
   * separately. A duplicate trigger must not multiply the impulse.
   */
  kill(id: string, impulse?: Vector): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    rig.downedElapsed = undefined;
    rig.recovery = undefined;
    rig.input.downed = false;
    rig.wasDowned = false;
    if (rig.powered) this.setPowered(rig, false);
    const clamped = clampRagdollImpulse(impulse ?? { x: 0, y: 0, z: 0 });
    if (!rig.deathImpulseApplied && (clamped.x || clamped.y || clamped.z)) {
      rig.parts.find((part) => part.name === "chest")!.body.applyImpulse(clamped, true);
      rig.deathImpulseApplied = true;
    }
  }

  /** Snaps a rig back into its standing rest pose and powers it again (respawn). */
  revive(id: string, position: Vector, yaw: number): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    rig.downedElapsed = undefined;
    rig.recovery = undefined;
    rig.wasDowned = false;
    rig.parts.forEach((part, index) => {
      const rest = restTransform(RAGDOLL_PARTS[index], position, yaw);
      part.body.setTranslation(rest.translation, true);
      part.body.setRotation(rest.rotation, true);
      part.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      part.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    });
    this.setPowered(rig, true);
    rig.deathImpulseApplied = false;
    rig.frame = undefined;
    rig.input = { velocity: { x: 0, y: 0, z: 0 }, yaw, grounded: true };
    this.setRootPose(id, position, yaw);
  }

  private setPowered(rig: Rig, powered: boolean): void {
    rig.powered = powered;
    rig.deferred = rig.quiet = 0;
    if (powered) rig.animation.reset();
    else rig.animation.clearContacts();
    for (const part of rig.parts) {
      const velocity = part.body.linvel(), angular = part.body.angvel();
      part.body.setBodyType(powered ? RAPIER.RigidBodyType.KinematicPositionBased : RAPIER.RigidBodyType.Dynamic, true);
      if (!powered) {
        part.body.setLinvel(scale(velocity, Math.min(1, T.maxHandoffSpeed / Math.max(length(velocity), 1e-5))), true);
        part.body.setAngvel(scale(angular, Math.min(1, T.maxHandoffAngularSpeed / Math.max(length(angular), 1e-5))), true);
      }
    }
    for (const { joint, definition, childMass } of rig.joints) {
      const damping = T.jointDampingPerKg * childMass;
      if (definition.kind === "revolute") {
        const revolute = joint as RAPIER.RevoluteImpulseJoint;
        revolute.configureMotorVelocity(0, powered ? 0 : damping);
        continue;
      }
      const raw = rawJointSet(joint);
      for (const axis of SPHERICAL_AXES) {
        raw.jointConfigureMotor(joint.handle, axis, 0, 0, 0, powered ? 0 : damping);
      }

    }
    for (const part of rig.parts) part.body.wakeUp();
  }

  private react(rig: Rig, part: RagdollBodyPart, impulse: Vector): void {
    const mass = RAGDOLL_PARTS.find(def => def.name === part.name)!.mass;
    rig.animation.react(part.name === "pelvis" ? "chest" : part.name, impulse, mass, rig.yaw);
    if (part.name !== "chest") rig.animation.react("chest", impulse, mass, rig.yaw);
  }

  /** Pushes the part owning `colliderHandle`, e.g. a bullet hitting a lying ragdoll. */
  applyImpulse(colliderHandle: number, impulse: Vector, point?: Vector): boolean {
    const id = this.colliderOwners.get(colliderHandle);
    const part = id ? this.rigs.get(id)?.parts.find((candidate) => candidate.collider.handle === colliderHandle) : undefined;
    if (!part) return false;
    const rig = this.rigs.get(id!)!;
    if (rig.powered) this.react(rig, part, clampRagdollImpulse(impulse));
    else if (point) part.body.applyImpulseAtPoint(impulse, point, true);
    else part.body.applyImpulse(impulse, true);
    return true;
  }

  /** Radial velocity change for every part within `radius`, e.g. a later explosion near a body. */
  applyBlast(origin: Vector, radius: number, maxSpeedChange: number): void {
    for (const rig of this.rigs.values()) {
      for (const part of rig.parts) {
        const { body } = part;
        const position = body.translation();
        const dx = position.x - origin.x;
        const dy = position.y - origin.y;
        const dz = position.z - origin.z;
        const distance = Math.hypot(dx, dy, dz);
        if (distance >= radius) continue;
        const impulse = maxSpeedChange * (1 - distance / radius) * body.mass();
        const direction = distance < 1e-3 ? { x: 0, y: 1, z: 0 } : { x: dx / distance, y: dy / distance + 0.3, z: dz / distance };
        const applied = { x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse };
        if (rig.powered) this.react(rig, part, clampRagdollImpulse(applied));
        else body.applyImpulse(applied, true);
      }
    }
  }

  /** Ages death ragdolls and removes expired or fallen ones. Returns removed ids. */
  step(delta: number): string[] {
    const removed: string[] = [];
    for (const [id, rig] of this.rigs) {
      if (rig.persistent) continue;
      rig.remaining -= delta;
      if (rig.remaining > 0 && rig.parts[0].body.translation().y > T.killY) continue;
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
