export type NetConditions = {
  /** Added delay in milliseconds, applied each way. */
  latencyMs: number;
  /** Random extra delay (0..jitterMs) in milliseconds. */
  jitterMs: number;
  /** Chance (0..1) that a droppable message is lost. */
  loss: number;
};

export const NO_CONDITIONS: NetConditions = { latencyMs: 0, jitterMs: 0, loss: 0 };

export function isActive(conditions: NetConditions): boolean {
  return conditions.latencyMs > 0 || conditions.jitterMs > 0 || conditions.loss > 0;
}

/** Reads `?latency=ms&jitter=ms&loss=percent` for testing the game under poor network conditions. */
export function conditionsFromSearch(search: string): NetConditions {
  const params = new URLSearchParams(search);
  const number = (key: string, max: number) => {
    const value = Number(params.get(key));
    return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;
  };
  return {
    latencyMs: number("latency", 2000),
    jitterMs: number("jitter", 1000),
    loss: number("loss", 90) / 100,
  };
}

/**
 * Delays (and optionally drops) work to imitate a slow or lossy link. Delivery stays in order,
 * because the connection underneath is reliable and ordered.
 */
export class NetSimulator {
  private lastDue = 0;

  constructor(
    private readonly conditions: NetConditions,
    private readonly random: () => number = Math.random,
    private readonly now: () => number = () => performance.now(),
    private readonly later: (callback: () => void, ms: number) => void = (callback, ms) => {
      setTimeout(callback, ms);
    },
  ) {}

  get active(): boolean {
    return isActive(this.conditions);
  }

  /** Runs the work after the simulated delay. Droppable work may be skipped entirely. */
  run(work: () => void, droppable = false): void {
    if (!this.active) {
      work();
      return;
    }
    if (droppable && this.random() < this.conditions.loss) return;
    const now = this.now();
    const delay = this.conditions.latencyMs + this.random() * this.conditions.jitterMs;
    const due = Math.max(now + delay, this.lastDue);
    this.lastDue = due;
    this.later(work, due - now);
  }
}
