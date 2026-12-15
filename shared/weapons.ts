import { EXPLOSIVE_RULES } from "./explosives.js";

export const SHOT_RAGDOLL_IMPULSE = 14;

/**
 * Cross-runtime definitions for the firearms currently available to players.
 *
 * Keep gameplay tuning here so the browser weapon system and authoritative server
 * rules cannot silently drift apart. Presentation-specific meshes remain in the
 * rendering layer and are referenced by stable model ids.
 */
export type WeaponCategory =
  | "assault-rifle"
  | "carbine"
  | "short-barrel-rifle"
  | "submachine-gun"
  | "light-machine-gun"
  | "designated-marksman-rifle"
  | "bolt-action-rifle"
  | "sidearm"
  | "launcher";

export type WeaponFireMode = "semi-auto" | "burst" | "full-auto";

export type WeaponHandling = {
  /** Short, human-readable handling identity for future loadout UI. */
  profile: "balanced" | "quick";
};

export type WeaponDefinition = {
  id: string;
  name: string;
  category: WeaponCategory;
  /** Existing HUD label; retained for backwards-compatible presentation. */
  type: string;
  damageType: "energy" | "kinetic";
  fireMode: WeaponFireMode;
  damage: number;
  fireRate: number;
  magazineSize: number;
  reserve: number;
  reloadTime: number;
  effectiveRange: number;
  boxImpulse: number;
  handling: WeaponHandling;
  modelId: string;
};

function kinetic<Id extends string>(
  id: Id, name: string, category: WeaponCategory, fireMode: WeaponFireMode,
  damage: number, fireRate: number, magazineSize: number, reserve: number, reloadTime: number, effectiveRange: number,
  boxImpulse: number, profile: WeaponHandling["profile"] = "balanced",
) {
  return {
    id, name, category, fireMode, damage, fireRate, magazineSize, reserve, reloadTime, effectiveRange, boxImpulse,
    modelId: id, damageType: "kinetic", type: `${fireMode.toUpperCase().replace("-", " ")} / KINETIC`, handling: { profile },
  } as const satisfies WeaponDefinition;
}

export const WEAPON_CATALOGUE = [
  {
    id: "arc-carbine",
    name: "ARC CARBINE",
    category: "carbine",
    type: "FULL AUTO / ENERGY",
    damageType: "energy",
    fireMode: "full-auto",
    damage: 75,
    fireRate: 8.5,
    magazineSize: 24,
    reserve: 72,
    reloadTime: 1.35,
    effectiveRange: 80,
    boxImpulse: 1.5,
    handling: { profile: "balanced" },
    modelId: "arc-carbine",
  },
  {
    id: "sidekick",
    name: "SIDEKICK",
    category: "sidearm",
    type: "SEMI AUTO / KINETIC",
    damageType: "kinetic",
    fireMode: "semi-auto",
    damage: 100,
    fireRate: 4.2,
    magazineSize: 12,
    reserve: 60,
    reloadTime: 0.5,
    effectiveRange: 80,
    boxImpulse: 2.2,
    handling: { profile: "quick" },
    modelId: "sidekick",
  },
  kinetic("assault-rifle", "ASSAULT RIFLE", "assault-rifle", "full-auto", 55, 7.5, 30, 90, 1.65, 85, 1.6),
  kinetic("short-barrel-rifle", "SHORT-BARREL RIFLE", "short-barrel-rifle", "full-auto", 48, 9, 28, 84, 1.5, 60, 1.25, "quick"),
  kinetic("submachine-gun", "SMG", "submachine-gun", "full-auto", 34, 12, 32, 96, 1.35, 45, 0.95, "quick"),
  kinetic("light-machine-gun", "LMG", "light-machine-gun", "full-auto", 46, 10, 60, 120, 2.8, 80, 1.55),
  kinetic("designated-marksman-rifle", "DMR", "designated-marksman-rifle", "semi-auto", 80, 3.5, 12, 48, 1.75, 105, 2.2),
  kinetic("bolt-action-rifle", "BOLT-ACTION RIFLE", "bolt-action-rifle", "semi-auto", 95, 1.1, 5, 25, 2.15, 130, 2.6),
] as const satisfies readonly WeaponDefinition[];

export type WeaponId = (typeof WEAPON_CATALOGUE)[number]["id"];
export type PrimaryWeaponId = Exclude<WeaponId, "sidekick">;
export const PRIMARY_WEAPONS = WEAPON_CATALOGUE.filter((weapon) => weapon.id !== "sidekick");

export const GRENADE_LAUNCHER_INDEX = 2;
export const GRENADE_LAUNCHER = {
  id: "grenade-launcher",
  name: "GRENADE LAUNCHER",
  type: "SEMI AUTO / EXPLOSIVE",
  magazineSize: 1,
  reserve: 1,
  fireRate: 1 / EXPLOSIVE_RULES.impactGrenade.cooldown,
  reloadTime: 1.5,
  damage: 0,
  projectileSpeed: EXPLOSIVE_RULES.impactGrenade.speed,
  projectileGravityScale: 0.80,
} as const;
export const LAUNCHER_CATALOGUE = [
  GRENADE_LAUNCHER,
  { ...GRENADE_LAUNCHER, id: "rocket-launcher", name: "ROCKET LAUNCHER", projectileSpeed: 38, projectileGravityScale: 0.30 },
] as const;
export type LauncherId = (typeof LAUNCHER_CATALOGUE)[number]["id"];
export const PERSONAL_WEAPONS = [WEAPON_CATALOGUE[0], WEAPON_CATALOGUE[1], GRENADE_LAUNCHER] as const;
export const STICKY_BOMB_INDEX = PERSONAL_WEAPONS.length;

export function getWeaponDefinition(id: string) {
  return WEAPON_CATALOGUE.find((weapon) => weapon.id === id);
}

export function getPrimaryWeapon(id: unknown) {
  return PRIMARY_WEAPONS.find((weapon) => weapon.id === id);
}

export function getLauncher(id: unknown) {
  return LAUNCHER_CATALOGUE.find((launcher) => launcher.id === id);
}
