/**
 * One readable tuning table for every shared physics asset archetype.
 *
 * Adjust these values to tune all instances of that asset family at once.
 * Placement/IDs stay in physicsBoxes.ts and barrels.ts; gameplay rules such as
 * explosive barrel health/fuses remain in barrels.ts.
 */
export const PHYSICS_ASSET_TUNING = {
  standardBox: {
    size: 1, mass: 1, friction: 0.7, restitution: 0.05,
    materialId: "material-physics-box",
  },
  stackedBox: { size: 1, mass: 1, friction: 0.9, restitution: 0.02 },
  targetBox: { size: 1, mass: 0.1 },
  lightProp: { size: 0.5, mass: 0.1, friction: 0.4, restitution: 0.3 },
  heavyBox: {
    size: 0.6, mass: 8, friction: 0.8, restitution: 0,
    materialId: "material-physics-heavy",
  },
  stressBox: { size: 0.5, mass: 0.5 },
  portablePack: { halfExtents: [0.24, 0.14, 0.16], mass: 0.5, friction: 0.7, restitution: 0.05 },
  sentry: { halfExtents: [0.42, 0.5, 0.42], mass: 22, friction: 0.8, restitution: 0, muzzleHeight: 0.9 },
  barrels: {
    radius: 0.4, height: 1,
    mass: 0.5, friction: 0.7, restitution: 0.05,
    materialId: {
      wooden: "material-barrel-wood",
      explosive: "material-barrel-explosive",
    },
  },
} as const;
