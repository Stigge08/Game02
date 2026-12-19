// Points per recorded unit. These awards do not affect the mode's winning conditions.
export const CONTRIBUTION_WEIGHTS = {
  kills: 100,
  assists: 40,
  damageDealt: 0.25,
  healingDone: 1,
  revives: 75,
  ammoSupplied: 0.5,
  repairsDone: 0.2,
  objectivePoints: 5,
  captures: 30,
  structureDamage: 0.1,
} as const;

export function contributionScore(stats: Readonly<Record<keyof typeof CONTRIBUTION_WEIGHTS, number>>): number {
  let total = 0;
  for (const key of Object.keys(CONTRIBUTION_WEIGHTS) as (keyof typeof CONTRIBUTION_WEIGHTS)[]) {
    total += stats[key] * CONTRIBUTION_WEIGHTS[key];
  }
  return Math.min(0xffffffff, Math.floor(total));
}
