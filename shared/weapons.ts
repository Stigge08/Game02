import { FIREARM_TUNING, GRENADE_LAUNCHER_TUNING, ROCKET_LAUNCHER_TUNING } from "./playerCombatTuning.js";
import { EXPLOSIVE_RULES } from "./explosives.js";

export { SHOT_RAGDOLL_IMPULSE } from "./playerCombatTuning.js";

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

function kinetic<Id extends Exclude<keyof typeof FIREARM_TUNING, "arc-carbine" | "sidekick">>(
  id: Id, name: string, category: WeaponCategory, fireMode: WeaponFireMode,
  profile: WeaponHandling["profile"] = "balanced",
) {
  return {
    id, name, category, fireMode, ...FIREARM_TUNING[id],
    modelId: id, damageType: "kinetic", type: `${fireMode.toUpperCase().replace("-", " ")} / KINETIC`, handling: { profile },
  } as const satisfies WeaponDefinition;
}

export const WEAPON_CATALOGUE = [
  {
    id: "arc-carbine",
    ...FIREARM_TUNING["arc-carbine"],
    name: "ARC CARBINE",
    category: "carbine",
    type: "FULL AUTO / ENERGY",
    damageType: "energy",
    fireMode: "full-auto",
    handling: { profile: "balanced" },
    modelId: "arc-carbine",
  },
  {
    id: "sidekick",
    ...FIREARM_TUNING["sidekick"],
    name: "SIDEKICK",
    category: "sidearm",
    type: "SEMI AUTO / KINETIC",
    damageType: "kinetic",
    fireMode: "semi-auto",
    handling: { profile: "quick" },
    modelId: "sidekick",
  },
  kinetic("assault-rifle", "ASSAULT RIFLE", "assault-rifle", "full-auto"),
  kinetic("short-barrel-rifle", "SHORT-BARREL RIFLE", "short-barrel-rifle", "full-auto", "quick"),
  kinetic("submachine-gun", "SMG", "submachine-gun", "full-auto", "quick"),
  kinetic("light-machine-gun", "LMG", "light-machine-gun", "full-auto"),
  kinetic("designated-marksman-rifle", "DMR", "designated-marksman-rifle", "semi-auto"),
  kinetic("bolt-action-rifle", "BOLT-ACTION RIFLE", "bolt-action-rifle", "semi-auto"),
] as const satisfies readonly WeaponDefinition[];

export type WeaponId = (typeof WEAPON_CATALOGUE)[number]["id"];
export type PrimaryWeaponId = Exclude<WeaponId, "sidekick">;
export const PRIMARY_WEAPONS = WEAPON_CATALOGUE.filter((weapon) => weapon.id !== "sidekick");

export const GRENADE_LAUNCHER_INDEX = 2;
export const GRENADE_LAUNCHER = {
  id: "grenade-launcher",
  name: "GRENADE LAUNCHER",
  type: "SEMI AUTO / EXPLOSIVE",
  ...GRENADE_LAUNCHER_TUNING,
  fireRate: 1 / EXPLOSIVE_RULES.impactGrenade.cooldown,
  projectileSpeed: EXPLOSIVE_RULES.impactGrenade.speed,
} as const;
export const LAUNCHER_CATALOGUE = [
  GRENADE_LAUNCHER,
  { ...GRENADE_LAUNCHER, id: "rocket-launcher", name: "ROCKET LAUNCHER", ...ROCKET_LAUNCHER_TUNING },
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
