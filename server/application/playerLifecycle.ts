export type PlayerLifecycleState = {
  health: number;
  alive: boolean;
  deaths: number;
  x: number;
  y: number;
  z: number;
};

export type PlayerSpawn = {
  x: number;
  y: number;
  z: number;
};

export function damagePlayerState(
  player: PlayerLifecycleState,
  damage: number,
): boolean {
  if (!player.alive) return false;
  player.health = Math.max(0, player.health - damage);
  if (player.health > 0) return false;
  player.alive = false;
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
  return true;
}
