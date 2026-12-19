import { describe, expect, it, vi } from "vitest";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession";
import { BASE_DESTRUCTION_MAP } from "../../shared/baseDestruction";
import { CHECKPOINT_MAP } from "../../shared/checkpoint";
import { TRAINING_RANGE_MAP } from "../../shared/arena";
import pageHtml from "../../index.html?raw";
import playSessionSource from "./playSession.ts?raw";
import { getCustomMapCardFacts, getMapForMode, getMapsForMode, getPlayMode } from "./playSession";

describe("mode-specific map selection", () => {
  it("offers thumbnail activation for runtime maps and Legacy maps without automatic WebGL selection", () => {
    expect(playSessionSource).toContain("new RuntimeMapPreview(target, runtime, still)");
    expect(playSessionSource).toContain("new MapPreview(target, previewMode, still)");
    expect(playSessionSource).toContain('button.setAttribute("aria-label", "Open 3D map preview")');
    expect(playSessionSource).not.toContain('button.textContent = "OPEN 3D PREVIEW"');
  });
  it("loads the page stylesheet from the head before mode navigation renders", () => {
    const head = pageHtml.split("</head>")[0];
    expect(head).toMatch(/<link\s+rel="stylesheet"\s+href="\/src\/style\.css"\s*\/?>/);
  });

  it.each([
    ["?mode=checkpoint", false],
    [`?mode=checkpoint&deployMap=${CHECKPOINT_MAP.id}`, true],
  ] as const)("only enters the joining screen before first paint for a deployment handoff (%s)", (search, joining) => {
    const head = pageHtml.split("</head>")[0];
    const script = head.match(/<script id="deploy-arrival-bootstrap">([\s\S]*?)<\/script>/)?.[1];
    if (!script) throw new Error("Deploy arrival bootstrap must run in the document head");
    const add = vi.fn();
    const bootstrap = new Function("location", "document", script);
    bootstrap({ search }, { documentElement: { classList: { add } } });
    expect(add.mock.calls).toEqual(joining ? [["deploy-arrival"]] : []);
  });

  it("opens Deploy on the map gallery with class configuration hidden", () => {
    expect(pageHtml).toMatch(/<button id="play-button"[^>]* disabled>/);
    expect(pageHtml).toContain('id="map-gallery"');
    expect(pageHtml).not.toContain('id="select-map-button"');
    expect(pageHtml).toMatch(/id="class-selection"[\s\S]{0,180}hidden/);
  });

  it("clears stale map notices and does not warn when a prior selection is unavailable in the new mode", () => {
    const browseMode = playSessionSource.split("this.browseMode = (previewMode) => {")[1]?.split("this.browseMode(mode);")[0];
    expect(browseMode).toBeDefined();
    expect(browseMode).toMatch(/^\s*this\.notice\.textContent = "";/);
    expect(browseMode).not.toContain("showNotice");
  });

  it("provides a confirmed remove action on imported map cards", () => {
    expect(playSessionSource).toContain('className = "custom-map-remove"');
    expect(playSessionSource).toContain('window.confirm(`Remove "${map.name}" from this browser? This cannot be undone.`)');
    expect(playSessionSource).toContain("removeCustomMapFromLibrary(window.localStorage, map.id)");
  });

  it("keeps imported maps in the same full-card gallery as the official map", () => {
    expect(pageHtml).toContain('id="custom-map-list"');
    expect(pageHtml).toContain('id="map-card"');
    expect(pageHtml).not.toContain('id="select-map-button"');
    expect(getMapsForMode(undefined)).toEqual([TRAINING_RANGE_MAP]);
  });

  it("derives custom map size and player/bot spawn counts from authored map data", () => {
    const map = {
      formatVersion: 6, id: "facts", name: "Facts",
      bounds: { mode: "manual" as const, minX: -20, maxX: 30, minZ: -10, maxZ: 10, padding: 0 },
      objects: [
        { id: "p1", kind: "marker" as const, markerType: "spawn-point" as const, markerConfig: { kind: "spawn-point" as const, assignment: "team-1" as const }, position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] },
        { id: "p2", kind: "marker" as const, markerType: "spawn-point" as const, markerConfig: { kind: "spawn-point" as const, assignment: "inherit" as const }, position: [1, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] },
        { id: "b1", kind: "marker" as const, markerType: "spawn-point" as const, markerConfig: { kind: "spawn-point" as const, assignment: "bot" as const, botTeam: 2 as const, classId: "assault" as const }, position: [2, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] },
      ],
    };
    expect(getCustomMapCardFacts(map)).toEqual({ width: 50, depth: 20, playerSpawnCount: 2, botSpawnCount: 1 });
  });

  it("places the scoreboard with Change Map, hidden until a map is selected", () => {
    expect(pageHtml).toMatch(/id="selected-map-actions"[^>]* hidden>\s*<button id="change-map-button"[^>]*>[^<]+<\/button>\s*<button id="scoreboard-menu-button"/);
  });

  it.each([
    [undefined, TRAINING_RANGE_MAP],
    [CHECKPOINT_ROOM, CHECKPOINT_MAP],
    [BASE_DESTRUCTION_ROOM, BASE_DESTRUCTION_MAP],
  ] as const)("exposes only the authored map for mode %s", (mode, expected) => {
    expect(getMapsForMode(mode)).toEqual([expected]);
    expect(getMapForMode(mode)).toBe(expected);
  });

  it("uses a remembered map only when it belongs to the selected mode", () => {
    expect(getMapForMode(CHECKPOINT_ROOM, CHECKPOINT_MAP.id)).toBe(CHECKPOINT_MAP);
    expect(getMapForMode(CHECKPOINT_ROOM, BASE_DESTRUCTION_MAP.id)).toBe(CHECKPOINT_MAP);
    expect(getMapForMode(undefined, "unknown-map")).toBe(TRAINING_RANGE_MAP);
  });

  it("keeps the existing mode URL contract", () => {
    expect(getPlayMode("?mode=checkpoint")).toBe(CHECKPOINT_ROOM);
    expect(getPlayMode("?mode=base-destruction")).toBe(BASE_DESTRUCTION_ROOM);
    expect(getPlayMode("?mode=unsupported")).toBeUndefined();
    expect(getPlayMode("")).toBeUndefined();
  });

  it("uses stable, distinct map identifiers", () => {
    const ids = [TRAINING_RANGE_MAP.id, CHECKPOINT_MAP.id, BASE_DESTRUCTION_MAP.id];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length > 0)).toBe(true);
  });
});
