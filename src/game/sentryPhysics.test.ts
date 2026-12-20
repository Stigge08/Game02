import { beforeAll, describe, expect, it, vi } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { SENTRY, type SentryTarget } from "../../shared/sentry.js";
import { PHYSICS_ASSET_TUNING } from "../../shared/physicsAssetTuning.js";
import { PLAYER_GROUP, TARGET_GROUP } from "./physicsGroups.js";
import { SentryPhysics } from "./sentryPhysics.js";

const EYE = { x: 0, y: 1.6, z: 0 };
const TARGET: SentryTarget = { id: "target", x: 3, y: 0.9, z: 0, alive: true };

beforeAll(async () => {
  await RAPIER.init();
});

function createWorld() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const floor = world.createCollider(
    RAPIER.ColliderDesc.cuboid(19, 0.1, 19).setTranslation(0, -0.1, 0),
  );
  return { world, floor, sentries: new SentryPhysics(world) };
}

function countColliders(world: RAPIER.World): number {
  let count = 0;
  world.forEachCollider(() => { count += 1; });
  return count;
}

function addTargetCollider(world: RAPIER.World, z = TARGET.z): RAPIER.Collider {
  return world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.2, 0.2, 0.2)
      .setTranslation(TARGET.x, TARGET.y, z)
      .setCollisionGroups(TARGET_GROUP),
  );
}

describe("SentryPhysics", () => {
  it("uses the current world bounds for aimed placement and restores legacy bounds on exit", () => {
    const { world } = createWorld();
    const eye = { x: 100, y: 1.6, z: 0 };
    world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(100, -0.1, 0));
    const authored = { minX: 96, maxX: 104, minZ: -4, maxZ: 4 };
    let bounds: typeof authored | undefined = authored;
    const sentries = new SentryPhysics(world, undefined, undefined, () => bounds);
    const aim = { x: 0, y: -1, z: -0.5 };
    expect(sentries.findPlacement(eye, aim, 0).reason).toBeUndefined();
    expect(sentries.validatePlacement({ ...eye, x: 103 }, { x: 104, y: 0, z: 0 }, 0)).toBe("out-of-bounds");
    bounds = undefined;
    expect(sentries.findPlacement(eye, aim, 0).reason).toBe("out-of-bounds");
    expect(sentries.findPlacement(EYE, aim, 0).reason).toBeUndefined();
    world.free();
  });

  it("accepts fully supported ground and rejects moving, sloped, overlapped, and out-of-arena placements", () => {
    const { world, sentries } = createWorld();
    expect(sentries.validatePlacement(EYE, { x: 0, y: 0, z: 0 }, 0)).toBeUndefined();
    expect(sentries.findPlacement(EYE, { x: 0, y: -1, z: -0.2 }, 0).reason).toBeUndefined();

    const moving = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(3, 0.5, 0),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.5, 1), moving);
    expect(sentries.validatePlacement({ x: 3, y: 2.6, z: 0 }, { x: 3, y: 1, z: 0 }, 0)).toBe("moving-support");

    const slopeWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    slopeWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(4, 0.1, 4)
        .setTranslation(0, -0.1, 0)
        .setRotation({ x: 0, y: 0, z: Math.sin(0.2), w: Math.cos(0.2) }),
    );
    const sloped = new SentryPhysics(slopeWorld);
    expect(sloped.validatePlacement(EYE, { x: 0, y: 0, z: 0 }, 0)).toBe("slope");

    const blocker = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(0.3, 1, 0),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.2, 0.2), blocker);
    expect(sentries.validatePlacement(EYE, { x: 0, y: 0, z: 0 }, 0)).toBe("overlap");
    expect(sentries.validatePlacement(EYE, { x: 17.7, y: 0, z: 0 }, 0)).toBe("out-of-bounds");
  });

  it("ignores only the identified actor for placement LOS while other players still block", () => {
    const { world } = createWorld();
    const actorBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.86, -0.55),
    );
    const actorCollider = world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.86, 0.34).setCollisionGroups(PLAYER_GROUP),
      actorBody,
    );
    const sentries = new SentryPhysics(
      world,
      undefined,
      (actorId, handle) => actorId === "source" && handle === actorCollider.handle,
    );
    const eye = { x: 0, y: 1.82, z: 0 };
    const point = { x: 0, y: 0, z: -2.3 };
    const direction = { x: 0, y: point.y - eye.y, z: point.z - eye.z };

    expect(sentries.validatePlacement(eye, point, 0)).toBe("blocked");
    expect(sentries.findPlacement(eye, direction, 0, undefined, "source").reason).toBeUndefined();
    expect(sentries.validatePlacement(eye, point, 0, undefined, "source")).toBeUndefined();

    const otherBody = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.86, -1.3),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.86, 0.34).setCollisionGroups(PLAYER_GROUP),
      otherBody,
    );
    expect(sentries.validatePlacement(eye, point, 0, undefined, "source")).toBe("blocked");
    world.removeRigidBody(otherBody);
    const placed = sentries.place("source", "standard", eye, point, 0);
    expect(placed.ok).toBe(true);

    const firstInteractionBlocker = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.86, -1.3),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.86, 0.34).setCollisionGroups(PLAYER_GROUP),
      firstInteractionBlocker,
    );
    expect(sentries.toggle(placed.id!, "source", eye).reason).toBe("blocked-or-out-of-range");
    world.removeRigidBody(firstInteractionBlocker);
    expect(sentries.toggle(placed.id!, "source", eye).ok).toBe(true);

    const secondInteractionBlocker = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.86, -1.3),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.86, 0.34).setCollisionGroups(PLAYER_GROUP),
      secondInteractionBlocker,
    );
    expect(sentries.grab(placed.id!, "source", eye).reason).toBe("blocked-or-out-of-range");
    world.removeRigidBody(secondInteractionBlocker);
    expect(sentries.grab(placed.id!, "source", eye).ok).toBe(true);
    expect(sentries.snapshots()[0].ownerId).toBe("source");
  });

  it("uses direct collider queries for same-tick blockers and checks LOS before firing", () => {
    const { world, floor, sentries } = createWorld();
    addTargetCollider(world, -1);
    const placed = sentries.place("owner", "standard", EYE, { x: 0, y: 0, z: -1 }, SENTRY.traverse.yawLimit);
    expect(placed.ok).toBe(true);
    const id = placed.id!;

    const player = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(1.5, 0.9, -1),
    );
    const playerCollider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.2, 0.3, 0.2).setCollisionGroups(0xffffffff),
      player,
    );
    let fired = 0;
    sentries.step(SENTRY.activationDelay, [{ ...TARGET, z: -1 }], () => {
      fired += 1;
      return true;
    });
    expect(fired).toBe(0);

    world.removeRigidBody(player);
    const sentryProjectile = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(1.5, 0.9, -1),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.1, 0.1, 0.1).setCollisionGroups(0x00820005),
      sentryProjectile,
    );
    const fire = () => {
      fired += 1;
      return true;
    };
    sentries.step(SENTRY.acquisitionInterval, [{ ...TARGET, z: -1 }], fire);
    expect(fired).toBe(0);
    sentries.step(SENTRY.traverse.settleSeconds, [{ ...TARGET, z: -1 }], fire);
    expect(fired).toBe(1);
    expect(sentries.hitCollider(playerCollider.handle, 10)).toBe(false);

    world.removeRigidBody(sentryProjectile);
    floor.setEnabled(false);
    sentries.step(0.1, [{ ...TARGET, z: -1 }], () => {
      fired += 1;
      return true;
    });
    const snapshot = sentries.snapshots()[0];
    expect(snapshot.state).toBe("fallen");
    expect(fired).toBe(1);
    expect(sentries.colliderHandle(id)).toBeDefined();
    expect(sentries.toggle(id, "owner", EYE).reason).toBe("needs-placement");
    expect(sentries.grab(id, "carrier", EYE).ok).toBe(true);
    expect(sentries.snapshots()[0].state).toBe("held");
  });

  it("ignores the actor's eye collider for interaction while another player blocks sentry fire", () => {
    const { world, sentries } = createWorld();
    addTargetCollider(world, -1);
    const placed = sentries.place("owner", "light", EYE, { x: 0, y: 0, z: -1 }, 0);
    expect(placed.ok).toBe(true);
    const id = placed.id!;

    const actor = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(EYE.x, EYE.y, EYE.z),
    );
    world.createCollider(RAPIER.ColliderDesc.capsule(0.8, 0.3), actor);
    expect(sentries.validatePlacement(EYE, { x: 0, y: 0, z: 0 }, 0)).toBe("overlap");
    const selected = sentries.cast(EYE, { x: 0, y: -1, z: -0.8 }, 3.5);
    expect(selected?.id).toBe(id);

    const otherPlayer = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(1.5, 0.9, -1),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 0.3, 0.2), otherPlayer);
    let fired = 0;
    sentries.step(SENTRY.activationDelay, [{ ...TARGET, z: -1 }], () => {
      fired += 1;
      return true;
    });
    expect(fired).toBe(0);
  });

  it("repairs only eligible sentries without replenishing rounds or extending lifetime", () => {
    const { sentries } = createWorld();
    const id = sentries.place("owner", "standard", EYE, { x: 0, y: 0, z: -1 }, 0).id!;
    sentries.step(2, [], () => false);
    sentries.damage(id, 10);
    const [damaged] = sentries.snapshots();
    expect(sentries.repair(id, 20, () => false)).toBe(false);
    expect(sentries.repair(id, 20, (owner) => owner === "owner")).toBe(true);
    expect(sentries.snapshots()[0]).toEqual({ ...damaged, health: SENTRY.health });
    expect(sentries.repair(id, 20, () => true)).toBe(false);
  });

  it("lets only the owner pick up an enabled sentry and rearms on placement", () => {
    const { sentries } = createWorld();
    const id = sentries.place("owner", "standard", EYE, { x: 0, y: 0, z: -1 }, 0).id!;
    sentries.step(SENTRY.activationDelay, [], () => false);
    expect(sentries.grab(id, "other", EYE).reason).toBe("active");
    expect(sentries.grab(id, "owner", EYE).ok).toBe(true);
    expect(sentries.snapshots()[0]).toMatchObject({ holder: "owner", state: "held" });
    expect(sentries.place("owner", "standard", EYE, { x: 0, y: 0, z: -1 }, 0, id).ok).toBe(true);
    sentries.step(SENTRY.activationDelay / 2, [], () => false);
    expect(sentries.snapshots()[0].state).toBe("arming");
    sentries.step(SENTRY.activationDelay / 2, [], () => false);
    expect(sentries.snapshots()[0].state).toBe("active");
  });

  it("preserves owner, variant, health, rounds, and age through carried re-placement", () => {
    const { world, sentries } = createWorld();
    addTargetCollider(world, -1);
    const placed = sentries.place("original-owner", "standard", EYE, { x: 0, y: 0, z: -1 }, 0);
    const id = placed.id!;
    expect(sentries.place("original-owner", "heavy", EYE, { x: 2, y: 0, z: -1 }, 0).reason).toBe("owner-limit");
    expect(sentries.toggle(id, "carrier", EYE).reason).toBe("not-owner");
    expect(sentries.grab(id, "carrier", EYE).reason).toBe("active");
    expect(sentries.toggle(id, "original-owner", EYE).ok).toBe(true);

    sentries.step(2, [], () => false);
    sentries.damage(id, 25);
    expect(sentries.grab(id, "carrier", EYE).ok).toBe(true);
    expect(sentries.findPlacement(EYE, { x: 0, y: -1, z: -0.2 }, 0, id).reason).toBeUndefined();
    const held = sentries.snapshots()[0];
    expect(held).toMatchObject({ ownerId: "original-owner", holder: "carrier", variant: "standard", health: 75, age: 2, rounds: 80 });
    expect(world.getCollider(sentries.colliderHandle(id)!).parent()?.bodyType()).toBe(RAPIER.RigidBodyType.Dynamic);

    const movedEye = { x: 0, y: 1.6, z: 0 };
    sentries.moveHeld("carrier", movedEye, { x: 1, y: 0, z: 0 });
    const velocity = world.getCollider(sentries.colliderHandle(id)!).parent()!.linvel();
    expect(Math.hypot(velocity.x, velocity.y, velocity.z)).toBeLessThanOrEqual(SENTRY.holdSpeed + 1e-6);
    expect(sentries.place("carrier", "standard", movedEye, { x: 2, y: 0, z: -1 }, 0, id).ok).toBe(true);
    expect(sentries.snapshots()[0]).toMatchObject({
      ownerId: "original-owner",
      holder: "",
      variant: "standard",
      health: 75,
      age: 2,
      rounds: 80,
      state: "arming",
    });
    expect(sentries.place("carrier", "light", movedEye, { x: 2, y: 0, z: -1 }, 0, id).reason).toBe("not-held");
    expect(sentries.colliderHandle(id)).toBeDefined();
    expect(sentries.removeOwned("carrier")).toBeUndefined();
    expect(sentries.snapshots()).toHaveLength(1);
    expect(world.getCollider(sentries.colliderHandle(id)!).parent()?.bodyType()).toBe(RAPIER.RigidBodyType.Fixed);
    expect(sentries.toggle(id, "original-owner", movedEye).ok).toBe(true);
    expect(sentries.grab(id, "carrier", movedEye).ok).toBe(true);
    expect(sentries.release("carrier")).toBe(true);
    expect(sentries.snapshots()[0].state).toBe("fallen");
    expect(world.getCollider(sentries.colliderHandle(id)!).parent()?.bodyType()).toBe(RAPIER.RigidBodyType.Dynamic);
  });

  it("removes depleted sentries with a cosmetic callback and cleans up damaged, owned, and replicated bodies", () => {
    const { world, sentries } = createWorld();
    const placed = sentries.place("owner", "standard", EYE, { x: 0, y: 0, z: 0 }, 0);
    let id = placed.id!;
    let fired = 0;
    sentries.step(SENTRY.activationDelay / 2, [TARGET], () => {
      fired += 1;
      return true;
    });
    expect(fired).toBe(0);
    const depleted = vi.fn();
    for (let i = 0; i < 100 && sentries.snapshots()[0]?.rounds > 0; i += 1) {
      sentries.step(0.25, [TARGET], () => {
        fired += 1;
        return true;
      }, depleted);
    }
    expect(fired).toBe(SENTRY.variants.standard.rounds);
    expect(sentries.snapshots()).toHaveLength(0);
    expect(depleted).toHaveBeenCalledOnce();
    expect(sentries.colliderHandle(id)).toBeUndefined();
    id = sentries.place("owner", "standard", EYE, { x: 2, y: 0, z: 0 }, 0).id!;
    sentries.damage(id, 40);
    expect(sentries.snapshots()[0].health).toBe(60);

    const before = countColliders(world);
    const collider = sentries.colliderHandle(id)!;
    expect(sentries.hitCollider(collider, 100)).toBe(true);
    expect(sentries.colliderHandle(id)).toBeUndefined();
    expect(countColliders(world)).toBe(before - 1);
    expect(sentries.hitCollider(collider, 1)).toBe(false);

    const again = sentries.place("other-owner", "light", EYE, { x: 2, y: 0, z: 0 }, 0);
    sentries.removeOwned("other-owner");
    expect(sentries.snapshots()).toHaveLength(0);
    expect(countColliders(world)).toBe(1);

    sentries.syncNetwork([{
      id: "replica",
      variant: "heavy",
      ownerId: "remote",
      holder: "",
      x: 0,
      y: 0.5,
      z: 2,
      qx: 0,
      qy: 0,
      qz: 0,
      qw: 1,
      aimYaw: 0,
      aimPitch: 0,
      health: 100,
      rounds: 30,
      age: 0,
      state: "active",
    }]);
    const replicaCollider = sentries.colliderHandle("replica")!;
    expect(world.getCollider(replicaCollider).parent()?.bodyType()).toBe(RAPIER.RigidBodyType.KinematicPositionBased);
    let shots = 0;
    sentries.step(2, [TARGET], () => {
      shots += 1;
      return true;
    });
    expect(shots).toBe(0);
    sentries.syncNetwork([]);
    expect(sentries.colliderHandle("replica")).toBeUndefined();
    expect(sentries.snapshots()).toHaveLength(0);
    expect(sentries.release("nobody")).toBe(false);
    expect(sentries.grab(again.id!, "owner", EYE).ok).toBe(false);
    sentries.clear();
  });

  it("counts held time toward lifetime and expires held sentries", () => {
    const { sentries } = createWorld();
    const placed = sentries.place("owner", "light", EYE, { x: 0, y: 0, z: 0 }, 0);
    expect(sentries.toggle(placed.id!, "owner", EYE).ok).toBe(true);
    expect(sentries.grab(placed.id!, "carrier", EYE).ok).toBe(true);
    sentries.step(SENTRY.lifetime, [], () => false);
    expect(sentries.snapshots()).toHaveLength(0);
  });

  it("uses the immediate collider-enabled predicate for line-of-sight queries", () => {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const disabled = new Set<number>();
    const sentries = new SentryPhysics(world, (handle) => !disabled.has(handle));
    const wall = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.1).setTranslation(0, 1.6, 1),
    );
    const endpoint = { x: 0, y: 1.6, z: 3 };
    expect(sentries.visible(EYE, endpoint)).toBe(false);
    disabled.add(wall.handle);
    expect(sentries.visible(EYE, endpoint)).toBe(true);
  });

  it("uses the configured half-extents for the deployed collider", () => {
    const { world, sentries } = createWorld();
    const placed = sentries.place("owner", "standard", EYE, { x: 0, y: 0, z: 0 }, 0);
    const collider = world.getCollider(sentries.colliderHandle(placed.id!)!);
    const halfExtents = collider.halfExtents();
    if (!halfExtents) throw new Error("Sentry cuboid has no half-extents");
    expect(halfExtents.x).toBeCloseTo(PHYSICS_ASSET_TUNING.sentry.halfExtents[0]);
    expect(halfExtents.y).toBeCloseTo(PHYSICS_ASSET_TUNING.sentry.halfExtents[1]);
    expect(halfExtents.z).toBeCloseTo(PHYSICS_ASSET_TUNING.sentry.halfExtents[2]);
  });
});

it("skips world enumeration on empty sentry ticks and bullet casts", () => {
  const { world, sentries } = createWorld();
  const enumerate = vi.spyOn(world, "forEachCollider");
  try {
    sentries.step(1 / 60, [], () => false);
    expect(sentries.cast(EYE, { x: 0, y: 0, z: -1 }, 100)).toBeUndefined();
    expect(enumerate).not.toHaveBeenCalled();
  } finally { enumerate.mockRestore(); world.free(); }
});
