import { describe, expect, it } from "vitest";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession";
import { BASE_DESTRUCTION_MAP } from "../../shared/baseDestruction";
import { CHECKPOINT_MAP } from "../../shared/checkpoint";
import { TRAINING_RANGE_MAP } from "../../shared/arena";
import pageHtml from "../../index.html?raw";
import { getMapForMode, getMapsForMode, getPlayMode } from "./playSession";

describe("mode-specific map selection", () => {
  it("loads the page stylesheet from the head before mode navigation renders", () => {
    const head = pageHtml.split("</head>")[0];
    expect(head).toMatch(/<link\s+rel="stylesheet"\s+href="\/src\/style\.css"\s*\/?>/);
  });

  it("opens Deploy on the map gallery with class configuration hidden", () => {
    expect(pageHtml).toContain('id="map-gallery"');
    expect(pageHtml).toContain('id="select-map-button"');
    expect(pageHtml).toMatch(/id="class-selection"[\\s\\S]{0,180}hidden/);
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
