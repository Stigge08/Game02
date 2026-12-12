/**
 * Cross-runtime class-role definitions for the initial soldier roster.
 *
 * Weapon categories are preferences, not access restrictions. This module does
 * not assign sidearms, gadgets, factions, abilities or concrete loadouts.
 */
import type { WeaponCategory } from "./weapons.js";

export type SoldierClassId = "assault" | "medic" | "support" | "engineer" | "recon";

export type SoldierClassDefinition = {
  id: SoldierClassId;
  name: string;
  role: string;
  primaryWeaponCategories: readonly WeaponCategory[];
  alternativeWeaponCategories: readonly WeaponCategory[];
  intent: string;
};

export const SOLDIER_CLASSES = [
  {
    id: "assault",
    name: "Assault",
    role: "Frontline combat and general-purpose engagement.",
    primaryWeaponCategories: ["assault-rifle", "carbine"],
    alternativeWeaponCategories: ["short-barrel-rifle"],
    intent: "Dependable short-to-medium-range performance as a versatile combat class.",
  },
  {
    id: "medic",
    name: "Medic",
    role: "Sustain the squad and recover teammates.",
    primaryWeaponCategories: ["submachine-gun", "carbine"],
    alternativeWeaponCategories: ["assault-rifle"],
    intent: "Favor mobility and close-range handling while supporting team survival.",
  },
  {
    id: "support",
    name: "Support",
    role: "Suppression and sustained fire.",
    primaryWeaponCategories: ["light-machine-gun"],
    alternativeWeaponCategories: ["assault-rifle"],
    intent: "Control lanes with sustained fire, balanced by weight, handling or reload constraints.",
  },
  {
    id: "engineer",
    name: "Engineer",
    role: "Vehicle interaction, repairs and anti-vehicle duties.",
    primaryWeaponCategories: ["submachine-gun", "carbine"],
    alternativeWeaponCategories: ["short-barrel-rifle"],
    intent: "Remain effective in close combat while specialist responsibilities define team value.",
  },
  {
    id: "recon",
    name: "Recon",
    role: "Observation, target information and precision engagement.",
    primaryWeaponCategories: ["bolt-action-rifle", "designated-marksman-rifle"],
    alternativeWeaponCategories: ["carbine"],
    intent: "Reward careful positioning and information gathering without making the class purely passive.",
  },
] as const satisfies readonly SoldierClassDefinition[];

export function getSoldierClassDefinition(id: string): SoldierClassDefinition | undefined {
  return SOLDIER_CLASSES.find((soldierClass) => soldierClass.id === id);
}
