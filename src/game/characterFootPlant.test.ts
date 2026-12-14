// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import { RagdollPhysics } from "./ragdollPhysics.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import { footSole } from "./characterFootPlant.js";
import { RagdollAnimationController } from "./ragdollAnimation.js";
import { length, subtract } from "./characterPose.js";
import { RAGDOLL_JOINTS, ragdollJointAnchors } from "../../shared/ragdolls.js";
import { add, rotate } from "./characterPose.js";
import { PhysicsPlayer } from "./physicsPlayer.js";
import { EYE_HEIGHT } from "../../shared/protocol.js";
import { GROUND_HALF_EXTENT, PHYSICS_GRAVITY } from "../../shared/physicsBoxes.js";
import { PLAYER_MOVEMENT_TUNING as M } from "./playerMovementTuning.js";

describe("authored foot planting and pose ownership", () => {
  beforeAll(async () => { await RAPIER.init(); });

  it("plants a third-person standing body on the ground, not its gameplay collider", () => {
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    const ground = world.createCollider(RAPIER.ColliderDesc.cuboid(GROUND_HALF_EXTENT, 0.1, GROUND_HALF_EXTENT).setTranslation(0, -0.1, 0));
    const player = new PhysicsPlayer(world, { x: 0, y: 0, z: 11 }, 0.34, EYE_HEIGHT);
    const rigs = new RagdollPhysics(world);
    rigs.spawn("local", { position: { x: 0, y: 0, z: 11 }, powered: true });
    world.step();
    try {
      let planted: ReturnType<typeof footSole> | undefined;
      for (let i = 0; i < 180; i++) {
        const movement = player.move({ x: 0, y: PHYSICS_GRAVITY / 60 ** 2, z: 0 }, EYE_HEIGHT);
        rigs.setRootPose("local", movement.feet, 0);
        rigs.setMovement("local", { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: movement.grounded }, 1 / 60);
        rigs.prepareStep(1 / 60);
        world.step();
        if (i < 60) continue;
        const frame = rigs.animationFrame("local")!;
        expect(frame.state).toBe("idle");
        for (const side of ["left", "right"] as const) {
          expect(frame.contacts[side].support?.id).toBe(ground.handle);
          const sole = footSole(frame.transforms[`foot-${side}`]);
          expect(Math.abs(sole.y), JSON.stringify({ feet: movement.feet, drop: frame.pelvisOffset,
            knee: frame.pose[`lower-leg-${side}`], support: frame.contacts[side].support, sole }))
            .toBeLessThanOrEqual(T.acceptance.soleHeightError);
          expect(Math.abs(frame.pose[`lower-leg-${side}`]!.x)).toBeLessThan(0.5);
        }
        const sole = footSole(frame.transforms["foot-left"]);
        if (planted) expect(length(subtract(sole, planted))).toBeLessThanOrEqual(T.acceptance.stationaryDrift);
        else planted = sole;
      }
    } finally {
      rigs.clear();
      world.free();
    }
  });

  it.each([[1, 0], [-1, 0], [1, 1]])(
    "plants crouch steps on the floor with a moving gameplay collider (%s/%s)", (forward, right) => {
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    const ground = world.createCollider(RAPIER.ColliderDesc.cuboid(GROUND_HALF_EXTENT, 0.1, GROUND_HALF_EXTENT).setTranslation(0, -0.1, 0));
    const player = new PhysicsPlayer(world, { x: 0, y: 0, z: 11 }, 0.34, 1.08);
    const rigs = new RagdollPhysics(world);
    rigs.spawn("local", { position: { x: 0, y: 0, z: 11 }, powered: true });
    world.step();
    const speed = 2.8 / Math.hypot(forward, right);
    const velocity = { x: right * speed, y: 0, z: -forward * speed };
    const drifts: number[] = [];
    const travel: number[] = [];
    try {
      for (let i = 0; i < 240; i++) {
        const position = { x: (i + 1) * velocity.x / 60, y: 0, z: 11 + (i + 1) * velocity.z / 60 };
        player.teleport(position);
        rigs.setRootPose("local", position, 0);
        rigs.setMovement("local", { velocity, yaw: 0, grounded: true, crouching: true }, 1 / 60);
        rigs.prepareStep(1 / 60);
        world.step();
        if (i < 60) continue;
        const frame = rigs.animationFrame("local")!;
        const midpoint = (frame.transforms["foot-left"].position.z + frame.transforms["foot-right"].position.z) / 2;
        travel.push(frame.transforms["foot-left"].position.z - position.z);
        expect(Math.abs(frame.transforms.pelvis.position.z - midpoint), `frame ${i}, phase ${frame.phase}`)
          .toBeLessThanOrEqual(T.acceptance.crouchHipCenterError);
        for (const side of ["left", "right"] as const) {
          const contact = frame.contacts[side];
          if (!contact.support || contact.weight < T.acceptance.contactWeight) continue;
          expect(contact.support.id).toBe(ground.handle);
          const sole = footSole(frame.transforms[`foot-${side}`], contact.soleForward, contact.soleSide);
          expect(Math.abs(sole.y)).toBeLessThanOrEqual(T.acceptance.soleHeightError);
          drifts.push(Math.hypot(sole.x - contact.support.position.x, sole.z - contact.support.position.z));
        }
      }
      expect(drifts.length).toBeGreaterThan(30);
      drifts.sort((a, b) => a - b);
      expect(drifts[Math.floor(drifts.length * 0.95)]).toBeLessThanOrEqual(T.acceptance.footDriftP95);
      expect(Math.max(...drifts)).toBeLessThanOrEqual(T.acceptance.footDriftMax);
      if (right === 0) expect(Math.max(...travel) - Math.min(...travel)).toBeGreaterThan(T.crouchStraightStride * 0.4);
    } finally {
      rigs.clear();
      world.free();
    }
  });

  it.each([
    [3, 0, false], [-3, 0, false], [0, 3, false], [0, -3, false],
    [2.1, 2.1, false], [7, 0, false], [1.5, 0, true],
    [-2.1, 2.1, false], [2.1, -2.1, false], [-2.1, -2.1, false],
    [-1.5, 0, true], [0, 1.5, true], [1, -1, true],
    [M.walkSpeed, 0, false], [-M.walkSpeed, 0, false],
    [0, M.walkSpeed, false], [0, -M.walkSpeed, false],
    [M.sprintSpeed, 0, false], [-M.sprintSpeed, 0, false],
    [0, M.sprintSpeed, false], [0, -M.sprintSpeed, false],
    [M.walkSpeed * Math.SQRT1_2, M.walkSpeed * Math.SQRT1_2, false],
    [M.sprintSpeed * Math.SQRT1_2, -M.sprintSpeed * Math.SQRT1_2, false],
    [0, M.crouchSpeed, true], [0, -M.crouchSpeed, true],
  ])("locks supported feet for movement %s/%s crouch=%s", (forward, right, crouching) => {
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, -0.1, 0));
    const rigs = new RagdollPhysics(world);
    rigs.spawn("actor", { position: { x: 0, y: 0, z: 0 }, powered: true });
    const drifts: number[] = [];
    let acquired = 0;
    for (let i = 0; i < 240; i++) {
      const position = { x: i * right / 60, y: 0, z: -i * forward / 60 };
      rigs.setRootPose("actor", position, 0);
      rigs.setMovement("actor", { velocity: { x: right, y: 0, z: -forward }, yaw: 0, grounded: true, crouching }, 1 / 60);
      rigs.prepareStep(1 / 60);
      world.step();
      const frame = rigs.animationFrame("actor")!;
      if (crouching && i > 60) {
        const feet = (frame.transforms["foot-left"].position.z + frame.transforms["foot-right"].position.z) / 2;
        expect(Math.abs(frame.transforms.pelvis.position.z - feet)).toBeLessThanOrEqual(T.acceptance.crouchHipCenterError);
      }
      for (const side of ["left", "right"] as const) {
        const contact = frame.contacts[side];
        if (!contact.support || contact.weight < T.acceptance.contactWeight) continue;
        acquired++;
        const sole = footSole(frame.transforms[`foot-${side}`], contact.soleForward, contact.soleSide);
        drifts.push(Math.hypot(sole.x - contact.support.position.x, sole.z - contact.support.position.z));
        expect(Math.abs(sole.y - contact.support.position.y), `frame ${i}, ${side}, pelvis ${frame.pelvisOffset}`).toBeLessThanOrEqual(T.acceptance.soleHeightError);
        for (const x of [-0.05, 0.05]) for (const z of [-0.1, 0.1]) {
          const foot = frame.transforms[`foot-${side}`];
          const corner = add(foot.position, rotate(foot.rotation, { x, y: -0.03, z }));
          expect(corner.y).toBeGreaterThanOrEqual(contact.support.position.y - T.acceptance.solePenetration);
        }
      }
    }
    drifts.sort((a, b) => a - b);
    expect(acquired).toBeGreaterThan(30);
    expect(drifts[Math.floor(drifts.length * 0.95)]).toBeLessThanOrEqual(T.acceptance.footDriftP95);
    expect(Math.max(...drifts)).toBeLessThanOrEqual(T.acceptance.footDriftMax);
    rigs.clear();
    world.free();
  });

  it.each([30, 60, 120])("keeps idle contacts stationary and moving gait consistent at %s Hz", (hz) => {
    const controller = new RagdollAnimationController();
    const queries = {
      probe: (position: { x: number; y: number; z: number }) => ({
        id: 0, position: { ...position, y: 0 }, origin: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 }, normal: { x: 0, y: 1, z: 0 },
      }),
      resolve: (id: number, position: { x: number; y: number; z: number }, normal: { x: number; y: number; z: number }) => ({
        id, position, normal, origin: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 },
      }),
    };
    const input = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true };
    let first = controller.update(input, 1 / hz, queries);
    for (let i = 0; i < hz * 5; i++) first = controller.update(input, 1 / hz, queries);
    const planted = footSole(first.transforms["foot-left"]);
    for (let i = 0; i < hz * 5; i++) {
      const next = controller.update(input, 1 / hz, queries);
      expect(length(subtract(footSole(next.transforms["foot-left"]), planted))).toBeLessThan(T.acceptance.stationaryDrift);
    }
    let final = first;
    for (let i = 1; i <= hz; i++) final = controller.update({
      ...input, position: { x: 0, y: 0, z: -i * 3 / hz }, velocity: { x: 0, y: 0, z: -3 },
    }, 1 / hz, queries);
    expect(final.phase).toBeCloseTo((3 / T.walkStride) % 1, 5);
  });

  it("tracks moving support-local anchors and releases removed, disabled and airborne support", () => {
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    const platform = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(3, 0.1, 3).setTranslation(0, -0.1, 0), platform);
    world.step();
    const rigs = new RagdollPhysics(world);
    rigs.spawn("actor", { position: { x: 0, y: 0, z: 0 }, powered: true });
    for (let i = 0; i < 40; i++) {
      platform.setNextKinematicTranslation({ x: i * 0.01, y: 0, z: 0 });
      rigs.setRootPose("actor", { x: i * 0.01, y: 0, z: 0 }, 0);
      rigs.prepareStep(1 / 60);
      world.step();
    }
    expect(rigs.animationFrame("actor")!.contacts.left.support?.id).toBe(collider.handle);
    collider.setEnabled(false);
    rigs.prepareStep(1 / 60);
    expect(rigs.animationFrame("actor")!.contacts.left.support).toBeUndefined();
    collider.setEnabled(true);
    world.step();
    rigs.prepareStep(1 / 60);
    world.removeRigidBody(platform);
    rigs.prepareStep(1 / 60);
    expect(rigs.animationFrame("actor")!.contacts.left.support).toBeUndefined();
    rigs.setMovement("actor", { velocity: { x: 0, y: 3, z: 0 }, yaw: 0, grounded: false }, 1 / 60);
    rigs.prepareStep(1 / 60);
    expect(rigs.animationFrame("actor")!.contacts.left.weight + rigs.animationFrame("actor")!.contacts.right.weight).toBe(0);
    rigs.clear();
    world.free();
  });

  it("freezes gait against a blocked root and clears anchors for teleport and air", () => {
    const controller = new RagdollAnimationController();
    const input = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: -7 }, yaw: 0, grounded: true };
    const first = controller.update(input, 1 / 60);
    for (let i = 0; i < 300; i++) {
      const frame = controller.update(input, 1 / 60);
      expect(frame.phase).toBe(first.phase);
      expect(frame.state).toBe("idle");
    }
    const jump = controller.update({ ...input, position: { x: 9, y: 1, z: 0 }, grounded: false, discontinuity: true }, 1 / 60);
    expect(jump.phase).toBe(first.phase);
    expect(jump.contacts.left.weight + jump.contacts.right.weight).toBe(0);
  });

  it.each([[false, false], [true, false], [false, true]])(
    "hands the same coherent pose to physics once, preserving joint anchors (crouch=%s, downed=%s)", (crouching, downed) => {
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, -0.1, 0));
    const rigs = new RagdollPhysics(world);
    rigs.spawn("actor", { position: { x: 0, y: 0, z: 0 }, powered: true });
    for (let i = 0; i < 45; i++) {
      const speed = crouching || downed ? 0 : 3;
      rigs.setRootPose("actor", { x: 0, y: 0, z: -i * speed / 60 }, 0);
      rigs.setMovement("actor", { velocity: { x: 0, y: 0, z: -speed }, yaw: 0, grounded: true, crouching, downed }, 1 / 60);
      rigs.prepareStep(1 / 60);
      world.step();
    }
    const before = rigs.parts("actor")!.map(p => ({ position: p.body.translation(), rotation: p.body.rotation() }));
    rigs.kill("actor", { x: 0, y: 2, z: 8 });
    const chest = rigs.parts("actor")!.find(p => p.name === "chest")!.body;
    const velocity = chest.linvel();
    rigs.kill("actor", { x: 0, y: 2, z: 8 });
    expect(chest.linvel()).toEqual(velocity);
    rigs.parts("actor")!.forEach((part, i) => {
      expect(part.body.isDynamic()).toBe(true);
      expect(length(subtract(part.body.translation(), before[i].position))).toBeLessThan(T.acceptance.handoffPosition);
      expect(part.body.rotation()).toEqual(before[i].rotation);
    });
    const parts = new Map(rigs.parts("actor")!.map(p => [p.name, p.body]));
    for (let i = 0; i < 120; i++) {
      world.step();
      for (const joint of RAGDOLL_JOINTS) {
        const anchors = ragdollJointAnchors(joint), a = parts.get(joint.parent)!, b = parts.get(joint.child)!;
        const gap = length(subtract(add(a.translation(), rotate(a.rotation(), anchors.parent)), add(b.translation(), rotate(b.rotation(), anchors.child))));
        expect(gap).toBeLessThan(0.15);
      }
    }
    rigs.clear();
    world.free();
  });
});
