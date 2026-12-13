import { describe, expect, it } from "vitest";
import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { createMedicalKitModel } from "./medicalKitModel.js";
import { createSupplyPackModel } from "./supplyPackModel.js";

describe("supply pack models", () => {
  it("keeps ammunition visually distinct from medical supplies at every stock level", () => {
    const medical = createMedicalKitModel(3);
    const ammo = createSupplyPackModel(3, "ammo");
    try {
      const innerColor = (model: typeof medical) => {
        const material = model.body.material;
        if (!(material instanceof MeshStandardMaterial)) throw new Error("Missing inner material");
        return material.color;
      };
      for (const fraction of [1, 0.5, 0]) {
        medical.setRemaining(Math.ceil(3 * fraction), fraction);
        ammo.setRemaining(Math.ceil(3 * fraction), fraction);
        expect(innerColor(ammo).getHex()).not.toBe(innerColor(medical).getHex());
        expect(innerColor(ammo).g).toBeGreaterThan(innerColor(ammo).r);
      }
      const indicators = (model: typeof medical) => model.root.children.filter((child) =>
        child instanceof Mesh && child.geometry instanceof BoxGeometry &&
        child.geometry.parameters.depth === 0.01 && child.material instanceof MeshBasicMaterial);
      medical.setRemaining(3, 1);
      ammo.setRemaining(3, 1);
      const color = (object: unknown) => {
        if (!(object instanceof Mesh) || !(object.material instanceof MeshBasicMaterial)) throw new Error("Missing indicator");
        return object.material.color;
      };
      const medicalLight = color(indicators(medical)[0]);
      const ammoLight = color(indicators(ammo)[0]);
      expect(medicalLight.g).toBeGreaterThan(medicalLight.r);
      expect(ammoLight.r).toBeGreaterThan(ammoLight.g);
    } finally {
      medical.dispose();
      ammo.dispose();
    }
  });

  it.each(["medical", "ammo"] as const)("fades the %s inner body without recoloring the steel frame", (kind) => {
    const model = kind === "medical" ? createMedicalKitModel(3) : createSupplyPackModel(3, kind);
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
