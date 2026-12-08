import { describe, expect, it } from "vitest";
import { conditionsFromSearch, NetSimulator } from "./netConditions";

const harness = (conditions: ConstructorParameters<typeof NetSimulator>[0], random = () => 0.5) => {
  let now = 0;
  const queue: { at: number; work: () => void }[] = [];
  const simulator = new NetSimulator(
    conditions,
    random,
    () => now,
    (work, ms) => queue.push({ at: now + ms, work }),
  );
  const advance = (to: number) => {
    now = to;
    for (const item of queue.filter((entry) => entry.at <= to)) {
      queue.splice(queue.indexOf(item), 1);
      item.work();
    }
  };
  return { simulator, advance, queue };
};

describe("network simulator", () => {
  it("runs work immediately when no conditions are set", () => {
    const { simulator } = harness({ latencyMs: 0, jitterMs: 0, loss: 0 });
    let ran = 0;
    simulator.run(() => (ran += 1), true);
    expect(ran).toBe(1);
    expect(simulator.active).toBe(false);
  });

  it("delays work and keeps it in order despite jitter", () => {
    const randoms = [1, 0];
    const { simulator, advance } = harness({ latencyMs: 100, jitterMs: 50, loss: 0 }, () => randoms.shift() ?? 0);
    const order: string[] = [];
    simulator.run(() => order.push("first"));
    simulator.run(() => order.push("second"));
    advance(99);
    expect(order).toEqual([]);
    advance(150);
    expect(order).toEqual(["first", "second"]);
  });

  it("drops only droppable work, according to the loss rate", () => {
    const { simulator, advance } = harness({ latencyMs: 10, jitterMs: 0, loss: 0.3 }, () => 0.1);
    const ran: string[] = [];
    simulator.run(() => ran.push("pose"), true);
    simulator.run(() => ran.push("shot"));
    advance(100);
    expect(ran).toEqual(["shot"]);
  });

  it("reads and clamps URL settings", () => {
    expect(conditionsFromSearch("?online=1&latency=120&jitter=30&loss=5")).toEqual({
      latencyMs: 120,
      jitterMs: 30,
      loss: 0.05,
    });
    expect(conditionsFromSearch("?latency=-5&loss=500&jitter=abc")).toEqual({
      latencyMs: 0,
      jitterMs: 0,
      loss: 0.9,
    });
    expect(conditionsFromSearch("")).toEqual({ latencyMs: 0, jitterMs: 0, loss: 0 });
  });
});
