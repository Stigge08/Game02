export const GAME_ROOM = "game";
export const MAX_PLAYERS = 8;
export const DEFAULT_SERVER_PORT = 2567;

export const MESSAGES = {
  pose: "pose",
} as const;

// Pose updates per second, used for both client sends and server state patches.
export const POSE_SEND_RATE = 20;

// Player feet position limits, matching the arena walls (±18) and roof height.
export const ARENA_LIMITS = {
  minX: -18,
  maxX: 18,
  minZ: -18,
  maxZ: 18,
  minY: 0,
  maxY: 6,
} as const;

// Fastest legitimate horizontal speed is sprinting (8.2 m/s); the extra margin
// absorbs network jitter and bursty packet arrival.
export const MAX_HORIZONTAL_SPEED = 8.2 * 1.5;
export const MAX_VERTICAL_SPEED = 12;

export const MAX_PITCH = Math.PI * 0.48;

export type PoseMessage = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
};

const POSE_KEYS = ["x", "y", "z", "yaw", "pitch"] as const;

export function isPoseMessage(message: unknown): message is PoseMessage {
  if (typeof message !== "object" || message === null) return false;
  const pose = message as Record<string, unknown>;
  return POSE_KEYS.every(
    (key) => typeof pose[key] === "number" && Number.isFinite(pose[key]),
  );
}
