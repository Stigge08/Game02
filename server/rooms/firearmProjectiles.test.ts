import { describe, expect, it, vi } from "vitest";
import { FirearmProjectiles } from "./firearmProjectiles.js";
import { rayBoxDistance } from "./hitscan.js";

const rule = { damage: 75, boxImpulse: 1.5, effectiveRange: 90 };
const origin = { x: 0, y: 1.7, z: 0 };
const direction = { x: 0, y: 0, z: -1 };

describe("authoritative firearm flight", () => {
  it("sweeps the arc on the impact tick and lets newly entered cover intercept", () => {
    const shots = new FirearmProjectiles();
    const stop = vi.fn();
    shots.launch("shooter", origin, direction, rule);
    shots.step(0.25, () => {}, stop);
    expect(stop).not.toHaveBeenCalled();
    // At 55 m, this narrow obstacle is below the straight sightline.
    const cover = { minX: -0.3, maxX: 0.3, minY: 1.1, maxY: 1.35, minZ: -55.01, maxZ: -55 };
    shots.step(0.25, (_bullet, from, ray, reach, finish) => {
      const distance = rayBoxDistance(from, ray, cover);
      if (distance !== undefined && distance <= reach) finish(distance);
    }, stop);
    expect(stop).toHaveBeenCalledTimes(1);
    const [, end, time] = stop.mock.calls[0];
    expect(end.z).toBeCloseTo(-55, 5);
    expect(end.y).toBeLessThan(1.35);
    expect(time).toBeCloseTo(55 / 180, 5);
  });

  it("expires at effective range and removes departed actors' bullets", () => {
    const shots = new FirearmProjectiles();
    const stop = vi.fn();
    shots.launch("gone", origin, direction, rule);
    shots.launch("remaining", origin, direction, rule);
    shots.removeOwned("gone");
    shots.step(1, () => {}, stop);
    expect(stop).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ shooterId: "remaining" }),
      expect.objectContaining({ z: -90 }), 0.5);
  });
});
