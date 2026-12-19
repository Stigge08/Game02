// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BoxSim, type Explosion, type TargetImpact } from "./boxSim.js";
import { rayBoxDistance } from "./hitscan.js";
import { PlayerState } from "../../shared/gameState.js";
import { ARENA_BRICKS, brickColliderBounds } from "../../shared/fracture.js";
import { BASE_BRICKS } from "../../shared/baseDestruction.js";
import { EXPLOSIVE_BARREL } from "../../shared/barrels.js";
import { TargetSim } from "./targetSim.js";
import { BOMB_BODY, PROXIMITY_BOMB } from "../../shared/explosives.js";
import { getLauncher } from "../../shared/weapons.js";
import RAPIER from "@dimforge/rapier3d-compat";
import { rotate } from "../../src/game/characterPose.js";

const STEP = 1 / 60;
const run = (sim: BoxSim, seconds: number, onImpact: (impact: TargetImpact) => void = () => {}) => {
  for (let i = 0; i < seconds * 60; i += 1) sim.step(STEP, onImpact);
};
const position = (sim: BoxSim, id: string) => sim.sandbox.bodies[sim.indexOf(id)].translation();

describe("server box simulation", () => {
  it("keeps launch speeds while reducing drop only for equipped launcher rounds", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      const rocket = getLauncher("rocket-launcher")!, grenade = getLauncher("grenade-launcher")!;
      const height = 10;
      const direction = { x: 1, y: 0, z: 0 };
      expect(sim.launchExplosive("rocket", "impactGrenade", { x: 0, y: height, z: 2 }, direction, rocket)).toBe(true);
      expect(sim.launchExplosive("grenade", "impactGrenade", { x: 0, y: height, z: -2 }, direction, grenade)).toBe(true);
      expect(sim.launchExplosive("baseline", "impactGrenade", { x: 0, y: height, z: -5 }, direction)).toBe(true);
      run(sim, 1);
      const round = (id: string) => {
        const snapshot = sim.explosiveSnapshots().find(({ launcherId }) => launcherId === id);
        if (!snapshot) throw new Error(`Missing in-flight ${id} round`);
        return snapshot;
      };
      const firedRocket = round(rocket.id), firedGrenade = round(grenade.id);
      expect(firedRocket.x).toBeCloseTo(38, 1);
      expect(firedGrenade.x).toBeCloseTo(25, 1);
      const normalDrop = height - round("").y;
      expect(normalDrop).toBeGreaterThan(4.5);
      expect((height - firedGrenade.y) / normalDrop).toBeCloseTo(0.80, 2);
      expect((height - firedRocket.y) / normalDrop).toBeCloseTo(0.30, 2);
    } finally { sim.dispose(); }
  });

  it.each((["breach", "unarmed proximity", "armed proximity"] as const).flatMap((state) =>
    (["removed", "disabled"] as const).map((method) => ({ state, method }))))("tracks attachment rotation and $method support for $state bombs", async ({ state, method }) => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      const support = sim.sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 1, 1).setTranslation(0, 2, 0));
      sim.sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, -0.1, 0));
      const explosions: { owner: string }[] = [];
      const step = () => sim.step(STEP, () => {}, (event) => explosions.push(event));
      sim.launchExplosive("owner", state === "breach" ? "stickyBomb" : "proximityBomb", { x: -1.5, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
      for (let i = 0; i < 30 && sim.explosiveSnapshots()[0]?.lifecycle !== "placed"; i++) step();
      const stuck = sim.explosiveSnapshots()[0];
      expect(stuck.lifecycle).toBe("placed");
      const front = rotate({ x: stuck.qx, y: stuck.qy, z: stuck.qz, w: stuck.qw }, { x: 0, y: 0, z: 1 });
      expect(front.x).toBeCloseTo(-1);
      if (state === "armed proximity") for (let i = 0; i <= PROXIMITY_BOMB.armSeconds / STEP; i++) step();
      if (method === "removed") sim.sandbox.world.removeCollider(support, true);
      else support.setEnabled(false);
      step();
      if (state === "armed proximity") {
        expect(sim.explosiveSnapshots()).toHaveLength(0);
        expect(explosions).toEqual([expect.objectContaining({ owner: "owner" })]);
      } else {
        expect(sim.explosiveSnapshots()[0]).toMatchObject({ lifecycle: "in-flight", ownerId: "owner", armed: false });
        step(); step();
        expect(sim.explosiveSnapshots()[0].y).toBeLessThan(stuck.y);
        expect(explosions).toHaveLength(0);
        if (state === "breach") {
          expect(sim.detonateStickyBombs("owner", (event) => explosions.push(event))).toBe(1);
        } else {
          for (let i = 0; i < 90 && sim.explosiveSnapshots()[0]?.lifecycle !== "placed"; i++) step();
          expect(sim.explosiveSnapshots()[0]).toMatchObject({ lifecycle: "placed", ownerId: "owner", armed: false });
          for (let i = 0; i <= PROXIMITY_BOMB.armSeconds / STEP; i++) step();
          expect(sim.explosiveSnapshots()[0].armed).toBe(true);
        }
      }
    } finally { sim.dispose(); }
  });

  it.each([
    ["floor", { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }],
    ["ceiling", { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }],
    ["east wall", { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }],
    ["west wall", { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }],
    ["north wall", { x: 0, y: 0, z: 1 }, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }],
    ["south wall", { x: 0, y: 0, z: -1 }, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }],
    ["slope", { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 }, { x: Math.sin(Math.PI / 8), y: 0, z: 0, w: Math.cos(Math.PI / 8) }],
  ] as const)("attaches the bomb backing flush against a %s", async (_name, normal, rotation) => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.05, 2).setTranslation(0, 2, 0).setRotation(rotation));
      sim.launchExplosive("owner", "stickyBomb", { x: normal.x, y: 2 + normal.y, z: normal.z },
        { x: -normal.x, y: -normal.y, z: -normal.z });
      for (let i = 0; i < 60 && sim.explosiveSnapshots()[0]?.lifecycle !== "placed"; i++) sim.step(STEP, () => {});
      const bomb = sim.explosiveSnapshots()[0];
      expect(bomb.lifecycle).toBe("placed");
      const front = rotate({ x: bomb.qx, y: bomb.qy, z: bomb.qz, w: bomb.qw }, { x: 0, y: 0, z: 1 });
      expect(Math.hypot(front.x - normal.x, front.y - normal.y, front.z - normal.z)).toBeLessThan(1e-4);
      const distance = bomb.x * normal.x + (bomb.y - 2) * normal.y + bomb.z * normal.z;
      expect(distance - BOMB_BODY.backOffset).toBeCloseTo(0.05 + BOMB_BODY.surfaceGap, 3);
    } finally { sim.dispose(); }
  });

  it("follows translated and rotated support, then releases when the support body is disabled", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      const support = sim.sandbox.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 2, 0));
      sim.sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 1, 1), support);
      sim.launchExplosive("owner", "stickyBomb", { x: -1.5, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
      for (let i = 0; i < 30 && sim.explosiveSnapshots()[0]?.lifecycle !== "placed"; i++) sim.step(STEP, () => {});
      const old = sim.explosiveSnapshots()[0];
      expect(old.lifecycle).toBe("placed");
      const rotation = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
      const offset = rotate(rotation, { x: old.x, y: old.y - 2, z: old.z });
      support.setNextKinematicTranslation({ x: 2, y: 3, z: 1 });
      support.setNextKinematicRotation(rotation);
      sim.step(STEP, () => {});
      const moved = sim.explosiveSnapshots()[0];
      expect(Math.hypot(moved.x - 2 - offset.x, moved.y - 3 - offset.y, moved.z - 1 - offset.z)).toBeLessThan(1e-4);
      expect(rotate({ x: moved.qx, y: moved.qy, z: moved.qz, w: moved.qw }, { x: 0, y: 0, z: 1 }).z).toBeCloseTo(1);
      support.setEnabled(false);
      sim.step(STEP, () => {});
      expect(sim.explosiveSnapshots()[0].lifecycle).toBe("in-flight");
    } finally { sim.dispose(); }
  });

  it("detaches a carried armed bomb from its former support before that support is removed", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      const support = sim.sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 1, 1).setTranslation(0, 2, 0));
      sim.launchExplosive("owner", "proximityBomb", { x: -1.5, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
      run(sim, 0.5 + PROXIMITY_BOMB.armSeconds);
      const bomb = sim.explosiveSnapshots()[0];
      expect(bomb.armed).toBe(true);
      sim.addPlayer("carrier", { x: bomb.x - 0.5, y: 0, z: bomb.z });
      expect(sim.grabStickyBomb("carrier", bomb.id)).toBe(true);
      sim.sandbox.world.removeCollider(support, true);
      const explosions: unknown[] = [];
      sim.step(STEP, () => {}, (explosion) => explosions.push(explosion));
      expect(sim.explosiveSnapshots()).toEqual([expect.objectContaining({ id: bomb.id, holder: "carrier", armed: false, lifecycle: "held" })]);
      expect(explosions).toEqual([]);
    } finally { sim.dispose(); }
  });

  it("expires a held proximity bomb harmlessly and frees the carrier's hands", async () => {
    const sim = await BoxSim.create([], [], [], []);
    try {
      sim.addPlayer("owner", { x: 1, y: 0, z: 0 });
      sim.launchExplosive("owner", "proximityBomb", { x: 0, y: 1.4, z: 0 }, { x: 0, y: -1, z: 0 });
      run(sim, 0.5);
      const bomb = sim.explosiveSnapshots()[0];
      expect(sim.grabStickyBomb("owner", bomb.id)).toBe(true);
      const explosions: unknown[] = [];
      for (let i = 0; i <= PROXIMITY_BOMB.lifetime / STEP; i++) sim.step(STEP, () => {}, (explosion) => explosions.push(explosion));
      expect(sim.explosiveSnapshots()).toEqual([]);
      expect(sim.hasHeldObject("owner")).toBe(false);
      expect(explosions).toEqual([]);
    } finally { sim.dispose(); }
  });

  it("gives server-simulated blast-affected boxes angular velocity", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 0.5);
      const index = sim.indexOf("physics-target-box");
      const body = sim.sandbox.bodies[index];
      const center = body.translation();
      sim.applyBlastImpulse({ x: center.x - 1, y: center.y, z: center.z }, "p");
      const angular = body.angvel();
      const linear = body.linvel();
      expect(Math.hypot(angular.x, angular.y, angular.z)).toBeGreaterThan(0.01);
      expect(Math.hypot(linear.x, linear.y, linear.z)).toBeGreaterThan(0.1);
    } finally {
      sim.dispose();
    }
  });


  it("lets players grab and throw barrels through the box grab; standard barrels never explode", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 0.5);
      const index = sim.indexOf("barrel-wood-1");
      const start = position(sim, "barrel-wood-1");
      expect(sim.damageBox(index, 10_000, "p")).toBeUndefined();
      sim.addPlayer("p", { x: start.x, y: 0, z: start.z + 2 });
      sim.setPose("p", { x: start.x, y: 0, z: start.z + 2, yaw: 0, pitch: -0.3 });
      expect(sim.grab("p", "barrel-wood-1")).toBe(true);
      expect(sim.holderOf(index)).toBe("p");
      run(sim, 0.3);
      expect(sim.throwHeld("p", { x: 0, y: 0.2, z: -1 })).toBe(true);
      run(sim, 1.5);
      expect(position(sim, "barrel-wood-1").z).toBeLessThan(start.z - 2);
      expect(sim.snapshot(index).active).toBe(true);
    } finally {
      sim.dispose();
    }
  });

  it("detonates an explosive barrel after enough firearm damage and credits the shooter", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 0.5);
      const index = sim.indexOf("barrel-explosive-1");
      const explosions: { owner: string; position: { x: number; y: number; z: number } }[] = [];
      expect(sim.snapshot(index).burning).toBe(false);
      expect(sim.damageBox(index, 75, "shooter")).toBe(EXPLOSIVE_BARREL.maxHealth - 75);
      run(sim, 0.1);
      expect(sim.snapshot(index).burning).toBe(true);
      expect(explosions).toHaveLength(0);
      expect(sim.damageBox(index, EXPLOSIVE_BARREL.maxHealth - 75, "shooter")).toBe(0);
      sim.step(STEP, () => {}, (event) => explosions.push(event));
      expect(explosions[0]).toMatchObject({ owner: "shooter" });
      expect(explosions[0].position.x).toBeCloseTo(7.5, 0);
      expect(sim.snapshot(index).active).toBe(false);
      expect(sim.grab("shooter", "barrel-explosive-1")).toBe(false);
    } finally {
      sim.dispose();
    }
  });

  it("chains nearby explosive barrels and pushes nearby boxes", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 0.5);
      const ids = ["barrel-explosive-1", "barrel-explosive-2", "barrel-explosive-3"];
      const wood = position(sim, "barrel-wood-1");
      const explosions: { owner: string; impulseMultiplier: number }[] = [];
      sim.damageBox(sim.indexOf(ids[0]), 1_000, "shooter");
      const detonationSteps: number[] = [];
      for (let i = 0; i < 250; i += 1) sim.step(STEP, () => {}, (event) => {
        explosions.push(event);
        detonationSteps.push(i);
      });
      expect(explosions).toHaveLength(3);
      expect(explosions.every((event) => event.owner === "shooter")).toBe(true);
      expect(explosions.every((event) => event.impulseMultiplier === EXPLOSIVE_BARREL.blastImpulseMultiplier)).toBe(true);
      for (let i = 1; i < detonationSteps.length; i++) {
        expect((detonationSteps[i] - detonationSteps[i - 1]) * STEP).toBeGreaterThanOrEqual(EXPLOSIVE_BARREL.chainSpacingSeconds);
      }
      for (const id of ids) expect(sim.snapshot(sim.indexOf(id)).active).toBe(false);
      // The wooden barrels stand far away and are untouched.
      expect(position(sim, "barrel-wood-1").x).toBeCloseTo(wood.x);
      // A blast at a box pushes it without detonating anything else.
      const box = position(sim, "physics-target-box");
      sim.applyBlastImpulse({ x: box.x - 1, y: box.y, z: box.z }, "p");
      run(sim, 0.2);
      expect(position(sim, "physics-target-box").x).toBeGreaterThan(box.x);
    } finally {
      sim.dispose();
    }
  });

  it("preserves the stronger barrel blast push on nearby physics boxes", async () => {
    const measureTargetSpeed = async (barrelSource: boolean) => {
      const sim = await BoxSim.create();
      try {
        const sourceIndex = sim.indexOf("barrel-explosive-1");
        const targetIndex = sim.indexOf("physics-target-box");
        const source = sim.sandbox.bodies[sourceIndex];
        const target = sim.sandbox.bodies[targetIndex];
        for (let i = 0; i < sim.sandbox.bodies.length; i += 1) {
          if (i !== targetIndex && (!barrelSource || i !== sourceIndex)) {
            sim.sandbox.setBoxEnabled(i, false);
          }
        }
        source.setTranslation({ x: 0, y: 2, z: 0 }, true);
        target.setTranslation({ x: 1, y: 2, z: 0 }, true);
        sim.applyBlastImpulse({ x: 0, y: 2, z: 0 }, "shooter", barrelSource ? source : undefined);
        return target.linvel().x;
      } finally {
        sim.dispose();
      }
    };

    const normalBlastSpeed = await measureTargetSpeed(false);
    const barrelBlastSpeed = await measureTargetSpeed(true);
    expect(normalBlastSpeed).toBeGreaterThan(0);
    expect(barrelBlastSpeed).toBeCloseTo(normalBlastSpeed * EXPLOSIVE_BARREL.blastImpulseMultiplier, 4);
  });

  it("reports launcher entry once before detonation", async () => {
    const sim = await BoxSim.create();
    try {
      const events: string[] = [];
      sim.enteredWater = (from, to) => {
        if (from.y > 3 && to.y <= 3) events.push("entry");
        return events.length > 0;
      };
      expect(sim.launchExplosive("p", "impactGrenade",
        { x: 0, y: 6, z: 2 }, { x: 0, y: -1, z: 0 })).toBe(true);
      for (let i = 0; i < 90; i++) sim.step(STEP, () => {}, () => events.push("blast"));
      expect(events).toEqual(["entry", "blast"]);
    } finally {
      sim.dispose();
    }
  });

  it("blocks blasts and launcher rounds at the intact test structure", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 0.1);
      const inside = { x: 8.5, y: 1.3, z: 2 };
      expect(sim.blastStrength(inside, { x: 8.5, y: 1.3, z: 0.2 })).toBe(0);
      expect(sim.blastStrength(inside, { x: 8.5, y: 1.3, z: 3 })).toBeGreaterThan(0);
      const explosions: { position: { x: number; y: number; z: number } }[] = [];
      expect(sim.launchExplosive("p", "impactGrenade",
        { x: 8.5, y: 1.72, z: 3.7 }, { x: 0, y: 0, z: -1 })).toBe(true);
      for (let i = 0; i < 40; i += 1) sim.step(STEP, () => {}, (event) => explosions.push(event));
      expect(explosions).toHaveLength(1);
      expect(explosions[0].position.z).toBeGreaterThan(1.2);
      expect(explosions[0].position.z).toBeLessThan(1.7);
    } finally {
      sim.dispose();
    }
  });

  it("sticks and detonates all bombs owned by one player", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 0.1);
      const origin = { x: 8.5, y: 1.72, z: 3.7 };
      expect(sim.launchExplosive("owner-a", "stickyBomb", origin, { x: 0, y: 0, z: -1 })).toBe(true);
      expect(sim.launchExplosive("owner-a", "stickyBomb", { ...origin, x: 9.5 }, { x: 0, y: 0, z: -1 })).toBe(true);
      expect(sim.launchExplosive("owner-b", "stickyBomb", { ...origin, x: 7.5 }, { x: 0, y: 0, z: -1 })).toBe(true);
      run(sim, 0.6);
      expect(sim.explosiveSnapshots()).toHaveLength(3);
      const explosions: { position: { x: number; y: number; z: number }; owner: string }[] = [];
      expect(sim.detonateStickyBombs("owner-a", (event) => explosions.push(event))).toBe(2);
      expect(explosions).toHaveLength(2);
      expect(explosions.every((event) => event.owner === "owner-a")).toBe(true);
      expect(sim.explosiveSnapshots()).toHaveLength(1);
      expect(sim.removeStickyBombs("owner-b")).toBe(1);
      expect(sim.explosiveSnapshots()).toHaveLength(0);
    } finally { sim.dispose(); }
  });

  it("lets another player pick up and move a sticky bomb without taking detonation ownership", async () => {
    const sim = await BoxSim.create();
    try {
      sim.addPlayer("owner", { x: -10, y: 0, z: 12 });
      expect(sim.launchExplosive("owner", "stickyBomb",
        { x: -10, y: 1.72, z: 12 }, { x: 1, y: 0, z: 0 })).toBe(true);
      run(sim, 0.65);
      const deployed = sim.explosiveSnapshots()[0];
      expect(deployed).toBeDefined();
      expect(deployed).toMatchObject({ ownerId: "owner", lifecycle: "placed", placementMode: "surface-attached" });
      sim.addPlayer("other", { x: deployed.x - 0.5, y: 0, z: deployed.z });
      sim.setPose("other", { x: deployed.x - 0.5, y: 0, z: deployed.z, yaw: 0, pitch: 0 });
      expect(sim.grabStickyBomb("other", deployed.id)).toBe(true);
      expect(sim.grabStickyBomb("owner", deployed.id)).toBe(false);
      run(sim, 0.25);
      const held = sim.explosiveSnapshots()[0];
      expect(held.holder).toBe("other");
      expect(held.ownerId).toBe("owner");
      expect(held.lifecycle).toBe("held");
      expect(Math.abs(held.z - deployed.z)).toBeGreaterThan(0.2);
      expect(sim.detonateStickyBombs("other", () => {})).toBe(0);
      expect(sim.explosiveSnapshots()).toHaveLength(1);
      expect(sim.throwHeld("other", { x: 0, y: 0, z: -1 })).toBe(true);
      expect(sim.explosiveSnapshots()[0].holder).toBe("");
      expect(sim.explosiveSnapshots()[0].ownerId).toBe("owner");
      expect(sim.explosiveSnapshots()[0].lifecycle).toBe("in-flight");
      const explosions: { position: { x: number; y: number; z: number }; owner: string }[] = [];
      expect(sim.detonateStickyBombs("other", (event) => explosions.push(event))).toBe(0);
      expect(sim.detonateStickyBombs("owner", (event) => explosions.push(event))).toBe(1);
      expect(explosions).toHaveLength(1);
      expect(explosions[0].owner).toBe("owner");
      expect(explosions[0].position).toBeDefined();
    } finally {
      sim.dispose();
    }
  });

  it("bounces a sticky bomb off a living target instead of sticking it in mid-air", async () => {
    const sim = await BoxSim.create();
    try {
      sim.setTarget("t", 5, 14, true);
      run(sim, 0.1);
      expect(sim.launchExplosive("p", "stickyBomb", { x: 2, y: 1.3, z: 14 }, { x: 1, y: 0, z: 0 })).toBe(true);
      run(sim, 3);
      const [bomb] = sim.explosiveSnapshots();
      expect(bomb.y).toBeLessThan(0.2);
      expect(bomb.x).toBeLessThan(4.6);
    } finally {
      sim.dispose();
    }
  });

  it("arms surface proximity bombs and safely rearms after another player carries and rethrows them", async () => {
    const sim = await BoxSim.create();
    try {
      sim.addPlayer("owner", { x: -10, y: 0, z: 12 });
      sim.launchExplosive("owner", "proximityBomb", { x: -10, y: 1.72, z: 12 }, { x: 1, y: 0, z: 0 });
      const explosions: { owner: string }[] = [];
      expect(sim.detonateProximityBombs(() => true, (event) => explosions.push(event))).toBe(0);
      run(sim, 0.65);
      const deployed = sim.explosiveSnapshots()[0];
      expect(deployed).toMatchObject({ lifecycle: "placed", armed: false });
      expect(sim.detonateProximityBombs(() => true, () => {})).toBe(0);
      run(sim, PROXIMITY_BOMB.armSeconds);
      expect(sim.explosiveSnapshots()[0].armed).toBe(true);
      expect(sim.detonateStickyBombs("owner", () => {})).toBe(0);
      sim.addPlayer("other", { x: deployed.x - 0.5, y: 0, z: deployed.z });
      sim.setPose("other", { x: deployed.x - 0.5, y: 0, z: deployed.z, yaw: 0, pitch: 0 });
      expect(sim.grabStickyBomb("other", deployed.id)).toBe(true);
      run(sim, PROXIMITY_BOMB.armSeconds);
      expect(sim.explosiveSnapshots()[0]).toMatchObject({ ownerId: "owner", holder: "other", armed: false });
      expect(sim.detonateProximityBombs(() => true, () => {})).toBe(0);
      expect(sim.throwHeld("other", { x: 0, y: -1, z: 0 })).toBe(true);
      run(sim, 0.5);
      expect(sim.explosiveSnapshots()[0].armed).toBe(false);
      run(sim, PROXIMITY_BOMB.armSeconds);
      expect(sim.detonateProximityBombs(() => false, () => {})).toBe(0);
      expect(sim.detonateProximityBombs(() => true, (event) => explosions.push(event))).toBe(1);
      expect(explosions).toEqual([expect.objectContaining({ owner: "owner" })]);
      expect(sim.explosiveSnapshots()).toHaveLength(0);
    } finally { sim.dispose(); }
  });

  it("opens a breach for blasts and launcher rounds once its bricks are gone", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 0.1);
      const inside = { x: 8.5, y: 1.3, z: 2 };
      const outside = { x: 8.5, y: 1.3, z: 0.2 };
      expect(sim.blastStrength(inside, outside)).toBe(0);
      const breach = ARENA_BRICKS.filter((brick) => brick.componentId === "test-wall-north" &&
        Math.abs(brick.position[0] - 8.5) < 0.6 && brick.position[1] < 2);
      for (const brick of breach) sim.setBrickIntact(brick.index, false);
      expect(sim.isBrickIntact(breach[0].index)).toBe(false);
      expect(sim.blastStrength(inside, outside)).toBeGreaterThan(0);
      const explosions: { position: { x: number; y: number; z: number } }[] = [];
      sim.launchExplosive("p", "impactGrenade", { x: 8.5, y: 1.2, z: 3.7 }, { x: 0, y: 0, z: -1 });
      for (let i = 0; i < 80; i += 1) sim.step(STEP, () => {}, (event) => explosions.push(event));
      expect(explosions).toHaveLength(1);
      expect(explosions[0].position.z).toBeLessThan(0.8);
      for (const brick of breach) sim.setBrickIntact(brick.index, true);
      // Re-enabled colliders rejoin scene queries on the next step.
      run(sim, 0.05);
      expect(sim.blastStrength(inside, outside)).toBe(0);
      expect(() => sim.setBrickIntact(ARENA_BRICKS.length, false)).toThrow(RangeError);
    } finally {
      sim.dispose();
    }
  });

  it("opens a sub-half-metre breach in an HQ mullion without removing the neighboring cover", async () => {
    const sim = await BoxSim.create([], [], BASE_BRICKS.map(brickColliderBounds), []);
    try {
      run(sim, 0.05);
      const [brick, neighbor] = BASE_BRICKS.filter(({ componentId }) => componentId === "base-1-hq-office-front-mullion");
      expect(brick.size[0]).toBeLessThan(0.5);
      expect(brick.size[1]).toBeLessThan(0.5);
      const acrossWall = ({ position: [x, y, z] }: typeof brick) =>
        sim.blastStrength({ x, y, z: z - 0.5 }, { x, y, z: z + 0.5 });
      expect(acrossWall(brick)).toBe(0);
      expect(acrossWall(neighbor)).toBe(0);
      sim.setBrickIntact(brick.index, false);
      expect(acrossWall(brick)).toBeGreaterThan(0);
      expect(acrossWall(neighbor)).toBe(0);
    } finally {
      sim.dispose();
    }
  });

  it("keeps the authored outposts' door clear and opens the observation sightline when its pane breaks", async () => {
    const sim = await BoxSim.create([], [], BASE_BRICKS.map(brickColliderBounds), []);
    try {
      run(sim, 0.05);
      for (const team of [1, 2]) {
        const side = team === 1 ? -1 : 1;
        const frontZ = side * 3, rearZ = side * 7;
        const sightline = (x: number, y: number) =>
          sim.sandbox.world.castRay(new RAPIER.Ray({ x, y, z: frontZ }, { x: 0, y: 0, z: side }), 4, true);
        const pane = BASE_BRICKS.find(({ componentId }) => componentId === `base-${team}-outpost-observation-window-pane`)!;
        const hit = sightline(0.2, 1.4);
        expect(sim.brickIndexForCollider(hit!.collider.handle)).toBe(pane.index);
        sim.setBrickIntact(pane.index, false);
        run(sim, 0.05);
        expect(sightline(0.2, 1.4)).toBeNull();
        expect(sightline(0.2, 0.6)).not.toBeNull();
        const [brick, neighbor] = BASE_BRICKS.filter(({ componentId }) => componentId === `base-${team}-outpost-observation-west-pier`);
        const acrossPier = ({ position: [x, y] }: typeof brick) =>
          sim.sandbox.world.castRay(new RAPIER.Ray({ x, y, z: rearZ }, { x: 0, y: 0, z: -side }), 1, true);
        expect(sim.brickIndexForCollider(acrossPier(brick)!.collider.handle)).toBe(brick.index);
        sim.setBrickIntact(brick.index, false);
        run(sim, 0.05);
        expect(acrossPier(brick)).toBeNull();
        expect(sim.brickIndexForCollider(acrossPier(neighbor)!.collider.handle)).toBe(neighbor.index);
      }
    } finally { sim.dispose(); }
  });

  it("uses the same angled HQ roof panel for a hitscan and a physics ray", async () => {
    const brick = BASE_BRICKS.find(({ componentId }) => componentId === "base-1-hq-roof")!;
    const bounds = brickColliderBounds(brick);
    const sim = await BoxSim.create([], [], [bounds], []);
    try {
      run(sim, 0.05);
      const [x, y, z] = brick.position;
      const direction = { x: 0, y: -1, z: 0 };
      const distances = [bounds.minX + 0.06, x, bounds.maxX - 0.06].map((px) => {
        const origin = { x: px, y: y + 1, z };
        const expected = rayBoxDistance(origin, direction, bounds);
        const hit = sim.sandbox.world.castRay(new RAPIER.Ray(origin, direction), 2, true);
        expect(expected).toBeDefined();
        expect(hit?.timeOfImpact).toBeCloseTo(expected!, 4);
        return hit!.timeOfImpact;
      });

      expect(distances[0] - distances[2]).toBeGreaterThan(0.1);
      sim.setBrickIntact(0, false);
      run(sim, 0.05);
      const origin = { x, y: y + 1, z };
      expect(sim.sandbox.world.castRay(new RAPIER.Ray(origin, direction), 2, true)).toBeNull();
    } finally { sim.dispose(); }
  });

  it("stops a physics ray at intact glass but lets blast pass, then opens the window on breakage", async () => {
    const sim = await BoxSim.create([], [], BASE_BRICKS.map(brickColliderBounds), []);
    try {
      run(sim, 0.05);
      const pane = BASE_BRICKS.find(({ componentId }) => componentId === "base-1-hq-office-front-window-pane")!;
      const [x, y, z] = pane.position;
      const cast = (height: number) =>
        sim.sandbox.world.castRay(new RAPIER.Ray({ x, y: height, z: z + 0.55 }, { x: 0, y: 0, z: -1 }), 1.1, true);
      expect(sim.brickIndexForCollider(cast(y)!.collider.handle)).toBe(pane.index);
      expect(sim.blastStrength({ x, y, z: z + 0.55 }, { x, y, z: z - 0.55 })).toBeGreaterThan(0);
      sim.setBrickIntact(pane.index, false);
      run(sim, 0.05);
      expect(cast(y)).toBeNull();
      expect(cast(0.65)).not.toBeNull();
    } finally { sim.dispose(); }
  });

  it("uses other physical cover but not the brick itself for blast exposure", async () => {
    const sim = await BoxSim.create();
    try {
      const brick = ARENA_BRICKS.find((candidate) => candidate.componentId === "test-wall-north" &&
        Math.abs(candidate.position[0] - 8.5) < 0.14 && Math.abs(candidate.position[1] - 1.3) < 0.06)!;
      const [x, y] = brick.position;
      const origin = { x, y, z: 2.8 };
      const point = { x, y, z: 1.2 };
      run(sim, 0.1);
      expect(sim.brickBlastExposed(origin, brick.index, point)).toBe(true);
      const box = sim.sandbox.bodies[sim.indexOf("physics-stack-bottom")];
      box.setTranslation({ x: 8.5, y: 1.3, z: 2 }, true);
      run(sim, 0.05);
      expect(sim.brickBlastExposed(origin, brick.index, point)).toBe(false);
    } finally {
      sim.dispose();
    }
  });

  it("settles the boxes on the arena", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 3);
      for (let i = 0; i < sim.boxCount; i += 1) {
        const snapshot = sim.snapshot(i);
        expect(snapshot.y).toBeGreaterThan(0.2);
        expect(snapshot.holder).toBe("");
      }
    } finally {
      sim.dispose();
    }
  });

  it("lets a moving player body push a box", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.addPlayer("p", { x: -6.5, y: 0, z: 4.5 });
      const before = position(sim, "physics-stack-bottom").x;
      for (let i = 0; i < 90; i += 1) {
        sim.setPose("p", { x: -6.5 + i * 0.05, y: 0, z: 4.5, yaw: 0, pitch: 0 });
        sim.step(STEP, () => {});
      }
      expect(position(sim, "physics-stack-bottom").x).toBeGreaterThan(before + 0.2);
    } finally {
      sim.dispose();
    }
  });

  it("moves a box hit by a shot impulse and reports it", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      const origin = { x: -9.5, y: 0.5, z: 4.5 };
      const hit = sim.castBox(origin, { x: 1, y: 0, z: 0 }, 20);
      expect(sim.boxId(hit!.index)).toBe("physics-stack-bottom");
      const before = position(sim, "physics-stack-bottom").x;
      const result = sim.applyShotImpulse(hit!.index, { x: 1, y: 0, z: 0 }, 2.2, "p");
      expect(result.speedChange).toBeCloseTo(2.2);
      expect(sim.sandbox.bodies[hit!.index].linvel().x).toBeGreaterThan(1.5);
      run(sim, 0.3);
      expect(position(sim, "physics-stack-bottom").x).toBeGreaterThan(before);
      expect(sim.castBox(origin, { x: -1, y: 0, z: 0 }, 20)).toBeUndefined();
    } finally {
      sim.dispose();
    }
  });

  it("sweeps the AI projectile radius against a moving box", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      const box = sim.sandbox.bodies[sim.indexOf("physics-stack-bottom")];
      const center = box.translation();
      const origin = { x: center.x - 3, y: center.y, z: center.z + 0.6 };
      const direction = { x: 1, y: 0, z: 0 };
      expect(sim.castBox(origin, direction, 6)).toBeUndefined();
      const hit = sim.castProjectileBox(origin, direction, 6, 0.16);
      expect(hit?.index).toBe(sim.indexOf("physics-stack-bottom"));
      expect(sim.castProjectileBox(origin, direction, 1, 0.16)).toBeUndefined();
    } finally {
      sim.dispose();
    }
  });

  it("stops an AI shot at a real box before it reaches a player", async () => {
    const boxes = await BoxSim.create();
    try {
      run(boxes, 1);
      const body = boxes.sandbox.bodies[boxes.indexOf("physics-stack-bottom")];
      const center = body.translation();
      const targets = new TargetSim();
      targets.firing = false;
      targets.projectiles.push({
        id: "shot", shooter: "target", kind: "bullet", damage: 10, speed: 10, radius: 0.16, boxImpulse: 1.5, x: center.x - 3, y: center.y, z: center.z,
        dx: 1, dy: 0, dz: 0, remaining: 20,
      });
      const hits: string[] = [];
      const impacts: number[] = [];
      targets.update(0.5, [{ id: "p", x: center.x + 2, y: 0, z: center.z, alive: true }],
        (id) => hits.push(id), {
          cast: (origin, direction, distance, radius) => boxes.castProjectileBox(origin, direction, distance, radius),
          impact: (index) => impacts.push(index),
        });
      expect(impacts).toEqual([boxes.indexOf("physics-stack-bottom")]);
      expect(hits).toEqual([]);
      expect(targets.projectiles).toHaveLength(0);
    } finally {
      boxes.dispose();
    }
  });

      it("transfers repeated AI shot momentum to the barricade box rather than the player behind it", async () => {
        const sim = await BoxSim.create();
        try {
          run(sim, 1);
          const body = sim.sandbox.bodies[sim.indexOf("physics-target-box")];
          const targets = new TargetSim();
          targets.firing = false;
          const before = body.translation().z;
          const impacts: number[] = [];
          const hits: string[] = [];
          for (let shot = 0; shot < 3; shot++) {
            const center = body.translation();
            targets.projectiles.push({
              id: `shot-${shot}`, shooter: "target-center", kind: "bullet", damage: 10,
              speed: 100, radius: 0.045, boxImpulse: 1.5,
              x: center.x, y: center.y, z: center.z - 1.5, dx: 0, dy: 0, dz: 1, remaining: 20,
            });
            for (let i = 0; i < 20; i++) {
              targets.update(STEP, [{ id: "player", x: center.x, y: center.y - 0.86, z: center.z + 4, alive: true }],
                (id) => hits.push(id), {
                  cast: (origin, direction, distance, radius) => sim.castProjectileBox(origin, direction, distance, radius),
                  impact: (index, direction, impulse) => {
                    impacts.push(index);
                    sim.applyShotImpulse(index, direction, impulse, "target-center");
                  },
                }, []);
              sim.step(STEP, () => {});
            }
          }
          expect(impacts).toEqual(Array(3).fill(sim.indexOf("physics-target-box")));
          expect(hits).toEqual([]);
          expect(body.translation().z).toBeGreaterThan(before + 0.1);
        } finally { sim.dispose(); }
      });

      it("keeps target proxies and swept AI shots nonblocking while hitting a moving soldier", async () => {
        const sim = await BoxSim.create([], [], [], []);
        const control = await BoxSim.create([], [], [], []);
        try {
          for (const world of [sim, control]) {
            world.addPlayer("player", { x: 0, y: 0.01, z: 0 });
            world.setTarget("target", 1.5, 0, true);
          }
          const targets = new TargetSim();
          targets.firing = false;
          targets.projectiles.push({
            id: "shot", shooter: "target", kind: "bullet", damage: 15,
            speed: 100, radius: 0.045, boxImpulse: 1.5,
            x: 3, y: 1.2, z: 0, dx: -1, dy: 0, dz: 0, remaining: 20,
          });
          const hits: number[] = [];
          let feet = { x: 0, y: 0.01, z: 0 };
          let baseline = { ...feet };
          for (let i = 0; i < 60; i++) {
            feet = sim.moveSoldier("player", { x: 0.05, y: -0.01, z: 0 })!;
            baseline = control.moveSoldier("player", { x: 0.05, y: -0.01, z: 0 })!;
            sim.setPose("player", { ...feet, yaw: 0, pitch: 0 });
            control.setPose("player", { ...baseline, yaw: 0, pitch: 0 });
            targets.update(STEP, [{ id: "player", ...feet, alive: true }], (_id, damage) => hits.push(damage), undefined, []);
            sim.step(STEP, () => {});
            control.step(STEP, () => {});
          }
          expect(hits).toEqual([15]);
          expect(feet.x).toBeGreaterThan(2);
          expect(feet.x).toBeCloseTo(baseline.x, 3);
        } finally {
          sim.dispose();
          control.dispose();
        }
      });
  it("simulates a timed grenade and detonates an impact round on cover", async () => {
    const sim = await BoxSim.create();
    try {
      sim.addPlayer("p", { x: 0, y: 0, z: 11 });
      const explosions: Explosion[] = [];
      expect(sim.launchExplosive("p", "grenade", { x: 0, y: 1.72, z: 11 }, { x: 1, y: 0, z: 0 })).toBe(true);
      for (let i = 0; i < 120; i += 1) sim.step(STEP, () => {}, (e) => explosions.push(e));
      expect(explosions).toHaveLength(0);
      expect(sim.explosiveSnapshots()).toHaveLength(1);
      for (let i = 0; i < 40; i += 1) sim.step(STEP, () => {}, (e) => explosions.push(e));
      expect(explosions).toHaveLength(1);
      expect(explosions[0]).toMatchObject({ owner: "p", source: "grenade", impulseMultiplier: 1 });
      expect(sim.explosiveSnapshots()).toHaveLength(0);

      expect(sim.launchExplosive("p", "impactGrenade", { x: 0, y: 1, z: 11 }, { x: 0, y: 0, z: -1 })).toBe(true);
      for (let i = 0; i < 120; i += 1) sim.step(STEP, () => {}, (e) => explosions.push(e));
      expect(explosions).toHaveLength(2);
      expect(explosions[1]).toMatchObject({ owner: "p", source: "launcher", impulseMultiplier: 1 });
      expect(sim.explosiveSnapshots()).toHaveLength(0);
    } finally {
      sim.dispose();
    }
  });

  it("detonates an impact round on another player", async () => {
    const sim = await BoxSim.create();
    try {
      sim.addPlayer("a", new PlayerState());
      sim.addPlayer("b", new PlayerState());
      run(sim, 0.4);
      sim.setPose("a", { x: -10, y: 0, z: 12, yaw: 0, pitch: 0 });
      sim.setPose("b", { x: -8, y: 0, z: 12, yaw: 0, pitch: 0 });
      run(sim, 0.2);
      const explosions: { owner: string; position: { x: number; y: number; z: number } }[] = [];
      sim.launchExplosive("a", "impactGrenade", { x: -10, y: 1.72, z: 12 }, { x: 1, y: 0, z: 0 });
      for (let i = 0; i < 80; i += 1) sim.step(STEP, () => {}, (e) => explosions.push(e));
      expect(explosions).toHaveLength(1);
      expect(explosions[0].position.x).toBeLessThan(-7);
      expect(explosions[0].position.x).toBeGreaterThan(-8.8);
    } finally {
      sim.dispose();
    }
  });

  it("blocks blasts behind walls and pushes exposed boxes", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      expect(sim.blastStrength({ x: 0, y: 1, z: 3 }, { x: 0, y: 1, z: 0 })).toBe(0);
      expect(sim.blastStrength({ x: -10, y: 1, z: 10 }, { x: -9, y: 1, z: 10 })).toBeGreaterThan(0);
      const box = sim.sandbox.bodies[sim.indexOf("physics-stack-bottom")];
      const position = box.translation();
      expect(sim.launchExplosive("p", "impactGrenade",
        { x: position.x - 2, y: position.y, z: position.z },
        { x: 1, y: 0, z: 0 })).toBe(true);
      let exploded = false;
      for (let i = 0; i < 40; i += 1) sim.step(STEP, () => {}, () => { exploded = true; });
      expect(exploded).toBe(true);
      expect(box.translation().x).toBeGreaterThan(position.x);
    } finally {
      sim.dispose();
    }
  });

  it("validates grabs and lets one player hold, move and throw a box", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.addPlayer("a", { x: -4.5, y: 0, z: 6.5 });
      sim.addPlayer("b", { x: -4.5, y: 0, z: 6.9 });
      sim.addPlayer("far", { x: 10, y: 0, z: 10 });
      sim.setPose("a", { x: -4.5, y: 0, z: 6.5, yaw: 0, pitch: 0 });
      sim.setPose("far", { x: 10, y: 0, z: 10, yaw: 0, pitch: 0 });
      expect(sim.grab("far", "physics-stack-bottom")).toBe(false);
      expect(sim.grab("a", "no-such-box")).toBe(false);
      expect(sim.grab("a", "physics-stack-bottom")).toBe(true);
      expect(sim.holderOf(sim.indexOf("physics-stack-bottom"))).toBe("a");
      expect(sim.grab("b", "physics-stack-bottom")).toBe(false);
      expect(sim.grab("a", "physics-stack-middle")).toBe(false);

      run(sim, 1.5);
      const held = position(sim, "physics-stack-bottom");
      expect(held.z).toBeGreaterThan(4.2);
      expect(held.z).toBeLessThan(5);
      expect(held.y).toBeGreaterThan(1.2);

      expect(sim.throwHeld("a", { x: 0, y: 0, z: -1 })).toBe(true);
      expect(sim.holderOf(sim.indexOf("physics-stack-bottom"))).toBe("");
      run(sim, 0.3);
      expect(sim.sandbox.bodies[sim.indexOf("physics-stack-bottom")].linvel().z).toBeLessThan(-3);
    } finally {
      sim.dispose();
    }
  });

  it("drops a held box when the player dies or leaves", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.addPlayer("a", { x: -4.5, y: 0, z: 6.5 });
      sim.setPose("a", { x: -4.5, y: 0, z: 6.5, yaw: 0, pitch: 0 });
      expect(sim.grab("a", "physics-stack-bottom")).toBe(true);
      sim.setAlive("a", false);
      expect(sim.heldBy("a")).toBeUndefined();
      expect(sim.grab("a", "physics-stack-bottom")).toBe(false);
      sim.setAlive("a", true, { x: -4.5, y: 0, z: 6.5 });
      expect(sim.grab("a", "physics-stack-bottom")).toBe(true);
      sim.removePlayer("a");
      expect(sim.holderOf(sim.indexOf("physics-stack-bottom"))).toBe("");
    } finally {
      sim.dispose();
    }
  });

  it("reports a fast heavy box hitting a target", async () => {
    const sim = await BoxSim.create();
    try {
      run(sim, 1);
      sim.setTarget("t", 0, 12, true);
      const index = sim.indexOf("physics-heavy-box");
      const body = sim.sandbox.bodies[index];
      body.setTranslation({ x: 0, y: 2, z: 9.5 }, true);
      body.setLinvel({ x: 0, y: 0, z: 8 }, true);
      const impacts: TargetImpact[] = [];
      run(sim, 1, (impact) => impacts.push(impact));
      expect(impacts).toHaveLength(1);
      expect(impacts[0]).toMatchObject({ targetId: "t", damage: 100, boxId: "physics-heavy-box" });

      // A dead target has no collider, so the box passes through it.
      sim.setTarget("t", 0, 12, false);
      body.setTranslation({ x: 0, y: 2, z: 9.5 }, true);
      body.setLinvel({ x: 0, y: 0, z: 8 }, true);
      const none: TargetImpact[] = [];
      run(sim, 1, (impact) => none.push(impact));
      expect(none).toHaveLength(0);
    } finally {
      sim.dispose();
    }
  });

  it("ignores slow box contacts but damages the target after a fast impact", async () => {
    const sim = await BoxSim.create([], [], [], [{
      id: "impact-box", position: { x: 0, y: 1.2, z: 0 }, mass: 1, size: 1,
    }]);
    try {
      sim.setTarget("target", 0, -3, true);
      const body = sim.sandbox.bodies[0];
      body.setGravityScale(0, true);
      body.setLinvel({ x: 0, y: 0, z: -2 }, true);
      const impacts: TargetImpact[] = [];
      run(sim, 2, (impact) => impacts.push(impact));
      expect(impacts).toEqual([]);
      body.setTranslation({ x: 0, y: 1.2, z: 0 }, true);
      body.setLinvel({ x: 0, y: 0, z: -12 }, true);
      run(sim, 1, (impact) => impacts.push(impact));
      expect(impacts).toHaveLength(1);
      expect(impacts[0]).toMatchObject({ targetId: "target", boxId: "impact-box" });
      expect(impacts[0].damage).toBeGreaterThan(1);
    } finally { sim.dispose(); }
  });

  it("lets a heavy box dropped from roof height deal lethal target damage", async () => {
    const sim = await BoxSim.create([], [], []);
    try {
      sim.setTarget("target", 0, -3, true);
      const index = sim.indexOf("physics-heavy-box");
      expect(sim.sandbox.boxMaterials[index]).toBe("material-physics-heavy");
      sim.sandbox.bodies[index].setTranslation({ x: 0, y: 3.2, z: -3 }, true);
      const impacts: TargetImpact[] = [];
      run(sim, 1.5, (impact) => impacts.push(impact));
      expect(impacts[0]).toMatchObject({ targetId: "target", damage: 100, boxId: "physics-heavy-box" });
    } finally { sim.dispose(); }
  });
});
