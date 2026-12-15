import { describe, expect, it } from "vitest";
import { DeploySelectionState } from "./deploySelection.js";

describe("progressive Deploy selection", () => {
  it("starts at map selection with no map chosen", () => {
    const state = new DeploySelectionState(["training-range-main"]);
    expect(state.step).toBe("map");
    expect(state.selectedMapId).toBeUndefined();
  });

  it("reveals class selection only after a compatible map is selected", () => {
    const state = new DeploySelectionState(["training-range-main"]);
    expect(state.selectMap("unknown-map")).toBe(false);
    expect(state.step).toBe("map");
    expect(state.selectMap("training-range-main")).toBe(true);
    expect(state.selectedMapId).toBe("training-range-main");
    expect(state.step).toBe("class");
  });

  it("returns to map selection when changing the map", () => {
    const state = new DeploySelectionState(["training-range-main", "training-range-night"]);
    state.selectMap("training-range-night");
    state.changeMap();
    expect(state.selectedMapId).toBeUndefined();
    expect(state.step).toBe("map");
  });
});
