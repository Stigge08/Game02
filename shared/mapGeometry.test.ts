import { describe, expect, it } from "vitest";
import { ARENA_BRICKS } from "./fracture.js";
import { CHECKPOINT_BRICKS } from "./checkpoint.js";
import { BASE_BRICKS, BASE_BUILDINGS, BASE_SPAWNS } from "./baseDestruction.js";
import { validateBuildingGeometry, validateMapBricks, validateSpawnClearance } from "./structureValidation.testUtils.js";
import { SPAWN_POINTS } from "./protocol.js";
import { CHECKPOINT_SPAWNS } from "./checkpoint.js";

describe("authored building geometry", () => {
  it.each(BASE_BUILDINGS.map((building) => [building.id, building.parts] as const))(
    "validates %s using the shared building rules",
    (id, components) => {
      expect(validateBuildingGeometry(id, components)).toEqual([]);
    },
  );
});

describe("playable map geometry", () => {
  it.each([
    ["Training Range", ARENA_BRICKS],
    ["Checkpoint", CHECKPOINT_BRICKS],
    ["Base Destruction", BASE_BRICKS],
  ] as const)("validates %s using the shared map rules", (name, bricks) => {
    expect(validateMapBricks(name, bricks)).toEqual([]);
  });
});

describe("playable map spawn clearance", () => {
  it.each([
    ["Training Range", ARENA_BRICKS, SPAWN_POINTS],
    ["Checkpoint", CHECKPOINT_BRICKS, [...CHECKPOINT_SPAWNS[1], ...CHECKPOINT_SPAWNS[2]]],
    ["Base Destruction", BASE_BRICKS, [...BASE_SPAWNS[1], ...BASE_SPAWNS[2]]],
  ] as const)("keeps every %s spawn clear for a standing player", (name, bricks, spawns) => {
    expect(validateSpawnClearance(name, bricks, spawns)).toEqual([]);
  });
});
