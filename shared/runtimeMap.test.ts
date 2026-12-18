import { describe, expect, it } from "vitest";
import { FIELD_LADDER_ASSET_ID, FIELD_LADDER_COMPONENTS } from "./mapLadders.js";
import { RUNTIME_MAP_LIMITS, runtimeMapRoomKey, validateRuntimeMap, type RuntimeMapDefinition, type RuntimeMapEntity } from "./runtimeMap.js";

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

  it("produces stable matchmaking keys and enforces centralized payload limits", () => {
    const value = map();
    expect(runtimeMapRoomKey(value)).toBe(runtimeMapRoomKey({ ...value, entities: [...value.entities] }));
    expect(runtimeMapRoomKey(value)).not.toBe(runtimeMapRoomKey({ ...value, name: "Different map" }));
    expect(RUNTIME_MAP_LIMITS.maxEntities).toBeGreaterThan(0);
    expect(() => validateRuntimeMap({ ...value, entities: Array.from(
      { length: RUNTIME_MAP_LIMITS.maxEntities + 1 }, (_, index) => ({
        ...value.entities[0], id: `spawn-${index}`,
      }),
    ) })).toThrow("Runtime map metadata or format version is invalid.");
  });

  it("rejects duplicate entity IDs", () => {
    const value = map();
    expect(() => validateRuntimeMap({ ...value, entities: [...value.entities, ...value.entities] }))
      .toThrow("Runtime map entity IDs must be non-empty, bounded and unique.");
  });

  it("rejects malformed entity payloads without dereferencing missing fields", () => {
    const value = map();
    expect(() => validateRuntimeMap({ ...value, entities: [null] as never })).toThrow("Runtime map contains an unsupported entity.");
    expect(() => validateRuntimeMap({ ...value, entities: [{ id: "bad", kind: "asset", assetId: "radar-hq",
      transform: null, rotationConstraint: "yaw" }] as never })).toThrow("Runtime map entity transform is invalid.");
  });

  it("rejects assets outside the generated authored GLB catalog", () => {
    const value = map();
    expect(() => validateRuntimeMap({
      ...value,
      entities: [{
        id: "unknown-asset", kind: "asset", assetId: "missing-model",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        rotationConstraint: "free",
      }],
    })).toThrow("Runtime asset ID is invalid.");
  });

  it("does not accept an imported field ladder with different visual and collision geometry", () => {
    const value = map();
    const transform = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } as const;
    const visual: RuntimeMapEntity = { id: "ladder", kind: "asset", assetId: FIELD_LADDER_ASSET_ID, transform, rotationConstraint: "yaw" };
    const rails: RuntimeMapEntity = { id: "rails", kind: "structure", profileId: FIELD_LADDER_ASSET_ID, transform,
      visualEntityId: "ladder", components: FIELD_LADDER_COMPONENTS };
    expect(() => validateRuntimeMap({ ...value, entities: [...value.entities, visual, rails] })).not.toThrow();
    expect(() => validateRuntimeMap({ ...value, entities: [...value.entities, visual] }))
      .toThrow("Field Ladder visuals must have a matching authored structure.");
    expect(() => validateRuntimeMap({ ...value, entities: [...value.entities, visual, {
      ...rails, transform: { ...transform, position: [1, 0, 0] },
    }] })).toThrow("Field Ladder placements must use the authored rails");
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
