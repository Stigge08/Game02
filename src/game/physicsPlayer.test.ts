import { describe, expect, it } from "vitest";
import { PhysicsPlayer } from "./physicsPlayer";
import { createPhysicsSandbox, PHYSICS_TIMESTEP } from "./physicsSandbox";
import { ARENA_COLLIDERS, BRICK_COLLIDERS, RANGE_RESUPPLY_STATIONS } from "../../shared/arena";
import { SUPPLY_STATION_SIZE } from "../../shared/ammoCrate";
import { ARENA_BRICKS, brickColliderBounds } from "../../shared/fracture";
import { BASE_BRICKS, BASE_BUILDINGS, BASE_HQ_STAIRS, useHqStairAssist } from "../../shared/baseDestruction";

const STRUCTURED = [...ARENA_COLLIDERS, ...BRICK_COLLIDERS];

describe("physics player", () => {
  it("can climb the Base Destruction HQ steps through both upper stories and onto the roof", async () => {
    const sandbox = await createPhysicsSandbox(BASE_BRICKS.map(brickColliderBounds), []);
    try {
      const { foot, landing } = BASE_HQ_STAIRS[1];
      let feet = { ...foot };
      const character = new PhysicsPlayer(sandbox.world, feet, 0.34, 1.72, undefined,
        (position) => useHqStairAssist(position, () => true));
      let velocity = 0;
      let peak = 0;
      const advance = (x: number, z: number) => {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          velocity -= 21 * PHYSICS_TIMESTEP;
          const result = character.move({ x, y: velocity * PHYSICS_TIMESTEP, z }, 1.72);
          if (result.grounded || result.hitCeiling) velocity = 0;
          feet = result.feet;
          peak = Math.max(peak, feet.y);
        });
      };
      advance(0, 0);
      const moveTo = (x: number, z: number) => {
        const clamp = (remaining: number) => Math.min(0.08, Math.max(-0.08, remaining));
        for (let tick = 0; tick < 60; tick++) advance(clamp(x - feet.x), clamp(z - feet.z));
      };
      const hq = BASE_BUILDINGS.find(({ id }) => id === "base-1-hq")!;
      moveTo(landing.x, landing.z);
      expect(feet.y).toBeCloseTo(landing.y, 1);
      moveTo(1.5, landing.z);
      expect(feet.x).toBeLessThan(1.7);
      const front = hq.parts.find(({ id }) => id === `${hq.id}-1-stairs-4`)!.position[2];
      const approach = hq.parts.find(({ id }) => id === `${hq.id}-1-stairs-0`)!.position[2] + 0.1;
      for (let floor = 1; floor < hq.site.stories; floor++) {
        const side = floor % 2 === 0 ? 1 : -1;
        moveTo(side * 1.6, front);
        moveTo(side * 2.15, approach);
        for (let step = 0; step < 5; step++) {
          peak = feet.y;
          velocity = 7.3;
          if (step > 0) for (let tick = 0; tick < 10; tick++) advance(0, 0);
          const tread = hq.parts.find(({ id }) => id === `${hq.id}-${floor}-stairs-${step}`)!;
          moveTo(side * 3.15, step === 0 && floor > 0 ? approach : tread.position[2]);
          expect(feet.y, `floor ${floor}, step ${step}, peak ${peak}, feet ${JSON.stringify(feet)}`)
            .toBeCloseTo(tread.position[1] + tread.size[1] / 2, 1);
          if (step === 0 && floor > 0) moveTo(side * 3.15, tread.position[2]);
        }
        moveTo(side * 1.5, front);
        expect(Math.abs(feet.x)).toBeLessThan(1.7);
        expect(feet.y).toBeCloseTo((floor + 1) * 2.5, 1);
      }
    } finally { sandbox.world.free(); }
  });

  it("does not walk up the HQ flight after its stair bricks are broken", async () => {
    const sandbox = await createPhysicsSandbox(BASE_BRICKS.map(brickColliderBounds), []);
    try {
      const { foot, brickIds } = BASE_HQ_STAIRS[1];
      const broken = new Set(brickIds.filter((index) => BASE_BRICKS[index].componentId.endsWith("-stairs-3")));
      for (const index of broken) sandbox.setStaticColliderEnabled(index, false);
      const character = new PhysicsPlayer(sandbox.world, foot, 0.34, 1.72,
        (handle) => sandbox.isColliderEnabled(handle), (feet) => useHqStairAssist(feet, (index) => !broken.has(index)));
      let feet = foot;
      for (let step = 0; step < 100; step++) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.02, z: 0.08 }, 1.72).feet;
        });
      }
      expect(feet.y).toBeLessThan(0.1);
    } finally { sandbox.world.free(); }
  });

  it("stops movement at the solid ammunition locker rather than inside it", async () => {
    const sandbox = await createPhysicsSandbox(STRUCTURED, []);
    try {
      const station = RANGE_RESUPPLY_STATIONS[0];
      const start: { x: number; y: number; z: number } = { x: station.x, y: 0, z: station.z + 1.4 };
      const radius = 0.34;
      const character = new PhysicsPlayer(sandbox.world, start, radius, 1.72);
      let feet = start;
      for (let step = 0; step < 30; step++) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.08 }, 1.72).feet;
        });
      }
      const nearFace = station.z + SUPPLY_STATION_SIZE[2] / 2 + radius;
      expect(feet.z).toBeGreaterThanOrEqual(nearFace);
      expect(feet.z).toBeLessThan(nearFace + 0.03);
    } finally { sandbox.world.free(); }
  });

  it.each([false, true])("moves continuously from a cold ground-level spawn (session teleport: %s)", async (teleport) => {
    const sandbox = await createPhysicsSandbox(STRUCTURED);
    sandbox.setNetworked(true);
    try {
      const spawn = { x: 0, y: 0, z: 0 };
      const character = new PhysicsPlayer(sandbox.world, teleport ? { ...spawn, z: 11 } : spawn, 0.34, 1.72,
        (handle) => sandbox.isColliderEnabled(handle));
      if (teleport) character.teleport(spawn);
      let previous = spawn;
      let velocity = 0;
      for (let step = 0; step < 60; step++) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          velocity -= 21 * PHYSICS_TIMESTEP;
          const result = character.move({ x: 0, y: velocity * PHYSICS_TIMESTEP, z: -0.08 }, 1.72);
          expect(previous.z - result.feet.z, `step ${step}`).toBeGreaterThan(0.06);
          if (result.grounded || result.hitCeiling) velocity = 0;
          previous = result.feet;
        });
      }
    } finally { sandbox.world.free(); }
  });

  it("allows passage through a player-sized brick breach while intact bricks block movement", async () => {
    const sandbox = await createPhysicsSandbox(STRUCTURED);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 8.5, y: 0.01, z: 4.8 }, 0.34, 1.72,
        (handle) => sandbox.isColliderEnabled(handle));
      sandbox.step(PHYSICS_TIMESTEP);
      let feet = { x: 8.5, y: 0.01, z: 4.8 };
      for (let i = 0; i < 120; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.05 }, 1.72).feet;
        });
      }
      expect(feet.z).toBeGreaterThan(1.53);
      expect(feet.z).toBeLessThan(1.65);
      // Knock out a 3-brick-wide, 4-brick-tall hole in the middle of the north wall.
      const breach = ARENA_BRICKS.filter((brick) => brick.componentId === "test-wall-north" &&
        Math.abs(brick.position[0] - 8.5) < 0.6 && brick.position[1] < 2);
      for (const brick of breach) sandbox.setStaticColliderEnabled(ARENA_COLLIDERS.length + brick.index, false);
      feet = character.move({ x: 0, y: -0.01, z: -0.2 }, 1.72).feet;
      expect(feet.z).toBeLessThan(1.4);
      sandbox.step(PHYSICS_TIMESTEP);
      for (let i = 0; i < 30; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.05 }, 1.72).feet;
        });
      }
      expect(feet.z).toBeLessThan(0.7);
    } finally {
      sandbox.world.free();
    }
  });

  it("stops a jumping player at the test structure's roof", async () => {
    const sandbox = await createPhysicsSandbox(STRUCTURED);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 8.5, y: 0.01, z: 2.5 }, 0.34, 1.72);
      sandbox.step(PHYSICS_TIMESTEP);
      let hitCeiling = false;
      let height = 0;
      for (let i = 0; i < 15; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          const result = character.move({ x: 0, y: 0.08, z: 0 }, 1.72);
          hitCeiling ||= result.hitCeiling;
          height = result.feet.y;
        });
      }
      expect(hitCeiling).toBe(true);
      expect(height).toBeGreaterThan(0.6);
      expect(height).toBeLessThan(0.7);
    } finally {
      sandbox.world.free();
    }
  });

  it("pushes a dynamic box without walking through it", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      for (let i = 0; i < 180; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const character = new PhysicsPlayer(
        sandbox.world,
        { x: -4.5, y: 0.01, z: 7 },
        0.34,
        1.72,
      );
      sandbox.step(PHYSICS_TIMESTEP);
      let feet = { x: -4.5, y: 0.01, z: 7 };
      for (let i = 0; i < 120; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.05 }, 1.72).feet;
        });
      }
      const box = sandbox.bodies[0].translation();
      expect(box.z).toBeLessThan(3.5);
      expect(feet.z - box.z).toBeGreaterThan(0.7);
    } finally {
      sandbox.world.free();
    }
  });

  it("does not push a box or player through a static wall", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -10, maxX: 0, minY: 0, maxY: 5, minZ: 2.5, maxZ: 3 },
    ]);
    try {
      for (let i = 0; i < 180; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const character = new PhysicsPlayer(
        sandbox.world,
        { x: -4.5, y: 0.01, z: 7 },
        0.34,
        1.72,
      );
      sandbox.step(PHYSICS_TIMESTEP);
      let feet = { x: -4.5, y: 0.01, z: 7 };
      for (let i = 0; i < 180; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.06 }, 1.72).feet;
        });
      }
      const box = sandbox.bodies[0].translation();
      expect(box.z).toBeGreaterThan(3.4);
      expect(feet.z - box.z).toBeGreaterThan(0.7);
    } finally {
      sandbox.world.free();
    }
  });

  it("prevents standing under a low gate and allows it after leaving", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -2.55, maxX: 2.55, minY: 1.375, maxY: 1.725, minZ: 6.975, maxZ: 7.425 },
    ]);
    try {
      const character = new PhysicsPlayer(
        sandbox.world,
        { x: 0, y: 0.01, z: 8.5 },
        0.34,
        1.08,
      );
      sandbox.step(PHYSICS_TIMESTEP);
      let feet = { x: 0, y: 0.01, z: 8.5 };
      for (let i = 0; i < 40; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.035 }, 1.08).feet;
        });

      }
      expect(feet.z).toBeCloseTo(7.1, 1);
      expect(character.canStand(1.72)).toBe(false);
      for (let i = 0; i < 50; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.035 }, 1.08).feet;
        });
      }
      expect(feet.z).toBeLessThan(6.6);
      expect(character.canStand(1.72)).toBe(true);
    } finally {
      sandbox.world.free();
    }
  });

  it("lands on the ground after jumping", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0.01, z: 11 }, 0.34, 1.72);
      sandbox.step(PHYSICS_TIMESTEP);
      let velocity = 7.3;
      let feet = { x: 0, y: 0.01, z: 11 };
      let peak = 0;
      let grounded = false;
      for (let i = 0; i < 90; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          velocity -= 21 * PHYSICS_TIMESTEP;
          const result = character.move({ x: 0, y: velocity * PHYSICS_TIMESTEP, z: 0 }, 1.72);
          feet = result.feet;
          peak = Math.max(peak, feet.y);
          grounded = result.grounded;
          if (grounded || result.hitCeiling) velocity = 0;
        });
      }
      expect(peak).toBeGreaterThan(1);
      expect(grounded).toBe(true);
      expect(feet.y).toBeCloseTo(0.01, 2);
    } finally {
      sandbox.world.free();
    }
  });

  it("does not fall through the ground on the first simulation step", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0, z: 11 }, 0.34, 1.72);
      let velocity = 0;
      let feet = { x: 0, y: 0, z: 11 };
      for (let i = 0; i < 60; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          velocity -= 21 * PHYSICS_TIMESTEP;
          const result = character.move({ x: 0, y: velocity * PHYSICS_TIMESTEP, z: 0 }, 1.72);
          feet = result.feet;
          if (result.grounded) velocity = 0;
        });
      }
      expect(feet.y).toBeGreaterThan(-0.02);
    } finally {
      sandbox.world.free();
    }
  });

  it("lands on a raised box and stops upward motion at a ceiling", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -1, maxX: 1, minY: 0, maxY: 1, minZ: -1, maxZ: 1 },
      { minX: 3, maxX: 5, minY: 2, maxY: 2.4, minZ: -1, maxZ: 1 },
    ]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 1.5, z: 0 }, 0.34, 1.72);
      sandbox.step(PHYSICS_TIMESTEP);
      let feet = { x: 0, y: 1.5, z: 0 };
      let grounded = false;
      for (let i = 0; i < 60; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          const result = character.move({ x: 0, y: -0.05, z: 0 }, 1.72);
          feet = result.feet;
          grounded = result.grounded;
        });
      }
      expect(grounded).toBe(true);
      expect(feet.y).toBeCloseTo(1.01, 2);

      character.teleport({ x: 4, y: 0.01, z: 0 });
      sandbox.step(PHYSICS_TIMESTEP);
      let hitCeiling = false;
      for (let i = 0; i < 12; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          const result = character.move({ x: 0, y: 0.08, z: 0 }, 1.72);
          feet = result.feet;
          hitCeiling ||= result.hitCeiling;
        });
      }
      expect(hitCeiling).toBe(true);
      expect(feet.y).toBeLessThan(0.3);
    } finally {
      sandbox.world.free();
    }
  });

  it("keeps a standing player out of a wall", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: 5, maxZ: 6 },
    ]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0.01, z: 8 }, 0.34, 1.72);
      sandbox.step(PHYSICS_TIMESTEP);
      let feet = { x: 0, y: 0.01, z: 8 };
      for (let i = 0; i < 90; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0, y: -0.01, z: -0.1 }, 1.72).feet;
        });

      }
      expect(feet.z).toBeGreaterThan(6.3);
    } finally {
      sandbox.world.free();
    }
  });

  it("checks moving boxes before allowing the player to stand", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      sandbox.bodies[0].setTranslation({ x: 0, y: 1.65, z: 0 }, true);
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0, z: 0 }, 0.34, 1.08);
      sandbox.step(PHYSICS_TIMESTEP);
      expect(character.canStand(1.72)).toBe(false);
      sandbox.bodies[0].setTranslation({ x: 2, y: 1.65, z: 0 }, true);
      sandbox.step(PHYSICS_TIMESTEP);
      expect(character.canStand(1.72)).toBe(true);
    } finally {
      sandbox.world.free();
    }
  });

  it("finds a clear respawn point when the preferred point is blocked", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -0.5, maxX: 0.5, minY: 0, maxY: 2, minZ: 10.5, maxZ: 11.5 },
    ]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 5, y: 0, z: 11 }, 0.34, 1.72);
      sandbox.step(PHYSICS_TIMESTEP);
      const spawn = character.findSpawn({ x: 0, y: 0, z: 11 }, 1.72);
      expect(spawn).toEqual({ x: 1.25, y: 0, z: 11 });
    } finally {
      sandbox.world.free();
    }
  });

  it("reports when every candidate respawn point is blocked", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -5, maxX: 5, minY: 0, maxY: 2, minZ: 6, maxZ: 16 },
    ]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 7, y: 0, z: 11 }, 0.34, 1.72);
      sandbox.step(PHYSICS_TIMESTEP);
      expect(character.findSpawn({ x: 0, y: 0, z: 11 }, 1.72)).toBeUndefined();
    } finally {
      sandbox.world.free();
    }
  });
});
