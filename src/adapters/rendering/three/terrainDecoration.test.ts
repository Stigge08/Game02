/// <reference types="node" />
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTerrainDecorationPrototypeParts } from "./terrainDecoration.js";

describe("terrain decoration GLB prototypes", () => {
  it("collects every child mesh from a named multi-part node", () => {
    const root = new THREE.Group();
    const namedNode = new THREE.Group();
    namedNode.name = "terrain-rock";
    namedNode.position.set(3, 0, 0);
    root.add(namedNode);

    const firstGeometry = new THREE.BoxGeometry(1, 1, 1);
    const first = new THREE.Mesh(firstGeometry, new THREE.MeshStandardMaterial({ color: 0x555555 }));
    first.position.set(2, 0, 0);
    namedNode.add(first);

    const secondGeometry = new THREE.BoxGeometry(1, 1, 1);
    const secondMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x777777 }),
      new THREE.MeshStandardMaterial({ color: 0xaaaaaa }),
    ];
    const second = new THREE.Mesh(secondGeometry, secondMaterials);
    second.position.set(-2, 0, 0);
    namedNode.add(second);

    root.updateMatrixWorld(true);
    const parts = createTerrainDecorationPrototypeParts(namedNode);

    expect(parts).toHaveLength(2);
    expect(parts[0].geometry.boundingSphere?.center.x).toBeCloseTo(5);
    expect(parts[1].geometry.boundingSphere?.center.x).toBeCloseTo(1);
    expect(Array.isArray(parts[1].material)).toBe(true);
    expect((parts[1].material as THREE.Material[])).toHaveLength(2);
  });
});

import { updateTerrainDetail, releaseTerrainDetail } from "./terrainDecoration.js";

it("culls small detail batches with camera travel and releases their instance buffers", () => {
  const group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 2);
  mesh.userData.detail = { kind: "grass", matrices: [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(180, 0, 0)] };
  group.add(mesh);
  updateTerrainDetail(group, new THREE.Vector3());
  expect(mesh.count).toBe(1);
  updateTerrainDetail(group, new THREE.Vector3(90, 0, 0));
  expect(mesh.count).toBe(0);
  updateTerrainDetail(group, new THREE.Vector3(180, 0, 0));
  expect(mesh.count).toBe(1);
  expect(mesh.instanceMatrix.array[12]).toBe(180);
  let disposed = false;
  mesh.addEventListener("dispose", () => disposed = true);
  releaseTerrainDetail(group);
  expect(disposed).toBe(true);
});

import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

it("exports bark and green foliage in the primary vertex channel used by the instancer", async () => {
  const bytes = readFileSync("art/environment/terrain-foliage/terrain-foliage.glb");
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
  for (const name of ["terrain-pine", "terrain-broadleaf"]) {
    const [part] = createTerrainDecorationPrototypeParts(asset.scene.getObjectByName(name)!);
    const color = part.geometry.getAttribute("color");
    const indices = Array.from({ length: color.count }, (_, i) => i);
    expect(indices.some(i => color.getX(i) > color.getY(i) * 1.3)).toBe(true);
    expect(indices.some(i => color.getY(i) > color.getX(i) * 1.3)).toBe(true);
  }
});

import { createTerrainDecorationGroup } from "./terrainDecoration.js";
import { createFlatMapTerrain } from "../../../../shared/mapTerrain.js";

it("shares gust timing across real official and custom batches, including stationary frames", async () => {
  const bytes = readFileSync("art/environment/terrain-foliage/terrain-foliage.glb");
  const loader = new GLTFLoader();
  loader.loadAsync = () => loader.parseAsync(Uint8Array.from(bytes).buffer, "");
  const official = JSON.parse(readFileSync("maps/official/training-range-official.game02map.json", "utf8"));
  const custom = { ...createFlatMapTerrain({originX:-40, originZ:-40, width:80, depth:80},
    {resolutionX:33, resolutionZ:33, materialId:"grass"}),
    appearance: { biome:"temperate", seed:42, variation:50, beach:"auto" } as const };
  const camera = new THREE.Vector3();
  let clock: THREE.IUniform | undefined;
  for (const terrain of [official.terrain, custom]) {
    const group = (await createTerrainDecorationGroup(terrain, [], loader))!;
    updateTerrainDetail(group, camera);
    const grass = group.getObjectByName("terrain-decoration-grass") as THREE.InstancedMesh;
    expect(grass.count).toBeGreaterThan(0);
    expect(grass.count).toBeLessThan(grass.userData.detail.matrices.length);
    expect(grass.instanceColor).toBeTruthy();
    expect(grass.castShadow).toBe(false);
    const cover = group.getObjectByName("terrain-decoration-tall") as THREE.InstancedMesh;
    const count = cover.count;
    updateTerrainDetail(group, cover.boundingSphere!.center);
    const near = cover.geometry.getAttribute("position").count;
    updateTerrainDetail(group, new THREE.Vector3(500,0,500));
    expect(cover.geometry.getAttribute("position").count).toBeLessThan(near);
    expect(cover.count).toBe(count);
    updateTerrainDetail(group, camera);
    expect(group.getObjectByName("terrain-decoration-flower")).toBeTruthy();
    if (terrain === custom) expect(group.getObjectByName("terrain-decoration-broadleaf")).toBeTruthy();
    for (const child of group.children) {
      const material = (child as THREE.Mesh).material as THREE.Material;
      const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.toon.vertexShader,
        fragmentShader: THREE.ShaderLib.toon.fragmentShader };
      material.onBeforeCompile(shader as never, {} as never);
      clock ??= shader.uniforms.windSeconds;
      expect(shader.uniforms.windSeconds).toBe(clock);
      expect(shader.vertexShader).toContain("float gust");
    }
    const version = grass.instanceMatrix.version;
    clock!.value = -1;
    updateTerrainDetail(group, camera);
    expect(clock!.value).toBeGreaterThanOrEqual(0);
    expect(grass.instanceMatrix.version).toBe(version);
    releaseTerrainDetail(group);
  }
});
