import { describe, expect, it } from "vitest";
import { isPoseMessage } from "./protocol.js";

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
