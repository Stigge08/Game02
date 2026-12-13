export type BlastVector = { x: number; y: number; z: number };

/**
 * Returns a world-space point slightly off the body's centre of mass and
 * perpendicular to the blast direction. Applying the same impulse there
 * preserves its linear kick while creating a controlled torque.
 *
 * The stable seed alternates the tangential side between nearby bodies so
 * explosions do not make every object spin in the same direction.
 */
export function blastImpulsePoint(
  center: BlastVector,
  direction: BlastVector,
  stableSeed: number,
  offset = 0.25,
): BlastVector {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  const unit = length > 1e-6
    ? { x: direction.x / length, y: direction.y / length, z: direction.z / length }
    : { x: 0, y: 1, z: 0 };

  // Prefer a horizontal tangent for ordinary radial blasts. A vertical blast
  // uses the X axis as its reference so the tangent remains well-defined.
  const reference = Math.abs(unit.y) < 0.9
    ? { x: 0, y: 1, z: 0 }
    : { x: 1, y: 0, z: 0 };
  const tangent = {
    x: unit.y * reference.z - unit.z * reference.y,
    y: unit.z * reference.x - unit.x * reference.z,
    z: unit.x * reference.y - unit.y * reference.x,
  };
  const tangentLength = Math.hypot(tangent.x, tangent.y, tangent.z) || 1;
  const side = stableSeed % 2 === 0 ? 1 : -1;
  const distance = offset * side / tangentLength;

  return {
    x: center.x + tangent.x * distance,
    y: center.y + tangent.y * distance,
    z: center.z + tangent.z * distance,
  };
}
