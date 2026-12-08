import { describe, expect, it } from "vitest";
import { isPoseMessage, isShotMessage } from "./protocol.js";

describe("pose message", () => {
  it("accepts finite numeric poses and rejects anything else", () => {
    const pose = { x: 1, y: 0, z: -2, yaw: 0.5, pitch: 0 };
    expect(isPoseMessage(pose)).toBe(true);
    expect(isPoseMessage({ ...pose, x: Number.NaN })).toBe(false);
    expect(isPoseMessage({ ...pose, y: Infinity })).toBe(false);
    expect(isPoseMessage({ ...pose, yaw: "1" })).toBe(false);
    expect(isPoseMessage({ x: 1 })).toBe(false);
    expect(isPoseMessage(null)).toBe(false);
    expect(isPoseMessage("pose")).toBe(false);
  });
});

describe("shot message", () => {
  const shot = { weapon: 1, origin: { x: 0, y: 1.6, z: 0 }, direction: { x: 0, y: 0, z: -1 } };
  it("accepts known weapons with finite vectors and rejects the rest", () => {
    expect(isShotMessage(shot)).toBe(true);
    expect(isShotMessage({ ...shot, weapon: 2 })).toBe(false);
    expect(isShotMessage({ ...shot, weapon: -1 })).toBe(false);
    expect(isShotMessage({ ...shot, weapon: 0.5 })).toBe(false);
    expect(isShotMessage({ ...shot, origin: { x: 0, y: 0 } })).toBe(false);
    expect(isShotMessage({ ...shot, direction: { x: 0, y: Number.NaN, z: 1 } })).toBe(false);
    expect(isShotMessage(null)).toBe(false);
  });
});
