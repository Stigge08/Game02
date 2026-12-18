import { describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { BOXES } from "../../shared/physicsBoxes";
import { createFlatMapTerrain } from "../../shared/mapTerrain";
import { BARREL_RADIUS } from "../../shared/barrels";
import { PHYSICS_ASSET_TUNING as ASSET } from "../../shared/physicsAssetTuning";
import {
  createPhysicsSandbox,
  MAX_STRESS_BOXES,
  PHYSICS_TIMESTEP,
} from "./physicsSandbox";

describe("physics sandbox", () => {
  it("uses a Rapier heightfield inside its footprint and keeps the legacy floor outside it", async () => {
    const terrain = createFlatMapTerrain(
      { originX: -5, originZ: -5, width: 10, depth: 10 },
      { resolutionX: 3, resolutionZ: 3, elevation: 2 },
    );
    const sandbox = await createPhysicsSandbox([], [], { terrain });
    try {
      expect(sandbox.terrainCollider?.shape.type).toBe(RAPIER.ShapeType.HeightField);
      // Rapier counts grid cells; the provided matrix contains vertices.
      expect((sandbox.terrainCollider!.shape as RAPIER.Heightfield).nrows).toBe(2);
      expect((sandbox.terrainCollider!.shape as RAPIER.Heightfield).ncols).toBe(2);
      expect(sandbox.groundColliders).toHaveLength(4);

      // Rapier refreshes its broad-phase scene-query data during a simulation step.
      sandbox.step(PHYSICS_TIMESTEP);
      const terrainRay = new RAPIER.Ray({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 });
      const terrainHit = sandbox.world.castRayAndGetNormal(terrainRay, 10, false);
      expect(terrainHit).not.toBeNull();
      expect(terrainHit!.timeOfImpact).toBeCloseTo(3, 2);

      // A ray wholly below the terrain surface must not find the old Y=0 floor.
      const belowTerrainRay = new RAPIER.Ray({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 });
      expect(sandbox.world.castRay(belowTerrainRay, 2, false)).toBeNull();

      // The original floor remains available outside the terrain footprint.
      const outsideRay = new RAPIER.Ray({ x: 10, y: 1, z: 0 }, { x: 0, y: -1, z: 0 });
      const outsideHit = sandbox.world.castRayAndGetNormal(outsideRay, 2, false);
      expect(outsideHit).not.toBeNull();
      expect(outsideHit!.timeOfImpact).toBeCloseTo(1, 2);
    } finally {
      sandbox.world.free();
    }
  });

  it("preserves the original single flat floor for maps without authored terrain", async () => {
    const sandbox = await createPhysicsSandbox([], []);
    try {
      expect(sandbox.terrainCollider).toBeUndefined();
      expect(sandbox.groundColliders).toHaveLength(1);
      sandbox.step(PHYSICS_TIMESTEP);
      const ray = new RAPIER.Ray({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 });
      expect(sandbox.world.castRay(ray, 2, false)?.timeOfImpact).toBeCloseTo(1, 2);
    } finally {
      sandbox.world.free();
    }
  });


  it("replaces terrain cleanly when switching between runtime maps", async () => {
    const first = createFlatMapTerrain(
      { originX: -5, originZ: -5, width: 10, depth: 10 },
      { resolutionX: 3, resolutionZ: 3, elevation: 2 },
    );
    const second = createFlatMapTerrain(
      { originX: 5, originZ: 5, width: 6, depth: 6 },
      { resolutionX: 3, resolutionZ: 3, elevation: 4 },
    );
    const sandbox = await createPhysicsSandbox([], []);
    try {
      sandbox.setTerrain(first);
      const oldCollider = sandbox.terrainCollider!;
      sandbox.setTerrain(second);
      expect(oldCollider.isValid()).toBe(false);
      expect(sandbox.terrainCollider).not.toBe(oldCollider);
      expect(sandbox.groundColliders).toHaveLength(4);

      sandbox.step(PHYSICS_TIMESTEP);
      const oldAreaRay = new RAPIER.Ray({ x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 });
      expect(sandbox.world.castRay(oldAreaRay, 2, false)).not.toBeNull();
      const newTerrainRay = new RAPIER.Ray({ x: 8, y: 6, z: 8 }, { x: 0, y: -1, z: 0 });
      expect(sandbox.world.castRayAndGetNormal(newTerrainRay, 4, false)?.timeOfImpact).toBeCloseTo(2, 2);

      sandbox.setTerrain();
      sandbox.step(PHYSICS_TIMESTEP);
      expect(sandbox.terrainCollider).toBeUndefined();
      expect(sandbox.groundColliders).toHaveLength(1);
      expect(sandbox.world.castRay(oldAreaRay, 2, false)?.timeOfImpact).toBeCloseTo(1, 2);
    } finally {
      sandbox.world.free();
    }
  });

  it("uses central barrel tuning for developer-spawned wooden and explosive barrels", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      expect(sandbox.addStressBox({ x: 0, y: 1, z: 0 }, "barrel", "wooden")).toBe(true);
      const wooden = sandbox.bodies.at(-1)!;
      expect(wooden.mass()).toBeCloseTo(ASSET.barrels.mass);
      expect(wooden.collider(0).friction()).toBeCloseTo(ASSET.barrels.friction);
      expect(wooden.collider(0).restitution()).toBeCloseTo(ASSET.barrels.restitution);

      expect(sandbox.addStressBox({ x: 2, y: 1, z: 0 }, "barrel", "explosive")).toBe(true);
      const explosive = sandbox.bodies.at(-1)!;
      expect(explosive.mass()).toBeCloseTo(ASSET.barrels.mass);
      expect(explosive.collider(0).friction()).toBeCloseTo(ASSET.barrels.friction);
      expect(explosive.collider(0).restitution()).toBeCloseTo(ASSET.barrels.restitution);
    } finally {
      sandbox.world.free();
    }
  });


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

  it("places three small, light and movable boxes on the building roof", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -15.5, maxX: -8.5, minY: 2.59, maxY: 2.81, minZ: -13.25, maxZ: -4.75 },
    ]);
    try {
      for (let i = 0; i < 120; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const roofBoxes = sandbox.bodies.slice(4, 7);
      expect(roofBoxes).toHaveLength(3);
      expect(sandbox.boxIds.slice(4, 7)).toEqual([
        "physics-roof-left", "physics-roof-middle", "physics-roof-right",
      ]);
      for (const [index, body] of roofBoxes.entries()) {
        expect(body.mass()).toBeCloseTo(0.1);
        const halfExtents = body.collider(0).halfExtents();
        if (!halfExtents) throw new Error("Roof box collider is not a cuboid");
        expect(halfExtents.x).toBeCloseTo(0.25);
        expect(halfExtents.y).toBeCloseTo(0.25);
        expect(halfExtents.z).toBeCloseTo(0.25);
        expect(sandbox.boxSizes[index + 4]).toBeCloseTo(halfExtents.x * 2);
        expect(body.translation().y).toBeCloseTo(3.06, 2);
        expect(body.translation().x).toBeGreaterThan(-15.25);
        expect(body.translation().x).toBeLessThan(-8.75);
        expect(body.translation().z).toBeGreaterThan(-13);
        expect(body.translation().z).toBeLessThan(-5);
        if (index > 0) {
          expect(body.translation().x - roofBoxes[index - 1].translation().x).toBeGreaterThan(0.5);
        }
      }
      const box = roofBoxes[1];
      const initialX = box.translation().x;
      box.applyImpulse({ x: 0.1, y: 0, z: 0 }, true);
      for (let i = 0; i < 30; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      expect(box.translation().x).toBeGreaterThan(initialX + 0.02);
    } finally {
      sandbox.world.free();
    }
  });

  it("balances four small boxes on the gate beam", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -2.55, maxX: 2.55, minY: 1.375, maxY: 1.725, minZ: 6.975, maxZ: 7.425 },
    ]);
    try {
      for (let i = 0; i < 180; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const gateBoxes = sandbox.bodies.slice(7, 11);
      expect(gateBoxes).toHaveLength(4);
      expect(sandbox.boxIds.slice(7, 11)).toEqual([1, 2, 3, 4].map((n) => `physics-gate-box-${n}`));
      for (const body of gateBoxes) {
        expect(body.mass()).toBeCloseTo(0.1);
        expect(body.translation().y).toBeCloseTo(1.975, 1);
      }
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

  it("adds, caps and clears stress boxes and reports step timing", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const base = sandbox.baseBoxCount;
      for (let i = 0; i < MAX_STRESS_BOXES; i += 1) {
        expect(sandbox.addStressBox({ x: 0, y: 5 + i * 0.01, z: 0 })).toBe(true);
      }
      expect(sandbox.addStressBox({ x: 0, y: 5, z: 0 })).toBe(false);
      expect(sandbox.bodies).toHaveLength(base + MAX_STRESS_BOXES);
      expect(sandbox.boxIds).toHaveLength(sandbox.bodies.length);
      expect(new Set(sandbox.boxIds).size).toBe(sandbox.boxIds.length);
      sandbox.step(PHYSICS_TIMESTEP);
      const stats = sandbox.takeStepStats();
      expect(stats.steps).toBe(1);
      expect(stats.maxMs).toBeGreaterThan(0);
      expect(sandbox.takeStepStats().steps).toBe(0);
      expect(sandbox.removeStressBoxes()).toBe(MAX_STRESS_BOXES);
      expect(sandbox.bodies).toHaveLength(base);
      expect(sandbox.boxSizes).toHaveLength(base);
      expect(sandbox.world.bodies.len()).toBe(base);
    } finally {
      sandbox.world.free();
    }
  });

  it("creates an explosive box with the same cuboid physics as a standard box", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const base = sandbox.baseBoxCount;
      expect(sandbox.addStressBox({ x: -5, y: 20, z: 0 })).toBe(true);
      expect(sandbox.addStressBox({ x: 5, y: 20, z: 0 }, "box", "explosive")).toBe(true);
      const standard = sandbox.bodies[base];
      const explosive = sandbox.bodies[base + 1];
      expect(sandbox.boxKinds[base + 1]).toBe("box");
      expect(sandbox.boxBarrels[base + 1]).toBeUndefined();
      expect(sandbox.boxExplosives[base + 1]).toBe(true);
      expect(sandbox.boxMaterials[base + 1]).toBe("material-barrel-explosive");
      expect(explosive.collider(0).shape.type).toBe(RAPIER.ShapeType.Cuboid);
      expect(explosive.mass()).toBeCloseTo(standard.mass());
      expect(explosive.collider(0).friction()).toBeCloseTo(standard.collider(0).friction());
      expect(explosive.collider(0).restitution()).toBeCloseTo(standard.collider(0).restitution());
      const linear = { x: 4, y: 2, z: -3 };
      const angular = { x: 2, y: -1, z: 3 };
      standard.setLinvel(linear, true);
      explosive.setLinvel(linear, true);
      standard.setAngvel(angular, true);
      explosive.setAngvel(angular, true);
      for (let i = 0; i < 30; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      for (const axis of ["x", "y", "z"] as const) {
        expect(explosive.linvel()[axis]).toBeCloseTo(standard.linvel()[axis], 5);
        expect(explosive.angvel()[axis]).toBeCloseTo(standard.angvel()[axis], 5);
      }
      sandbox.removeStressBoxes();
      expect(sandbox.boxExplosives).toHaveLength(base);
    } finally {
      sandbox.world.free();
    }
  });

  it("spawns physics props and moves, disables, and removes static placement colliders", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const base = sandbox.baseBoxCount;
      expect(sandbox.addStressBox({ x: 0, y: 1, z: 0 }, "barrel")).toBe(true);
      expect(sandbox.boxKinds[base]).toBe("barrel");
      expect(sandbox.boxBarrels[base]).toBe("wooden");
      expect(sandbox.bodies[base].collider(0).shape.type).toBe(RAPIER.ShapeType.Cylinder);
      expect(sandbox.addStressBox({ x: 2, y: 1, z: 0 }, "barrel", "explosive")).toBe(true);
      expect(sandbox.boxBarrels[base + 1]).toBe("explosive");
      expect(sandbox.boxMaterials[base + 1]).toBe("material-barrel-explosive");
      expect(sandbox.bodies[base + 1].collider(0).shape.type).toBe(RAPIER.ShapeType.Cylinder);

      const collider = sandbox.addStaticBoxCollider(
        { x: 10, y: 8, z: -16 },
        { x: 2, y: 2, z: 2 },
      );
      const ray = new RAPIER.Ray({ x: 7, y: 8, z: -16 }, { x: 1, y: 0, z: 0 });
      sandbox.step(PHYSICS_TIMESTEP);
      expect(sandbox.world.castRay(ray, 5, true)?.collider.handle).toBe(collider.handle);
      collider.setTranslation({ x: 14, y: 8, z: -16 });
      sandbox.step(PHYSICS_TIMESTEP);
      expect(sandbox.world.castRay(ray, 5, true)).toBeNull();
      sandbox.setColliderEnabled(collider, false);
      expect(sandbox.isColliderEnabled(collider.handle)).toBe(false);
      sandbox.setColliderEnabled(collider, true);
      expect(sandbox.isColliderEnabled(collider.handle)).toBe(true);
      collider.setTranslation({ x: 10, y: 8, z: -16 });
      sandbox.removeStaticBoxCollider(collider);
      sandbox.step(PHYSICS_TIMESTEP);
      expect(sandbox.world.castRay(ray, 5, true)).toBeNull();
      sandbox.removeStressBoxes();
      expect(sandbox.boxKinds).toHaveLength(base);
      expect(sandbox.boxBarrels).toHaveLength(base);
    } finally {
      sandbox.world.free();
    }
  });

  it("gives light roof and gate boxes bouncier, slipperier materials than the heavy stack", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const material = (index: number) => sandbox.bodies[index].collider(0);
      expect(material(0).friction()).toBeGreaterThan(material(4).friction());
      expect(material(4).restitution()).toBeGreaterThan(material(0).restitution());
      expect(material(7).restitution()).toBe(material(4).restitution());
    } finally {
      sandbox.world.free();
    }
  });

  it("bounces a high-restitution box higher than a low-restitution one", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const peak = async (index: number, x: number) => {
        const body = sandbox.bodies[index];
        body.setTranslation({ x, y: 4, z: -10 }, true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        let landed = false;
        let top = 0;
        for (let i = 0; i < 240; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP);
          const y = body.translation().y;
          if (!landed && body.linvel().y > 0.5) landed = true;
          if (landed) top = Math.max(top, y);
        }
        return top;
      };
      const stack = await peak(0, -10);
      const small = await peak(4, 10);
      expect(small).toBeGreaterThan(stack);
    } finally {
      sandbox.world.free();
    }
  });

  it("keeps a dropped pile of stress boxes on the ground and settles it", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      for (let i = 0; i < 100; i += 1) {
        sandbox.addStressBox({ x: ((i % 5) - 2) * 0.7, y: 3 + Math.floor(i / 25) * 0.8, z: (Math.floor((i % 25) / 5) - 2) * 0.7 });
      }
      for (let i = 0; i < 600; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      for (const body of sandbox.bodies.slice(sandbox.baseBoxCount)) {
        expect(body.translation().y).toBeGreaterThan(0.2);
        expect(Math.hypot(body.linvel().x, body.linvel().y, body.linvel().z)).toBeLessThan(0.5);
      }
    } finally {
      sandbox.world.free();
    }
  });
  it("gives barrels the same undamped rigid-body response as physics boxes", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const boxIndex = sandbox.boxKinds.findIndex((kind) => kind === "box");
      const barrelIndex = sandbox.boxKinds.findIndex((kind) => kind === "barrel");
      const box = sandbox.bodies[boxIndex];
      const barrel = sandbox.bodies[barrelIndex];
      box.setTranslation({ x: -5, y: 20, z: 0 }, true);
      barrel.setTranslation({ x: 5, y: 20, z: 0 }, true);
      const linearVelocity = { x: 4, y: 2, z: -3 };
      // Compare damping around the cylinder's symmetry axis. A cube and cylinder have
      // different inertia tensors, so arbitrary multi-axis spin is not expected to match.
      const angularVelocity = { x: 0, y: 2, z: 0 };
      box.setLinvel(linearVelocity, true);
      barrel.setLinvel(linearVelocity, true);
      box.setAngvel(angularVelocity, true);
      barrel.setAngvel(angularVelocity, true);

      for (let i = 0; i < 30; i += 1) sandbox.step(PHYSICS_TIMESTEP);

      const boxLinear = box.linvel();
      const barrelLinear = barrel.linvel();
      const boxAngular = box.angvel();
      const barrelAngular = barrel.angvel();
      expect(barrelLinear.x).toBeCloseTo(boxLinear.x, 5);
      expect(barrelLinear.y).toBeCloseTo(boxLinear.y, 5);
      expect(barrelLinear.z).toBeCloseTo(boxLinear.z, 5);
      // The cylinder and cuboid have different inertia tensors. Verify that neither
      // loses spin to damping instead of requiring numerically identical angular velocity.
      expect(boxAngular.x).toBeCloseTo(0, 4);
      expect(boxAngular.y).toBeCloseTo(2, 4);
      expect(boxAngular.z).toBeCloseTo(0, 4);
      expect(barrelAngular.x).toBeCloseTo(0, 4);
      expect(barrelAngular.y).toBeCloseTo(2, 4);
      expect(barrelAngular.z).toBeCloseTo(0, 4);
    } finally {
      sandbox.world.free();
    }
  });

  it("builds barrels as upright cylinders that stand still and roll on their side", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const barrels = BOXES.flatMap((box, index) => box.barrel ? [index] : []);
      expect(barrels.length).toBeGreaterThan(0);
      for (const index of barrels) {
        expect(sandbox.bodies[index].collider(0).shape.type).toBe(RAPIER.ShapeType.Cylinder);
      }
      const [standing, rolling] = barrels.map((index) => sandbox.bodies[index]);
      const start = { ...standing.translation() };
      // Lay the second barrel on its side (axis along x) and push it sideways along z.
      rolling.setTranslation({ x: 0, y: BARREL_RADIUS + 0.01, z: 12 }, true);
      rolling.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true);
      rolling.setLinvel({ x: 0, y: 0, z: 3 }, true);
      for (let i = 0; i < 60; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const standingNow = standing.translation();
      expect(Math.hypot(standingNow.x - start.x, standingNow.z - start.z)).toBeLessThan(0.01);
      expect(rolling.translation().z).toBeGreaterThan(13);
      expect(rolling.translation().y).toBeCloseTo(BARREL_RADIUS, 1);
      // Rolling, not sliding: it spins about its own axis at roughly v / r.
      expect(Math.abs(rolling.angvel().x)).toBeGreaterThan(2);
    } finally {
      sandbox.world.free();
    }
  });

  it("adds scaled runtime barrels as kinematic cylinder mirrors and removes them cleanly", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const index = sandbox.addRuntimeBarrel(
        "runtime-map-barrel:test",
        { x: 2, y: 1, z: 3 },
        "wooden",
        BARREL_RADIUS * 1.5,
        ASSET.barrels.height * 2,
      );
      const body = sandbox.bodies[index];
      expect(sandbox.boxIds[index]).toBe("runtime-map-barrel:test");
      expect(body.isKinematic()).toBe(true);
      expect(body.collider(0).shape.type).toBe(RAPIER.ShapeType.Cylinder);
      expect(body.translation()).toMatchObject({ x: 2, y: 1, z: 3 });
      body.setNextKinematicTranslation({ x: 4, y: 1, z: 3 });
      sandbox.step(PHYSICS_TIMESTEP);
      expect(body.translation().x).toBeCloseTo(4);
      sandbox.setBoxEnabled(index, false);
      sandbox.removeRuntimeBox(index);
      expect(sandbox.boxIds).not.toContain("runtime-map-barrel:test");
      expect(sandbox.bodies).not.toContain(body);
      expect(sandbox.boxIds).toHaveLength(sandbox.baseBoxCount);
    } finally {
      sandbox.world.free();
    }
  });

  it("removes a disabled box from simulation and scene queries", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const index = BOXES.findIndex((box) => box.barrel === "explosive");
      const body = sandbox.bodies[index];
      const { x, y, z } = body.translation();
      const ray = new RAPIER.Ray({ x: x - 3, y, z }, { x: 1, y: 0, z: 0 });
      sandbox.step(PHYSICS_TIMESTEP);
      expect(sandbox.world.castRay(ray, 3.3, true)?.collider.handle).toBe(body.collider(0).handle);
      sandbox.setBoxEnabled(index, false);
      expect(sandbox.isColliderEnabled(body.collider(0).handle)).toBe(false);
      sandbox.step(PHYSICS_TIMESTEP);
      expect(sandbox.world.castRay(ray, 3.3, true)).toBeNull();
      expect(body.translation().y).toBeCloseTo(y);
      sandbox.setBoxEnabled(index, true);
      expect(sandbox.isColliderEnabled(body.collider(0).handle)).toBe(true);
    } finally {
      sandbox.world.free();
    }
  });
});
