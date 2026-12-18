import { describe, expect, it } from "vitest";
import { ARENA_LIMITS, MAX_HORIZONTAL_SPEED, MAX_PITCH } from "../../shared/protocol.js";
import { limitHorizontalMovement } from "../../shared/mapMovementBounds.js";
import { validatePose } from "./poseValidation.js";

const origin = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

describe("pose validation", () => {
  it("accepts a first pose anywhere in the arena and clamps outside positions", () => {
    expect(validatePose(undefined, { ...origin, x: 15, z: -15 }, 0)).toMatchObject({ x: 15, z: -15 });
    const pose = validatePose(undefined, { ...origin, x: 500, y: -4, z: -500 }, 0);
    expect(pose).toMatchObject({ x: ARENA_LIMITS.maxX, y: ARENA_LIMITS.minY, z: ARENA_LIMITS.minZ });
  });

  it("clamps players to the selected runtime map bounds", () => {
    const bounds = { minX: -12, maxX: 18, minZ: -8, maxZ: 22 };
    const accepted = validatePose(undefined, { ...origin, x: 100, y: 1, z: -100 }, 0, 10, bounds);
    expect(accepted).toMatchObject({ x: 18, y: 1, z: -8 });
  });

  it("uses the same bounds for Base Destruction prediction and server validation across map switches", () => {
    const offsetMap = { minX: 35, maxX: 45, minZ: -65, maxZ: -55 };
    const cases = [
      { bounds: undefined, x: 17, z: -17, expectedX: 18, expectedZ: -18 },
      { bounds: offsetMap, x: 39, z: -59, expectedX: 41, expectedZ: -61 },
      { bounds: offsetMap, x: 44, z: -64, expectedX: 45, expectedZ: -65 },
      { bounds: undefined, x: 17, z: -17, expectedX: 18, expectedZ: -18 },
    ];
    for (const { bounds, x, z, expectedX, expectedZ } of cases) {
      const feet = { ...origin, x, z };
      const delta = { x: 2, z: -2 };
      const predicted = limitHorizontalMovement(feet, delta, bounds);
      expect({ x: x + predicted.x, z: z + predicted.z }).toEqual({ x: expectedX, z: expectedZ });
      expect(validatePose(feet, { ...feet, x: x + delta.x, z: z + delta.z }, 0.5, undefined, bounds))
        .toMatchObject({ x: expectedX, z: expectedZ });
    }
  });

  it("limits horizontal movement to the speed cap for the elapsed time", () => {
    const pose = validatePose(origin, { ...origin, x: 10 }, 0.1);
    expect(pose.x).toBeCloseTo(MAX_HORIZONTAL_SPEED * 0.1);
    const diagonal = validatePose(origin, { ...origin, x: 6, z: 8 }, 0.1);
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(MAX_HORIZONTAL_SPEED * 0.1);
    expect(diagonal.z / diagonal.x).toBeCloseTo(8 / 6);
  });

  it("allows normal movement and caps elapsed time so a stall cannot bank a teleport", () => {
    expect(validatePose(origin, { ...origin, x: 0.4 }, 0.1).x).toBeCloseTo(0.4);
    expect(validatePose(origin, { ...origin, x: 17 }, 60).x).toBeCloseTo(MAX_HORIZONTAL_SPEED * 0.5);
  });

  it("limits vertical movement and keeps angles in range", () => {
    expect(validatePose(origin, { ...origin, y: 5 }, 0.1).y).toBeCloseTo(1.2);
    const pose = validatePose(origin, { ...origin, yaw: Math.PI * 3, pitch: 5 }, 0.1);
    expect(Math.abs(pose.yaw)).toBeCloseTo(Math.PI);
    expect(pose.pitch).toBe(MAX_PITCH);
    expect(validatePose(origin, { ...origin, pitch: -5 }, 0.1).pitch).toBe(-MAX_PITCH);
  });
});
