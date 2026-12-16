import { describe, expect, it } from "vitest";
import { ARENA_BRICKS } from "./fracture.js";
import { CHECKPOINT_BRICKS } from "./checkpoint.js";
import { BASE_BRICKS, BASE_BUILDINGS } from "./baseDestruction.js";
import { validateBuildingGeometry, validateMapBricks } from "./structureValidation.testUtils.js";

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
