import { describe, expect, it } from "vitest";
import { ANIMATION_SHOWCASE, SHOWCASE_LAYOUT, sampleShowcase } from "./animationShowcase.js";
import { RagdollAnimationController } from "./ragdollAnimation.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import { PLAYER_MOVEMENT_TUNING as M } from "./playerMovementTuning.js";

describe("animation inspection scenarios", () => {
  it.each([
    ["fast-walk", M.walkSpeed], ["run", M.sprintSpeed], ["run-aim", M.sprintSpeed],
    ["fast-strafe", M.walkSpeed], ["crouch-strafe", M.crouchSpeed],
  ] as const)("inspects %s at gameplay speed", (id, speed) => {
    const before = sampleShowcase(id, 0.1).input, after = sampleShowcase(id, 0.101).input;
    expect(Math.hypot(before.velocity.x, before.velocity.z)).toBeCloseTo(speed);
    expect((after.position.x - before.position.x) / 0.001).toBeCloseTo(before.velocity.x);
    expect((after.position.z - before.position.z) / 0.001).toBeCloseTo(before.velocity.z);
    expect(sampleShowcase("run-aim", 1).input.aiming).toBe(false);
    expect(sampleShowcase("run-aim", 3).input.aiming).toBe(true);
  });

  it("shows aim on/off and directional airborne lean with consistent preview velocity", () => {
    expect(sampleShowcase("aim", 0.5).input.aiming).toBe(false);
    expect(sampleShowcase("aim", 2).input.aiming).toBe(true);
    expect(sampleShowcase("aim", 3.5).input.aiming).toBe(false);
    const before = sampleShowcase("jump-directional", 0.1).input;
    const after = sampleShowcase("jump-directional", 0.10001).input;
    expect(before.grounded).toBe(false);
    expect(Math.hypot(before.velocity.x, before.velocity.z)).toBeCloseTo(M.walkSpeed);
    expect((after.position.x - before.position.x) / 0.00001).toBeCloseTo(before.velocity.x, 3);
    expect((after.position.z - before.position.z) / 0.00001).toBeCloseTo(before.velocity.z, 3);
  });

  it("moves cardinal and diagonal lanes in the labelled direction with matching velocity", () => {
    for (const id of ["walk", "back", "left", "right", "diagonal-left", "diagonal-right", "run", "crouch-walk"] as const) {
      const before = sampleShowcase(id, 0.1).input;
      const after = sampleShowcase(id, 0.101).input;
      expect((after.position.x - before.position.x) / 0.001).toBeCloseTo(before.velocity.x);
      expect((after.position.z - before.position.z) / 0.001).toBeCloseTo(before.velocity.z);
      if (id === "back") expect(before.velocity.z).toBeLessThan(0);
      if (id === "left" || id === "diagonal-left") expect(before.velocity.x).toBeGreaterThan(0);
      if (id === "right" || id === "diagonal-right") expect(before.velocity.x).toBeLessThan(0);
      if (id === "run") expect(Math.hypot(before.velocity.x, before.velocity.z)).toBeGreaterThan(T.runSpeed + T.runHysteresis);
    }
  });

  it("exercises every live controller state and produces finite poses over repeated loops", () => {
    const states = new Set<string>();
    let allTransformsFinite = true;
    for (const scenario of ANIMATION_SHOWCASE) {
      const controller = new RagdollAnimationController();
      for (let frame = 0; frame < 420; frame++) {
        const sample = sampleShowcase(scenario.id, frame / 60);
        if (sample.dead) continue;
        const result = controller.update(sample.input, 1 / 60);
        states.add(result.state);
        for (const transform of Object.values(result.transforms)) {
          allTransformsFinite &&= Object.values(transform.position).every(Number.isFinite) &&
            Object.values(transform.rotation).every(Number.isFinite);
        }
      }
    }
    expect(allTransformsFinite).toBe(true);
    expect([...states].sort()).toEqual(["crouch", "downed", "fall", "idle", "jump", "landing", "run", "walk"]);
  }, 20_000);

  it("repeats death/respawn and downed/revive without declaring gameplay outcomes", () => {
    expect(sampleShowcase("death", 1).dead).toBe(false);
    expect(sampleShowcase("death", 3).dead).toBe(true);
    expect(sampleShowcase("death", 6.1).dead).toBe(false);
    expect(sampleShowcase("downed", 3).input.downed).toBe(true);
    expect(sampleShowcase("downed", 5).input.downed).toBe(true);
    expect(sampleShowcase("downed", 0.5).dead).toBe(false);
    expect(sampleShowcase("downed", 0.5).input.downed).toBe(false);
    expect(sampleShowcase("downed", 3).dead).toBe(false);
    expect(sampleShowcase("downed", 5).dead).toBe(false);
    expect(sampleShowcase("downed", 8).dead).toBe(true);
    expect(sampleShowcase("aim", 1).input.aiming).toBe(true);
  });

  it("keeps the crouch transition preview low while reversing lean and stopping", () => {
    const duration = 2 * Math.PI * SHOWCASE_LAYOUT.travel / (T.crouchStride * 2);
    const controller = new RagdollAnimationController();
    let forwardLean = false, backwardLean = false, stopped = false;
    for (let frame = 0; frame < Math.ceil((duration + 1) * 60); frame++) {
      const sample = sampleShowcase("crouch-transitions", frame / 60);
      expect(sample.input.crouching).toBe(true);
      expect(sample.dead).toBe(false);
      const result = controller.update(sample.input, 1 / 60);
      expect(result.state).toBe("crouch");
      forwardLean ||= result.forward > 0.8 && result.pose.chest!.x < 0;
      backwardLean ||= result.forward < -0.8 && result.pose.chest!.x > 0;
      stopped ||= frame / 60 > duration && result.speed === 0;
    }
    expect({ forwardLean, backwardLean, stopped }).toEqual({ forwardLean: true, backwardLean: true, stopped: true });
    const before = sampleShowcase("crouch-transitions", 0.1).input;
    const after = sampleShowcase("crouch-transitions", 0.101).input;
    expect((after.position.z - before.position.z) / 0.001).toBeCloseTo(before.velocity.z, 2);
  });
});
