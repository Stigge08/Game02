import {
  ARENA_LIMITS,
  MAX_HORIZONTAL_SPEED,
  MAX_PITCH,
  MAX_VERTICAL_SPEED,
  type PoseMessage,
} from "../../shared/protocol.js";

// Longest time gap that counts towards allowed movement, so a client that
// stalls cannot bank a large teleport.
const MAX_ELAPSED_SECONDS = 0.5;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * Returns the pose the server accepts for a client report: position kept in the
 * arena, movement limited to what the elapsed time allows, and angles normalized.
 * The first pose (no previous) only gets the arena and angle limits.
 */
export function validatePose(
  previous: Pick<PoseMessage, "x" | "y" | "z"> | undefined,
  reported: PoseMessage,
  elapsedSeconds: number,
  maxY: number = ARENA_LIMITS.maxY,
  bounds: Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }> = ARENA_LIMITS,
): PoseMessage {
  let x = clamp(reported.x, bounds.minX, bounds.maxX);
  let y = clamp(reported.y, ARENA_LIMITS.minY, maxY);
  let z = clamp(reported.z, bounds.minZ, bounds.maxZ);

  if (previous) {
    const seconds = clamp(elapsedSeconds, 0, MAX_ELAPSED_SECONDS);
    const dx = x - previous.x;
    const dz = z - previous.z;
    const horizontal = Math.hypot(dx, dz);
    const maxHorizontal = MAX_HORIZONTAL_SPEED * seconds;
    if (horizontal > maxHorizontal) {
      const scale = maxHorizontal / horizontal;
      x = previous.x + dx * scale;
      z = previous.z + dz * scale;
    }
    const maxVertical = MAX_VERTICAL_SPEED * seconds;
    y = previous.y + clamp(y - previous.y, -maxVertical, maxVertical);
  }

  return {
    x,
    y,
    z,
    yaw: Math.atan2(Math.sin(reported.yaw), Math.cos(reported.yaw)),
    pitch: clamp(reported.pitch, -MAX_PITCH, MAX_PITCH),
  };
}
