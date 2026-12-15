import { describe, expect, it } from "vitest";
import { ARENA_BOXES, ARENA_COLLIDERS, BRICK_COLLIDERS, SHOT_BLOCKERS, boxBounds } from "./arena.js";
import { SPAWN_POINTS } from "./protocol.js";
import { createSandboxBuilding, RANGE_COVER, RANGE_PERIMETER, SANDBOX_BUILDINGS, STRUCTURAL_MATERIALS, TEST_STRUCTURE } from "./structures.js";
import { ARENA_BRICKS, BRICK_DETACHED, BrickIntegrity, brickColliderBounds, fractureStructure } from "./fracture.js";
import { canOccupy } from "../src/game/collision.js";

const SOLID = [...ARENA_COLLIDERS, ...BRICK_COLLIDERS];

describe("test structure", () => {
  it("defines unique components with valid materials, connections and brick colliders", () => {
    const components = TEST_STRUCTURE.components;
    const ids = new Set(components.map((component) => component.id));
    const materials = new Set(STRUCTURAL_MATERIALS.map((material) => material.id));
    expect(ids.size).toBe(components.length);
    expect(new Set(ARENA_BOXES.map((box) => box.id)).size).toBe(ARENA_BOXES.length);
    expect(components.some((component) => component.anchored)).toBe(true);
    for (const component of components) {
      expect(materials.has(component.materialId)).toBe(true);
      expect(component.maxIntegrity).toBeGreaterThan(0);
      expect(component.size.every((dimension) => dimension > 0)).toBe(true);
      expect(ARENA_COLLIDERS).not.toContainEqual(boxBounds(component));
      expect(SHOT_BLOCKERS).not.toContainEqual(boxBounds(component));
      const bricks = ARENA_BRICKS.filter((brick) => brick.componentId === component.id);
      expect(bricks.length).toBeGreaterThan(0);
      for (const brick of bricks) expect(BRICK_COLLIDERS[brick.index]).toEqual(brickColliderBounds(brick));
    }
    const connections = new Set<string>();
    for (const { a, b } of TEST_STRUCTURE.connections) {
      expect(ids.has(a) && ids.has(b) && a !== b).toBe(true);
      const key = [a, b].sort().join(":");
      expect(connections.has(key)).toBe(false);
      connections.add(key);
    }
  });

  it("leaves all player spawns clear and provides an entrance with solid walls", () => {
    for (const spawn of SPAWN_POINTS) {
      expect(canOccupy({ ...spawn, radius: 0.34, height: 1.72 }, SOLID)).toBe(true);
    }
    expect(canOccupy({ x: 8.5, y: 0, z: 3.9, radius: 0.34, height: 1.72 }, BRICK_COLLIDERS)).toBe(true);
    expect(canOccupy({ x: 8.5, y: 0, z: 1.1, radius: 0.34, height: 1.72 }, BRICK_COLLIDERS)).toBe(false);
  });
});

describe("sandbox buildings", () => {
  it("creates a reusable destructible house placeholder for developer placement", () => {
    const placeholder = createSandboxBuilding("dev-house-test", 0, 0, 4.4, 4.8, 2.4, 4.8, 5.2, 2.5, 0.2);
    const bricks = fractureStructure(placeholder.components);
    const integrity = new BrickIntegrity(bricks);
    expect(placeholder.components.some((component) => component.kind === "roof")).toBe(true);
    expect(bricks.length).toBeGreaterThan(100);
    const grounded = bricks.filter((brick) => brick.grounded);
    const changes = integrity.applyDamages(grounded.map((brick) => ({ index: brick.index, damage: 1_000 })));
    expect(integrity.intactCount).toBe(0);
    expect(changes.some((change) => change.value === BRICK_DETACHED)).toBe(true);
  });

  it("provides enterable interiors, intact walls and clear player spawns", () => {
    for (const [x, z, front] of [[-12, -9, -5.15], [12, -11.2, -7.75]]) {
      for (const point of [{ x, z }, { x, z: front }]) {
        expect(canOccupy({ ...point, y: 0, radius: 0.34, height: 1.72 }, SOLID)).toBe(true);
      }
      expect(canOccupy({ x: x + 2, y: 0, z: front, radius: 0.34, height: 1.72 }, SOLID)).toBe(false);
    }
    for (const spawn of SPAWN_POINTS) {
      expect(canOccupy({ ...spawn, radius: 0.34, height: 1.72 }, SOLID)).toBe(true);
    }
  });

  it("replaces static cover and perimeter walls with destructible bricks", () => {
    for (const part of [...RANGE_COVER, ...RANGE_PERIMETER]) {
      expect(ARENA_COLLIDERS).not.toContainEqual(boxBounds(part));
      const bricks = ARENA_BRICKS.filter(({ componentId }) => componentId === part.id);
      expect(bricks.length).toBeGreaterThan(1);
      const brick = bricks[0];
      expect(new BrickIntegrity().applyDamages([{ index: brick.index, damage: brick.maxIntegrity }]))
        .toContainEqual(expect.objectContaining({ index: brick.index, value: 0 }));
    }
  });

  it("collapses each building independently when its ground bricks fail", () => {
    for (const building of SANDBOX_BUILDINGS) {
      const model = new BrickIntegrity();
      const members = new Set(building.components.map((component) => component.id));
      const bricks = ARENA_BRICKS.filter((brick) => members.has(brick.componentId));
      const grounded = bricks.filter((brick) => brick.grounded);
      const changes = model.applyDamages(grounded.map((brick) => ({ index: brick.index, damage: 999 })));
      for (const brick of bricks) expect(model.isIntact(brick.index)).toBe(false);
      expect(changes.filter((change) => change.value === BRICK_DETACHED)).toHaveLength(bricks.length - grounded.length);
      const testRoof = ARENA_BRICKS.find((brick) => brick.componentId === "test-roof")!;
      expect(model.isIntact(testRoof.index)).toBe(true);
    }
  });
});
