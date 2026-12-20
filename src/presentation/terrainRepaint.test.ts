import { expect, it } from "vitest";
import { applyMapTerrainMaterialBrush, createFlatMapTerrain, validateMapTerrain } from "../../shared/mapTerrain.js";
import { createEmptyMap } from "./mapEditorData.js";
import { pickSurface, repaint } from "./terrainRepaint.js";

it("keeps manual weights after export, supports area repaint and releases overwritten protection", () => {
  const map = createEmptyMap();
  const flat = createFlatMapTerrain({ originX: -50, originZ: -25, width: 100, depth: 50 },
    { resolutionX: 33, resolutionZ: 17 });
  map.terrain = validateMapTerrain(JSON.parse(JSON.stringify(applyMapTerrainMaterialBrush(flat,
    { centerX: 0, centerZ: 0, radius: 5, strength: 1, materialId: "rock" }))));
  expect(() => validateMapTerrain({ ...map.terrain, manualPaint: [2] })).toThrow(/mask/);
  map.terrain = repaint(map, "arctic", true);
  expect(pickSurface(map.terrain, 0, 0)).toBe("rock");
  expect(pickSurface(map.terrain, 20, 0)).toBe("snow");
  const area = repaint(map, "arctic", false, { x: 0, z: 0, radius: 6 });
  expect(pickSurface(area, 0, 0)).toBe("snow");
  expect(area.manualPaint?.some(Boolean)).toBe(false);
  expect(area.heights).toEqual(flat.heights);
  const local = repaint(map, "temperate", false, { x: 0, z: 0, radius: 8 });
  expect(pickSurface(local, 20, 0)).toBe("snow");
});
