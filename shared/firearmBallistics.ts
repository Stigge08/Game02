export type BulletVector = { x: number; y: number; z: number };

export const FIREARM_BALLISTICS = {
  speed: 180,
  gravity: 9.8,
  maxInFlight: 256,
  maxSweepSeconds: 1 / 30,
} as const;

export type BulletLaunch = { origin: BulletVector; velocity: BulletVector; duration: number };

export function bulletPosition({ origin, velocity }: BulletLaunch, time: number): BulletVector {
  return {
    x: origin.x + velocity.x * time,
    y: origin.y + velocity.y * time - 0.5 * FIREARM_BALLISTICS.gravity * time * time,
    z: origin.z + velocity.z * time,
  };
}
