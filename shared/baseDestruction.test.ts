import { describe, expect, it } from "vitest";
import { BASE_BRICK_IDS, baseShouldCollapse, baseStandingPercent } from "./baseDestruction.js";

describe("base destruction counter", () => {
  it("uses the exact 75% loss boundary even when the initial brick count is not divisible by four", () => {
    expect(baseShouldCollapse(26, 100)).toBe(false);
    expect(baseShouldCollapse(25, 100)).toBe(true);
    expect(baseShouldCollapse(26, 101)).toBe(false);
    expect(baseShouldCollapse(25, 101)).toBe(true);
    expect(baseStandingPercent(26, 101)).toBe(26);
    expect(baseStandingPercent(0, 101)).toBe(0);
  });

  it("gives both bases the same number of unique structural bricks", () => {
    const blue = new Set(BASE_BRICK_IDS[1]);
    const red = new Set(BASE_BRICK_IDS[2]);
    expect(blue.size).toBeGreaterThan(0);
    expect(red.size).toBe(blue.size);
    expect([...blue].some((index) => red.has(index))).toBe(false);
  });
});
