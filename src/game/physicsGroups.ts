// Rapier packs membership in the upper 16 bits and the collision mask below.
export const PLAYER_GROUP = 0x0001fffd;
// Enemy shots hit the player, but must not block character movement queries.
export const PLAYER_QUERY_GROUP = 0x0001fff5;
export const PROJECTILE_GROUP = 0x0002fffc;
export const TARGET_GROUP = 0x0004000a;
export const ENEMY_PROJECTILE_GROUP = 0x0008fff5;
