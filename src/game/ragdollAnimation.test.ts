import { describe, expect, it } from "vitest";
import { RagdollAnimationController } from "./ragdollAnimation.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";

const grounded = { velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true };

describe("ragdoll locomotion animation", () => {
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
    expect(animation.update({ ...grounded, crouching: true }, 1 / 60).pelvisOffset).toBeCloseTo(-T.crouchPelvisDrop, 3);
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
    expect(frame.pelvisOffset).toBeLessThan(-0.4);
    expect(frame.contacts.left.weight + frame.contacts.right.weight).toBe(0);
    expect(animation.update(grounded, 1 / 60).state).toBe("landing");
  });
});
