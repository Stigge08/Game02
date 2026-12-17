import { spawn, type ChildProcess } from "node:child_process";
import { build, preview, type PreviewServer } from "vite";
import { server } from "../server/app.config.js";

const children = new Set<ChildProcess>();
let previewServer: PreviewServer | undefined;
let gameStarted = false;
let stopping = false;

function stop(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  previewServer?.httpServer.close();
  if (gameStarted) void server.gracefullyShutdown(false);
  process.exitCode = code;
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => stop(0));
}

function startTunnel(name: string, port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const executable = process.env.CLOUDFLARED_PATH?.trim() || "cloudflared";
    const child = spawn(executable, [
      "tunnel", "--no-autoupdate", "--loglevel", "info", "--url", `http://127.0.0.1:${port}`,
      "--http-host-header", `127.0.0.1:${port}`,
    ], { stdio: ["ignore", "pipe", "pipe"] });
    children.add(child);
    let output = "";
    let url: string | undefined;
    let connected = false;
    let ready = false;
    const timeout = setTimeout(() => {
      reject(new Error(`${name} tunnel did not become ready within 90 seconds.\n${output}`));
    }, 90_000);
    const read = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-16_384);
      url ??= output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0];
      connected ||= output.includes("Registered tunnel connection");
      if (!ready && url && connected) {
        ready = true;
        clearTimeout(timeout);
        resolve(url);
      }
    };
    child.stdout?.on("data", read);
    child.stderr?.on("data", read);
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(new Error(`Could not start cloudflared for ${name}: ${error.message}. Make sure cloudflared is installed.`));
    });
    child.once("exit", (code, signal) => {
      clearTimeout(timeout);
      children.delete(child);
      if (stopping) return;
      const error = new Error(`${name} tunnel stopped (${signal ?? code}).\n${output}`);
      if (ready) {
        console.error(error.message);
        stop(1);
      } else {
        reject(error);
      }
    });
  });
}

async function waitForEndpoint(name: string, url: string, expectedStatuses: readonly number[]): Promise<void> {
  const deadline = Date.now() + 90_000;
  let detail = "not yet reachable";
  await new Promise((resolve) => setTimeout(resolve, 3_000));
  while (!stopping && Date.now() < deadline) {
    try {
      const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(3_000) });
      if (expectedStatuses.includes(response.status)) return;
      detail = `HTTP ${response.status}`;
    } catch (error) {
      detail = error instanceof Error
        ? `${error.message}${error.cause instanceof Error ? `: ${error.cause.message}` : ""}`
        : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  if (!stopping) throw new Error(`${name} tunnel is not publicly reachable: ${detail}`);
}

async function main(): Promise<void> {
  console.log("Building the game for sharing...");
  await build();
  if (stopping) return;
  await server.listen(0, "127.0.0.1");
  gameStarted = true;
  if (stopping) {
    await server.gracefullyShutdown(false);
    return;
  }
  const gameAddress = server.transport.server?.address();
  if (!gameAddress || typeof gameAddress === "string") throw new Error("Could not determine game server port.");
  previewServer = await preview({
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  if (stopping) {
    previewServer.httpServer.close();
    return;
  }
  const webAddress = previewServer.httpServer.address();
  if (!webAddress || typeof webAddress === "string") throw new Error("Could not determine web server port.");
  console.log("Starting Cloudflare quick tunnels...");
  const [webUrl, gameUrl] = await Promise.all([
    startTunnel("Web", webAddress.port),
    startTunnel("Game", gameAddress.port),
  ]);
  if (stopping) return;
  console.log("Waiting for both public tunnel addresses to respond...");
  await Promise.all([
    waitForEndpoint("Web", webUrl, [200]),
    waitForEndpoint("Game", gameUrl, [200, 404, 405]),
  ]);
  if (stopping) return;
  const shareUrl = new URL(webUrl);
  shareUrl.searchParams.set("server", gameUrl);
  console.log(`\nShare this link:\n${shareUrl.href}\n\nKeep this terminal open. Press Ctrl+C to stop.\n`);
}

main().catch((error: unknown) => {
  if (stopping) return;
  console.error(error instanceof Error ? error.message : String(error));
  stop(1);
});
