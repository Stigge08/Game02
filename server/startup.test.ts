// @vitest-environment node
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Client } from "@colyseus/sdk";
import { expect, it } from "vitest";
import { PRACTICE_ROOM } from "../shared/playSession.js";
import { SESSION_MESSAGES, type SessionSnapshot } from "../shared/session.js";
import type { GameState } from "../shared/gameState.js";

const reconnect = (token: string) => new Client("http://127.0.0.1:2608").reconnect<GameState>(token);

it("recovers a session through the actual server entrypoint without a test-only WebSocket global", async () => {
  const child = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: "2608", NODE_OPTIONS: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const startup = new Promise<void>((resolve, reject) => {
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes("Game server listening")) resolve();
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("error", reject);
    child.once("exit", (code) => reject(new Error(`Server exited (${code}): ${output}`)));
  });
  let recovered: Awaited<ReturnType<typeof reconnect>> | undefined;
  try {
    await startup;
    const original = await new Client("http://127.0.0.1:2608").create<GameState>(PRACTICE_ROOM);
    original.onMessage("*", () => {});
    await expect.poll(() => original.state.players.size).toBe(1);
    const id = original.sessionId;
    const token = original.reconnectionToken;
    original.reconnection.enabled = false;
    const disconnected = new Promise<void>((resolve) => original.onLeave.once(() => resolve()));
    original.connection.close(4010);
    await disconnected;
    recovered = await reconnect(token);
    recovered.onMessage("*", () => {});
    const current = new Promise<SessionSnapshot>((resolve) => {
      recovered!.onMessage(SESSION_MESSAGES.snapshot, resolve);
      recovered!.send(SESSION_MESSAGES.synchronize, {});
    });
    expect(await current).toMatchObject({ health: 100, alive: true, downed: false, scenario: "standard" });
    expect(recovered.sessionId).toBe(id);
    await expect.poll(() => recovered!.state.players.size).toBe(1);
  } finally {
    if (recovered?.connection.isOpen) await recovered.leave();
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
  }
}, 15_000);
