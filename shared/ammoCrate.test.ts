import { describe, expect, it, vi } from "vitest";
import { AMMO_CRATE, AmmoCrateStock, refillAmmunition, stationSupplyPoint, STICKY_BOMB_CAPACITY, SUPPLY_STATION_SIZE } from "./ammoCrate.js";
import { WeaponSystem } from "../src/game/weapon.js";
import { WEAPON_CATALOGUE } from "./weapons.js";

describe("ammunition crate stock", () => {
  it("places supply interaction origins relative to the authored station height", () => {
    expect(stationSupplyPoint({ id: "station", x: 2, y: 3, z: -4 })).toEqual({
      x: 2, y: 3 + SUPPLY_STATION_SIZE[1] + 0.02, z: -4,
    });
  });

  it.each(["standard", "upgraded"] as const)("spends proportional %s stock and allows repeat resupply", (variant) => {
    const stock = new AmmoCrateStock(variant);
    const weapon = { ammo: 10, reserveAmmo: 95, magazineSize: 10, reserve: 100, reloadTimer: 0 };
    const refill = (available: number) => refillAmmunition([weapon], available);
    expect(stock.use(() => 0)).toBe("full");
    expect(stock.remainingCharges).toBe(stock.capacity);
    expect(stock.use(refill)).toBe("resupplied");
    expect(weapon.reserveAmmo).toBe(weapon.reserve);
    expect(stock.remainingCharges).toBeCloseTo(AMMO_CRATE.capacity[variant] - 0.05);
    weapon.reserveAmmo = 98;
    expect(stock.use(refill)).toBe("resupplied");
    expect(stock.remainingCharges).toBeCloseTo(stock.capacity - 0.07);
    expect(stock.use(refill)).toBe("full");
  });

  it("limits the last refill to actual stock and removes floating-point remnants", () => {
    const stock = new AmmoCrateStock("standard");
    const weapon = { ammo: 10, reserveAmmo: 5, magazineSize: 10, reserve: 100, reloadTimer: 1 };
    const refill = (available: number) => refillAmmunition([weapon], available);
    stock.use(refill);
    weapon.reserveAmmo = 0;
    expect(stock.use(refill)).toBe("resupplied");
    expect(weapon.reserveAmmo).toBe(5);
    expect(stock.remainingCharges).toBe(0);
    expect(stock.use(refill)).toBe("depleted");
    for (const invalid of [-1, NaN, 2]) expect(() => new AmmoCrateStock("standard").use(() => invalid)).toThrow(RangeError);
  });

  it("expires without granting ammunition or allowing invalid timesteps", () => {
    const stock = new AmmoCrateStock("upgraded");
    const refill = vi.fn(() => 1);
    expect(stock.step(AMMO_CRATE.lifetimeSeconds)).toBe(true);
    expect(stock.use(refill)).toBe("expired");
    expect(refill).not.toHaveBeenCalled();
    expect(() => stock.step(NaN)).toThrow(RangeError);
  });

  it("does not strand stock after repeated fractional single-round top-ups", () => {
    const stock = new AmmoCrateStock("standard");
    const weapon = { ammo: 1, reserveAmmo: 0, magazineSize: 1, reserve: 7, reloadTimer: 0 };
    for (let round = 0; round < weapon.reserve; round++) {
      weapon.reserveAmmo = weapon.reserve - 1;
      expect(stock.use((available) => refillAmmunition([weapon], available))).toBe("resupplied");
      expect(weapon.reserveAmmo).toBe(weapon.reserve);
    }
    expect(stock.remainingCharges).toBe(0);
  });

  it("refills firearm reserves and finite explosives without loading magazines or resetting cooldowns", () => {
    const weapons = new WeaponSystem(WEAPON_CATALOGUE).getAll();
    for (const weapon of weapons) {
      weapon.ammo -= 2;
      weapon.reserveAmmo -= 3;
      weapon.reloadTimer = weapon.reloadTime;
      weapon.fireCooldown = 1;
    }
    const magazines = weapons.map((weapon) => weapon.ammo);
    const sticky = { ammo: 0, reserveAmmo: 0, reserve: 0, magazineSize: STICKY_BOMB_CAPACITY, refillCarried: true };
    const launcher = { ammo: 0, reserveAmmo: 0, reserve: 1, magazineSize: 1, reloadTimer: 0, fireCooldown: 1 };
    expect(refillAmmunition([...weapons, sticky, launcher])).toBeGreaterThan(0);
    expect(weapons.map((weapon) => weapon.ammo)).toEqual(magazines);
    expect(weapons.map((weapon) => weapon.reserveAmmo)).toEqual(WEAPON_CATALOGUE.map((weapon) => weapon.reserve));
    expect(weapons.every((weapon) => weapon.reloadTimer === weapon.reloadTime && weapon.fireCooldown === 1)).toBe(true);
    expect(sticky.ammo).toBe(STICKY_BOMB_CAPACITY);
    expect(launcher).toMatchObject({ ammo: 0, reserveAmmo: 1, fireCooldown: 1 });
    expect(refillAmmunition([...weapons, sticky, launcher])).toBe(0);
  });
});
