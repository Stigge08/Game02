import { describe, expect, it } from "vitest";
import { PhysicsCombat } from "./physicsCombat";
import { PhysicsPlayer } from "./physicsPlayer";
import { createPhysicsSandbox, PHYSICS_TIMESTEP } from "./physicsSandbox";

describe("physics combat", () => {
  it("uses a physical bullet to push a box and removes it on impact", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {});
      const bullet = combat.launch("bullet", { x: -8, y: 1, z: 4.5 }, { x: 1, y: 0, z: 0 }, 75);
      expect(bullet).toBeDefined();
      for (let i = 0; i < 15; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(combat.projectiles.size).toBe(0);
      expect(sandbox.bodies[0].translation().x).toBeGreaterThan(-4.4);
    } finally {
      sandbox.world.free();
    }
  });

  it("does not collide with its shooter", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      new PhysicsPlayer(sandbox.world, { x: -8, y: 0, z: 0 }, 0.34, 1.72);
      const hits: number[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, (_index, damage) => hits.push(damage), () => {}, () => {}, () => {});
      combat.addTarget({ x: -4, y: 0, z: 0 });
      combat.launch("bullet", { x: -8, y: 1.2, z: 0 }, { x: 1, y: 0, z: 0 }, 75);
      for (let i = 0; i < 15; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(hits).toEqual([75]);
    } finally {
      sandbox.world.free();
    }
  });

  it("does not make the target hitboxes block the player", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {});
      combat.addTarget({ x: 0, y: 0, z: 0 });
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0.01, z: 0 }, 0.34, 1.08);
      sandbox.step(PHYSICS_TIMESTEP);
      expect(character.canStand(1.72)).toBe(true);
    } finally {
      sandbox.world.free();
    }
  });

  it("hits target colliders but not targets behind cover", async () => {
    for (const blocked of [false, true]) {
      const sandbox = await createPhysicsSandbox(blocked
        ? [{ minX: -2, maxX: -1.8, minY: 0, maxY: 3, minZ: -1, maxZ: 1 }]
        : []);
      try {
        const hits: number[] = [];
        const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, (_index, damage) => hits.push(damage), () => {}, () => {}, () => {});
        combat.addTarget({ x: 0, y: 0, z: 0 });
        combat.launch("bullet", { x: -5, y: 1.2, z: 0 }, { x: 1, y: 0, z: 0 }, 75);
        for (let i = 0; i < 10; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
        }
        expect(hits).toEqual(blocked ? [] : [75]);
        expect(combat.projectiles.size).toBe(0);
      } finally {
        sandbox.world.free();
      }
    }
  });

  it("detonates launcher rounds on impact, shields blast through walls and expires grenades", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: 0, maxX: 0.2, minY: 0, maxY: 4, minZ: -4, maxZ: 4 },
    ]);
    try {
      const explosions: { x: number; y: number; z: number }[] = [];
      const exposures: [number, number][] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, (p) => {
        explosions.push(p);
        exposures.push([
          combat.blastStrength(p, { x: -1, y: 1, z: 0 }),
          combat.blastStrength(p, { x: 1, y: 1, z: 0 }),
        ]);
      }, () => {}, () => {});
      sandbox.step(PHYSICS_TIMESTEP);
      expect(combat.blastStrength({ x: -1, y: 1, z: 0 }, { x: 1, y: 1, z: 0 })).toBe(0);
      expect(combat.blastStrength({ x: -1, y: 1, z: 0 }, { x: -2, y: 1, z: 0 })).toBeCloseTo(0.75);
      combat.launch("impactGrenade", { x: -2, y: 1, z: 0 }, { x: 1, y: 0, z: 0 });
      for (let i = 0; i < 30; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(explosions).toHaveLength(1);
      expect(explosions[0].x).toBeLessThan(0);
      expect(exposures[0][0]).toBeGreaterThan(0);
      expect(exposures[0][1]).toBe(0);
      const grenade = combat.launch("grenade", { x: -2, y: 1, z: 0 }, { x: 1, y: 0, z: 0 });
      for (let i = 0; i < 60; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(explosions).toHaveLength(1);
      expect(grenade!.body.translation().x).toBeLessThan(0);
      for (let i = 0; i < 100; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(explosions).toHaveLength(2);
      expect(combat.projectiles.size).toBe(0);
    } finally {
      sandbox.world.free();
    }
  });

  it("pushes exposed boxes when a launcher round explodes", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const affected: number[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, (index) => affected.push(index));
      combat.launch("impactGrenade", { x: -8, y: 1, z: 4.5 }, { x: 1, y: 0, z: 0 });
      for (let i = 0; i < 30; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(affected).toContain(0);
      expect(sandbox.bodies[0].translation().x).toBeGreaterThan(-4);
    } finally {
      sandbox.world.free();
    }
  });

  it("freezes projectile motion and fuses during a benchmark", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const explosions: number[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => explosions.push(1), () => {}, () => {});
      const grenade = combat.launch("grenade", { x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
      expect(grenade).toBeDefined();
      combat.setPaused(true);
      for (let i = 0; i < 180; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(grenade!.body.translation().x).toBeCloseTo(0);
      expect(explosions).toHaveLength(0);
      combat.setPaused(false);
      for (let i = 0; i < 160; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(explosions).toHaveLength(1);
    } finally {
      sandbox.world.free();
    }
  });
});
