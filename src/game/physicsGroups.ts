// Rapier packs membership in the upper 16 bits and the collision mask below.
// Membership bits: 0 player, 1 projectile, 2 target, 3 enemy projectile, 4 sticky bomb, 5 fracture debris, 6 ragdoll.
export const PLAYER_GROUP = 0x0001fffd;
// Enemy shots hit the player, but must not block character movement queries.
export const PLAYER_QUERY_GROUP = 0x0001fff5;
export const PROJECTILE_GROUP = 0x0002fffc;
// Both memberships let sentry bullets contact player and target masks; only those
// bodies and default-group world geometry can stop them.
export const SENTRY_PROJECTILE_GROUP = 0x00820005;
export const TARGET_GROUP = 0x0004000a;
export const ENEMY_PROJECTILE_GROUP = 0x0008fff5;
// Client-local fracture pieces and ragdolls collide with the world, boxes and each other, but never
// with the player body or projectiles, so cosmetics cannot block movement, shots or grenades.
// Explosions push them through explicit blast impulses instead. Sticky bombs alone bounce off ragdolls.
export const DEBRIS_GROUP = 0x0020fff4;
export const RAGDOLL_GROUP = 0x0040fff4;
// Sticky bombs hit the world, boxes and ragdolls (to bounce off them), but not players, target
// hitboxes, other projectiles or fracture debris.
export const STICKY_BOMB_GROUP = 0x0010ffc0;

const COSMETIC_MEMBERSHIP = (DEBRIS_GROUP | RAGDOLL_GROUP) >>> 16;
const RAGDOLL_MEMBERSHIP = RAGDOLL_GROUP >>> 16;

export function isRagdollGroup(groups: number): boolean {
  return groups >>> 16 === RAGDOLL_MEMBERSHIP;
}

/** True for colliders that exist only for presentation and must not occlude blasts or shots. */
export function isCosmeticGroup(groups: number): boolean {
  const membership = groups >>> 16;
  return membership !== 0 && (membership & ~COSMETIC_MEMBERSHIP) === 0;
}
