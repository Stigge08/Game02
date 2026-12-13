import type { RagdollPartName } from "../../shared/ragdolls.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import {
  WALK_CLIP, RUN_CLIP, CROUCH_CLIP, IDLE_POSE, KNEEL_POSE, AIM_POSE, JUMP_POSE, FALL_POSE, DOWNED_POSE,
  sampleClip, blendJointPoses, type FootSide,
  STRAFE_LEFT_CLIP, STRAFE_RIGHT_CLIP,
  turnStepHeight,
} from "./characterAnimationClips.js";
import {
  forwardKinematics, quaternion, rotate, add, subtract, length, clamp, ZERO, limitAngles,
  multiply, conjugate, type Quaternion,
  type JointAngles, type JointPose, type Vector, type CharacterPose,
} from "./characterPose.js";
import {
  newFootContact, releaseContact, updateFootContact, solveLeg,
  type FootSupportQueries, type FootContact,
} from "./characterFootPlant.js";

export type RagdollAnimationState = "idle" | "walk" | "run" | "crouch" | "jump" | "fall" | "landing" | "downed";
export type RagdollJointAngles = JointAngles;
export type RagdollAnimationPose = JointPose;
export type RagdollMovementInput = {
  velocity: Vector;
  position?: Vector;
  yaw: number;
  pitch?: number;
  aiming?: boolean;
  armed?: boolean;
  grounded: boolean;
  crouching?: boolean;
  downed?: boolean;
  discontinuity?: boolean;
};
export type RagdollAnimationFrame = {
  state: RagdollAnimationState;
  pose: JointPose;
  transforms: CharacterPose;
  speed: number;
  forward: number;
  right: number;
  phase: number;
  pelvisOffset: number;
  contacts: Record<FootSide, FootContact>;
  weaponRotation?: Quaternion;
  discontinuity: boolean;
};
export const RAGDOLL_ANIMATION_TUNING = T;

export class RagdollAnimationController {
  private phase = 0;
  private clock = 0;
  private wasGrounded = true;
  private landingRemaining = 0;
  private incomingVerticalSpeed = 0;
  private landingStrength = 0;
  private currentPose: JointPose = {};
  private currentState: RagdollAnimationState = "idle";
  private previousPosition?: Vector;
  private pelvisOffset = 0;
  private pelvisBack = 0;
  private pelvisPitch = 0;
  private kneelWeight = 0;
  private kneeling = false;
  private movementLean = 0;
  private movementSideLean = 0;
  private toeWeight = 0;
  private crouchTravel?: { forward: number; right: number; stride: number };
  private contacts = { left: newFootContact(), right: newFootContact() };
  private reactions: JointPose = {};
  private aimWeight = 0;
  private facingYaw?: number;
  private plantedYaw?: number;
  private turnRemaining = 0;
  private turnSide: FootSide = "right";

  get state(): RagdollAnimationState { return this.currentState; }

  reset(): void {
    this.phase = 0;
    this.clock = 0;
    this.wasGrounded = true;
    this.landingRemaining = 0;
    this.incomingVerticalSpeed = 0;
    this.landingStrength = 0;
    this.currentPose = {};
    this.currentState = "idle";
    this.previousPosition = undefined;
    this.pelvisOffset = 0;
    this.pelvisBack = 0;
    this.pelvisPitch = 0;
    this.kneelWeight = 0;
    this.kneeling = false;
    this.movementLean = 0;
    this.movementSideLean = 0;
    this.toeWeight = 0;
    this.crouchTravel = undefined;
    this.reactions = {};
    this.aimWeight = 0;
    this.facingYaw = undefined;
    this.plantedYaw = undefined;
    this.turnRemaining = 0;
    this.clearContacts();
  }

  clearContacts(): void {
    releaseContact(this.contacts.left);
    releaseContact(this.contacts.right);
  }

  react(part: RagdollPartName, impulse: Vector, mass: number, yaw: number): void {
    const local = rotate(quaternion({ x: 0, y: yaw, z: 0 }), impulse);
    const current = this.reactions[part] ?? ZERO;
    this.reactions[part] = {
      x: clamp(current.x + local.z / mass * T.reactionImpulseScale, -T.reactionLimit, T.reactionLimit),
      y: 0,
      z: clamp(current.z - local.x / mass * T.reactionImpulseScale, -T.reactionLimit, T.reactionLimit),
    };
  }

  update(input: RagdollMovementInput, delta: number, queries?: FootSupportQueries): RagdollAnimationFrame {
    if (!Number.isFinite(delta) || delta < 0 ||
        ![input.velocity.x, input.velocity.y, input.velocity.z, input.yaw, input.pitch ?? 0,
          ...(input.position ? [input.position.x, input.position.y, input.position.z] : [])].every(Number.isFinite)) {
      throw new RangeError("Character animation requires finite movement and a non-negative finite delta");
    }
    const dt = clamp(delta, 0, T.maxDelta);
    const requestedYaw = input.yaw;
    const yawDifference = Math.atan2(Math.sin(requestedYaw - (this.facingYaw ?? requestedYaw)), Math.cos(requestedYaw - (this.facingYaw ?? requestedYaw)));
    this.facingYaw = (this.facingYaw ?? requestedYaw) + clamp(yawDifference, -T.facingRate * dt, T.facingRate * dt);
    if (input.discontinuity) this.facingYaw = requestedYaw;
    input = { ...input, yaw: this.facingYaw };
    const position = input.position ?? this.previousPosition ?? ZERO;
    const displacement = this.previousPosition ? subtract(position, this.previousPosition) : ZERO;
    let supportMovement = ZERO;
    const supportContact = [this.contacts.left, this.contacts.right].find(contact => contact.support && contact.localPosition && contact.localNormal);
    if (queries && supportContact?.support && supportContact.localPosition && supportContact.localNormal) {
      const nextSupport = queries.resolve(supportContact.support.id, supportContact.localPosition, supportContact.localNormal);
      if (nextSupport) supportMovement = subtract(nextSupport.position, supportContact.support.position);
    }
    const relativeDisplacement = subtract(displacement, supportMovement);
    const discontinuity = input.discontinuity || length(displacement) > T.teleportDistance;
    if (discontinuity) {
      this.landingRemaining = 0;
      this.landingStrength = 0;
      this.incomingVerticalSpeed = 0;
      this.clearContacts();
      this.facingYaw = requestedYaw;
      input.yaw = requestedYaw;
      this.plantedYaw = requestedYaw;
      this.turnRemaining = 0;
    }
    const distance = discontinuity ? 0 : input.position
      ? Math.hypot(relativeDisplacement.x, relativeDisplacement.z)
      : Math.hypot(input.velocity.x, input.velocity.z) * dt;
    const speed = dt > 0 ? distance / dt : 0;
    this.previousPosition = { ...position };
    this.clock += dt;
    const vx = input.position && dt > 0 ? relativeDisplacement.x / dt : input.velocity.x;
    const vz = input.position && dt > 0 ? relativeDisplacement.z / dt : input.velocity.z;
    const safeSpeed = Math.max(Math.hypot(vx, vz), 1e-5);
    const forward = (vx * Math.sin(input.yaw) - vz * Math.cos(input.yaw)) / safeSpeed;
    const right = (vx * Math.cos(input.yaw) + vz * Math.sin(input.yaw)) / safeSpeed;
    if (!input.grounded) {
      this.landingRemaining = 0;
      this.incomingVerticalSpeed = Math.min(this.incomingVerticalSpeed, input.velocity.y);
    }
    if (input.grounded && !this.wasGrounded && !discontinuity) {
      this.landingRemaining = T.landingDuration;
      this.landingStrength = clamp(-this.incomingVerticalSpeed / T.landingFullImpactSpeed, T.landingMinStrength, 1);
      this.incomingVerticalSpeed = 0;
    }
    this.wasGrounded = input.grounded;
    const moving = speed > (this.currentState === "idle" ? T.idleExitSpeed : T.movementDeadZone);
    this.plantedYaw ??= input.yaw;
    const turned = Math.abs(Math.atan2(Math.sin(input.yaw - this.plantedYaw), Math.cos(input.yaw - this.plantedYaw)));
    if (!moving && input.grounded && !input.downed && this.turnRemaining <= 0 && turned > T.turnStepAngle) {
      this.turnSide = this.turnSide === "left" ? "right" : "left";
      this.turnRemaining = T.turnStepDuration;
      this.plantedYaw = input.yaw;
    }
    if (moving) { this.plantedYaw = input.yaw; this.turnRemaining = 0; }
    const run = speed > T.runSpeed + (this.currentState === "run" ? -T.runHysteresis : 0);
    const state: RagdollAnimationState = input.downed ? "downed"
      : !input.grounded ? (input.velocity.y > 0.6 ? "jump" : "fall")
      : this.landingRemaining > 0 ? "landing"
      : input.crouching ? "crouch" : moving ? (run ? "run" : "walk") : "idle";
    const kneeling = state === "crouch" && !moving;
    if (kneeling !== this.kneeling) this.clearContacts();
    this.kneeling = kneeling;
    const blend = 1 - Math.exp(-dt * T.blendRate);
    const stanceBlend = 1 - Math.exp(-dt * (state === "crouch" ? T.crouchStanceBlendRate : T.stanceBlendRate));
    this.kneelWeight += ((kneeling ? 1 : 0) - this.kneelWeight) * stanceBlend;
    const kneelBlend = this.kneelWeight * this.kneelWeight * (3 - 2 * this.kneelWeight);
    this.toeWeight += ((state === "crouch" && moving ? 1 : 0) - this.toeWeight) * stanceBlend;
    const clip = input.crouching ? CROUCH_CLIP : run ? RUN_CLIP : WALK_CLIP;
    const baseStride = input.crouching ? T.crouchStride : run ? T.runStride : T.walkStride;
    const stride = baseStride * Math.abs(forward) + T.lateralStride * Math.abs(right) +
      (input.crouching ? (T.crouchStraightStride - T.crouchStride) * Math.max(0, Math.abs(forward) - Math.abs(right)) : 0);
    if (!input.crouching || discontinuity) this.crouchTravel = undefined;
    else if (moving) this.crouchTravel = { forward, right, stride };
    if (moving && input.grounded && !input.downed && !discontinuity) this.phase = (this.phase + distance / Math.max(stride, T.lateralStride)) % 1;
    const sample = sampleClip(clip, this.phase);
    let target = moving ? sample.pose : IDLE_POSE;
    if (state === "jump") target = JUMP_POSE;
    if (state === "fall") target = FALL_POSE;
    if (state === "downed") target = DOWNED_POSE;
    if (kneeling) target = KNEEL_POSE;
    const landing = this.landingStrength * this.landingRemaining / T.landingDuration;
    const targetDrop = input.downed ? -T.downedPelvisDrop : state === "jump" || state === "fall" ? 0
      : kneeling ? -T.kneelPelvisDrop : input.crouching ? -T.crouchPelvisDrop : moving ? -(run ? T.runPelvisDrop : T.walkPelvisDrop) : -0.015;
    const maxDrop = kneeling ? T.kneelPelvisDrop : state === "landing" ? T.landingMaxPelvisDrop : T.maxPelvisDrop;
    this.pelvisOffset += ((state === "downed" ? targetDrop : Math.max(-maxDrop, targetDrop - landing * T.landingPelvisCompression)) - this.pelvisOffset) * (state === "crouch" ? stanceBlend : blend);
    this.pelvisBack += ((input.downed ? 0 : kneeling ? T.kneelPelvisBack : input.crouching ? T.crouchPelvisBack : run ? T.runPelvisBack : landing * T.landingPelvisBack) - this.pelvisBack) * stanceBlend;
    const targetPelvisPitch = input.downed ? T.downedPelvisPitch
      : input.crouching && moving && input.grounded ? -forward * T.crouchMovementPelvisPitch : 0;
    this.pelvisPitch += (targetPelvisPitch - this.pelvisPitch) * stanceBlend;
    this.currentPose = blendJointPoses(this.currentPose, target, blend);
    const pose: JointPose = { ...this.currentPose };
    const chest = pose.chest ?? ZERO;
    const directionLean = moving && input.grounded && !input.downed
      ? forward * (input.crouching ? T.crouchMovementTorsoLean : T.movementTorsoLean) : 0;
    const targetLean = forward < -0.1 && moving && input.grounded && !input.downed
      ? -forward * T.movementTorsoLean - chest.x : -directionLean;
    this.movementLean += (targetLean - this.movementLean) * stanceBlend;
    const targetSideLean = moving && input.grounded && !input.downed
      ? -right * (input.crouching ? T.crouchMovementTorsoSideLean : T.movementTorsoSideLean) : 0;
    this.movementSideLean += (targetSideLean - this.movementSideLean) * stanceBlend;
    pose.chest = { ...chest, x: chest.x + this.movementLean - landing * 0.12, z: chest.z + this.movementSideLean };
    if (!moving && !input.downed) pose.chest.x += Math.sin(this.clock * 1.7) * 0.01;
    const armed = !input.downed && input.armed !== false && (input.armed || input.aiming);
    this.aimWeight += ((armed ? 1 : 0) - this.aimWeight) * blend;
    if (this.aimWeight > 0.001) {
      const pitch = clamp(input.pitch ?? 0, -1.5, 1.5);
      const aimPose = { ...AIM_POSE,
        "upper-arm-right": { x: 0.5 + pitch * 0.6, y: 0.35, z: 0.08 },
        "lower-arm-right": { x: 1.7, y: 0, z: 0 },
        "hand-right": { x: -0.3, y: 0, z: 0 },
      };
      Object.assign(pose, blendJointPoses(pose, { ...pose, ...aimPose }, this.aimWeight));
      pose.chest = { ...(pose.chest ?? ZERO), x: clamp((pose.chest?.x ?? 0) + pitch * 0.25 * this.aimWeight, -0.4, 0.7) };
      pose.head = { ...(pose.head ?? ZERO), x: clamp((input.pitch ?? 0) * 0.5, -0.6, 0.7) };
    }
    for (const [name, reaction] of Object.entries(this.reactions)) {
      const part = name as RagdollPartName, original = pose[part] ?? ZERO;
      pose[part] = limitAngles(part, { x: original.x + reaction.x, y: original.y, z: original.z + reaction.z });
      this.reactions[part] = { x: reaction.x * Math.exp(-dt * T.reactionRecovery), y: 0, z: reaction.z * Math.exp(-dt * T.reactionRecovery) };
    }
    let transforms = forwardKinematics(position, input.yaw, this.pelvisOffset, pose, this.pelvisBack, this.pelvisPitch);
    const weaponRotation = armed ? multiply(quaternion({ x: 0, y: -requestedYaw, z: 0 }), quaternion({ x: input.pitch ?? 0, y: 0, z: 0 })) : undefined;
    if (armed && this.aimWeight > 0.9) {
      const shoulder = add(transforms.chest.position, rotate(transforms.chest.rotation, { x: -0.25, y: 0.17, z: 0 }));
      const grip = add(transforms["hand-right"].position, rotate(weaponRotation!, { x: -0.02, y: 0, z: -0.05 }));
      const d = rotate(conjugate(transforms.chest.rotation), subtract(grip, shoulder));
      const upper = 1.44 - 1.15, lower = 1.15 - 0.862;
      const distance = clamp(length(d), 0.05, upper + lower - 0.001);
      const bend = Math.acos(clamp((upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance), -1, 1));
      pose["upper-arm-left"] = limitAngles("upper-arm-left", {
        x: Math.atan2(Math.hypot(d.x, d.z), -d.y) - bend,
        y: Math.atan2(-d.x, -d.z), z: 0,
      });
      pose["lower-arm-left"] = { x: Math.acos(clamp((distance ** 2 - upper ** 2 - lower ** 2) / (2 * upper * lower), -1, 1)), y: 0, z: 0 };
    }
    if (input.grounded && !input.downed) {
      const footMotion = input.crouching && !moving && this.crouchTravel ? this.crouchTravel : { forward, right, stride };
      const movingFeet = moving || input.crouching && this.toeWeight > 0.001;
      const footBlend = input.crouching ? this.toeWeight : 1;
      const lateral = sampleClip(footMotion.right < 0 ? STRAFE_LEFT_CLIP : STRAFE_RIGHT_CLIP, this.phase);
      const lateralWeight = Math.abs(footMotion.right) / Math.max(Math.abs(footMotion.forward) + Math.abs(footMotion.right), 1e-5);
      for (const side of ["left", "right"] as const) {
        const key = movingFeet ? sample[side] : { x: side === "left" ? -0.095 : 0.095, y: 0, z: -0.04 };
        const travel = (key.z + 0.04) * (footMotion.stride / baseStride) * footBlend;
        const sideKey = lateral[side];
        const local = {
          x: movingFeet ? key.x + (sideKey.x - key.x) * footMotion.stride / T.lateralStride * Math.abs(footMotion.right) * footBlend : key.x,
          y: !moving && this.turnRemaining > 0 && this.turnSide === side
            ? turnStepHeight(1 - this.turnRemaining / T.turnStepDuration)
            : (key.y + (movingFeet ? sideKey.y - key.y : 0) * lateralWeight) * footBlend,
          z: -0.04 + travel * footMotion.forward - this.toeWeight * T.crouchToePlant -
            (side === "left" ? this.kneelWeight * T.kneelLeadFootForward : 0),
        };
        const desired = add(position, rotate(quaternion({ x: 0, y: -input.yaw, z: 0 }), local));
        const interval = clip.contact[side];
        const stance = (kneeling ? side === "left" && this.kneelWeight > 0.9
          : (!moving || (this.phase >= interval[0] && this.phase < interval[1]))) &&
          !(side === "right" && this.kneelWeight > 0.001) &&
          !(this.turnRemaining > 0 && this.turnSide === side);
        const contact = this.contacts[side];
        contact.soleForward = this.toeWeight * T.crouchToePlant;
        const sole = queries ? updateFootContact(contact, desired, stance, input.yaw, dt, queries) : desired;
        let solved = solveLeg(side, transforms, sole, contact.support?.normal ?? { x: 0, y: 1, z: 0 }, contact.support ? contact.yaw : input.yaw, contact.soleForward);
        if (solved.error > T.reachTolerance && contact.support) {
          releaseContact(contact);
          solved = solveLeg(side, transforms, desired, { x: 0, y: 1, z: 0 }, input.yaw, contact.soleForward);
        }
        Object.assign(pose, side === "right" && this.kneelWeight > 0.001
          ? blendJointPoses(solved.joints, { ...solved.joints,
            "upper-leg-right": KNEEL_POSE["upper-leg-right"],
            "lower-leg-right": KNEEL_POSE["lower-leg-right"],
            "foot-right": KNEEL_POSE["foot-right"],
          }, kneelBlend) : solved.joints);
      }
    } else this.clearContacts();
    transforms = forwardKinematics(position, input.yaw, this.pelvisOffset, pose, this.pelvisBack, this.pelvisPitch);
    for (const side of ["left", "right"] as const) {
      for (const part of [`upper-leg-${side}`, `lower-leg-${side}`, `foot-${side}`] as const) this.currentPose[part] = pose[part];
    }
    this.turnRemaining = Math.max(0, this.turnRemaining - dt);
    this.currentState = state;
    this.landingRemaining = Math.max(0, this.landingRemaining - dt);
    return { state, pose, transforms, speed, forward, right, phase: this.phase, pelvisOffset: this.pelvisOffset, contacts: this.contacts, weaponRotation, discontinuity: Boolean(discontinuity) };
  }
}
