import { describe, expect, it } from "vitest";
import { createEmptyMap, createStructureGroupData, evaluateMapModeCompatibility, type MapObjectData } from "../../src/presentation/mapEditorData.js";
import { RUNTIME_MAP_LIMITS } from "../../shared/runtimeMap.js";
import { convertCustomMapToRuntime } from "../../src/adapters/runtimeMapConversion.js";
import { parseRuntimeMapOption } from "./runtimeMapOptions.js";

const spawn = (id: string, assignment: "team-1" | "team-2" | "inherit") : MapObjectData => ({
  id, kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment },
  position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
});

describe("runtime map room options", () => {
  it("admits a Training Range map with only a Team 2 player spawn", () => {
    const map = createEmptyMap("Training map");
    map.objects.push(spawn("player-spawn", "team-2"));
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

  it("uses the same Checkpoint objective-count rule in the editor, Deploy and server", () => {
    const map = createEmptyMap("Checkpoint map");
    const objective: MapObjectData = {
      id: "capture-one", kind: "marker", markerType: "objective",
      markerConfig: { kind: "objective", radius: 5, occupancyHeight: 2 },
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    };
    map.objects.push(spawn("one", "team-1"), spawn("two", "team-2"), objective);
    const valid = convertCustomMapToRuntime(map, "checkpoint");
    expect(parseRuntimeMapOption(valid, "checkpoint")).toEqual(valid);

    map.objects.push({ ...objective, id: "capture-two", position: [5, 0, 0] });
    const reason = "Checkpoint requires exactly one capture objective.";
    expect(evaluateMapModeCompatibility(map.objects).find(({ id }) => id === "checkpoint"))
      .toMatchObject({ compatible: false, missingRequirements: [reason] });
    expect(() => convertCustomMapToRuntime(map, "checkpoint")).toThrow(reason);
    const invalid = { ...convertCustomMapToRuntime(map, "training-range"), mode: "checkpoint" as const };
    expect(() => parseRuntimeMapOption(invalid, "checkpoint")).toThrow(reason);
  });

  it("does not let an unassigned spawn satisfy the missing team requirement", () => {
    const map = createEmptyMap("Open spawn only for Red");
    map.objects.push(spawn("one", "team-1"), spawn("open", "inherit"), {
      id: "capture", kind: "marker", markerType: "objective",
      markerConfig: { kind: "objective", radius: 5, occupancyHeight: 2 },
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    });
    const invalid = { ...convertCustomMapToRuntime(map, "training-range"), mode: "checkpoint" as const };
    expect(() => parseRuntimeMapOption(invalid, "checkpoint")).toThrow("Add a Team 2 spawn point");
    expect(() => convertCustomMapToRuntime(map, "checkpoint")).toThrow("Add a Team 2 spawn point");
  });

  it("requires structural data for both Base Destruction teams", () => {
    const map = createEmptyMap("Incomplete base");
    map.objects.push(spawn("one", "team-1"), spawn("two", "team-2"), {
      id: "team-one-building", kind: "structure-group", assetId: "radar-hq",
      structureGroup: createStructureGroupData(1), teamOwner: 1,
      position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    });
    const runtime = { ...convertCustomMapToRuntime(map, "training-range"), mode: "base-destruction" as const };
    expect(() => parseRuntimeMapOption(runtime, "base-destruction")).toThrow("Assign at least one Blender-authored structural building to Team 2.");
  });
});
