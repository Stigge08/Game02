// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SOLDIER_CLASSES } from "./soldierClasses.js";
import {
  getDefaultSoldierLoadout,
  equippedBombKind,
  getBuiltInSoldierToolOption,
  hasSoldierToolOption,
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
      .toEqual(["ammo-supply-kit", "ammo-supply-kit-upgraded", "compact-artillery", "sentry-gun-kit-heavy"]);
    expect(getDefaultSoldierLoadout("engineer").toolOptions.map((option) => option.id))
      .toEqual(["sentry-gun-kit", "sentry-gun-kit-light"]);
    expect(getDefaultSoldierLoadout("recon").toolOptions.map((option) => option.id))
      .toEqual(["proximity-bomb-kit", "binoculars"]);

    for (const definition of SOLDIER_CLASSES) {
      const loadout = getDefaultSoldierLoadout(definition.id);
      expect(loadout.defaultToolOptionIds.length).toBeGreaterThan(0);
      expect(loadout.defaultToolOptionIds.filter((id) =>
        !loadout.builtInToolOptionIds.some((builtIn) => builtIn === id)).length)
        .toBeLessThanOrEqual(loadout.maxEquippedToolOptions);
      expect(isValidSoldierToolSelection(definition.id, loadout.defaultToolOptionIds)).toBe(true);
    }
  });

  it("accepts only available, unique options within the selected class equipment limit", () => {
    expect(isValidSoldierToolSelection("engineer", ["sentry-gun-kit-heavy"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit-upgraded", "sentry-gun-kit-heavy"])).toBe(true);
    expect(isValidSoldierToolSelection("engineer", ["sentry-gun-kit-light", "sentry-gun-kit"])).toBe(false);
    expect(isValidSoldierToolSelection("medic", ["sentry-gun-kit-light"])).toBe(false);
    expect(isValidSoldierToolSelection("medic", ["medical-kit-upgraded"])).toBe(true);
    expect(isValidSoldierToolSelection("medic", ["medical-kit", "medical-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["medical-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit-upgraded"])).toBe(true);
    expect(isValidSoldierToolSelection("medic", ["ammo-supply-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit", "ammo-supply-kit-upgraded"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["compact-artillery"])).toBe(true);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit", "compact-artillery"])).toBe(true);
    expect(isValidSoldierToolSelection("support", ["repair-tool"])).toBe(false);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit", "ammo-supply-kit"])).toBe(false);
    expect(isValidSoldierToolSelection("unknown", ["ammo-supply-kit"])).toBe(false);
    expect(isValidSoldierToolSelection("support", "ammo-supply-kit")).toBe(false);
    expect(isValidSoldierToolSelection("support", [42])).toBe(false);
  });

  it("keeps built-in variants independent of deployable slots without granting other classes' tools", () => {
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit-upgraded", "compact-artillery"])).toBe(true);
    expect(isValidSoldierToolSelection("recon", ["proximity-bomb-kit", "binoculars"])).toBe(true);
    expect(isValidSoldierToolSelection("support", ["ammo-supply-kit", "ammo-supply-kit-upgraded", "compact-artillery"])).toBe(false);
    expect(getBuiltInSoldierToolOption("support", ["compact-artillery"])).toBe("ammo-supply-kit");
    expect(hasSoldierToolOption("support", ["compact-artillery"], "ammo-supply-kit")).toBe(true);
    expect(hasSoldierToolOption("support", ["compact-artillery"], "ammo-supply-kit-upgraded")).toBe(false);
    expect(hasSoldierToolOption("support", ["ammo-supply-kit-upgraded", "compact-artillery"], "ammo-supply-kit-upgraded")).toBe(true);
    expect(hasSoldierToolOption("support", ["ammo-supply-kit-upgraded"], "ammo-supply-kit")).toBe(false);
    expect(hasSoldierToolOption("recon", ["proximity-bomb-kit"], "binoculars")).toBe(true);
    expect(hasSoldierToolOption("medic", [], "medical-kit")).toBe(true);
    expect(hasSoldierToolOption("medic", [], "ammo-supply-kit")).toBe(false);
    expect(hasSoldierToolOption("engineer", [], "binoculars")).toBe(false);
  });

  it("uses the adhesive bomb slot only for each class's accepted kit", () => {
    expect(equippedBombKind("assault", ["breach-kit"])).toBe("stickyBomb");
    expect(equippedBombKind("recon", ["proximity-bomb-kit"])).toBe("proximityBomb");
    expect(equippedBombKind("recon", ["breach-kit"])).toBeUndefined();
    expect(equippedBombKind("assault", ["proximity-bomb-kit"])).toBeUndefined();
    expect(isValidSoldierToolSelection("recon", ["proximity-mine-kit"])).toBe(false);
    expect(isValidSoldierToolSelection("engineer", ["proximity-bomb-kit"])).toBe(false);
  });

});
