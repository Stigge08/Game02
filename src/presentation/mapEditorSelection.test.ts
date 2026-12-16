import { describe, expect, it } from "vitest";
import { nextSelection } from "./mapEditorSelection";

describe("map editor multi-selection", () => {
  it("replaces selection on a normal click", () => { expect(nextSelection(["a", "b"], "c", false)).toEqual(["c"]); expect(nextSelection(["a"], undefined, false)).toEqual([]); });
  it("adds and removes objects with additive selection", () => { expect(nextSelection(["a"], "b", true)).toEqual(["a", "b"]); expect(nextSelection(["a", "b"], "a", true)).toEqual(["b"]); });
  it("keeps the selection unchanged when additive selection has no object", () => { expect(nextSelection(["a", "b"], undefined, true)).toEqual(["a", "b"]); });
});


describe("map editor box selection", () => {
  it("selects objects whose projected bounds overlap the drag rectangle", async () => {
    const { intersectsScreenRect } = await import("./mapEditorSelection");
    const selection = { left: 20, top: 20, right: 80, bottom: 80 };
    expect(intersectsScreenRect({ left: 70, top: 70, right: 100, bottom: 100 }, selection)).toBe(true);
    expect(intersectsScreenRect({ left: 81, top: 20, right: 100, bottom: 40 }, selection)).toBe(false);
  });
});
