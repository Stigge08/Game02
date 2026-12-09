import { describe, expect, it } from "vitest";
import { createPhysicsSandbox } from "./physicsSandbox.js";
import { DEBRIS_LIFETIME, MAX_GAMEPLAY_DEBRIS, PhysicsDebris } from "./physicsDebris.js";
import { PhysicsPlayer } from "./physicsPlayer.js";
import { PhysicsCombat } from "./physicsCombat.js";
import { TEST_STRUCTURE } from "../../shared/structures.js";

describe("physical debris", () => {
  it("falls, expires and releases its collider", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const debris = new PhysicsDebris(sandbox.world);
      const component = TEST_STRUCTURE.components.find((item) => item.id === "test-roof")!;
      expect(debris.spawn(component)).toBe(true);
      const body = debris.body(component.id)!;
      const handle = body.collider(0).handle;
      expect(debris.idForCollider(handle)).toBe(component.id);
      for (let i = 0; i < 60; i += 1) sandbox.step(1 / 60);
      expect(body.translation().y).toBeLessThan(component.position[1] - 0.5);
      expect(debris.step(DEBRIS_LIFETIME - 0.01)).toEqual([]);
      expect(debris.step(0.02)).toEqual([component.id]);
      expect(debris.body(component.id)).toBeUndefined();
      expect(debris.idForCollider(handle)).toBeUndefined();
    } finally {
      sandbox.world.free();
    }
  });

  it("enforces the body limit and permits reuse after cleanup", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const debris = new PhysicsDebris(sandbox.world);
      const base = TEST_STRUCTURE.components[0];
      for (let i = 0; i < MAX_GAMEPLAY_DEBRIS; i += 1) {
        expect(debris.spawn({ ...base, id: `debris-${i}` })).toBe(true);
      }
      expect(debris.spawn({ ...base, id: "overflow" })).toBe(false);
      debris.remove("debris-0");
      expect(debris.spawn({ ...base, id: "overflow" })).toBe(true);
      expect(debris.size).toBe(MAX_GAMEPLAY_DEBRIS);
    } finally {
      sandbox.world.free();
    }
  });

  it("can resume a server snapshot locally with its remaining lifetime", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const debris = new PhysicsDebris(sandbox.world);
      const component = TEST_STRUCTURE.components.find((item) => item.id === "test-roof")!;
      const snapshot = { id: component.id, x: 0, y: 3, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, remaining: 2 };
      debris.spawn(component, true);
      debris.snap(snapshot);
      debris.follow(snapshot);
      debris.setLocal(component.id);
      for (let i = 0; i < 30; i += 1) sandbox.step(1 / 60);
      expect(debris.body(component.id)!.translation().y).toBeLessThan(2.5);
      expect(debris.step(2)).toEqual([component.id]);
    } finally {
      sandbox.world.free();
    }
  });

  it("blocks local movement, bullets and blast queries until removed", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const debris = new PhysicsDebris(sandbox.world);
      const component = { ...TEST_STRUCTURE.components[0], position: [0, 1.2, 0] as [number, number, number] };
      debris.spawn(component);
      const body = debris.body(component.id)!;
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      const player = new PhysicsPlayer(sandbox.world, { x: -1, y: 0, z: 0 }, 0.34, 1.72);
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      sandbox.step(1 / 60);
      const origin = { x: -1, y: 1.2, z: 0 };
      const point = { x: 1, y: 1.2, z: 0 };
      expect(combat.blastStrength(origin, point)).toBe(0);
      expect(player.move({ x: 2, y: 0, z: 0 }, 1.72).feet.x).toBeLessThan(0);
      combat.launch("bullet", origin, { x: 1, y: 0, z: 0 }, 75);
      for (let i = 0; i < 10; i += 1) {
        sandbox.step(1 / 60, undefined, () => combat.afterStep(1 / 60), combat.events, combat.hooks);
      }
      expect(combat.projectiles.size).toBe(0);
      expect(body.linvel().x).toBeGreaterThan(0);
      debris.remove(component.id);
      sandbox.step(1 / 60);
      expect(combat.blastStrength(origin, point)).toBeGreaterThan(0);
    } finally {
      sandbox.world.free();
    }
  });
});
