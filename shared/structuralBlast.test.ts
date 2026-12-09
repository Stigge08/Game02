import { describe, expect, it } from "vitest";
import { structuralBlastHits } from "./structuralBlast.js";
import { StructuralIntegrity } from "./structuralIntegrity.js";
import { TEST_STRUCTURE } from "./structures.js";

describe("structural blasts", () => {
  it("uses distance to the component surface, falloff, cover and range", () => {
    const model = new StructuralIntegrity(TEST_STRUCTURE);
    const origin = { x: 8.5, y: 1.2, z: 1.2 };
    const hits = structuralBlastHits(origin, TEST_STRUCTURE.components, model.snapshot(),
      (id) => id !== "test-wall-east");
    const damage = new Map(hits.map((hit) => [hit.id, hit.damage]));
    expect(damage.get("test-wall-north")).toBe(150);
    expect(damage.get("test-support-nw")).toBeGreaterThan(0);
    expect(damage.get("test-support-nw")).toBeLessThan(150);
    expect(damage.has("test-wall-east")).toBe(false);
    expect(structuralBlastHits({ x: -15, y: 1, z: 15 }, TEST_STRUCTURE.components, model.snapshot(), () => true)).toEqual([]);
  });

  it("applies simultaneous direct and propagated damage before support loss", () => {
    const a = new StructuralIntegrity(TEST_STRUCTURE);
    const b = new StructuralIntegrity(TEST_STRUCTURE);
    const hits = [{ id: "test-wall-north", damage: 100 }, { id: "test-support-nw", damage: 100 }];
    expect(a.applyDamages(hits)).toEqual(b.applyDamages([...hits].reverse()));
    const states = a.snapshot();
    expect(states.find((state) => state.id === "test-wall-north")?.integrity).toBe(0);
    expect(states.find((state) => state.id === "test-support-nw")?.integrity).toBe(30);
    expect(states.find((state) => state.id === "test-support-ne")?.integrity).toBe(130);
    expect(states.find((state) => state.id === "test-roof")?.integrity).toBe(180);
    expect(() => a.applyDamages([hits[0], hits[0]])).toThrow("Duplicate");
  });
});
