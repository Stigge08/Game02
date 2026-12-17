import { describe, expect, it } from "vitest";
import { ARENA_LIMITS, MAX_HORIZONTAL_SPEED, MAX_PITCH } from "../../shared/protocol.js";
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
