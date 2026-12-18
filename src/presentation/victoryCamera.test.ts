import { Fog, Scene, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { ARENA_LIMITS } from "../../shared/protocol.js";
import { VictoryCamera } from "./victoryCamera.js";

function lookDirection(shot: VictoryCamera, target: { x: number; y: number; z: number }): number {
  const expected = new Vector3(target.x, target.y, target.z).sub(shot.camera.position).normalize();
  return shot.camera.getWorldDirection(new Vector3()).dot(expected);
}

describe("Base Destruction victory camera", () => {
  it("renders the overview without gameplay fog and restores it afterwards", () => {
    const shot = new VictoryCamera();
    const scene = new Scene();
    const fog = new Fog(0x9eafa2, 27, 62);
    scene.fog = fog;
    const render = vi.fn(() => expect(scene.fog).toBeNull());

    shot.render(scene, { render });

    expect(render).toHaveBeenCalledWith(scene, shot.camera);
    expect(scene.fog).toBe(fog);
  });

  it("orbits the Legacy play area and stays still with no elapsed time", () => {
    const shot = new VictoryCamera();
    shot.begin();
    shot.update(0, 16 / 9);
    const start = shot.camera.position.clone();
    shot.update(2, 16 / 9);
    expect(shot.camera.position.distanceTo(start)).toBeGreaterThan(2);
    expect(lookDirection(shot, {
      x: (ARENA_LIMITS.minX + ARENA_LIMITS.maxX) / 2, y: 0, z: (ARENA_LIMITS.minZ + ARENA_LIMITS.maxZ) / 2,
    })).toBeCloseTo(1);
    const still = shot.camera.position.clone();
    shot.update(0, 16 / 9);
    expect(shot.camera.position).toEqual(still);
  });

  it("reframes a large offset import after leaving a Legacy shot, including on narrow screens", () => {
    const shot = new VictoryCamera();
    shot.begin();
    shot.end();
    expect(shot.active).toBe(false);
    const bounds = { minX: 40, maxX: 280, minZ: -250, maxZ: -100 };
    shot.begin(bounds);
    for (const aspect of [16 / 9, 9 / 16]) {
      for (let quarter = 0; quarter < 4; quarter++) {
        shot.update(5.625, aspect);
        expect(lookDirection(shot, { x: 160, y: 0, z: -175 })).toBeCloseTo(1);
        for (const x of [bounds.minX, bounds.maxX]) {
          for (const z of [bounds.minZ, bounds.maxZ]) {
            const corner = new Vector3(x, 0, z).project(shot.camera);
            expect(Math.max(Math.abs(corner.x), Math.abs(corner.y), Math.abs(corner.z))).toBeLessThan(1);
          }
        }
      }
    }
  });
});
