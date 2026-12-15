// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { RagdollPhysics } from "./ragdollPhysics.js";
import { RagdollSystem } from "./ragdoll.js";
import { PLAYER_GROUP } from "./physicsGroups.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import {
  RAGDOLL_BUDGET,
  RAGDOLL_JOINTS,
  RAGDOLL_LIFETIME_SECONDS,
  ragdollJointAnchors,
  ragdollPart,
} from "../../shared/ragdolls.js";

type Vector = { x: number; y: number; z: number };

function world(): RAPIER.World {
  const created = new RAPIER.World({ x: 0, y: -21, z: 0 });
  created.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.1, 30).setTranslation(0, -0.1, 0));
  return created;
}

function rotate(q: { x: number; y: number; z: number; w: number }, v: Vector): Vector {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

function worldPoint(body: RAPIER.RigidBody, local: Vector): Vector {
  const offset = rotate(body.rotation(), local);
  const position = body.translation();
  return { x: position.x + offset.x, y: position.y + offset.y, z: position.z + offset.z };
}

/** Largest gap between the two world-space anchor points of any joint in a rig. */
function maxJointGap(ragdolls: RagdollPhysics, id: string): number {
  const parts = new Map(ragdolls.parts(id)!.map((part) => [part.name, part.body]));
  return Math.max(...RAGDOLL_JOINTS.map((joint) => {
    const anchors = ragdollJointAnchors(joint);
    const a = worldPoint(parts.get(joint.parent)!, anchors.parent);
    const b = worldPoint(parts.get(joint.child)!, anchors.child);
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }));
}

function simulate(target: RAPIER.World, seconds: number, ragdolls?: RagdollPhysics): void {
  for (let i = 0; i < Math.round(seconds * 60); i += 1) {
    ragdolls?.prepareStep(1 / 60);
    target.step();
  }
}

describe("ragdoll physics", () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it("holds a powered soldier's exact pose until thaw, without blocking the downed transition", () => {
    const physics = world(), ragdolls = new RagdollPhysics(physics);
    try {
      ragdolls.spawn("bot", { position: { x: 0, y: 0, z: 0 }, powered: true });
      const movement = { velocity: { x: 0, y: 0, z: -3 }, yaw: 0, grounded: true, armed: true, inPlace: true };
      ragdolls.setMovement("bot", movement, 1 / 60);
      simulate(physics, 0.3, ragdolls);
      const frozen = ragdolls.animationFrame("bot")?.transforms;
      expect(frozen).toBeDefined();
      ragdolls.setPosePaused("bot", true);
      simulate(physics, 0.25, ragdolls);
      expect(ragdolls.animationFrame("bot")?.transforms).toEqual(frozen);
      ragdolls.setPosePaused("bot", false);
      simulate(physics, 0.25, ragdolls);
      expect(ragdolls.animationFrame("bot")?.transforms).not.toEqual(frozen);
      ragdolls.setPosePaused("bot", true);
      ragdolls.setMovement("bot", { ...movement, downed: true }, 1 / 60);
      simulate(physics, 0.05, ragdolls);
      expect(ragdolls.parts("bot")?.every(part => part.body.isDynamic())).toBe(true);
    } finally { physics.free(); }
  });

  it("animates a presentation-only mirror without registering collision or ray ownership", () => {
    const physics = world(), ragdolls = new RagdollPhysics(physics);
    try {
      ragdolls.spawn("mirror", { position: { x: 0, y: 0, z: 0 }, powered: true, presentationOnly: true });
      ragdolls.setMovement("mirror", { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, aiming: true }, 1 / 60);
      simulate(physics, 0.2, ragdolls);
      expect(ragdolls.animationFrame("mirror")).toBeDefined();
      const parts = ragdolls.parts("mirror")!;
      expect(parts.every(part => !part.collider.isEnabled() && !ragdolls.ownerOf(part.collider.handle))).toBe(true);
    } finally { physics.free(); }
  });

  it.each(["punch", "firearm"] as const)("nudges a limp rig only along the unobstructed part of a %s", (kind) => {
    const physics = world(), ragdolls = new RagdollPhysics(physics);
    try {
      ragdolls.spawn("body", { position: { x: 0, y: 0, z: 0 } });
      physics.step();
      const chest = ragdolls.parts("body")!.find(({ name }) => name === "chest")!.body;
      const center = chest.translation();
      const origin = { ...center, z: center.z + 1 };
      expect(ragdolls.hitDownedAlong(origin, { ...center, z: center.z + 0.6 }, "shooter", kind)).toBeUndefined();
      expect(ragdolls.hitDownedAlong(origin, center, "body", kind)).toBeUndefined();
      expect(chest.linvel().z).toBeCloseTo(0);
      expect(ragdolls.hitDownedAlong(origin, center, "shooter", kind)).toMatchObject({ id: "body", part: "chest" });
      expect(chest.linvel().z).toBeLessThan(0);
    } finally { physics.free(); }
  });

  it("recoils the struck forearm of an armed rig without bending the other arm", () => {
    const physics = world(), ragdolls = new RagdollPhysics(physics);
    try {
      ragdolls.spawn("actor", { position: { x: 0, y: 0, z: 0 }, powered: true });
      ragdolls.setMovement("actor", { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, armed: true }, 1 / 60);
      simulate(physics, 0.7, ragdolls);
      const before = ragdolls.animationFrame("actor")!.pose;
      const forearm = ragdolls.parts("actor")!.find(({ name }) => name === "lower-arm-left")!.body.translation();
      const origin = { ...forearm, x: forearm.x - 1 };
      const contact = ragdolls.hitActorAlong("actor", origin, { x: 1, y: 0, z: 0 }, forearm, 1.75);
      expect(contact?.part).toBe("lower-arm-left");
      simulate(physics, 0.05, ragdolls);
      const impact = ragdolls.animationFrame("actor")!.pose;
      expect(impact["lower-arm-left"]!.x - before["lower-arm-left"]!.x).toBeGreaterThan(0.25);
      expect(impact["hand-right"]!.z).toBeCloseTo(before["hand-right"]!.z, 1);
      simulate(physics, 0.38, ragdolls);
      expect(ragdolls.animationFrame("actor")!.pose["lower-arm-left"]!.x).toBeCloseTo(before["lower-arm-left"]!.x, 1);
    } finally { physics.free(); }
  });

  it("recoils the struck shin of a crouched rig even when the gameplay entry point equals the ray origin", () => {
    const physics = world(), ragdolls = new RagdollPhysics(physics);
    try {
      ragdolls.spawn("actor", { position: { x: 0, y: 0, z: 0 }, powered: true });
      ragdolls.setMovement("actor", { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, crouching: true }, 1 / 60);
      simulate(physics, 0.7, ragdolls);
      const before = ragdolls.animationFrame("actor")!.pose;
      const shin = ragdolls.parts("actor")!.find(({ name }) => name === "lower-leg-left")!.body.translation();
      const origin = { ...shin, x: shin.x - 0.08 };
      expect(ragdolls.hitActorAlong("actor", origin, { x: 1, y: 0, z: 0 }, origin, 0.3)?.part).toBe("lower-leg-left");
      simulate(physics, 0.05, ragdolls);
      const after = ragdolls.animationFrame("actor")!.pose;
      expect(Math.abs(after["lower-leg-left"]!.x - before["lower-leg-left"]!.x)).toBeGreaterThan(0.25);
      expect(after.chest!.x).toBeCloseTo(before.chest!.x, 1);
    } finally { physics.free(); }
  });

  it.each([false, true])("highlights and resets the firearm contact limb (downed: %s)", (downed) => {
    const physics = world(), scene = new THREE.Scene(), rig = new RagdollSystem(physics, scene);
    try {
      rig.spawn("dummy", "target", { position: { x: 0, y: 0, z: 0 }, powered: true }, -1);
      if (downed) rig.setMovement("dummy", { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, downed: true }, 1 / 60);
      simulate(physics, 0.7, rig.physics);
      const shin = rig.physics.parts("dummy")!.find(({ name }) => name === "lower-leg-left")!.body.translation();
      const color = (name: string) => {
        const index = rig.physics.parts("dummy")!.findIndex((part) => part.name === name);
        const material = rig.meshes("dummy")[index].material;
        if (!(material instanceof THREE.MeshToonMaterial)) throw new Error("Missing limb material");
        return material.color.clone();
      };
      const original = color("lower-leg-left");
      const origin = { ...shin, x: shin.x - 1 };
      if (downed) expect(rig.downedImpactAlong(origin, shin, "shooter", "firearm")).toBeDefined();
      else rig.firearmImpact("dummy", origin, { x: 1, y: 0, z: 0 }, { ...shin, x: shin.x - 0.2 });
      rig.flash("dummy");
      const struck = color("lower-leg-left");
      const other = color("lower-leg-right");
      const full = struck.r - original.r;
      expect(full).toBeGreaterThan(0);
      expect(other.r - original.r).toBeCloseTo(full * 0.25);
      rig.update(0.13);
      expect(color("lower-leg-left")).toEqual(original);
      expect(color("lower-leg-right")).toEqual(original);
    } finally { physics.free(); }
  });

  it("ragdolls a downed actor for three seconds then recovers the same connected bodies", () => {
    const physics = world(), ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("downed", { position: { x: 0, y: 0, z: 0 }, powered: true });
    simulate(physics, 0.5, ragdolls);
    const handles = ragdolls.parts("downed")!.map(part => part.body.handle);
    ragdolls.setMovement("downed", { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, downed: true }, 1 / 60);
    simulate(physics, T.downedRagdollDuration - 0.05, ragdolls);
    expect(ragdolls.isPowered("downed")).toBe(false);
    expect(ragdolls.parts("downed")!.every(part => part.body.isDynamic())).toBe(true);
    for (let i = 0; i < 100; i++) {
      const before = ragdolls.parts("downed")!.map(part => part.body.translation());
      ragdolls.prepareStep(1 / 60);
      physics.step();
      if (ragdolls.isPowered("downed")) {
        expect(maxJointGap(ragdolls, "downed")).toBeLessThan(T.acceptance.handoffPosition);
        ragdolls.parts("downed")!.forEach((part, index) => {
          const p = part.body.translation(), b = before[index];
          expect(Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z)).toBeLessThan(0.12);
        });
      }
    }
    expect(ragdolls.isPowered("downed")).toBe(true);
    expect(ragdolls.parts("downed")!.map(part => part.body.handle)).toEqual(handles);
    const chest = ragdolls.parts("downed")!.find(part => part.name === "chest")!.body;
    expect(rotate(chest.rotation(), { x: 0, y: 0, z: -1 }).y).toBeLessThan(-0.9);
    ragdolls.kill("downed");
    simulate(physics, T.downedRagdollDuration + T.downedRecoveryDuration, ragdolls);
    expect(ragdolls.isPowered("downed")).toBe(false);
    ragdolls.clear();
    physics.free();
  });

  it("allows early revive but never recovers after death interrupts the initial collapse", () => {
    const physics = world(), ragdolls = new RagdollPhysics(physics);
    for (const id of ["revived", "dead"]) {
      ragdolls.spawn(id, { position: { x: id === "dead" ? 3 : 0, y: 0, z: 0 }, powered: true });
      ragdolls.setMovement(id, { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, downed: true }, 1 / 60);
    }
    simulate(physics, 0.5, ragdolls);
    ragdolls.setMovement("revived", { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, downed: false }, 1 / 60);
    ragdolls.kill("dead", { x: 0, y: 2, z: 8 });
    simulate(physics, T.downedRecoveryDuration + 0.5, ragdolls);
    expect(ragdolls.isPowered("revived")).toBe(true);
    expect(ragdolls.movementState("revived")).toBe("idle");
    simulate(physics, T.downedRagdollDuration, ragdolls);
    expect(ragdolls.isPowered("dead")).toBe(false);
    ragdolls.clear();
    physics.free();
  });

  it("defines joint anchors that meet at the same rest-pose point", () => {
    for (const joint of RAGDOLL_JOINTS) {
      const anchors = ragdollJointAnchors(joint);
      const parent = ragdollPart(joint.parent).center;
      const child = ragdollPart(joint.child).center;
      expect(parent[0] + anchors.parent.x).toBeCloseTo(child[0] + anchors.child.x, 9);
      expect(parent[1] + anchors.parent.y).toBeCloseTo(child[1] + anchors.child.y, 9);
      expect(parent[2] + anchors.parent.z).toBeCloseTo(child[2] + anchors.child.z, 9);
    }
  });

  it("collapses and settles on the ground with joints intact", () => {
    const physics = world();
    const ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("victim", { position: { x: 0, y: 0, z: 0 }, yaw: 0.7, impulse: { x: 0, y: 0, z: 8 } });
    expect(maxJointGap(ragdolls, "victim")).toBeLessThan(1e-4);
    simulate(physics, 4);
    for (const part of ragdolls.parts("victim")!) {
      const position = part.body.translation();
      expect(Number.isFinite(position.x + position.y + position.z)).toBe(true);
      expect(position.y).toBeGreaterThan(-0.05);
      expect(position.y).toBeLessThan(0.6);
      const velocity = part.body.linvel();
      expect(Math.hypot(velocity.x, velocity.y, velocity.z)).toBeLessThan(0.5);
    }
    expect(maxJointGap(ragdolls, "victim")).toBeLessThan(0.05);
  });

  it("stays connected under a maximum blast impulse and fast spawn velocity", () => {
    const physics = world();
    const ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("blasted", {
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 3, y: 2, z: 0 },
      impulse: { x: 200, y: 120, z: 0 },
    });
    let worst = 0;
    for (let i = 0; i < 180; i += 1) {
      physics.step();
      worst = Math.max(worst, maxJointGap(ragdolls, "blasted"));
    }
    expect(worst).toBeLessThan(0.12);
    const pelvis = ragdolls.parts("blasted")![0].body.translation();
    expect(Number.isFinite(pelvis.x)).toBe(true);
    expect(pelvis.y).toBeGreaterThan(-0.05);
  });

  it("limits knees so shins cannot hyperextend forward", () => {
    const physics = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("knee", { position: { x: 0, y: 5, z: 0 } });
    const parts = new Map(ragdolls.parts("knee")!.map((part) => [part.name, part.body]));
    const thigh = parts.get("upper-leg-left")!;
    const shin = parts.get("lower-leg-left")!;
    for (const part of ragdolls.parts("knee")!) {
      if (part.name !== "lower-leg-left" && part.name !== "foot-left") part.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    }
    // Positive rotation about +X would swing the shin forward (toward -Z): blocked by the [-2.3, 0] limit.
    shin.setAngvel({ x: 12, y: 0, z: 0 }, true);
    simulate(physics, 1);
    const kneeLocal = ragdollJointAnchors(RAGDOLL_JOINTS.find((joint) => joint.child === "lower-leg-left")!).child;
    const knee = worldPoint(shin, kneeLocal);
    const center = shin.translation();
    expect(center.z - knee.z).toBeGreaterThan(-0.03);
    expect(thigh.translation().y).toBeCloseTo(5 + 0.63 + 0.02, 5);
  });

  it("limits spherical joints so the head cannot spin freely", () => {
    const physics = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("neck", { position: { x: 0, y: 5, z: 0 } });
    for (const part of ragdolls.parts("neck")!) {
      if (part.name !== "head") part.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    }
    const head = ragdolls.parts("neck")!.find((part) => part.name === "head")!.body;
    head.setAngvel({ x: 0, y: 0, z: 25 }, true);
    simulate(physics, 1);
    const rotation = head.rotation();
    const roll = Math.abs(2 * Math.atan2(rotation.z, rotation.w));
    expect(roll).toBeLessThan(0.6);
  });

  it("passes through player colliders and evicts the oldest rig at the budget", () => {
    const physics = world();
    physics.createCollider(
      RAPIER.ColliderDesc.cuboid(2, 0.05, 2).setTranslation(20, 1.5, 0).setCollisionGroups(PLAYER_GROUP),
    );
    const ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("drop", { position: { x: 20, y: 2, z: 0 } });
    simulate(physics, 2);
    expect(ragdolls.parts("drop")![0].body.translation().y).toBeLessThan(0.6);

    for (let i = 1; i < RAGDOLL_BUDGET; i += 1) ragdolls.spawn(`r${i}`, { position: { x: -10 + i * 2, y: 0, z: 5 } });
    expect(ragdolls.size).toBe(RAGDOLL_BUDGET);
    expect(ragdolls.spawn("overflow", { position: { x: 0, y: 0, z: -5 } })).toEqual(["drop"]);
    expect(ragdolls.size).toBe(RAGDOLL_BUDGET);
  });

  it("removes joints, bodies and colliders on cleanup and expiry", () => {
    const physics = world();
    const bodies = physics.bodies.len();
    const colliders = physics.colliders.len();
    const ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("a", { position: { x: 0, y: 0, z: 0 } });
    ragdolls.spawn("b", { position: { x: 3, y: 0, z: 0 }, remaining: 1 });
    const handle = ragdolls.parts("a")![0].collider.handle;
    expect(ragdolls.ownerOf(handle)).toBe("a");
    expect(ragdolls.step(1.01)).toEqual(["b"]);
    ragdolls.remove("a");
    expect(ragdolls.ownerOf(handle)).toBeUndefined();
    expect(physics.bodies.len()).toBe(bodies);
    expect(physics.colliders.len()).toBe(colliders);
    expect(physics.impulseJoints.len()).toBe(0);
    expect(RAGDOLL_LIFETIME_SECONDS).toBeGreaterThan(1);
  });

  it("animates powered locomotion and cleanly hands control back to death physics", () => {
    const physics = world();
    const ragdolls = new RagdollPhysics(physics);
    ragdolls.spawn("runner", { position: { x: 0, y: 0, z: 0 }, powered: true });
    const leg = ragdolls.parts("runner")!.find((part) => part.name === "upper-leg-left")!.body;
    const restRotation = leg.rotation();

    for (let i = 0; i < 60; i++) {
      ragdolls.setRootPose("runner", { x: 0, y: 0, z: -i * 7 / 60 }, 0);
      ragdolls.setMovement("runner", { velocity: { x: 0, y: 0, z: -7 }, yaw: 0, grounded: true }, 1 / 60);
      ragdolls.prepareStep(1 / 60);
      physics.step();
    }
    expect(ragdolls.movementState("runner")).toBe("run");
    const animatedRotation = leg.rotation();
    expect(Math.abs(animatedRotation.x - restRotation.x) +
      Math.abs(animatedRotation.y - restRotation.y) +
      Math.abs(animatedRotation.z - restRotation.z) +
      Math.abs(animatedRotation.w - restRotation.w)).toBeGreaterThan(0.01);
    expect(maxJointGap(ragdolls, "runner")).toBeLessThan(0.12);

    ragdolls.kill("runner", { x: 0, y: 3, z: 8 });
    expect(ragdolls.isPowered("runner")).toBe(false);
    ragdolls.setMovement("runner", {
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      grounded: true,
      crouching: true,
    }, 1 / 60);
    expect(ragdolls.movementState("runner")).toBe("run");
    simulate(physics, 1);
    expect(maxJointGap(ragdolls, "runner")).toBeLessThan(0.15);
    for (const part of ragdolls.parts("runner")!) {
      const position = part.body.translation();
      expect(Number.isFinite(position.x + position.y + position.z)).toBe(true);
    }
  });

  describe("powered target rigs", () => {
    const head = (ragdolls: RagdollPhysics, id: string) =>
      ragdolls.parts(id)!.find((part) => part.name === "head")!.body.translation();

    it("stand in the rest pose, sway from a hit and recover", () => {
      const physics = world();
      const ragdolls = new RagdollPhysics(physics);
      ragdolls.spawn("dummy", { position: { x: 0, y: 0, z: 0 }, yaw: Math.PI, powered: true });
      simulate(physics, 2, ragdolls);
      const rest = head(ragdolls, "dummy");
      expect(rest.y).toBeGreaterThan(1.55);
      expect(Math.hypot(rest.x, rest.z)).toBeLessThan(0.05);
      const front = { x: rest.x, y: rest.y, z: rest.z + 0.5 };
      expect(ragdolls.hitActorAlong("dummy", front, { x: 0, y: 0, z: -1 }, { ...front, z: rest.z + 0.2 })?.part).toBe("head");
      let sway = 0;
      for (let i = 0; i < 30; i += 1) {
        physics.step();
        ragdolls.prepareStep(1 / 60);
        sway = Math.max(sway, Math.abs(head(ragdolls, "dummy").z - rest.z));
      }
      expect(sway).toBeGreaterThan(0.02);
      simulate(physics, 2, ragdolls);
      expect(Math.abs(head(ragdolls, "dummy").z - rest.z)).toBeLessThan(0.03);
      expect(maxJointGap(ragdolls, "dummy")).toBeLessThan(0.05);
    });

    it("follow the root, go limp on kill and stand again on revive", () => {
      const physics = world();
      const ragdolls = new RagdollPhysics(physics);
      ragdolls.spawn("dummy", { position: { x: 0, y: 0, z: 0 }, yaw: Math.PI, powered: true });
      for (let i = 0; i < 60; i += 1) {
        ragdolls.setRootPose("dummy", { x: i * 0.02, y: 0, z: 0 }, Math.PI);
        ragdolls.prepareStep(1 / 60);
        physics.step();
      }
      simulate(physics, 1.5, ragdolls);
      expect(head(ragdolls, "dummy").x).toBeCloseTo(1.18, 1);
      ragdolls.kill("dummy", { x: 0, y: 4, z: -20 });
      expect(ragdolls.isPowered("dummy")).toBe(false);
      simulate(physics, 3);
      expect(head(ragdolls, "dummy").y).toBeLessThan(0.6);
      ragdolls.revive("dummy", { x: 3, y: 0, z: 0 }, Math.PI);
      simulate(physics, 1, ragdolls);
      expect(ragdolls.isPowered("dummy")).toBe(true);
      expect(head(ragdolls, "dummy").y).toBeGreaterThan(1.55);
      expect(head(ragdolls, "dummy").x).toBeCloseTo(3, 1);
    });

    it("are excluded from the death-ragdoll budget and lifetime", () => {
      const physics = world();
      const ragdolls = new RagdollPhysics(physics);
      ragdolls.spawn("dummy", { position: { x: 0, y: 0, z: 0 }, powered: true });
      for (let i = 0; i < RAGDOLL_BUDGET + 2; i += 1) ragdolls.spawn(`dead-${i}`, { position: { x: 3 + i, y: 0, z: 0 } });
      expect(ragdolls.has("dummy")).toBe(true);
      expect(ragdolls.size).toBe(RAGDOLL_BUDGET + 1);
      ragdolls.step(RAGDOLL_LIFETIME_SECONDS + 1);
      expect(ragdolls.ids()).toEqual(["dummy"]);
    });
  });
});
