import { describe, expect, it } from "vitest";
import { BRICK_DETACHED, brickAdjacency, fractureComponent, type Brick } from "../../shared/fracture.js";
import { RUBBLE_INTEGRITY, shattersOnLanding } from "../../shared/rubble.js";
import { BoxSim } from "./boxSim.js";
import { SettledRubble } from "./settledRubble.js";

function wall(y: number): Brick[] {
  return fractureComponent({
    id: "wall", kind: "wall", position: [0, y, 0], size: [3.2, 0.4, 0.4],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false,
  }, 0, 0.4);
}

describe("settled rubble", () => {
  it("uses both speed and weight to distinguish a hard landing from a gentle tip", () => {
    expect(shattersOnLanding(10, 3)).toBe(false);
    expect(shattersOnLanding(60, 3)).toBe(true);
    expect(shattersOnLanding(60, 1)).toBe(false);
  });

  it("becomes cover only after settling and loses collision when shot apart", async () => {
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
      expect(field.damage(id, 1, sim)).toBe(true);
      expect(field.cast(origin, { x: 0, y: 0, z: 1 }, 2)).toBeUndefined();
      expect(sim.blastStrength(origin, behind)).toBeGreaterThan(0);
    } finally { sim.dispose(); }
  });

  it("scatters several smaller chunks after a hard drop and removes them on reset", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.step(1 / 60, () => {});
      const bricks = wall(3);
      const field = new SettledRubble();
      field.schedule(bricks.map(({ index }) => ({ index, value: BRICK_DETACHED, previous: 100 })), bricks, brickAdjacency(bricks), sim);
      const { added } = field.step(2, sim);
      expect(added.length).toBeGreaterThan(1);
      expect(added.every(([, chunk]) => chunk.sy < 0.45 && chunk.qx === 0 && chunk.qz === 0)).toBe(true);
      sim.step(1 / 60, () => {});
      const [id, chunk] = added[0];
      const hits = field.blastHits({ x: chunk.x, y: chunk.y + 0.25, z: chunk.z }, sim, undefined, 1);
      const damage = hits.find(([target]) => target === id)?.[1] ?? 0;
      expect(damage).toBeGreaterThanOrEqual(RUBBLE_INTEGRITY);
      expect(field.damage(id, damage, sim)).toBe(true);
      field.clear(sim);
      expect([...field.blockers()]).toEqual([]);
    } finally { sim.dispose(); }
  });

  it("does not settle inside a player and retries after the space clears", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.addPlayer("standing", { x: 0, y: 0, z: 0 });
      sim.step(1 / 60, () => {});
      const field = new SettledRubble();
      const brick = { ...wall(0.205)[0], position: [0, 0.205, 0] as Brick["position"] };
      field.schedule([{ index: 0, value: BRICK_DETACHED, previous: 100 }], [brick], [[]], sim);
      expect(field.step(2, sim).added).toEqual([]);
      sim.removePlayer("standing");
      sim.step(1 / 60, () => {});
      expect(field.step(0.3, sim).added).toHaveLength(1);
    } finally { sim.dispose(); }
  });
});
