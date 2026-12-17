import { describe, expect, it } from "vitest";
import { validateRuntimeMap, type RuntimeMapDefinition } from "./runtimeMap.js";

const map = (): RuntimeMapDefinition => ({
  formatVersion: 1, id: "test-map", name: "Test map", mode: "training-range",
  bounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 },
  entities: [{ id: "spawn-a", kind: "spawn-point", spawn: {
    id: "spawn-a", position: { x: 0, y: 0, z: 0 }, assignment: "inherit",
  } }],
});

describe("runtime map contract", () => {
  it("accepts a valid engine-neutral map", () => {
    expect(() => validateRuntimeMap(map())).not.toThrow();
  });

  it("rejects duplicate entity IDs", () => {
    const value = map();
    expect(() => validateRuntimeMap({ ...value, entities: [...value.entities, ...value.entities] }))
      .toThrow("Runtime map entity IDs must be non-empty and unique.");
  });

  it("rejects missing parents and hierarchy cycles", () => {
    const value = map();
    expect(() => validateRuntimeMap({ ...value, entities: [{ ...value.entities[0], parentId: "missing" }] }))
      .toThrow("Runtime map entity references a missing parent.");
    const a = { ...value.entities[0], id: "a", parentId: "b" };
    const b = { ...value.entities[0], id: "b", parentId: "a" };
    expect(() => validateRuntimeMap({ ...value, entities: [a, b] }))
      .toThrow("Runtime map hierarchy contains a cycle.");
  });

  it("rejects invalid bounds", () => {
    const value = map();
    expect(() => validateRuntimeMap({ ...value, bounds: { minX: 10, maxX: -10, minZ: -5, maxZ: 5 } }))
      .toThrow("Runtime map bounds are invalid.");
  });
});
