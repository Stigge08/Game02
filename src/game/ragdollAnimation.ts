import type { RagdollPartName } from "../../shared/ragdolls.js";
import { PUNCH } from "../../shared/melee.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import {
  WALK_CLIP, FAST_WALK_CLIP, RUN_CLIP, CROUCH_CLIP, IDLE_POSE, KNEEL_POSE, READY_POSE, AIM_POSE, LOW_READY_POSE, JUMP_POSE, FALL_POSE, DOWNED_POSE,
  sampleClip, blendClipSamples, blendJointPoses, type FootSide,
  STRAFE_LEFT_CLIP, STRAFE_RIGHT_CLIP,
  WALK_SIDE_LEFT_CLIP, WALK_SIDE_RIGHT_CLIP, FAST_SIDE_LEFT_CLIP, FAST_SIDE_RIGHT_CLIP,
  RUN_SIDE_LEFT_CLIP, RUN_SIDE_RIGHT_CLIP, CROUCH_SIDE_LEFT_CLIP, CROUCH_SIDE_RIGHT_CLIP,
  turnStepHeight,
} from "./characterAnimationClips.js";
import {
  forwardKinematics, quaternion, rotate, add, subtract, length, clamp, ZERO, limitAngles,
  multiply, conjugate, type Quaternion,
  type JointAngles, type JointPose, type Vector, type CharacterPose,
} from "./characterPose.js";
import {
  newFootContact, releaseContact, updateFootContact, solveLeg, footSole,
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
  supportGrip?: Vector;
  grounded: boolean;
  inPlace?: boolean;
  crouching?: boolean;
  downed?: boolean;
  punchElapsed?: number;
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
const IMPACT_RECOIL_PEAK = 0.043;
const IMPACT_RECOIL_DURATION = 0.32;

export function samplePunch(elapsed: number) {
  const impact = PUNCH.windupSeconds;
  const smooth = (start: number, end: number) => {
    const t = clamp((elapsed - start) / (end - start), 0, 1);
    return t * t * (3 - 2 * t);
  };
  return {
    guard: smooth(0, impact * 0.48) * (1 - smooth(0.35, PUNCH.durationSeconds)),
    coil: smooth(0, impact * 0.46) * (1 - smooth(impact * 0.46, impact)),
    drive: smooth(impact * 0.46, impact) * (1 - smooth(impact + 0.025, 0.34)),
  };
}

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
  private readonly impactReactions = new Map<RagdollPartName, { offset: JointAngles; elapsed: number }>();
  private aimWeight = 0;
  private adsWeight = 0;
  private sprintWeight = 0;
  private runWeight = 0;
  private previousTransforms?: CharacterPose;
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
    this.impactReactions.clear();
    this.aimWeight = 0;
    this.adsWeight = 0;
    this.sprintWeight = 0;
    this.runWeight = 0;
    this.previousTransforms = undefined;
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

  reactToImpact(part: RagdollPartName, impulse: Vector, yaw: number): void {
    const local = rotate(quaternion({ x: 0, y: yaw, z: 0 }), impulse);
    const struck = part === "pelvis" ? "chest" : part;
    const torso = struck === "chest" || struck === "head";
    const strength = clamp(length(impulse) / PUNCH.limbImpulse, 0, 1);
    const pitch = struck.startsWith("lower-leg") ? -0.62 * strength
      : struck.startsWith("lower-arm") ? 0.62 * strength
      : clamp((torso ? local.z : -local.z) * 0.036 - 0.12 * strength, -0.66, 0.66);
    this.impactReactions.set(struck, { offset: {
      x: pitch, y: 0, z: clamp((torso ? -local.x : local.x) * 0.024, -0.42, 0.42),
    }, elapsed: 0 });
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
    const usesRootTravel = input.position !== undefined && !input.inPlace;
    const distance = discontinuity ? 0 : usesRootTravel
      ? Math.hypot(relativeDisplacement.x, relativeDisplacement.z)
      : Math.hypot(input.velocity.x, input.velocity.z) * dt;
    const speed = dt > 0 ? distance / dt : 0;
    this.previousPosition = { ...position };
    this.clock += dt;
    const vx = usesRootTravel && dt > 0 ? relativeDisplacement.x / dt : input.velocity.x;
    const vz = usesRootTravel && dt > 0 ? relativeDisplacement.z / dt : input.velocity.z;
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
    const airborne = state === "jump" || state === "fall";
    const kneeling = input.crouching === true && input.grounded && !input.downed && !moving;
    if (kneeling !== this.kneeling) this.clearContacts();
    this.kneeling = kneeling;
    const blend = 1 - Math.exp(-dt * T.blendRate);
    const stanceBlend = 1 - Math.exp(-dt * (state === "crouch" ? T.crouchStanceBlendRate : T.stanceBlendRate));
    this.kneelWeight += ((kneeling ? 1 : 0) - this.kneelWeight) * stanceBlend;
    const kneelBlend = this.kneelWeight * this.kneelWeight * (3 - 2 * this.kneelWeight);
    this.toeWeight += ((input.crouching && input.grounded && !input.downed && moving ? 1 : 0) - this.toeWeight) * stanceBlend;
    const clip = input.crouching ? CROUCH_CLIP : run ? RUN_CLIP : WALK_CLIP;
    const fastWalk = clamp((speed - T.fastWalkStartSpeed) / (T.fastWalkFullSpeed - T.fastWalkStartSpeed), 0, 1);
    const fastSide = clamp((speed - T.sideBlendStartSpeed) / (T.sideBlendFullSpeed - T.sideBlendStartSpeed), 0, 1);
    this.runWeight += ((run && moving && input.grounded && !input.crouching && !input.downed ? 1 : 0) - this.runWeight) * blend;
    const walkStride = T.walkStride + (T.fastWalkStride - T.walkStride) * fastWalk;
    const baseStride = input.crouching ? T.crouchStride : walkStride + (T.runStride - walkStride) * this.runWeight;
    const walkSideStride = T.walkSideStride + (T.fastWalkSideStride - T.walkSideStride) * fastSide;
    const sideStride = walkSideStride + (T.runSideStride - walkSideStride) * this.runWeight;
    const directionSum = Math.abs(forward) + Math.abs(right);
    const stride = input.crouching
      ? baseStride * Math.abs(forward) + T.lateralStride * Math.abs(right) +
        (T.crouchStraightStride - T.crouchStride) * Math.max(0, Math.abs(forward) - Math.abs(right)) +
        (T.crouchSideStride - T.lateralStride) * Math.max(0, Math.abs(right) - Math.abs(forward))
      : (baseStride * Math.abs(forward) + sideStride * Math.abs(right)) / Math.max(directionSum, 1e-5);
    if (!input.crouching || discontinuity) this.crouchTravel = undefined;
    else if (moving) this.crouchTravel = { forward, right, stride };
    if (moving && input.grounded && !input.downed && !discontinuity) this.phase = (this.phase + distance / Math.max(stride, T.lateralStride)) % 1;
    const sample = input.crouching ? sampleClip(clip, this.phase) : blendClipSamples(
      blendClipSamples(sampleClip(WALK_CLIP, this.phase), sampleClip(FAST_WALK_CLIP, this.phase), fastWalk),
      sampleClip(RUN_CLIP, this.phase), this.runWeight);
    let target = moving ? sample.pose : IDLE_POSE;
    if (state === "jump") target = JUMP_POSE;
    if (state === "fall") target = FALL_POSE;
    if (state === "downed") target = DOWNED_POSE;
    if (kneeling) target = KNEEL_POSE;
    const punching = input.punchElapsed !== undefined && !input.downed;
    const armed = !punching && !input.downed && input.armed !== false && (input.armed || input.aiming);
    const loweredSprint = armed && state === "run" && !input.aiming;
    if (loweredSprint) target = { ...target, ...LOW_READY_POSE };
    const lateralWeight = Math.abs(right) / Math.max(directionSum, 1e-5);
    const fastStance = Math.max(fastWalk, fastSide * lateralWeight);
    const walkDrop = T.walkPelvisDrop + (T.fastWalkPelvisDrop - T.walkPelvisDrop) * fastStance;
    const landing = this.landingStrength * this.landingRemaining / T.landingDuration;
    const targetDrop = input.downed ? -T.downedPelvisDrop : state === "jump" || state === "fall" ? 0
      : kneeling ? -T.kneelPelvisDrop : input.crouching ? -T.crouchPelvisDrop : moving
        ? -(walkDrop + (T.runPelvisDrop - walkDrop) * this.runWeight) : -0.015;
    const maxDrop = kneeling ? T.kneelPelvisDrop : state === "landing" ? T.landingMaxPelvisDrop : T.maxPelvisDrop;
    this.pelvisOffset += ((state === "downed" ? targetDrop : Math.max(-maxDrop, targetDrop - landing * T.landingPelvisCompression)) - this.pelvisOffset) * (state === "crouch" ? stanceBlend : blend);
    this.pelvisBack += ((input.downed ? 0 : kneeling ? T.kneelPelvisBack : input.crouching ? T.crouchPelvisBack
      : moving ? (run ? T.runPelvisBack : T.walkPelvisBack) : landing * T.landingPelvisBack) - this.pelvisBack) * stanceBlend;
    const targetPelvisPitch = input.downed ? T.downedPelvisPitch
      : airborne && moving ? -forward * T.airbornePelvisPitch
      : input.crouching && moving && input.grounded ? -forward * T.crouchMovementPelvisPitch : 0;
    this.pelvisPitch += (targetPelvisPitch - this.pelvisPitch) * stanceBlend;
    this.currentPose = blendJointPoses(this.currentPose, target, blend);
    const pose: JointPose = { ...this.currentPose };
    const chest = pose.chest ?? ZERO;
    const canLean = moving && (input.grounded || airborne) && !input.downed;
    const leanStrength = airborne ? T.airborneTorsoLean : input.crouching ? T.crouchMovementTorsoLean : T.movementTorsoLean;
    const directionLean = canLean ? forward * leanStrength : 0;
    const targetLean = forward < -0.1 && canLean ? -forward * leanStrength - chest.x : -directionLean;
    this.movementLean += (targetLean - this.movementLean) * stanceBlend;
    const targetSideLean = canLean
      ? -right * (input.crouching && !airborne ? T.crouchMovementTorsoSideLean : T.movementTorsoSideLean) : 0;
    this.movementSideLean += (targetSideLean - this.movementSideLean) * stanceBlend;
    pose.chest = { ...chest, x: chest.x + this.movementLean - landing * 0.12, z: chest.z + this.movementSideLean };
    if (!moving && !input.downed) pose.chest.x += Math.sin(this.clock * 1.7) * 0.01;
    this.aimWeight += ((armed && !loweredSprint ? 1 : 0) - this.aimWeight) * blend;
    this.adsWeight += ((armed && input.aiming ? 1 : 0) - this.adsWeight) * blend;
    this.sprintWeight += ((loweredSprint ? 1 : 0) - this.sprintWeight) * blend;
    const lowReady = input.supportGrip ? Math.max(0, this.aimWeight - this.adsWeight) : 0;
    const aimPitchWeight = input.supportGrip ? this.adsWeight : 1;
    const weaponPitch = (input.pitch ?? 0) * aimPitchWeight;
    if (this.aimWeight > 0.001) {
      const pitch = clamp(input.pitch ?? 0, -1.5, 1.5) * aimPitchWeight;
      const aimPose = blendJointPoses(READY_POSE, AIM_POSE, this.adsWeight);
      aimPose["upper-arm-right"] = { ...aimPose["upper-arm-right"]!, x: aimPose["upper-arm-right"]!.x + pitch * 0.6 };
      Object.assign(pose, blendJointPoses(pose, { ...pose, ...aimPose }, this.aimWeight));
      pose.chest = { ...(pose.chest ?? ZERO), x: clamp((pose.chest?.x ?? 0) +
        pitch * 0.25 * this.aimWeight - T.aimTorsoLean * this.adsWeight, -0.4, 0.7) };
      pose.head = { ...(pose.head ?? ZERO), x: clamp((input.pitch ?? 0) * 0.5 - pose.chest.x * this.adsWeight, -0.6, 0.7),
        z: T.aimHeadTilt * this.adsWeight };
    }
    const sprintCarry = input.supportGrip ? this.sprintWeight : 0;
    if (armed && input.supportGrip && pose["lower-arm-right"] && pose["upper-arm-right"]) {
      // Bring the primary grip inward and back so both hands can reach the rifle across the chest.
      const upper = pose["upper-arm-right"], lower = pose["lower-arm-right"];
      const carry = Math.min(1, this.aimWeight + sprintCarry);
      pose["upper-arm-right"] = {
        x: upper.x + 0.15 * sprintCarry - 0.43 * lowReady,
        y: upper.y + 0.36 * carry,
        z: upper.z + 0.04 * this.adsWeight,
      };
      pose["lower-arm-right"] = {
        ...lower,
        x: lower.x + (0.38 - 0.25 * this.adsWeight) * this.aimWeight + 0.99 * sprintCarry + 0.10 * lowReady,
      };
    }
    if (punching && input.punchElapsed !== undefined) {
      const { guard, coil, drive } = samplePunch(input.punchElapsed);
      Object.assign(pose, blendJointPoses(pose, { ...pose,
        "upper-arm-right": { x: 0.66 - 0.49 * coil + 0.98 * drive, y: 0.16 - 0.27 * drive, z: 0.14 + 0.32 * coil },
        "lower-arm-right": { x: 1.65 + 0.38 * coil - 1.49 * drive, y: 0, z: 0 },
        "upper-arm-left": { x: 0.78 - 0.2 * drive, y: -0.13, z: -0.12 },
        "lower-arm-left": { x: 1.67, y: 0, z: 0 },
      }, guard));
      pose.chest = { x: (pose.chest?.x ?? 0) + 0.13 * coil - 0.24 * drive,
        y: (pose.chest?.y ?? 0) + 0.34 * coil - 0.52 * drive, z: (pose.chest?.z ?? 0) - 0.09 * drive };
      pose.head = { ...(pose.head ?? ZERO), y: (pose.head?.y ?? 0) - 0.2 * coil + 0.26 * drive };
    }
    for (const [name, reaction] of Object.entries(this.reactions)) {
      const part = name as RagdollPartName, original = pose[part] ?? ZERO;
      pose[part] = limitAngles(part, { x: original.x + reaction.x, y: original.y, z: original.z + reaction.z });
      this.reactions[part] = { x: reaction.x * Math.exp(-dt * T.reactionRecovery), y: 0, z: reaction.z * Math.exp(-dt * T.reactionRecovery) };
    }

    let transforms = forwardKinematics(position, input.yaw, this.pelvisOffset, pose, this.pelvisBack, this.pelvisPitch);
    const weaponRotation = armed ? multiply(quaternion({ x: 0, y: -requestedYaw + 0.78 * sprintCarry + 0.45 * lowReady, z: 0 }),
      quaternion({ x: weaponPitch - T.sprintWeaponLowerAngle * this.sprintWeight - 0.26 * lowReady, y: 0, z: 0 })) : undefined;
    if (armed) {
      const shoulder = add(transforms.chest.position, rotate(transforms.chest.rotation, { x: -0.25, y: 0.17, z: 0 }));
      const grip = add(transforms["hand-right"].position, rotate(weaponRotation!, input.supportGrip ?? { x: -0.02, y: 0, z: -0.05 }));
      const d = rotate(conjugate(transforms.chest.rotation), subtract(grip, shoulder));
      const upper = 1.44 - 1.15;
      // The authored socket targets the palm center; the fallback offsets target the wrist.
      const lower = 1.15 - (input.supportGrip ? 0.8 : 0.862);
      const distance = clamp(length(d), 0.05, upper + lower - 0.001);
      const bend = Math.acos(clamp((upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance), -1, 1));
      pose["upper-arm-left"] = limitAngles("upper-arm-left", {
        x: Math.atan2(Math.hypot(d.x, d.z), -d.y) - bend,
        y: Math.atan2(-d.x, -d.z), z: 0,
      });
      pose["lower-arm-left"] = { x: Math.acos(clamp((distance ** 2 - upper ** 2 - lower ** 2) / (2 * upper * lower), -1, 1)), y: 0, z: 0 };
    }
    if (input.grounded && !input.downed) {
      // Planted world contacts would pin the planted foot in a treadmill pose.
      const steppingInPlace = input.inPlace && moving;
      const footQueries = steppingInPlace ? undefined : queries;
      if (steppingInPlace) this.clearContacts();
      const footMotion = input.crouching && !moving && this.crouchTravel ? this.crouchTravel : { forward, right, stride };
      const movingFeet = moving || input.crouching && this.toeWeight > 0.001;
      const footBlend = input.crouching ? this.toeWeight : 1;
      const leftward = footMotion.right < 0;
      const legacySide = sampleClip(leftward ? STRAFE_LEFT_CLIP : STRAFE_RIGHT_CLIP, this.phase);
      const crouchSide = sampleClip(leftward ? CROUCH_SIDE_LEFT_CLIP : CROUCH_SIDE_RIGHT_CLIP, this.phase);
      const crouchSideWeight = Math.max(0, Math.abs(footMotion.right) - Math.abs(footMotion.forward));
      const lateral = input.crouching ? blendClipSamples(legacySide, crouchSide, crouchSideWeight) : blendClipSamples(
        blendClipSamples(sampleClip(leftward ? WALK_SIDE_LEFT_CLIP : WALK_SIDE_RIGHT_CLIP, this.phase),
          sampleClip(leftward ? FAST_SIDE_LEFT_CLIP : FAST_SIDE_RIGHT_CLIP, this.phase), fastSide),
        sampleClip(leftward ? RUN_SIDE_LEFT_CLIP : RUN_SIDE_RIGHT_CLIP, this.phase), this.runWeight);
      const lateralWeight = Math.abs(footMotion.right) / Math.max(Math.abs(footMotion.forward) + Math.abs(footMotion.right), 1e-5);
      const walkStance = WALK_CLIP.contact.left[1] + (FAST_WALK_CLIP.contact.left[1] - WALK_CLIP.contact.left[1]) * fastWalk;
      const forwardStance = input.crouching ? CROUCH_CLIP.contact.left[1]
        : walkStance + (RUN_CLIP.contact.left[1] - walkStance) * this.runWeight;
      const walkSideStance = WALK_SIDE_RIGHT_CLIP.contact.left[1] +
        (FAST_SIDE_RIGHT_CLIP.contact.left[1] - WALK_SIDE_RIGHT_CLIP.contact.left[1]) * fastSide;
      const sideStance = input.crouching ? STRAFE_RIGHT_CLIP.contact.left[1] +
        (CROUCH_SIDE_RIGHT_CLIP.contact.left[1] - STRAFE_RIGHT_CLIP.contact.left[1]) * crouchSideWeight
        : walkSideStance + (RUN_SIDE_RIGHT_CLIP.contact.left[1] - walkSideStance) * this.runWeight;
      const stanceLength = forwardStance + (sideStance - forwardStance) * lateralWeight;
      for (const side of ["left", "right"] as const) {
        const contact = this.contacts[side];
        const soleForward = !input.crouching && movingFeet ? T.crouchToePlant : this.toeWeight * T.crouchToePlant;
        const soleSide = (side === "left" ? T.footSidePlant : -T.footSidePlant) *
          (input.crouching ? crouchSideWeight * footBlend : movingFeet ? lateralWeight : 0);
        if (!input.crouching && Math.hypot(soleForward - contact.soleForward, soleSide - contact.soleSide) > T.reachTolerance) releaseContact(contact);
        contact.soleForward = soleForward;
        contact.soleSide = soleSide;
        const key = movingFeet ? sample[side] : { x: side === "left" ? -0.095 : 0.095, y: 0, z: -0.04 };
        const travel = (key.z + 0.04) * (footMotion.stride / baseStride) * footBlend;
        const sideKey = lateral[side];
        const sideTravel = input.crouching
          ? (legacySide[side].x - key.x) * footMotion.stride / T.lateralStride * (1 - crouchSideWeight) +
            (crouchSide[side].x - key.x) * footMotion.stride / T.crouchSideStride * crouchSideWeight
          : (sideKey.x - key.x) * footMotion.stride / sideStride;
        const local = {
          x: (movingFeet ? key.x + sideTravel * Math.abs(footMotion.right) * footBlend : key.x) + soleSide,
          y: !moving && this.turnRemaining > 0 && this.turnSide === side
            ? turnStepHeight(1 - this.turnRemaining / T.turnStepDuration)
            : (key.y + (movingFeet ? sideKey.y - key.y : 0) * lateralWeight) * footBlend,
          z: -0.04 + travel * footMotion.forward - soleForward -
            (side === "left" ? this.kneelWeight * T.kneelLeadFootForward : 0),
        };
        let desired = add(position, rotate(quaternion({ x: 0, y: -input.yaw, z: 0 }), local));
        const start = side === "left" ? 0 : 0.5;
        const stance = (kneeling ? side === "left" && this.kneelWeight > 0.9
          : (!moving || (this.phase >= start && this.phase < start + stanceLength))) &&
          !(side === "right" && this.kneelWeight > 0.001) &&
          !(this.turnRemaining > 0 && this.turnSide === side);
        const changingGait = state !== this.currentState && (state === "walk" || state === "run") &&
          (this.currentState === "walk" || this.currentState === "run");
        if ((!stance || changingGait && !contact.support) && !discontinuity && this.previousTransforms && !input.crouching) {
          const previous = add(footSole(this.previousTransforms[`foot-${side}`], soleForward, soleSide), displacement);
          const swingBlend = 1 - Math.exp(-dt * T.swingBlendRate);
          desired = { x: previous.x + (desired.x - previous.x) * swingBlend,
            y: previous.y + (desired.y - previous.y) * swingBlend,
            z: previous.z + (desired.z - previous.z) * swingBlend };
        }
        const sole = footQueries ? updateFootContact(contact, desired, stance, input.yaw, dt, footQueries) : desired;
        let solved = solveLeg(side, transforms, sole, contact.support?.normal ?? { x: 0, y: 1, z: 0 }, contact.support ? contact.yaw : input.yaw, contact.soleForward, contact.soleSide);
        if (solved.error > T.reachTolerance && contact.support) {
          releaseContact(contact);
          solved = solveLeg(side, transforms, desired, { x: 0, y: 1, z: 0 }, input.yaw, contact.soleForward, contact.soleSide);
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
    this.previousTransforms = transforms;
    // Apply this after grip and foot IK so the struck joint can briefly break the pose.
    if (this.impactReactions.size > 0) {
      for (const [part, reaction] of this.impactReactions) {
        reaction.elapsed += dt;
        if (reaction.elapsed >= IMPACT_RECOIL_DURATION) {
          this.impactReactions.delete(part);
          continue;
        }
        const rise = clamp(reaction.elapsed / IMPACT_RECOIL_PEAK, 0, 1);
        const decay = 1 - clamp((reaction.elapsed - IMPACT_RECOIL_PEAK) / (IMPACT_RECOIL_DURATION - IMPACT_RECOIL_PEAK), 0, 1);
        const weight = rise * decay * decay;
        const original = pose[part] ?? ZERO;
        pose[part] = limitAngles(part, { x: original.x + reaction.offset.x * weight, y: original.y,
          z: original.z + reaction.offset.z * weight });
      }
      transforms = forwardKinematics(position, input.yaw, this.pelvisOffset, pose, this.pelvisBack, this.pelvisPitch);
    }
    this.landingRemaining = Math.max(0, this.landingRemaining - dt);
    return { state, pose, transforms, speed, forward, right, phase: this.phase, pelvisOffset: this.pelvisOffset, contacts: this.contacts, weaponRotation, discontinuity: Boolean(discontinuity) };
  }
}
