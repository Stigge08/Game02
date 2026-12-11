// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  acceptExplosiveRequest,
  acceptFireRequest,
} from "./combatRules.js";

describe("server combat rules", () => {
  it("accepts the first fire request and applies the fire-rate tolerance", () => {
    expect(acceptFireRequest(undefined, 1000, 8, 0.8)).toBe(true);
    expect(acceptFireRequest(1000, 1099, 8, 0.8)).toBe(false);
    expect(acceptFireRequest(1000, 1100, 8, 0.8)).toBe(true);
  });

  it("accepts the first explosive and applies its cooldown tolerance", () => {
    expect(acceptExplosiveRequest(undefined, 1000, 1.2, 0.8)).toBe(true);
    expect(acceptExplosiveRequest(1000, 1959, 1.2, 0.8)).toBe(false);
    expect(acceptExplosiveRequest(1000, 1960, 1.2, 0.8)).toBe(true);
  });

  it("rejects invalid timings", () => {
    expect(acceptFireRequest(undefined, Number.NaN, 8, 0.8)).toBe(false);
    expect(acceptExplosiveRequest(undefined, 1000, -1, 0.8)).toBe(false);
  });
});
