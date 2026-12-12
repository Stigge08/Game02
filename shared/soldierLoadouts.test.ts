// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SOLDIER_CLASSES } from "./soldierClasses.js";
import { getDefaultSoldierLoadout, getSoldierSpecialTool } from "./soldierLoadouts.js";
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

  it("keeps the special tool fixed to the selected class", () => {
    expect(getSoldierSpecialTool("medic").id).toBe("medical-kit");
    expect(getSoldierSpecialTool("medic").capabilities).toEqual([
      "Revive downed teammates",
      "Throw medical packs to restore health",
    ]);
    expect(getSoldierSpecialTool("engineer").id).toBe("repair-and-resupply-tool");
    expect(getSoldierSpecialTool("engineer").capabilities).toContain("Repair friendly equipment and structures");
    expect(getSoldierSpecialTool("recon").id).toBe("proximity-mine-kit");
    expect(new Set(SOLDIER_CLASSES.map((item) => getSoldierSpecialTool(item.id).id)).size)
      .toBe(SOLDIER_CLASSES.length);
  });
});
