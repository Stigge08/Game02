import { describe, expect, it, vi } from "vitest";
import { ARTILLERY, ArtilleryShells, artilleryLaunch, predictArtillery, type ShellCast } from "./artillery.js";
import { isArtilleryRequest } from "./protocol.js";

const launch = artilleryLaunch("owner", { x: 0, y: 0, z: 0 }, { yaw: 0, pitch: ARTILLERY.initialPitch });
const ground: ShellCast = (origin, direction, reach) => {
  const distance = (ARTILLERY.radius - origin.y) / direction.y;
  return distance >= 0 && distance <= reach ? distance : undefined;
};

describe("artillery ballistics", () => {
  it("uses the predicted first impact for real fixed-step flight at different presentation rates", () => {
    const predicted = predictArtillery(launch, ground)!;
    expect(predicted.z).toBeLessThan(launch.origin.z - 10);
    expect(predicted.y).toBeCloseTo(ARTILLERY.radius);
    for (const delta of [1 / 30, 1 / 60, 1 / 120]) {
      const shells = new ArtilleryShells(), impact = vi.fn();
      shells.emit(launch);
      for (let time = 0; time < ARTILLERY.flightSeconds; time += delta) shells.step(delta, ground, impact);
      expect(impact).toHaveBeenCalledExactlyOnceWith(predicted, "owner");
      expect(shells.snapshots()).toHaveLength(0);
    }
  });

  it("hits intervening cover rather than the intended ground, and never explodes on safety expiry", () => {
    const wall: ShellCast = (origin, direction, reach) => {
      const distance = (-4 - origin.z) / direction.z;
      return distance >= 0 && distance <= reach ? distance : ground(origin, direction, reach);
    };
    const predicted = predictArtillery(launch, wall)!;
    expect(predicted.z).toBeCloseTo(-4);
    const shells = new ArtilleryShells(), impact = vi.fn();
    shells.emit(launch);
    for (let time = 0; time < ARTILLERY.flightSeconds + 1; time += 0.1) shells.step(0.1, () => undefined, impact);
    expect(impact).not.toHaveBeenCalled();
    expect(shells.snapshots()).toHaveLength(0);
    expect(predictArtillery(launch, () => undefined)).toBeUndefined();
  });

  it("rejects malformed or out-of-limit target requests", () => {
    const request = { requestId: "target", owner: "owner", action: "target", yaw: 0, pitch: ARTILLERY.initialPitch };
    expect(isArtilleryRequest(request)).toBe(true);
    for (const changes of [{ pitch: NaN }, { yaw: Infinity }, { pitch: -1 }, { requestId: "" }, { action: "fire-anywhere" }]) {
      expect(isArtilleryRequest({ ...request, ...changes })).toBe(false);
    }
  });
});
