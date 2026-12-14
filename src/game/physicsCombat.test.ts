import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { PhysicsCombat } from "./physicsCombat";
import { PhysicsPlayer } from "./physicsPlayer";
import { createPhysicsSandbox, PHYSICS_TIMESTEP } from "./physicsSandbox";
import { targetShotDirection } from "./targetShot";
import RAPIER from "@dimforge/rapier3d-compat";
import { ARENA_COLLIDERS, BRICK_COLLIDERS, boxBounds } from "../../shared/arena";
import { TEST_STRUCTURE } from "../../shared/structures";
import { ARENA_BRICKS, BRICK_DETACHED, BrickIntegrity, brickBlastHits, firearmBrickDamage } from "../../shared/fracture";
import { DEBRIS_GROUP, RAGDOLL_GROUP } from "./physicsGroups";
import { RagdollPhysics } from "./ragdollPhysics";
import { EXPLOSIVE_BARREL } from "../../shared/barrels";
import { SENTRY } from "../../shared/sentry";
import { BOMB_BODY, EXPLOSIVE_RULES, PROXIMITY_BOMB, proximityBombArmed } from "../../shared/explosives";
import { rotate } from "./characterPose";

describe("physics combat", () => {
  it.each([
    ["floor", { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }],
    ["ceiling", { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }],
    ["east wall", { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }],
    ["west wall", { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }],
    ["north wall", { x: 0, y: 0, z: 1 }, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }],
    ["south wall", { x: 0, y: 0, z: -1 }, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }],
    ["slope", { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 }, { x: Math.sin(Math.PI / 8), y: 0, z: 0, w: Math.cos(Math.PI / 8) }],
  ] as const)("lands with its back flush against a %s", async (_name, normal, rotation) => {
    const sandbox = await createPhysicsSandbox([], []);
    try {
      sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.05, 2).setTranslation(0, 2, 0).setRotation(rotation));
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      const bomb = combat.launch("stickyBomb", { x: normal.x, y: 2 + normal.y, z: normal.z },
        { x: -normal.x, y: -normal.y, z: -normal.z })!;
      for (let step = 0; step < 60 && !bomb.stuck; step++) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(bomb.stuck).toBe(true);
      const front = rotate(bomb.body.rotation(), { x: 0, y: 0, z: 1 }), position = bomb.body.translation();
      expect(new Vector3(front.x, front.y, front.z).distanceTo(new Vector3(normal.x, normal.y, normal.z))).toBeLessThan(1e-4);
      const distance = position.x * normal.x + (position.y - 2) * normal.y + position.z * normal.z;
      expect(distance - BOMB_BODY.backOffset).toBeCloseTo(0.05 + BOMB_BODY.surfaceGap, 3);
    } finally { sandbox.world.free(); }
  });

  it.each(["breach", "unarmed proximity", "armed proximity"] as const)("handles lost support for %s bombs", async (state) => {
    const sandbox = await createPhysicsSandbox([], []);
    try {
      const support = sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 1, 1).setTranslation(0, 2, 0));
      sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, -0.1, 0));
      const explosions: string[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, (_point, kind) => explosions.push(kind), () => {}, () => {}, () => {});
      const bomb = combat.launch(state === "breach" ? "stickyBomb" : "proximityBomb", { x: -1.5, y: 2, z: 0 }, { x: 1, y: 0, z: 0 })!;
      const step = () => sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      for (let i = 0; i < 30 && !bomb.stuck; i++) step();
      expect(bomb.stuck).toBe(true);
      if (state === "armed proximity") for (let i = 0; i <= PROXIMITY_BOMB.armSeconds / PHYSICS_TIMESTEP; i++) step();
      const height = bomb.body.translation().y;
      support.setEnabled(false);
      step();
      if (state === "armed proximity") {
        expect(combat.projectiles.size).toBe(0);
        expect(explosions).toEqual(["proximityBomb"]);
      } else {
        expect(bomb.stuck).toBe(false);
        step(); step();
        expect(bomb.body.translation().y).toBeLessThan(height);
        expect(explosions).toHaveLength(0);
        if (state === "breach") {
          expect(combat.detonateStickyBombs()).toBe(1);
          expect(explosions).toEqual(["stickyBomb"]);
        } else {
          for (let i = 0; i < 90 && !bomb.stuck; i++) step();
          expect(bomb.stuck).toBe(true);
          expect(bomb.armRemaining).toBeGreaterThan(PROXIMITY_BOMB.armSeconds - PHYSICS_TIMESTEP * 2);
          expect(proximityBombArmed(bomb)).toBe(false);
        }
      }
    } finally { sandbox.world.free(); }
  });

  it("does not keep a picked-up bomb attached to its former support", async () => {
    const sandbox = await createPhysicsSandbox([], []);
    try {
      const support = sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 1, 1).setTranslation(0, 2, 0));
      const explosions: string[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, (_point, kind) => explosions.push(kind), () => {}, () => {}, () => {});
      const bomb = combat.launch("proximityBomb", { x: -1.5, y: 2, z: 0 }, { x: 1, y: 0, z: 0 })!;
      const step = () => sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      for (let i = 0; i < 30 && !bomb.stuck; i++) step();
      expect(bomb.stuck).toBe(true);
      for (let i = 0; i <= PROXIMITY_BOMB.armSeconds / PHYSICS_TIMESTEP; i++) step();
      expect(proximityBombArmed(bomb)).toBe(true);
      expect(combat.grabStickyBomb(bomb.collider.handle)).toBe(true);
      sandbox.world.removeCollider(support, true);
      step();
      expect(combat.heldStickyBomb).toBe(bomb);
      expect(combat.projectiles.size).toBe(1);
      expect(bomb.stuck).toBe(false);
      expect(explosions).toHaveLength(0);
    } finally { sandbox.world.free(); }
  });

  it("follows a moving and rotating prop, then releases when the prop body is disabled", async () => {
    const sandbox = await createPhysicsSandbox([], []);
    try {
      const support = sandbox.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 2, 0));
      sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 1, 1), support);
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      const bomb = combat.launch("stickyBomb", { x: -1.5, y: 2, z: 0 }, { x: 1, y: 0, z: 0 })!;
      const step = () => sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      for (let i = 0; i < 30 && !bomb.stuck; i++) step();
      expect(bomb.stuck).toBe(true);
      const old = bomb.body.translation(), rotation = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
      const offset = rotate(rotation, { x: old.x, y: old.y - 2, z: old.z });
      support.setNextKinematicTranslation({ x: 2, y: 3, z: 1 });
      support.setNextKinematicRotation(rotation);
      step();
      const moved = bomb.body.translation(), front = rotate(bomb.body.rotation(), { x: 0, y: 0, z: 1 });
      expect(new Vector3(moved.x - 2, moved.y - 3, moved.z - 1).distanceTo(new Vector3(offset.x, offset.y, offset.z))).toBeLessThan(1e-4);
      expect(front.z).toBeCloseTo(1);
      support.setEnabled(false);
      step();
      expect(bomb.stuck).toBe(false);
    } finally { sandbox.world.free(); }
  });

  it("sentry bullets ignore their source, stop on players and never damage them", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const source = sandbox.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(12, 1, 12));
      const sourceCollider = sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.4, 0.5, 0.4), source);
      const player = new PhysicsPlayer(sandbox.world, { x: 14, y: 0, z: 12 }, 0.34, 1.72);
      let playerDamage = 0, targetDamage = 0, impact: number | undefined;
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies,
        (_index, damage) => { targetDamage += damage; }, () => {}, () => {}, () => {},
        (_handle, damage) => { playerDamage += damage; }, undefined, (handle) => { impact = handle; });
      combat.addTarget({ x: 16, y: 0, z: 12 });
      const bullet = combat.launch("bullet", { x: 12, y: 1, z: 12 }, { x: 1, y: 0, z: 0 }, SENTRY.variants.light.damage,
        undefined, { id: "sentry", ownerId: "owner", sourceCollider: sourceCollider.handle, range: SENTRY.variants.light.range });
      expect(bullet).toBeDefined();
      for (let i = 0; i < 12; i++) {
        sandbox.step(PHYSICS_TIMESTEP, () => combat.prepareSentryStep(PHYSICS_TIMESTEP),
          () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(player.isCollider(impact!)).toBe(true);
      expect(playerDamage).toBe(0);
      expect(targetDamage).toBe(0);
    } finally { sandbox.world.free(); }
  });

  it("stops physical sentry bullets exactly at configured range on the last step", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      let endX = 0;
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {},
        (_bullet, point) => { endX = point.x; }, () => {}, () => {});
      const origin = { x: -10, y: 8, z: 12 };
      combat.launch("bullet", origin, { x: 1, y: 0, z: 0 }, SENTRY.variants.light.damage,
        undefined, { id: "sentry", ownerId: "owner", range: SENTRY.variants.light.range });
      for (let i = 0; i < 12; i++) {
        sandbox.step(PHYSICS_TIMESTEP, () => combat.prepareSentryStep(PHYSICS_TIMESTEP),
          () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(endX - origin.x).toBeCloseTo(SENTRY.variants.light.range, 4);
    } finally { sandbox.world.free(); }
  });

  it("Heavy shells ignore their source, detonate once at cover, and keep normal blast occlusion", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const origin = { x: 12, y: 1, z: 12 };
      const source = sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.42, 0.5, 0.42).setTranslation(12, 0.5, 12));
      sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(0.12, 1, 0.7).setTranslation(14, 1, 12));
      const blasts: { x: number; exposed: number; shielded: number }[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies,
        () => { throw new Error("Shell applied direct target damage"); },
        (point, kind, _sourceCollider, multiplier) => {
          expect(kind).toBe("impactGrenade");
          expect(multiplier).toBe(1);
          blasts.push({ x: point.x,
            exposed: combat.blastStrength(point, { x: 13, y: 1, z: 12.5 }),
            shielded: combat.blastStrength(point, { x: 15, y: 1, z: 12 }),
          });
        },
        () => {}, () => {}, () => { throw new Error("Shell applied direct player damage"); },
        undefined, () => { throw new Error("Shell applied bullet impact damage"); });
      const heavy = SENTRY.variants.heavy;
      const shell = combat.launch(heavy.projectile, origin, { x: 1, y: 0, z: 0 }, heavy.damage,
        undefined, { id: "sentry", ownerId: "owner", sourceCollider: source.handle, range: heavy.range });
      expect(shell?.body.linvel().x).toBe(EXPLOSIVE_RULES.impactGrenade.speed);
      for (let i = 0; i < 12; i++) {
        sandbox.step(PHYSICS_TIMESTEP, () => combat.prepareSentryStep(PHYSICS_TIMESTEP),
          () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(blasts).toHaveLength(1);
      expect(blasts[0].x).toBeGreaterThan(13.5);
      expect(blasts[0].x).toBeLessThan(14);
      expect(blasts[0].exposed).toBeGreaterThan(0);
      expect(blasts[0].shielded).toBe(0);
      expect(combat.projectiles.size).toBe(0);
    } finally { sandbox.world.free(); }
  });
  it("gives offline blast-affected boxes angular velocity", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const body = sandbox.bodies[0];
      const center = body.translation();
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      combat.explodeAt({ x: center.x - 1, y: center.y, z: center.z });
      const angular = body.angvel();
      const linear = body.linvel();
      expect(Math.hypot(angular.x, angular.y, angular.z)).toBeGreaterThan(0.01);
      expect(Math.hypot(linear.x, linear.y, linear.z)).toBeGreaterThan(0.1);
    } finally {
      sandbox.world.free();
    }
  });


  it("applies a barrel-originated impulse multiplier to every nearby physics box", async () => {
    const measureTargetSpeed = async (barrelSource: boolean) => {
      const sandbox = await createPhysicsSandbox([]);
      try {
        const sourceIndex = sandbox.boxBarrels.findIndex((kind) => kind === "explosive");
        const targetIndex = sandbox.boxKinds.findIndex((kind) => kind === "box");
        const source = sandbox.bodies[sourceIndex];
        const target = sandbox.bodies[targetIndex];
        for (let i = 0; i < sandbox.bodies.length; i += 1) {
          if (i !== targetIndex && (!barrelSource || i !== sourceIndex)) {
            sandbox.setBoxEnabled(i, false);
          }
        }
        source.setTranslation({ x: 0, y: 2, z: 0 }, true);
        target.setTranslation({ x: 1, y: 2, z: 0 }, true);
        const combat = new PhysicsCombat(
          sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {},
          undefined, undefined, sandbox.isColliderEnabled.bind(sandbox),
        );
        combat.explodeAt({ x: 0, y: 2, z: 0 }, barrelSource ? source : undefined);
        return target.linvel().x;
      } finally {
        sandbox.world.free();
      }
    };

    const normalBlastSpeed = await measureTargetSpeed(false);
    const barrelBlastSpeed = await measureTargetSpeed(true);
    expect(normalBlastSpeed).toBeGreaterThan(0);
    expect(barrelBlastSpeed).toBeCloseTo(
      normalBlastSpeed * EXPLOSIVE_BARREL.blastImpulseMultiplier,
      4,
    );
  });

  it("bounces a sticky bomb off a standing target ragdoll and sticks it to the ground behind", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const ragdolls = new RagdollPhysics(sandbox.world);
      ragdolls.spawn("target", { position: { x: 12, y: 0, z: -12 }, powered: true });
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      const bomb = combat.launch("stickyBomb", { x: 9, y: 1.3, z: -12 }, { x: 1, y: 0, z: 0 });
      if (!bomb) throw new Error("Sticky bomb was not created");
      let minimumVelocityX = Infinity;
      for (let i = 0; i < 180 && !bomb.stuck; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
        minimumVelocityX = Math.min(minimumVelocityX, bomb.body.linvel().x);
      }
      expect(minimumVelocityX).toBeLessThan(0);
      expect(bomb.stuck).toBe(true);
      const position = bomb.body.translation();
      expect(position.y).toBeLessThan(0.2);
      expect(position.x).toBeLessThan(11.6);
    } finally {
      sandbox.world.free();
    }
  });

  it("knocks a sticky bomb off a lying ragdoll so it sticks to the next surface", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const ragdolls = new RagdollPhysics(sandbox.world);
      ragdolls.spawn("body", { position: { x: 12, y: 0, z: -12 }, impulse: { x: 0, y: 0, z: 30 } });
      for (let i = 0; i < 150; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const chest = ragdolls.parts("body")!.find((part) => part.name === "chest")!.body.translation();
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      const bomb = combat.launch("stickyBomb", { x: chest.x, y: chest.y + 1.2, z: chest.z }, { x: 0, y: -1, z: 0 });
      if (!bomb) throw new Error("Sticky bomb was not created");
      for (let i = 0; i < 240 && !bomb.stuck; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(bomb.stuck).toBe(true);
      const position = bomb.body.translation();
      expect(position.y).toBeLessThan(0.15);
      expect(Math.hypot(position.x - chest.x, position.z - chest.z)).toBeGreaterThan(0.15);
    } finally {
      sandbox.world.free();
    }
  });

  it.each(["stickyBomb", "proximityBomb"] as const)("allows a stuck %s to be picked up, moved and thrown again", async (kind) => {
    const sandbox = await createPhysicsSandbox([
      { minX: -0.1, maxX: 0.1, minY: 0, maxY: 3, minZ: -1, maxZ: 1 },
    ]);
    try {
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      const bomb = combat.launch(kind, { x: -2, y: 1.2, z: 0 }, { x: 1, y: 0, z: 0 });
      if (!bomb) throw new Error("Sticky bomb was not created");
      const advance = (steps: number, beforeStep?: () => void) => {
        for (let i = 0; i < steps; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP, beforeStep, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
        }
      };
      advance(20);
      expect(bomb.stuck).toBe(true);
      expect(combat.grabStickyBomb(bomb.collider.handle)).toBe(true);
      expect(proximityBombArmed(bomb)).toBe(false);
      expect(combat.grabStickyBomb(bomb.collider.handle)).toBe(false);
      const stuckX = bomb.body.translation().x;
      advance(24, () => combat.updateStickyBomb({ x: -1.5, y: 1.2, z: 0 }, { x: -2, y: 1.2, z: 0 }));
      expect(bomb.body.translation().x).toBeLessThan(stuckX - 0.2);
      expect(combat.throwStickyBomb({ x: -1, y: 0, z: 0 })).toBe(true);
      expect(combat.heldStickyBomb).toBeUndefined();
      expect(bomb.body.gravityScale()).toBe(1);
      expect(bomb.body.linvel().x).toBeLessThan(-5);
    } finally {
      sandbox.world.free();
    }
  });

  it("arms a wall-attached proximity bomb, respects cover and detonates without the remote trigger", async () => {
    const sandbox = await createPhysicsSandbox([{ minX: -0.1, maxX: 0.1, minY: 0, maxY: 3, minZ: -1, maxZ: 1 }]);
    try {
      const explosions: string[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, (_point, kind) => explosions.push(kind), () => {}, () => {}, () => {});
      const bomb = combat.launch("proximityBomb", { x: -2, y: 1.2, z: 0 }, { x: 1, y: 0, z: 0 })!;
      const advance = (seconds: number) => {
        for (let time = 0; time < seconds; time += PHYSICS_TIMESTEP) {
          sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
        }
      };
      expect(combat.detonateProximityBombs(() => true)).toBe(0);
      advance(0.35);
      expect(bomb.stuck).toBe(true);
      expect(combat.detonateProximityBombs(() => true)).toBe(0);
      advance(PROXIMITY_BOMB.armSeconds);
      expect(proximityBombArmed(bomb)).toBe(true);
      expect(combat.detonateStickyBombs()).toBe(0);
      expect(combat.detonateProximityBombs((point) => combat.blastStrength(point, { x: 0.5, y: point.y, z: 0 }) > 0)).toBe(0);
      expect(combat.detonateProximityBombs((point) => combat.blastStrength(point, { x: -0.5, y: point.y, z: 0 }) > 0)).toBe(1);
      expect(explosions).toEqual(["proximityBomb"]);
      expect(combat.projectiles.size).toBe(0);
    } finally { sandbox.world.free(); }
  });

  it("expires held proximity bombs harmlessly without leaving an occupied hand", async () => {
    const sandbox = await createPhysicsSandbox([], []);
    try {
      let explosions = 0;
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => { explosions++; }, () => {}, () => {}, () => {});
      const bomb = combat.launch("proximityBomb", { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 })!;
      expect(combat.grabStickyBomb(bomb.collider.handle)).toBe(true);
      combat.afterStep(PROXIMITY_BOMB.lifetime);
      expect(combat.heldStickyBomb).toBeUndefined();
      expect(combat.projectiles.size).toBe(0);
      expect(explosions).toBe(0);
    } finally { sandbox.world.free(); }
  });

  it("chips bricks with bullets and blasts holes in both buildings without collapsing them", async () => {
    const sandbox = await createPhysicsSandbox([...ARENA_COLLIDERS, ...BRICK_COLLIDERS]);
    try {
      const bricks = new BrickIntegrity();
      const base = ARENA_COLLIDERS.length;
      const brickOf = new Map(ARENA_BRICKS.map((brick) => [sandbox.staticColliders[base + brick.index].handle, brick.index]));
      const apply = (hits: { index: number; damage: number }[]) => {
        for (const change of bricks.applyDamages(hits)) sandbox.setStaticColliderEnabled(base + change.index, change.value > 0);
      };
      const combat = new PhysicsCombat(
        sandbox.world, sandbox.bodies, () => {},
        (position) => apply(brickBlastHits(position, bricks, (index, point) =>
          combat.blastStrength(position, point, undefined, sandbox.staticColliders[base + index].handle) > 0)),
        () => {}, () => {}, () => {}, undefined,
        (handle, damage) => {
          const index = brickOf.get(handle);
          if (index !== undefined) apply([{ index, damage: firearmBrickDamage(damage) }]);
        },
        (handle) => sandbox.isColliderEnabled(handle),
      );
      const advance = (steps: number) => {
        for (let i = 0; i < steps; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
        }
      };
      for (const { id, origin } of [
        { id: "building-left-wall-south-east", origin: { x: -10.7, y: 1.72, z: -2.5 } },
        { id: "building-right-wall-south-east", origin: { x: 14, y: 1.72, z: -5.3 } },
      ]) {
        const wall = ARENA_BRICKS.filter((brick) => brick.componentId === id);
        const direction = { x: 0, y: 0, z: -1 };
        combat.launch("bullet", origin, direction, 100);
        advance(15);
        const chipped = wall.filter((brick) => bricks.value(brick.index) < brick.maxIntegrity);
        expect(chipped).toHaveLength(1);
        expect(bricks.isIntact(chipped[0].index)).toBe(true);
        combat.launch("impactGrenade", origin, direction);
        advance(30);
        const destroyed = wall.filter((brick) => !bricks.isIntact(brick.index));
        expect(destroyed.length).toBeGreaterThan(2);
        expect(destroyed.length).toBeLessThan(wall.length);
        for (const brick of destroyed) {
          expect(sandbox.isColliderEnabled(sandbox.staticColliders[base + brick.index].handle)).toBe(false);
        }
      }
      // Holes do not collapse the buildings: nothing lost its path to the ground.
      expect(bricks.snapshot().some((entry) => entry.value === BRICK_DETACHED)).toBe(false);
    } finally {
      sandbox.world.free();
    }
  });

  it("ignores cosmetic fracture pieces and ragdolls as blast cover", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const combat = new PhysicsCombat(
        sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {},
      );
      for (const group of [DEBRIS_GROUP, RAGDOLL_GROUP]) {
        sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 0.1).setTranslation(0, 1, 5).setCollisionGroups(group));
      }
      sandbox.step(PHYSICS_TIMESTEP);
      expect(combat.blastStrength({ x: 0, y: 1, z: 3.5 }, { x: 0, y: 1, z: 6.5 })).toBeGreaterThan(0);
      sandbox.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 0.1).setTranslation(0, 1, 5.5));
      sandbox.step(PHYSICS_TIMESTEP);
      expect(combat.blastStrength({ x: 0, y: 1, z: 3.5 }, { x: 0, y: 1, z: 6.5 })).toBe(0);
    } finally {
      sandbox.world.free();
    }
  });

  it("removes detached cover from blast queries before the next physics step", async () => {
    const wall = TEST_STRUCTURE.components.find((part) => part.id === "test-wall-north")!;
    const sandbox = await createPhysicsSandbox([boxBounds(wall)]);
    try {
      const combat = new PhysicsCombat(
        sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {},
        undefined, undefined, (handle) => sandbox.isColliderEnabled(handle),
      );
      sandbox.step(PHYSICS_TIMESTEP);
      const inside = { x: 8.5, y: 1.3, z: 2 };
      const outside = { x: 8.5, y: 1.3, z: 0.2 };
      expect(combat.blastStrength(inside, outside)).toBe(0);
      sandbox.setStaticColliderEnabled(0, false);
      expect(combat.blastStrength(inside, outside)).toBeGreaterThan(0);
    } finally {
      sandbox.world.free();
    }
  });

  it("reports the struck static collider only for firearm bullets, respecting nearer cover", async () => {
    const component = TEST_STRUCTURE.components.find((part) => part.id === "test-wall-north")!;
    const wall = boxBounds(component);
    for (const blocked of [false, true]) {
      const cover = { minX: 8, maxX: 9, minY: 0, maxY: 3, minZ: 2, maxZ: 2.2 };
      const sandbox = await createPhysicsSandbox(blocked ? [cover, wall] : [wall]);
      try {
        const impacts: { handle: number; damage: number }[] = [];
        const combat = new PhysicsCombat(
          sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {}, undefined,
          (handle, damage) => impacts.push({ handle, damage }),
        );
        combat.launch("bullet", { x: 8.5, y: 1.72, z: 3.7 }, { x: 0, y: 0, z: -1 }, 75);
        for (let i = 0; i < 10; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
        }
        expect(impacts).toEqual([{ handle: sandbox.staticColliders[0].handle, damage: 75 }]);
        if (blocked) expect(impacts[0].handle).not.toBe(sandbox.staticColliders[1].handle);
        combat.launch("impactGrenade", { x: 8.5, y: 1.72, z: 3.7 }, { x: 0, y: 0, z: -1 });
        for (let i = 0; i < 20; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
        }
        expect(impacts).toHaveLength(1);
      } finally {
        sandbox.world.free();
      }
    }
  });

  it("uses a physical bullet to push a box and removes it on impact", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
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

  it("reports the impulse a player bullet delivers to a box", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const hits: { index: number; impulse: number; speedChange: number }[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {}, (hit) => hits.push(hit));
      combat.launch("bullet", { x: -8, y: 1, z: 4.5 }, { x: 1, y: 0, z: 0 }, 75);
      for (let i = 0; i < 15; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(hits).toHaveLength(1);
      expect(hits[0].index).toBe(0);
      expect(hits[0].impulse).toBeGreaterThan(1);
      expect(hits[0].impulse).toBeLessThan(1.6);
      expect(hits[0].speedChange).toBeCloseTo(hits[0].impulse / sandbox.bodies[0].mass());
    } finally {
      sandbox.world.free();
    }
  });

  it("does not collide with its shooter", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      new PhysicsPlayer(sandbox.world, { x: -8, y: 0, z: 0 }, 0.34, 1.72);
      const hits: number[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, (_index, damage) => hits.push(damage), () => {}, () => {}, () => {}, () => {});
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

  it("keeps enemy-shot ownership aligned when a developer target is removed", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const hits: number[] = [];
      const combat = new PhysicsCombat(
        sandbox.world,
        sandbox.bodies,
        (index) => hits.push(index),
        () => {}, () => {}, () => {}, () => {},
      );
      combat.addTarget({ x: -4, y: 0, z: 0 });
      combat.addTarget({ x: 0, y: 0, z: 0 });
      combat.addTarget({ x: 4, y: 0, z: 0 });
      const enemyShot = combat.launch(
        "enemyBullet",
        { x: 6, y: 1.2, z: 0 },
        { x: -1, y: 0, z: 0 },
        10,
        2,
      );
      if (!enemyShot) throw new Error("Enemy bullet was not created");

      combat.removeTarget(1);
      for (let i = 0; i < 2; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(combat.projectiles.has(enemyShot.collider.handle)).toBe(true);
      combat.clearEnemyProjectiles();

      combat.launch("bullet", { x: 6, y: 1.2, z: 0 }, { x: -1, y: 0, z: 0 }, 75);
      for (let i = 0; i < 5; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }

      expect(hits).toEqual([1]);
      expect(combat.projectiles.size).toBe(0);
    } finally {
      sandbox.world.free();
    }
  });

  it("does not make the target hitboxes block the player", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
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
        const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, (_index, damage) => hits.push(damage), () => {}, () => {}, () => {}, () => {});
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

  it("hits the player while respecting cover, other targets, and misses", async () => {
    for (const obstacle of ["none", "wall", "target", "miss"] as const) {
      const sandbox = await createPhysicsSandbox(obstacle === "wall"
        ? [{ minX: -2.5, maxX: -2.3, minY: 0, maxY: 3, minZ: -1, maxZ: 1 }]
        : []);
      try {
        const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0.01, z: 0 }, 0.34, 1.72);
        const hits: number[] = [];
        const combat = new PhysicsCombat(
          sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {},
          (handle, damage) => { if (character.isCollider(handle)) hits.push(damage); },
        );
        combat.addTarget({ x: -5, y: 0, z: 0 });
        if (obstacle === "target") combat.addTarget({ x: -2.5, y: 0, z: 0 });
        combat.launch("enemyBullet", { x: -5, y: 1.2, z: 0 },
          { x: 1, y: 0, z: obstacle === "miss" ? 0.3 : 0 }, 17, 0);
        for (let i = 0; i < 90; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
        }
        expect(hits, obstacle).toEqual(obstacle === "none" ? [17] : []);
        if (obstacle === "wall" || obstacle === "target") expect(combat.projectiles.size).toBe(0);
      } finally {
        sandbox.world.free();
      }
    }
  });

  it("clears other enemy shots safely when one kills the player", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0.01, z: 0 }, 0.34, 1.72);
      const hits: number[] = [];
      const combat = new PhysicsCombat(
        sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {},
        (handle, damage) => {
          if (character.isCollider(handle)) {
            hits.push(damage);
            combat.clearEnemyProjectiles();
          }
        },
      );
      combat.addTarget({ x: -5, y: 0, z: 0 });
      combat.launch("grenade", { x: 10, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
      combat.launch("enemyBullet", { x: -1, y: 1.2, z: -0.1 }, { x: 1, y: 0, z: 0 }, 20, 0);
      combat.launch("enemyBullet", { x: -1, y: 1.2, z: 0.1 }, { x: 1, y: 0, z: 0 }, 20, 0);
      for (let i = 0; i < 20; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(hits).toEqual([20]);
      expect([...combat.projectiles.values()].map((projectile) => projectile.kind)).toEqual(["grenade"]);
    } finally {
      sandbox.world.free();
    }
  });

  it("stops enemy shots on dynamic boxes and transfers momentum", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const box = sandbox.bodies[0];
      const velocities: number[] = [];
      const combat = new PhysicsCombat(
        sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {},
        () => velocities.push(box.linvel().x),
      );
      combat.addTarget({ x: -8, y: 0, z: 4.5 });
      combat.launch("enemyBullet", { x: -8, y: 1, z: 4.5 }, { x: 1, y: 0, z: 0 }, 10, 0);
      for (let i = 0; i < 60; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      }
      expect(velocities).toHaveLength(1);
      expect(velocities[0]).toBeGreaterThan(0);
      expect(combat.projectiles.size).toBe(0);
    } finally {
      sandbox.world.free();
    }
  });

  it("places the barricade box in the nearby target's firing path", async () => {
    for (const z of [-0.65, 0, 0.65]) {
      for (const aimOffset of [-0.8, 0.8]) {
        const sandbox = await createPhysicsSandbox([
          { minX: -2.6, maxX: 3.2, minY: 0, maxY: 1.6, minZ: 1.4, maxZ: 2.2 },
        ]);
        try {
          for (let i = 0; i < 60; i += 1) sandbox.step(PHYSICS_TIMESTEP);
          const box = sandbox.bodies[3];
          const impacts: number[] = [];
          const combat = new PhysicsCombat(
            sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {},
            (handle) => impacts.push(handle),
          );
          combat.addTarget({ x: 0, y: 0, z });
          const origin = new Vector3(0, 1.85, z);
          const direction = targetShotDirection(
            origin, { x: 0, y: 0, z: 11, radius: 0.34, height: 1.72 }, aimOffset,
          );
          combat.launch("enemyBullet", origin, direction, 10, 0);
          for (let i = 0; i < 45; i += 1) {
            sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
          }
          expect(impacts, `target z=${z}, aim offset=${aimOffset}`).toEqual([box.collider(0).handle]);
        } finally {
          sandbox.world.free();
        }
      }
    }
  });

  it("lets repeated target shots visibly move the barricade box", async () => {
    const sandbox = await createPhysicsSandbox([
      { minX: -2.6, maxX: 3.2, minY: 0, maxY: 1.6, minZ: 1.4, maxZ: 2.2 },
    ]);
    try {
      for (let i = 0; i < 60; i += 1) sandbox.step(PHYSICS_TIMESTEP);
      const box = sandbox.bodies[3];
      const impacts: number[] = [];
      const combat = new PhysicsCombat(
        sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {},
        (handle) => impacts.push(handle),
      );
      combat.addTarget({ x: 0, y: 0, z: 0 });
      const origin = new Vector3(0, 1.85, 0);
      const direction = targetShotDirection(
        origin, { x: 0, y: 0, z: 11, radius: 0.34, height: 1.72 }, 0,
      );
      for (let shot = 0; shot < 3; shot += 1) {
        combat.launch("enemyBullet", origin, direction, 10, 0);
        for (let i = 0; i < 180; i += 1) {
          sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
        }
      }
      expect(impacts.length).toBeGreaterThanOrEqual(2);
      expect(impacts.every((handle) => handle === box.collider(0).handle)).toBe(true);
      expect(box.translation().z).toBeGreaterThan(1.7);
    } finally {
      sandbox.world.free();
    }
  });

  it("does not let enemy shots block player clearance queries", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0.01, z: 0 }, 0.34, 1.08);
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {}, () => {});
      combat.addTarget({ x: -5, y: 0, z: 0 });
      const shot = combat.launch("enemyBullet", { x: 0, y: 1.4, z: 0 }, { x: 1, y: 0, z: 0 }, 10, 0);
      if (!shot) throw new Error("Enemy projectile was not created");
      shot.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
      expect(character.canStand(1.72)).toBe(true);
    } finally {
      sandbox.world.free();
    }
  });

  it("hits a moving player without blocking their movement", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const control = await createPhysicsSandbox([]);
    try {
      const character = new PhysicsPlayer(sandbox.world, { x: 0, y: 0.01, z: 0 }, 0.34, 1.72);
      const controlCharacter = new PhysicsPlayer(control.world, { x: 0, y: 0.01, z: 0 }, 0.34, 1.72);
      const hits: number[] = [];
      const combat = new PhysicsCombat(
        sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, () => {},
        (handle, damage) => { if (character.isCollider(handle)) hits.push(damage); },
      );
      combat.addTarget({ x: 3, y: 0, z: 0 });
      combat.launch("enemyBullet", { x: 3, y: 1.2, z: 0 }, { x: -1, y: 0, z: 0 }, 15, 0);
      let feet = { x: 0, y: 0.01, z: 0 };
      let controlFeet = { x: 0, y: 0.01, z: 0 };
      for (let i = 0; i < 60; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, () => {
          feet = character.move({ x: 0.05, y: -0.01, z: 0 }, 1.72).feet;
        }, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events, combat.hooks);
        control.step(PHYSICS_TIMESTEP, () => {
          controlFeet = controlCharacter.move({ x: 0.05, y: -0.01, z: 0 }, 1.72).feet;
        });
      }
      expect(hits).toEqual([15]);
      expect(feet.x).toBeCloseTo(controlFeet.x, 3);
    } finally {
      sandbox.world.free();
      control.world.free();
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
      }, () => {}, () => {}, () => {});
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
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => {}, () => {}, (index) => affected.push(index), () => {});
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
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, () => {}, () => explosions.push(1), () => {}, () => {}, () => {});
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

  it("damages a target when a fast box hits it, but not a slow one", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const hits: { index: number; damage: number }[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, (index, damage) => hits.push({ index, damage }), () => {}, () => {}, () => {}, () => {});
      combat.addTarget({ x: 0, y: 0, z: -3 });
      const box = sandbox.bodies[0];
      box.setTranslation({ x: 0, y: 1.2, z: 0 }, true);
      box.setGravityScale(0, true);
      box.setLinvel({ x: 0, y: 0, z: -2 }, true);
      for (let i = 0; i < 120; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(hits).toHaveLength(0);
      box.setTranslation({ x: 0, y: 1.2, z: 0 }, true);
      box.setLinvel({ x: 0, y: 0, z: -12 }, true);
      for (let i = 0; i < 60; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(hits).toHaveLength(1);
      expect(hits[0].damage).toBeGreaterThan(1);
    } finally {
      sandbox.world.free();
    }
  });

  it("lets the heavy black box kill a target dropped from roof height", async () => {
    const sandbox = await createPhysicsSandbox([]);
    try {
      const hits: number[] = [];
      const combat = new PhysicsCombat(sandbox.world, sandbox.bodies, (_i, damage) => hits.push(damage), () => {}, () => {}, () => {}, () => {});
      combat.addTarget({ x: 0, y: 0, z: -3 });
      const index = sandbox.boxIds.indexOf("physics-heavy-box");
      expect(sandbox.boxMaterials[index]).toBe("material-physics-heavy");
      sandbox.bodies[index].setTranslation({ x: 0, y: 3.2, z: -3 }, true);
      for (let i = 0; i < 90; i += 1) {
        sandbox.step(PHYSICS_TIMESTEP, undefined, () => combat.afterStep(PHYSICS_TIMESTEP), combat.events);
      }
      expect(hits[0]).toBeGreaterThanOrEqual(100);
    } finally {
      sandbox.world.free();
    }
  });
});
