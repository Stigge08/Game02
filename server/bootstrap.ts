import { Encoder } from "@colyseus/schema";
import { WebSocket } from "ws";

// Full room snapshots for heavily damaged maps exceed the schema encoder's
// 16 KB default. Give the server encoder enough initial capacity to avoid
// repeated buffer growth/re-encoding during late-join synchronization.
Encoder.BUFFER_SIZE = 64 * 1024;

// Colyseus recovery checks WebSocket.OPEN even on Node 20, which has no native global.
if (typeof globalThis.WebSocket === "undefined") {
  Object.defineProperty(globalThis, "WebSocket", {
    value: WebSocket,
    configurable: true,
    writable: true,
  });
}
