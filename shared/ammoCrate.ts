import { PORTABLE_PACK, type PackVariant } from "./portablePacks.js";

export const AMMO_CRATE = {
  ...PORTABLE_PACK,
  radius: 2,
  charges: { standard: 1, upgraded: 3 },
} as const;

export const STICKY_BOMB_CAPACITY = 5;

export type AmmoCrateResult =
  | "resupplied" | "full" | "already-served" | "unavailable"
  | "out-of-range" | "blocked" | "depleted" | "expired" | "invalid-request";

export type AmmoSupplyMessage = {
  result: AmmoCrateResult;
  remaining: number;
  capacity: number;
  reserves?: number[];
  stickyAmmo?: number;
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

/** Refill finite stock only; loaded firearm magazines and cooldowns are untouched. */
export function refillAmmunition(weapons: readonly RefillableWeapon[]): boolean {
  let changed = false;
  for (const weapon of weapons) {
    if (weapon.unlimitedAmmo) continue;
    if (weapon.refillOnReload && weapon.ammo < weapon.magazineSize) {
      weapon.ammo = weapon.magazineSize;
      weapon.reloadTimer = 0;
      changed = true;
    }
    if (weapon.reserveAmmo < weapon.reserve) {
      weapon.reserveAmmo = weapon.reserve;
      changed = true;
    }
  }
  return changed;
}

export class AmmoCrateStock {
  private readonly served = new Set<string>();
  private age = 0;

  constructor(readonly variant: PackVariant) {}

  get capacity(): number { return AMMO_CRATE.charges[this.variant]; }
  get remainingCharges(): number { return this.capacity - this.served.size; }
  get supplyFraction(): number { return this.remainingCharges / this.capacity; }

  step(delta: number): boolean {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid ammunition crate timestep");
    this.age += delta;
    return this.age >= AMMO_CRATE.lifetimeSeconds;
  }

  use(playerId: string, refill: () => boolean): AmmoCrateResult {
    if (this.age >= AMMO_CRATE.lifetimeSeconds) return "expired";
    if (this.served.has(playerId)) return "already-served";
    if (this.remainingCharges === 0) return "depleted";
    if (!refill()) return "full";
    this.served.add(playerId);
    return "resupplied";
  }
}
