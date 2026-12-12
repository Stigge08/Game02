import { describe, expect, it } from "vitest";
import { SOLDIER_CLASSES, getSoldierClassDefinition } from "./soldierClasses.js";
import type { WeaponCategory } from "./weapons.js";

const validCategories: readonly WeaponCategory[] = [
  "assault-rifle", "carbine", "short-barrel-rifle", "submachine-gun",
  "light-machine-gun", "designated-marksman-rifle", "bolt-action-rifle",
  "sidearm", "launcher",
];

describe("shared soldier class definitions", () => {
  it("defines the five initial roles with unique stable ids", () => {
    expect(SOLDIER_CLASSES.map(({ id }) => id)).toEqual([
      "assault", "medic", "support", "engineer", "recon",
    ]);
    expect(new Set(SOLDIER_CLASSES.map(({ id }) => id)).size).toBe(5);
  });

  it("provides role intent and valid preferred category metadata", () => {
    for (const soldierClass of SOLDIER_CLASSES) {
      expect(soldierClass.role.trim()).not.toBe("");
      expect(soldierClass.intent.trim()).not.toBe("");
      expect(soldierClass.primaryWeaponCategories.length).toBeGreaterThan(0);
      for (const category of [
        ...soldierClass.primaryWeaponCategories,
        ...soldierClass.alternativeWeaponCategories,
      ]) expect(validCategories).toContain(category);
    }
  });

  it("keeps weapon category preferences shared rather than exclusive", () => {
    const categoryClassCounts = new Map<string, number>();
    for (const soldierClass of SOLDIER_CLASSES) {
      for (const category of [
        ...soldierClass.primaryWeaponCategories,
        ...soldierClass.alternativeWeaponCategories,
      ]) categoryClassCounts.set(category, (categoryClassCounts.get(category) ?? 0) + 1);
    }
    expect(categoryClassCounts.get("carbine")).toBeGreaterThan(1);
  });

  it("looks up class definitions by stable id", () => {
    expect(getSoldierClassDefinition("medic")?.name).toBe("Medic");
    expect(getSoldierClassDefinition("unknown")).toBeUndefined();
  });
});
