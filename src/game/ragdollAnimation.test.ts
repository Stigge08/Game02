import { describe, expect, it } from "vitest";
import { RagdollAnimationController } from "./ragdollAnimation.js";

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
    expect(strafe.pose["upper-leg-left"]?.z).toBeLessThan(0);
    expect(strafe.pose["upper-leg-right"]?.z).toBeGreaterThan(0);
  });

  it("blends joint targets instead of snapping when movement starts", () => {
    const animation = new RagdollAnimationController();
    animation.update(grounded, 1 / 60);
    const frame = animation.update({ ...grounded, velocity: { x: 0, y: 0, z: -7 } }, 1 / 60);
    expect(frame.state).toBe("run");
    expect(Math.abs(frame.pose["upper-leg-left"]?.x ?? 0)).toBeLessThan(0.78);
    expect(Math.abs(frame.pose["upper-leg-left"]?.x ?? 0)).toBeGreaterThan(0);
  });
});
