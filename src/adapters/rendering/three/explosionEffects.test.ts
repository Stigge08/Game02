import { describe, expect, it } from "vitest";
import { Object3D, Scene, Sprite } from "three";
import { ExplosionEffects } from "./explosionEffects.js";

function layer(burst: Object3D, name: string): Sprite {
  const sprite = burst.getObjectByName(name);
  if (!(sprite instanceof Sprite)) throw new Error(`Missing ${name} layer`);
  return sprite;
}

function visibleParticles(burst: Object3D, name: string): number {
  return burst.children.filter((particle) => particle.name === name && particle.visible).length;
}

describe("explosion effects", () => {
  it("gives barrels a bigger burst and opens with pale smoke before the dark plume", () => {
    const scene = new Scene();
    const effects = new ExplosionEffects(scene);
    const origin = { x: 2, y: 1, z: 3, impulseMultiplier: 10 };
    effects.play(origin);
    effects.play({ ...origin, visualPreset: "barrel" });
    const [standard, barrel] = scene.children;
    expect(layer(barrel, "flash").scale.x).toBeGreaterThan(layer(standard, "flash").scale.x * 2);
    expect(visibleParticles(barrel, "spark")).toBeGreaterThan(visibleParticles(standard, "spark"));
    const standardWhitePuffs = visibleParticles(standard, "white-smoke");
    expect(standardWhitePuffs).toBeGreaterThan(1);
    expect(visibleParticles(barrel, "white-smoke")).toBeGreaterThan(standardWhitePuffs);
    expect(visibleParticles(barrel, "smoke")).toBe(0);
    effects.update(0.35);
    const standardSmoke = layer(standard, "smoke");
    const barrelSmoke = layer(barrel, "smoke");
    expect(layer(barrel, "flash").visible).toBe(false);
    expect(barrelSmoke.position.y).toBeGreaterThan(0);
    expect(barrelSmoke.material.color.getHex()).toBeLessThan(standardSmoke.material.color.getHex());
    expect(layer(barrel, "white-smoke").material.color.getHex()).toBeGreaterThan(barrelSmoke.material.color.getHex());
    effects.update(1);
    expect(visibleParticles(barrel, "white-smoke")).toBe(0);
    expect(visibleParticles(barrel, "smoke")).toBeGreaterThan(0);
    expect(standard.visible).toBe(false);
    expect(barrel.visible).toBe(true);
    effects.update(1.8);
    expect(barrel.visible).toBe(false);
  });

  it("shares the first burst with launchers, then adds a barrel-only burst three times as wide", () => {
    const scene = new Scene();
    const effects = new ExplosionEffects(scene);
    const position = { x: 2, y: 1, z: 3 };
    effects.play({ ...position, visualPreset: "launcher" });
    effects.play({ ...position, visualPreset: "barrel" });
    const [launcher, barrel] = scene.children;
    expect(layer(launcher, "flash").scale.x).toBe(layer(barrel, "flash").scale.x);
    expect(visibleParticles(launcher, "white-smoke")).toBe(visibleParticles(barrel, "white-smoke"));
    const firstCloudWidth = layer(launcher, "white-smoke").scale.x;
    const followUp = barrel.getObjectByName("barrel-follow-up");
    const launcherFollowUp = launcher.getObjectByName("barrel-follow-up");
    if (!followUp || !launcherFollowUp) throw new Error("Missing pooled follow-up stage");

    effects.update(0.175);
    expect(followUp.visible).toBe(false);
    effects.update(0.005);
    expect(followUp.visible).toBe(true);
    expect(launcherFollowUp.visible).toBe(false);
    expect(layer(followUp, "white-smoke").scale.x).toBeCloseTo(firstCloudWidth * 3);
    expect(layer(followUp, "fire").visible).toBe(true);
    effects.update(2.67);
    expect(launcher.visible).toBe(false);
    expect(barrel.visible).toBe(true);
  });

  it("reuses a fixed burst budget under rapid detonations and clears it on a world reset", () => {
    const scene = new Scene();
    const effects = new ExplosionEffects(scene);
    const sprites = scene.children.flatMap((burst) => burst.children);
    for (let x = 0; x < 24; x++) effects.play({ x, y: 0, z: 0, visualPreset: "barrel" });
    const active = scene.children.filter((burst) => burst.visible);
    expect(active.map(({ position }) => position.x).sort((a, b) => a - b)).toEqual([16, 17, 18, 19, 20, 21, 22, 23]);
    expect(scene.children.flatMap((burst) => burst.children)).toEqual(sprites);
    effects.update(0.3);
    effects.play({ x: 41, y: 0, z: 0, visualPreset: "launcher" });
    const reused = scene.children.find(({ position }) => position.x === 41);
    expect(reused?.getObjectByName("barrel-follow-up")?.visible).toBe(false);
    effects.clear();
    expect(scene.children.some((burst) => burst.visible)).toBe(false);
    effects.play({ x: 42, y: 0, z: 0 });
    expect(scene.children.filter((burst) => burst.visible).map(({ position }) => position.x)).toEqual([42]);
  });
});
