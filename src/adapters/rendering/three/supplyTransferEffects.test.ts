import { Mesh, Scene, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { SupplyTransferEffects } from "./supplyTransferEffects.js";

describe("SupplyTransferEffects", () => {
  it("throttles healing pulses and follows a moving recipient while spinning and fading", () => {
    const scene = new Scene();
    const effects = new SupplyTransferEffects(scene);
    const origin = { x: 0, y: 0, z: 0 };
    const recipient = new Vector3(1, 1, 0);
    effects.heal(origin, 1000);
    effects.heal(origin, 1100);
    effects.update(0.2, recipient);
    const shown = scene.children.filter((model) => model.visible);
    expect(shown).toHaveLength(1);
    const pack = shown[0];
    const body = pack.children[0];
    if (!(body instanceof Mesh) || Array.isArray(body.material)) throw new Error("Missing supply pack body");
    const rotation = pack.rotation.y;
    const opacity = body.material.opacity;
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
    expect(pack.position.x).toBeGreaterThan(origin.x);
    expect(pack.position.x).toBeLessThan(recipient.x);

    recipient.x = 2;
    effects.update(0.36, recipient);
    expect(pack.position.x).toBeGreaterThan(1);
    expect(pack.rotation.y).toBeGreaterThan(rotation);
    expect(body.material.opacity).toBeLessThan(opacity);
    effects.update(0.1, recipient);
    expect(pack.visible).toBe(false);
  });

  it("staggers ammo packs and cancels pending and visible packs on clear", () => {
    const scene = new Scene();
    const effects = new SupplyTransferEffects(scene);
    const recipient = new Vector3(1, 1, 0);
    effects.resupply({ x: 0, y: 0, z: 0 });
    effects.update(0.08, recipient);
    expect(scene.children.filter((model) => model.visible)).toHaveLength(1);
    effects.update(0.16, recipient);
    expect(scene.children.filter((model) => model.visible)).toHaveLength(2);
    effects.clear();
    effects.update(0.3, recipient);
    expect(scene.children.some((model) => model.visible)).toBe(false);
  });
});
