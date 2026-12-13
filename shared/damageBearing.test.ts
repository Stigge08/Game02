import { describe, expect, it } from "vitest";
import { damageBearing } from "./damageBearing.js";

describe("incoming damage bearing", () => {
  it("uses the same front, right, rear and left directions as player yaw", () => {
    expect(damageBearing(0, -3)).toBe(0);
    expect(damageBearing(2, 0)).toBe(Math.PI / 2);
    expect(damageBearing(0, 3)).toBe(Math.PI);
    expect(damageBearing(-2, 0)).toBe(-Math.PI / 2);
  });

  it("does not point arbitrarily when a blast has no horizontal offset", () => {
    expect(damageBearing(0, 0)).toBeUndefined();
  });
});
