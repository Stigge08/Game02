import { describe, expect, it } from "vitest";
import {
  BASE_AMMO_STATIONS, BASE_BOXES, BASE_BRICKS, BASE_BRICK_IDS, BASE_BUILDINGS, BASE_SPAWNS, BASE_STATIONS,
  baseBotRoute, baseShouldCollapse, baseStandingPercent, baseStationStanding, getBaseBrickAdjacency,
} from "./baseDestruction.js";
import { BrickIntegrity, brickBounds, connectedGroups } from "./fracture.js";
import { validateBuildingGeometry, validateMapBricks } from "./structureValidation.testUtils.js";
import { ARENA_BRICKS } from "./fracture.js";
import { CHECKPOINT_BRICKS } from "./checkpoint.js";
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
        .toEqual([2, 2, 2, 1, 1, 1]);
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

  it("validates every building with the same reusable geometry rules", () => {
    for (const building of BASE_BUILDINGS) {
      expect(validateBuildingGeometry(building.id, building.parts)).toEqual([]);
    }
  });

  it("validates every playable map's destructible brick data with the same rules", () => {
    expect(validateMapBricks("Training Range", ARENA_BRICKS)).toEqual([]);
    expect(validateMapBricks("Checkpoint", CHECKPOINT_BRICKS)).toEqual([]);
    expect(validateMapBricks("Base Destruction", BASE_BRICKS)).toEqual([]);
  });

  it("disables a depot when its roof or fixture is lost and restores it with the building", () => {
    const state = new BrickIntegrity(BASE_BRICKS, getBaseBrickAdjacency());
    for (const station of BASE_STATIONS) {
      const active = () => baseStationStanding(station, (index) => state.isIntact(index));
      expect(active()).toBe(true);
      state.detach(station.roof);
      expect(active()).toBe(false);
      state.restore([]);
      if (station.kind === "health") {
        state.detach(station.fixture);
        expect(active()).toBe(false);
      }
      state.restore([]);
      expect(active()).toBe(true);
    }
  });

  it("places one non-overlapping static locker inside each HQ and ammo depot", () => {
    for (const team of TEAMS) {
      expect(BASE_AMMO_STATIONS.filter((station) => station.team === team).map(({ id }) => id))
        .toEqual([`base-${team}-hq-supply`, `base-${team}-ammo-supply`]);
    }
    const bounds = BASE_BRICKS.map(brickBounds);
    for (const { position: [x, y, z], size: [w, h, d] } of BASE_BOXES) {
      expect(bounds.some(({ minX, maxX, minY, maxY, minZ, maxZ }) =>
        minX < x + w / 2 && maxX > x - w / 2 && minY < y + h / 2 && maxY > y - h / 2 &&
        minZ < z + d / 2 && maxZ > z - d / 2)).toBe(false);
    }
  });

  it("shelters the HQ locker and its L-shaped screen under the front-west roof corner", () => {
    for (const { id, parts } of BASE_BUILDINGS.filter(({ site }) => site.name === "hq")) {
      const bay = brickBounds(parts.find(({ id: partId }) => partId === `${id}-roof`)!);
      const screen = brickBounds(parts.find(({ id: partId }) => partId === `${id}-service-front-screen`)!);
      const flank = brickBounds(parts.find(({ id: partId }) => partId === `${id}-service-return-side`)!);
      const locker = brickBounds(BASE_BOXES[BASE_AMMO_STATIONS.findIndex(({ id: stationId }) => stationId === `${id}-supply`)]);
      for (const bounds of [screen, flank, locker]) {
        expect(bounds.minX).toBeGreaterThanOrEqual(bay.minX);
        expect(bounds.maxX).toBeLessThanOrEqual(bay.maxX);
        expect(bounds.minZ).toBeGreaterThanOrEqual(bay.minZ);
        expect(bounds.maxZ).toBeLessThanOrEqual(bay.maxZ);
        expect(bounds.maxY).toBeLessThan(bay.minY);
      }
      expect(screen.minX - bay.minX).toBeLessThan(0.1);
      expect(flank.minX).toBeGreaterThan(locker.maxX);
    }
  });
});
