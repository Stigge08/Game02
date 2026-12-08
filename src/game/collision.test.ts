import { describe, expect, it } from "vitest";
import {
  canOccupy,
  moveHorizontally,
  resolveVerticalMovement,
  type BoxCollider,
} from "./collision";

const lowCeiling: BoxCollider = {
  minX: -2,
  maxX: 2,
  minY: 1.4,
  maxY: 1.7,
  minZ: -0.2,
  maxZ: 0.2,
};

const obstacle: BoxCollider = {
  minX: -1,
  maxX: 1,
  minY: 0,
  maxY: 1,
  minZ: -1,
  maxZ: 1,
};

describe("player collision", () => {
  it("allows crouching under a ceiling but prevents standing there", () => {
    const crouchedBody = {
      x: 0,
      y: 0,
      z: 0,
      radius: 0.34,
      height: 1.08,
    };

    expect(canOccupy(crouchedBody, [lowCeiling])).toBe(true);
    expect(canOccupy({ ...crouchedBody, height: 1.72 }, [lowCeiling])).toBe(
      false,
    );
  });

  it("does not block a player when the obstacle is vertically separated", () => {
    expect(
      canOccupy(
        { x: 0, y: 1.1, z: 0, radius: 0.34, height: 1.72 },
        [obstacle],
      ),
    ).toBe(true);
  });

  it("blocks horizontal movement through an obstacle at player height", () => {
    const moved = moveHorizontally(
      { x: 0, y: 0, z: 2, radius: 0.34, height: 1.72 },
      0,
      -2,
      [obstacle],
    );

    expect(moved.z).toBeGreaterThan(1.3);
  });

  it("lands on an obstacle and stops upward movement at its underside", () => {
    const body = { x: 0, y: 1.1, z: 0, radius: 0.34, height: 1.72 };
    const landing = resolveVerticalMovement(
      body,
      { y: 1.1, verticalVelocity: -3, grounded: false },
      -0.2,
      [obstacle],
    );
    const ceiling = resolveVerticalMovement(
      { ...body, y: 0, height: 1 },
      { y: 0, verticalVelocity: 5, grounded: false },
      0.6,
      [lowCeiling],
    );

    expect(landing).toEqual({ y: 1, verticalVelocity: 0, grounded: true });
    expect(ceiling.y).toBeCloseTo(0.4);
    expect(ceiling.verticalVelocity).toBe(0);
    expect(ceiling.grounded).toBe(false);
  });

  it("lands on the ground while falling", () => {
    const state = resolveVerticalMovement(
      { x: 5, y: 0.1, z: 5, radius: 0.34, height: 1.72 },
      { y: 0.1, verticalVelocity: -4, grounded: false },
      -0.2,
      [],
    );

    expect(state).toEqual({ y: 0, verticalVelocity: 0, grounded: true });
  });
});
