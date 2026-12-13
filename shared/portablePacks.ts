export const PORTABLE_PACK = {
  lifetimeSeconds: 120,
  throwSpeed: 8,
  holdDistance: 2,
  holdReach: 4.5,
} as const;

export type PackVariant = "standard" | "upgraded";
export type PackStock = {
  readonly remainingCharges: number;
  readonly capacity: number;
  readonly supplyFraction: number;
};
