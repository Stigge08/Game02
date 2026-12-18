import { describe, expect, it } from "vitest";
import {
  ARENA_BRICKS,
  BRICK_DESTROYED,
  BRICK_DETACHED,
  BrickIntegrity,
  arenaBrickAdjacency,
  brickBlastHits,
  brickBounds,
  brickColliderBounds,
  connectedGroups,
  fractureComponent,
  fractureStructure,
} from "./fracture.js";
import { rotateRubbleVector, SMALL_REMNANT_MAX_BRICKS } from "./rubble.js";
import { ARENA_STRUCTURE, RANGE_COVER, RANGE_PERIMETER, TEST_STRUCTURE, type StructuralComponent } from "./structures.js";

const wall: StructuralComponent = {
  id: "wall", kind: "wall", position: [0, 1, 0], size: [2, 2, 0.2],
  materialId: "material-structure-wall", maxIntegrity: 100, anchored: false,
};

describe("brick fracture grid", () => {
  it("splits thin walls into 0.25 m bricks that tile them exactly", () => {
    const bricks = fractureComponent(wall);
    expect(bricks).toHaveLength(64);
    expect(bricks.every((brick) => brick.size[0] === 0.25 && brick.size[1] === 0.25 && brick.size[2] === 0.2)).toBe(true);
    const volume = bricks.reduce((sum, brick) => sum + brick.size[0] * brick.size[1] * brick.size[2], 0);
    expect(volume).toBeCloseTo(2 * 2 * 0.2, 9);
    expect(bricks.filter((brick) => brick.grounded)).toHaveLength(8);

    const componentIds = new Set(ARENA_BRICKS.map((brick) => brick.componentId));
    expect(componentIds).toEqual(new Set([...ARENA_STRUCTURE.components, ...RANGE_COVER, ...RANGE_PERIMETER].map(({ id }) => id)));
    expect(ARENA_BRICKS.every((brick, index) => brick.index === index)).toBe(true);
  });

  it("connects each building into one face-connected structure with no orphan bricks", () => {
    const adjacency = arenaBrickAdjacency();
    expect(adjacency.every((neighbors) => neighbors.length > 0)).toBe(true);
    const buildingBricks = ARENA_BRICKS.filter(({ componentId }) => /^(test-|building-)/.test(componentId));
    expect(connectedGroups(buildingBricks.map(({ index }) => index), adjacency)).toHaveLength(3);
  });
});

  it("composes local component roll before the building's world yaw", () => {
    const brick = fractureComponent({ ...wall, roll: Math.PI / 2, yaw: Math.PI / 2 })[0];
    const bounds = brickBounds(brick);
    expect(bounds.maxY - bounds.minY).toBeCloseTo(brick.size[0]);
    const orientation = brickColliderBounds(brick).oriented!;
    const localUp = rotateRubbleVector({ x: 0, y: 1, z: 0 }, orientation);
    expect(localUp.x).toBeCloseTo(0);
    expect(localUp.y).toBeCloseTo(0);
    expect(localUp.z).toBeCloseTo(1);
  });

  it("fractures upright buildings with world-space yaw and oriented brick colliders", () => {
    const rotated = fractureComponent({ ...wall, yaw: Math.PI / 2 });
    expect(rotated[0].yaw).toBeCloseTo(Math.PI / 2);
    expect(rotated[0].position[0]).toBeCloseTo(0);
    expect(rotated[0].position[2]).toBeCloseTo(0.875);
    const bounds = brickBounds(rotated[0]);
    expect(bounds.maxX - bounds.minX).toBeCloseTo(rotated[0].size[2]);
    expect(bounds.maxZ - bounds.minZ).toBeCloseTo(rotated[0].size[0]);
    expect(brickColliderBounds(rotated[0]).oriented?.qy).toBeCloseTo(Math.sin(Math.PI / 4));
    expect(new BrickIntegrity(rotated).adjacency.every((neighbors) => neighbors.length > 0)).toBe(true);
  });

describe("brick integrity", () => {
  it("caps repairs at pristine integrity and does not rebuild detached bricks", () => {
    const bricks = fractureStructure([{ ...wall, size: [0.25, 1, 0.2], position: [0, 0.5, 0] }]);
    const integrity = new BrickIntegrity(bricks);
    integrity.applyDamages([{ index: 0, damage: 10 }]);
    expect(integrity.repair(0, 20)?.value).toBe(bricks[0].maxIntegrity);
    expect(integrity.repair(0, 20)).toBeUndefined();
    integrity.applyDamages([{ index: 0, damage: bricks[0].maxIntegrity }]);
    expect(integrity.repair(0, 20)).toBeUndefined();
    expect(integrity.repair(1, 20)).toBeUndefined();
    expect(integrity.value(1)).toBe(BRICK_DETACHED);
  });

  it("accumulates damage, destroys bricks and keeps neighbours that still reach the ground", () => {
    const bricks = fractureStructure([wall]);
    const integrity = new BrickIntegrity(bricks);
    expect(integrity.applyDamages([{ index: 5, damage: 30 }])).toEqual([{ index: 5, value: 50, previous: 80 }]);
    const changes = integrity.applyDamages([{ index: 5, damage: 60 }]);
    expect(changes).toEqual([{ index: 5, value: BRICK_DESTROYED, previous: 50 }]);
    expect(integrity.intactCount).toBe(integrity.bricks.length - 1);
  });

  it("detaches everything above a severed column base as one island", () => {
    const bricks = fractureStructure([{ ...wall, size: [0.25, 1, 0.2], position: [0, 0.5, 0] }]);
    const integrity = new BrickIntegrity(bricks);
    const changes = integrity.applyDamages([{ index: 0, damage: 500 }]);
    expect(changes.map((change) => [change.index, change.value])).toEqual([
      [0, BRICK_DESTROYED], [1, BRICK_DETACHED], [2, BRICK_DETACHED], [3, BRICK_DETACHED],
    ]);
    expect(integrity.applyDamages([{ index: 2, damage: 10 }])).toEqual([]);
  });

  it("does not detach an unrelated unsupported structure when another structure is damaged", () => {
    const grounded = fractureComponent(wall);
    const floating = fractureComponent({
      ...wall, id: "floating-wall", position: [8, 5, 0],
    }, grounded.length);
    const bricks = [...grounded, ...floating];
    const integrity = new BrickIntegrity(bricks);
    const footing = grounded.find(({ grounded: isGrounded }) => isGrounded)!;

    const changes = integrity.applyDamages([{ index: footing.index, damage: footing.maxIntegrity }]);

    expect(changes.some(({ index }) => floating.some((brick) => brick.index === index))).toBe(false);
    expect(floating.every(({ index }) => integrity.isIntact(index))).toBe(true);
  });

  it("keeps a pane attached to its sill without letting it support the header", () => {
    const bricks = fractureStructure([
      { ...wall, id: "sill", position: [0, 0.5, 0], size: [0.4, 1, 0.2] },
      { ...wall, id: "glass", kind: "pane", position: [0, 1.325, 0], size: [0.4, 0.65, 0.04] },
      { ...wall, id: "header", position: [0, 1.85, 0], size: [0.6, 0.4, 0.2] },
      { ...wall, id: "jamb", position: [0.45, 0.925, 0], size: [0.3, 1.85, 0.2] },
    ]);
    const integrity = new BrickIntegrity(bricks);
    const destroy = (id: string) => integrity.applyDamages(bricks.filter(({ componentId }) => componentId === id)
      .map(({ index, maxIntegrity }) => ({ index, damage: maxIntegrity })));
    const panes = bricks.filter(({ kind }) => kind === "pane");
    const header = bricks.filter(({ componentId }) => componentId === "header");
    expect(panes).toHaveLength(1);
    destroy("jamb");
    expect(header.every(({ index }) => integrity.value(index) === BRICK_DETACHED)).toBe(true);
    expect(integrity.isIntact(panes[0].index)).toBe(true);
    destroy("sill");
    expect(integrity.value(panes[0].index)).toBe(BRICK_DESTROYED);
  });

  it("clears an isolated grounded stub but preserves a larger section and unrelated cover", () => {
    const cut = SMALL_REMNANT_MAX_BRICKS;
    const bricks = fractureStructure([
      { ...wall, id: "low-wall", position: [0, 0.125, 0], size: [(2 * cut + 2) * 0.25, 0.25, 0.25] },
      { ...wall, id: "standalone", position: [0, 0.125, 2], size: [0.25, 0.25, 0.25] },
    ]);
    const integrity = new BrickIntegrity(bricks);
    integrity.applyDamages([{ index: cut, damage: 1 }]);
    expect(bricks.every(({ index }) => integrity.isIntact(index))).toBe(true);
    const changes = integrity.applyDamages([{ index: cut, damage: bricks[cut].maxIntegrity }]);
    expect(changes).toHaveLength(cut + 1);
    expect(changes.every(({ value }) => value === BRICK_DESTROYED)).toBe(true);
    expect(bricks.slice(0, cut + 1).every(({ index }) => !integrity.isIntact(index))).toBe(true);
    expect(bricks.slice(cut + 1).every(({ index }) => integrity.isIntact(index))).toBe(true);
  });

  it("keeps the test hut standing after a small breach but clears its last footing after a tip", () => {
    const bricks = fractureStructure(TEST_STRUCTURE.components);
    const integrity = new BrickIntegrity(bricks);
    const roof = bricks.filter((brick) => brick.kind === "roof").map((brick) => brick.index);
    const holders = bricks.filter((brick) => brick.kind !== "roof" && brick.grounded).map((brick) => brick.index);
    expect(integrity.applyDamages([{ index: holders[1], damage: 999 }]).filter(({ index }) => roof.includes(index))).toEqual([]);
    const collapse = integrity.applyDamages(holders.slice(2).map((index) => ({ index, damage: 999 })));
    expect(integrity.value(holders[0])).toBe(BRICK_DESTROYED);
    expect(roof.every((index) => integrity.value(index) === BRICK_DETACHED)).toBe(true);
    const tip = collapse.find((change) => change.collapse)!.collapse!;
    expect(tip.x).toBeGreaterThan(0);
    expect(tip.z).toBeGreaterThan(0);
  });

  it("drops an overloaded upper slab without tipping or losing the lower floor", () => {
    const legs = [-1, 0, 1].map((x) => ({
      ...wall, id: `leg-${x}`, position: [x, 0.375, 0] as StructuralComponent["position"],
      size: [0.25, 0.25, 0.25] as StructuralComponent["size"],
    }));
    const bricks = fractureStructure([
      { ...wall, id: "foundation", position: [0, 0.125, 0], size: [3, 0.25, 3] },
      ...legs,
      { ...wall, id: "upper", kind: "roof", position: [0, 0.625, 0], size: [3, 0.25, 3] },
    ]);
    const integrity = new BrickIntegrity(bricks);
    const collapse = integrity.applyDamages(bricks.filter(({ componentId }) => componentId === "leg-1" || componentId === "leg--1")
      .map(({ index }) => ({ index, damage: 999 })));
    expect(collapse.find((change) => change.collapse)?.collapse).toMatchObject({ x: 0, z: 0 });
    expect(bricks.filter(({ componentId }) => componentId === "upper").every(({ index }) => integrity.value(index) === BRICK_DETACHED)).toBe(true);
    expect(bricks.filter(({ componentId }) => componentId === "foundation" || componentId === "leg-0").every(({ index }) => integrity.isIntact(index))).toBe(true);
  });

  it("round-trips snapshots and reports transitions when restoring authoritative state", () => {
    const server = new BrickIntegrity(fractureStructure([wall]));
    server.applyDamages([{ index: 0, damage: 20 }, { index: 1, damage: 500 }]);
    const client = new BrickIntegrity(fractureStructure([wall]));
    client.applyDamages([{ index: 7, damage: 500 }]);
    const changes = client.restore(server.snapshot());
    expect(changes).toEqual(expect.arrayContaining([
      { index: 0, value: 60, previous: 80 },
      { index: 1, value: BRICK_DESTROYED, previous: 80 },
      { index: 7, value: 80, previous: BRICK_DESTROYED },
    ]));
    expect(client.snapshot()).toEqual(server.snapshot());
    expect(() => client.restore([{ index: 0, value: 999 }])).toThrow();
  });

  it("applies blast falloff only to exposed intact bricks within the radius", () => {
    const integrity = new BrickIntegrity(fractureStructure([wall]));
    const origin = { x: 0, y: 1, z: -0.6 };
    const hits = brickBlastHits(origin, integrity, (index) => index !== 6);
    expect(hits.some((hit) => hit.index === 6)).toBe(false);
    const near = hits.find((hit) => hit.index === 5)!;
    const far = hits.find((hit) => hit.index === 15)!;
    expect(near.damage).toBeGreaterThan(far.damage);
    expect(brickBlastHits({ x: 0, y: 1, z: -10 }, integrity, () => true)).toEqual([]);
  });
});
