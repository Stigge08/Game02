import { describe, expect, it } from "vitest";
import { getMapEditorCatalog } from "./assetBrowserCatalog.js";
import { createProceduralStructurePreview } from "./mapEditor.js";

describe("Map Editor procedural structural assets", () => {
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
