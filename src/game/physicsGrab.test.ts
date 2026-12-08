import { describe, expect, it } from "vitest";
import { PhysicsGrab } from "./physicsGrab";
import { createPhysicsSandbox, PHYSICS_TIMESTEP } from "./physicsSandbox";

describe("physics pickup", () => {
  it("holds a dynamic box near the anchor and restores gravity on drop", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const body = sandbox.bodies[0];
      const grab = new PhysicsGrab(sandbox.bodies);
      const anchor = { x: -3, y: 2, z: 4.5 };
      grab.pickup(0);
      for (let i = 0; i < 120; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => grab.update(anchor, anchor));
      }
      expect(body.translation().x).toBeCloseTo(anchor.x, 1);
      expect(body.translation().y).toBeCloseTo(anchor.y, 1);
      expect(body.isDynamic()).toBe(true);
      expect(grab.drop()).toBe(true);
      expect(body.gravityScale()).toBe(1);
      expect(body.isCcdEnabled()).toBe(false);
      for (let i = 0; i < 60; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      expect(body.translation().y).toBeLessThan(1);
    } finally {
      sandbox.world.free();
    }
  });

  it("does not pull a held box through a wall", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -3.5, maxX: -3.3, minY: 0, maxY: 4, minZ: 0, maxZ: 9 },
    ]);
    try {
      const body = sandbox.bodies[0];
      const grab = new PhysicsGrab(sandbox.bodies);
      const anchor = { x: -2, y: 1.5, z: 4.5 };
      grab.pickup(0);
      for (let i = 0; i < 180; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => grab.update(anchor, anchor));
      }
      expect(body.translation().x).toBeLessThan(-3.9);
      expect(grab.heldIndex).toBe(0);
    } finally {
      sandbox.world.free();
    }
  });

  it("throws forward and collides with a wall", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -1.5, maxX: -1.3, minY: 0, maxY: 4, minZ: 0, maxZ: 9 },
    ]);
    try {
      const body = sandbox.bodies[0];
      const grab = new PhysicsGrab(sandbox.bodies);
      grab.pickup(0);
      expect(grab.throw({ x: 1, y: 0, z: 0 })).toBe(true);
      expect(grab.heldIndex).toBeUndefined();
      expect(body.gravityScale()).toBe(1);
      expect(body.isCcdEnabled()).toBe(true);
      expect(body.linvel().x).toBeCloseTo(10);
      for (let i = 0; i < 60; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      expect(body.translation().x).toBeGreaterThan(-4);
      expect(body.translation().x).toBeLessThan(-1.9);
    } finally {
      sandbox.world.free();
    }
  });

  it("releases a box that is too far from the player", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const grab = new PhysicsGrab(sandbox.bodies);
      grab.pickup(0);
      expect(grab.update({ x: 10, y: 1, z: 4.5 }, { x: 10, y: 1, z: 4.5 })).toBe(false);
      expect(grab.heldIndex).toBeUndefined();
      expect(sandbox.bodies[0].gravityScale()).toBe(1);
      expect(grab.drop()).toBe(false);
      expect(grab.throw({ x: 1, y: 0, z: 0 })).toBe(false);
    } finally {
      sandbox.world.free();
    }
  });
});
