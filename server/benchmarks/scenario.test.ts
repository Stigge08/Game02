import { describe, expect, it } from "vitest";
import { benchmarkMap, botSpawn, percentile, stages } from "./scenario.js";
import { convertCustomMapToRuntime } from "../../src/adapters/runtimeMapConversion.js";
import { RUNTIME_MAP_LIMITS } from "../../shared/runtimeMap.js";

describe("performance benchmark fixtures", () => {
  it("scales to both independent caps without duplicate stages", () => {
    expect(stages(12, 50)).toEqual([
      { bots: 5, buildings: 5 }, { bots: 10, buildings: 10 }, { bots: 12, buildings: 20 },
      { bots: 12, buildings: 30 }, { bots: 12, buildings: 40 }, { bots: 12, buildings: 50 },
    ]);
    expect(stages(5, 5)).toEqual([{ bots: 5, buildings: 5 }]);
  });
  it("validates the maximum-size fixture using the normal importer", () => {
    const map = benchmarkMap(50, 12345);
    expect(map).toEqual(benchmarkMap(50, 12345));
    const runtime = convertCustomMapToRuntime(map, "training-range");
    expect(runtime.entities.filter(entity => entity.kind === "structure")).toHaveLength(50);
    expect(RUNTIME_MAP_LIMITS.maxBots).toBe(16);
    expect(new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(botSpawn(i)))).size).toBe(50);
  });
  it("uses nearest-rank percentiles", () => {
    expect(percentile([100, 1, 2, 3], 0.95)).toBe(100);
    expect(percentile([], 0.95)).toBeNull();
  });
});
