import { describe, expect, it } from "vitest";
import { TARGET_DEFS, TARGET_RULES, targetPosition } from "../../shared/targets.js";
import { TargetSim } from "./targetSim.js";
import { SHOT_BLOCKERS } from "../../shared/arena.js";
import { ARENA_BRICKS, brickBounds } from "../../shared/fracture.js";

const STEP = 1 / 30;
const run = (
  sim: TargetSim,
  seconds: number,
  players: Parameters<TargetSim["update"]>[1],
  onHit: (id: string, damage: number, shooter: string) => void = () => {},
) => {
  for (let t = 0; t < seconds; t += STEP) sim.update(STEP, players, onHit);
};
const player = (x: number, z: number, alive = true) => ({ id: "p", x, y: 0, z, alive });

describe("target sim", () => {
  it("stops AI projectiles at intact cover and allows them through a breach", () => {
    const sim = new TargetSim();
    sim.firing = false;
    sim.projectiles.push({
      id: "shot", shooter: "target", x: 8.5, y: 1.2, z: 3.7,
      dx: 0, dy: 0, dz: -1, remaining: 20,
    });
    const hits: string[] = [];
    sim.update(0.5, [player(8.5, 0)], (id) => hits.push(id));
    expect(hits).toEqual([]);
    expect(sim.projectiles).toHaveLength(0);
    const intact = ARENA_BRICKS.filter((brick) => !(brick.componentId === "test-wall-north" &&
      Math.abs(brick.position[0] - 8.5) < 0.6 && brick.position[1] < 2));
    const blockers = [...SHOT_BLOCKERS, ...intact.map(brickBounds)];
    sim.projectiles.push({
      id: "shot-2", shooter: "target", x: 8.5, y: 1.2, z: 3.7,
      dx: 0, dy: 0, dz: -1, remaining: 20,
    });
    sim.update(0.5, [player(8.5, 0)], (id) => hits.push(id), undefined, blockers);
    expect(hits).toEqual(["p"]);
  });

  it("moves targets along their sweep", () => {
    const sim = new TargetSim(() => 0.5);
    run(sim, 2, []);
    const expected = targetPosition(TARGET_DEFS[0], sim["time"]);
    expect(sim.targets[0]).toMatchObject(expected);
    expect(sim.targets[3].x).toBe(TARGET_DEFS[3].x);
  });

  it("damages, kills and respawns a target", () => {
    const sim = new TargetSim(() => 0.5);
    const id = TARGET_DEFS[0].id;
    expect(sim.damage(id, 75)).toEqual({ health: 25, killed: false });
    expect(sim.damage(id, 100)).toEqual({ health: 0, killed: true });
    expect(sim.damage(id, 10)).toBeUndefined();
    expect(sim.damage("nope", 10)).toBeUndefined();
    run(sim, TARGET_RULES.respawnSeconds + 0.1, []);
    expect(sim.targets[0]).toMatchObject({ alive: true, health: TARGET_RULES.health });
  });

  it("fires slow projectiles that damage a player in the open", () => {
    const sim = new TargetSim(() => 0.5);
    const hits: { id: string; damage: number }[] = [];
    run(sim, 12, [player(0, -8)], (id, damage) => hits.push({ id, damage }));
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) {
      expect(hit.id).toBe("p");
      expect(hit.damage).toBeGreaterThanOrEqual(TARGET_RULES.minDamage);
      expect(hit.damage).toBeLessThanOrEqual(TARGET_RULES.maxDamage);
    }
  });

  it("does not fire at dead players, and cover blocks shots", () => {
    const sim = new TargetSim(() => 0.5);
    run(sim, 10, [player(0, -8, false)]);
    expect(sim.projectiles).toHaveLength(0);

    const behindCover: string[] = [];
    run(sim, 25, [player(0, 5)], (id) => behindCover.push(id));
    expect(behindCover).toEqual([]);
  });

  it("removes projectiles that leave range", () => {
    const sim = new TargetSim(() => 0.5);
    run(sim, 3, [player(18, 18)]);
    run(sim, TARGET_RULES.projectileRange / TARGET_RULES.projectileSpeed + 1, []);
    expect(sim.projectiles).toHaveLength(0);
  });

  it("stops a projectile at a nearer box but not one behind the player", () => {
    const sim = new TargetSim();
    sim.firing = false;
    const hits: string[] = [];
    const impacts: number[] = [];
    const addShot = () => sim.projectiles.push({
      id: "shot", shooter: "target", x: 0, y: 1, z: 5,
      dx: 1, dy: 0, dz: 0, remaining: 20,
    });
    const players = [player(2, 5)];
    addShot();
    sim.update(0.3, players, (id) => hits.push(id), {
      cast: () => ({ index: 4, distance: 1 }),
      impact: (index) => impacts.push(index),
    });
    expect(impacts).toEqual([4]);
    expect(hits).toEqual([]);
    expect(sim.projectiles).toHaveLength(0);

    addShot();
    sim.update(0.3, players, (id) => hits.push(id), {
      cast: () => ({ index: 4, distance: 2.5 }),
      impact: (index) => impacts.push(index),
    });
    expect(impacts).toEqual([4]);
    expect(hits).toEqual(["p"]);
  });

  it("keeps the practice target in place and never lets it fire", () => {
    const sim = new TargetSim(() => 0);
    const practice = sim.targets.find((target) => !target.def.fires)!;
    expect(practice.def.id).toBe("target-practice");
    run(sim, 10, [player(practice.x, practice.z + 4)]);
    expect(practice).toMatchObject({ x: practice.def.x, z: practice.def.z });
    expect(sim.projectiles.every((projectile) => projectile.shooter !== practice.def.id)).toBe(true);
    expect(sim.projectiles.length).toBeGreaterThan(0);
  });
});
