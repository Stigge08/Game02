import { describe, expect, it } from "vitest";
import { resolveShot, rayBoxDistance, playerBounds } from "./hitscan.js";
import { EYE_HEIGHT, SHOT_RANGE, type ShotMessage } from "../../shared/protocol.js";

const shooter = { x: 0, y: 0, z: 0 };
const shotAhead: ShotMessage = {
  weapon: 0,
  origin: { x: 0, y: EYE_HEIGHT, z: 0 },
  direction: { x: 0, y: 0, z: -1 },
};
const wall = { minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: -6, maxZ: -5 };

describe("rayBoxDistance", () => {
  it("returns the entry distance, or undefined on a miss", () => {
    const box = playerBounds({ x: 0, y: 0, z: -10 });
    expect(rayBoxDistance(shotAhead.origin, shotAhead.direction, box)).toBeCloseTo(9.65);
    expect(rayBoxDistance(shotAhead.origin, { x: 1, y: 0, z: 0 }, box)).toBeUndefined();
    expect(rayBoxDistance(shotAhead.origin, { x: 0, y: 0, z: 1 }, box)).toBeUndefined();
  });
});

describe("resolveShot", () => {
  const at = (id: string, z: number) => ({ id, bounds: playerBounds({ x: 0, y: 0, z }) });
  const near = at("a", -5);
  const far = at("b", -12);

  it("hits the nearest player in front of the shooter", () => {
    expect(resolveShot(shotAhead, shooter, [far, near], [])?.id).toBe("a");
  });

  it("misses when aiming away, out of range or over a head", () => {
    expect(resolveShot({ ...shotAhead, direction: { x: 1, y: 0, z: 0 } }, shooter, [near], [])).toBeUndefined();
    expect(resolveShot(shotAhead, shooter, [at("c", -(SHOT_RANGE + 5))], [])).toBeUndefined();
    expect(resolveShot({ ...shotAhead, direction: { x: 0, y: 0.5, z: -1 } }, shooter, [far], [])).toBeUndefined();
  });

  it("is blocked by cover between shooter and target", () => {
    expect(resolveShot(shotAhead, shooter, [far], [wall])).toBeUndefined();
    expect(resolveShot(shotAhead, shooter, [near], [wall])?.id).toBe("a");
  });

  it("rejects shots whose origin is far from the shooter's eye", () => {
    const spoofed = { ...shotAhead, origin: { x: 0, y: EYE_HEIGHT, z: -4 } };
    expect(resolveShot(spoofed, shooter, [far], [])).toBeUndefined();
    expect(resolveShot({ ...shotAhead, direction: { x: 0, y: 0, z: 0 } }, shooter, [near], [])).toBeUndefined();
  });
});
