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

describe("authored foot planting and pose ownership", () => {
  beforeAll(async () => { await RAPIER.init(); });

  it.each([
    [3, 0, false], [-3, 0, false], [0, 3, false], [0, -3, false],
    [2.1, 2.1, false], [7, 0, false], [1.5, 0, true],
    [-2.1, 2.1, false], [2.1, -2.1, false], [-2.1, -2.1, false],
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
      for (const side of ["left", "right"] as const) {
        const contact = frame.contacts[side];
        if (!contact.support || contact.weight < T.acceptance.contactWeight) continue;
        acquired++;
        const sole = footSole(frame.transforms[`foot-${side}`]);
        drifts.push(Math.hypot(sole.x - contact.support.position.x, sole.z - contact.support.position.z));
        expect(Math.abs(sole.y - contact.support.position.y)).toBeLessThanOrEqual(T.acceptance.soleHeightError);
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

  it("hands the same coherent pose and velocity to physics once, preserving joint anchors", () => {
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, -0.1, 0));
    const rigs = new RagdollPhysics(world);
    rigs.spawn("actor", { position: { x: 0, y: 0, z: 0 }, powered: true });
    for (let i = 0; i < 45; i++) {
      rigs.setRootPose("actor", { x: 0, y: 0, z: -i * 3 / 60 }, 0);
      rigs.setMovement("actor", { velocity: { x: 0, y: 0, z: -3 }, yaw: 0, grounded: true }, 1 / 60);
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
