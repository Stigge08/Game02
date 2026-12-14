import { describe, expect, it } from "vitest";
import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene } from "three";
import { POSE_SEND_RATE } from "../../../../shared/protocol.js";
import { createMedicalKitModel } from "./medicalKitModel.js";
import { createSupplyPackModel } from "./supplyPackModel.js";
import { SupplyPackVisuals } from "./supplyPackVisuals.js";
import { MEDICAL_KIT } from "../../../../shared/medicalKit.js";

describe("supply pack models", () => {
  it.each(["medical", "ammo"] as const)("tracks the %s owner's active pack until removal, even when carried or depleted", (kind) => {
    const visuals = new SupplyPackVisuals(new Scene(), [], kind, () => "owner", () => {});
    const snapshot = { id: kind, ownerId: "owner", holder: "", x: 0, y: 0, z: 0,
      qx: 0, qy: 0, qz: 0, qw: 1, remaining: 1, capacity: 1, supplyFraction: 1 };
    try {
      visuals.update({ ...snapshot, id: "other", ownerId: "other" });
      expect(visuals.hasOwnedPack("owner")).toBe(false);
      visuals.update(snapshot);
      expect(visuals.hasOwnedPack("owner")).toBe(true);
      visuals.update({ ...snapshot, holder: "other", remaining: 0 });
      expect(visuals.hasOwnedPack("owner")).toBe(true);
      visuals.remove(snapshot.id);
      expect(visuals.hasOwnedPack("owner")).toBe(false);
      expect(visuals.hasOwnedPack("other")).toBe(true);
    } finally {
      visuals.clear();
    }
  });

  it.each(["medical", "ammo"] as const)("smooths held and airborne online %s transforms without delaying holder or release state", (kind) => {
    const scene = new Scene();
    const changes: (string | undefined)[] = [];
    const visuals = new SupplyPackVisuals(scene, [], kind, () => "carrier", () => changes.push(visuals.held()));
    const initial = { id: kind, ownerId: "owner", holder: "", x: 0, y: 0, z: 0,
      qx: 0, qy: 0, qz: 0, qw: 1, remaining: 1, capacity: 1, supplyFraction: 1 };
    try {
      visuals.update(initial, true);
      const model = scene.children[0];
      const held = { ...initial, holder: "carrier", x: 2, qy: 1, qw: 0 };
      visuals.update(held, true);
      expect(changes).toEqual([kind]);
      expect(model.position.x).toBe(0);
      visuals.interpolate(0.5 / POSE_SEND_RATE);
      expect(model.position.x).toBeCloseTo(1);
      expect(model.quaternion.y).toBeCloseTo(Math.SQRT1_2);
      visuals.update({ ...held, supplyFraction: 0.5 }, true);
      visuals.interpolate(0.5 / POSE_SEND_RATE);
      expect(model.position.x).toBe(2);
      visuals.update({ ...initial, x: 4 }, true);
      expect(changes).toEqual([kind, undefined]);
      expect(model.position.x).toBe(2);
      visuals.interpolate(0.5 / POSE_SEND_RATE);
      expect(model.position.x).toBe(3);
      visuals.interpolate(0.5 / POSE_SEND_RATE);
      expect(model.position.x).toBe(4);
      visuals.update({ ...initial, x: 6, qy: 1, qw: 0 }, true);
      visuals.interpolate(0.5 / POSE_SEND_RATE);
      expect(model.position.x).toBe(5);
      expect(model.quaternion.y).toBeCloseTo(Math.SQRT1_2);
      visuals.update({ ...initial, x: 6, qy: 1, qw: 0, supplyFraction: 0.95 }, true);
      visuals.interpolate(0.5 / POSE_SEND_RATE);
      expect(model.position.x).toBe(6);
    } finally {
      visuals.clear();
    }
  });

  it("uses a bounded set of stock indicators for HP-based medical capacity", () => {
    const model = createMedicalKitModel(MEDICAL_KIT.capacity.upgraded);
    try {
      const indicators = model.root.children.filter((child) =>
        child instanceof Mesh && child.geometry instanceof BoxGeometry &&
        child.geometry.parameters.depth === 0.01 && child.material instanceof MeshBasicMaterial);
      expect(indicators).toHaveLength(3);
      model.setRemaining(MEDICAL_KIT.capacity.upgraded - 5, (MEDICAL_KIT.capacity.upgraded - 5) / MEDICAL_KIT.capacity.upgraded);
      expect(model.root.children.length).toBeLessThan(30);
    } finally { model.dispose(); }
  });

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
