import { describe, expect, it } from "vitest";
import { Points, Sprite } from "three";
import { FireEffect } from "./fireEffect.js";

describe("fire effect", () => {
  it("strengthens the flame, heat shimmer and ember emission as the intensity rises", () => {
    const fire = new FireEffect();
    const heat = fire.root.getObjectByName("heat-shimmer");
    const embers = fire.root.getObjectByName("embers");
    if (!(heat instanceof Sprite) || !(embers instanceof Points)) throw new Error("Missing fire visuals");

    fire.update(0, 0.4);
    const weakHeight = fire.root.scale.y;
    const weakShimmer = heat.material.opacity;
    const weakEmbers = embers.geometry.drawRange.count;
    expect(weakEmbers).toBeGreaterThan(0);

    fire.update(0, 0.55);
    expect(fire.root.scale.y).toBeGreaterThan(weakHeight * 1.2);
    expect(heat.material.opacity).toBeGreaterThan(weakShimmer);
    expect(embers.geometry.drawRange.count).toBeGreaterThan(weakEmbers);
    const positions = embers.geometry.getAttribute("position");
    expect(embers.geometry.drawRange.count).toBeLessThanOrEqual(positions.count);
    const firstHeight = positions.getY(0);
    fire.update(0.1, 1);
    expect(positions.getY(0)).toBeGreaterThan(firstHeight);

    fire.update(0, 0);
    expect(fire.root.visible).toBe(false);
    expect(embers.geometry.drawRange.count).toBe(0);
    fire.dispose();
  });
});
