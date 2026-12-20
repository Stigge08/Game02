// @vitest-environment node
import { expect, it } from "vitest";
import * as THREE from "three";
import { buildRuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import { officialMapCatalog } from "../officialMaps.js";
import { benchmarkMap } from "../benchmarks/scenario.js";
import { convertCustomMapToRuntime } from "../../src/adapters/runtimeMapConversion.js";
import { SpatialBrickRenderer, BrickRenderer } from "../../src/adapters/rendering/three/fractureRenderer.js";
import { StructuralColliders } from "../../src/game/structuralColliders.js";
import { createRuntimeMapPhysics } from "./runtimeMapPhysics.js";
import { RayIndex, nearestBlocker, invalidateBlockers } from "./hitscan.js";

it("keeps hits, coarse tiles, openings and resets consistent across official and imported sessions", async () => {
  const official = officialMapCatalog().find(entry => entry.map.mode === "training-range")!.map;
  const custom = convertCustomMapToRuntime(benchmarkMap(2, 4), "training-range");
  const scene = new THREE.Scene();
  for (const map of [official, custom]) {
    const physics = await createRuntimeMapPhysics(map);
    const { world, boxes } = physics;
    const renderer = new BrickRenderer(scene, world.bricks, () => 0xffffff,
      new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), world.regions);
    const start = renderer.mesh.count;
    const sandbox = boxes.sandbox;
    const count = sandbox.world.colliders.len();
    const mirror = new StructuralColliders(sandbox, world);
    try {
      expect(world.regions.flatMap(r => r.members).sort((a,b) => a-b)).toEqual(world.bricks.map(b => b.index));
      expect(world.regions.length).toBeLessThan(world.bricks.length);
      expect(sandbox.world.colliders.len() - count).toBe(world.regions.length);
      const tiles = world.regions.filter(r => r.members.length > 2);
      const [a, b] = tiles[0].members;
      const c = tiles[tiles.length - 1].members[0];
      expect(mirror.collider(a)).toBe(mirror.collider(b));
      const other = mirror.collider(c);
      renderer.setBrick(a, 1);
      renderer.setBrick(c, 1);
      expect(renderer.mesh.count).toBeGreaterThan(start);
      renderer.setBrick(a, world.bricks[a].maxIntegrity);
      expect(renderer.mesh.count).toBe(start + tiles[tiles.length - 1].members.length - 1);
      renderer.setBrick(c, world.bricks[c].maxIntegrity);
      expect(renderer.mesh.count).toBe(start);
      const changes = physics.applyDamage([{ index: a, damage: 1e5 }]);
      for (const change of changes) {
        mirror.changed(change.index);
        renderer.setBrick(change.index, change.value);
      }
      mirror.flush();
      expect(mirror.collider(a)).toBeUndefined();
      expect(boxes.isBrickIntact(a)).toBe(false);
      expect(renderer.isVisible(a)).toBe(false);
      expect(mirror.collider(c)).toBe(other);
      for (const change of physics.reset()) {
        mirror.changed(change.index);
        renderer.setBrick(change.index, change.value);
      }
      mirror.flush();
      expect(boxes.isBrickIntact(a)).toBe(true);
      expect(mirror.collider(a)).toBe(mirror.collider(b));
      expect(renderer.mesh.count).toBe(start);
      const index = new RayIndex(world.brickColliders);
      for (const tile of tiles.slice(0, 20)) {
        const [x,y,z] = tile.shape.position;
        const origin = { x: x + 5, y, z }, direction = { x: -1, y: 0, z: 0 };
        expect(index.first(origin, direction, 1000)?.distance).toBe(nearestBlocker(origin, direction, world.brickColliders));
      }
    } finally {
      mirror.dispose();
      renderer.dispose();
      physics.dispose();
    }
    expect(scene.children).toHaveLength(0);
  }
}, 15000);

it("updates cover on insertion and same-length replacement", () => {
  const origin = { x: 0, y: 0, z: 0 }, dir = { x: 1, y: 0, z: 0 };
  const wall = { minX: 4, maxX: 6, minY: -1, maxY: 1, minZ: -1, maxZ: 1 };
  const walls = [wall];
  invalidateBlockers(walls);
  expect(nearestBlocker(origin, dir, walls)).toBe(4);
  walls.push({ ...wall, minX: 2 });
  expect(nearestBlocker(origin, dir, walls)).toBe(2);
  walls[1] = wall;
  invalidateBlockers(walls);
  expect(nearestBlocker(origin, dir, walls)).toBe(4);
});


it("culls building cells independently and routes global brick damage to the correct cell", () => {
  const map = convertCustomMapToRuntime(benchmarkMap(5, 1), "training-range");
  const world = buildRuntimeMapWorld(map);
  const scene = new THREE.Scene();
  const batches = new SpatialBrickRenderer(scene, world.bricks, () => 0xffffff,
    new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), world.regions);
  const meshes = scene.children.filter((node): node is THREE.InstancedMesh => node instanceof THREE.InstancedMesh && node.name === "structure-bricks");
  expect(meshes.length).toBeGreaterThan(1);
  expect(meshes.every(mesh => mesh.frustumCulled && mesh.boundingSphere)).toBe(true);
  const counts = meshes.map(mesh => mesh.count);
  const tile = world.regions.filter(r => r.members.length > 1).at(-1)!;
  const id = tile.members[1];
  batches.setBrick(id, 0);
  expect(meshes.filter((mesh, i) => mesh.count !== counts[i])).toHaveLength(1);
  batches.setBrick(id, world.bricks[id].maxIntegrity);
  expect(meshes.map(mesh => mesh.count)).toEqual(counts);
  batches.dispose();
  expect(scene.children).toHaveLength(0);
});
