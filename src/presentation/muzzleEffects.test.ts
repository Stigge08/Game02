import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { LAUNCHER_CATALOGUE, WEAPON_CATALOGUE } from "../../shared/weapons.js";
import { MuzzleEffects } from "./muzzleEffects.js";

describe("muzzle effects", () => {
  it("uses the muzzle's world position and direction, then fades and cleans up", () => {
    const scene = new THREE.Scene();
    const weapon = new THREE.Group();
    const muzzle = new THREE.Object3D();
    weapon.position.set(3, 2, 1);
    weapon.rotation.y = Math.PI / 2;
    muzzle.position.z = -0.5;
    weapon.add(muzzle);
    scene.add(weapon);
    const effects = new MuzzleEffects(scene);
    effects.fire(muzzle, "assault-rifle");
    const burst = scene.getObjectByName("muzzle-effect")!;
    expect(burst.position.distanceTo(muzzle.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-8);
    const flame = burst.getObjectByName("muzzle-flame") as THREE.Sprite;
    const smoke = burst.getObjectByName("muzzle-smoke") as THREE.Sprite;
    expect(flame.material.map).toBe(smoke.material.map);
    const direction = flame.getWorldPosition(new THREE.Vector3()).sub(burst.position);
    expect(direction.x).toBeLessThan(0);
    weapon.position.x += 1;
    effects.update(0.03);
    expect(burst.position.distanceTo(muzzle.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-8);
    effects.update(0.2);
    expect(flame.visible).toBe(false);
    expect(burst.visible).toBe(true);
    expect(smoke.visible).toBe(true);
    expect(smoke.material.opacity).toBeGreaterThan(0);
    effects.update(1);
    expect(burst.visible).toBe(false);
    effects.dispose();
    expect(scene.children).toEqual([weapon]);
  });

  it("supports every weapon, with smaller sidearms and stronger launchers", () => {
    const scene = new THREE.Scene();
    const effects = new MuzzleEffects(scene);
    const muzzle = new THREE.Object3D();
    for (const weapon of [...WEAPON_CATALOGUE, ...LAUNCHER_CATALOGUE]) effects.fire(muzzle, weapon.id);
    const bursts = scene.children.filter((child) => child.name === "muzzle-effect");
    expect(bursts).toHaveLength(WEAPON_CATALOGUE.length + LAUNCHER_CATALOGUE.length);
    const size = (index: number) => bursts[index].getObjectByName("muzzle-flame")!.scale.x;
    expect(size(1)).toBeLessThan(size(2));
    expect(size(2)).toBeLessThan(size(WEAPON_CATALOGUE.length));
    effects.dispose();
  });

  it("quickly opens the flame into a forward cone and leaves smoke behind", () => {
    const scene = new THREE.Scene();
    const effects = new MuzzleEffects(scene);
    effects.fire(new THREE.Object3D(), "assault-rifle");
    const burst = scene.getObjectByName("muzzle-effect")!;
    const flames = burst.children.filter((particle) => particle.name === "muzzle-flame");
    const [base, middle, tip] = flames;
    const smoke = burst.getObjectByName("muzzle-smoke")!;
    const tipStart = tip.position.z;
    const smokeStart = smoke.position.z;

    effects.update(0.04);

    expect(tip.visible).toBe(true);
    expect(tipStart - tip.position.z).toBeGreaterThan(0.3);
    expect(tip.position.z).toBeLessThan(middle.position.z);
    expect(middle.position.z).toBeLessThan(base.position.z);
    expect(tip.scale.x).toBeGreaterThan(middle.scale.x);
    expect(middle.scale.x).toBeGreaterThan(base.scale.x);
    expect(smokeStart - smoke.position.z).toBeGreaterThan(0.08);

    effects.update(0.05);
    expect(flames.every((flame) => !flame.visible)).toBe(true);
    expect(smoke.visible).toBe(true);
    effects.dispose();
  });

  it("bounds and reuses bursts during sustained fire", () => {
    const scene = new THREE.Scene();
    const effects = new MuzzleEffects(scene);
    const muzzle = new THREE.Object3D();
    for (let i = 0; i < 50; i++) effects.fire(muzzle, "submachine-gun");
    expect(scene.children.filter((child) => child.name === "muzzle-effect")).toHaveLength(24);
    effects.update(1);
    effects.fire(muzzle, "rocket-launcher");
    expect(scene.children.filter((child) => child.name === "muzzle-effect")).toHaveLength(24);
    expect(scene.children.filter((child) => child.name === "muzzle-effect" && child.visible)).toHaveLength(1);
    effects.dispose();
  });
});
