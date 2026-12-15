import { describe, expect, it, vi } from "vitest";
import { BARRELS, EXPLOSIVE_BARREL, ExplosiveBarrels } from "./barrels.js";
import { WEAPON_CATALOGUE } from "./weapons.js";

describe("explosive barrels", () => {
  const boxes = [{}, { barrel: "wooden" as const }, { barrel: "explosive" as const }];

  it("only tracks explosive barrels; plain boxes and standard barrels never take damage", () => {
    const barrels = new ExplosiveBarrels(boxes);
    expect(barrels.damage(0, 500)).toBeUndefined();
    expect(barrels.damage(1, 500)).toBeUndefined();
    expect(barrels.step(1)).toEqual([]);
    expect(BARRELS.filter((barrel) => barrel.barrel === "explosive").length).toBeGreaterThan(1);
  });

  it("supports dynamic explosive barrels and clears their state when dynamic props reset", () => {
    const barrels = new ExplosiveBarrels(boxes);
    barrels.register(3);
    expect(barrels.damage(3, 75)).toBe(EXPLOSIVE_BARREL.maxHealth - 75);
    expect(barrels.isBurning(3)).toBe(true);
    barrels.removeFrom(3);
    expect(barrels.damage(3, 75)).toBeUndefined();
    barrels.register(3);
    expect(barrels.damage(3, 75)).toBe(EXPLOSIVE_BARREL.maxHealth - 75);
    expect(barrels.isBurning(3)).toBe(true);
  });

  it("survives one firearm hit and detonates once when its threshold is reached", () => {
    for (const rule of WEAPON_CATALOGUE) {
      const barrels = new ExplosiveBarrels(boxes);
      const afterOne = barrels.damage(2, rule.damage)!;
      expect(afterOne).toBeGreaterThan(0);
      expect(barrels.step(1 / 60)).toEqual([]);
      const lethalShot = Math.ceil(EXPLOSIVE_BARREL.maxHealth / rule.damage);
      for (let shot = 2; shot <= lethalShot; shot++) {
        expect(barrels.damage(2, rule.damage)).toBe(Math.max(0, EXPLOSIVE_BARREL.maxHealth - shot * rule.damage));
      }
      expect(barrels.step(1 / 60)).toEqual([2]);
      expect(barrels.damage(2, rule.damage)).toBe(0);
      expect(barrels.step(1)).toEqual([]);
    }
  });

  it("starts burning on a surviving hit and explodes when the burn runs out", () => {
    const barrels = new ExplosiveBarrels(boxes);
    expect(barrels.isBurning(2)).toBe(false);
    expect(barrels.remainingBurnSeconds(2)).toBe(0);
    barrels.damage(2, 10);
    expect(barrels.isBurning(2)).toBe(true);
    expect(barrels.remainingBurnSeconds(2)).toBe(EXPLOSIVE_BARREL.burnSeconds);
    expect(barrels.step(EXPLOSIVE_BARREL.burnSeconds - 0.1)).toEqual([]);
    expect(barrels.remainingBurnSeconds(2)).toBeCloseTo(0.1);
    expect(barrels.step(0.2)).toEqual([2]);
    expect(barrels.isBurning(2)).toBe(false);
    expect(barrels.damage(2, 10)).toBe(0);
  });

  it("burns faster with more damage; lethal firearm damage keeps its immediate fuse", () => {
    const barrels = new ExplosiveBarrels(boxes);
    barrels.damage(2, 10);
    const additionalDamage = 75;
    barrels.damage(2, additionalDamage);
    const remainingBurn =
      EXPLOSIVE_BARREL.burnSeconds -
      additionalDamage * EXPLOSIVE_BARREL.burnSecondsPerDamage;
    expect(barrels.step(remainingBurn - 0.1)).toEqual([]);
    expect(barrels.step(0.2)).toEqual([2]);

    const shot = new ExplosiveBarrels(boxes);
    shot.damage(2, 75);
    expect(shot.damage(2, EXPLOSIVE_BARREL.maxHealth - 75)).toBe(0);
    expect(shot.isBurning(2)).toBe(false);
    expect(shot.step(1 / 60)).toEqual([2]);
  });

  it("shortens an already-critical fuse by 1/25 second per additional damage point", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const barrels = new ExplosiveBarrels(boxes);
      barrels.damage(2, EXPLOSIVE_BARREL.maxHealth, 0, true);
      expect(barrels.step(0.5)).toEqual([]);
      expect(barrels.remainingBurnSeconds(2)).toBeCloseTo(0.5);
      barrels.damage(2, 25);
      expect(barrels.remainingBurnSeconds(2)).toBe(0);
      expect(barrels.step(1 / 60)).toEqual([2]);
    } finally {
      random.mockRestore();
    }
  });

  it("puts lethal blast damage into a randomized critical burning fuse and ignores invalid damage", () => {
    const barrels = new ExplosiveBarrels(boxes);
    expect(barrels.damage(2, Number.NaN)).toBe(EXPLOSIVE_BARREL.maxHealth);
    expect(barrels.damage(2, -10)).toBe(EXPLOSIVE_BARREL.maxHealth);
    expect(barrels.damage(2, EXPLOSIVE_BARREL.maxHealth, 0, true)).toBe(1);
    expect(barrels.isBurning(2)).toBe(true);
    expect(barrels.step(EXPLOSIVE_BARREL.criticalFuseMinSeconds - 0.01)).toEqual([]);
    expect(barrels.step(EXPLOSIVE_BARREL.criticalFuseMaxSeconds)).toEqual([2]);
    expect(barrels.isBurning(2)).toBe(false);
  });

  it("keeps fresh stacked barrels intact through a point-blank blast and separates simultaneous follow-ups", () => {
    const barrels = new ExplosiveBarrels(boxes);
    barrels.register(3);
    barrels.register(4);
    for (const index of [2, 3, 4]) {
      expect(barrels.damage(index, EXPLOSIVE_BARREL.blastDamage, 0, true)).toBeGreaterThan(1);
    }
    expect(barrels.step(EXPLOSIVE_BARREL.blastBurnSeconds - 0.01)).toEqual([]);
    expect(barrels.step(0.02)).toEqual([2]);
    // Even another blast reaching both pending barrels cannot make them go off together.
    for (const index of [3, 4]) barrels.damage(index, EXPLOSIVE_BARREL.blastDamage, 0, true);
    expect(barrels.step(EXPLOSIVE_BARREL.chainSpacingSeconds / 2)).toEqual([]);
    expect(barrels.step(2)).toHaveLength(1);
    expect(barrels.step(EXPLOSIVE_BARREL.chainSpacingSeconds / 2)).toEqual([]);
    expect(barrels.step(EXPLOSIVE_BARREL.chainSpacingSeconds)).toHaveLength(1);
  });
});
