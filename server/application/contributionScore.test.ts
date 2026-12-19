import { expect, it } from "vitest";
import { CONTRIBUTION_WEIGHTS, contributionScore } from "./contributionScore.js";

it("awards points for each contribution and rounds only after summing", () => {
  const stats = { revivedEnemyDowns: 0, kills: 1, assists: 1, damageDealt: 51, healingDone: 10, revives: 1,
    ammoSupplied: 5, repairsDone: 4, objectivePoints: 1.5, captures: 1, structureDamage: 36 };
  const expected = Object.entries(CONTRIBUTION_WEIGHTS).reduce((sum, [key, weight]) =>
    sum + stats[key as keyof typeof CONTRIBUTION_WEIGHTS] * weight, 0);
  expect(contributionScore(stats)).toBe(Math.floor(expected));
  expect(contributionScore({ ...stats, revivedEnemyDowns: 1 }))
    .toBe(Math.floor(expected - CONTRIBUTION_WEIGHTS.kills * 0.25));
  expect(contributionScore({ ...stats, repairsDone: Number.MAX_SAFE_INTEGER })).toBe(0xffffffff);
});
