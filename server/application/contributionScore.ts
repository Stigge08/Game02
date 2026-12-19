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

export const REVIVED_KILL_POINT_REDUCTION = 0.25;

type ContributionStats = Readonly<Record<keyof typeof CONTRIBUTION_WEIGHTS, number> & { revivedEnemyDowns: number }>;

export function contributionScore(stats: ContributionStats): number {
  let total = 0;
  for (const key of Object.keys(CONTRIBUTION_WEIGHTS) as (keyof typeof CONTRIBUTION_WEIGHTS)[]) {
    total += stats[key] * CONTRIBUTION_WEIGHTS[key];
  }
  total -= stats.revivedEnemyDowns * CONTRIBUTION_WEIGHTS.kills * REVIVED_KILL_POINT_REDUCTION;
  return Math.max(0, Math.min(0xffffffff, Math.floor(total)));
}
