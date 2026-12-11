import { describe, expect, it } from "vitest";
import { WallPanelIntegrity, wallPanelDefinitions } from "./wallPanels.js";
import { TEST_STRUCTURE } from "./structures.js";

describe("wall panel integrity", () => {
  it("creates stable 3x2 panels for wall components", () => {
    const wall = TEST_STRUCTURE.components.find((component) => component.id === "test-wall-north")!;
    expect(wallPanelDefinitions(wall)).toHaveLength(6);
    expect(wallPanelDefinitions(wall)[0].id).toBe("test-wall-north-panel-0");
  });

  it("damages one panel independently and restores authoritative snapshots", () => {
    const panels = new WallPanelIntegrity(TEST_STRUCTURE.components);
    const wall = TEST_STRUCTURE.components.find((component) => component.id === "test-wall-north")!;
    const panelId = panels.panelAtPoint(wall, { x: 7.5, y: 1.2, z: 1.1 })!;
    panels.applyDamage(panelId, 10);
    const snapshot = panels.snapshot();
    const damaged = snapshot.find((panel) => panel.id === panelId);
    expect(damaged).toBeDefined();
    expect(damaged!.integrity).toBeLessThan(damaged!.maxIntegrity);

    const restored = new WallPanelIntegrity(TEST_STRUCTURE.components);
    restored.restore(snapshot);
    expect(restored.snapshot()).toEqual(snapshot);
  });

  it("rejects invalid damage and snapshots", () => {
    const panels = new WallPanelIntegrity(TEST_STRUCTURE.components);
    expect(() => panels.applyDamage("missing", 10)).toThrow(RangeError);
    expect(() => panels.applyDamage("test-wall-north-panel-0", 0)).toThrow(RangeError);
    expect(() => panels.restore([])).toThrow("Incomplete");
  });
});
