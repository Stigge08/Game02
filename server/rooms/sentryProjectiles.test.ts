// @vitest-environment node
import { describe, expect, it } from "vitest";
import { SENTRY, type SentryShot } from "../../shared/sentry.js";
import { EXPLOSIVE_RULES } from "../../shared/explosives.js";
import { SentryProjectiles } from "./sentryProjectiles.js";
import { rayBoxDistance } from "./hitscan.js";

const shot: SentryShot = { id: "sentry", ownerId: "owner", variant: "standard", origin: { x: 0, y: 1, z: 0 },
  direction: { x: 1, y: 0, z: 0 }, damage: SENTRY.variants.standard.damage,
  range: SENTRY.variants.standard.range, impulse: SENTRY.variants.standard.impulse };

describe("sentry travelling shots", () => {
  it("sweeps first impacts after emission so moving cover can intercept", () => {
    const bullets = new SentryProjectiles();
    expect(bullets.emit(shot)).toBe(true);
    bullets.step(0.01, (_shot, _origin, reach) => ({ hit: false, distance: reach }));
    const cover = { minX: 1.5, maxX: 2, minY: 0, maxY: 2, minZ: -1, maxZ: 1 };
    bullets.step(0.02, (emitted, origin, reach) => {
      expect(emitted.ownerId).toBe(shot.ownerId);
      expect(emitted.damage).toBe(SENTRY.variants.standard.damage);
      const distance = rayBoxDistance(origin, emitted.direction, cover);
      expect(distance).toBe(0.5);
      return { hit: distance !== undefined && distance <= reach, distance: distance ?? reach };
    });
    expect(bullets.snapshots()).toHaveLength(0);
  });

  it("caps reach/active shots and removes owned bullets without affecting others", () => {
    const bullets = new SentryProjectiles();
    for (let i = 0; i < SENTRY.maxProjectiles; i++) expect(bullets.emit({ ...shot, ownerId: i ? "other" : "owner" })).toBe(true);
    expect(bullets.emit(shot)).toBe(false);
    bullets.removeOwned("owner");
    expect(bullets.snapshots()).toHaveLength(SENTRY.maxProjectiles - 1);
    bullets.step(10, (_shot, _origin, reach) => {
      expect(reach).toBe(SENTRY.variants.standard.range);
      return { hit: false, distance: reach };
    });
    expect(bullets.snapshots()).toHaveLength(0);
  });

  it("replicates Heavy shells at launcher speed and clips the last sweep to range", () => {
    const rounds = new SentryProjectiles();
    const { damage, range, impulse } = SENTRY.variants.heavy;
    rounds.emit({ ...shot, variant: "heavy", damage, range, impulse });
    const flight = EXPLOSIVE_RULES.impactGrenade.speed * 0.1;
    const miss = (_shot: SentryShot, _origin: SentryShot["origin"], reach: number) => ({ hit: false, distance: reach });
    rounds.step(0.1, miss);
    const snapshot = rounds.snapshots()[0];
    if (snapshot?.kind !== "launcher-round") throw new Error("Missing launcher round snapshot");
    expect(snapshot).toMatchObject({ kind: "launcher-round", sourceId: shot.id, x: flight, qx: 0, qz: 0 });
    expect(snapshot.qy).toBeCloseTo(-Math.SQRT1_2);
    expect(snapshot.qw).toBeCloseTo(Math.SQRT1_2);
    rounds.step(1, (shell, origin, reach) => {
      expect(shell.damage).toBe(0);
      expect(origin.x).toBe(flight);
      expect(reach).toBe(range - flight);
      return miss(shell, origin, reach);
    });
    expect(rounds.snapshots()).toHaveLength(0);
  });
});
