import { describe, expect, it } from "vitest";
import { benchmarkSchedule, benchmarkMap, botSpawn, diagnosticStages, percentile, stages } from "./scenario.js";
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

describe("diagnostic workloads", () => {
  it("isolates each axis, sharing the baseline and crossing both controls at peak", () => {
    const cases = diagnosticStages(50, 50);
    expect(cases).toHaveLength(15);
    expect(cases.slice(0, 11)).toEqual([...stages(5, 50), ...stages(50, 5).slice(1)]
      .map(stage => ({ ...stage, destruction: false, rigs: true })));
    expect(diagnosticStages(5, 5)).toHaveLength(4);
    for (const destruction of [true, false]) for (const rigs of [true, false]) {
      expect(cases).toContainEqual({ bots: 50, buildings: 50, destruction, rigs });
    }
  });
});


describe("benchmark schedule", () => {
  const defaults = { maxBots: 50, maxBuildings: 50, full: false, diagnostic: false, rigs: true, destruction: true };
  it("measures 75 seconds including the official smoke", () => {
    const { smokeSeconds, workloads } = benchmarkSchedule(defaults);
    expect(smokeSeconds).toBe(5);
    expect(workloads.map(w => [w.bots, w.buildings, w.seconds])).toEqual([[10,10,20],[30,30,20],[50,50,30]]);
    expect(workloads.reduce((s,w) => s + w.seconds, smokeSeconds)).toBe(75);
  });
  it("retains the full and diagnostic schedules", () => {
    const full = benchmarkSchedule({ ...defaults, full: true });
    expect(full.workloads.map(w => w.bots)).toEqual([5,10,20,30,40,50]);
    const diagnostic = benchmarkSchedule({ ...defaults, diagnostic: true, full: true });
    expect(diagnostic.workloads).toHaveLength(15);
    expect([...full.workloads, ...diagnostic.workloads].every(w => w.seconds === 30)).toBe(true);
  });
  it("honours independent caps and explicit durations", () => {
    const plan = benchmarkSchedule({ ...defaults, maxBots: 5, maxBuildings: 12, seconds: 3 });
    expect(plan.smokeSeconds).toBe(3);
    expect(plan.workloads.map(w => [w.bots, w.buildings, w.seconds])).toEqual([[5,10,3],[5,12,3]]);
  });
});
