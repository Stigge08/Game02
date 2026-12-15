import { describe, expect, it, vi } from "vitest";
import { PlayerState } from "../../shared/gameState.js";
import { SoldierProtection } from "./soldierProtection.js";

const contact = (y: number, x = 0) => ({
  point: { x, y, z: 0.35 }, direction: { x: 0, y: 0, z: -1 }, shooterId: "shooter",
});

describe("soldier protection", () => {
  it.each([
    ["medic", 90], ["recon", 90], ["assault", 80], ["engineer", 80], ["support", 70],
  ])("reduces only torso firearm damage for %s", (classId, expectedDamage) => {
    const soldier = new PlayerState({ id: "soldier", classId });
    const protection = new SoldierProtection();
    protection.equipHelmet(soldier);
    expect(protection.resolve(soldier, 100, contact(1.25)).damage).toBeCloseTo(expectedDamage);
    expect(protection.resolve(soldier, 100, contact(1.25, 0.25)).damage).toBe(100);
    expect(protection.resolve(soldier, 100, contact(0.5)).damage).toBe(100);
    expect(soldier.helmetEquipped).toBe(true);
  });

  it("rolls once per helmet, applies the bounded reduction only once, and equips a fresh helmet on spawn", () => {
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0).mockReturnValueOnce(1 - Number.EPSILON);
    try {
      const soldier = new PlayerState({ id: "soldier", classId: "support", health: 75 });
      const protection = new SoldierProtection();
      protection.equipHelmet(soldier);
      expect(protection.resolve(soldier, 100, contact(1.25)).damage).toBeCloseTo(70);
      const first = protection.resolve(soldier, 100, contact(1.6));
      expect(first.damage).toBeCloseTo(35);
      expect(first.knockoff).toMatchObject({ classId: "support", point: { x: 0, y: 1.6 } });
      expect(soldier.helmetEquipped).toBe(false);
      expect(protection.resolve(soldier, 6, contact(1.6))).toEqual({ damage: 75 });
      expect(random).toHaveBeenCalledTimes(1);
      protection.equipHelmet(soldier);
      expect(soldier.helmetEquipped).toBe(true);
      expect(protection.resolve(soldier, 100, contact(1.6)).damage).toBeCloseTo(15);
      expect(random).toHaveBeenCalledTimes(2);
    } finally { random.mockRestore(); }
  });

  it("places crouched head and torso zones below the standing head", () => {
    const protection = new SoldierProtection();
    const soldier = new PlayerState({ id: "soldier", crouching: true });
    protection.equipHelmet(soldier);
    expect(protection.resolve(soldier, 100, contact(1.6))).toEqual({ damage: 100 });
    expect(protection.resolve(soldier, 100, contact(0.85)).damage).toBeCloseTo(80);
    expect(protection.resolve(soldier, 100, contact(1.08)).knockoff).toBeDefined();
  });
});
