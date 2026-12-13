import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import type { RagdollMovementInput } from "./ragdollAnimation.js";

export const ANIMATION_SHOWCASE = [
  { id: "idle", label: "Idle" },
  { id: "aim", label: "Aim / pitch sweep" },
  { id: "walk", label: "Walk forward" },
  { id: "back", label: "Walk backward" },
  { id: "left", label: "Strafe left" },
  { id: "right", label: "Strafe right" },
  { id: "diagonal-left", label: "Diagonal left" },
  { id: "diagonal-right", label: "Diagonal right" },
  { id: "run", label: "Run" },
  { id: "crouch", label: "Crouch idle" },
  { id: "crouch-walk", label: "Crouch walk" },
  { id: "jump", label: "Jump / fall / land" },
  { id: "turn", label: "Turn / replant" },
  { id: "transitions", label: "Idle / walk / run / stop" },
  { id: "downed", label: "Downed / revive" },
  { id: "death", label: "Moving death / respawn" },
] as const;

export type ShowcaseId = typeof ANIMATION_SHOWCASE[number]["id"];
export const SHOWCASE_LAYOUT = { columns: 4, spacing: 4, travel: 1.2 } as const;

export function showcaseOrigin(index: number) {
  return {
    x: (index % SHOWCASE_LAYOUT.columns - 1.5) * SHOWCASE_LAYOUT.spacing,
    y: 0,
    z: (Math.floor(index / SHOWCASE_LAYOUT.columns) - 1.5) * SHOWCASE_LAYOUT.spacing,
  };
}

export function sampleShowcase(id: ShowcaseId, time: number): {
  input: RagdollMovementInput & { position: { x: number; y: number; z: number } };
  dead: boolean;
} {
  const input = {
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: Math.PI,
    pitch: 0,
    grounded: true,
    armed: true,
    aiming: false,
    crouching: false,
    downed: false,
  };
  let forward = 0, right = 0, speed = T.walkStride * 3;
  if (id === "walk" || id === "run" || id === "crouch-walk" || id === "death") forward = 1;
  if (id === "back") forward = -1;
  if (id === "left") right = -1;
  if (id === "right") right = 1;
  if (id === "diagonal-left" || id === "diagonal-right") {
    forward = Math.SQRT1_2;
    right = id === "diagonal-left" ? -Math.SQRT1_2 : Math.SQRT1_2;
  }
  if (id === "run") speed = T.runSpeed + T.runHysteresis + 0.5;
  input.crouching = id === "crouch" || id === "crouch-walk";
  if (input.crouching) speed = T.crouchStride * 2;
  if (id === "aim") {
    input.aiming = true;
    input.pitch = Math.sin(time) * 0.6;
  }
  if (id === "turn") input.yaw += Math.sin(time * 0.7) * 1.2;
  if (id === "downed") input.downed = time % 6 < 4;
  if (id === "jump") {
    const phase = time % 3;
    if (phase < 1) {
      input.position.y = 4 * phase * (1 - phase);
      input.velocity.y = 4 - 8 * phase;
      input.grounded = false;
    }
  }
  if (id === "transitions") {
    // The derivative of this bounded path naturally crosses idle/walk/run thresholds.
    const frequency = (T.runSpeed + T.runHysteresis + 0.5) / SHOWCASE_LAYOUT.travel;
    const duration = 2 * Math.PI / frequency;
    const phase = time % (duration + 1);
    if (phase < duration) {
      input.position.z = SHOWCASE_LAYOUT.travel * Math.sin(frequency * phase);
      input.velocity.z = SHOWCASE_LAYOUT.travel * frequency * Math.cos(frequency * phase);
    }
    return { input, dead: false };
  }
  const displacement = (time * speed) % (SHOWCASE_LAYOUT.travel * 2) - SHOWCASE_LAYOUT.travel;
  const velocity = speed;
  input.position.x = -right * displacement;
  input.position.z = forward * displacement;
  input.velocity.x = -right * velocity;
  input.velocity.z = forward * velocity;
  return { input, dead: id === "death" && time % 6 >= 2 };
}
