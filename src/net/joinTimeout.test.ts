import { afterEach, describe, expect, it, vi } from "vitest";
import { waitForJoin } from "./joinTimeout.js";

afterEach(() => vi.useRealTimers());

describe("room join timeout", () => {
  it("returns a room that joins before the deadline", async () => {
    vi.useFakeTimers();
    const room = { id: "room" };
    const result = await waitForJoin(Promise.resolve(room), 100, () => true, vi.fn(), "timed out");
    expect(result).toBe(room);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects a stalled join and disposes a room that arrives after cancellation", async () => {
    vi.useFakeTimers();
    let resolveJoin!: (room: { leave: () => Promise<void> }) => void;
    const pending = new Promise<{ leave: () => Promise<void> }>((resolve) => { resolveJoin = resolve; });
    let current = true;
    const disposeStale = vi.fn();
    const joining = waitForJoin(pending, 100, () => current, disposeStale, "Joining timed out");
    const rejection = expect(joining).rejects.toThrow("Joining timed out");

    await vi.advanceTimersByTimeAsync(100);
    await rejection;
    current = false;
    const lateRoom = { leave: vi.fn().mockResolvedValue(undefined) };
    resolveJoin(lateRoom);
    await Promise.resolve();

    expect(disposeStale).toHaveBeenCalledWith(lateRoom);
  });
});
