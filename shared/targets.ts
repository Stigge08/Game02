import type { RagdollWeaponSlot } from "./ragdolls.js";
import { EXPLOSIVE_RULES } from "./explosives.js";
import { WEAPON_RULES } from "./protocol.js";

export type TargetDef = {
  id: string;
  x: number;
  z: number;
  motionAxis: "x" | "z";
  motionRange: number;
  motionSpeed: number;
  motionPhase: number;
  weaponSlot: RagdollWeaponSlot;
  /** Practice targets never shoot back. */
  fires: boolean;
  invincible?: true;
};

export const TARGET_WEAPON_SLOTS = [0, 1, 2] as const;
export const PRACTICE_TARGET_ID = "target-practice";

export function randomTargetWeapon(random: () => number = Math.random): 0 | 1 | 2 {
  const roll = random();
  const index = Math.min(
    TARGET_WEAPON_SLOTS.length - 1,
    Math.max(0, Math.floor(roll * TARGET_WEAPON_SLOTS.length)),
  );
  return TARGET_WEAPON_SLOTS[index];
}

const BASES = [
  { id: "target-left", x: -7.3, z: -13.1, weaponSlot: -1 as const },
  { id: "target-back", x: 0, z: -15.7, weaponSlot: -1 as const },
  { id: "target-right", x: 7.5, z: -13.4, weaponSlot: -1 as const },
  { id: "target-center", x: 0, z: 0, weaponSlot: -1 as const },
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
    id: PRACTICE_TARGET_ID, x: 5, z: 8, weaponSlot: 2,
    motionAxis: "x", motionRange: 0, motionSpeed: 0, motionPhase: 0, fires: false, invincible: true,
  },
];

/** Target rigs face the spawn area (+Z); yaw follows the player convention. */
export const TARGET_YAW = Math.PI;

/** The exact firing stats and projectile shapes of each player weapon. */
export const TARGET_WEAPON_RULES = {
  0: {
    kind: "bullet" as const,
    damage: WEAPON_RULES[0].damage,
    fireInterval: 1 / WEAPON_RULES[0].shotsPerSecond,
    projectileSpeed: 100,
    projectileRadius: 0.045,
    boxImpulse: WEAPON_RULES[0].boxImpulse,
  },
  1: {
    kind: "bullet" as const,
    damage: WEAPON_RULES[1].damage,
    fireInterval: 1 / WEAPON_RULES[1].shotsPerSecond,
    projectileSpeed: 100,
    projectileRadius: 0.045,
    boxImpulse: WEAPON_RULES[1].boxImpulse,
  },
  2: {
    kind: "impactGrenade" as const,
    damage: 0,
    fireInterval: EXPLOSIVE_RULES.impactGrenade.cooldown,
    projectileSpeed: EXPLOSIVE_RULES.impactGrenade.speed,
    projectileRadius: EXPLOSIVE_RULES.impactGrenade.radius,
    boxImpulse: 0,
  },
} as const;

export function targetWeaponRule(slot: RagdollWeaponSlot) {
  return slot === -1 ? undefined : TARGET_WEAPON_RULES[slot];
}

export const TARGET_RULES = {
  health: 100,
  respawnSeconds: 5,
  firstShotDelay: 0.5,
  // Shots leave from the rig's chest/shoulder height.
  muzzleHeight: 1.4,
  projectileRange: 50,
  aimSpread: 1.6,
} as const;

/** 0 means target weapons deal no health damage; player weapon damage is never passed here. */
export function scaleBotDamage(baseDamage: number, percent: number): number {
  if (!Number.isFinite(baseDamage) || baseDamage < 0 ||
      !Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new RangeError("Invalid bot damage input");
  }
  if (baseDamage === 0 || percent === 0) return 0;
  return Math.max(1, Math.round(baseDamage * percent / 100));
}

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
