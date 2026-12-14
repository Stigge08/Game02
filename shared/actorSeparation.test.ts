import { describe, expect, it } from "vitest";
import { separateFromHostiles, type SeparationNeighbor } from "./actorSeparation.js";

const actor = { id: "blue", team: 1, x: 0, y: 0, z: 0 };
const enemy: SeparationNeighbor = { ...actor, id: "red", team: 2, x: 0.3, alive: true };
const dt = 1 / 60;

describe("soft enemy separation", () => {
  it("slows movement into a hostile actor while preserving sideways movement", () => {
    const desired = { x: 0.08, z: 0.03 };
    const corrected = separateFromHostiles(actor, desired, dt, [enemy]);
    expect(corrected.x).toBeLessThan(desired.x * 0.5);
    expect(corrected.x).toBeGreaterThan(-0.02);
    expect(corrected.z).toBeCloseTo(desired.z);
  });

  it("nudges a stationary player away from living dummies, without stacking pushes", () => {
    const idle = { x: 0, z: 0 };
    const dummy = { ...enemy, id: "target-practice", team: 0 };
    const further = { ...enemy, id: "further", x: 0.5 };
    const step = separateFromHostiles(actor, idle, dt, [dummy, further]);
    expect(step.x).toBeLessThan(0);
    expect(step.x).toBeGreaterThan(-0.02);
    expect(step).toEqual(separateFromHostiles(actor, idle, dt, [dummy]));
    expect(separateFromHostiles(actor, idle, dt, [further]).x).toBeGreaterThan(step.x);
    expect(separateFromHostiles(actor, idle, dt, [{ ...further, x: 0.8 }])).toEqual(idle);
  });

  it("leaves allies, incapacitated bodies, and enemies above you pass-through", () => {
    const desired = { x: 0.08, z: 0.03 };
    expect(separateFromHostiles(actor, desired, dt, [
      { ...enemy, id: "ally", team: actor.team },
      { ...enemy, id: "downed", downed: true },
      { ...enemy, id: "dead", alive: false },
      { ...enemy, id: "jumping", y: 1.4 },
    ])).toEqual(desired);
  });

  it("gives enemies at the same position opposite escape directions", () => {
    const first = { ...actor, alive: true };
    const second = { ...enemy, x: 0 };
    const idle = { x: 0, z: 0 };
    const a = separateFromHostiles(first, idle, dt, [second]);
    const b = separateFromHostiles(second, idle, dt, [first]);
    expect(a.x).toBeLessThan(0);
    expect(b.x).toBeCloseTo(-a.x);
  });
});
