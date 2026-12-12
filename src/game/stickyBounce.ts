import type RAPIER from "@dimforge/rapier3d-compat";

type Vector = { x: number; y: number; z: number };

export const STICKY_BOUNCE_RESTITUTION = 0.45;
// Bodies are never a sticking surface, so every bounce leaves with at least this much speed
// away from the contact and sideways off the body; a bomb landing on top of a lying ragdoll
// therefore hops off it instead of resting there.
const MIN_AWAY_SPEED = 1.5;
const MIN_SIDEWAYS_SPEED = 2;

const dot = (a: Vector, b: Vector) => a.x * b.x + a.y * b.y + a.z * b.z;

function normalize(vector: Vector): Vector | undefined {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  return length > 1e-6 ? { x: vector.x / length, y: vector.y / length, z: vector.z / length } : undefined;
}

/** Unit contact normal pointing from `other` toward the bomb. */
function awayNormal(world: RAPIER.World, bomb: RAPIER.Collider, other: RAPIER.Collider): Vector {
  let normal: Vector | undefined;
  world.contactPair(bomb, other, (manifold, flipped) => {
    if (normal || manifold.numContacts() === 0) return;
    // The manifold normal points outward from its first shape.
    const n = manifold.normal();
    normal = normalize(flipped ? n : { x: -n.x, y: -n.y, z: -n.z });
  });
  if (normal) return normal;
  const a = bomb.translation();
  const b = other.translation();
  return normalize({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }) ?? { x: 0, y: 1, z: 0 };
}

/**
 * Velocity for a sticky bomb that struck a body (ragdoll, target or player) it must not stick to.
 * `incoming` is the bomb velocity before the contact was solved.
 */
export function stickyBounceVelocity(
  world: RAPIER.World,
  bomb: RAPIER.Collider,
  other: RAPIER.Collider,
  incoming: Vector,
): Vector {
  const n = awayNormal(world, bomb, other);
  const approach = Math.min(0, dot(incoming, n));
  const out = {
    x: incoming.x - (1 + STICKY_BOUNCE_RESTITUTION) * approach * n.x,
    y: incoming.y - (1 + STICKY_BOUNCE_RESTITUTION) * approach * n.y,
    z: incoming.z - (1 + STICKY_BOUNCE_RESTITUTION) * approach * n.z,
  };
  const away = dot(out, n);
  if (away < MIN_AWAY_SPEED) {
    out.x += n.x * (MIN_AWAY_SPEED - away);
    out.y += n.y * (MIN_AWAY_SPEED - away);
    out.z += n.z * (MIN_AWAY_SPEED - away);
  }
  const a = bomb.translation();
  const b = other.translation();
  const side = normalize({ x: a.x - b.x, y: 0, z: a.z - b.z }) ??
    normalize({ x: incoming.x, y: 0, z: incoming.z }) ?? { x: 1, y: 0, z: 0 };
  const sideways = dot(out, side);
  if (sideways < MIN_SIDEWAYS_SPEED) {
    out.x += side.x * (MIN_SIDEWAYS_SPEED - sideways);
    out.z += side.z * (MIN_SIDEWAYS_SPEED - sideways);
  }
  return out;
}
