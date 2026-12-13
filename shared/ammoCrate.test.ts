import { describe, expect, it, vi } from "vitest";
import { AMMO_CRATE, AmmoCrateStock, refillAmmunition, STICKY_BOMB_CAPACITY } from "./ammoCrate.js";
import { WeaponSystem } from "../src/game/weapon.js";
import { WEAPON_CATALOGUE } from "./weapons.js";

describe("ammunition crate stock", () => {
  it.each(["standard", "upgraded"] as const)("limits %s refills to unique players without charging full ammunition", (variant) => {
    const stock = new AmmoCrateStock(variant);
    const refill = vi.fn(() => true);
    expect(stock.use("full", () => false)).toBe("full");
    expect(stock.remainingCharges).toBe(stock.capacity);
    for (let index = 0; index < stock.capacity; index++) {
      expect(stock.use(`player-${index}`, refill)).toBe("resupplied");
      expect(stock.use(`player-${index}`, refill)).toBe("already-served");
    }
    expect(refill).toHaveBeenCalledTimes(AMMO_CRATE.charges[variant]);
    expect(stock.supplyFraction).toBe(0);
    expect(stock.use("extra", refill)).toBe("depleted");
    expect(new AmmoCrateStock(variant).use("player-0", refill)).toBe("resupplied");
  });

  it("expires without granting ammunition or allowing invalid timesteps", () => {
    const stock = new AmmoCrateStock("upgraded");
    const refill = vi.fn(() => true);
    expect(stock.step(AMMO_CRATE.lifetimeSeconds)).toBe(true);
    expect(stock.use("player", refill)).toBe("expired");
    expect(refill).not.toHaveBeenCalled();
    expect(() => stock.step(NaN)).toThrow(RangeError);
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
    const sticky = { ammo: 0, reserveAmmo: 0, reserve: 0, magazineSize: STICKY_BOMB_CAPACITY, reloadTimer: 1, fireCooldown: 1, refillOnReload: true };
    const launcher = { ammo: 1, reserveAmmo: 0, reserve: 0, magazineSize: 1, reloadTimer: 0, fireCooldown: 1, unlimitedAmmo: true };
    expect(refillAmmunition([...weapons, sticky, launcher])).toBe(true);
    expect(weapons.map((weapon) => weapon.ammo)).toEqual(magazines);
    expect(weapons.map((weapon) => weapon.reserveAmmo)).toEqual(WEAPON_CATALOGUE.map((weapon) => weapon.reserve));
    expect(weapons.every((weapon) => weapon.reloadTimer === weapon.reloadTime && weapon.fireCooldown === 1)).toBe(true);
    expect(sticky).toMatchObject({ ammo: STICKY_BOMB_CAPACITY, reloadTimer: 0, fireCooldown: 1 });
    expect(launcher).toMatchObject({ ammo: 1, fireCooldown: 1 });
    expect(refillAmmunition([...weapons, sticky, launcher])).toBe(false);
  });
});
