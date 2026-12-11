// @vitest-environment node
import { describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { RagdollSim } from "./ragdollSim.js";
import { RAGDOLL_BUDGET, RAGDOLL_LIFETIME_SECONDS } from "../../shared/ragdolls.js";

describe("server ragdoll simulation", () => {
  it("spawns bounded, unique rigs and expires them", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const sim = new RagdollSim(world);

    expect(sim.spawn("player-1", "player", { x: 0, y: 0, z: 0 })).toBe(true);
    expect(sim.spawn("player-1", "player", { x: 0, y: 0, z: 0 })).toBe(true);
    expect(sim.size).toBe(1);
    expect(sim.snapshots()[0]).toMatchObject({
      id: "player-1",
      kind: "player",
      remaining: RAGDOLL_LIFETIME_SECONDS,
    });

    for (let i = 0; i < RAGDOLL_BUDGET - 1; i += 1) {
      expect(sim.spawn(`target-${i}`, "target", { x: i, y: 0, z: 0 })).toBe(true);
    }
    expect(sim.size).toBe(RAGDOLL_BUDGET);
    expect(sim.spawn("overflow", "target", { x: 20, y: 0, z: 0 })).toBe(false);

    expect(sim.step(RAGDOLL_LIFETIME_SECONDS)).toEqual(
      expect.arrayContaining(["player-1"]),
    );
    expect(sim.size).toBe(0);
  });
});
