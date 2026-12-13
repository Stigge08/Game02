import type { RagdollPartName } from "../../shared/ragdolls.js";

export type RagdollAnimationState = "idle" | "walk" | "run" | "crouch" | "jump" | "fall" | "landing";
export type RagdollJointAngles = { x: number; y: number; z: number };
export type RagdollAnimationPose = Partial<Record<RagdollPartName, RagdollJointAngles>>;
export type RagdollMovementInput = {
  velocity: { x: number; y: number; z: number };
  yaw: number;
  grounded: boolean;
  crouching?: boolean;
};
export type RagdollAnimationFrame = {
  state: RagdollAnimationState;
  pose: RagdollAnimationPose;
  speed: number;
  forward: number;
  right: number;
};

export const RAGDOLL_ANIMATION_TUNING = {
  runSpeed: 6.2,
  movementDeadZone: 0.18,
  landingDuration: 0.22,
  blendRate: 14,
  gaitRatePerSpeed: 1.35,
  idleGaitRate: 1.2,
} as const;

const ANIMATED_JOINTS: readonly RagdollPartName[] = [
  "chest", "head",
  "upper-arm-left", "lower-arm-left", "hand-left",
  "upper-arm-right", "lower-arm-right", "hand-right",
  "upper-leg-left", "lower-leg-left", "foot-left",
  "upper-leg-right", "lower-leg-right", "foot-right",
];

const ZERO: RagdollJointAngles = { x: 0, y: 0, z: 0 };

function zeroPose(): RagdollAnimationPose {
  return Object.fromEntries(ANIMATED_JOINTS.map((part) => [part, { ...ZERO }])) as RagdollAnimationPose;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function poseFor(
  state: RagdollAnimationState,
  phase: number,
  speed: number,
  forward: number,
  right: number,
): RagdollAnimationPose {
  const pose = zeroPose();
  const set = (part: RagdollPartName, x: number, y = 0, z = 0) => {
    pose[part] = { x, y, z };
  };
  const lean = -right * 0.14;
  const backward = forward < -0.2 ? -1 : 1;

  if (state === "idle") {
    set("chest", Math.sin(phase) * 0.025, 0, lean * 0.25);
    set("head", -Math.sin(phase) * 0.018, 0, -lean * 0.2);
    set("upper-arm-left", 0.04, 0, -0.04);
    set("upper-arm-right", 0.04, 0, 0.04);
    set("lower-arm-left", 0.22);
    set("lower-arm-right", 0.22);
    set("upper-leg-left", 0, 0, -right * 0.04);
    set("upper-leg-right", 0, 0, right * 0.04);
    return pose;
  }

  if (state === "jump") {
    set("chest", -0.12, 0, lean);
    set("head", 0.04, 0, -lean * 0.3);
    set("upper-arm-left", -0.58, 0, -0.38);
    set("upper-arm-right", -0.58, 0, 0.38);
    set("lower-arm-left", 0.82);
    set("lower-arm-right", 0.82);
    set("upper-leg-left", 0.42);
    set("upper-leg-right", 0.42);
    set("lower-leg-left", -0.92);
    set("lower-leg-right", -0.92);
    set("foot-left", 0.18);
    set("foot-right", 0.18);
    return pose;
  }

  if (state === "fall") {
    set("chest", 0.12, 0, lean);
    set("head", -0.04);
    set("upper-arm-left", 0.08, 0, -0.72);
    set("upper-arm-right", 0.08, 0, 0.72);
    set("lower-arm-left", 0.55);
    set("lower-arm-right", 0.55);
    set("upper-leg-left", -0.12);
    set("upper-leg-right", -0.12);
    set("lower-leg-left", -0.55);
    set("lower-leg-right", -0.55);
    return pose;
  }

  if (state === "landing") {
    set("chest", -0.32, 0, lean * 0.6);
    set("head", 0.12);
    set("upper-arm-left", -0.42, 0, -0.2);
    set("upper-arm-right", -0.42, 0, 0.2);
    set("lower-arm-left", 0.68);
    set("lower-arm-right", 0.68);
    set("upper-leg-left", 0.42);
    set("upper-leg-right", 0.42);
    set("lower-leg-left", -1.22);
    set("lower-leg-right", -1.22);
    set("foot-left", 0.3);
    set("foot-right", 0.3);
    return pose;
  }

  const moving = speed > RAGDOLL_ANIMATION_TUNING.movementDeadZone;
  const stride = moving ? Math.sin(phase) : 0;
  const crouched = state === "crouch";
  const run = state === "run";
  const strideAmplitude = crouched ? 0.2 : run ? 0.72 : 0.48;
  const kneeFlex = crouched ? 0.28 : run ? 0.82 : 0.52;
  const baseKnee = crouched ? -0.78 : 0;
  // Keep the rearward run swing inside the shared hip limit of -0.5 radians.
  const hipBase = crouched ? 0.34 : run ? 0.28 : 0;
  const legSwing = stride * strideAmplitude * backward;
  const leftKnee = baseKnee - Math.max(0, -stride) * kneeFlex;
  const rightKnee = baseKnee - Math.max(0, stride) * kneeFlex;
  const armSwing = legSwing * -0.62;
  const elbowBend = crouched ? 0.55 : run ? 0.78 : 0.42;

  set("chest", (crouched ? -0.25 : run ? -0.1 : -0.045) + lean * 0.55, 0, lean);
  set("head", crouched ? 0.1 : 0.015, 0, -lean * 0.35);
  set("upper-arm-left", armSwing - (crouched ? 0.22 : 0), 0, -0.08 - right * 0.1);
  set("upper-arm-right", -armSwing - (crouched ? 0.22 : 0), 0, 0.08 - right * 0.1);
  set("lower-arm-left", elbowBend);
  set("lower-arm-right", elbowBend);
  set("hand-left", -0.08);
  set("hand-right", -0.08);
  set("upper-leg-left", hipBase + legSwing, 0, -right * 0.1);
  set("upper-leg-right", hipBase - legSwing, 0, right * 0.1);
  set("lower-leg-left", leftKnee);
  set("lower-leg-right", rightKnee);
  set("foot-left", -leftKnee * 0.18);
  set("foot-right", -rightKnee * 0.18);
  return pose;
}

/**
 * Procedural locomotion for the powered Rapier rig. Joint targets are blended before being sent
 * to Rapier's position motors; death disables this controller and returns the rig to free physics.
 */
export class RagdollAnimationController {
  private phase = 0;
  private wasGrounded = true;
  private landingRemaining = 0;
  private currentPose = zeroPose();
  private currentState: RagdollAnimationState = "idle";

  get state(): RagdollAnimationState {
    return this.currentState;
  }

  reset(): void {
    this.phase = 0;
    this.wasGrounded = true;
    this.landingRemaining = 0;
    this.currentPose = zeroPose();
    this.currentState = "idle";
  }

  update(input: RagdollMovementInput, delta: number): RagdollAnimationFrame {
    const dt = clamp(Number.isFinite(delta) ? delta : 0, 0, 0.05);
    const velocity = input.velocity;
    const speed = Math.hypot(velocity.x, velocity.z);
    const safeSpeed = Math.max(speed, 1e-5);
    const sinYaw = Math.sin(input.yaw);
    const cosYaw = Math.cos(input.yaw);
    const forward = speed > 1e-5 ? (velocity.x * sinYaw - velocity.z * cosYaw) / safeSpeed : 0;
    const right = speed > 1e-5 ? (velocity.x * cosYaw + velocity.z * sinYaw) / safeSpeed : 0;

    if (!input.grounded) {
      this.wasGrounded = false;
    } else {
      if (!this.wasGrounded) this.landingRemaining = RAGDOLL_ANIMATION_TUNING.landingDuration;
      this.wasGrounded = true;
    }

    let state: RagdollAnimationState;
    if (!input.grounded) {
      state = velocity.y > 0.6 ? "jump" : "fall";
    } else if (this.landingRemaining > 0) {
      state = "landing";
    } else if (input.crouching) {
      state = "crouch";
    } else if (speed > RAGDOLL_ANIMATION_TUNING.runSpeed) {
      state = "run";
    } else if (speed > RAGDOLL_ANIMATION_TUNING.movementDeadZone) {
      state = "walk";
    } else {
      state = "idle";
    }

    this.phase += dt * (speed > RAGDOLL_ANIMATION_TUNING.movementDeadZone
      ? Math.max(3.5, speed * RAGDOLL_ANIMATION_TUNING.gaitRatePerSpeed)
      : RAGDOLL_ANIMATION_TUNING.idleGaitRate);
    const targetPose = poseFor(state, this.phase, speed, forward, right);
    const blend = 1 - Math.exp(-dt * RAGDOLL_ANIMATION_TUNING.blendRate);
    for (const part of ANIMATED_JOINTS) {
      const current = this.currentPose[part] ?? ZERO;
      const target = targetPose[part] ?? ZERO;
      this.currentPose[part] = {
        x: current.x + (target.x - current.x) * blend,
        y: current.y + (target.y - current.y) * blend,
        z: current.z + (target.z - current.z) * blend,
      };
    }
    this.currentState = state;
    this.landingRemaining = Math.max(0, this.landingRemaining - dt);
    return { state, pose: this.currentPose, speed, forward, right };
  }
}
