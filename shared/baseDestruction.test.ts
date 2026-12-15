import { describe, expect, it } from "vitest";
import {
  BASE_BRICKS, BASE_BRICK_IDS, BASE_BUILDINGS, BASE_HQ_STAIRS, BASE_SPAWNS, BASE_STATIONS,
  baseBotRoute, baseShouldCollapse, baseStandingPercent, baseStationStanding, getBaseBrickAdjacency, hqStairsStanding, useHqStairAssist,
} from "./baseDestruction.js";
import { BrickIntegrity, brickBounds } from "./fracture.js";
import { TEAMS } from "./playSession.js";

describe("base destruction counter", () => {
  it("uses the exact 75% loss boundary even when the initial brick count is not divisible by four", () => {
    expect(baseShouldCollapse(26, 100)).toBe(false);
    expect(baseShouldCollapse(25, 100)).toBe(true);
    expect(baseShouldCollapse(26, 101)).toBe(false);
    expect(baseShouldCollapse(25, 101)).toBe(true);
    expect(baseStandingPercent(26, 101)).toBe(26);
    expect(baseStandingPercent(0, 101)).toBe(0);
  });

  it("gives both bases the same number of unique structural bricks", () => {
    const blue = new Set(BASE_BRICK_IDS[1]);
    const red = new Set(BASE_BRICK_IDS[2]);
    expect(blue.size).toBeGreaterThan(0);
    expect(red.size).toBe(blue.size);
    expect([...blue].some((index) => red.has(index))).toBe(false);
  });

  it("mirrors six buildings per team and starts with all brick islands attached", () => {
    for (const team of TEAMS) {
      expect(BASE_BUILDINGS.filter((building) => building.team === team).map(({ site }) => site.stories))
        .toEqual([3, 2, 2, 1, 1, 1]);
    }
    const state = new BrickIntegrity(BASE_BRICKS, getBaseBrickAdjacency());
    const neutral = BASE_BRICKS.find(({ componentId }) => componentId === "base-cover--1")!;
    expect(state.applyDamages([{ index: neutral.index, damage: neutral.maxIntegrity }])
      .every(({ previous, value }) => previous > 0 && value === 0)).toBe(true);
    expect(state.intactCount).toBe(BASE_BRICKS.length - 1);
  });

  it("keeps the standing bot cylinders clear along the initial routes", () => {
    const blockers = BASE_BRICKS.map(brickBounds).filter(({ minY }) => minY < 1.8);
    for (const team of TEAMS) for (const spawn of BASE_SPAWNS[team]) {
      let start = spawn;
      for (const end of baseBotRoute(team, spawn.x)) {
        expect(blockers.some((box) => start.x + 0.4 > box.minX && start.x - 0.4 < box.maxX &&
          Math.max(start.z, end.z) > box.minZ && Math.min(start.z, end.z) < box.maxZ)).toBe(false);
        start = end;
      }
    }
  });

  it("disables each HQ stair link and its movement assist when the upper landing breaks", () => {
    for (const team of TEAMS) {
      const { foot, brickIds, landingBrickIds } = BASE_HQ_STAIRS[team];
      expect(landingBrickIds.length).toBeGreaterThan(0);
      expect(landingBrickIds.some((index) => brickIds.includes(index))).toBe(false);
      expect(hqStairsStanding(team, () => true)).toBe(true);
      expect(useHqStairAssist(foot, () => true)).toBe(true);
      for (const id of landingBrickIds) {
        const isIntact = (index: number) => index !== id;
        expect(hqStairsStanding(team, isIntact)).toBe(false);
        expect(useHqStairAssist(foot, isIntact)).toBe(false);
      }
    }
  });

  it("disables a depot when its roof or fixture is lost and restores it with the building", () => {
    const state = new BrickIntegrity(BASE_BRICKS, getBaseBrickAdjacency());
    for (const station of BASE_STATIONS) {
      const active = () => baseStationStanding(station, (index) => state.isIntact(index));
      expect(active()).toBe(true);
      state.detach(station.roof);
      expect(active()).toBe(false);
      state.restore([]);
      state.detach(station.fixture);
      expect(active()).toBe(false);
      state.restore([]);
      expect(active()).toBe(true);
    }
  });
});
