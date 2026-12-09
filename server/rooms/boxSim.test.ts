// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BoxSim, type TargetImpact } from "./boxSim.js";

const STEP = 1 / 60;
const run = (sim: BoxSim, seconds: number, onImpact: (impact: TargetImpact) => void = () => {}) => {
  for (let i = 0; i < seconds * 60; i += 1) sim.step(STEP, onImpact);
};
const position = (sim: BoxSim, id: string) => sim.sandbox.bodies[sim.indexOf(id)].translation();

describe("server box simulation", () => {
  it("settles the boxes on the arena", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 3);
      for (let i = 0; i < sim.boxCount; i += 1) {
        const snapshot = sim.snapshot(i);
        expect(snapshot.y).toBeGreaterThan(0.2);
        expect(snapshot.holder).toBe("");
      }
    } finally {
      sim.dispose();
    }
  });

  it("lets a moving player body push a box", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.addPlayer("p", { x: -6.5, y: 0, z: 4.5 });
      const before = position(sim, "physics-stack-bottom").x;
      for (let i = 0; i < 90; i += 1) {
        sim.setPose("p", { x: -6.5 + i * 0.05, y: 0, z: 4.5, yaw: 0, pitch: 0 });
        sim.step(STEP, () => {});
      }
      expect(position(sim, "physics-stack-bottom").x).toBeGreaterThan(before + 0.2);
    } finally {
      sim.dispose();
    }
  });

  it("moves a box hit by a shot impulse and reports it", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      const origin = { x: -9.5, y: 0.5, z: 4.5 };
      const hit = sim.castBox(origin, { x: 1, y: 0, z: 0 }, 20);
      expect(sim.boxId(hit!.index)).toBe("physics-stack-bottom");
      const before = position(sim, "physics-stack-bottom").x;
      const result = sim.applyShotImpulse(hit!.index, { x: 1, y: 0, z: 0 }, 2.2, "p");
      expect(result.speedChange).toBeCloseTo(2.2);
      expect(sim.sandbox.bodies[hit!.index].linvel().x).toBeGreaterThan(1.5);
      run(sim, 0.3);
      expect(position(sim, "physics-stack-bottom").x).toBeGreaterThan(before);
      expect(sim.castBox(origin, { x: -1, y: 0, z: 0 }, 20)).toBeUndefined();
    } finally {
      sim.dispose();
    }
  });

  it("validates grabs and lets one player hold, move and throw a box", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.addPlayer("a", { x: -4.5, y: 0, z: 6.5 });
      sim.addPlayer("b", { x: -4.5, y: 0, z: 6.9 });
      sim.addPlayer("far", { x: 10, y: 0, z: 10 });
      sim.setPose("a", { x: -4.5, y: 0, z: 6.5, yaw: 0, pitch: 0 });
      sim.setPose("far", { x: 10, y: 0, z: 10, yaw: 0, pitch: 0 });
      expect(sim.grab("far", "physics-stack-bottom")).toBe(false);
      expect(sim.grab("a", "no-such-box")).toBe(false);
      expect(sim.grab("a", "physics-stack-bottom")).toBe(true);
      expect(sim.holderOf(sim.indexOf("physics-stack-bottom"))).toBe("a");
      expect(sim.grab("b", "physics-stack-bottom")).toBe(false);
      expect(sim.grab("a", "physics-stack-middle")).toBe(false);

      run(sim, 1.5);
      const held = position(sim, "physics-stack-bottom");
      expect(held.z).toBeGreaterThan(4.2);
      expect(held.z).toBeLessThan(5);
      expect(held.y).toBeGreaterThan(1.2);

      expect(sim.throwHeld("a", { x: 0, y: 0, z: -1 })).toBe(true);
      expect(sim.holderOf(sim.indexOf("physics-stack-bottom"))).toBe("");
      run(sim, 0.3);
      expect(sim.sandbox.bodies[sim.indexOf("physics-stack-bottom")].linvel().z).toBeLessThan(-3);
    } finally {
      sim.dispose();
    }
  });

  it("drops a held box when the player dies or leaves", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.addPlayer("a", { x: -4.5, y: 0, z: 6.5 });
      sim.setPose("a", { x: -4.5, y: 0, z: 6.5, yaw: 0, pitch: 0 });
      expect(sim.grab("a", "physics-stack-bottom")).toBe(true);
      sim.setAlive("a", false);
      expect(sim.heldBy("a")).toBeUndefined();
      expect(sim.grab("a", "physics-stack-bottom")).toBe(false);
      sim.setAlive("a", true, { x: -4.5, y: 0, z: 6.5 });
      expect(sim.grab("a", "physics-stack-bottom")).toBe(true);
      sim.removePlayer("a");
      expect(sim.holderOf(sim.indexOf("physics-stack-bottom"))).toBe("");
    } finally {
      sim.dispose();
    }
  });

  it("reports a fast heavy box hitting a target", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.setTarget("t", 0, 12, true);
      const index = sim.indexOf("physics-heavy-box");
      const body = sim.sandbox.bodies[index];
      body.setTranslation({ x: 0, y: 2, z: 9.5 }, true);
      body.setLinvel({ x: 0, y: 0, z: 8 }, true);
      const impacts: TargetImpact[] = [];
      run(sim, 1, (impact) => impacts.push(impact));
      expect(impacts).toHaveLength(1);
      expect(impacts[0]).toMatchObject({ targetId: "t", damage: 100, boxId: "physics-heavy-box" });

      // A dead target has no collider, so the box passes through it.
      sim.setTarget("t", 0, 12, false);
      body.setTranslation({ x: 0, y: 2, z: 9.5 }, true);
      body.setLinvel({ x: 0, y: 0, z: 8 }, true);
      const none: TargetImpact[] = [];
      run(sim, 1, (impact) => none.push(impact));
      expect(none).toHaveLength(0);
    } finally {
      sim.dispose();
    }
  });
});
