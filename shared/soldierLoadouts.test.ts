// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SOLDIER_CLASSES } from "./soldierClasses.js";
import {
  getDefaultSoldierLoadout,
  isValidSoldierToolSelection,
} from "./soldierLoadouts.js";
import { WEAPON_CATALOGUE } from "./weapons.js";

describe("soldier default loadouts", () => {
  it("gives every class a sidearm and a valid primary from the shared catalogue", () => {
    for (const definition of SOLDIER_CLASSES) {
      const loadout = getDefaultSoldierLoadout(definition.id);
      expect(loadout.sidearmWeaponId).toBe("sidekick");
      expect(WEAPON_CATALOGUE.some((weapon) => weapon.id === loadout.primaryWeaponId)).toBe(true);
      expect(loadout.weaponAccess).toBe("shared");
    }
  });

  it("selects a primary matching a preferred category when one exists", () => {
    const loadout = getDefaultSoldierLoadout("assault");
    const weapon = WEAPON_CATALOGUE.find((item) => item.id === loadout.primaryWeaponId);
    expect(weapon).toBeDefined();
    expect(SOLDIER_CLASSES.find((item) => item.id === "assault")!.primaryWeaponCategories)
      .toContain(weapon!.category);
  });

  it("defines class-specific options, default arrays and per-class equipment limits", () => {
    expect(getDefaultSoldierLoadout("support").toolOptions.map((option) => option.id))
      .toEqual(["ammo-supply-kit", "ammo-supply-kit-upgraded", "compact-artillery"]);
    expect(getDefaultSoldierLoadout("engineer").toolOptions.map((option) => option.id))
      .toEqual(["sentry-gun-kit", "sentry-gun-kit-light", "sentry-gun-kit-heavy", "repair-tool"]);
    expect(getDefaultSoldierLoadout("recon").toolOptions.map((option) => option.id))
      .toEqual(["proximity-mine-kit", "binoculars"]);

    for (const definition of SOLDIER_CLASSES) {
      const loadout = getDefaultSoldierLoadout(definition.id);
      expect(loadout.defaultToolOptionIds.length).toBeGreaterThan(0);
      expect(loadout.defaultToolOptionIds.length).toBeLessThanOrEqual(loadout.maxEquippedToolOptions);
      expect(isValidSoldierToolSelection(definition.id, loadout.defaultToolOptionIds)).toBe(true);
    }
  });

  it("accepts only available, unique options within the selected class equipment limit", () => {
    expect(isValidSoldierToolSelection("engineer", ["sentry-gun-kit-heavy"])).toBe(true);
    expect(isValidSoldierToolSelection("engineer", ["sentry-gun-kit-light", "sentry-gun-kit"])).toBe(false);
    expect(isValidSoldierToolSelection("medic", ["sentry-gun-kit-light"])).toBe(false);
    expect(isValidSoldierToolSelection("medic", ["medical-kit-upgraded"])).toBe(true);
    expect(isValidSoldierToolSelection("medic", ["medical-kit", "medical-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["medical-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit-upgraded"])).toBe(true);
    expect(isValidSoldierToolSelection("medic", ["ammo-supply-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit", "ammo-supply-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["compact-artillery"])).toBe(true);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit", "compact-artillery"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["repair-tool"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit", "ammo-supply-kit"])).toBe(false);
    expect(isValidSoldierToolSelection("unknown", ["ammo-supply-kit"])).toBe(false);
    expect(isValidSoldierToolSelection("support", "ammo-supply-kit")).toBe(false);
    expect(isValidSoldierToolSelection("support", [42])).toBe(false);
  });

  it("keeps the Repair Tool focused on repairs rather than ammunition", () => {
    const repairTool = getDefaultSoldierLoadout("engineer").toolOptions
      .find((option) => option.id === "repair-tool");
    expect(repairTool?.name).toBe("Repair Tool");
    expect(repairTool?.capabilities).toEqual([
      "Repair friendly structures, equipment and deployables",
    ]);
  });
});
