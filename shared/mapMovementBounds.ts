import { ARENA_LIMITS } from "./protocol.js";
import type { RuntimeMapDefinition } from "./runtimeMap.js";

type HorizontalPosition = Readonly<{ x: number; z: number }>;
export type PlayableBounds = RuntimeMapDefinition["bounds"];

export function clampPlayablePosition(
  { x, z }: HorizontalPosition, bounds: PlayableBounds = ARENA_LIMITS,
): HorizontalPosition {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, x)),
    z: Math.min(bounds.maxZ, Math.max(bounds.minZ, z)),
  };
}

export function limitHorizontalMovement(
  position: HorizontalPosition, delta: HorizontalPosition, bounds?: PlayableBounds,
): HorizontalPosition {
  const target = clampPlayablePosition({ x: position.x + delta.x, z: position.z + delta.z }, bounds);
  return { x: target.x - position.x, z: target.z - position.z };
}
