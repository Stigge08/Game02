import { describe, expect, it } from "vitest";
import { createBombModel, updateBombModel } from "./bombModel";

describe("bomb presentation", () => {
  it("keeps arming feedback independent between deployed and held bomb models", () => {
    const deployed = createBombModel("proximityBomb"), held = createBombModel("proximityBomb"), breach = createBombModel("stickyBomb");
    const light = deployed.getObjectByName("bomb-status")!;
    updateBombModel(deployed, true, Math.PI / 4);
    expect(light.visible).toBe(false);
    expect(held.getObjectByName("bomb-status")?.visible).toBe(true);
    expect(breach.getObjectByName("bomb-status")?.visible).toBe(true);
    updateBombModel(deployed, false, Math.PI / 4);
    expect(light.visible).toBe(true);
  });
});
