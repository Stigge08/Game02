import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { TargetRig } from "./targetRig.js";

describe("TargetRig", () => {
  it("builds a complete limb rig with a held weapon", () => {
    const rig = new TargetRig(
      {
        id: "target-test",
        weaponSlot: 2,
        bodyColor: 0xcf7955,
        accentColor: 0x49584d,
      },
      (color) => new THREE.MeshToonMaterial({ color }),
    );
    const names = rig.parts.map((part) => part.name);

    expect(names).toContain("target-test-head");
    expect(names).toContain("target-test-pelvis");
    expect(names).toContain("target-test-hand-left");
    expect(names).toContain("target-test-hand-right");
    expect(names).toContain("target-test-foot-left");
    expect(names).toContain("target-test-foot-right");
    expect(rig.weapon.children.length).toBeGreaterThan(0);
  });

  it("creates distinct weapon visuals for all three implemented slots", () => {
    const weapons = ([0, 1, 2] as const).map((weaponSlot) =>
      new TargetRig(
        {
          id: `target-${weaponSlot}`,
          weaponSlot,
          bodyColor: 0xcf7955,
          accentColor: 0x49584d,
        },
        (color) => new THREE.MeshToonMaterial({ color }),
      ).weapon,
    );

    expect(weapons[0].children).not.toEqual(weapons[1].children);
    expect(weapons[1].children).not.toEqual(weapons[2].children);
  });
});
