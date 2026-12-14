import { describe, expect, it } from "vitest";
import { PlayerHealth } from "./playerHealth";

describe("player health", () => {
  it("restores the current server life without granting health or an automatic local respawn", () => {
    const player = new PlayerHealth(100, 2.5);
    player.synchronize(0);
    expect(player.dead).toBe(true);
    expect(player.update(30, false)).toBe(false);
    expect(player.health).toBe(0);
    player.synchronize(63);
    expect(player.health).toBe(63);
    expect(player.respawnTimer).toBe(0);
    expect(() => player.synchronize(101)).toThrow(RangeError);
  });

  it("applies damage and clamps lethal damage to zero", () => {
    const player = new PlayerHealth(100, 2.5);
    expect(player.damage(35)).toBe(true);
    expect(player.health).toBe(65);
    expect(player.dead).toBe(false);

    player.damage(100);
    expect(player.health).toBe(0);
    expect(player.dead).toBe(true);
    expect(player.respawnTimer).toBe(2.5);
  });

  it("ignores damage while dead and respawns only after the countdown", () => {
    const player = new PlayerHealth(100, 2.5);
    player.damage(100);
    expect(player.update(1)).toBe(false);
    expect(player.damage(10)).toBe(false);
    expect(player.respawnTimer).toBe(1.5);
    expect(player.update(1.49)).toBe(false);
    expect(player.dead).toBe(true);

    expect(player.update(0.02)).toBe(true);
    expect(player.health).toBe(100);
    expect(player.dead).toBe(false);
    expect(player.respawnTimer).toBe(0);
    expect(player.update(1)).toBe(false);
    expect(player.damage(10)).toBe(true);
    expect(player.health).toBe(90);
  });

  it("restores server-selected health after a revive", () => {
    const player = new PlayerHealth(100, 2.5);
    player.damage(100);
    player.revive(80);
    expect(player.health).toBe(80);
    expect(player.dead).toBe(false);
    expect(player.respawnTimer).toBe(0);
  });

  it("rejects invalid damage, revive health and elapsed time", () => {
    const player = new PlayerHealth(100, 2.5);
    expect(() => player.damage(-1)).toThrow(RangeError);
    expect(() => player.damage(NaN)).toThrow(RangeError);
    expect(() => player.revive(0)).toThrow(RangeError);
    expect(() => player.revive(101)).toThrow(RangeError);
    expect(() => player.update(-1)).toThrow(RangeError);
    expect(() => player.update(Infinity)).toThrow(RangeError);
  });

  it("waits at zero until a respawn position is available", () => {
    const player = new PlayerHealth(100, 2.5);
    player.damage(100);
    expect(player.update(3, false)).toBe(false);
    expect(player.dead).toBe(true);
    expect(player.respawnTimer).toBe(0);
    expect(player.update(0, true)).toBe(true);
    expect(player.health).toBe(100);
  });
});
