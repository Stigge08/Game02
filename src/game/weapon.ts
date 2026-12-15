import type { InventorySnapshot } from "../../shared/session.js";
import { PERSONAL_WEAPONS, STICKY_BOMB_INDEX } from "../../shared/weapons.js";

export type WeaponConfig = {
  name: string;
  type: string;
  magazineSize: number;
  reserve: number;
  fireRate: number;
  reloadTime: number;
  damage: number;
};

export type WeaponState = WeaponConfig & {
  ammo: number;
  reserveAmmo: number;
  fireCooldown: number;
  reloadTimer: number;
};

export type WeaponTune = Partial<Pick<WeaponConfig,
  "magazineSize" | "reserve" | "fireRate" | "reloadTime" | "damage"
>>;

/**
 * WeaponSystem manages weapon state and logic for a player.
 * This module is designed to be multiplayer-ready: all state is serializable,
 * and logic is deterministic and can run on both client and server.
 */
export class WeaponSystem {
  private weapons: WeaponState[] = [];
  private activeIndex: number = 0;

  constructor(configs: readonly WeaponConfig[]) {
    this.weapons = configs.map((config) => this.freshWeapon(config));
  }

  private freshWeapon(config: WeaponConfig): WeaponState {
    return {
      ...config,
      ammo: config.magazineSize,
      reserveAmmo: config.reserve,
      fireCooldown: 0,
      reloadTimer: 0,
    };
  }

  equip(index: number, config: WeaponConfig): boolean {
    const previous = this.weapons[index];
    if (!previous) throw new RangeError(`Unknown weapon slot ${index}`);
    if (previous.name === config.name) return false;
    this.weapons[index] = this.freshWeapon(config);
    return true;
  }

  /**
   * Get the currently active weapon.
   */
  getActive(): WeaponState {
    return this.weapons[this.activeIndex];
  }

  /**
   * Get all weapons in the system.
   */
  getAll(): WeaponState[] {
    return this.weapons;
  }

  /**
   * Get the index of the currently active weapon.
   */
  getActiveIndex(): number {
    return this.activeIndex;
  }

  synchronize(snapshot: InventorySnapshot): void {
    if (snapshot.weapons.length !== PERSONAL_WEAPONS.length || this.weapons.length <= STICKY_BOMB_INDEX) {
      throw new RangeError("Server inventory does not match the client catalogue");
    }
    snapshot.weapons.forEach((state, index) => Object.assign(this.weapons[index], state));
    this.weapons[STICKY_BOMB_INDEX].ammo = snapshot.stickyAmmo;
    if (snapshot.selectedWeapon >= 0) this.switchWeapon(snapshot.selectedWeapon);
  }

  configure(index: number, tune: WeaponTune): boolean {
    if (!Number.isInteger(index) || index < 0 || index >= this.weapons.length) {
      return false;
    }
    const weapon = this.weapons[index];
    if (tune.fireRate !== undefined &&
        (!Number.isFinite(tune.fireRate) || tune.fireRate <= 0)) return false;
    if (tune.reloadTime !== undefined &&
        (!Number.isFinite(tune.reloadTime) || tune.reloadTime < 0)) return false;
    if (tune.damage !== undefined &&
        (!Number.isFinite(tune.damage) || tune.damage < 0)) return false;
    if (tune.magazineSize !== undefined &&
        (!Number.isInteger(tune.magazineSize) || tune.magazineSize <= 0)) return false;
    if (tune.reserve !== undefined &&
        (!Number.isInteger(tune.reserve) || tune.reserve < 0)) return false;

    Object.assign(weapon, tune);
    weapon.ammo = tune.magazineSize === undefined
      ? weapon.ammo
      : Math.min(weapon.ammo, weapon.magazineSize);
    weapon.reserveAmmo = tune.reserve === undefined
      ? weapon.reserveAmmo
      : tune.reserve;
    return true;
  }

  /**
   * Switch to a different weapon by index.
   */
  switchWeapon(index: number): boolean {
    if (index < 0 || index >= this.weapons.length || index === this.activeIndex) {
      return false;
    }
    this.activeIndex = index;
    return true;
  }

  /** Cycles regular weapon slots, optionally excluding later gadget slots. */
  cycleWeapon(direction: number, weaponCount = this.weapons.length): boolean {
    if (!Number.isFinite(direction) || direction === 0 || !Number.isInteger(weaponCount) ||
      weaponCount < 1 || weaponCount > this.weapons.length) {
      return false;
    }
    const offset = direction > 0 ? 1 : -1;
    const next = this.activeIndex >= weaponCount
      ? direction > 0 ? 0 : weaponCount - 1
      : (this.activeIndex + offset + weaponCount) % weaponCount;
    return this.switchWeapon(next);
  }

  /**
   * Attempt to fire the current weapon.
   * Returns true if the shot was fired, false otherwise.
   */
  fire(): boolean {
    const weapon = this.getActive();
    if (
      weapon.reloadTimer > 0 ||
      weapon.fireCooldown > 0 ||
      weapon.ammo <= 0
    ) {
      return false;
    }
    weapon.ammo -= 1;
    weapon.fireCooldown = 1 / weapon.fireRate;
    return true;
  }

  /**
   * Check if the weapon needs ammunition.
   */
  needsAmmo(): boolean {
    const weapon = this.getActive();
    return weapon.ammo === 0 && weapon.reserveAmmo > 0;
  }

  /**
   * Check if the weapon can reload.
   */
  canReload(): boolean {
    const weapon = this.getActive();
    return (
      weapon.reloadTimer === 0 &&
      weapon.ammo < weapon.magazineSize &&
      weapon.reserveAmmo > 0
    );
  }

  /**
   * Start reloading the current weapon.
   */
  startReload(): boolean {
    if (!this.canReload()) {
      return false;
    }
    const weapon = this.getActive();
    weapon.reloadTimer = weapon.reloadTime;
    return true;
  }

  /**
   * Finish reloading the current weapon.
   * Called internally by update() after reloadTimer expires.
   */
  private finishReload(): void {
    const weapon = this.getActive();
    const reloadedAmmo = Math.min(weapon.magazineSize - weapon.ammo, weapon.reserveAmmo);
    weapon.ammo += reloadedAmmo;
    weapon.reserveAmmo -= reloadedAmmo;
    weapon.reloadTimer = 0;
  }

  /**
   * Update the weapon system state over time.
   * Call this every frame with delta time in seconds.
   */
  update(delta: number): void {
    const weapon = this.getActive();

    if (weapon.fireCooldown > 0) {
      weapon.fireCooldown = Math.max(0, weapon.fireCooldown - delta);
    }

    if (weapon.reloadTimer > 0) {
      weapon.reloadTimer -= delta;
      if (weapon.reloadTimer <= 0) {
        this.finishReload();
      }
    }
  }

  /**
   * Reset all weapons to their initial state.
   * Useful for respawning or starting a new round.
   */
  reset(): void {
    this.activeIndex = 0;
    for (const weapon of this.weapons) {
      weapon.ammo = weapon.magazineSize;
      weapon.reserveAmmo = weapon.reserve;
      weapon.fireCooldown = 0;
      weapon.reloadTimer = 0;
    }
  }
}
