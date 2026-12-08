import { describe, expect, it } from "vitest";
import { PoseTrack } from "./poseTrack";

const pose = (x: number, yaw = 0) => ({ x, y: 0, z: 0, yaw, pitch: 0 });

describe("pose track", () => {
  it("returns nothing without snapshots and holds the first and last pose at the edges", () => {
    const track = new PoseTrack(0.1);
    expect(track.sample(1)).toBeUndefined();
    track.push(pose(0), 1);
    track.push(pose(1), 1.05);
    expect(track.sample(0.5)?.x).toBe(0);
    expect(track.sample(5)?.x).toBe(1);
  });

  it("interpolates between snapshots at a small delay", () => {
    const track = new PoseTrack(0.1);
    track.push(pose(0), 1);
    track.push(pose(1), 1.05);
    expect(track.sample(1.125)?.x).toBeCloseTo(0.5);
  });

  it("turns yaw the short way around", () => {
    const track = new PoseTrack(0);
    track.push(pose(0, Math.PI - 0.1), 1);
    track.push(pose(0, -Math.PI + 0.1), 1.05);
    const yaw = track.sample(1.025)!.yaw;
    expect(Math.abs(Math.abs(yaw) - Math.PI)).toBeLessThan(0.01);
  });

  it("holds a stationary pose until shortly before the next snapshot", () => {
    const track = new PoseTrack(0);
    track.push(pose(0), 1);
    track.push(pose(2), 4);
    expect(track.sample(3)?.x).toBe(0);
    expect(track.sample(3.975)?.x).toBeCloseTo(1);
    expect(track.sample(4)?.x).toBe(2);
  });

  it("ignores out-of-order snapshots and caps its buffer", () => {
    const track = new PoseTrack(0);
    track.push(pose(1), 2);
    track.push(pose(9), 1);
    expect(track.size).toBe(1);
    for (let i = 0; i < 100; i += 1) track.push(pose(i), 3 + i);
    expect(track.size).toBe(32);
  });
});
