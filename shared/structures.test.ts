import { describe, expect, it } from "vitest";
import { ARENA_BOXES, ARENA_COLLIDERS, SHOT_BLOCKERS, boxBounds } from "./arena.js";
import { SPAWN_POINTS } from "./protocol.js";
import { ARENA_STRUCTURE, SANDBOX_BUILDINGS, STRUCTURAL_MATERIALS, TEST_STRUCTURE } from "./structures.js";
import { StructuralIntegrity } from "./structuralIntegrity.js";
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
      if (component.id === "test-wall-north") {
        const panels = ARENA_BOXES.filter((box) =>
          box.id.startsWith("test-wall-north-panel-"),
        );
        expect(panels).toHaveLength(6);
        for (const panel of panels) {
          expect(ARENA_COLLIDERS).toContainEqual(boxBounds(panel));
          expect(SHOT_BLOCKERS).toContainEqual(boxBounds(panel));
        }
      } else {
        expect(ARENA_COLLIDERS).toContainEqual(bounds);
        expect(SHOT_BLOCKERS).toContainEqual(bounds);
      }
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

describe("sandbox buildings", () => {
  it("provides enterable interiors, intact walls and clear player spawns", () => {
    for (const [x, z, front] of [[-12, -9, -5.15], [12, -11.2, -7.75]]) {
      for (const point of [{ x, z }, { x, z: front }]) {
        expect(canOccupy({ ...point, y: 0, radius: 0.34, height: 1.72 }, ARENA_COLLIDERS)).toBe(true);
      }
      expect(canOccupy({ x: x + 2, y: 0, z: front, radius: 0.34, height: 1.72 }, ARENA_COLLIDERS)).toBe(false);
    }
    for (const spawn of SPAWN_POINTS) {
      expect(canOccupy({ ...spawn, radius: 0.34, height: 1.72 }, ARENA_COLLIDERS)).toBe(true);
    }
  });

  it("keeps cover static and collapses each building independently when its anchors fail", () => {
    const model = new StructuralIntegrity(ARENA_STRUCTURE);
    const ids = new Set(ARENA_STRUCTURE.components.map((component) => component.id));
    expect(ids.size).toBe(ARENA_STRUCTURE.components.length);
    for (const id of ["cover-left", "cover-right", "cover-rust-left", "cover-rust-right", "central-barricade"]) {
      expect(ids.has(id)).toBe(false);
      const cover = ARENA_BOXES.find((box) => box.id === id);
      expect(cover).toBeDefined();
      expect(ARENA_COLLIDERS).toContainEqual(boxBounds(cover!));
    }
    for (const building of SANDBOX_BUILDINGS) {
      for (const component of building.components) {
        expect(STRUCTURAL_MATERIALS.some((material) => material.id === component.materialId)).toBe(true);
        expect(ARENA_COLLIDERS).toContainEqual(boxBounds(component));
        expect(SHOT_BLOCKERS).toContainEqual(boxBounds(component));
      }
      const anchors = building.components.filter((component) => component.anchored);
      const state = model.applyDamages(anchors.map(({ id }) => ({ id, damage: 150 })));
      for (const component of building.components) {
        expect(state.find(({ id }) => id === component.id)?.supported).toBe(false);
      }
      expect(state.find(({ id }) => id === "test-roof")?.supported).toBe(true);
    }
  });
});
