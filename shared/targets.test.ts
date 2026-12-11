import { describe, expect, it } from "vitest";
import { scaleBotDamage } from "./targets.js";

describe("bot difficulty damage", () => {
  it("scales from 0 to 100 percent, with 10 percent as the menu default", () => {
    expect(scaleBotDamage(100, 100)).toBe(100);
    expect(scaleBotDamage(100, 10)).toBe(10);
    expect(scaleBotDamage(1, 10)).toBe(1);
    expect(scaleBotDamage(100, 0)).toBe(0);
    expect(() => scaleBotDamage(100, 101)).toThrow(RangeError);
  });
});
