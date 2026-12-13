import { describe, expect, it } from "vitest";
import { Mesh, MeshStandardMaterial } from "three";
import { createMedicalKitModel } from "./medicalKitModel.js";

describe("medical kit model", () => {
  it("fades the inner body gradually without recoloring the steel frame", () => {
    const model = createMedicalKitModel(3);
    try {
      const frame = model.root.children.find((child) =>
        child instanceof Mesh && child.material instanceof MeshStandardMaterial && child.material.metalness > 0);
      if (!(frame instanceof Mesh) || !(frame.material instanceof MeshStandardMaterial)) throw new Error("Missing steel frame");
      const frameColor = frame.material.color.getHex();
      const inner = model.body.material;
      if (!(inner instanceof MeshStandardMaterial)) throw new Error("Missing inner material");
      model.setRemaining(3, 1);
      const full = inner.color.r;
      model.setRemaining(1, 0.5);
      const partial = inner.color.r;
      model.setRemaining(0, 0);
      expect(full).toBeGreaterThan(partial);
      expect(partial).toBeGreaterThan(inner.color.r);
      expect(frame.material.color.getHex()).toBe(frameColor);
    } finally {
      model.dispose();
    }
  });
});
