import { describe, expect, it } from "vitest";
import { BRICK_DETACHED, brickAdjacency, fractureComponent, type Brick } from "../../shared/fracture.js";
import { RUBBLE_INTEGRITY, SMALL_REMNANT_MAX_BRICKS, shattersOnLanding } from "../../shared/rubble.js";
import { BoxSim } from "./boxSim.js";
import { SettledRubble } from "./settledRubble.js";

function wall(y: number, count = SMALL_REMNANT_MAX_BRICKS + 1): Brick[] {
  return fractureComponent({
    id: "wall", kind: "wall", position: [0, y, 0], size: [count * 0.4, 0.4, 0.4],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false,
  }, 0, 0.4);
}

describe("settled rubble", () => {
  it("uses both speed and weight to distinguish a hard landing from a gentle tip", () => {
    expect(shattersOnLanding(10, 3)).toBe(false);
    expect(shattersOnLanding(60, 3)).toBe(true);
    expect(shattersOnLanding(60, 1)).toBe(false);
  });

  it("makes a larger gentle tip solid and keeps it destructible after settling", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.step(1 / 60, () => {});
      const field = new SettledRubble();
      const bricks = wall(0.205);
      field.schedule(bricks.map(({ index }) => ({
        index, value: BRICK_DETACHED, previous: 100, ...(index === 0 ? { collapse: { brick: 0, x: 1, z: 0 } } : {}),
      })), bricks, brickAdjacency(bricks), sim);
      expect(field.step(0.5, sim).added).toEqual([]);
      const { added } = field.step(1.5, sim);
      expect(added).toHaveLength(1);
      const [id, chunk] = added[0];
      expect(chunk.qz).toBeLessThan(0);
      sim.step(1 / 60, () => {});
      const origin = { x: chunk.x, y: chunk.y, z: chunk.z - 1 };
      const behind = { ...origin, z: chunk.z + 1 };
      expect(field.cast(origin, { x: 0, y: 0, z: 1 }, 2)).toBe(id);
      const [bounds] = field.blockers();
      expect(field.cast({ ...origin, x: bounds.maxX - 0.01, y: bounds.maxY - 0.01 }, { x: 0, y: 0, z: 1 }, 2)).toBeUndefined();
      expect(sim.blastStrength(origin, behind)).toBe(0);
      expect(field.damage(id, RUBBLE_INTEGRITY - 1, sim)).toBe(false);
      const [[target, damage]] = field.blastHits(origin, sim, undefined, 1);
      expect(target).toBe(id);
      expect(field.damage(id, damage, sim)).toBe(true);
      expect(field.cast(origin, { x: 0, y: 0, z: 1 }, 2)).toBeUndefined();
      expect(sim.blastStrength(origin, behind)).toBeGreaterThan(0);
    } finally { sim.dispose(); }
  });

  it("retains a building's Y-axis heading in settled rubble", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.step(1 / 60, () => {});
      const field = new SettledRubble();
      const bricks = fractureComponent({
        id: "yawed-wall", kind: "wall", position: [0, 0.205, 0], size: [1.6, 0.4, 0.4],
        yaw: Math.PI / 2, materialId: "material-structure-wall", maxIntegrity: 100, anchored: false,
      }, 0, 0.4);
      field.schedule(bricks.map(({ index }) => ({ index, value: BRICK_DETACHED, previous: 100 })),
        bricks, brickAdjacency(bricks), sim);
      const { added } = field.step(2, sim);
      expect(added).toHaveLength(1);
      expect(added[0][1].qy).toBeCloseTo(Math.sin(Math.PI / 4));
    } finally { sim.dispose(); }
  });

  it.each([
    ["a single falling brick", 0.205, 1],
    ["a small falling cluster", 0.205, SMALL_REMNANT_MAX_BRICKS],
    ["scattered bricks after a hard drop", 3, 2 * SMALL_REMNANT_MAX_BRICKS + 2],
  ] as const)("does not settle %s as solid cover", async (_, height, count) => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.step(1 / 60, () => {});
      const bricks = wall(height, count);
      const field = new SettledRubble();
      field.schedule(bricks.map(({ index }) => ({ index, value: BRICK_DETACHED, previous: 100 })), bricks, brickAdjacency(bricks), sim);
      expect(field.step(2, sim).added).toEqual([]);
      expect([...field.blockers()]).toEqual([]);
    } finally { sim.dispose(); }
  });

  it("does not settle inside a player and retries after the space clears", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.addPlayer("standing", { x: 0, y: 0, z: 0 });
      sim.step(1 / 60, () => {});
      const field = new SettledRubble();
      const bricks = wall(0.205);
      field.schedule(bricks.map(({ index }) => ({ index, value: BRICK_DETACHED, previous: 100 })), bricks, brickAdjacency(bricks), sim);
      expect(field.step(2, sim).added).toEqual([]);
      sim.removePlayer("standing");
      sim.step(1 / 60, () => {});
      expect(field.step(0.3, sim).added).toHaveLength(1);
      field.clear(sim);
      expect([...field.blockers()]).toEqual([]);
    } finally { sim.dispose(); }
  });
});
