import { Box3, Mesh, Raycaster, Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, it, vi } from "vitest";
import helmetUrl from "../../art/equipment/helmet-recon/helmet-recon.glb?url&inline";
import { createPhysicsSandbox } from "../game/physicsSandbox";
import { animateDetachedHelmet } from "./soldierProtectionView";

it("lands on fixed surfaces and can be shot into another tumble even while fading", async () => {
  const asset = await new GLTFLoader().parseAsync(await (await fetch(helmetUrl)).arrayBuffer(), "");
  const load = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(asset);
  const sandbox = await createPhysicsSandbox([
    { minX: 2, maxX: 5, minY: 0, maxY: 0.6, minZ: -2, maxZ: 2 },
    { minX: -2, maxX: 2, minY: 0.5, maxY: 0.7, minZ: -2, maxZ: 2 },
  ], []);
  sandbox.world.step();
  sandbox.setStaticColliderEnabled(1, false);
  const scene = new Scene();
  const helmets = [0, 3].map(x => animateDetachedHelmet(scene, "recon", { x, y: 1.65, z: 0 }, { x: 1, z: 0 },
    (origin, distance) => sandbox.fixedSurfaceBelow(origin, distance)));
  try {
    await vi.waitFor(() => expect(scene.children.every(root => root.children.length === 1)).toBe(true));
    const bounds = () => scene.children.map(root => new Box3().setFromObject(root, true));

    helmets.forEach(helmet => helmet.step(0.12));
    expect(bounds()[0].max.y).toBeGreaterThan(1.8);
    for (let frame = 0; frame < 60; frame++) helmets.forEach(helmet => helmet.step(1 / 60));
    const landed = bounds();
    expect(landed[0].min.y).toBeCloseTo(0, 5);
    expect(landed[1].min.y).toBeCloseTo(0.6, 5);
    helmets.forEach(helmet => helmet.step(1));
    expect(bounds()).toEqual(landed);

    const center = landed[0].getCenter(new Vector3());
    const ray = new Raycaster(center.clone().add(new Vector3(0, 0.6, 0)), new Vector3(0, -1, 0), 0, 0.2);
    expect(helmets[0].shotContact(ray)).toBeUndefined();
    ray.far = 0.8;
    expect(ray.intersectObject(scene.children[0])).toHaveLength(0);
    helmets[0].fade(0.5);
    const hit = helmets[0].shotContact(ray);
    expect(hit?.object).toBeInstanceOf(Mesh);
    expect(hit?.object instanceof Mesh && hit.object.material.opacity).toBe(0.5);

    helmets[0].kick(new Vector3(0.8, -0.6, 0));
    for (let frame = 0; frame < 5; frame++) helmets[0].step(1 / 60);
    expect(bounds()[0].min.y).toBeGreaterThan(0.035);
    for (let frame = 0; frame < 60; frame++) helmets[0].step(1 / 60);
    expect(bounds()[0].min.y).toBeCloseTo(0, 5);
    expect(bounds()[0].getCenter(new Vector3()).x).toBeGreaterThan(center.x + 0.2);
  } finally {
    helmets.forEach(helmet => helmet.dispose());
    load.mockRestore();
    sandbox.world.free();
  }
  expect(scene.children).toHaveLength(0);
});
