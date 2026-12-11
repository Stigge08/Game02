export type TargetDef = {
  id: string;
  x: number;
  z: number;
  motionAxis: "x" | "z";
  motionRange: number;
  motionSpeed: number;
  motionPhase: number;
  weaponSlot: 0 | 1 | 2;
  /** Practice targets never shoot back. */
  fires: boolean;
};

const BASES = [
  { id: "target-left", x: -7.3, z: -13.1, weaponSlot: 0 as const },
  { id: "target-back", x: 0, z: -15.7, weaponSlot: 1 as const },
  { id: "target-right", x: 7.5, z: -13.4, weaponSlot: 2 as const },
  { id: "target-center", x: 0, z: 0, weaponSlot: 0 as const },
] as const;

// Three sweep sideways, the centre one moves along z, and a stationary practice dummy stands
// near the main spawn so hit reactions on its ragdoll body can be studied up close.
export const TARGET_DEFS: readonly TargetDef[] = [
  ...BASES.map((base, index): TargetDef => ({
    ...base,
    motionAxis: index === 3 ? "z" : "x",
    motionRange: index === 3 ? 1.15 : 1.8,
    motionSpeed: 0.9 + (index % 3) * 0.16,
    motionPhase: index * 1.7,
    fires: true,
  })),
  {
    id: "target-practice", x: 5, z: 8, weaponSlot: 0,
    motionAxis: "x", motionRange: 0, motionSpeed: 0, motionPhase: 0, fires: false,
  },
];

/** Target rigs face the spawn area (+Z); yaw follows the player convention. */
export const TARGET_YAW = Math.PI;

export const TARGET_RULES = {
  health: 100,
  respawnSeconds: 5,
  firstShotDelay: 0.5,
  minFireInterval: 2.5,
  maxFireInterval: 4,
  minDamage: 10,
  maxDamage: 25,
  // Shots leave from the rig's chest/shoulder height.
  muzzleHeight: 1.4,
  projectileSpeed: 10,
  projectileRange: 50,
  projectileRadius: 0.16,
  aimSpread: 1.6,
} as const;

/**
 * Gameplay hit volumes of a standing target, relative to its feet. They follow the shared ragdoll
 * rig ([ragdolls.ts](./ragdolls.ts)): legs, torso with hanging arms, and head (top at ~1.74 m).
 */
export const TARGET_HITBOXES: readonly { center: [number, number, number]; half: [number, number, number] }[] = [
  { center: [0, 0.43, 0], half: [0.17, 0.43, 0.12] },
  { center: [0, 1.07, 0], half: [0.31, 0.42, 0.13] },
  { center: [0, 1.61, 0], half: [0.12, 0.13, 0.12] },
];

/** Axis-aligned bounds enclosing every target hit volume at the given ground position. */
export function targetBounds(x: number, z: number) {
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const { center, half } of TARGET_HITBOXES) {
    bounds.minX = Math.min(bounds.minX, x + center[0] - half[0]);
    bounds.maxX = Math.max(bounds.maxX, x + center[0] + half[0]);
    bounds.minY = Math.min(bounds.minY, center[1] - half[1]);
    bounds.maxY = Math.max(bounds.maxY, center[1] + half[1]);
    bounds.minZ = Math.min(bounds.minZ, z + center[2] - half[2]);
    bounds.maxZ = Math.max(bounds.maxZ, z + center[2] + half[2]);
  }
  return bounds;
}

export function targetPosition(def: TargetDef, time: number): { x: number; z: number } {
  const offset = Math.sin(time * def.motionSpeed + def.motionPhase) * def.motionRange;
  return def.motionAxis === "x" ? { x: def.x + offset, z: def.z } : { x: def.x, z: def.z + offset };
}
