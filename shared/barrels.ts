import type { BoxDef } from "./physicsBoxes.js";
import { PHYSICS_ASSET_TUNING as ASSET } from "./physicsAssetTuning.js";

/** Barrels are sandbox physics boxes with an upright cylinder collider instead of a cuboid. */
export type BarrelKind = "wooden" | "explosive";

export const BARREL_RADIUS = ASSET.barrels.radius;
export const BARREL_HEIGHT = ASSET.barrels.height;

export const EXPLOSIVE_BARREL = {
  // Two firearm hits (carbine 75, sidekick 100) detonate a barrel; one hit only damages it.
  maxHealth: 150,
  // Blast impulse is deliberately stronger for explosive barrels to propagate chains spatially.
  blastImpulseMultiplier: 10,
  // Blast damage at the explosion centre with the shared linear falloff, so a nearby
  // explosion detonates barrels within ~2.5 m and only damages those farther away.
  blastDamage: 200,
  // Critical barrels burn briefly so blast-driven motion can spread the chain.
  criticalFuseMinSeconds: 0.5,
  criticalFuseMaxSeconds: 1.5,
  // A gun hit or blast that does not destroy the barrel sets it burning; it explodes when the
  // burn runs out, and every further point of damage burns this many seconds off the timer.
  burnSeconds: 5,
  burnSecondsPerDamage: 1 / 25,
} as const;

const barrel = (
  id: string,
  barrel: BarrelKind,
  x: number,
  z: number,
): BoxDef => {
  const tuning = ASSET.barrels[barrel];
  return {
    id,
    barrel,
    position: { x, y: BARREL_HEIGHT / 2, z },
    mass: tuning.mass,
    size: BARREL_HEIGHT,
    friction: tuning.friction,
    restitution: tuning.restitution,
    materialId: tuning.materialId,
  };
};

/** Open ground near the player spawn: two standard barrels left, an explosive cluster right. */
export const BARRELS: readonly BoxDef[] = [
  barrel("barrel-wood-1", "wooden", -6.5, 14),
  barrel("barrel-wood-2", "wooden", -7.5, 14),
  barrel("barrel-explosive-1", "explosive", 7.5, 13.5),
  barrel("barrel-explosive-2", "explosive", 8.5, 13.5),
  barrel("barrel-explosive-3", "explosive", 8, 14.4),
];
