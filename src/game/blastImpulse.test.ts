import { describe, expect, it } from "vitest";
import { blastImpulsePoint } from "./blastImpulse";

describe("blast impulse point", () => {
  it("offsets the impulse point perpendicular to the blast direction", () => {
    const center = { x: 2, y: 3, z: 4 };
    const point = blastImpulsePoint(center, { x: 1, y: 0, z: 0 }, 0);
    expect(Math.hypot(point.x - center.x, point.y - center.y, point.z - center.z)).toBeCloseTo(0.25);
    expect(point.x).toBeCloseTo(center.x);
  });

  it("alternates the tangential side for nearby bodies", () => {
    const center = { x: 0, y: 0, z: 0 };
    const even = blastImpulsePoint(center, { x: 1, y: 0, z: 0 }, 0);
    const odd = blastImpulsePoint(center, { x: 1, y: 0, z: 0 }, 1);
    expect(even.z).toBeCloseTo(-odd.z);
    expect(even.y).toBe(0);
  });

  it("keeps a valid offset for a vertical blast", () => {
    const point = blastImpulsePoint({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 0);
    expect(Math.hypot(point.x, point.y, point.z)).toBeCloseTo(0.25);
    expect(point.y).toBe(0);
  });
});
