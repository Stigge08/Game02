// @vitest-environment node
import { describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import type { RuntimeMapDefinition } from "../../shared/runtimeMap.js";
import { createRuntimeMapPhysics } from "./runtimeMapPhysics.js";

const yawedWall: RuntimeMapDefinition = {
  formatVersion: 1,
  id: "runtime-wall-test",
  name: "Runtime wall test",
  mode: "training-range",
  bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
  entities: [{
    id: "wall",
    kind: "structure",
    profileId: "test-wall",
    team: 1,
    transform: { position: [0, 1, 0], rotation: [0, Math.PI / 2, 0], scale: [1, 1, 1] },
    components: [{
      id: "wall-panel",
      kind: "wall",
      position: [0, 0, 0],
      size: [4, 2, 0.2],
      materialId: "material-structure-wall",
      maxIntegrity: 100,
      anchored: false,
    }],
  }],
};

describe("runtime map server physics", () => {
  it("uses the authored terrain heightfield as authoritative ground", async () => {
    const physics = await createRuntimeMapPhysics({ ...yawedWall, entities: [], terrain: {
      originX: -10, originZ: -10, width: 20, depth: 20, resolutionX: 3, resolutionZ: 3,
      heights: [0, 0, 0, 0, 2, 0, 0, 0, 0], materialId: "grass",
    } });
    try {
      expect(physics.boxes.sandbox.terrainCollider).toBeDefined();
      expect(physics.boxes.sandbox.groundColliders).toHaveLength(4);
      // The broad-phase scene-query index is refreshed by the first physics step.
      physics.boxes.step(1 / 60, () => {});
      const hit = physics.boxes.sandbox.world.castRay(new RAPIER.Ray({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }), 10, true);
      expect(hit).not.toBeNull();
      expect(hit!.timeOfImpact).toBeCloseTo(3, 1);
    } finally { physics.dispose(); }
  });
  it("blocks rays with authored supply collision and removes only the attached locker on collapse", async () => {
    const physics = await createRuntimeMapPhysics({
      ...yawedWall,
      entities: [
        ...yawedWall.entities,
        { id: "attached", kind: "supply", supplyType: "ammo", variant: "standard", visualAsset: "supply-locker",
          attachmentParentId: "wall", transform: { position: [3, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } },
        { id: "standalone", kind: "supply", supplyType: "medical", variant: "standard",
          transform: { position: [-3, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } },
      ],
    });
    try {
      const { world } = physics.boxes.sandbox;
      const hit = (x: number, y: number) => {
        world.step();
        return world.castRay(new RAPIER.Ray({ x, y, z: -2 }, { x: 0, y: 0, z: 1 }), 4, true);
      };
      expect(hit(3, 0.7)).not.toBeNull();
      expect(hit(-3, 0.1)).not.toBeNull();
      expect(physics.refreshSupplyBlockers()).toHaveLength(2);
      physics.detachTeam(1);
      expect(hit(3, 0.7)).toBeNull();
      expect(hit(-3, 0.1)).not.toBeNull();
      expect(physics.refreshSupplyBlockers()).toHaveLength(1);
      physics.reset();
      expect(hit(3, 0.7)).not.toBeNull();
    } finally { physics.dispose(); }
  });

  it("adds the disabled training barrel pool only when requested", async () => {
    const physics = await createRuntimeMapPhysics({
      formatVersion: 1,
      id: "training-props-test",
      name: "Training props test",
      mode: "training-range",
      bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      entities: [{ id: "spawn", kind: "spawn-point", spawn: {
        id: "spawn", position: { x: 0, y: 0, z: 0 }, assignment: "inherit",
      } }],
    }, [], true);
    try {
      const index = physics.boxes.indexOf("training-barrel-explosive-0");
      expect(index).toBeGreaterThanOrEqual(0);
      expect(physics.boxes.snapshot(index).active).toBe(false);
    } finally {
      physics.dispose();
    }
  });

  it("installs yaw-oriented structural bricks as authoritative Rapier colliders", async () => {
    const physics = await createRuntimeMapPhysics(yawedWall);
    try {
      expect(physics.world.bricks.length).toBeGreaterThan(0);
      expect(physics.shotBlockers).toHaveLength(physics.world.brickColliders.length);
      const brick = physics.world.bricks.reduce((best, candidate) =>
        Math.hypot(...candidate.position.map((value, axis) => value - [0, 1, 0][axis])) <
        Math.hypot(...best.position.map((value, axis) => value - [0, 1, 0][axis])) ? candidate : best);
      const collider = physics.boxes.sandbox.staticColliders[brick.index];
      expect(physics.boxes.brickIndexForCollider(collider.handle)).toBe(brick.index);
      // Rapier refreshes its scene-query broad phase during a world step; the
      // colliders have just been created and no gameplay tick has run yet.
      physics.boxes.sandbox.world.step();
      const hit = physics.boxes.sandbox.world.castRay(
        new RAPIER.Ray({ x: 3, y: brick.position[1], z: brick.position[2] }, { x: -1, y: 0, z: 0 }), 6, true,
      );
      expect(hit).not.toBeNull();
      expect(hit!.collider.handle).toBe(collider.handle);
      expect(physics.boxes.brickBlastExposed({ x: 3, y: brick.position[1], z: brick.position[2] }, brick.index, { x: brick.position[0], y: brick.position[1], z: brick.position[2] })).toBe(true);
    } finally {
      physics.dispose();
    }
  });

  it("simulates authored barrels and restores moved and detonated barrels on reset", async () => {
    const physics = await createRuntimeMapPhysics({
      formatVersion: 1,
      id: "runtime-barrel-test",
      name: "Runtime barrel test",
      mode: "training-range",
      bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      entities: [{
        id: "wood-barrel",
        kind: "asset",
        assetId: "barrel-wooden",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        rotationConstraint: "free",
      }, {
        id: "explosive-barrel",
        kind: "asset",
        assetId: "barrel-explosive",
        transform: { position: [3, 0.25, 0], rotation: [0, 0, 0], scale: [1, 1.5, 1] },
        rotationConstraint: "free",
      }],
    }, [], true);
    try {
      expect(physics.world.barrels).toHaveLength(2);
      expect(physics.staticBlockers).toHaveLength(0);
      expect(physics.shotBlockers).toHaveLength(0);
      const index = physics.boxes.indexOf("runtime-map-barrel:wood-barrel");
      expect(index).toBeGreaterThanOrEqual(0);
      const body = physics.boxes.sandbox.bodies[index];
      const start = physics.boxes.snapshot(index);
      const explosiveIndex = physics.boxes.indexOf("runtime-map-barrel:explosive-barrel");
      expect(explosiveIndex).toBeGreaterThanOrEqual(0);
      const explosiveStart = physics.boxes.snapshot(explosiveIndex);
      expect(physics.boxes.sandbox.bodies[explosiveIndex].isDynamic()).toBe(true);
      expect(body.isDynamic()).toBe(true);
      expect(body.collider(0).shape.type).toBe(RAPIER.ShapeType.Cylinder);
      physics.boxes.sandbox.world.step();
      const hit = physics.boxes.sandbox.world.castRay(
        new RAPIER.Ray({ x: -2, y: 0.25, z: 0 }, { x: 1, y: 0, z: 0 }), 4, true,
      );
      expect(hit?.collider.handle).toBe(body.collider(0).handle);
      expect(hit!.timeOfImpact).toBeCloseTo(1.6, 1);
      physics.boxes.applyShotImpulse(index, { x: 1, y: 0, z: 0 }, 5, "test-player");
      for (let step = 0; step < 12; step += 1) physics.boxes.step(1 / 60, () => {});
      expect(physics.boxes.snapshot(index).x).toBeGreaterThan(0.1);
      const explosions: { owner: string }[] = [];
      physics.boxes.damageBox(explosiveIndex, 225, "test-player");
      physics.boxes.step(1 / 60, () => {}, (explosion) => explosions.push(explosion));
      expect(physics.boxes.snapshot(explosiveIndex).active).toBe(false);
      expect(explosions).toHaveLength(1);
      expect(explosions[0].owner).toBe("test-player");

      body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true);
      body.setAngvel({ x: 2, y: 0, z: 0 }, true);
      physics.reset();

      expect(physics.boxes.snapshot(index)).toEqual(start);
      expect(body.linvel()).toMatchObject({ x: 0, y: 0, z: 0 });
      expect(body.angvel()).toMatchObject({ x: 0, y: 0, z: 0 });
      expect(physics.boxes.snapshot(explosiveIndex)).toEqual(explosiveStart);
      expect(physics.boxes.snapshot(physics.boxes.indexOf("training-barrel-explosive-0")).active).toBe(false);
      physics.boxes.damageBox(explosiveIndex, 225, "next-round-player");
      physics.boxes.step(1 / 60, () => {}, (explosion) => explosions.push(explosion));
      expect(explosions.map(({ owner }) => owner)).toEqual(["test-player", "next-round-player"]);
    } finally {
      physics.dispose();
    }
  });

  it("provides solid ground across imported map bounds beyond the default sandbox floor", async () => {
    const physics = await createRuntimeMapPhysics({
      ...yawedWall,
      bounds: { minX: -30, maxX: 30, minZ: -25, maxZ: 25 },
    });
    try {
      physics.boxes.sandbox.world.step();
      const hit = physics.boxes.sandbox.world.castRay(
        new RAPIER.Ray({ x: 25, y: 2, z: 0 }, { x: 0, y: -1, z: 0 }), 4, true,
      );
      expect(hit).not.toBeNull();
      expect(hit!.timeOfImpact).toBeCloseTo(2);
      // The ground is physical support, not an extra structural/shot blocker.
      expect(physics.shotBlockers).toHaveLength(physics.world.brickColliders.length);
    } finally {
      physics.dispose();
    }
  });

  it("removes a destroyed runtime brick from Rapier collision and blast exposure", async () => {
    const physics = await createRuntimeMapPhysics(yawedWall);
    try {
      const brick = physics.world.bricks.reduce((best, candidate) =>
        Math.hypot(...candidate.position.map((value, axis) => value - [0, 1, 0][axis])) <
        Math.hypot(...best.position.map((value, axis) => value - [0, 1, 0][axis])) ? candidate : best);
      const origin = { x: 3, y: brick.position[1], z: brick.position[2] };
      expect(physics.boxes.brickBlastExposed(origin, brick.index, { x: brick.position[0], y: brick.position[1], z: brick.position[2] })).toBe(true);
      physics.boxes.setBrickIntact(brick.index, false);
      expect(physics.boxes.isBrickIntact(brick.index)).toBe(false);
      const hit = physics.boxes.sandbox.world.castRay(new RAPIER.Ray(origin, { x: -1, y: 0, z: 0 }), 6, true);
      expect(hit).toBeNull();
    } finally {
      physics.dispose();
    }
  });

  it("applies authoritative structural damage and aggregates loss by team", async () => {
    const physics = await createRuntimeMapPhysics(yawedWall);
    try {
      const brick = physics.world.bricks.reduce((best, candidate) =>
        Math.hypot(...candidate.position.map((value, axis) => value - [0, 1, 0][axis])) <
        Math.hypot(...best.position.map((value, axis) => value - [0, 1, 0][axis])) ? candidate : best);
      const before = physics.teamRemaining(1);
      const changes = physics.applyDamage([{ index: brick.index, damage: brick.maxIntegrity }]);
      expect(changes.some(({ index, value }) => index === brick.index && value <= 0)).toBe(true);
      expect(physics.boxes.isBrickIntact(brick.index)).toBe(false);
      expect(physics.teamRemaining(1)).toBeLessThan(before);
      expect(physics.teamRemaining(2)).toBe(0);
      physics.detachTeam(1);
      expect(physics.teamRemaining(1)).toBe(0);
      expect(physics.world.teamBrickIds[1].every((index) => !physics.boxes.isBrickIntact(index))).toBe(true);
      expect(physics.world.teamAllBrickIds[1].every((index) => !physics.boxes.isBrickIntact(index))).toBe(true);
    } finally {
      physics.dispose();
    }
  });

  it("restores pristine structural state and re-enables all team colliders", async () => {
    const physics = await createRuntimeMapPhysics(yawedWall);
    try {
      const brick = physics.world.bricks[0];
      physics.applyDamage([{ index: brick.index, damage: brick.maxIntegrity }]);
      expect(physics.teamRemaining(1)).toBeLessThan(physics.teamTotal(1));
      const changes = physics.reset();
      expect(changes.length).toBeGreaterThan(0);
      expect(physics.teamRemaining(1)).toBe(physics.teamTotal(1));
      expect(physics.boxes.isBrickIntact(brick.index)).toBe(true);
      expect(physics.boxes.sandbox.staticColliders[brick.index].isEnabled()).toBe(true);
    } finally {
      physics.dispose();
    }
  });

  it("rejects malformed runtime maps before allocating a physics world", async () => {
    await expect(createRuntimeMapPhysics({
      ...yawedWall,
      bounds: { minX: 2, maxX: 1, minZ: -1, maxZ: 1 },
    })).rejects.toThrow("Runtime map bounds are invalid.");
  });
});

it("opens a single brick on a rotated coarse wall and restores it on reset", async () => {
  const panel = yawedWall.entities[0];
  if (panel.kind !== "structure") throw new Error("Missing test wall");
  const physics = await createRuntimeMapPhysics({ ...yawedWall, entities: [{
    ...panel, transform: { ...panel.transform, position: [0, 2.5, 0] },
    components: [{ ...panel.components[0], size: [14, 5, 0.2] }],
  }] });
  try {
    const { boxes, world } = physics;
    const sim = boxes.sandbox.world;
    expect(sim.colliders.len()).toBeLessThan(world.bricks.length);
    const ids = world.regions.find(region => region.members.length === 16)!.members;
    const [a,b] = ids;
    const point = (index: number) => {
      const [x,y,z] = world.bricks[index].position;
      return { x,y,z };
    };
    const origin = { ...point(b), x: 1 };
    const direction = { x: -1, y: 0, z: 0 };
    const cast = () => sim.castRay(new RAPIER.Ray(origin, direction), 2, true);
    sim.step();
    expect(boxes.brickIndexForCollider(cast()!.collider.handle, origin, direction)).toBe(b);
    expect(boxes.brickBlastExposed(origin, b, point(b))).toBe(true);
    expect(boxes.brickBlastExposed(point(a), b, point(b))).toBe(false);
    physics.applyDamage([{ index: b, damage: 1000 }]);
    sim.step();
    expect(cast()).toBeNull();
    expect(boxes.isBrickIntact(a)).toBe(true);
    physics.reset();
    sim.step();
    expect(boxes.brickIndexForCollider(cast()!.collider.handle, origin, direction)).toBe(b);
  } finally { physics.dispose(); }
});
