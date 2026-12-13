import { describe, expect, it } from "vitest";
import { RagdollAnimationController } from "./ragdollAnimation.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import { footSole } from "./characterFootPlant.js";
import { add, rotate, length, subtract } from "./characterPose.js";

const grounded = { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true };

describe("ragdoll locomotion animation", () => {
  it.each([1, -1])("uses longer, slower crouch steps straight %s without changing diagonal cadence", (forward) => {
    const straight = new RagdollAnimationController(), diagonal = new RagdollAnimationController();
    let ahead = straight.update({ ...grounded, crouching: true, velocity: { x: 0, y: 0, z: -forward } }, 1 / 60);
    let angled = diagonal.update({ ...grounded, crouching: true, velocity: { x: Math.SQRT1_2, y: 0, z: -forward * Math.SQRT1_2 } }, 1 / 60);
    for (let i = 1; i < 90; i++) {
      ahead = straight.update({ ...grounded, crouching: true, velocity: { x: 0, y: 0, z: -forward } }, 1 / 60);
      angled = diagonal.update({ ...grounded, crouching: true, velocity: { x: Math.SQRT1_2, y: 0, z: -forward * Math.SQRT1_2 } }, 1 / 60);
    }
    expect(ahead.phase).toBeCloseTo((1.5 / T.crouchStraightStride) % 1, 5);
    expect(angled.phase).toBeCloseTo((1.5 / ((T.crouchStride + T.lateralStride) * Math.SQRT1_2)) % 1, 5);
    expect(ahead.pelvisOffset).toBeCloseTo(-T.crouchPelvisDrop, 3);
  });

  it.each([
    [3, 0, false], [-3, 0, false], [7, 0, false], [-7, 0, false],
    [2, 0, true], [-2, 0, true], [2, 2, true], [-2, -2, true],
    [2, 2, false], [-2, -2, false],
  ])("leans visibly into side motion %s/%s crouch=%s", (right, forward, crouching) => {
    const animation = new RagdollAnimationController();
    const input = { ...grounded, crouching, armed: true, velocity: { x: right, y: 0, z: -forward } };
    let frame = animation.update(input, 1 / 60);
    for (let i = 0; i < 90; i++) frame = animation.update(input, 1 / 60);
    const lean = crouching ? T.crouchMovementTorsoSideLean : T.movementTorsoSideLean;
    expect(frame.pose.chest!.z).toBeCloseTo(-frame.right * lean, 3);
    const up = rotate(frame.transforms.chest.rotation, { x: 0, y: 1, z: 0 });
    expect(up.x * Math.sign(right)).toBeGreaterThan(0.05);
  });

  it("smooths lateral lean through reversals, stopping and airborne movement", () => {
    const animation = new RagdollAnimationController();
    const input = { ...grounded, velocity: { x: 3, y: 0, z: 0 } };
    for (let i = 0; i < 90; i++) animation.update(input, 1 / 60);
    const reverse = { ...input, velocity: { x: -3, y: 0, z: 0 } };
    expect(animation.update(reverse, 1 / 60).pose.chest!.z).toBeLessThan(0);
    for (let i = 0; i < 90; i++) animation.update(reverse, 1 / 60);
    expect(animation.update(grounded, 1 / 60).pose.chest!.z).toBeGreaterThan(0.05);
    for (let i = 0; i < 90; i++) animation.update(grounded, 1 / 60);
    expect(Math.abs(animation.update(grounded, 1 / 60).pose.chest!.z)).toBeLessThan(0.001);
    for (let i = 0; i < 90; i++) animation.update(input, 1 / 60);
    let airborne = animation.update({ ...input, grounded: false }, 1 / 60);
    for (let i = 0; i < 90; i++) airborne = animation.update({ ...input, grounded: false }, 1 / 60);
    expect(Math.abs(airborne.pose.chest!.z)).toBeLessThan(0.001);
  });

  it("covers idle, walking, running and crouching states", () => {
    const animation = new RagdollAnimationController();
    expect(animation.update(grounded, 1 / 60).state).toBe("idle");
    expect(animation.update({ ...grounded, velocity: { x: 0, y: 0, z: -3 } }, 1 / 60).state).toBe("walk");
    expect(animation.update({ ...grounded, velocity: { x: 0, y: 0, z: -7 } }, 1 / 60).state).toBe("run");
    expect(animation.update({ ...grounded, velocity: { x: 0, y: 0, z: -2 }, crouching: true }, 1 / 60).state).toBe("crouch");
  });

  it("distinguishes jumping, falling and the landing transition", () => {
    const animation = new RagdollAnimationController();
    expect(animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: 5, z: 0 } }, 1 / 60).state).toBe("jump");
    expect(animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: -4, z: 0 } }, 1 / 60).state).toBe("fall");
    expect(animation.update({ ...grounded, velocity: { x: 0, y: -1, z: 0 } }, 1 / 60).state).toBe("landing");
  });

  it("uses movement direction for backward and lateral poses", () => {
    const backward = new RagdollAnimationController().update(
      { ...grounded, velocity: { x: 0, y: 0, z: 4 } },
      1 / 60,
    );
    expect(backward.forward).toBeCloseTo(-1);
    const strafe = new RagdollAnimationController().update(
      { ...grounded, velocity: { x: 4, y: 0, z: 0 } },
      1 / 60,
    );
    expect(strafe.right).toBeCloseTo(1);
    expect(strafe.pose.chest?.z).toBeLessThan(0);
    expect(Math.abs(strafe.pose["upper-leg-left"]?.z ?? 0)).toBeGreaterThan(0);
    expect(Math.abs(strafe.pose["upper-leg-right"]?.z ?? 0)).toBeGreaterThan(0);
  });

  it("blends joint targets instead of snapping when movement starts", () => {
    const animation = new RagdollAnimationController();
    animation.update(grounded, 1 / 60);
    const frame = animation.update({ ...grounded, velocity: { x: 0, y: 0, z: -7 } }, 1 / 60);
    expect(frame.state).toBe("run");
    expect(Math.abs(frame.pose["upper-leg-left"]?.x ?? 0)).toBeLessThan(0.78);
    expect(Math.abs(frame.pose["upper-leg-left"]?.x ?? 0)).toBeGreaterThan(0);
  });

  it("preserves phase through speed/direction changes, and lowers the pelvis for crouch and hard landings", () => {
    const animation = new RagdollAnimationController();
    const walk = animation.update({ ...grounded, velocity: { x: 0, y: 0, z: -3 } }, 1 / 60);
    const reversed = animation.update({ ...grounded, velocity: { x: 3, y: 0, z: 0 }, crouching: true }, 1 / 60);
    expect(reversed.phase).toBeGreaterThan(walk.phase);
    for (let i = 0; i < 60; i++) animation.update({ ...grounded, crouching: true }, 1 / 60);
    expect(animation.update({ ...grounded, crouching: true }, 1 / 60).pelvisOffset).toBeCloseTo(-T.kneelPelvisDrop, 3);
    const landingDrop = (speed: number) => {
      const c = new RagdollAnimationController();
      c.update({ ...grounded, grounded: false, velocity: { x: 0, y: speed, z: 0 } }, 1 / 60);
      return c.update(grounded, 1 / 60).pelvisOffset;
    };
    expect(landingDrop(-9)).toBeLessThan(landingDrop(-2));
  });

  it("layers aim without changing contacts/locomotion and prioritizes downed over airborne", () => {
    const animation = new RagdollAnimationController();
    let frame = animation.update({ ...grounded, velocity: { x: 0, y: 0, z: -3 }, aiming: true, pitch: 0.4 }, 1 / 60);
    expect(frame.state).toBe("walk");
    expect(frame.weaponRotation).toBeDefined();
    for (let i = 0; i < 60; i++) frame = animation.update({ ...grounded, downed: true, grounded: false }, 1 / 60);
    expect(frame.state).toBe("downed");
    expect(frame.pelvisOffset).toBeCloseTo(-T.downedPelvisDrop, 3);
    expect(frame.contacts.left.weight + frame.contacts.right.weight).toBe(0);
    expect(animation.update(grounded, 1 / 60).state).toBe("landing");
  });

  it("tucks both knees high during ascent and retains a bent airborne fall pose", () => {
    const animation = new RagdollAnimationController();
    let frame = animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: 5, z: 0 } }, 1 / 60);
    for (let i = 0; i < 30; i++) frame = animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: 5, z: 0 } }, 1 / 60);
    for (const side of ["left", "right"] as const) {
      expect(frame.pose[`upper-leg-${side}`]!.x).toBeCloseTo(T.jumpHipLift, 2);
      expect(frame.pose[`lower-leg-${side}`]!.x).toBeCloseTo(-T.jumpKneeBend, 2);
      const knee = frame.transforms[`lower-leg-${side}`].position.y;
      expect(knee).toBeGreaterThan(0.5);
    }
    for (let i = 0; i < 30; i++) frame = animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: -4, z: 0 } }, 1 / 60);
    expect(frame.pose["lower-leg-left"]!.x).toBeCloseTo(-T.fallKneeBend, 2);
  });

  it("compresses planted knees more for harder landings, caps compression and recovers", () => {
    const queries = {
      probe: (position: { x: number; y: number; z: number }) => ({
        id: 0, position: { ...position, y: 0 }, origin: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 }, normal: { x: 0, y: 1, z: 0 },
      }),
      resolve: (id: number, position: { x: number; y: number; z: number }, normal: { x: number; y: number; z: number }) => ({
        id, position, normal, origin: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 },
      }),
    };
    const land = (impact: number, afterCrouch = false) => {
      const controller = new RagdollAnimationController();
      if (afterCrouch) for (let i = 0; i < 30; i++) controller.update({
        ...grounded, crouching: true, velocity: { x: 0, y: 0, z: -1 },
      }, 1 / 60, queries);
      for (let i = 0; i < 30; i++) controller.update(grounded, 1 / 60, queries);
      controller.update({ ...grounded, grounded: false, velocity: { x: 0, y: -impact, z: 0 } }, 1 / 60, queries);
      let frame = controller.update(grounded, 1 / 60, queries);
      for (let i = 0; i < 5; i++) frame = controller.update(grounded, 1 / 60, queries);
      const compression = frame.pelvisOffset;
      const bend = -frame.pose["lower-leg-left"]!.x;
      expect(compression).toBeGreaterThanOrEqual(-T.landingMaxPelvisDrop);
      for (const side of ["left", "right"] as const) {
        expect(frame.contacts[side].support).toBeDefined();
        expect(frame.contacts[side].weight).toBeGreaterThan(T.acceptance.contactWeight);
        const sole = footSole(frame.transforms[`foot-${side}`]);
        const support = frame.contacts[side].support!.position;
        expect(Math.abs(sole.y - support.y)).toBeLessThanOrEqual(T.acceptance.soleHeightError);
        expect(Math.hypot(sole.x - support.x, sole.z - support.z)).toBeLessThanOrEqual(T.acceptance.footDriftMax);
      }
      for (let i = 0; i < 90; i++) frame = controller.update(grounded, 1 / 60, queries);
      expect(frame.state).toBe("idle");
      expect(frame.pelvisOffset).toBeCloseTo(-0.015, 3);
      return { compression, bend };
    };
    const low = land(2), high = land(T.landingFullImpactSpeed), extreme = land(T.landingFullImpactSpeed * 5);
    expect(high.compression).toBeLessThan(low.compression);
    expect(high.bend).toBeGreaterThan(low.bend + 0.2);
    expect(extreme.compression).toBeCloseTo(high.compression);
    expect(land(T.landingFullImpactSpeed, true).compression).toBeCloseTo(high.compression, 2);
  });

  it("does not reuse a previous fall's impact after a teleport", () => {
    const animation = new RagdollAnimationController();
    animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: -20, z: 0 } }, 1 / 60);
    expect(animation.update({ ...grounded, discontinuity: true }, 1 / 60).state).toBe("idle");
    animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: -2, z: 0 } }, 1 / 60);
    const low = animation.update(grounded, 1 / 60);
    expect(low.pelvisOffset).toBeGreaterThan(-T.landingPelvisCompression * 0.5);
  });

  it("cancels landing compression when a second jump begins", () => {
    const animation = new RagdollAnimationController();
    animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: -10, z: 0 } }, 1 / 60);
    const landed = animation.update(grounded, 1 / 60);
    const frame = animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: 5, z: 0 } }, 1 / 60);
    expect(frame.state).toBe("jump");
    expect(frame.pelvisOffset).toBeGreaterThan(landed.pelvisOffset);
    for (let i = 0; i < 8; i++) animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: 5, z: 0 } }, 1 / 60);
    expect(animation.update({ ...grounded, grounded: false, velocity: { x: 0, y: 5, z: 0 } }, 1 / 60).pelvisOffset)
      .toBeGreaterThan(landed.pelvisOffset / 3);
  });

  it("rests stationary crouch on one knee and keeps the lead foot grounded", () => {
    const animation = new RagdollAnimationController();
    let frame = animation.update({ ...grounded, crouching: true }, 1 / 60);
    for (let i = 0; i < 90; i++) frame = animation.update({ ...grounded, crouching: true }, 1 / 60);
    const leg = frame.transforms["upper-leg-right"];
    const knee = add(leg.position, rotate(leg.rotation, { x: 0, y: -0.2, z: 0 }));
    expect(knee.y).toBeGreaterThan(0.05);
    expect(knee.y).toBeLessThan(0.09);
    expect(footSole(frame.transforms["foot-left"]).y).toBeLessThan(T.acceptance.soleHeightError);
    expect(frame.pose["lower-leg-right"]!.x).toBeCloseTo(-T.kneelKneeBend, 2);
    expect(frame.pelvisOffset).toBeCloseTo(-T.kneelPelvisDrop, 3);
  });

  it("supports the downed pose on both hands and knees and releases foot contacts", () => {
    const animation = new RagdollAnimationController();
    let frame = animation.update({ ...grounded, downed: true, armed: true }, 1 / 60);
    for (let i = 0; i < 90; i++) frame = animation.update({ ...grounded, downed: true, armed: true }, 1 / 60);
    for (const side of ["left", "right"] as const) {
      const leg = frame.transforms[`upper-leg-${side}`];
      const knee = add(leg.position, rotate(leg.rotation, { x: 0, y: -0.2, z: 0 }));
      expect(knee.y).toBeGreaterThan(0.05);
      expect(knee.y).toBeLessThan(0.12);
      const hand = frame.transforms[`hand-${side}`];
      const palm = add(hand.position, rotate(hand.rotation, { x: 0, y: -0.055, z: 0 }));
      expect(palm.y).toBeGreaterThan(-T.acceptance.solePenetration);
      expect(palm.y).toBeLessThan(0.04);
      expect(frame.contacts[side].weight).toBe(0);
    }
    expect(frame.weaponRotation).toBeUndefined();
    const stomach = rotate(frame.transforms.chest.rotation, { x: 0, y: 0, z: -1 });
    expect(stomach.y).toBeLessThan(-0.9);
    for (let i = 0; i < 90; i++) frame = animation.update(grounded, 1 / 60);
    expect(frame.state).toBe("idle");
    expect(frame.transforms.pelvis.rotation.x).toBeCloseTo(0, 3);
    expect(frame.pelvisOffset).toBeCloseTo(-0.015, 3);
  });

  it("blends between one-knee idle and duck walking without discontinuous limb motion", () => {
    const animation = new RagdollAnimationController();
    const input = { ...grounded, crouching: true, position: { x: 0, y: 0, z: 0 } };
    let previous = animation.update(input, 1 / 60);
    for (let i = 0; i < 60; i++) previous = animation.update(input, 1 / 60);
    let z = 0;
    for (let i = 0; i < 120; i++) {
      const moving = i < 60;
      if (moving) z -= 1 / 60;
      const next = animation.update({
        ...input, position: { x: 0, y: 0, z }, velocity: { x: 0, y: 0, z: moving ? -1 : 0 },
      }, 1 / 60);
      for (const part of ["head", "upper-leg-right", "lower-leg-right"] as const) {
        expect(length(subtract(next.transforms[part].position, previous.transforms[part].position)), `${part}, frame ${i}`)
          .toBeLessThan(0.08);
      }
      previous = next;
    }
    expect(previous.pelvisOffset).toBeCloseTo(-T.kneelPelvisDrop, 3);
  });

  it("keeps moving crouch at idle-crouch height while leaning farther forward", () => {
    const idle = new RagdollAnimationController(), walking = new RagdollAnimationController();
    let still = idle.update({ ...grounded, crouching: true }, 1 / 60);
    let moving = walking.update({ ...grounded, crouching: true, velocity: { x: 0, y: 0, z: -1 } }, 1 / 60);
    for (let i = 0; i < 90; i++) {
      still = idle.update({ ...grounded, crouching: true }, 1 / 60);
      moving = walking.update({ ...grounded, crouching: true, velocity: { x: 0, y: 0, z: -1 } }, 1 / 60);
    }
    expect(moving.transforms.pelvis.position.y).toBeCloseTo(still.transforms.pelvis.position.y, 3);
    expect(moving.pose.chest!.x).toBeLessThan(still.pose.chest!.x);
    expect(moving.pose.chest!.x).toBeLessThan(-T.forwardTorsoLean);
  });

  it("balances crouch movement over the foot footprint and leans backward when retreating", () => {
    const animation = new RagdollAnimationController();
    const advance = { ...grounded, crouching: true, armed: true, velocity: { x: 0, y: 0, z: -1 } };
    let frame = animation.update(advance, 1 / 60);
    for (let i = 0; i < 119; i++) frame = animation.update(advance, 1 / 60);
    const feet = (frame.transforms["foot-left"].position.z + frame.transforms["foot-right"].position.z) / 2;
    expect(Math.abs(frame.transforms.pelvis.position.z - feet)).toBeLessThanOrEqual(T.acceptance.crouchHipCenterError);
    const foot = frame.transforms["foot-left"];
    const toe = footSole(foot, T.crouchToePlant);
    const heel = footSole(foot, -T.crouchToePlant);
    expect(heel.y - toe.y).toBeGreaterThan(T.acceptance.soleHeightError);
    for (let i = 0; i < 90; i++) frame = animation.update({ ...advance, crouching: false, velocity: { x: 0, y: 0, z: 1 } }, 1 / 60);
    expect(frame.pose.chest!.x).toBeGreaterThan(0);
    expect(rotate(frame.transforms.chest.rotation, { x: 0, y: 1, z: 0 }).z).toBeGreaterThan(0);
  });

  it.each([
    { ...grounded },
    { ...grounded, velocity: { x: 0, y: 0, z: -3 } },
    { ...grounded, velocity: { x: 0, y: 0, z: -7 } },
    { ...grounded, grounded: false, velocity: { x: 0, y: 5, z: 0 } },
    { ...grounded, grounded: false, velocity: { x: 0, y: -4, z: 0 } },
  ])("leans the torso forward in living movement (%j)", input => {
    const animation = new RagdollAnimationController();
    let frame = animation.update(input, 1 / 60);
    for (let i = 0; i < 60; i++) frame = animation.update(input, 1 / 60);
    expect(rotate(frame.transforms.chest.rotation, { x: 0, y: 1, z: 0 }).z).toBeLessThan(0);
  });
});
