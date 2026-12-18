import { describe, expect, it, vi } from "vitest";
import { SessionWorldLoad } from "./sessionWorldLoad";

function pendingAssets() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((complete, fail) => {
    resolve = complete;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe("session world load", () => {
  it("deploys an installed official world and waits for the custom world to finish loading", async () => {
    const deploy = vi.fn();
    const load = new SessionWorldLoad(() => {
      if (load.status === "ready") deploy();
    }, vi.fn());
    await load.load(() => Promise.resolve());
    expect(deploy).toHaveBeenCalledTimes(1);

    const assets = pendingAssets();
    const installing = load.load(() => assets.promise);
    expect(load.status).toBe("loading");
    expect(deploy).toHaveBeenCalledTimes(1);

    assets.resolve();
    await installing;
    expect(load.status).toBe("ready");
    expect(deploy).toHaveBeenCalledTimes(2);
  });

  it("does not commit a stale custom world after cancelling and deploying an official one", async () => {
    const failure = vi.fn();
    const load = new SessionWorldLoad(vi.fn(), failure);
    const assets = pendingAssets();
    const commit = vi.fn();
    const dispose = vi.fn();
    const custom = load.load(async (isCurrent) => {
      await assets.promise;
      if (isCurrent()) commit();
      else dispose();
    });

    load.invalidate();
    expect(load.status).toBe("idle");
    await load.load(() => Promise.resolve());
    assets.resolve();
    await custom;

    expect(commit).not.toHaveBeenCalled();
    expect(dispose).toHaveBeenCalledOnce();
    expect(failure).not.toHaveBeenCalled();
    expect(load.status).toBe("ready");
  });

  it("ignores an old rejection but reports the current failure and lets Retry install the world", async () => {
    const failure = vi.fn();
    const load = new SessionWorldLoad(vi.fn(), failure);
    const oldAssets = pendingAssets();
    const oldLoad = load.load(() => oldAssets.promise);
    const activeAssets = pendingAssets();
    const activeLoad = load.load(() => activeAssets.promise);
    oldAssets.reject(new Error("Previous map asset unavailable"));
    await oldLoad;
    expect(failure).not.toHaveBeenCalled();
    expect(load.status).toBe("loading");

    const error = new Error("Selected map asset unavailable");
    activeAssets.reject(error);
    await activeLoad;
    expect(failure).toHaveBeenCalledExactlyOnceWith(error);
    expect(load.status).toBe("idle");

    await load.load(() => Promise.resolve());
    expect(load.status).toBe("ready");
    expect(failure).toHaveBeenCalledOnce();
  });
});
