import { describe, expect, it } from "vitest";
import { BrickIntegrity, fractureComponent, type BrickChange } from "../../shared/fracture.js";
import { applyRuntimeMapFractureUpdate, runtimeMapFractureTransitions } from "./runtimeMapFracture.js";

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

describe("runtime map fracture event ordering", () => {
  function fixture() {
    const bricks = fractureComponent({
      id: "event-order-wall", kind: "wall", position: [0, 1, 0], size: [0.9, 0.45, 0.45],
      materialId: "material-structure-wall", maxIntegrity: 80, anchored: false,
    });
    const integrity = new BrickIntegrity(bricks);
    const debrisIndexes = bricks.map((_, index) => 100 + index);
    const index = bricks[0].index;
    return { bricks, integrity, debrisIndexes, index };
  }

  it("recovers destroyed chips when the state patch arrives before the fracture message", () => {
    const { bricks, integrity, debrisIndexes, index } = fixture();
    const args = [integrity, [{ index, value: 0 }], integrity.adjacency, debrisIndexes, new Set<number>()] as const;
    const stateFirst = applyRuntimeMapFractureUpdate(...args);
    const messageSecond = applyRuntimeMapFractureUpdate(integrity, [{ index, value: 0 }],
      integrity.adjacency, debrisIndexes, new Set());
    expect(stateFirst.changes).toEqual([{ index, previous: bricks[index].maxIntegrity, value: 0 }]);
    expect(stateFirst.transitions.destroyedDebrisIndexes).toEqual([debrisIndexes[index]]);
    expect(messageSecond.changes).toEqual([]);
    expect(messageSecond.transitions.destroyedDebrisIndexes).toEqual([]);
  });

  it("spawns destroyed chips only once when the fracture message arrives first", () => {
    const { bricks, integrity, debrisIndexes, index } = fixture();
    const messageFirst = applyRuntimeMapFractureUpdate(integrity,
      [{ index, value: 0, previous: bricks[index].maxIntegrity }],
      integrity.adjacency, debrisIndexes, new Set());
    const stateSecond = applyRuntimeMapFractureUpdate(integrity, [{ index, value: 0 }],
      integrity.adjacency, debrisIndexes, new Set());
    expect(messageFirst.transitions.destroyedDebrisIndexes).toEqual([debrisIndexes[index]]);
    expect(stateSecond.changes).toEqual([]);
    expect(stateSecond.transitions.destroyedDebrisIndexes).toEqual([]);
  });
});
