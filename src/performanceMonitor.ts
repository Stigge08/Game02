export const BENCHMARK_DURATION_MS = 10_000;

interface BenchmarkResult {
  averageFps: number;
  averageFrameTimeMs: number;
  onePercentLowFps: number;
  frames: number;
  durationMs: number;
}

export class PerformanceMonitor {
  private lastFrameAt: number | null = null;
  private lastDisplayAt = 0;
  private liveFrameTimes: number[] = [];
  private benchmarkStartedAt: number | null = null;
  private benchmarkFrameTimes: number[] = [];
  private benchmarkMessage: string | null = null;
  private statusHideAt: number | null = null;

  constructor(
    private readonly display: Pick<HTMLElement, "textContent">,
    private readonly statusDisplay: Pick<HTMLElement, "textContent" | "hidden">,
    private readonly onBenchmarkComplete?: (result: BenchmarkResult) => void,
  ) {
    this.display.textContent = "FPS -- · -- ms | B: 10s TEST";
    this.statusDisplay.hidden = true;
  }

  get isBenchmarking(): boolean {
    return this.benchmarkStartedAt !== null;
  }

  startBenchmark(now: number): void {
    this.benchmarkStartedAt = now;
    this.benchmarkFrameTimes = [];
    this.benchmarkMessage = null;
    this.lastDisplayAt = now;
    this.display.textContent = "BENCHMARK 10s · INPUTS PAUSED";
    this.showStatus(
      "BENCHMARK ACTIVE · INPUTS PAUSED · 10s LEFT · B TO CANCEL",
    );
  }

  cancelBenchmark(now = performance.now()): void {
    if (!this.isBenchmarking) return;
    this.benchmarkStartedAt = null;
    this.benchmarkFrameTimes = [];
    this.benchmarkMessage = "BENCHMARK ABORTED · B TO RETRY";
    this.display.textContent = this.benchmarkMessage;
    this.showStatus("BENCHMARK CANCELLED · CONTROLS RESTORED", now + 4000);
  }

  sample(now: number): void {
    if (this.statusHideAt !== null && now >= this.statusHideAt) {
      this.statusDisplay.hidden = true;
      this.statusHideAt = null;
    }

    if (this.lastFrameAt === null) {
      this.lastFrameAt = now;
      return;
    }

    const frameTime = now - this.lastFrameAt;
    this.lastFrameAt = now;
    if (frameTime <= 0) return;

    this.liveFrameTimes.push(frameTime);

    if (this.benchmarkStartedAt !== null) {
      this.benchmarkFrameTimes.push(frameTime);
      const elapsed = now - this.benchmarkStartedAt;
      if (elapsed >= BENCHMARK_DURATION_MS) {
        this.finishBenchmark(elapsed, now);
        return;
      }

      if (now - this.lastDisplayAt >= 500) {
        const remaining = Math.ceil((BENCHMARK_DURATION_MS - elapsed) / 1000);
        this.display.textContent = `BENCHMARK ${remaining}s · INPUTS PAUSED`;
        this.showStatus(
          `BENCHMARK ACTIVE · INPUTS PAUSED · ${remaining}s LEFT · B TO CANCEL`,
        );
        this.lastDisplayAt = now;
      }
      return;
    }

    if (this.benchmarkMessage) return;

    if (now - this.lastDisplayAt >= 500) {
      const averageFrameTime =
        this.liveFrameTimes.reduce((total, sample) => total + sample, 0) /
        this.liveFrameTimes.length;
      const fps = 1000 / averageFrameTime;
      this.display.textContent = `FPS ${fps.toFixed(0)} · ${averageFrameTime.toFixed(1)} ms | B: 10s TEST`;
      this.liveFrameTimes = [];
      this.lastDisplayAt = now;
    }
  }

  private finishBenchmark(durationMs: number, now: number): void {
    const sortedFrameTimes = [...this.benchmarkFrameTimes].sort(
      (left, right) => left - right,
    );
    const totalFrameTime = this.benchmarkFrameTimes.reduce(
      (total, sample) => total + sample,
      0,
    );
    const averageFrameTimeMs = totalFrameTime / this.benchmarkFrameTimes.length;
    const percentile99Index = Math.min(
      sortedFrameTimes.length - 1,
      Math.floor(sortedFrameTimes.length * 0.99),
    );
    const result: BenchmarkResult = {
      averageFps: (this.benchmarkFrameTimes.length * 1000) / durationMs,
      averageFrameTimeMs,
      onePercentLowFps: 1000 / sortedFrameTimes[percentile99Index],
      frames: this.benchmarkFrameTimes.length,
      durationMs,
    };

    this.benchmarkStartedAt = null;
    this.benchmarkFrameTimes = [];
    this.liveFrameTimes = [];
    this.benchmarkMessage = `AVG ${result.averageFps.toFixed(0)} FPS · ${result.averageFrameTimeMs.toFixed(1)} ms | 1% LOW ${result.onePercentLowFps.toFixed(0)} FPS`;
    this.display.textContent = this.benchmarkMessage;
    this.showStatus("BENCHMARK COMPLETE · CONTROLS RESTORED", now + 4000);
    console.info("Performance benchmark result", result);
    this.onBenchmarkComplete?.(result);
  }

  private showStatus(message: string, hideAt: number | null = null): void {
    this.statusDisplay.textContent = message;
    this.statusDisplay.hidden = false;
    this.statusHideAt = hideAt;
  }
}
