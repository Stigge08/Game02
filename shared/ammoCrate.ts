import { PORTABLE_PACK, type PackVariant } from "./portablePacks.js";

export const AMMO_CRATE = {
  ...PORTABLE_PACK,
  radius: 2,
  chargeSeconds: 2,
  capacity: { standard: 1, upgraded: 3 },
} as const;

export const STICKY_BOMB_CAPACITY = 5;
export const STICKY_RELOAD_SECONDS = 1.25;

export type AmmoCrateResult =
  | "resupplied" | "full" | "unavailable"
  | "out-of-range" | "blocked" | "depleted" | "expired" | "invalid-request" | "charging" | "interrupted";

export type AmmoSupplyMessage = {
  result: AmmoCrateResult;
  remaining: number;
  capacity: number;
  reserves?: number[];
  stickyAmmo?: number;
  progress?: number;
};

export type RefillableWeapon = {
  ammo: number;
  reserveAmmo: number;
  magazineSize: number;
  reserve: number;
  reloadTimer: number;
  unlimitedAmmo?: boolean;
  refillOnReload?: boolean;
};

export function needsAmmunition(weapons: readonly RefillableWeapon[]): boolean {
  return weapons.some((weapon) => !weapon.unlimitedAmmo && (weapon.reserveAmmo < weapon.reserve ||
    (weapon.refillOnReload && weapon.ammo < weapon.magazineSize)));
}

/** Returns spent loadout-equivalents; loaded firearm magazines and cooldowns are untouched. */
export function refillAmmunition(weapons: readonly RefillableWeapon[], availableSupply = Infinity): number {
  if (Number.isNaN(availableSupply) || availableSupply < 0) throw new RangeError("Invalid ammunition supply");
  const capacity = weapons.reduce((total, weapon) => total + (weapon.unlimitedAmmo ? 0
    : weapon.reserve + (weapon.refillOnReload ? weapon.magazineSize : 0)), 0);
  if (capacity === 0) return 0;
  let rounds = Math.floor(availableSupply * capacity + 1e-8), restored = 0;
  for (const weapon of weapons) {
    if (weapon.unlimitedAmmo) continue;
    if (weapon.refillOnReload && weapon.ammo < weapon.magazineSize) {
      const count = Math.min(weapon.magazineSize - weapon.ammo, rounds);
      weapon.ammo += count;
      rounds -= count;
      restored += count;
      if (count > 0) weapon.reloadTimer = 0;
    }
    if (weapon.reserveAmmo < weapon.reserve) {
      const count = Math.min(weapon.reserve - weapon.reserveAmmo, rounds);
      weapon.reserveAmmo += count;
      rounds -= count;
      restored += count;
    }
  }
  return Math.min(availableSupply, restored / capacity);
}

export class AmmoCrateStock {
  private spent = 0;
  private age = 0;

  constructor(readonly variant: PackVariant) {}

  get capacity(): number { return AMMO_CRATE.capacity[this.variant]; }
  get remainingCharges(): number { return Math.max(0, this.capacity - this.spent); }
  get supplyFraction(): number { return this.remainingCharges / this.capacity; }

  step(delta: number): boolean {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid ammunition crate timestep");
    this.age += delta;
    return this.age >= AMMO_CRATE.lifetimeSeconds;
  }

  use(refill: (available: number) => number): AmmoCrateResult {
    if (this.age >= AMMO_CRATE.lifetimeSeconds) return "expired";
    if (this.remainingCharges === 0) return "depleted";
    const spent = refill(this.remainingCharges);
    if (!Number.isFinite(spent) || spent < 0 || spent > this.remainingCharges) throw new RangeError("Invalid ammunition consumption");
    if (spent === 0) return "full";
    this.spent = Math.min(this.capacity, this.spent + spent);
    if (this.remainingCharges < 1e-8) this.spent = this.capacity;
    return "resupplied";
  }
}
