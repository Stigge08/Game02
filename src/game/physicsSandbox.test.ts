import { describe, expect, it } from "vitest";
import { createPhysicsSandbox, PHYSICS_TIMESTEP } from "./physicsSandbox";

describe("physics sandbox", () => {
  it("drops boxes onto static arena geometry and stacks them", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -5.5, maxX: -3.5, minY: 0, maxY: 0.4, minZ: 3.5, maxZ: 5.5 },
    ]);
    try {
      for (let i = 0; i < 360; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const positions = sandbox.bodies.map((body) => body.translation());
      expect(positions[0].y).toBeCloseTo(0.9, 1);
      expect(positions[1].y).toBeCloseTo(1.9, 1);
      expect(positions[2].y).toBeCloseTo(2.9, 1);
    } finally {
      sandbox.world.free();
    }
  });

  it("advances in fixed steps regardless of frame partitioning", async () => {
    const normal = await createPhysicsSandbox([]);
    const fast = await createPhysicsSandbox([]);
    try {
      for (let i = 0; i < 60; i += 1) normal.step(1 / 60);
      for (let i = 0; i < 120; i += 1) fast.step(1 / 120);
      expect(normal.bodies[0].translation().y).toBeCloseTo(
        fast.bodies[0].translation().y,
        5,
      );
    } finally {
      normal.world.free();
      fast.world.free();
    }
  });

  it("stops a moving box at a static wall", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -3.5, maxX: -3.3, minY: 0, maxY: 4, minZ: 0, maxZ: 9 },
    ]);
    try {
      sandbox.bodies[0].setLinvel({ x: 8, y: 0, z: 0 }, true);
      for (let i = 0; i < 60; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      expect(sandbox.bodies[0].translation().x).toBeLessThan(-3.9);
    } finally {
      sandbox.world.free();
    }
  });

  it("caps catch-up work after a long frame", async () => {
    const delayed = await createPhysicsSandbox([]);
    const normal = await createPhysicsSandbox([]);
    try {
      delayed.step(1);
      for (let i = 0; i < 5; i += 1) normal.step(PHYSICS_TIMESTEP);
      expect(delayed.bodies[0].translation().y).toBeCloseTo(
        normal.bodies[0].translation().y,
        5,
      );
    } finally {
      delayed.world.free();
      normal.world.free();
    }
  });
});
