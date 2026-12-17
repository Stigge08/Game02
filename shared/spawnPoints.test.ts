import { describe, expect, it } from "vitest";
import { chooseSpawnPoint, eligibleSpawnPoints, makeSpawnPoints } from "./spawnPoints.js";

const positions = [
  { x: 1, y: 0, z: 2 },
  { x: 3, y: 0, z: 4 },
] as const;

describe("shared spawn points", () => {
  it("keeps open Training Range points available without a team", () => {
    const points = makeSpawnPoints("range", "open", positions);
    expect(eligibleSpawnPoints(points)).toEqual(points);
    expect(chooseSpawnPoint(points, () => 0.75)).toBe(positions[1]);
  });

  it("restricts assigned points to their matching team", () => {
    const points = [
      ...makeSpawnPoints("blue", 1, positions.slice(0, 1)),
      ...makeSpawnPoints("red", 2, positions.slice(1)),
    ];
    expect(eligibleSpawnPoints(points, 1).map(({ id }) => id)).toEqual(["blue-1"]);
    expect(eligibleSpawnPoints(points, 2).map(({ id }) => id)).toEqual(["red-1"]);
    expect(eligibleSpawnPoints(points)).toEqual([]);
  });

  it("allows open points alongside team-assigned points", () => {
    const points = [
      ...makeSpawnPoints("open", "open", positions.slice(0, 1)),
      ...makeSpawnPoints("team-1", 1, positions.slice(1)),
    ];
    expect(eligibleSpawnPoints(points, 1).map(({ id }) => id)).toEqual(["open-1", "team-1-1"]);
    expect(eligibleSpawnPoints(points, 2).map(({ id }) => id)).toEqual(["open-1"]);
  });

  it("rejects selection when no eligible spawn points exist", () => {
    expect(() => chooseSpawnPoint([])).toThrow("No eligible spawn points are available");
  });

  it("clamps an injected random sample to a valid index", () => {
    const points = makeSpawnPoints("range", "open", positions);
    expect(chooseSpawnPoint(points, () => 1)).toBe(positions[1]);
    expect(chooseSpawnPoint(points, () => -1)).toBe(positions[0]);
  });
});
