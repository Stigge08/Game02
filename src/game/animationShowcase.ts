import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import type { RagdollMovementInput } from "./ragdollAnimation.js";
import { PHYSICS_GRAVITY } from "../../shared/physicsBoxes.js";
import { PLAYER_MOVEMENT_TUNING as M } from "./playerMovementTuning.js";

export const ANIMATION_SHOWCASE = [
  { id: "idle", label: "Idle" },
  { id: "aim", label: "Aim / raise / lower / pitch sweep" },
  { id: "walk", label: "Walk forward" },
  { id: "fast-walk", label: "Fast walk / tactical jog (game speed)" },
  { id: "back", label: "Walk backward" },
  { id: "left", label: "Strafe left" },
  { id: "right", label: "Strafe right" },
  { id: "diagonal-left", label: "Diagonal left" },
  { id: "diagonal-right", label: "Diagonal right" },
  { id: "run", label: "Run" },
  { id: "run-aim", label: "Sprint / aim / lower rifle" },
  { id: "fast-strafe", label: "Standing strafe (game speed)" },
  { id: "crouch", label: "Crouch idle" },
  { id: "crouch-walk", label: "Crouch walk" },
  { id: "crouch-strafe", label: "Crouch strafe (game speed)" },
  { id: "jump", label: "Jump / fall / land" },
  { id: "jump-directional", label: "Jump / directional lean" },
  { id: "jump-low", label: "Small hop / soft landing" },
  { id: "jump-high", label: "High jump / hard landing" },
  { id: "turn", label: "Turn / replant" },
  { id: "transitions", label: "Idle / walk / run / stop" },
  { id: "crouch-transitions", label: "Crouch idle / forward / backward / stop" },
  { id: "downed", label: "Collapse / downed / death" },
  { id: "death", label: "Moving death / respawn" },
] as const;

export type ShowcaseId = typeof ANIMATION_SHOWCASE[number]["id"];
export const SHOWCASE_LAYOUT = { columns: 4, spacing: 4, travel: 1.2 } as const;

export function showcaseOrigin(index: number) {
  return {
    x: (index % SHOWCASE_LAYOUT.columns - 1.5) * SHOWCASE_LAYOUT.spacing,
    y: 0,
    z: (Math.floor(index / SHOWCASE_LAYOUT.columns) - (Math.ceil(ANIMATION_SHOWCASE.length / SHOWCASE_LAYOUT.columns) - 1) / 2) * SHOWCASE_LAYOUT.spacing,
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
  let forward = 0, right = 0, speed = T.walkStride * 1.8;
  if (id === "walk" || id === "run" || id === "crouch-walk" || id === "death") forward = 1;
  if (id === "back") forward = -1;
  if (id === "left") right = -1;
  if (id === "right") right = 1;
  if (id === "diagonal-left" || id === "diagonal-right") {
    forward = Math.SQRT1_2;
    right = id === "diagonal-left" ? -Math.SQRT1_2 : Math.SQRT1_2;
  }
  if (id === "fast-walk") { forward = 1; speed = M.walkSpeed; }
  if (id === "run" || id === "run-aim") { forward = 1; speed = M.sprintSpeed; }
  if (id === "fast-strafe" || id === "crouch-strafe") { right = 1; speed = M.walkSpeed; }
  input.crouching = id === "crouch" || id === "crouch-walk" || id === "crouch-transitions" || id === "crouch-strafe";
  if (input.crouching) speed = T.crouchStride * 2;
  if (id === "crouch-strafe") speed = M.crouchSpeed;
  if (id === "run-aim") input.aiming = time % 4 >= 2;
  if (id === "aim") {
    input.aiming = time % 4 >= 1 && time % 4 < 3;
    input.pitch = Math.sin(time) * 0.6;
  }
  if (id === "turn") input.yaw += Math.sin(time * 0.7) * 1.2;
  if (id === "downed") input.downed = time % 10 >= 1 && time % 10 < 7;
  if (id === "jump" || id === "jump-low" || id === "jump-high" || id === "jump-directional") {
    const height = id === "jump-low" ? 0.35 : id === "jump-high" ? 2 : 1;
    const gravity = Math.abs(PHYSICS_GRAVITY);
    const launch = Math.sqrt(2 * gravity * height);
    const flight = 2 * launch / gravity;
    const phase = time % (flight + 2);
    if (phase < flight) {
      input.position.y = launch * phase - gravity * phase ** 2 / 2;
      input.velocity.y = launch - gravity * phase;
      input.grounded = false;
    }
    if (id === "jump-directional") {
      const frequency = M.walkSpeed / SHOWCASE_LAYOUT.travel;
      input.position.x = SHOWCASE_LAYOUT.travel * Math.sin(frequency * time);
      input.position.z = SHOWCASE_LAYOUT.travel * Math.cos(frequency * time);
      input.velocity.x = M.walkSpeed * Math.cos(frequency * time);
      input.velocity.z = -M.walkSpeed * Math.sin(frequency * time);
      return { input, dead: false };
    }
  }
  if (id === "transitions" || id === "crouch-transitions") {
    // The derivative reverses direction; the standing loop also reaches running speed.
    const frequency = (input.crouching ? speed : T.runSpeed + T.runHysteresis + 0.5) / SHOWCASE_LAYOUT.travel;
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
  return { input, dead: (id === "death" && time % 6 >= 2) || (id === "downed" && time % 10 >= 7) };
}
