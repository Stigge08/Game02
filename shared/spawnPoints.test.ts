import { describe, expect, it } from "vitest";
import { chooseSpawnPoint, eligibleSpawnPoints, eligibleTrainingRangeSpawnPoints, makeSpawnPoints } from "./spawnPoints.js";

const positions = [
  { x: 1, y: 0, z: 2 },
  { x: 3, y: 0, z: 4 },
] as const;

describe("shared spawn points", () => {
  it("allows unowned inherited points for Training Range players", () => {
    const points = makeSpawnPoints("range", "inherit", positions);
    expect(eligibleSpawnPoints(points, { kind: "player" })).toEqual(points);
    expect(chooseSpawnPoint(points, () => 0.75)).toBe(positions[1]);
  });

  it("resolves inherited team ownership", () => {
    const points = makeSpawnPoints("inherited", "inherit", positions, { inheritedTeam: 1 });
    expect(eligibleSpawnPoints(points, { kind: "player", team: 1 })).toEqual(points);
    expect(eligibleSpawnPoints(points, { kind: "player", team: 2 })).toEqual([]);
  });

  it("restricts explicit team assignments to matching actors", () => {
    const points = [
      ...makeSpawnPoints("blue", "team-1", positions.slice(0, 1)),
      ...makeSpawnPoints("red", "team-2", positions.slice(1)),
    ];
    expect(eligibleSpawnPoints(points, { kind: "player", team: 1 }).map(({ id }) => id)).toEqual(["blue-1"]);
    expect(eligibleSpawnPoints(points, { kind: "bot", team: 2 }).map(({ id }) => id)).toEqual(["red-1"]);
    expect(eligibleSpawnPoints(points, { kind: "player" })).toEqual([]);
  });

  it("allows Training Range players to use authored team and inherited spawns but not Bot-only points", () => {
    const points = [
      ...makeSpawnPoints("inherited", "inherit", positions.slice(0, 1), { inheritedTeam: 2 }),
      ...makeSpawnPoints("team-one", "team-1", positions.slice(1, 2)),
      ...makeSpawnPoints("team-two", "team-2", positions.slice(0, 1)),
      ...makeSpawnPoints("bot", "bot-only", positions.slice(1, 2), { botTeam: 2 }),
    ];

    expect(eligibleTrainingRangeSpawnPoints(points).map(({ id }) => id)).toEqual([
      "inherited-1", "team-one-1", "team-two-1",
    ]);
  });

  it("allows Bot-only points only to bots with the configured team", () => {
    const points = makeSpawnPoints("bot", "bot-only", positions, { botTeam: 2, botClassId: "medic" });
    expect(eligibleSpawnPoints(points, { kind: "player", team: 2 })).toEqual([]);
    expect(eligibleSpawnPoints(points, { kind: "bot", team: 1 })).toEqual([]);
    expect(eligibleSpawnPoints(points, { kind: "bot", team: 2 })).toEqual(points);
    expect(points[0].botClassId).toBe("medic");
  });

  it("rejects selection when no eligible spawn points exist", () => {
    expect(() => chooseSpawnPoint([])).toThrow("No eligible spawn points are available");
  });

  it("clamps injected random samples to valid indexes", () => {
    const points = makeSpawnPoints("range", "inherit", positions);
    expect(chooseSpawnPoint(points, () => 1)).toBe(positions[1]);
    expect(chooseSpawnPoint(points, () => -1)).toBe(positions[0]);
    expect(chooseSpawnPoint(points, () => Number.NaN)).toBe(positions[0]);
  });
});
