import { describe, expect, it } from "vitest";
import { applyBarrelDamage, BARRELS, BARREL_RULES } from "./barrels";

describe("barrel definitions", () => {
  it("defines one wooden and one explosive barrel with distinct profiles", () => {
    expect(BARRELS.map((barrel) => barrel.kind)).toEqual(["wooden", "explosive", "explosive"]);
    expect(BARREL_RULES.explosive.blastRadius).toBeGreaterThan(0);
    expect(BARREL_RULES.explosive.maxHealth).toBeLessThan(BARREL_RULES.wooden.maxHealth);
  });

  it("clamps damage at zero and ignores invalid or non-positive damage", () => {
    expect(applyBarrelDamage(100, 25)).toBe(75);
    expect(applyBarrelDamage(10, 25)).toBe(0);
    expect(applyBarrelDamage(100, 0)).toBe(100);
    expect(applyBarrelDamage(100, Number.NaN)).toBe(100);
  });
});
