import { BLEEDOUT_DURATION_SECONDS, EARLY_RESPAWN_DELAY_SECONDS } from "../../shared/protocol.js";

export type PlayerLifecycleState = {
  health: number;
  alive: boolean;
  deaths: number;
  x: number;
  y: number;
  z: number;
  /** True while the player is incapacitated but can still be revived. */
  downed?: boolean;
  /** Seconds remaining before a downed player dies. */
  bleedoutRemaining?: number;
};

export type PlayerSpawn = {
  x: number;
  y: number;
  z: number;
};

export const REVIVE_DURATION_SECONDS = 3;
export { BLEEDOUT_DURATION_SECONDS, REVIVE_RANGE_METRES } from "../../shared/protocol.js";
export const REVIVE_HEALTH = 80;

/** Applies damage; returns true only when this hit newly downs the player. */
export function damagePlayerState(
  player: PlayerLifecycleState,
  damage: number,
): boolean {
  if (!player.alive || player.downed || !Number.isFinite(damage) || damage <= 0) return false;
  player.health = Math.max(0, player.health - damage);
  if (player.health > 0) return false;
  return downPlayerState(player);
}

/** Lethal damage incapacitates an active player instead of immediately killing them. */
export function downPlayerState(player: PlayerLifecycleState): boolean {
  if (!player.alive || player.downed) return false;
  player.health = 0;
  player.downed = true;
  player.bleedoutRemaining = BLEEDOUT_DURATION_SECONDS;
  return true;
}

/** Advances the bleed-out timer and reports when the player must die. */
export function tickDownedPlayerState(
  player: PlayerLifecycleState,
  deltaSeconds: number,
): boolean {
  if (!player.alive || !player.downed || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return false;
  }
  player.bleedoutRemaining = Math.max(
    0,
    (player.bleedoutRemaining ?? BLEEDOUT_DURATION_SECONDS) - deltaSeconds,
  );
  return player.bleedoutRemaining <= 0;
}

/** A downed player may choose to respawn after the first three seconds. */
export function canEarlyRespawnPlayer(player: PlayerLifecycleState): boolean {
  return Boolean(
    player.alive &&
    player.downed &&
    (player.bleedoutRemaining ?? BLEEDOUT_DURATION_SECONDS) <=
      BLEEDOUT_DURATION_SECONDS - EARLY_RESPAWN_DELAY_SECONDS,
  );
}

/** Revives a downed player with the agreed 80 HP. */
export function revivePlayerState(player: PlayerLifecycleState): boolean {
  if (!player.alive || !player.downed) return false;
  player.health = REVIVE_HEALTH;
  player.downed = false;
  player.bleedoutRemaining = 0;
  return true;
}

/** Converts an expired or voluntarily abandoned downed state into a death. */
export function finishDownedPlayerState(player: PlayerLifecycleState): boolean {
  if (!player.alive || !player.downed) return false;
  player.alive = false;
  player.downed = false;
  player.bleedoutRemaining = 0;
  player.deaths += 1;
  return true;
}

export function respawnPlayerState(
  player: PlayerLifecycleState,
  spawn: PlayerSpawn,
  maxHealth: number,
): boolean {
  if (player.alive) return false;
  player.x = spawn.x;
  player.y = spawn.y;
  player.z = spawn.z;
  player.health = maxHealth;
  player.alive = true;
  player.downed = false;
  player.bleedoutRemaining = 0;
  return true;
}
