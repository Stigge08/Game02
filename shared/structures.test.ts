import { describe, expect, it } from "vitest";
import { ARENA_BOXES, ARENA_COLLIDERS, SHOT_BLOCKERS, boxBounds } from "./arena.js";
import { SPAWN_POINTS } from "./protocol.js";
import { STRUCTURAL_MATERIALS, TEST_STRUCTURE } from "./structures.js";
import { canOccupy } from "../src/game/collision.js";

describe("test structure", () => {
  it("defines unique components with valid materials and connections", () => {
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
      const bounds = boxBounds(component);
      expect(ARENA_COLLIDERS).toContainEqual(bounds);
      expect(SHOT_BLOCKERS).toContainEqual(bounds);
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
    const bounds = TEST_STRUCTURE.components.map(boxBounds);
    for (const spawn of SPAWN_POINTS) {
      expect(canOccupy({ ...spawn, radius: 0.34, height: 1.72 }, bounds)).toBe(true);
    }
    expect(canOccupy({ x: 8.5, y: 0, z: 3.9, radius: 0.34, height: 1.72 }, bounds)).toBe(true);
    expect(canOccupy({ x: 8.5, y: 0, z: 1.1, radius: 0.34, height: 1.72 }, bounds)).toBe(false);
  });
});
