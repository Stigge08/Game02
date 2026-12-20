import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { getMapEditorCatalog } from "./assetBrowserCatalog.js";
import { cloneEditorAsset, nextMapSeed, MapEditor, createMapTerrainGeometry, createProceduralStructurePreview } from "./mapEditor.js";

describe("Map Editor procedural structural assets", () => {
  it("keeps renderer-only terrain foliage out of the placeable asset catalogue", () => {
    expect(getMapEditorCatalog().some((entry) => entry.id === "terrain-foliage")).toBe(false);
  });

  it("reconstructs the saved TEST WALL and TEST COLLAPSE ASSET without GLB files", () => {
    const wall = getMapEditorCatalog().find((entry) => entry.id === "test-wall");
    const collapse = getMapEditorCatalog().find((entry) => entry.id === "test-collapse-structure");
    expect(wall?.structureProfileId).toBe("test-wall");
    expect(collapse?.structureProfileId).toBe("test-collapse-structure");

    const wallPreview = createProceduralStructurePreview(wall!);
    const collapsePreview = createProceduralStructurePreview(collapse!);
    expect(wallPreview.children.map((child) => child.name)).toEqual(["test-wall-panel"]);
    expect(collapsePreview.children.map((child) => child.name)).toEqual([
      "test-collapse-wall-a", "test-collapse-wall-b", "test-collapse-roof",
    ]);
    expect(collapsePreview.children[2].position.y).toBe(3.1);
  });
});


describe("Map Editor authored terrain geometry", () => {
  it("creates a correctly oriented indexed mesh from Z-major height samples", () => {
    const geometry = createMapTerrainGeometry({
      originX: -10, originZ: 5, width: 20, depth: 10,
      resolutionX: 2, resolutionZ: 2,
      heights: [0, 1, 2, 3], materialId: "grass",
    });
    const positions = geometry.getAttribute("position");
    expect(positions.count).toBe(4);
    expect(positions.getX(0)).toBe(-10);
    expect(positions.getY(0)).toBe(0);
    expect(positions.getZ(0)).toBe(5);
    expect(positions.getX(1)).toBe(10);
    expect(positions.getY(1)).toBe(1);
    expect(positions.getX(2)).toBe(-10);
    expect(positions.getY(2)).toBe(2);
    expect(positions.getZ(2)).toBe(15);
    expect(Array.from(geometry.getIndex()!.array)).toEqual([0, 2, 1, 1, 2, 3]);
    const normals = geometry.getAttribute("normal");
    for (let index = 0; index < normals.count; index++) {
      expect(normals.getY(index)).toBeGreaterThan(0);
    }
    geometry.dispose();
  });

  it("supports the maximum editor heightfield resolution without expanding into per-cell objects", () => {
    const resolution = 257;
    const geometry = createMapTerrainGeometry({
      originX: -128, originZ: -128, width: 256, depth: 256,
      resolutionX: resolution, resolutionZ: resolution,
      heights: Array.from({ length: resolution * resolution }, (_, index) => Math.sin(index / 100) * 4),
      materialId: "rock",
    });
    expect(geometry.getAttribute("position").count).toBe(resolution * resolution);
    expect(geometry.getIndex()!.count).toBe((resolution - 1) * (resolution - 1) * 6);
    geometry.dispose();
  });
});

import { transformWater, waterPreset } from "./waterEditor.js";
import { validateMapWaterBodies } from "../../shared/mapWater.js";
import { createEmptyMap, parseCustomMap } from "./mapEditorData.js";

it("round-trips an edited water copy without changing the source polygon", () => {
  const map = createEmptyMap();
  const [lake] = validateMapWaterBodies([{ id: "lake", name: "Reed Lake", kind: "lake",
    polygon: [[-2, -2], [2, -2], [2, 2], [-2, 2]], surfaceY: 2, waves: waterPreset("rough", Math.PI / 2) }]);
  const copy = { ...lake, id: "pond", kind: "pond" as const, appearance: "marsh" as const,
    polygon: transformWater(lake, 12, 0, 90) };
  map.waterBodies = [lake, copy];
  const saved = parseCustomMap(JSON.parse(JSON.stringify(map)));
  expect(saved.waterBodies?.[0].polygon[0]).toEqual([-2, -2]);
  expect(saved.waterBodies?.[1].polygon[0][0]).toBeCloseTo(14);
  expect(saved.waterBodies?.[1].appearance).toBe("marsh");
  expect(saved.waterBodies?.[1].waves).toHaveLength(3);
  expect(saved.waterBodies?.[1].waves[0].direction[1]).toBeCloseTo(1);
});

import { generateProceduralMap, DEFAULT_PROCEDURAL_MAP_SETTINGS } from "./proceduralMapGenerator.js";

function historyEditor() {
  // Exercise document/history methods without constructing the WebGL viewport.
  const noop = () => {};
  const map = createEmptyMap();
  const editor: MapEditor = Object.assign(Object.create(MapEditor.prototype), {
    map, mapName: { value: map.name }, objects: new Map(), selectedIds: new Set(),
    fallingObjects: new Map(), undoHistory: [], redoHistory: [], historyLimit: 50,
    waterDraft: [[0, 0], [8, 0], [8, 8], [0, 8]], waterDrawing: true,
    root: { querySelector: () => null }, canvas: { style: {} },
    setWaterDrawing: (active: boolean) => { editor["waterDrawing"] = active; },
    updatePlayableBounds: noop, updateWaterMeshes: noop, refreshStatus: noop, setStatus: noop, cancelPendingPlacement: noop,
    updateTerrainVisuals: noop, refreshTerrainPanel: noop, updateTerrainDecoration: noop,
    updateSelectionState: noop, refreshHierarchy: noop,
  });
  editor["resetHistory"]();
  return { editor, map };
}

it("restores the previous document and recipe in one step after regeneration", async () => {
  const { editor } = historyEditor();
  Object.assign(editor, { waterDrawing: false, setTerrainBrushActive() {}, selectObject() {}, scene: new THREE.Scene() });
  const load = async (seed: string) => {
    const { map } = generateProceduralMap({ ...DEFAULT_PROCEDURAL_MAP_SETTINGS, terrainStyle: "lake" }, seed, getMapEditorCatalog());
    // Isolate document history from GLB loading.
    map.objects = [];
    await editor["loadMapFile"](new File([JSON.stringify(map)], "generated.json"), true);
    return editor["getMapSnapshot"]();
  };
  const first = await load("first");
  const second = await load("second");
  expect(second).not.toBe(first);
  editor["undo"]();
  expect(editor["getMapSnapshot"]()).toBe(first);
  expect(editor["getMapExport"]().generation?.seed).toBe("first");
  editor["redo"]();
  expect(editor["getMapSnapshot"]()).toBe(second);
});

it("tracks created, edited and deleted water through undo, redo and export", () => {
  const { editor, map } = historyEditor();
  const dry = editor["getMapSnapshot"]();
  editor["finishWaterDrawing"]();
  expect(editor["getMapSnapshot"]()).not.toBe(dry);
  expect(editor["selectedWaterId"]).toBe(map.waterBodies?.[0].id);
  editor["updateSelectedWater"]({ surfaceY: 3 });
  editor["updateSelectedWater"]({ surfaceY: NaN });
  const saved = editor["getMapExport"]();
  expect(saved.waterBodies?.[0].surfaceY).toBe(3);
  editor["deleteSelectedWater"]();
  expect(map.waterBodies).toHaveLength(0);
  editor["undo"]();
  expect(map.waterBodies).toEqual(saved.waterBodies);
  editor["undo"]();
  editor["undo"]();
  expect(editor["getMapSnapshot"]()).toBe(dry);
  editor["redo"]();
  expect(map.waterBodies).toHaveLength(1);
});

it.each(["barrel-wooden", "barrel-explosive"])("anchors %s at the saved ground height", (id) => {
  const source = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1), new THREE.MeshBasicMaterial());
  source.add(mesh);
  for (const offset of [0, 0.5]) {
    mesh.position.y = offset;
    const root = cloneEditorAsset(id, source);
    root.position.y = 3;
    root.scale.y = 2;
    expect(new THREE.Box3().setFromObject(root).min.y).toBeCloseTo(3);
    expect(source.position.y).toBe(0);
  }
  mesh.geometry.dispose();
  mesh.material.dispose();
});

it("offers a different seed on reopening Generate Map", () => {
  const previous = nextMapSeed();
  expect(nextMapSeed(previous)).not.toBe(previous);
});
