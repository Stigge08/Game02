import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { BASE_CENTERS, BASE_DRAW } from "../../shared/baseDestruction.js";
import { VictoryCamera } from "./victoryCamera.js";

function lookDirection(shot: VictoryCamera, target: { x: number; y: number; z: number }): number {
  const expected = new Vector3(target.x, target.y, target.z).sub(shot.camera.position).normalize();
  return shot.camera.getWorldDirection(new Vector3()).dot(expected);
}

describe("Base Destruction victory camera", () => {
  it("orbits a standing winning base without losing the target", () => {
    const shot = new VictoryCamera();
    shot.begin({ winner: 2, blueBase: 0, redBase: 10 }, []);
    shot.update(0, 16 / 9, []);
    const start = shot.camera.position.clone();
    shot.update(2, 16 / 9, []);
    expect(shot.camera.position.distanceTo(start)).toBeGreaterThan(2);
    expect(lookDirection(shot, BASE_CENTERS[2])).toBeCloseTo(1);
    const still = shot.camera.position.clone();
    shot.update(0, 16 / 9, []);
    expect(shot.camera.position).toEqual(still);
  });

  it("frames a standing member of the winning team after their base collapses", () => {
    const shot = new VictoryCamera();
    const loser = { id: "red", team: 2, alive: true, x: -9, y: 0, z: 7 };
    const downed = { ...loser, id: "downed", team: 1, downed: true };
    const dead = { ...loser, id: "dead", team: 1, alive: false };
    const survivor = { ...loser, id: "blue", team: 1, x: 7, z: -6 };
    const round = { winner: 1, blueBase: 0, redBase: 0 };
    shot.begin(round, [loser, downed, dead]);
    expect(shot.active).toBe(false);
    shot.begin(round, [loser, downed, dead, survivor]);
    shot.update(1, 16 / 9, []);
    expect(lookDirection(shot, { ...survivor, y: 1 })).toBeCloseTo(1);

    shot.end();
    shot.begin({ ...round, winner: BASE_DRAW }, [survivor]);
    expect(shot.active).toBe(false);
  });
});
