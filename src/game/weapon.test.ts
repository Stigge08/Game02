import { describe, it, expect } from "vitest";
import { WeaponSystem, type WeaponConfig } from "./weapon";

const testWeapons: WeaponConfig[] = [
  {
    name: "Rifle",
    type: "FULL AUTO",
    magazineSize: 30,
    reserve: 90,
    fireRate: 10,
    reloadTime: 2,
    damage: 25,
  },
  {
    name: "Pistol",
    type: "SEMI AUTO",
    magazineSize: 12,
    reserve: 36,
    fireRate: 3,
    reloadTime: 1,
    damage: 15,
  },
];

describe("WeaponSystem", () => {
  it("reconciles a resumed inventory without resetting ammunition, reloads or canonical tuning", () => {
    const system = new WeaponSystem([...testWeapons, testWeapons[0], testWeapons[1]]);
    system.fire();
    system.synchronize({
      weapons: [
        { ammo: 3, reserveAmmo: 19, reloadTimer: 0.75, fireCooldown: 0.1 },
        { ammo: 2, reserveAmmo: 6, reloadTimer: 0, fireCooldown: 0.2 },
        { ammo: 0, reserveAmmo: 1, reloadTimer: 1.1, fireCooldown: 0 },
      ],
      stickyAmmo: 1, grenades: 0, selectedWeapon: 1,
    });
    expect(system.getActiveIndex()).toBe(1);
    expect(system.getAll()[0]).toMatchObject({ ammo: 3, reserveAmmo: 19, reloadTimer: 0.75, fireCooldown: 0.1, damage: 25 });
    expect(system.getActive()).toMatchObject({ ammo: 2, reserveAmmo: 6, fireCooldown: 0.2, damage: 15 });
    expect(system.getAll()[3]).toMatchObject({ ammo: 1, reloadTimer: 0 });
    expect(system.getAll()[2]).toMatchObject({ ammo: 0, reserveAmmo: 1, reloadTimer: 1.1 });
    system.switchWeapon(3);
    system.update(5);
    expect(system.getActive().ammo).toBe(1);
    expect(() => system.synchronize({ weapons: [], stickyAmmo: 0, grenades: 0, selectedWeapon: 0 })).toThrow(RangeError);
  });

  it("applies validated development tuning", () => {
    const system = new WeaponSystem(testWeapons);
    expect(system.configure(0, {
      damage: 125,
      fireRate: 12,
      reloadTime: 1,
      magazineSize: 30,
      reserve: 120,
    })).toBe(true);
    expect(system.getActive()).toMatchObject({
      damage: 125,
      fireRate: 12,
      reloadTime: 1,
      magazineSize: 30,
      reserveAmmo: 120,
    });
  });

  it("does not grant a new launcher round when its cooldown expires", () => {
    const system = new WeaponSystem([{
      name: "Launcher",
      type: "SEMI AUTO",
      magazineSize: 1,
      reserve: 0,
      fireRate: 1.25,
      reloadTime: 0,
      damage: 0,
    }]);
    expect(system.fire()).toBe(true);
    expect(system.getActive().ammo).toBe(0);
    expect(system.fire()).toBe(false);
    expect(system.needsAmmo()).toBe(false);
    expect(system.startReload()).toBe(false);
    system.update(0.8);
    expect(system.fire()).toBe(false);
  });

  it("initializes with correct weapon states", () => {
    const system = new WeaponSystem(testWeapons);
    const active = system.getActive();

    expect(active.name).toBe("Rifle");
    expect(active.ammo).toBe(30);
    expect(active.reserveAmmo).toBe(90);
    expect(active.fireCooldown).toBe(0);
    expect(active.reloadTimer).toBe(0);
  });

  it("fires a weapon and decrements ammo", () => {
    const system = new WeaponSystem(testWeapons);
    const fired = system.fire();

    expect(fired).toBe(true);
    expect(system.getActive().ammo).toBe(29);
    expect(system.getActive().fireCooldown).toBeGreaterThan(0);
  });

  it("prevents firing with empty magazine", () => {
    const system = new WeaponSystem(testWeapons);
    system.getActive().ammo = 0;

    const fired = system.fire();
    expect(fired).toBe(false);
  });

  it("prevents firing during reload", () => {
    const system = new WeaponSystem(testWeapons);
    system.getActive().reloadTimer = 1;

    const fired = system.fire();
    expect(fired).toBe(false);
  });

  it("prevents firing during fire cooldown", () => {
    const system = new WeaponSystem(testWeapons);
    system.getActive().fireCooldown = 0.1;

    const fired = system.fire();
    expect(fired).toBe(false);
  });

  it("switches weapons correctly", () => {
    const system = new WeaponSystem(testWeapons);
    const switched = system.switchWeapon(1);

    expect(switched).toBe(true);
    expect(system.getActiveIndex()).toBe(1);
    expect(system.getActive().name).toBe("Pistol");
  });

  it("cycles weapons in either direction and wraps", () => {
    const system = new WeaponSystem(testWeapons);

    expect(system.cycleWeapon(1)).toBe(true);
    expect(system.getActiveIndex()).toBe(1);
    expect(system.cycleWeapon(1)).toBe(true);
    expect(system.getActiveIndex()).toBe(0);
    expect(system.cycleWeapon(-1)).toBe(true);
    expect(system.getActiveIndex()).toBe(1);
    expect(system.cycleWeapon(0)).toBe(false);
  });

  it("excludes the Q gadget from weapon cycling and exits it in either direction", () => {
    const system = new WeaponSystem([...testWeapons, testWeapons[0]]);
    expect(system.cycleWeapon(-1, testWeapons.length)).toBe(true);
    expect(system.getActiveIndex()).toBe(1);
    expect(system.cycleWeapon(1, testWeapons.length)).toBe(true);
    expect(system.getActiveIndex()).toBe(0);
    system.switchWeapon(testWeapons.length);
    system.cycleWeapon(1, testWeapons.length);
    expect(system.getActiveIndex()).toBe(0);
    system.switchWeapon(testWeapons.length);
    system.cycleWeapon(-1, testWeapons.length);
    expect(system.getActiveIndex()).toBe(1);
  });

  it("prevents switching to same weapon", () => {
    const system = new WeaponSystem(testWeapons);
    const switched = system.switchWeapon(0);

    expect(switched).toBe(false);
    expect(system.getActiveIndex()).toBe(0);
  });

  it("starts reload when possible", () => {
    const system = new WeaponSystem(testWeapons);
    system.getActive().ammo = 15;

    const started = system.startReload();
    expect(started).toBe(true);
    expect(system.getActive().reloadTimer).toBe(2);
  });

  it("prevents reload when magazine is full", () => {
    const system = new WeaponSystem(testWeapons);

    const started = system.startReload();
    expect(started).toBe(false);
  });

  it("prevents reload with no reserve ammo", () => {
    const system = new WeaponSystem(testWeapons);
    system.getActive().ammo = 15;
    system.getActive().reserveAmmo = 0;

    const started = system.startReload();
    expect(started).toBe(false);
  });

  it("completes reload after update", () => {
    const system = new WeaponSystem(testWeapons);
    const weapon = system.getActive();
    weapon.ammo = 10;
    weapon.reserveAmmo = 50;
    weapon.reloadTimer = 2;

    system.update(2.5);

    expect(weapon.reloadTimer).toBe(0);
    expect(weapon.ammo).toBe(30);
    expect(weapon.reserveAmmo).toBe(30);
  });

  it("decrements fire cooldown during update", () => {
    const system = new WeaponSystem(testWeapons);
    system.fire();
    const initialCooldown = system.getActive().fireCooldown;

    system.update(0.05);

    expect(system.getActive().fireCooldown).toBeLessThan(initialCooldown);
  });

  it("resets all weapons", () => {
    const system = new WeaponSystem(testWeapons);
    system.fire();
    system.startReload();
    system.switchWeapon(1);

    system.reset();

    for (const weapon of system.getAll()) {
      expect(weapon.ammo).toBe(weapon.magazineSize);
      expect(weapon.reserveAmmo).toBe(weapon.reserve);
      expect(weapon.fireCooldown).toBe(0);
      expect(weapon.reloadTimer).toBe(0);
    }
    expect(system.getActiveIndex()).toBe(0);
  });

  it("cannot reload spent adhesive stock without supply", () => {
    const system = new WeaponSystem([{ name: "Sticky bombs", type: "GADGET", magazineSize: 3, reserve: 0, fireRate: 1, reloadTime: 0, damage: 0 }]);
    for (let i = 0; i < 3; i += 1) { expect(system.fire()).toBe(true); system.update(1); }
    expect(system.getActive().ammo).toBe(0);
    expect(system.startReload()).toBe(false);
    expect(system.getActive().reserveAmmo).toBe(0);
  });

  it("tracks reload completion correctly", () => {
    const system = new WeaponSystem(testWeapons);
    const weapon = system.getActive();
    weapon.ammo = 5;
    weapon.reloadTimer = 2;

    system.update(1);
    expect(weapon.reloadTimer).toBeGreaterThan(0);

    system.update(1.5);
    expect(weapon.reloadTimer).toBe(0);
    expect(weapon.ammo).toBe(30);
  });
});
