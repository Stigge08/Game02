import type { ExplosiveKind } from "./explosives.js";
import { GRENADE_LAUNCHER_INDEX, WEAPON_CATALOGUE } from "./weapons.js";
import { isSentryVariant, type SentryRequest } from "./sentry.js";
import type { PackPickupResult } from "./portablePacks.js";
import { validArtilleryAim, type ArtilleryRequest } from "./artillery.js";
import type { SessionLoadout } from "./session.js";
import type { SoldierClassId } from "./soldierClasses.js";
import type { CollapseMotion } from "./structuralSupport.js";
import type { BrickChange } from "./fracture.js";
import { TRAINING_RANGE_SPAWN_POINTS } from "./spawnPoints.js";

export const GAME_ROOM = "game";
export const MAX_PLAYERS = 8;
export const DEFAULT_SERVER_PORT = 2567;

export const MESSAGES = {
  onlineCount: "online-count",
  artilleryAction: "artillery-action",
  artilleryFeedback: "artillery-feedback",
  deployableDepleted: "deployable-depleted",
  damageBearing: "damage-bearing",
  sparringNotice: "sparring-notice",
  trainingAction: "trainingAction",
  restartCheckpoint: "restart-checkpoint",
  startCheckpoint: "start-checkpoint",
  startBaseDestruction: "start-base-destruction",
  restartBaseDestruction: "restart-base-destruction",
  resetCheckpointWorld: "reset-checkpoint-world",
  sentryAction: "sentryAction",
  sentryFeedback: "sentryFeedback",
  pose: "pose",
  hqLadderPose: "hq-ladder-pose",
  shot: "shot",
  weaponEffect: "weaponEffect",
  hit: "hit",
  died: "died",
  respawned: "respawned",
  earlyRespawn: "earlyRespawn",
  downed: "downed",
  revived: "revived",
  reviveStatus: "reviveStatus",
  reviveIntent: "reviveIntent",
  grab: "grab",
  release: "release",
  throw: "throw",
  boxHit: "boxHit",
  fracture: "fracture",
  explosive: "explosive",
  explosion: "explosion",
  explosiveRejected: "explosiveRejected",
  detonateSticky: "detonateSticky",
  reloadSticky: "reloadSticky",
  grabSticky: "grabSticky",
  stickyAmmo: "stickyAmmo",
  grabMedicalKit: "grabMedicalKit",
  medicalKitDepleted: "medicalKitDepleted",
  medicalKitFeedback: "medicalKitFeedback",
  grabAmmoCrate: "grabAmmoCrate",
  packPickupFeedback: "packPickupFeedback",
  ammoSupply: "ammoSupply",
  ammoCrateDepleted: "ammoCrateDepleted",
  reloadWeapon: "reloadWeapon",
  selectWeapon: "selectWeapon",
  botDifficulty: "botDifficulty",
  setClassLoadout: "setClassLoadout",
  classLoadoutConfirmed: "classLoadoutConfirmed",
  classLoadoutRejected: "classLoadoutRejected",
  lockClassLoadout: "lockClassLoadout",
  useClassTool: "useClassTool",
  classToolValidated: "classToolValidated",
  classToolRejected: "classToolRejected",
  binocularSpot: "binocularSpot",
  checkpointResult: "checkpointResult",
  punch: "punch",
  punchRejected: "punchRejected",
  repairIntent: "repairIntent",
  repairStatus: "repairStatus",
} as const;

export const PLAYER_MAX_HEALTH = 100;
export const PLAYER_BODY_RADIUS = 0.34;
export const PLAYER_BODY_HEIGHT = 1.72;
export const RESPAWN_DELAY_SECONDS = 2.5;
export const BLEEDOUT_DURATION_SECONDS = 15;
export const EARLY_RESPAWN_DELAY_SECONDS = 3;

// Catalogue projections for tools and tests; player shots use the server's equipped loadout.
export const WEAPON_RULES = WEAPON_CATALOGUE.map((weapon) => ({
  name: weapon.name,
  damage: weapon.damage,
  shotsPerSecond: weapon.fireRate,
  boxImpulse: weapon.boxImpulse,
}));
export const SHOT_RANGE: number = WEAPON_CATALOGUE[0].effectiveRange;
// Camera height above the feet, used as the ray origin check and for hit boxes.
export const EYE_HEIGHT = 1.72;
export const CROUCH_EYE_HEIGHT = 1.08;
// Allowed gap between a reported shot origin and the server's known eye position.
export const MAX_SHOT_ORIGIN_ERROR = 1.5;

/** Backwards-compatible position projection; live selection uses TRAINING_RANGE_SPAWN_POINTS. */
export const SPAWN_POINTS = TRAINING_RANGE_SPAWN_POINTS.map(({ position }) => position);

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

export type HqLadderIntent = "up" | "down" | "hold" | "release";
export type HqLadderPose = { x: number; y: number; z: number; mounted: boolean };

export type PoseMessage = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Cosmetic stance and movement context for remote powered-rig animation. */
  crouching?: boolean;
  grounded?: boolean;
  verticalVelocity?: number;
  aiming?: boolean;
  equippedWeapon?: -1 | 0 | 1 | 2;
  /** Server-derived presentation fields. Never accepted as movement authority. */
  climbing?: boolean;
  reloadDuration?: number;
  swimInput?: -1 | 0 | 1;
  hqLadder?: HqLadderIntent;
};

const POSE_KEYS = ["x", "y", "z", "yaw", "pitch"] as const;

export function isPoseMessage(message: unknown): message is PoseMessage {
  if (typeof message !== "object" || message === null) return false;
  const pose = message as Record<string, unknown>;
  return (
    POSE_KEYS.every((key) => typeof pose[key] === "number" && Number.isFinite(pose[key])) &&
    (pose.crouching === undefined || typeof pose.crouching === "boolean") &&
    (pose.grounded === undefined || typeof pose.grounded === "boolean") &&
    (pose.aiming === undefined || typeof pose.aiming === "boolean") &&
    (pose.swimInput === undefined || pose.swimInput === 0 || pose.swimInput === -1 || pose.swimInput === 1) &&
    (pose.hqLadder === undefined || pose.hqLadder === "up" || pose.hqLadder === "down" ||
      pose.hqLadder === "hold" || pose.hqLadder === "release") &&
    (pose.equippedWeapon === undefined ||
      (Number.isInteger(pose.equippedWeapon) && (pose.equippedWeapon as number) >= -1 && (pose.equippedWeapon as number) <= 2)) &&
    (pose.verticalVelocity === undefined ||
      (typeof pose.verticalVelocity === "number" && Number.isFinite(pose.verticalVelocity)))
  );
}

export type ShotMessage = {
  weapon: number;
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
};

export type WeaponEffectMessage =
  | { kind: "surface-impact"; shooterId: string; point: ShotMessage["origin"]; direction: ShotMessage["direction"];
      material: import("./groundImpact.js").ImpactMaterial; damage: number }
  | { kind: "firearm-launch"; id: string; shooterId: string; slot: 0 | 1; launch: import("./firearmBallistics.js").BulletLaunch }
  | { kind: "firearm"; shooterId: string; origin: ShotMessage["origin"]; end: ShotMessage["origin"]; bulletId: string; flightTime: number }
  | { kind: "water-entry"; shooterId: string; point: ShotMessage["origin"]; strength: number | "launcher" }
  | { kind: "sentry-bullet" | "sentry-shell"; shooterId: string; origin: ShotMessage["origin"]; end: ShotMessage["origin"] }
  | { kind: "launcher" | "punch"; shooterId: string }
  | { kind: "firearm-impact"; shooterId: string; target: string; origin: ShotMessage["origin"]; point: ShotMessage["origin"]; direction: ShotMessage["direction"] }
  | { kind: "helmet-knockoff"; shooterId: string; target: string; classId: SoldierClassId; point: ShotMessage["origin"]; direction: ShotMessage["direction"] }
  | ({ kind: "punch-impact"; shooterId: string; origin: ShotMessage["origin"]; point: ShotMessage["origin"] } &
    ({ contact: "actor"; target: string; direction: ShotMessage["direction"]; reach: number } | { contact: "surface" | "miss" }));

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function isVector(value: unknown): value is { x: number; y: number; z: number } {
  if (typeof value !== "object" || value === null) return false;
  const vector = value as Record<string, unknown>;
  return isFiniteNumber(vector.x) && isFiniteNumber(vector.y) && isFiniteNumber(vector.z);
}

export function isSentryRequest(value: unknown): value is SentryRequest {
  if (typeof value !== "object" || value === null) return false;
  const request = value as Record<string, unknown>;
  const id = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 64;
  if (!id(request.requestId)) return false;
  if (request.action === "grab" || request.action === "toggle") return id(request.id);
  return request.action === "place" && isSentryVariant(request.variant) && isVector(request.point) &&
    isFiniteNumber(request.yaw) && (request.id === undefined || id(request.id));
}

export function isShotMessage(message: unknown): message is ShotMessage {
  if (typeof message !== "object" || message === null) return false;
  const shot = message as Record<string, unknown>;
  return (
    Number.isInteger(shot.weapon) &&
    (shot.weapon as number) >= 0 &&
    (shot.weapon as number) < GRENADE_LAUNCHER_INDEX &&
    isVector(shot.origin) &&
    isVector(shot.direction)
  );
}

/** Sent only to the shooter after the server confirms a hit. */
export type HitMessage = { victim: string; damage: number; health: number; killed: boolean };
/** Sent to everyone when a player dies. */
export type DiedMessage = { victim: string; killer: string; weapon?: string };
/** Sent to everyone when a player enters the downed state. */
export type DownedMessage = { victim: string; killer: string; bleedoutSeconds: number };
/** Sent to everyone when a player is revived. */
export type RevivedMessage = { victim: string; reviver: string; health: number };
export const REVIVE_RANGE_METRES = 2.5;
export type ReviveStatusReason =
  | "released"
  | "medic-required"
  | "out-of-range"
  | "damaged"
  | "player-unavailable"
  | "target-unavailable"
  | "invalid-target"
  | "completed";
/** Sent only to the reviver; progress is authoritative and server-calculated. */
export type ReviveStatusMessage = {
  victimId: string;
  active: boolean;
  progressSeconds: number;
  durationSeconds: number;
  reason?: ReviveStatusReason;
};
/** Sent to everyone when a player respawns. */
export type RespawnedMessage = {
  id: string; x: number; y: number; z: number;
  loadout: SessionLoadout;
};

/** Farthest a box centre may be from the player's eye when grabbing it. */
export const GRAB_REACH = 3.5;

export type GrabMessage = { boxId: string };
export type StickyGrabMessage = { stickyId: string };

export function isStickyGrabMessage(message: unknown): message is StickyGrabMessage {
  return typeof message === "object" && message !== null &&
    typeof (message as Record<string, unknown>).stickyId === "string" &&
    (message as Record<string, unknown>).stickyId !== "";
}
export type ThrowMessage = { direction: { x: number; y: number; z: number } };
export type ExplosiveMessage = {
  kind: ExplosiveKind;
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
};
export type BotDifficultyMessage = { percent: number };

export function isBotDifficultyMessage(message: unknown): message is BotDifficultyMessage {
  if (typeof message !== "object" || message === null) return false;
  const percent = (message as Record<string, unknown>).percent;
  return typeof percent === "number" && Number.isInteger(percent) && percent >= 0 && percent <= 100;
}
export type ClassLoadoutMessage = { classId: string; toolOptionIds: string[]; primaryWeaponId?: string; launcherId?: string };
export type ClassLoadoutConfirmedMessage = SessionLoadout & { pendingRespawn?: boolean };
export type ClassLoadoutRejectedMessage = { reason: "INVALID_REQUEST" | "INVALID_LOADOUT" | "LOADOUT_LOCKED" };
export type ClassToolActionMessage = { requestId: string; toolOptionId: string };
export function isArtilleryRequest(value: unknown): value is ArtilleryRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Record<string, unknown>;
  if (typeof request.requestId !== "string" || !request.requestId.length || request.requestId.length > 64 ||
    typeof request.owner !== "string" || !request.owner.length || request.owner.length > 64) return false;
  if (request.action === "aim" || request.action === "target") {
    return typeof request.yaw === "number" && typeof request.pitch === "number" &&
      validArtilleryAim({ yaw: request.yaw, pitch: request.pitch });
  }
  return request.action === "exit" || request.action === "move" || request.action === "place";
}
export type PackPickupMessage = { id: string; requestId?: string };
export type PackPickupFeedback = {
  requestId: string;
  result: PackPickupResult | "invalid-request" | "player-not-alive";
};
export type ClassToolActionValidatedMessage = { requestId: string; toolOptionId: string };
export type ClassToolActionRejectedMessage = {
  requestId: string;
  reason: "INVALID_REQUEST" | "PLAYER_NOT_ALIVE" | "TOOL_NOT_EQUIPPED" | "DEPLOYMENT_UNAVAILABLE" | "HANDS_OCCUPIED" | "KIT_ALREADY_DEPLOYED" |
    "SPOT_COOLDOWN" | "NO_SPOT_TARGET" |
    "INVALID_PLACEMENT" | "FIELD_TOOL_NOT_READY";
};

export function isClassLoadoutMessage(message: unknown): message is ClassLoadoutMessage {
  if (typeof message !== "object" || message === null) return false;
  const loadout = message as Record<string, unknown>;
  return typeof loadout.classId === "string" &&
    loadout.classId.length > 0 &&
    loadout.classId.length <= 32 &&
    [loadout.primaryWeaponId, loadout.launcherId].every((id) =>
      id === undefined || (typeof id === "string" && id.length > 0 && id.length <= 64)) &&
    Array.isArray(loadout.toolOptionIds) &&
    loadout.toolOptionIds.length <= 5 &&
    loadout.toolOptionIds.every((id) =>
      typeof id === "string" && id.length > 0 && id.length <= 64,
    );
}

export function isClassToolActionMessage(message: unknown): message is ClassToolActionMessage {
  if (typeof message !== "object" || message === null) return false;
  const request = message as Record<string, unknown>;
  return typeof request.requestId === "string" &&
    request.requestId.length > 0 &&
    request.requestId.length <= 64 &&
    typeof request.toolOptionId === "string" &&
    request.toolOptionId.length > 0 &&
    request.toolOptionId.length <= 64;
}

export type ExplosionMessage = { x: number; y: number; z: number; impulseMultiplier?: number; visualPreset?: "barrel" | "launcher" };
/**
 * Broadcast when bricks take authoritative damage, so clients can throw their local fracture
 * pieces away from the impact. `strength` is a launch speed in m/s.
 */
export type FractureMessage = {
  x: number; y: number; z: number; strength: number;
  /** Exact authoritative transitions travel with the impact so visual fracture cannot race the state patch. */
  changes?: BrickChange[];
  collapses?: CollapseMotion[];
};
/**
 * Sent only to the shooter or thrower when a box was hit; impulse in N·s. `health` is the remaining
 * health of an explosive barrel and absent for other boxes.
 */
export type BoxHitMessage = { id: string; impulse: number; speedChange: number; health?: number };

export function isGrabMessage(message: unknown): message is GrabMessage {
  return (
    typeof message === "object" &&
    message !== null &&
    typeof (message as Record<string, unknown>).boxId === "string"
  );
}

export function isThrowMessage(message: unknown): message is ThrowMessage {
  if (typeof message !== "object" || message === null) return false;
  return isVector((message as Record<string, unknown>).direction);
}

export function isExplosiveMessage(message: unknown): message is ExplosiveMessage {
  if (typeof message !== "object" || message === null) return false;
  const explosive = message as Record<string, unknown>;
  return (explosive.kind === "grenade" || explosive.kind === "impactGrenade" || explosive.kind === "stickyBomb" || explosive.kind === "proximityBomb") &&
    isVector(explosive.origin) && isVector(explosive.direction);
}
