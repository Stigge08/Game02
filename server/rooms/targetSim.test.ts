import { describe, expect, it } from "vitest";
import { TARGET_DEFS, TARGET_RULES, TARGET_WEAPON_RULES, targetPosition } from "../../shared/targets.js";
import { TargetSim } from "./targetSim.js";
import { SHOT_BLOCKERS } from "../../shared/arena.js";
import { ARENA_BRICKS, brickBounds } from "../../shared/fracture.js";

const STEP = 1 / 30;
const run = (
  sim: TargetSim,
  seconds: number,
  players: Parameters<TargetSim["update"]>[1],
  onHit: (id: string, damage: number, shooter: string) => void = () => {},
  onExplosion: (position: { x: number; y: number; z: number }, owner: string) => void = () => {},
) => {
  for (let t = 0; t < seconds; t += STEP) {
    sim.update(STEP, players, onHit, undefined, undefined, onExplosion);
  }
};
const player = (x: number, z: number, alive = true, downed = false) => ({ id: "p", x, y: 0, z, alive, downed });

describe("target sim", () => {
  it("stops AI projectiles at intact cover and allows them through a breach", () => {
    const sim = new TargetSim();
    sim.firing = false;
    sim.projectiles.push({
      id: "shot", shooter: "target", kind: "bullet", damage: 10, speed: 10, radius: 0.16, boxImpulse: 1.5, x: 8.5, y: 1.2, z: 3.7,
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
      id: "shot-2", shooter: "target", kind: "bullet", damage: 10, speed: 10, radius: 0.16, boxImpulse: 1.5, x: 8.5, y: 1.2, z: 3.7,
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

  it("keeps the practice dummy alive at full health while still registering contact", () => {
    const sim = new TargetSim(() => 0.5);
    const target = sim.targets.find(({ def }) => def.id === "target-practice")!;
    for (let hit = 0; hit < 3; hit++) {
      expect(sim.damage(target.def.id, TARGET_RULES.health * 2))
        .toMatchObject({ health: TARGET_RULES.health, killed: false, invincible: true });
    }
    expect(target).toMatchObject({ alive: true, health: TARGET_RULES.health, respawnTimer: 0 });
  });

  it("fires impact grenades at players in the open", () => {
    let initialized = 0;
    const sim = new TargetSim(() => initialized++ < TARGET_DEFS.length - 1 ? 0.99 : 0.5);
    const explosions: string[] = [];
    run(sim, 12, [player(0, -8)], () => {}, (_position, owner) => explosions.push(owner));
    expect(explosions.length).toBeGreaterThan(0);
    expect(explosions.every((owner) => TARGET_DEFS.some((target) => target.id === owner))).toBe(true);
  });

  it("does not target downed players", () => {
    const sim = new TargetSim(() => 0.5);
    run(sim, 10, [player(0, -8, true, true)]);
    expect(sim.projectiles).toHaveLength(0);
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
    run(sim, TARGET_RULES.projectileRange / TARGET_WEAPON_RULES[2].projectileSpeed + 1, []);
    expect(sim.projectiles).toHaveLength(0);
  });

  it("keeps in-flight shot ownership stable when another target is removed", () => {
    const sim = new TargetSim();
    const shooter = sim.targets[2];
    sim.firing = false;
    sim.projectiles.push({
      id: "shot", shooter: shooter.def.id, kind: "bullet", damage: 15, speed: 100, radius: 0.045,
      boxImpulse: 1.5, x: 12, y: 1.2, z: 12, dx: 1, dy: 0, dz: 0, remaining: 20,
    });
    sim.targets.splice(1, 1);
    const hits: string[] = [];
    sim.update(0.1, [player(14, 12)], (_id, _damage, owner) => hits.push(owner), undefined, []);
    expect(hits).toEqual([shooter.def.id]);
    expect(sim.projectiles).toHaveLength(0);
  });

  it("stops a projectile at a nearer box but not one behind the player", () => {
    const sim = new TargetSim();
    sim.firing = false;
    const hits: string[] = [];
    const impacts: number[] = [];
    const addShot = () => sim.projectiles.push({
      id: "shot", shooter: "target", kind: "bullet", damage: 10, speed: 10, radius: 0.16, boxImpulse: 1.5, x: 0, y: 1, z: 5,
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

  it("randomizes a player weapon for each bot and keeps the practice launcher", () => {
    const rolls = [0, 0.4, 0.8, 0];
    const sim = new TargetSim(() => rolls.shift() ?? 0.5);
    expect(sim.targets.filter((target) => target.def.fires).map((target) => target.weaponSlot))
      .toEqual([0, 1, 2, 0]);
    expect(sim.targets.find((target) => !target.def.fires)?.weaponSlot).toBe(2);
  });

  it("uses each bot's randomized player-weapon projectile stats and fire interval", () => {
    const rolls = [0, 0.4, 0.8, 0];
    const sim = new TargetSim(() => rolls.shift() ?? 0.5);
    for (const target of sim.targets) {
      sim.projectiles.length = 0;
      sim["fire"](target, [player(target.x, target.z + 8)]);
      const rule = TARGET_WEAPON_RULES[target.weaponSlot];
      expect(sim.projectiles[0]).toMatchObject({
        shooter: target.def.id,
        kind: rule.kind,
        damage: rule.damage,
        speed: rule.projectileSpeed,
        radius: rule.projectileRadius,
        boxImpulse: rule.boxImpulse,
      });
      if (!target.def.fires) continue;
      target.fireCooldown = 0;
      sim.firing = true;
      sim.update(1 / 60, [player(target.x, target.z + 8)], () => {});
      expect(target.fireCooldown).toBeCloseTo(rule.fireInterval, 5);
    }
  });

  it("rerolls a bot weapon on respawn", () => {
    let roll = 0;
    const sim = new TargetSim(() => roll);
    const target = sim.targets[0];
    expect(target.weaponSlot).toBe(0);
    sim.damage(target.def.id, TARGET_RULES.health);
    roll = 0.99;
    run(sim, TARGET_RULES.respawnSeconds + 0.1, []);
    expect(target.weaponSlot).toBe(2);
  });

  it("detonates target launcher rounds on impact without direct bullet damage", () => {
    const sim = new TargetSim();
    sim.firing = false;
    const explosions: { x: number; y: number; z: number; owner: string }[] = [];
    sim.projectiles.push({
      id: "launcher",
      shooter: "target-right",
      kind: "impactGrenade",
      x: 0, y: 1, z: 4,
      dx: 1, dy: 0, dz: 0,
      damage: 0, speed: 25, radius: 0.16, boxImpulse: 0, remaining: 20,
    });
    const hits: string[] = [];
    sim.update(0.1, [player(2, 4)], (id) => hits.push(id), undefined, [], (position, owner) =>
      explosions.push({ ...position, owner }));

    expect(hits).toEqual([]);
    expect(explosions).toHaveLength(1);
    expect(explosions[0]).toMatchObject({ owner: "target-right" });
    expect(explosions[0].x).toBeGreaterThan(1.4);
    expect(sim.projectiles).toHaveLength(0);
  });
});
