import { describe, expect, it } from "vitest";
import { ANIMATION_SHOWCASE, sampleShowcase } from "./animationShowcase.js";
import { RagdollAnimationController } from "./ragdollAnimation.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";

describe("animation inspection scenarios", () => {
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
  });

  it("repeats death/respawn and downed/revive without declaring gameplay outcomes", () => {
    expect(sampleShowcase("death", 1).dead).toBe(false);
    expect(sampleShowcase("death", 3).dead).toBe(true);
    expect(sampleShowcase("death", 6.1).dead).toBe(false);
    expect(sampleShowcase("downed", 3).input.downed).toBe(true);
    expect(sampleShowcase("downed", 5).input.downed).toBe(false);
    expect(sampleShowcase("aim", 1).input.aiming).toBe(true);
  });
});
