import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createEmptyMap, createStructureGroupData, type MapObjectData } from "../../../presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "../../runtimeMapConversion.js";
import { buildRuntimeMapScene, createRuntimeTerrainMesh } from "./runtimeMapScene.js";
import { createWaterSurfaceMesh } from "./waterSurface.js";
import { disposeTerrainSplatMaterial, updateTerrainSplatMaterial } from "./terrainMaterial.js";
import { RuntimeMapBuildingArt } from "./runtimeMapBuildingArt.js";
import { buildRuntimeMapWorld } from "../../../../shared/runtimeMapWorld.js";
import type { RuntimeMapEntity } from "../../../../shared/runtimeMap.js";
import type { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const spawn = (id: string, assignment: "team-1" | "team-2"): MapObjectData => ({
  id, kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment },
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("runtime map scene", () => {
  it("renders runtime height samples as an indexed terrain surface instead of a flat plane", async () => {
    const runtime = {
      formatVersion: 1 as const, id: "runtime-terrain", name: "Runtime terrain", mode: "training-range" as const,
      bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      terrain: { originX: -10, originZ: -10, width: 20, depth: 20, resolutionX: 3, resolutionZ: 3,
        heights: [0, 0, 0, 0, 2, 0, 0, 0, 0], materialId: "grass" as const },
      entities: [],
    };
    const paintedTerrain = { ...runtime.terrain, materialWeights: Array.from({ length: 45 }, (_, index) => index % 5 === 1 ? 255 : 0) };
    const mesh = createRuntimeTerrainMesh(paintedTerrain);
    expect(mesh.name).toBe("runtime-map-terrain");
    expect(mesh.geometry.getAttribute("position").count).toBe(9);
    expect(mesh.geometry.index?.count).toBe(24);
    expect(mesh.geometry.getAttribute("position").getY(4)).toBe(2);
    expect(mesh.geometry.getAttribute("uv").count).toBe(9);
    expect(mesh.material).toMatchObject({ type: "MeshToonMaterial" });
    const terrainMaterial = mesh.material as THREE.MeshToonMaterial;
    const splat = terrainMaterial.userData.terrainSplatMap as THREE.DataTexture;
    expect(splat.image.width).toBe(3);
    expect(splat.image.height).toBe(3);
    expect(Array.from(splat.image.data.slice(4, 8))).toEqual([0, 255, 0, 0]);
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: "attribute vec2 uv;\n#include <common>\nvoid main() {\n#include <begin_vertex>\n}", fragmentShader: "#include <common>\nvoid main() {\n#include <color_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>\n}" };
    terrainMaterial.onBeforeCompile(shader as never, {} as never);
    expect(shader.vertexShader).toContain("vTerrainMaterialUv = uv;");
    expect(shader.vertexShader.split("attribute vec2 uv;")).toHaveLength(2);
    expect(shader.fragmentShader).toContain("terrainSplatExtra");
    expect(shader.fragmentShader).toContain("terrainMaterialColor4");
    expect(shader.fragmentShader).toContain("terrainNormal4");
    expect(shader.fragmentShader).toContain("terrainTbn");
    expect(shader.fragmentShader).toContain("terrainRoughness4");
    expect(shader.uniforms.terrainSplatMap.value).toBe(splat);
    expect(shader.uniforms.terrainBiome.value).toBe(0);
    updateTerrainSplatMaterial(terrainMaterial, { ...paintedTerrain,
      appearance: { biome: "alpine", variation: 80, beach: "white", seed: 33,
        shades: ["savanna", "alpine", "alpine", "alpine", "alpine"] } });
    expect(shader.uniforms.terrainBiome.value).toBe(1);
    expect((shader.uniforms.terrainTint0.value as THREE.Color).getHex()).toBe(0x937b3c);
    expect((shader.uniforms.terrainTint4.value as THREE.Color).getHex()).toBe(0xe1e8ec);
    const splatBytes = splat.image.data;
    updateTerrainSplatMaterial(terrainMaterial, { ...paintedTerrain, materialWeights: Array.from({ length: 45 }, (_, index) => index % 5 === 2 ? 255 : 0) });
    expect(shader.uniforms.terrainBiome.value).toBe(0);
    expect(terrainMaterial.userData.terrainSplatMap).toBe(splat);
    expect(splat.image.data).toBe(splatBytes);
    expect(Array.from(splat.image.data.slice(4, 8))).toEqual([0, 0, 255, 0]);
    expect(mesh.geometry.getAttribute("normal").getY(4)).toBeGreaterThan(0);
    const scene = new THREE.Scene();
    const built = await buildRuntimeMapScene(runtime, scene, {} as GLTFLoader);
    expect(scene.getObjectByName("runtime-map-terrain")).toBeDefined();
    expect(scene.getObjectByName("runtime-map-ground")).toBeUndefined();
    built.dispose();
    mesh.geometry.dispose();
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => {
      if (material.userData.terrainSplatTextures) disposeTerrainSplatMaterial(material);
      else material.dispose();
    });
    expect(scene.children).toHaveLength(0);
  });
  it("renders polygon-bounded animated water and disposes it with the runtime scene", async () => {
    const map = createEmptyMap("Water scene");
    map.objects.push(spawn("player", "team-1"));
    map.waterBodies = [{
      id: "lake-test", kind: "lake", surfaceY: 2,
      polygon: [[-8, -8], [8, -8], [8, 8], [-8, 8]],
      waves: [{ direction: [1, 0], amplitude: 0.3, wavelength: 12, speed: 1 }],
    }];
    const runtime = convertCustomMapToRuntime(map, "training-range");
    const standalone = createWaterSurfaceMesh(runtime.waterBodies![0]);
    expect(standalone.name).toBe("water-lake-test");
    expect(standalone.position.y).toBe(2);
    expect(standalone.material.transparent).toBe(true);
    expect(standalone.material.uniforms.uTime.value).toBe(0);
    expect((standalone.material.uniforms.uWave0.value as THREE.Vector4).toArray()).toEqual([1, 0, 0.3, 12]);
    expect(standalone.material.uniforms.uSpeed0.value).toBe(1);
    expect((standalone.material.uniforms.uWave1.value as THREE.Vector4).z).toBe(0);
    standalone.geometry.dispose();
    standalone.material.dispose();

    const scene = new THREE.Scene();
    const built = await buildRuntimeMapScene(runtime, scene, {} as GLTFLoader);
    const water = scene.getObjectByName("water-lake-test") as typeof standalone;
    expect(water.geometry.getAttribute("position").count).toBeGreaterThan(4);
    expect(water.geometry.getIndex()!.count).toBeLessThanOrEqual(8192 * 3);
    built.recordWake("guest", 5, 0.9, 6, 8.5);
    built.updateWater(8.5, new THREE.Vector3(1, 0, 3), 0.6);
    expect(water.material.uniforms.uTime.value).toBe(8.5);
    expect(water.material.uniforms.uWake.value.toArray()).toEqual([1, 3, 0.6, 0]);
    expect(water.material.uniforms.uRemote.value[0].toArray()).toEqual([5, 6, 1, 0.9]);
    built.updateWater(9, new THREE.Vector3(), 0);
    expect(water.material.uniforms.uRemote.value[0].z).toBe(0);
    const shore = createWaterSurfaceMesh(runtime.waterBodies![0], {
      originX: -8, originZ: -8, width: 16, depth: 16, resolutionX: 2, resolutionZ: 2,
      heights: [0, 2, 0, 2], materialId: "grass",
    });
    const bed = shore.geometry.getAttribute("bedY");
    expect(bed.getX(0)).toBe(0);
    expect(bed.getX(1)).toBe(2);
    expect(Array.from(bed.array)).toContain(1);
    shore.geometry.dispose();
    shore.material.dispose();
    built.dispose();
    expect(scene.getObjectByName("water-lake-test")).toBeUndefined();
    const dry = await buildRuntimeMapScene({ ...runtime, waterBodies: undefined }, scene);
    expect(scene.getObjectByName("water-lake-test")).toBeUndefined();
    dry.dispose();
    const lake = runtime.waterBodies![0];
    await expect(buildRuntimeMapScene({ ...runtime, waterBodies: [{ ...lake,
      waves: [{ ...lake.waves[0], direction: [2, 0] }] }] }, scene)).rejects.toThrow(/unit directions/);
  });

  it("builds team structures with their authored yaw and component visibility", async () => {
    const map = createEmptyMap("Scene test");
    map.objects.push(
      spawn("spawn-one", "team-1"),
      spawn("spawn-two", "team-2"),
      { id: "blue-building", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(1), teamOwner: 1,
        position: [4, 0, 8], rotation: [0, Math.PI / 3, 0], scale: [1, 1, 1] },
      { id: "red-building", kind: "structure-group", assetId: "radar-hq",
        structureGroup: createStructureGroupData(2), teamOwner: 2,
        position: [-4, 0, -8], rotation: [0, Math.PI, 0], scale: [1, 1, 1] },
    );
    const runtime = {
      ...convertCustomMapToRuntime(map, "base-destruction"),
      bounds: { minX: -30, maxX: 30, minZ: -20, maxZ: 20 },
    };
    const scene = new THREE.Scene();
    const structureEntities = runtime.entities.filter((entity): entity is Extract<RuntimeMapEntity, { kind: "structure" }> => entity.kind === "structure");
    const authored = new THREE.Group();
    for (const component of structureEntities[0].components) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...component.size), new THREE.MeshStandardMaterial());
      mesh.name = component.id;
      if (component === structureEntities[0].components[0]) {
        const detail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial());
        detail.name = "authored-detail";
        mesh.add(detail);
      }
      authored.add(mesh);
    }
    const loadAsync = vi.fn(async () => ({ scene: authored }));
    const loader = { loadAsync } as unknown as GLTFLoader;
    const built = await buildRuntimeMapScene(runtime, scene, loader);
    expect(loadAsync).toHaveBeenCalledTimes(1);
    const ground = scene.getObjectByName("runtime-map-ground") as THREE.Mesh;
    expect(ground).toBeDefined();
    ground.geometry.computeBoundingBox();
    const groundSize = new THREE.Vector3();
    ground.geometry.boundingBox!.getSize(groundSize);
    expect(groundSize.x).toBeCloseTo(60);
    expect(groundSize.y).toBeCloseTo(40);
    expect(ground.position.toArray()).toEqual([0, -0.005, 0]);
    const blue = built.roots.get("blue-building")!;
    expect(blue.position.toArray()).toEqual([4, 0, 8]);
    expect(blue.rotation.y).toBeCloseTo(Math.PI / 3);
    expect(built.roots.has("blue-building:visual")).toBe(true);
    const components = built.structuralComponents.get("blue-building")!;
    expect(components.size).toBeGreaterThan(0);
    const world = buildRuntimeMapWorld(runtime);
    const art = new RuntimeMapBuildingArt(scene, runtime, world, built,
      (color) => new THREE.MeshToonMaterial({ color }), () => true);
    expect(art.detailCount).toBeGreaterThan(0);
    const firstBrick = [...world.componentBrickIds.get("blue-building")!.values()][0]![0];
    const detail = scene.children.find((node) => node.name.startsWith("runtime-map-detail:"))!;
    expect(detail.visible).toBe(true);
    art.updateDetail(new THREE.Vector3(200, 0, 0));
    expect(detail.visible).toBe(false);
    art.setBrick(firstBrick, false);
    art.updateDetail(new THREE.Vector3(4, 0, 8));
    expect(detail.visible).toBe(false);
    art.setBrick(firstBrick, true);
    expect(detail.visible).toBe(true);
    art.dispose();
    const firstId = [...components.keys()][0];
    built.setStructuralComponentVisible("blue-building", firstId, false);
    expect(components.get(firstId)!.visible).toBe(false);
    expect(built.structuralComponents.get("red-building")!.get(firstId)!.visible).toBe(true);
    built.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

it.each(["signal-hq", "relay-outpost", "orchard-farmhouse", "garrison-barracks", "courtyard-house"])(
  "loads %s with destructible windows and usable circulation", async assetId => {
    const map = createEmptyMap(assetId);
    map.objects.push({ ...spawn("spawn", "team-1"), position: [-12, 0, -12] },
      { id: "building", kind: "asset", assetId, position: [1, 0, 3], rotation: [0, Math.PI/2, 0], scale: [1,1,1] });
    const runtime = convertCustomMapToRuntime(map, "training-range");
    const world = buildRuntimeMapWorld(runtime);
    const building = runtime.entities.find(e => e.kind === "structure");
    if (!building || building.kind !== "structure") throw new Error("Missing building");
    const parts = world.componentBrickIds.get(building.id)!;
    const windows = building.components.filter(c => c.kind === "pane");
    expect(windows.length).toBeGreaterThan(1);
    for (const window of windows) {
      const ids = parts.get(window.id)!;
      expect(ids).toHaveLength(1);
      expect(world.bricks[ids[0]].kind).toBe("pane");
    }
    if (assetId === "signal-hq" || assetId === "courtyard-house") {
      const stairs = building.components.find(c => c.id.includes("stair"))!;
      const angle = stairs.roll!;
      const top = stairs.position[1] + Math.cos(angle)*stairs.size[1]/2;
      expect(top - Math.sin(angle)*stairs.size[0]/2).toBeCloseTo(3);
      expect(top + Math.sin(angle)*stairs.size[0]/2).toBeCloseTo(0);
      expect(parts.get(stairs.id)!.length).toBeGreaterThan(1);
    }
    if (assetId !== "orchard-farmhouse" && assetId !== "courtyard-house") {
      expect(world.ladders).toHaveLength(1);
      const ladder = world.ladders[0];
      expect(ladder.landingSupports?.length).toBeGreaterThan(0);
      expect(ladder.supports).toEqual([...parts.get("rail-left")!, ...parts.get("rail-right")!]);
      expect(ladder.outward.x).toBeCloseTo(1);
      expect(ladder.exit.y).toBeGreaterThan(3);
    }
    if (assetId !== "signal-hq") return;
    const source = new THREE.Group();
    const texture = new THREE.Texture();
    const fitting = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: texture }));
    const anchor = new THREE.Group();
    anchor.name = windows[0].id;
    anchor.add(fitting, fitting.clone());
    source.add(anchor);
    const scene = new THREE.Scene();
    const loader = { loadAsync: async () => ({ scene: source }) } as unknown as GLTFLoader;
    const built = await buildRuntimeMapScene(runtime, scene, loader);
    const art = new RuntimeMapBuildingArt(scene, runtime, world, built,
      (color, extra) => new THREE.MeshToonMaterial({ color, ...extra }), () => true);
    const batch = scene.children.find(obj => obj instanceof THREE.InstancedMesh && obj.name.startsWith("runtime-map-fittings:")) as THREE.InstancedMesh;
    expect(batch.count).toBe(2);
    expect((batch.material as THREE.MeshToonMaterial).map).toBe(texture);
    const matrix = new THREE.Matrix4();
    const brick = parts.get(anchor.name)![0];
    art.setBrick(brick, false);
    batch.getMatrixAt(0, matrix);
    expect(matrix.determinant()).toBe(0);
    art.setBrick(brick, true);
    batch.getMatrixAt(0, matrix);
    expect(matrix.determinant()).toBeCloseTo(1);
    art.dispose();
    built.dispose();
    expect(scene.children).toHaveLength(0);
  });
