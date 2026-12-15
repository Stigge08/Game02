// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { FractureDebris, MAX_FRACTURE_PIECES, chipParts } from "./fractureDebris.js";
import { DEBRIS_GROUP, PLAYER_GROUP } from "./physicsGroups.js";
import { BASE_BRICKS, BASE_CENTERS } from "../../shared/baseDestruction.js";
import { fractureComponent, type Brick } from "../../shared/fracture.js";

const column: Brick[] = fractureComponent({
  id: "column", kind: "wall", position: [0, 6, 0], size: [0.5, 2, 0.5],
  materialId: "material-structure-wall", maxIntegrity: 100, anchored: false,
});

function world(): RAPIER.World {
  const created = new RAPIER.World({ x: 0, y: -21, z: 0 });
  created.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.1, 30).setTranslation(0, -0.1, 0));
  return created;
}

describe("fracture debris", () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it("splits a brick into deterministic primitive chips that stay inside it", () => {
    const brick = column[0];
    const chips = chipParts(brick, 8);
    expect(chips).toHaveLength(8);
    expect(chipParts(brick, 8)).toEqual(chips);
    for (const { center } of chips) {
      for (let axis = 0; axis < 3; axis += 1) {
        expect(Math.abs(center[axis] - brick.position[axis])).toBeLessThan(brick.size[axis] / 2);
      }
    }
    expect(new Set(chipParts(column[1], 8).concat(chipParts(column[2], 8)).map((chip) => chip.part.shape.kind)).size).toBeGreaterThan(1);
  });

  it("launches CCD chips away from the impact in the debris collision group", () => {
    const physics = world();
    const debris = new FractureDebris(physics, column);
    expect(debris.spawnDestroyed([0], { origin: { x: 0, y: 5.1, z: -2 }, strength: 6 })).toBe(4);
    for (const piece of debris.values()) {
      expect(piece.body.isCcdEnabled()).toBe(true);
      expect(piece.body.collider(0).collisionGroups()).toBe(DEBRIS_GROUP);
      expect(piece.body.linvel().z).toBeGreaterThan(0);
    }
  });

  it("registers and clears developer structure debris without clearing arena debris", () => {
    const physics = world();
    const debris = new FractureDebris(physics, column);
    const developerBricks = debris.registerBricks(column);
    const arenaId = column[0].index;
    debris.spawnDestroyed([arenaId]);
    debris.spawnDestroyed([developerBricks[0].index]);
    expect(debris.size).toBe(8);
    debris.unregisterBricks(developerBricks.map((brick) => brick.index));
    expect(debris.size).toBe(4);
    expect([...debris.values()].every((piece) => piece.parts.every((part) => part.brick === arenaId))).toBe(true);
    const reused = debris.registerBricks(column);
    expect(reused.map((brick) => brick.index).sort()).toEqual(developerBricks.map((brick) => brick.index).sort());
    physics.free();
  });

  it("drops detached islands as one compound body and shatters them on a hard landing", () => {
    const physics = world();
    const events = new RAPIER.EventQueue(true);
    const debris = new FractureDebris(physics, column);
    debris.spawnIsland([0, 1, 2, 3]);
    expect(debris.size).toBe(1);
    expect([...debris.values()][0].body.numColliders()).toBe(4);
    for (let i = 0; i < 120 && debris.size === 1; i += 1) {
      physics.step(events);
      debris.afterStep(events, physics.timestep);
    }
    expect(debris.size).toBe(4);
  });

  it("starts a tipping island rotating toward the unsupported side rather than away from the blast", () => {
    const physics = world();
    try {
      const debris = new FractureDebris(physics, column);
      debris.spawnIsland([0, 1, 2, 3], { origin: { x: 1, y: 6, z: 0 }, strength: 8 }, { x: 1, z: 0 });
      const [piece] = debris.values();
      expect(piece.body.linvel().x).toBeGreaterThan(0);
      expect(piece.body.angvel().z).toBeLessThan(0);
    } finally { physics.free(); }
  });

  it("keeps a light section together after a gentle landing", () => {
    const physics = world();
    const events = new RAPIER.EventQueue(true);
    try {
      const bricks = column.slice(0, 2).map((brick) => ({ ...brick, position: [brick.position[0], 0.39, brick.position[2]] as Brick["position"] }));
      const debris = new FractureDebris(physics, bricks);
      debris.spawnIsland([0, 1]);
      for (let i = 0; i < 80; i++) {
        physics.step(events);
        debris.afterStep(events, physics.timestep);
      }
      const [piece] = debris.values();
      expect(debris.size).toBe(1);
      expect(piece.body.numColliders()).toBe(2);
      expect(piece.body.translation().y).toBeLessThan(0.2);
    } finally {
      events.free();
      physics.free();
    }
  });

  it("creates chips at the Base Destruction shelter and shatters its detached roof on landing", () => {
    const physics = world();
    const events = new RAPIER.EventQueue(true);
    try {
      const debris = new FractureDebris(physics, BASE_BRICKS);
      const wall = BASE_BRICKS.find((brick) => brick.componentId === "base-2-hq-0-rear-1")!;
      const roof = BASE_BRICKS.filter((brick) => brick.componentId === "base-2-hq-roof");
      expect(debris.spawnDestroyed([wall.index])).toBe(4);
      for (const piece of debris.values()) {
        expect(Math.abs(piece.body.translation().z - wall.position[2])).toBeLessThan(wall.size[2] / 2);
        expect(piece.parts[0].materialId).toBe(wall.materialId);
      }
      debris.clear();
      debris.spawnIsland(roof.map((brick) => brick.index));
      expect([...debris.values()][0].body.translation().z).toBeCloseTo(BASE_CENTERS[2].z);
      for (let i = 0; i < 120 && debris.size === 1; i += 1) {
        physics.step(events);
        debris.afterStep(events, physics.timestep);
      }
      expect(debris.size).toBe(roof.length);
    } finally {
      events.free();
      physics.free();
    }
  });

  it("does not collide with player bodies", () => {
    const physics = world();
    physics.createCollider(RAPIER.ColliderDesc.cuboid(3, 0.05, 3).setTranslation(0, 3, 0).setCollisionGroups(PLAYER_GROUP));
    const debris = new FractureDebris(physics, column);
    debris.spawnDestroyed([0]);
    for (let i = 0; i < 120; i += 1) physics.step();
    for (const piece of debris.values()) expect(piece.body.translation().y).toBeLessThan(1);
  });

  it("enforces the piece budget, lifetime and full cleanup", () => {
    const physics = world();
    const bodies = physics.bodies.len();
    const colliders = physics.colliders.len();
    const bricks = Array.from({ length: 80 }, (_, i) => fractureComponent({
      id: `b${i}`, kind: "wall", position: [(i % 10) - 5, 1 + Math.floor(i / 10), 0], size: [0.5, 0.5, 0.5],
      materialId: "material-structure-wall", maxIntegrity: 100, anchored: false,
    }, i)[0]);
    const debris = new FractureDebris(physics, bricks);
    for (let i = 0; i < 80; i += 8) debris.spawnDestroyed(bricks.slice(i, i + 8).map((brick) => brick.index));
    expect(debris.size).toBe(MAX_FRACTURE_PIECES);
    debris.step(5);
    expect(debris.size).toBe(MAX_FRACTURE_PIECES);
    debris.step(30);
    expect(debris.size).toBe(0);
    expect(physics.bodies.len()).toBe(bodies);
    expect(physics.colliders.len()).toBe(colliders);
  });
});
