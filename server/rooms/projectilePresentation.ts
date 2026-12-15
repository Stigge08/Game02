import type { Vec3 } from "./hitscan.js";

export function roundFlightRotation(velocity: Vec3) {
  // Align the round's -Z nose with travel without rotating a physics body.
  const yaw = Math.atan2(-velocity.x, -velocity.z) / 2;
  const pitch = Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)) / 2;
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp };
}

export function launcherRoundSnapshot(sourceId: string, position: Vec3, direction: Vec3) {
  const { x, y, z, w } = roundFlightRotation(direction);
  return { kind: "launcher-round" as const, sourceId, x: position.x, y: position.y, z: position.z, qx: x, qy: y, qz: z, qw: w };
}
