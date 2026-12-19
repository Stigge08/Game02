import { expect, it } from "vitest";
import { CONTRIBUTION_WEIGHTS, contributionScore } from "./contributionScore.js";

it("awards points for each contribution and rounds only after summing", () => {
  const stats = { kills: 1, assists: 1, damageDealt: 51, healingDone: 10, revives: 1,
    ammoSupplied: 5, repairsDone: 4, objectivePoints: 1.5, captures: 1, structureDamage: 36 };
  const expected = Object.entries(stats).reduce((sum, [key, count]) =>
    sum + count * CONTRIBUTION_WEIGHTS[key as keyof typeof CONTRIBUTION_WEIGHTS], 0);
  expect(contributionScore(stats)).toBe(Math.floor(expected));
  expect(contributionScore({ ...stats, repairsDone: Number.MAX_SAFE_INTEGER })).toBe(0xffffffff);
});
