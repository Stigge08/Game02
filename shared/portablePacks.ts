export const SUPPLY_CHARGE_SECONDS = 0.5;

export const PORTABLE_PACK = {
  lifetimeSeconds: 120,
  throwSpeed: 8,
  holdDistance: 2,
  holdReach: 4.5,
} as const;

export type PackVariant = "standard" | "upgraded";
export type SupplyOrigin = { x: number; y: number; z: number };
export type PackPickupResult = "picked-up" | "unavailable" | "hands-occupied" | "out-of-range" | "blocked";
export type PackStock = {
  /** Resource units: HP for medical packs, full-loadout equivalents for ammunition. */
  readonly remainingCharges: number;
  readonly capacity: number;
  readonly supplyFraction: number;
};
