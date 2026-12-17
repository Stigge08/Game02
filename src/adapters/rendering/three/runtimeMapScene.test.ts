import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createEmptyMap, createStructureGroupData, type MapObjectData } from "../../../presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "../../runtimeMapConversion.js";
import { buildRuntimeMapScene } from "./runtimeMapScene.js";

const spawn = (id: string, assignment: "team-1" | "team-2"): MapObjectData => ({
  id, kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment },
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("runtime map scene", () => {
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
    const built = await buildRuntimeMapScene(runtime, scene);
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
    const components = built.structuralComponents.get("blue-building")!;
    expect(components.size).toBeGreaterThan(0);
    const firstId = [...components.keys()][0];
    built.setStructuralComponentVisible("blue-building", firstId, false);
    expect(components.get(firstId)!.visible).toBe(false);
    built.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
