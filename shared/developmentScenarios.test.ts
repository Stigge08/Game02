import { describe, expect, it } from "vitest";
import { DEVELOPMENT_SCENARIOS, getDevelopmentScenario } from "./developmentScenarios.js";
import { BOXES } from "./physicsBoxes.js";
import { ARENA_BRICKS } from "./fracture.js";
import { TARGET_DEFS } from "./targets.js";
import { EXPLOSIVE_BARREL, ExplosiveBarrels } from "./barrels.js";
import { boxBounds } from "./arena.js";

describe("development scenarios", () => {
  it("preserves the standard range and rejects unknown identifiers", () => {
    expect(getDevelopmentScenario("standard")).toMatchObject({ boxes: BOXES, bricks: ARENA_BRICKS, targets: [] });
    expect(getDevelopmentScenario("legacy-targets")).toMatchObject({ boxes: [], targets: TARGET_DEFS });
    expect(getDevelopmentScenario("unknown")).toBeUndefined();
  });

  it("preserves the dummy, cover, house and distinct cuboid/barrel explosive fixtures", () => {
    const scenario = getDevelopmentScenario("physics")!;
    expect(scenario.targets.some((target) => !target.fires && target.motionRange === 0)).toBe(true);
    expect(scenario.bricks.some(({ componentId }) => componentId === "central-barricade")).toBe(true);
    expect(scenario.bricks).toBe(ARENA_BRICKS);
    const cuboid = scenario.boxes.findIndex((box) => box.explosive);
    const barrel = scenario.boxes.findIndex((box) => box.barrel === "explosive");
    expect(scenario.boxes[cuboid].barrel).toBeUndefined();
    const explosives = new ExplosiveBarrels(scenario.boxes);
    expect(explosives.damage(cuboid, EXPLOSIVE_BARREL.maxHealth)).toBe(0);
    expect(explosives.damage(barrel, EXPLOSIVE_BARREL.maxHealth)).toBe(0);
    expect(explosives.step(1 / 60)).toEqual([cuboid, barrel]);
  });

  it("provides bounded deterministic stress fixtures and stable unique identities", () => {
    for (const count of [100, 500]) {
      const scenario = getDevelopmentScenario(`stress-${count}`)!;
      expect(scenario.boxes).toHaveLength(count);
      expect(scenario.targetFiring).toBe(false);
    }
    for (const scenario of DEVELOPMENT_SCENARIOS) {
      expect(new Set(scenario.boxes.map((box) => box.id)).size).toBe(scenario.boxes.length);
    }
  });

  it("keeps rendered arena boxes and static collider ordering identical for every scene", () => {
    for (const scenario of DEVELOPMENT_SCENARIOS) {
      expect(scenario.colliders).toEqual(scenario.arenaBoxes.filter((box) => box.collidable !== false).map(boxBounds));
      scenario.bricks.forEach((brick, index) => expect(brick.index).toBe(index));
    }
  });
});
