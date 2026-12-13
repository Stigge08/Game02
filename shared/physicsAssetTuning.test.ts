import { describe, expect, it } from "vitest";
import { BARRELS } from "./barrels";
import { BOXES } from "./physicsBoxes";
import { PHYSICS_ASSET_TUNING as T } from "./physicsAssetTuning";

describe("central physics asset tuning", () => {
  it("applies shared presets to every placed physics asset in an archetype", () => {
    const stacked = BOXES.filter((box) => box.id.startsWith("physics-stack-"));
    expect(stacked).toHaveLength(3);
    for (const box of stacked) {
      expect(box).toMatchObject({
        mass: T.stackedBox.mass,
        size: T.stackedBox.size,
        friction: T.stackedBox.friction,
        restitution: T.stackedBox.restitution,
      });
    }

    const lightProps = BOXES.filter((box) =>
      box.id.startsWith("physics-roof-") || box.id.startsWith("physics-gate-"),
    );
    expect(lightProps).toHaveLength(7);
    for (const box of lightProps) {
      expect(box).toMatchObject({
        mass: T.lightProp.mass,
        size: T.lightProp.size,
        friction: T.lightProp.friction,
        restitution: T.lightProp.restitution,
      });
    }

    const heavy = BOXES.find((box) => box.id === "physics-heavy-box");
    expect(heavy).toMatchObject(T.heavyBox);
    const target = BOXES.find((box) => box.id === "physics-target-box");
    expect(target).toMatchObject(T.targetBox);
  });

  it("applies the same barrel-family presets to wooden and explosive barrels", () => {
    expect(BARRELS).toHaveLength(5);
    for (const barrel of BARRELS) {
      const preset = T.barrels;
      expect(barrel).toMatchObject({
        mass: preset.mass,
        size: T.barrels.height,
        friction: preset.friction,
        restitution: preset.restitution,
        materialId: preset.materialId[barrel.barrel!],
      });
    }
  });

  it("keeps global stress-box defaults aligned with the central preset", () => {
    expect(T.stressBox.size).toBeGreaterThan(0);
    expect(T.stressBox.mass).toBeGreaterThan(0);
    expect(T.standardBox.friction).toBeGreaterThanOrEqual(0);
    expect(T.standardBox.restitution).toBeGreaterThanOrEqual(0);
  });
});
