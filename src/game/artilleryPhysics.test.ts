import { beforeAll, describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { ARTILLERY, ArtilleryShells, artilleryLaunch, predictArtillery } from "../../shared/artillery";
import { FieldTools } from "../../shared/fieldTools";
import { ArtilleryPhysics } from "./artilleryPhysics";

beforeAll(async () => { await RAPIER.init(); });

describe("artillery physics adapter", () => {
  it("disables carried colliders and restores them at the new placement", () => {
    const world = new RAPIER.World({ x: 0, y: -ARTILLERY.gravity, z: 0 });
    try {
      const tools = new FieldTools(), physics = new ArtilleryPhysics(world, (handle) => world.getCollider(handle)?.isEnabled() ?? false);
      tools.deploy("owner", "artillery", { x: 0, y: 0, z: 0 });
      physics.sync(new Map(tools.entries()));
      world.step();
      const origin = { x: 0, y: ARTILLERY.muzzleHeight / 2, z: 2 }, direction = { x: 0, y: 0, z: -1 };
      expect(physics.pick(origin, direction, 3)?.owner).toBe("owner");
      tools.move("owner", "owner");
      tools.moveHeld("owner", { x: 0, y: 0, z: ARTILLERY.carry.distance }, 0);
      physics.sync(new Map(tools.entries()));
      world.step();
      expect(physics.pick(origin, direction, 3)).toBeUndefined();
      expect(tools.reposition("owner", "owner", { x: 0, y: 0, z: -1 })).toBe(true);
      physics.sync(new Map(tools.entries()));
      world.step();
      expect(physics.pick(origin, direction, 4)?.owner).toBe("owner");
    } finally { world.free(); }
  });

  it("sweeps the shell radius against first cover and removes unsupported guns without stepping the world", () => {
    const world = new RAPIER.World({ x: 0, y: -ARTILLERY.gravity, z: 0 });
    try {
      const floor = world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.1, 20).setTranslation(0, -0.1, 0));
      const wall = world.createCollider(RAPIER.ColliderDesc.cuboid(2, 4, 0.1).setTranslation(0, 4, -4));
      const tools = new FieldTools(), physics = new ArtilleryPhysics(world, (handle) => world.getCollider(handle)?.isEnabled() ?? false);
      tools.deploy("owner", "artillery", { x: 0, y: 0, z: 0 });
      physics.sync(new Map(tools.entries()));
      world.step();
      expect(physics.supported("owner", tools.get("owner")!)).toBe(true);
      const launch = artilleryLaunch("owner", tools.get("owner")!, { yaw: 0, pitch: ARTILLERY.initialPitch });
      const target = predictArtillery(launch, physics.cast)!;
      expect(target.z).toBeCloseTo(-4 + 0.1 + ARTILLERY.radius);
      const shells = new ArtilleryShells(), impacts: { x: number; y: number; z: number }[] = [];
      shells.emit(launch);
      for (let time = 0; time < 1; time += ARTILLERY.stepSeconds) shells.step(ARTILLERY.stepSeconds, physics.cast, (point) => impacts.push(point));
      expect(impacts).toEqual([target]);
      floor.setEnabled(false);
      world.step();
      expect(physics.supported("owner", tools.get("owner")!)).toBe(false);
      physics.sync(new Map());
      expect(physics.collider("owner")).toBeUndefined();
      world.removeCollider(wall, false);
    } finally { world.free(); }
  });
});
