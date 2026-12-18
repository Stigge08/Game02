import { describe, expect, it } from "vitest";
import type { BrickChange } from "../../shared/fracture.js";
import { runtimeMapFractureTransitions } from "./runtimeMapFracture.js";

describe("runtime map fracture transitions", () => {
  it("maps destroyed bricks and detached connected islands into the shared debris pool", () => {
    const changes: BrickChange[] = [
      { index: 2, previous: 80, value: 0 },
      { index: 4, previous: 80, value: -1, collapse: { brick: 4, x: 1.5, z: -0.5 } },
      { index: 5, previous: 80, value: -1 },
      { index: 8, previous: 80, value: -1 },
    ];
    const result = runtimeMapFractureTransitions(
      changes,
      [[], [], [], [], [5], [4], [], [], []],
      [20, 21, 22, 23, 24, 25, 26, 27, 28],
      new Set([8]),
      [{ brick: 4, x: 1.5, z: -0.5 }],
    );
    expect(result.destroyedDebrisIndexes).toEqual([22]);
    expect(result.islands).toEqual([
      { source: 4, debrisIndexes: [24, 25], fall: { x: 1.5, z: -0.5 } },
    ]);
  });

  it("does not create debris for unchanged, repaired or already-settled bricks", () => {
    const changes: BrickChange[] = [
      { index: 1, previous: 0, value: 80 },
      { index: 2, previous: 80, value: 80 },
      { index: 7, previous: 80, value: -1 },
    ];
    expect(runtimeMapFractureTransitions(changes, Array.from({ length: 8 }, () => []),
      [0, 1, 2, 3, 4, 5, 6, 7], new Set([7])))
      .toEqual({ destroyedDebrisIndexes: [], islands: [] });
  });
});
