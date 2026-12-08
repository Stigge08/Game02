import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { targetShotDirection, traceTargetShot } from "./targetShot";

const origin = new Vector3(0, 1, 0);
const direction = new Vector3(0, 0, 1);
const player = { x: 0, y: 0, z: 10, radius: 0.34, height: 1.72 };

describe("target shots", () => {
  it("aims some shots at the player and others to either side", () => {
    const aimed = targetShotDirection(origin, player, 0);
    expect(traceTargetShot(origin, aimed, player, [], 50).hitPlayer).toBe(true);

    for (const offset of [-0.8, 0.8]) {
      const missed = targetShotDirection(origin, player, offset);
      expect(traceTargetShot(origin, missed, player, [], 50).hitPlayer).toBe(
        false,
      );
    }
  });

  it("checks each movement segment against the player's current position", () => {
    const aimed = targetShotDirection(origin, player, 0);
    const first = traceTargetShot(origin, aimed, player, [], 5);
    expect(first.hitPlayer).toBe(false);
    expect(first.hitObstacle).toBe(false);
    expect(traceTargetShot(first.end, aimed, player, [], 5).hitPlayer).toBe(true);
    expect(
      traceTargetShot(first.end, aimed, { ...player, x: 2 }, [], 5).hitPlayer,
    ).toBe(false);
  });

  it("hits the player's body and stops the tracer at its surface", () => {
    const result = traceTargetShot(origin, direction, player, [], 50);
    expect(result.hitPlayer).toBe(true);
    expect(result.end.z).toBeCloseTo(9.66);
  });

  it("stops at cover before the player, but not cover behind them", () => {
    const wall = new Mesh(new BoxGeometry(2, 2, 1), new MeshBasicMaterial());
    wall.position.set(0, 1, 5);
    const blocked = traceTargetShot(origin, direction, player, [wall], 50);
    expect(blocked.hitPlayer).toBe(false);
    expect(blocked.hitObstacle).toBe(true);
    expect(blocked.end.z).toBeCloseTo(4.5);

    wall.position.z = 15;
    expect(traceTargetShot(origin, direction, player, [wall], 50).hitPlayer).toBe(
      true,
    );
  });

  it("misses a crouching player when the shot passes overhead or out of range", () => {
    const crouching = { ...player, height: 0.8 };
    expect(traceTargetShot(origin, direction, crouching, [], 50).hitPlayer).toBe(
      false,
    );
    expect(traceTargetShot(origin, direction, player, [], 5).hitPlayer).toBe(false);
  });
});
