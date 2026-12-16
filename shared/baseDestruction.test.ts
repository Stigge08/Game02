import { describe, expect, it } from "vitest";
import {
  BASE_AMMO_STATIONS, BASE_BOXES, BASE_BRICKS, BASE_BRICK_IDS, BASE_BUILDINGS, BASE_SPAWNS, BASE_STATIONS,
  baseBotRoute, baseShouldCollapse, baseStandingPercent, baseStationStanding, getBaseBrickAdjacency,
} from "./baseDestruction.js";
import { BrickIntegrity, brickBounds, connectedGroups } from "./fracture.js";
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

  it("joins both gable slopes at the ridge and supports the roofs in one grounded assembly", () => {
    for (const { id } of BASE_BUILDINGS.filter(({ site }) => site.name === "outpost")) {
      const bricks = BASE_BRICKS.filter(({ componentId }) => componentId.startsWith(`${id}-`));
      const roofs = bricks.filter(({ kind }) => kind === "roof");
      const adjacency = getBaseBrickAdjacency();
      const west = roofs.filter(({ componentId }) => componentId === `${id}-main-roof`);
      const east = roofs.filter(({ componentId }) => componentId === `${id}-main-roof-east`);
      const eastIndices = new Set(east.map(({ index }) => index));
      expect(west[0].roll).toBeGreaterThan(0);
      expect(east[0].roll).toBeLessThan(0);
      expect(west.some(({ index }) => adjacency[index].some((neighbor) => eastIndices.has(neighbor)))).toBe(true);

      const groups = connectedGroups(bricks.map(({ index }) => index), adjacency);
      const assembly = groups.find((group) => group.includes(roofs[0].index))!;
      expect(assembly.some((index) => BASE_BRICKS[index].grounded)).toBe(true);
      expect(roofs.every(({ index }) => assembly.includes(index))).toBe(true);
    }
  });

  it("keeps the open bay and office entrances accessible on both sides", () => {
    const blockers = BASE_BRICKS.map(brickBounds).filter(({ minY }) => minY < 1.72);
    const clear = ([x0, z0]: readonly number[], [x1, z1]: readonly number[]) =>
      !blockers.some(({ minX, maxX, minZ, maxZ }) =>
        Math.min(x0, x1) - 0.34 < maxX && Math.max(x0, x1) + 0.34 > minX &&
        Math.min(z0, z1) - 0.34 < maxZ && Math.max(z0, z1) + 0.34 > minZ);

    for (const { id, parts } of BASE_BUILDINGS.filter(({ site }) => site.name === "hq")) {
      const part = (suffix: string) => parts.find(({ id: partId }) => partId === `${id}-${suffix}`)!;
      const [x, , entryZ] = part("office-front-door-frame").position;
      const [, , interiorZ] = part("office-roof").position;
      const frontZ = entryZ + Math.sign(entryZ - interiorZ);
      expect(clear([x - 0.03, frontZ], [x - 0.03, interiorZ])).toBe(true);
      const [, , bayFrontZ] = part("bay-post-front").position;
      const [, , bayInteriorZ] = part("roof").position;
      expect(clear([0, bayFrontZ - Math.sign(bayFrontZ) * 0.8], [0, bayInteriorZ])).toBe(true);
    }
  });

  it("joins the two-story office and service tower to the bay while supporting a separate terrace and stair", () => {
    const adjacency = getBaseBrickAdjacency();
    for (const { id, parts } of BASE_BUILDINGS.filter(({ site }) => site.name === "hq")) {
      const part = (suffix: string) => parts.find(({ id: partId }) => partId === `${id}-${suffix}`)!;
      const bay = part("roof");
      const westEdge = brickBounds(bay).minX, eastEdge = brickBounds(part("roof-short")).maxX;
      const postEdge = brickBounds(part("radar-far-post-right")).maxX;
      expect(postEdge).toBeGreaterThanOrEqual(westEdge);
      expect(postEdge - westEdge).toBeLessThan(0.1);

      const office = part("office-roof");
      expect(office.position[0]).toBeCloseTo((westEdge + eastEdge) / 2);
      expect(brickBounds(office).minY).toBeGreaterThan(brickBounds(bay).maxY);

      const hq = BASE_BRICKS.filter(({ componentId }) => componentId.startsWith(`${id}-`));
      const joins = (from: string, to: string) => hq.some(({ componentId, index }) =>
        componentId === `${id}-${from}` && adjacency[index].some((neighbor) => BASE_BRICKS[neighbor].componentId === `${id}-${to}`));
      expect(joins("radar-far-post-right", "roof")).toBe(true);
      expect(joins("office-upper-front-pier-west", "roof") && joins("office-upper-front-pier-west", "office-roof")).toBe(true);
      expect(joins("office-upper-front-pier-east", "roof-short") && joins("office-upper-front-pier-east", "office-roof")).toBe(true);
      expect(joins("office-rear-stair", "office-rear-landing") && joins("office-rear-landing", "office-upper-floor")).toBe(true);
      expect(joins("service-front-screen", "bay-post-front") && joins("service-return-side", "service-front-screen")).toBe(true);

      const mount = hq.find(({ componentId }) => componentId === `${id}-radar-mount`)!;
      expect(joins("radar-mount", "roof")).toBe(true);
      const island = connectedGroups(hq.map(({ index }) => index), adjacency).find((group) => group.includes(mount.index))!;
      expect(island.some((index) => BASE_BRICKS[index].componentId === `${id}-radar-platform`)).toBe(true);

      for (const face of ["front", "rear"]) {
        const pane = hq.filter(({ componentId }) => componentId === `${id}-office-${face}-window-pane`);
        expect(pane).toHaveLength(1);
        expect(pane[0].size).toEqual([1.68, 0.94, 0.04]);
      }
    }
  });

  it("connects the pitched roof to its frame rather than treating it as hanging scenery", () => {
    for (const team of TEAMS) {
      const hq = BASE_BRICKS.filter(({ componentId }) => componentId.startsWith(`base-${team}-hq-`));
      const roof = hq.filter(({ kind, roll }) => kind === "roof" && roll);
      const islands = connectedGroups(hq.map(({ index }) => index), getBaseBrickAdjacency());
      const roofSet = new Set(roof.map(({ index }) => index));
      expect(roof.some(({ roll }) => roll! > 0) && roof.some(({ roll }) => roll! < 0)).toBe(true);
      expect(islands.filter((island) => island.some((index) => roofSet.has(index)) &&
        !island.some((index) => BASE_BRICKS[index].grounded))).toEqual([]);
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
