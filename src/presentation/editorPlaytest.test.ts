import { describe, expect, it, vi } from "vitest";
import { runtimeMapRoomKey } from "../../shared/runtimeMap.js";
import { getMapEditorCatalog } from "./assetBrowserCatalog.js";
import { createEmptyMap } from "./mapEditorData.js";
import { playtestSnapshot, playtestUrl } from "./editorPlaytest.js";
import { getPlayMode, PlaySessionMenu } from "./playSession.js";
import { DEFAULT_PROCEDURAL_MAP_SETTINGS, generateProceduralMap } from "./proceduralMapGenerator.js";

describe("in-memory editor playtest", () => {
  it.each(["training-range", "checkpoint", "base-destruction"] as const)("isolates %s edits and selects the normal runtime", mode => {
    const { map } = generateProceduralMap({ ...DEFAULT_PROCEDURAL_MAP_SETTINGS, mode,
      size: "small", terrainStyle: "hilly", paint: { biome: "tropical" } }, "preview", getMapEditorCatalog());
    map.name = "Unsaved edits";
    const original = structuredClone(map);
    const runtime = playtestSnapshot(map, mode);
    const again = playtestSnapshot(map, mode);
    expect(runtimeMapRoomKey(runtime)).not.toBe(runtimeMapRoomKey(again));
    expect(runtime.terrain).toEqual(map.terrain);
    expect(runtime.terrain).not.toBe(map.terrain);
    expect(runtime.name).toBe(map.name);
    expect(map).toEqual(original);
    const url = new URL(playtestUrl("https://example.test/game?mode=checkpoint&scenario=dev&server=http://localhost:2567#old", runtime));
    expect(getPlayMode(url.search)).toBe(mode === "training-range" ? undefined : mode);
    expect(url.searchParams.get("deployMap")).toBe("custom:" + runtime.id);
    expect(url.searchParams.get("server")).toBe("http://localhost:2567");
    expect(url.searchParams.has("scenario")).toBe(false);
    expect(url.href).not.toContain("Unsaved");
    const onRuntimeMapSelected = vi.fn();
    const menu: PlaySessionMenu = Object.assign(Object.create(PlaySessionMenu.prototype), { onRuntimeMapSelected });
    menu.selectEditorPreview(runtime);
    expect(menu.runtimeMapKey).toBe(runtimeMapRoomKey(runtime));
    expect(menu.mapSelected).toBe(true);
    expect(onRuntimeMapSelected).toHaveBeenCalledWith(runtime);
  });

  it("rejects a draft with no playable spawn before opening a game", () => {
    expect(() => playtestSnapshot(createEmptyMap(), "training-range")).toThrow();
  });
});
