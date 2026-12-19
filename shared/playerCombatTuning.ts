import type { SoldierClassId } from "./soldierClasses.js";

/** Player combat balance. Values are owned by the repository owner (@Stigge08).
 * Agents must ask for and receive explicit owner approval before changing weapon tuning.
 * Fire rate is in shots per second, reload and fuse times are in seconds,
 * distances are in metres, and projectile speeds are in metres per second.
 */
export const SHOT_RAGDOLL_IMPULSE = 14;

export const FIREARM_TUNING = {
  "arc-carbine": {
    damage: 75,
    fireRate: 8.5,
    magazineSize: 24,
    reserve: 72,
    reloadTime: 1.35,
    effectiveRange: 80,
    boxImpulse: 1.5,
  },
  "sidekick": {
    damage: 100,
    fireRate: 4.2,
    magazineSize: 12,
    reserve: 60,
    reloadTime: 0.5,
    effectiveRange: 80,
    boxImpulse: 2.2,
  },
  "assault-rifle": {
    damage: 55,
    fireRate: 7.5,
    magazineSize: 30,
    reserve: 90,
    reloadTime: 1.65,
    effectiveRange: 85,
    boxImpulse: 1.6,
  },
  "short-barrel-rifle": {
    damage: 48,
    fireRate: 9,
    magazineSize: 28,
    reserve: 84,
    reloadTime: 1.5,
    effectiveRange: 60,
    boxImpulse: 1.25,
  },
  "submachine-gun": {
    damage: 34,
    fireRate: 12,
    magazineSize: 32,
    reserve: 96,
    reloadTime: 1.35,
    effectiveRange: 45,
    boxImpulse: 0.95,
  },
  "light-machine-gun": {
    damage: 46,
    fireRate: 10,
    magazineSize: 60,
    reserve: 120,
    reloadTime: 2.8,
    effectiveRange: 80,
    boxImpulse: 1.55,
  },
  "designated-marksman-rifle": {
    damage: 80,
    fireRate: 3.5,
    magazineSize: 12,
    reserve: 48,
    reloadTime: 1.75,
    effectiveRange: 105,
    boxImpulse: 2.2,
  },
  "bolt-action-rifle": {
    damage: 95,
    fireRate: 1.1,
    magazineSize: 5,
    reserve: 25,
    reloadTime: 2.15,
    effectiveRange: 130,
    boxImpulse: 2.6,
  },
} as const;

export const GRENADE_LAUNCHER_TUNING = {
  magazineSize: 1,
  reserve: 1,
  reloadTime: 1.5,
  damage: 0,
  projectileGravityScale: 0.80,
} as const;

export const ROCKET_LAUNCHER_TUNING = {
  projectileSpeed: 38,
  projectileGravityScale: 0.30,
} as const;

export const FIREARM_BALLISTICS = {
  speed: 180,
  gravity: 9.8,
  maxInFlight: 256,
  maxSweepSeconds: 1 / 30,
} as const;

const ADHESIVE_BOMB = {
  radius: 0.2,
  mass: 0.25,
  speed: 11,
  lifetime: Number.POSITIVE_INFINITY,
  cooldown: 0.25,
} as const;
export const GRENADE_CAPACITY = 2;
export const BOMB_BODY = {
  half: { x: 0.12, y: 0.07, z: 0.045 },
  backOffset: 0.059,
  surfaceGap: 0.002,
  contactPrediction: 0.1,
} as const;
export const PROXIMITY_BOMB = {
  armSeconds: 1.5,
  triggerRadius: 1.5,
  lifetime: 60,
} as const;

export const EXPLOSIVE_RULES = {
  grenade: { radius: 0.18, mass: 0.3, speed: 12, lifetime: 2.5, cooldown: 1.2 },
  impactGrenade: {
    radius: 0.16,
    mass: 0.08,
    speed: 25,
    lifetime: 5,
    cooldown: 0.8,
  },
  stickyBomb: ADHESIVE_BOMB,
  proximityBomb: { ...ADHESIVE_BOMB, lifetime: PROXIMITY_BOMB.lifetime },
} as const;

export const BLAST_RADIUS = 4;

export const ARMOR_PROFILES = {
  light: { tier: "light", torsoReduction: 0.1 },
  medium: { tier: "medium", torsoReduction: 0.2 },
  heavy: { tier: "heavy", torsoReduction: 0.3 },
} as const;

export const ARMOR_BY_CLASS = {
  assault: "medium",
  medic: "light",
  support: "heavy",
  engineer: "medium",
  recon: "light",
} as const satisfies Record<SoldierClassId, keyof typeof ARMOR_PROFILES>;

export const HELMET_REDUCTION = { min: 0.65, max: 0.85 } as const;
