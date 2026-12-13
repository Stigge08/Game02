import type { JointPose, Vector } from "./characterPose.js";
import { ZERO, quaternion, angles, slerp } from "./characterPose.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";

export type FootSide = "left" | "right";
export type ClipKey = {
  phase: number;
  left: Vector;
  right: Vector;
  pose: JointPose;
};
export type MovementClip = { keys: readonly ClipKey[]; contact: Record<FootSide, readonly [number, number]> };

const foot = (x: number, y: number, z: number): Vector => ({ x, y, z });
const arms = (left: number, right: number, elbow: number, lean: number, twist: number): JointPose => ({
  chest: { x: -lean - T.forwardTorsoLean, y: twist, z: 0 },
  head: { x: lean * 0.4, y: -twist * 0.5, z: 0 },
  "upper-arm-left": { x: left, y: 0, z: -0.07 },
  "upper-arm-right": { x: right, y: 0, z: 0.07 },
  "lower-arm-left": { x: elbow, y: 0, z: 0 },
  "lower-arm-right": { x: elbow, y: 0, z: 0 },
});

function authoredGait(stride: number, stance: number, clearance: number, swing: number, elbow: number,
  lean: number, sideOuter?: number): MovementClip {
  const phases = [...new Set([0, stance, 0.5, 0.5 + stance, (1 + stance) / 2,
    ((1 + stance) / 2 + 0.5) % 1, 1])].sort((a, b) => a - b);
  const sampleFoot = (side: FootSide, phase: number): Vector => {
    const p = (phase + (side === "right" ? 0.5 : 0)) % 1;
    const supported = p <= stance + Number.EPSILON * 4;
    const progress = supported ? p / stance : (p - stance) / (1 - stance);
    const stroke = stride * stance;
    const travel = supported ? progress : 1 - progress;
    const height = supported ? 0 : Math.sin(progress * Math.PI) * clearance;
    return sideOuter === undefined
      ? foot(side === "left" ? -0.095 : 0.095, height, -0.04 + stroke * (travel - 0.5))
      : foot(side === "left" ? stroke - sideOuter - stroke * travel : sideOuter - stroke * travel, height, -0.04);
  };
  return {
    contact: { left: [0, stance], right: [0.5, 0.5 + stance] },
    keys: phases.map(phase => ({
      phase, left: sampleFoot("left", phase), right: sampleFoot("right", phase),
      pose: arms(-Math.cos(phase * Math.PI * 2) * swing, Math.cos(phase * Math.PI * 2) * swing,
        elbow, lean, -Math.cos(phase * Math.PI * 2) * swing * 0.15),
    })),
  };
}

function mirrorStrafe(clip: MovementClip): MovementClip {
  const phases = [...new Set([...clip.keys.map(key => (key.phase + 0.5) % 1), 1])].sort((a, b) => a - b);
  return {
    contact: { left: [0, clip.contact.right[1] - 0.5], right: [0.5, 0.5 + clip.contact.left[1]] },
    keys: phases.map(phase => {
      const key = sampleClip(clip, phase + 0.5);
      return { ...key, phase, left: { ...key.right, x: -key.right.x }, right: { ...key.left, x: -key.left.x } };
    }),
  };
}

// Stance travel equals actual root distance; faster gaits recover during longer flight windows.
export const WALK_CLIP = authoredGait(T.walkStride, 0.5, 0.085, 0.24, 0.3, 0.04);
export const FAST_WALK_CLIP = authoredGait(T.fastWalkStride, T.fastWalkStance, 0.13, 0.32, 0.65, 0.07);
export const RUN_CLIP = authoredGait(T.runStride, T.runStance, 0.23, 0.48, 1.1, 0.12);
export const WALK_SIDE_RIGHT_CLIP = authoredGait(T.walkSideStride, 0.5, 0.07, 0.08, 0.45, 0.03, 0.375);
export const WALK_SIDE_LEFT_CLIP = mirrorStrafe(WALK_SIDE_RIGHT_CLIP);
export const FAST_SIDE_RIGHT_CLIP = authoredGait(T.fastWalkSideStride, T.fastWalkSideStance, 0.1, 0.12, 0.65, 0.07, T.sideFootOuter);
export const FAST_SIDE_LEFT_CLIP = mirrorStrafe(FAST_SIDE_RIGHT_CLIP);
export const RUN_SIDE_RIGHT_CLIP = authoredGait(T.runSideStride, T.runSideStance, 0.16, 0.16, 1.1, 0.12, T.sideFootOuter);
export const RUN_SIDE_LEFT_CLIP = mirrorStrafe(RUN_SIDE_RIGHT_CLIP);
export const CROUCH_SIDE_RIGHT_CLIP = authoredGait(T.crouchSideStride, T.crouchSideStance, 0.06, 0.08, 0.6, 0.18, T.crouchSideFootOuter);
export const CROUCH_SIDE_LEFT_CLIP = mirrorStrafe(CROUCH_SIDE_RIGHT_CLIP);
export const CROUCH_CLIP: MovementClip = {
  contact: WALK_CLIP.contact,
  keys: [
    { phase: 0, left: foot(-0.11, 0, -0.16), right: foot(0.11, 0, 0.08), pose: arms(-0.14, 0.08, 0.6, 0.18, -0.035) },
    { phase: 0.25, left: foot(-0.11, 0, -0.04), right: foot(0.11, 0.06, -0.04), pose: arms(-0.04, -0.04, 0.65, 0.16, 0) },
    { phase: 0.5, left: foot(-0.11, 0, 0.08), right: foot(0.11, 0, -0.16), pose: arms(0.08, -0.14, 0.6, 0.18, 0.035) },
    { phase: 0.75, left: foot(-0.11, 0.06, -0.04), right: foot(0.11, 0, -0.04), pose: arms(-0.04, -0.04, 0.65, 0.16, 0) },
    { phase: 1, left: foot(-0.11, 0, -0.16), right: foot(0.11, 0, 0.08), pose: arms(-0.14, 0.08, 0.6, 0.18, -0.035) },
  ],
};

export const STRAFE_RIGHT_CLIP: MovementClip = {
  contact: WALK_CLIP.contact,
  keys: [
    { phase: 0, left: foot(0.015, 0, -0.04), right: foot(-0.015, 0, -0.04), pose: arms(-0.08, 0.08, 0.45, 0.03, -0.02) },
    { phase: 0.25, left: foot(-0.095, 0, -0.04), right: foot(0.095, 0.08, -0.06), pose: arms(0, 0, 0.5, 0.03, 0) },
    { phase: 0.5, left: foot(-0.205, 0, -0.04), right: foot(0.205, 0, -0.04), pose: arms(0.08, -0.08, 0.45, 0.03, 0.02) },
    { phase: 0.75, left: foot(-0.095, 0.08, -0.02), right: foot(0.095, 0, -0.04), pose: arms(0, 0, 0.5, 0.03, 0) },
    { phase: 1, left: foot(0.015, 0, -0.04), right: foot(-0.015, 0, -0.04), pose: arms(-0.08, 0.08, 0.45, 0.03, -0.02) },
  ],
};
export const STRAFE_LEFT_CLIP: MovementClip = {
  contact: WALK_CLIP.contact,
  keys: [
    { phase: 0, left: foot(-0.205, 0, -0.04), right: foot(0.205, 0, -0.04), pose: arms(-0.08, 0.08, 0.45, 0.03, 0.02) },
    { phase: 0.25, left: foot(-0.095, 0, -0.04), right: foot(0.095, 0.08, -0.06), pose: arms(0, 0, 0.5, 0.03, 0) },
    { phase: 0.5, left: foot(0.015, 0, -0.04), right: foot(-0.015, 0, -0.04), pose: arms(0.08, -0.08, 0.45, 0.03, -0.02) },
    { phase: 0.75, left: foot(-0.095, 0.08, -0.02), right: foot(0.095, 0, -0.04), pose: arms(0, 0, 0.5, 0.03, 0) },
    { phase: 1, left: foot(-0.205, 0, -0.04), right: foot(0.205, 0, -0.04), pose: arms(-0.08, 0.08, 0.45, 0.03, 0.02) },
  ],
};

export const TURN_STEP_KEYS = [
  { phase: 0, height: 0 },
  { phase: 0.35, height: 0.065 },
  { phase: 0.65, height: 0.065 },
  { phase: 1, height: 0 },
] as const;

export function turnStepHeight(phase: number): number {
  const index = TURN_STEP_KEYS.findIndex(key => key.phase >= phase);
  if (index <= 0) return 0;
  const a = TURN_STEP_KEYS[index - 1], b = TURN_STEP_KEYS[index];
  const t = (phase - a.phase) / (b.phase - a.phase);
  return a.height + (b.height - a.height) * t * t * (3 - 2 * t);
}

export const IDLE_POSE = arms(0.04, 0.04, 0.25, 0, 0);
export const KNEEL_POSE: JointPose = {
  ...arms(0.15, 0.15, 0.5, 0.08, 0),
  "upper-leg-right": { x: T.kneelHipAngle, y: 0, z: 0 },
  "lower-leg-right": { x: -T.kneelKneeBend, y: 0, z: 0 },
  "foot-right": { x: 0.5, y: 0, z: 0 },
};
export const READY_POSE: JointPose = {
  "upper-arm-right": { x: 0.5, y: 0.35, z: 0.08 },
  "lower-arm-right": { x: 1.7, y: 0, z: 0 },
  "hand-right": { x: -0.3, y: 0, z: 0 },
  "upper-arm-left": { x: 1.05, y: -0.55, z: 0.12 },
  "lower-arm-left": { x: 0.6, y: 0, z: 0 },
};
export const AIM_POSE: JointPose = {
  ...READY_POSE,
  "upper-arm-right": { x: 0.65, y: 0.35, z: 0.08 },
  "lower-arm-right": { x: 1.9, y: 0, z: 0 },
};
export const LOW_READY_POSE: JointPose = {
  "upper-arm-right": { x: 0.25, y: 0.35, z: 0.08 },
  "lower-arm-right": { x: 1.35, y: 0, z: 0 },
  "hand-right": { x: -0.3, y: 0, z: 0 },
  "upper-arm-left": { x: 0.4, y: -0.55, z: 0.12 },
  "lower-arm-left": { x: 1.2, y: 0, z: 0 },
};
export const JUMP_POSE: JointPose = {
  ...arms(-0.5, -0.5, 0.8, 0.06, 0),
  "upper-leg-left": { x: T.jumpHipLift, y: 0, z: 0 },
  "upper-leg-right": { x: T.jumpHipLift, y: 0, z: 0 },
  "lower-leg-left": { x: -T.jumpKneeBend, y: 0, z: 0 },
  "lower-leg-right": { x: -T.jumpKneeBend, y: 0, z: 0 },
};
export const FALL_POSE: JointPose = {
  ...arms(0.15, 0.15, 0.55, 0.08, 0),
  "upper-arm-left": { x: 0.15, y: 0, z: -0.6 },
  "upper-arm-right": { x: 0.15, y: 0, z: 0.6 },
  "upper-leg-left": { x: T.fallHipLift, y: 0, z: 0 },
  "upper-leg-right": { x: T.fallHipLift, y: 0, z: 0 },
  "lower-leg-left": { x: -T.fallKneeBend, y: 0, z: 0 },
  "lower-leg-right": { x: -T.fallKneeBend, y: 0, z: 0 },
};
export const DOWNED_POSE: JointPose = {
  ...arms(T.downedShoulderAngle, T.downedShoulderAngle, T.downedElbowBend, 0.32, 0),
  head: { x: 0.2, y: 0, z: 0 },
  "hand-left": { x: T.downedWristAngle, y: 0, z: 0 },
  "hand-right": { x: T.downedWristAngle, y: 0, z: 0 },
  "upper-leg-left": { x: T.downedHipAngle, y: 0, z: 0 },
  "upper-leg-right": { x: T.downedHipAngle, y: 0, z: 0 },
  "lower-leg-left": { x: -T.downedKneeBend, y: 0, z: 0 },
  "lower-leg-right": { x: -T.downedKneeBend, y: 0, z: 0 },
  "foot-left": { x: 0.5, y: 0, z: 0 },
  "foot-right": { x: 0.5, y: 0, z: 0 },
};

export function blendJointPoses(a: JointPose, b: JointPose, t: number): JointPose {
  const result: JointPose = {};
  for (const part of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const name = part as keyof JointPose;
    result[name] = angles(slerp(quaternion(a[name] ?? ZERO), quaternion(b[name] ?? ZERO), t));
  }

  return result;
}

export function blendClipSamples(a: ClipKey, b: ClipKey, t: number): ClipKey {
  const mix = (from: Vector, to: Vector) => foot(from.x + (to.x - from.x) * t,
    from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t);
  return { phase: a.phase, left: mix(a.left, b.left), right: mix(a.right, b.right),
    pose: blendJointPoses(a.pose, b.pose, t) };
}

export function sampleClip(clip: MovementClip, phase: number): ClipKey {
  const p = ((phase % 1) + 1) % 1;
  const index = clip.keys.findIndex(key => key.phase > p);
  const b = clip.keys[index], a = clip.keys[index - 1];
  const t = (p - a.phase) / (b.phase - a.phase);
  // Swing uses smooth interpolation; stance motion stays linear in traveled distance.
  const sampleFoot = (side: FootSide) => {
    const from = a[side], to = b[side];
    const swing = from.y > 0 || to.y > 0;
    const u = swing ? t * t * (3 - 2 * t) : t;
    return foot(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u, from.z + (to.z - from.z) * u);
  };
  return { phase: p, left: sampleFoot("left"), right: sampleFoot("right"), pose: blendJointPoses(a.pose, b.pose, t) };
}
