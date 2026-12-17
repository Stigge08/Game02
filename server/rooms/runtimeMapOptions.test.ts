import { describe, expect, it } from "vitest";
import { createEmptyMap, createStructureGroupData, type MapObjectData } from "../../src/presentation/mapEditorData.js";
import { RUNTIME_MAP_LIMITS } from "../../shared/runtimeMap.js";
import { convertCustomMapToRuntime } from "../../src/adapters/runtimeMapConversion.js";
import { parseRuntimeMapOption } from "./runtimeMapOptions.js";

const spawn = (id: string, assignment: "team-1" | "team-2") : MapObjectData => ({
  id, kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment },
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("runtime map room options", () => {
  it("accepts a validated map for its matching mode", () => {
    const map = createEmptyMap("Training map");
    map.objects.push(spawn("player-spawn", "team-1"));
    const runtime = convertCustomMapToRuntime(map, "training-range");
    expect(parseRuntimeMapOption(runtime, "training-range")?.id).toBe(runtime.id);
  });

  it("accepts JSON strings and rejects malformed or oversized payloads", () => {
    const map = createEmptyMap("Training map");
    map.objects.push(spawn("player-spawn", "team-1"));
    const runtime = convertCustomMapToRuntime(map, "training-range");
    expect(parseRuntimeMapOption(JSON.stringify(runtime), "training-range")?.id).toBe(runtime.id);
    expect(() => parseRuntimeMapOption("{", "training-range")).toThrow("not valid JSON");
    expect(() => parseRuntimeMapOption(" ".repeat(RUNTIME_MAP_LIMITS.maxSerializedBytes + 1), "training-range")).toThrow("size limit");
  });

  it("rejects a room-mode mismatch and incomplete objective maps", () => {
    const map = createEmptyMap("Checkpoint map");
    map.objects.push(spawn("one", "team-1"), spawn("two", "team-2"));
    const runtime = convertCustomMapToRuntime(map, "training-range");
    expect(() => parseRuntimeMapOption(runtime, "checkpoint")).toThrow("does not match");
    const checkpoint = { ...runtime, mode: "checkpoint" as const };
    expect(() => parseRuntimeMapOption(checkpoint, "checkpoint")).toThrow("exactly one capture objective");
  });

  it("requires structural data for both Base Destruction teams", () => {
    const map = createEmptyMap("Incomplete base");
    map.objects.push(spawn("one", "team-1"), spawn("two", "team-2"), {
      id: "team-one-building", kind: "structure-group", assetId: "radar-hq",
      structureGroup: createStructureGroupData(1), teamOwner: 1,
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    });
    const runtime = { ...convertCustomMapToRuntime(map, "training-range"), mode: "base-destruction" as const };
    expect(() => parseRuntimeMapOption(runtime, "base-destruction")).toThrow("both teams");
  });
});
