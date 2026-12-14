import { WebSocket } from "ws";

// Colyseus recovery checks WebSocket.OPEN even on Node 20, which has no native global.
if (typeof globalThis.WebSocket === "undefined") {
  Object.defineProperty(globalThis, "WebSocket", {
    value: WebSocket,
    configurable: true,
    writable: true,
  });
}
