import { describe, expect, it } from "vitest";
import { WEAPON_CATALOGUE, getWeaponDefinition } from "./weapons.js";
import { SHOT_RANGE, WEAPON_RULES } from "./protocol.js";

describe("shared weapon catalogue", () => {
  it("defines unique stable ids and model references", () => {
    const ids = WEAPON_CATALOGUE.map((weapon) => weapon.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const weapon of WEAPON_CATALOGUE) {
      expect(weapon.modelId).toBeTruthy();
      expect(weapon.name).toBeTruthy();
    }
  });

  it("contains complete, valid gameplay definitions", () => {
    for (const weapon of WEAPON_CATALOGUE) {
      expect(weapon.damage).toBeGreaterThanOrEqual(0);
      expect(weapon.fireRate).toBeGreaterThan(0);
      expect(weapon.magazineSize).toBeGreaterThan(0);
      expect(weapon.reserve).toBeGreaterThanOrEqual(0);
      expect(weapon.reloadTime).toBeGreaterThanOrEqual(0);
      expect(weapon.effectiveRange).toBeGreaterThan(0);
      expect(weapon.boxImpulse).toBeGreaterThanOrEqual(0);
      expect(["semi-auto", "burst", "full-auto"]).toContain(weapon.fireMode);
    }
  });

  it("looks up weapons by stable id", () => {
    expect(getWeaponDefinition("arc-carbine")?.name).toBe("ARC CARBINE");
    expect(getWeaponDefinition("missing-weapon")).toBeUndefined();
  });

  it("keeps authoritative server shot rules aligned with catalogue order and values", () => {
    expect(WEAPON_RULES).toHaveLength(WEAPON_CATALOGUE.length);
    expect(SHOT_RANGE).toBe(WEAPON_CATALOGUE[0].effectiveRange);
    expect(WEAPON_RULES).toEqual(WEAPON_CATALOGUE.map((weapon) => ({
      name: weapon.name,
      damage: weapon.damage,
      shotsPerSecond: weapon.fireRate,
      boxImpulse: weapon.boxImpulse,
    })));
  });
});
