import { describe, expect, it } from "vitest";
import { createBarrelModel } from "./barrelModels";

describe("procedural barrel models", () => {
  it("creates distinct wooden and explosive 3D groups", () => {
    const wooden = createBarrelModel("wooden");
    const explosive = createBarrelModel("explosive");
    expect(wooden.userData.barrelKind).toBe("wooden");
    expect(explosive.userData.barrelKind).toBe("explosive");
    expect(wooden.children.length).toBeGreaterThan(10);
    expect(explosive.children.length).toBeGreaterThan(5);
    expect(wooden.userData.barrelHeight).not.toBe(explosive.userData.barrelHeight);
  });
});
