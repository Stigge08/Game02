import { afterEach, describe, expect, it, vi } from "vitest";
import { BENCHMARK_DURATION_MS, PerformanceMonitor } from "./performanceMonitor";

describe("performance benchmark", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps benchmark results visible after the run ends", () => {
    const display = { textContent: "" };
    const statusDisplay = { textContent: "", hidden: true };
    const complete = vi.fn();
    const monitor = new PerformanceMonitor(display, statusDisplay, complete);
    vi.spyOn(console, "info").mockImplementation(() => {});
    monitor.sample(0);
    monitor.startBenchmark(0);
    expect(statusDisplay.hidden).toBe(false);
    expect(statusDisplay.textContent).toContain("INPUTS PAUSED");
    expect(statusDisplay.textContent).toContain("B TO CANCEL");

    for (let time = 16; time < BENCHMARK_DURATION_MS; time += 16) {
      monitor.sample(time);
    }
    monitor.sample(BENCHMARK_DURATION_MS);
    const result = display.textContent;

    monitor.sample(BENCHMARK_DURATION_MS + 500);

    expect(result).toContain("AVG");
    expect(result).toContain("1% LOW");
    expect(display.textContent).toBe(result);
    expect(monitor.isBenchmarking).toBe(false);
    expect(complete).toHaveBeenCalledExactlyOnceWith({
      averageFps: 62.5, averageFrameTimeMs: 16, onePercentLowFps: 62.5, frames: 625, durationMs: 10_000,
    });
    expect(statusDisplay.textContent).toContain("CONTROLS RESTORED");
    expect(statusDisplay.hidden).toBe(false);

    monitor.sample(BENCHMARK_DURATION_MS + 4000);
    expect(statusDisplay.hidden).toBe(true);
  });

  it("restores controls and announces cancellation", () => {
    const display = { textContent: "" };
    const statusDisplay = { textContent: "", hidden: true };
    const complete = vi.fn();
    const monitor = new PerformanceMonitor(display, statusDisplay, complete);

    monitor.sample(0);
    monitor.startBenchmark(0);
    monitor.cancelBenchmark(100);

    expect(monitor.isBenchmarking).toBe(false);
    expect(display.textContent).toContain("ABORTED");
    expect(statusDisplay.textContent).toContain("CONTROLS RESTORED");
    expect(statusDisplay.hidden).toBe(false);

    monitor.sample(4100);
    expect(complete).not.toHaveBeenCalled();
    expect(statusDisplay.hidden).toBe(true);
  });
});
