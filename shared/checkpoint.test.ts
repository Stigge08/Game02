import { describe, expect, it } from "vitest";
import { ARENA_BOXES, boxBounds, type Aabb } from "./arena.js";
import {
  CHECKPOINT_BOXES,
  CHECKPOINT_BRICKS,
  CHECKPOINT_STRUCTURES,
  CHECKPOINT_POINT,
  CHECKPOINT_ROUTES,
  CHECKPOINT_RULES,
  CHECKPOINT_SIZE,
  CHECKPOINT_SPAWNS,
  CheckpointRound,
  type CheckpointActor,
} from "./checkpoint.js";
import { BrickIntegrity, brickBounds } from "./fracture.js";
import { EYE_HEIGHT } from "./protocol.js";

const teams = [1, 2] as const;
const { captureSeconds, scoreIntervalSeconds, scoreLimit } = CHECKPOINT_RULES;
const actor = (team: number, overrides: Partial<CheckpointActor> = {}): CheckpointActor => ({
  x: CHECKPOINT_POINT.x, y: 0, z: CHECKPOINT_POINT.z, health: 100, downed: false, team, ...overrides,
});

describe("Checkpoint round", () => {
  it("requires uninterrupted solo control and ignores ineligible actors", () => {
    const round = new CheckpointRound();
    const first = actor(1, { x: CHECKPOINT_POINT.x + CHECKPOINT_POINT.radius });
    const second = actor(2);
    expect(round.step(captureSeconds / 2, [first])).toMatchObject({
      owner: 0, capturingTeam: 1, captureProgress: 0.5,
    });
    expect(round.step(0, [])).toMatchObject({ capturingTeam: 0, captureProgress: 0 });
    expect(round.step(captureSeconds / 2, [first])).toMatchObject({ owner: 0, captureProgress: 0.5 });
    expect(round.step(captureSeconds, new Set([second, first]))).toMatchObject({
      owner: 0, contested: true, capturingTeam: 0, captureProgress: 0, scores: { 1: 0, 2: 0 },
    });
    expect(round.step(captureSeconds, [
      first,
      actor(2, { downed: true }),
      actor(2, { health: 0 }),
      actor(2, { x: first.x + 0.1 }),
      actor(2, { y: CHECKPOINT_RULES.occupancyHeight + 0.1 }),
      actor(2, { z: NaN }),
      actor(3),
    ])).toMatchObject({ contested: false, owner: 1, capturingTeam: 0, scores: { 1: 0, 2: 0 } });
  });

  it("uses authored objective position, radius and occupancy height", () => {
    const objective = { x: 12, y: 2, z: -7, radius: 8, occupancyHeight: 3 };
    const round = new CheckpointRound(objective);
    const inside = actor(1, { x: objective.x + objective.radius, y: objective.y, z: objective.z });
    const outsideHeight = actor(2, { x: objective.x, z: objective.z, y: objective.y + objective.occupancyHeight + 0.1 });
    expect(round.step(captureSeconds / 2, [inside, outsideHeight])).toMatchObject({
      owner: 0, capturingTeam: 1, captureProgress: 0.5, contested: false,
    });
    expect(round.step(captureSeconds / 2, [inside])).toMatchObject({ owner: 1, scores: { 1: 0, 2: 0 } });
  });

  it("holds ownership through contest, pauses scoring, and discards partial score time on a flip", () => {
    const round = new CheckpointRound();
    const first = actor(1);
    const second = actor(2);
    round.step(captureSeconds + 1.5 * scoreIntervalSeconds, [first]);
    expect(round.step(5 * scoreIntervalSeconds, [first, second])).toMatchObject({
      owner: 1, contested: true, scores: { 1: 1, 2: 0 },
    });
    expect(round.step(captureSeconds / 2, [second])).toMatchObject({
      owner: 1, contested: false, capturingTeam: 2, scores: { 1: 1, 2: 0 },
    });
    expect(round.step(captureSeconds / 2, [second])).toMatchObject({
      owner: 2, capturingTeam: 0, scores: { 1: 1, 2: 0 },
    });
    expect(round.step(scoreIntervalSeconds / 2, [second])).toMatchObject({ scores: { 1: 1, 2: 0 } });
    expect(round.step(scoreIntervalSeconds / 2, [second])).toMatchObject({ scores: { 1: 1, 2: 1 } });
  });

  it("keeps ownership but pauses scoring when no standing teammate occupies the point", () => {
    const round = new CheckpointRound();
    const standing = actor(1);
    round.step(captureSeconds + scoreIntervalSeconds / 2, [standing]);
    expect(round.step(5 * scoreIntervalSeconds, [])).toMatchObject({ owner: 1, scores: { 1: 0, 2: 0 } });
    expect(round.step(5 * scoreIntervalSeconds, [actor(1, { downed: true })])).toMatchObject({
      owner: 1, scores: { 1: 0, 2: 0 },
    });
    expect(round.step(scoreIntervalSeconds / 2, [standing])).toMatchObject({ scores: { 1: 1, 2: 0 } });
  });

  it.each([[1, 2], [2, 3], [3, 4], [4, 4]])("scores with %i standing teammates at the capped rate", (count, points) => {
    const round = new CheckpointRound();
    const actors = [...Array.from({ length: count }, () => actor(1)), actor(1, { downed: true })];
    expect(round.step(captureSeconds / 2, actors)).toMatchObject({ owner: 0, captureProgress: 0.5 });
    expect(round.step(captureSeconds / 2, actors)).toMatchObject({ owner: 1, scores: { 1: 0, 2: 0 } });
    expect(round.step(2 * scoreIntervalSeconds, actors)).toMatchObject({ scores: { 1: points, 2: 0 } });
  });

  it("caps score, freezes the round, and explicitly starts fresh", () => {
    const round = new CheckpointRound();
    const fresh = round.snapshot();
    const ended = round.step(captureSeconds + (scoreLimit + 1) * scoreIntervalSeconds, [actor(2)]);
    expect(ended).toMatchObject({
      name: "Checkpoint", phase: "ended", owner: 2, winner: 2, scores: { 1: 0, 2: scoreLimit },
    });
    expect(round.step(captureSeconds, [actor(1)])).toEqual(ended);
    expect(round.restart()).toEqual(fresh);
    round.step(captureSeconds / 2, [actor(1)]);
    expect(round.reset()).toEqual(fresh);
    expect(ended.scores[2]).toBe(scoreLimit);
  });

  it("produces the same result with fractional simulation ticks or a single step", () => {
    const whole = new CheckpointRound();
    const split = new CheckpointRound();
    const actors = [actor(1)];
    const seconds = captureSeconds + 3 * scoreIntervalSeconds;
    const ticks = seconds * 60;
    for (let tick = 0; tick < ticks; tick++) split.step(1 / 60, actors);
    expect(split.snapshot()).toEqual(whole.step(seconds, actors));
  });
});

type PlanarPoint = { x: number; z: number };
function intersects(a: PlanarPoint, b: PlanarPoint, bounds: Aabb, margin = 0): boolean {
  let enter = 0;
  let exit = 1;
  for (const [axis, min, max] of [["x", bounds.minX, bounds.maxX], ["z", bounds.minZ, bounds.maxZ]] as const) {
    const delta = b[axis] - a[axis];
    if (delta === 0) {
      if (a[axis] < min - margin || a[axis] > max + margin) return false;
      continue;
    }
    const first = (min - margin - a[axis]) / delta;
    const last = (max + margin - a[axis]) / delta;
    enter = Math.max(enter, Math.min(first, last));
    exit = Math.min(exit, Math.max(first, last));
    if (enter > exit) return false;
  }
  return true;
}

describe("Checkpoint graybox", () => {
  const boxColliders = CHECKPOINT_BOXES.filter((box) => box.collidable !== false).map(boxBounds);
  const brickColliders = CHECKPOINT_BRICKS.map(brickBounds);
  const groundPathBlockers = [...boxColliders, ...brickColliders].filter((bounds) => bounds.minY < EYE_HEIGHT);

  it("has a separate 36m play area with opposing sheltered spawns and an open center", () => {
    expect(CHECKPOINT_BOXES).not.toBe(ARENA_BOXES);
    expect(CHECKPOINT_SIZE).toBe(36);
    const walls = CHECKPOINT_STRUCTURES.filter((box) => box.materialId === "material-boundary").map(boxBounds);
    expect(walls).toHaveLength(4);
    const edge = CHECKPOINT_SIZE / 2;
    expect(walls.some(({ maxX }) => maxX === -edge)).toBe(true);
    expect(walls.some(({ minX }) => minX === edge)).toBe(true);
    expect(walls.some(({ maxZ }) => maxZ === -edge)).toBe(true);
    expect(walls.some(({ minZ }) => minZ === edge)).toBe(true);
    expect(CHECKPOINT_POINT).toMatchObject({ x: 0, z: 0 });
    for (const bounds of groundPathBlockers) {
      const nearestX = Math.max(bounds.minX - CHECKPOINT_POINT.x, CHECKPOINT_POINT.x - bounds.maxX, 0);
      const nearestZ = Math.max(bounds.minZ - CHECKPOINT_POINT.z, CHECKPOINT_POINT.z - bounds.maxZ, 0);
      expect(Math.hypot(nearestX, nearestZ)).toBeGreaterThan(CHECKPOINT_POINT.radius);
    }
    expect(CHECKPOINT_SPAWNS[1]).toHaveLength(2);
    expect(CHECKPOINT_SPAWNS[2]).toEqual(CHECKPOINT_SPAWNS[1].map((spawn) => ({ ...spawn, z: -spawn.z })));
    for (const team of teams) {
      for (const spawn of CHECKPOINT_SPAWNS[team]) {
        expect(brickColliders.some((bounds) => bounds.minY > EYE_HEIGHT && intersects(spawn, spawn, bounds))).toBe(true);
        expect(groundPathBlockers.some((bounds) => intersects(spawn, spawn, bounds, 0.3))).toBe(false);
        expect(groundPathBlockers.some((bounds) =>
          bounds.minY <= EYE_HEIGHT && bounds.maxY >= EYE_HEIGHT && intersects(spawn, CHECKPOINT_POINT, bounds),
        )).toBe(true);
      }
    }
  });

  it("provides two passable flanks per team with cover before the objective", () => {
    for (const team of teams) {
      const routes = CHECKPOINT_ROUTES[team];
      expect(routes).toHaveLength(2);
      for (const [index, route] of routes.entries()) {
        expect(route[0]).toEqual(CHECKPOINT_SPAWNS[team][index]);
        expect(route.at(-1)).toMatchObject({ x: CHECKPOINT_POINT.x, z: CHECKPOINT_POINT.z });
        expect(brickColliders.some((bounds) => bounds.minY > EYE_HEIGHT &&
          intersects(route[1], route[2], bounds))).toBe(true);
        for (let i = 1; i < route.length; i++) {
          expect(groundPathBlockers.some((bounds) => intersects(route[i - 1], route[i], bounds, 0.3))).toBe(false);
        }
      }
      expect(routes[0][2].x).toBeLessThan(0);
      expect(routes[1][2].x).toBeGreaterThan(0);
    }
  });

  it("uses destructible screens, roofs and boundaries, and opens the shortcut without a static blocker", () => {
    expect(CHECKPOINT_BOXES.every((box) => box.supplyStation)).toBe(true);
    const ids = new Set(CHECKPOINT_BRICKS.map(({ componentId }) => componentId));
    expect(ids).toEqual(new Set([...CHECKPOINT_STRUCTURES.map(({ id }) => id), "checkpoint-shortcut"]));
    expect(CHECKPOINT_BRICKS.map((brick) => brick.index)).toEqual(CHECKPOINT_BRICKS.map((_, index) => index));
    const barrier = CHECKPOINT_BRICKS.filter(({ componentId }) => componentId === "checkpoint-shortcut");
    const x = barrier.reduce((sum, brick) => sum + brick.position[0], 0) / barrier.length;
    const north = { x, z: -3 };
    const south = { x, z: 3 };
    expect(groundPathBlockers.some((bounds) => intersects(north, south, bounds, 0.3))).toBe(true);
    const shortcut = new BrickIntegrity(CHECKPOINT_BRICKS);
    shortcut.applyDamages(barrier.map((brick) => ({ index: brick.index, damage: brick.maxIntegrity })));
    const remaining = [
      ...boxColliders,
      ...brickColliders.filter((_, index) => shortcut.isIntact(index)),
    ].filter((bounds) => bounds.minY < EYE_HEIGHT);
    expect(remaining.some((bounds) => intersects(north, south, bounds, 0.3))).toBe(false);
  });
});
