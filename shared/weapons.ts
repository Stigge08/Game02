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

/**
 * Initial catalogue intentionally describes the two existing firearms only.
 * Launchers and sticky bombs keep their current dedicated explosive/gadget flows.
 */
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
] as const satisfies readonly WeaponDefinition[];

export type WeaponId = (typeof WEAPON_CATALOGUE)[number]["id"];

export const GRENADE_LAUNCHER_INDEX = WEAPON_CATALOGUE.length;
export const GRENADE_LAUNCHER = {
  name: "GRENADE LAUNCHER",
  type: "SEMI AUTO / EXPLOSIVE",
  magazineSize: 1,
  reserve: 1,
  fireRate: 1 / EXPLOSIVE_RULES.impactGrenade.cooldown,
  reloadTime: 1.5,
  damage: 0,
} as const;
export const PERSONAL_WEAPONS = [...WEAPON_CATALOGUE, GRENADE_LAUNCHER] as const;
export const STICKY_BOMB_INDEX = PERSONAL_WEAPONS.length;

export function getWeaponDefinition(id: string): WeaponDefinition | undefined {
  return WEAPON_CATALOGUE.find((weapon) => weapon.id === id);
}
