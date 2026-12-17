export const JOIN_TIMEOUT_MS = 20_000;

/**
 * Bounds the room-join handshake. A timed-out Colyseus request may still resolve later;
 * stale rooms must be disposed rather than silently becoming active.
 */
export async function waitForJoin<T>(
  pending: Promise<T>,
  timeoutMs: number,
  isCurrent: () => boolean,
  disposeStale: (value: T) => void,
  timeoutMessage: string,
): Promise<T | undefined> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const guarded = pending.then((value) => {
    if (!isCurrent()) {
      disposeStale(value);
      return undefined;
    }
    return value;
  });
  try {
    return await Promise.race([
      guarded,
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}
