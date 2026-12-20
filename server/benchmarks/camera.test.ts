import { expect, it } from "vitest";
import { PerspectiveCamera } from "three";
import { EYE_HEIGHT } from "../../shared/protocol.js";
import { createFlatMapTerrain } from "../../shared/mapTerrain.js";
import { benchmarkRoute, positionBenchmarkCamera } from "../../src/benchmarkCamera.js";
import { convertCustomMapToRuntime } from "../../src/adapters/runtimeMapConversion.js";
import { benchmarkMap } from "./scenario.js";
import { officialMapCatalog } from "../officialMaps.js";
import { frameSpikes } from "./profile.js";

it("defaults to ground, retains the orbit option and walks the custom fixture lane at terrain-relative eye height", () => {
  expect(benchmarkRoute()).toBe("ground");
  expect(benchmarkRoute("orbit")).toBe("orbit");
  expect(() => benchmarkRoute("bad")).toThrow();
  const fixture = convertCustomMapToRuntime(benchmarkMap(5, 12345), "training-range");
  const map = { ...fixture, terrain: createFlatMapTerrain({ originX: -190, originZ: -190, width: 380, depth: 380 }, { elevation: 3 }) };
  const camera = new PerspectiveCamera();
  positionBenchmarkCamera(camera, map, 0, "orbit", true);
  expect(camera.position.z).toBeCloseTo(121.6);
  for (const t of [0, 3, 10, 15, 23, 30]) {
    positionBenchmarkCamera(camera, map, t, "ground", true);
    expect(camera.position.y).toBeCloseTo(3 + EYE_HEIGHT);
    expect(Math.abs(camera.position.x)).toBeLessThanOrEqual(3);
    expect(camera.position.z).toBeCloseTo(42 * Math.cos(t * Math.PI / 15));
  }
  const official = officialMapCatalog().find(entry => entry.map.mode === "training-range")!.map;
  positionBenchmarkCamera(camera, official, 0, "ground", false);
  const position = camera.position.clone(), rotation = camera.quaternion.clone();
  positionBenchmarkCamera(camera, official, 2, "ground", false);
  expect(camera.position).toEqual(position);
  expect(rotation.angleTo(camera.quaternion)).toBeGreaterThan(1);
});

it("reports long frames and heap drops without assuming GC or fabricating unavailable samples", () => {
  const frame = { updateMs: 8, simulationMs: 4, renderMs: 2, rigMs: 0, rigs: 0, calls: 1, triangles: 10, bodies: 1, debris: 0 };
  const samples = [16, 40, 100, 51, 60, 54, 80, 90].map((ms,i) => ({ ...frame, ms, heapBytes: i < 2 ? 3 * 1048576 : 1048576 }));
  const result = frameSpikes(samples);
  expect(result).toMatchObject({ over33: 7, over50: 6, p99Ms: 100, heapDrops: 1, spikesWithDrop: 1 });
  expect(result.worst.map(s => s.frameMs)).toEqual([100,90,80,60,54]);
  expect(frameSpikes(samples.map(s => ({ ...s, heapBytes: null }))).heapDrops).toBeNull();
});
