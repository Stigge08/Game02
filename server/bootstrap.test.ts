// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";

describe("server runtime compatibility", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("provides the installed WebSocket implementation when the runtime has none", async () => {
    vi.stubGlobal("WebSocket", undefined);
    await import("./bootstrap.js");
    expect(globalThis.WebSocket).toBe(WebSocket);
    expect(globalThis.WebSocket.OPEN).toBe(1);
  });

  it("does not replace a runtime-provided WebSocket implementation", async () => {
    class NativeWebSocket {}
    vi.stubGlobal("WebSocket", NativeWebSocket);
    await import("./bootstrap.js");
    expect(globalThis.WebSocket).toBe(NativeWebSocket);
  });
});
