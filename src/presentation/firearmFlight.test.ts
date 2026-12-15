import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FirearmFlight } from "./firearmFlight";

const launch = { origin: { x: 0, y: 1.7, z: 0 }, velocity: { x: 0, y: 0, z: -180 }, duration: 0.5 };

describe("visible firearm projectiles", () => {
  it("starts at the world muzzle, travels downward and ends at the server contact", () => {
    const scene = new THREE.Scene();
    const visuals = new FirearmFlight(scene, new THREE.SphereGeometry(), new THREE.MeshBasicMaterial());
    const muzzle = new THREE.Vector3(0.38, 1.45, -0.7);
    visuals.start("bullet", launch, muzzle);
    const round = scene.children[0];
    expect(round).toBeInstanceOf(THREE.Mesh);
    expect(round.position.toArray()).toEqual(muzzle.toArray());
    visuals.step(1 / 30);
    expect(round.position.toArray()).toEqual(muzzle.toArray());
    visuals.step(1 / 6);
    expect(round.position.z).toBeLessThan(-20);
    expect(round.position.y).toBeLessThan(launch.origin.y);
    expect(round.position.x).toBeCloseTo(0);
    const end = { x: 0, y: 1.45, z: -36 };
    visuals.finish("bullet", end, 0.2);
    visuals.step(0.1);
    expect(round.position.toArray()).toEqual([end.x, end.y, end.z]);
    visuals.step(1 / 60);
    expect(scene.children).toHaveLength(0);
  });

  it("does not pull a round backward when the muzzle overlaps the hit surface", () => {
    const scene = new THREE.Scene();
    const visuals = new FirearmFlight(scene, new THREE.SphereGeometry(), new THREE.MeshBasicMaterial());
    visuals.start("blocked", launch, new THREE.Vector3(0.38, 1.45, -0.7));
    visuals.finish("blocked", { x: 0, y: 1.7, z: -0.2 }, 0.001);
    visuals.step(1 / 60);
    expect(scene.children).toHaveLength(0);
  });
});
