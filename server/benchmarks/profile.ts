import { percentile } from "./scenario.js";

export function distribution(samples: number[]) {
  return {
    mean: samples.length ? samples.reduce((sum, ms) => sum + ms, 0) / samples.length : null,
    p95: percentile(samples, 0.95),
    max: samples.length ? Math.max(...samples) : null,
  };
}

// Inclusive times, summed over all calls in each tick. Keep zeroes on idle ticks.
export class TickProfile {
  private readonly samples = new Map<string, number[]>();
  private current?: Map<string, number>;

  instrument(instance: object, methods: string[]) {
    for (const name of methods) {
      const original = Reflect.get(instance, name);
      if (typeof original !== "function") throw new Error("Missing benchmark method " + name);
      this.samples.set(name, []);
      const profile = this;
      Object.defineProperty(instance, name, { configurable: true, writable: true,
        value(this: object, ...args: unknown[]) {
          const tick = profile.current;
          if (!tick) return original.apply(this, args);
          const start = performance.now();
          try { return original.apply(this, args); }
          finally { tick.set(name, (tick.get(name) ?? 0) + (performance.now() - start)); }
        },
      });
    }
  }

  begin() { this.current = new Map(); }
  end() {
    for (const [name, values] of this.samples) values.push(this.current?.get(name) ?? 0);
    this.current = undefined;
  }
  report() {
    return Object.fromEntries([...this.samples].map(([name, values]) => [name, distribution(values)]));
  }
}

/** Heap changes are hints only. Chromium can quantize or omit JS heap readings. */
export function frameSpikes(frames: readonly import("../../src/benchmarkCapture.js").BenchmarkFrame[]) {
  let over33 = 0, over50 = 0, heapDrops = 0, spikesWithDrop = 0, elapsedMs = 0;
  let previous: number | null = null;
  let samples = 0;
  const worst: { elapsedMs: number; frameMs: number; updateMs: number; renderMs: number; heapDeltaMiB: number | null }[] = [];
  for (const f of frames) {
    elapsedMs += f.ms;
    const delta = previous === null || f.heapBytes === null ? null : (f.heapBytes - previous) / 1048576;
    if (delta !== null) samples++;
    previous = f.heapBytes;
    if (delta !== null && delta <= -1) heapDrops++;
    if (f.ms > 1000 / 30) over33++;
    if (f.ms <= 50) continue;
    over50++;
    if (delta !== null && delta <= -1) spikesWithDrop++;
    worst.push({ elapsedMs, frameMs: f.ms, updateMs: f.updateMs, renderMs: f.renderMs, heapDeltaMiB: delta });
    worst.sort((a,b) => b.frameMs - a.frameMs);
    if (worst.length > 5) worst.pop();
  }
  return { over33, over50, heapDrops: samples ? heapDrops : null, spikesWithDrop: samples ? spikesWithDrop : null,
    p99Ms: percentile(frames.map(f => f.ms), 0.99), worst };
}
