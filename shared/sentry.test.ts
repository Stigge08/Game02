// @vitest-environment node
import { describe, expect, it } from "vitest";
import { advanceSentry, createSentryRuntime, SENTRY, type SentryVariant } from "./sentry.js";

const origin = { x: 0, y: 1, z: 0 };
const target = { id: "training", alive: true, x: 0, y: 1, z: -5 };

describe("sentry rules", () => {
  it.each<SentryVariant>(["light", "standard", "heavy"])("bounds %s cadence, stock and damage-ready shots", (variant) => {
    const state = createSentryRuntime(variant);
    const rule = SENTRY.variants[variant];
    let shots = 0;
    const step = (dt: number) => advanceSentry(state, variant, dt, origin, [target], () => true, () => { shots++; return true; });
    step(0);
    step(SENTRY.activationDelay - 0.01);
    expect(shots).toBe(0);
    step(0.01);
    expect(shots).toBe(1);
    for (let i = 0; i < 120; i++) step(1 / 120);
    expect(shots).toBe(1 + rule.shotsPerSecond);
    expect(state.rounds).toBe(rule.rounds - shots);
    step(5);
    expect(shots).toBe(2 + rule.shotsPerSecond);
    state.rounds = 1;
    step(1);
    step(1);
    expect(state.rounds).toBe(0);
    expect(shots).toBe(3 + rule.shotsPerSecond);
  });

  it("uses nearest visible living targets with stable ties, and rechecks cover before firing", () => {
    const state = createSentryRuntime("standard");
    const fired: number[] = [];
    const targets = [{ ...target, id: "z", x: 1 }, { ...target, id: "a", x: -1 },
      { ...target, id: "dead", z: -1, alive: false }, { ...target, id: "far", z: -SENTRY.variants.standard.range - 1 }];
    const step = (dt: number) => advanceSentry(state, "standard", dt, origin, targets, () => true, (d) => { fired.push(d.x); return true; });
    step(SENTRY.activationDelay - SENTRY.traverse.settleSeconds);
    step(SENTRY.traverse.settleSeconds);
    expect(state.targetId).toBe("a");
    expect(fired[0]).toBeLessThan(0);
    advanceSentry(state, "standard", 0.02, origin, targets, () => false, () => { throw new Error("Fired through new cover"); });
    expect(fired).toHaveLength(1);
  });

  it.each([-1, 1])("traverses and settles before firing at yaw and pitch limits (%i)", (side) => {
    const { yawLimit, pitchLimit, yawSpeed, pitchSpeed, settleSeconds } = SENTRY.traverse;
    const baseYaw = Math.PI * 0.95;
    const state = createSentryRuntime("heavy", baseYaw);
    state.arming = 0;
    const yaw = baseYaw + side * yawLimit;
    const edge = { ...target, x: 4 * Math.sin(yaw), z: -4 * Math.cos(yaw), y: origin.y + side * 4 * Math.tan(pitchLimit) };
    const shots: Array<typeof origin> = [];
    const step = (dt: number) => advanceSentry(state, "heavy", dt, origin, [edge], () => true, (direction) => {
      shots.push(direction);
      return true;
    });
    const travel = Math.max(yawLimit / yawSpeed, pitchLimit / pitchSpeed);
    step(travel / 2);
    expect(state.aimYaw).toBeCloseTo(side * yawSpeed * travel / 2);
    expect(state.aimPitch).toBeCloseTo(side * pitchSpeed * travel / 2);
    step(travel / 2 + 1e-8);
    expect(state.aimYaw).toBeCloseTo(side * yawLimit);
    expect(state.aimPitch).toBeCloseTo(side * pitchLimit);
    expect(shots).toHaveLength(0);
    expect(state.rounds).toBe(SENTRY.variants.heavy.rounds);
    step(settleSeconds);
    expect(shots).toHaveLength(1);
    const length = Math.hypot(edge.x, edge.y - origin.y, edge.z);
    expect(shots[0].x).toBeCloseTo(edge.x / length);
    expect(shots[0].y).toBeCloseTo((edge.y - origin.y) / length);
    expect(shots[0].z).toBeCloseTo(edge.z / length);
  });

  it("ignores closer targets outside either arc and drops lock immediately when a target leaves the arc", () => {
    const state = createSentryRuntime("light");
    state.arming = 0;
    const targets = [target, { ...target, id: "rear", z: 1 },
      { ...target, id: "overhead", y: origin.y + 2, z: -1 },
      { ...target, id: "below", y: origin.y - 2, z: -1 }];
    const fire = () => { throw new Error("Fired without an eligible lock"); };
    advanceSentry(state, "light", 0, origin, targets, () => true, fire);
    expect(state.targetId).toBe(target.id);
    advanceSentry(state, "light", SENTRY.traverse.settleSeconds, origin,
      [{ ...target, z: 1 }, ...targets.slice(1)], () => true, fire);
    expect(state.rounds).toBe(SENTRY.variants.light.rounds);
    expect(state.alignedFor).toBeUndefined();
    expect(state.targetId).toBeUndefined();
  });

  it("preserves average cadence on non-divisible timesteps without accumulating stalled-frame debt", () => {
    const state = createSentryRuntime("light");
    state.arming = 0;
    let shots = 0;
    const step = (dt: number) => advanceSentry(state, "light", dt, origin, [target], () => true, () => { shots++; return true; });
    step(0);
    step(SENTRY.traverse.settleSeconds);
    shots = 0;
    for (let i = 0; i < 100; i++) step(0.03);
    expect(shots).toBe(3 * SENTRY.variants.light.shotsPerSecond);
    step(3);
    const afterStall = shots;
    step(0.03);
    expect(shots).toBe(afterStall);
  });

  it("ages inactive devices, expires before firing and does not spend stock if emission fails", () => {
    const state = createSentryRuntime("heavy");
    advanceSentry(state, "heavy", 0, origin, [target], () => true, () => { throw new Error("Fired before arming"); });
    advanceSentry(state, "heavy", SENTRY.activationDelay, origin, [target], () => true, () => false);
    expect(state.rounds).toBe(SENTRY.variants.heavy.rounds);
    state.enabled = false;
    advanceSentry(state, "heavy", 5, origin, [target], () => true, () => { throw new Error("Inactive fire"); });
    state.enabled = true;
    advanceSentry(state, "heavy", SENTRY.lifetime, origin, [target], () => true, () => { throw new Error("Expired fire"); });
    expect(state.age).toBeGreaterThan(SENTRY.lifetime);
  });
});
