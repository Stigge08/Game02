import { describe, expect, it } from "vitest";
import { ClassEquipmentControls } from "./classEquipmentControls";

describe("temporary class equipment", () => {
  it("gives nearby interactions priority and does not equip on unavailable class equipment", () => {
    const controls = new ClassEquipmentControls();
    expect(controls.begin("medical-kit", true)).toBe(false);
    expect(controls.begin(undefined, false)).toBe(false);
    expect(controls.primaryAction()).toBeUndefined();
    expect(controls.tool).toBeUndefined();
  });

  it("keeps the selected pack equipped until E is released and consumes clicks as throws", () => {
    const controls = new ClassEquipmentControls();
    expect(controls.begin("ammo-supply-kit-upgraded", false)).toBe(true);
    expect(controls.primaryAction()).toBe("throw-pack");
    controls.aim(true);
    expect(controls.aiming).toBe(false);
    expect(controls.begin("binoculars", false)).toBe(false);
    expect(controls.tool).toBe("ammo-supply-kit-upgraded");
    controls.release();
    expect(controls.primaryAction()).toBeUndefined();
    expect(controls.tool).toBeUndefined();
  });

  it.each(["medical-kit", "medical-kit-upgraded", "ammo-supply-kit", "ammo-supply-kit-upgraded"] as const)(
    "does not equip an unavailable %s and allows it again once the deployed pack is removed", (tool) => {
      const controls = new ClassEquipmentControls();
      expect(controls.begin(tool, false, false)).toBe(false);
      expect(controls.tool).toBeUndefined();
      expect(controls.primaryAction()).toBeUndefined();
      expect(controls.begin(tool, false, true)).toBe(true);
      expect(controls.tool).toBe(tool);
    },
  );

  it("uses right-button hold for binocular zoom and clears zoom on release or cancellation", () => {
    const controls = new ClassEquipmentControls();
    controls.begin("binoculars", false);
    expect(controls.aiming).toBe(false);
    expect(controls.primaryAction()).toBe("spot");
    controls.aim(true);
    expect(controls.aiming).toBe(true);
    controls.aim(false);
    expect(controls.tool).toBe("binoculars");
    expect(controls.aiming).toBe(false);
    controls.aim(true);
    controls.release();
    expect(controls.aiming).toBe(false);
    expect(controls.primaryAction()).toBeUndefined();
    controls.begin("medical-kit", false);
    expect(controls.primaryAction()).toBe("throw-pack");
  });
});
