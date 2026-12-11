export type TargetDef = {
  id: string;
  x: number;
  z: number;
  motionAxis: "x" | "z";
  motionRange: number;
  motionSpeed: number;
  motionPhase: number;
  weaponSlot: 0 | 1 | 2;
};

const BASES = [
  { id: "target-left", x: -7.3, z: -13.1, weaponSlot: 0 as const },
  { id: "target-back", x: 0, z: -15.7, weaponSlot: 1 as const },
  { id: "target-right", x: 7.5, z: -13.4, weaponSlot: 2 as const },
  { id: "target-center", x: 0, z: 0, weaponSlot: 0 as const },
] as const;

// Motion matches the offline targets: three sweep sideways, the centre one moves along z.
export const TARGET_DEFS: readonly TargetDef[] = BASES.map((base, index) => ({
  ...base,
  motionAxis: index === 3 ? "z" : "x",
  motionRange: index === 3 ? 1.15 : 1.8,
  motionSpeed: 0.9 + (index % 3) * 0.16,
  motionPhase: index * 1.7,
}));

export const TARGET_RULES = {
  health: 100,
  respawnSeconds: 5,
  firstShotDelay: 0.5,
  minFireInterval: 2.5,
  maxFireInterval: 4,
  minDamage: 10,
  maxDamage: 25,
  muzzleHeight: 1.85,
  projectileSpeed: 10,
  projectileRange: 50,
  projectileRadius: 0.16,
  aimSpread: 1.6,
} as const;

/** Hit box of a target standing at the given ground position. */
export function targetBounds(x: number, z: number) {
  return { minX: x - 0.4, maxX: x + 0.4, minY: 0.8, maxY: 2.15, minZ: z - 0.3, maxZ: z + 0.3 };
}

export function targetPosition(def: TargetDef, time: number): { x: number; z: number } {
  const offset = Math.sin(time * def.motionSpeed + def.motionPhase) * def.motionRange;
  return def.motionAxis === "x" ? { x: def.x + offset, z: def.z } : { x: def.x, z: def.z + offset };
}
