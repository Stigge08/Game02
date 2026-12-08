export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface PlayerBody {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

export interface VerticalState {
  y: number;
  verticalVelocity: number;
  grounded: boolean;
}

const COLLISION_EPSILON = 1e-6;

function overlapsHorizontally(
  body: Pick<PlayerBody, "x" | "z" | "radius">,
  collider: BoxCollider,
): boolean {
  const nearestX = Math.max(collider.minX, Math.min(body.x, collider.maxX));
  const nearestZ = Math.max(collider.minZ, Math.min(body.z, collider.maxZ));
  const distanceX = body.x - nearestX;
  const distanceZ = body.z - nearestZ;
  return distanceX * distanceX + distanceZ * distanceZ < body.radius ** 2;
}

export function canOccupy(
  body: PlayerBody,
  colliders: readonly BoxCollider[],
): boolean {
  return !colliders.some(
    (collider) =>
      overlapsHorizontally(body, collider) &&
      body.y < collider.maxY &&
      body.y + body.height > collider.minY,
  );
}

export function moveHorizontally(
  body: PlayerBody,
  deltaX: number,
  deltaZ: number,
  colliders: readonly BoxCollider[],
): { x: number; z: number } {
  const steps = Math.max(1, Math.ceil(Math.hypot(deltaX, deltaZ) / 0.12));
  const stepX = deltaX / steps;
  const stepZ = deltaZ / steps;
  let x = body.x;
  let z = body.z;

  for (let index = 0; index < steps; index += 1) {
    const nextX = x + stepX;
    if (canOccupy({ ...body, x: nextX, z }, colliders)) x = nextX;

    const nextZ = z + stepZ;
    if (canOccupy({ ...body, x, z: nextZ }, colliders)) z = nextZ;
  }

  return { x, z };
}

export function resolveVerticalMovement(
  body: PlayerBody,
  state: VerticalState,
  deltaY: number,
  colliders: readonly BoxCollider[],
  groundY = 0,
): VerticalState {
  if (deltaY === 0) return state;

  const nextY = state.y + deltaY;

  if (deltaY < 0) {
    let landingY = nextY <= groundY && state.y >= groundY ? groundY : -Infinity;

    for (const collider of colliders) {
      const top = collider.maxY;
      if (
        overlapsHorizontally(body, collider) &&
        state.y >= top - COLLISION_EPSILON &&
        nextY <= top &&
        top > landingY
      ) {
        landingY = top;
      }
    }

    if (landingY !== -Infinity) {
      return { y: landingY, verticalVelocity: 0, grounded: true };
    }
  } else if (deltaY > 0) {
    let ceilingY = Infinity;

    for (const collider of colliders) {
      const bottom = collider.minY;
      if (
        overlapsHorizontally(body, collider) &&
        state.y + body.height <= bottom + COLLISION_EPSILON &&
        nextY + body.height > bottom &&
        bottom < ceilingY
      ) {
        ceilingY = bottom;
      }
    }

    if (ceilingY !== Infinity) {
      return {
        y: ceilingY - body.height,
        verticalVelocity: 0,
        grounded: false,
      };
    }
  }

  return { y: nextY, verticalVelocity: state.verticalVelocity, grounded: false };
}
