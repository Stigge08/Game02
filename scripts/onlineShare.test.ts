// @vitest-environment node
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { Client } from "@colyseus/sdk";
import { describe, expect, it } from "vitest";

function waitForOutput(child: ChildProcess, pattern: RegExp): Promise<RegExpMatchArray> {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for launcher:\n${output}`)), 30_000);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      const match = output.match(pattern);
      if (match) {
        clearTimeout(timer);
        resolve(match);
      }
    };
    child.stdout?.on("data", read);
    child.stderr?.on("data", read);
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("close", (code, signal) => {
      clearTimeout(timer);
      reject(new Error(`Launcher exited ${signal ?? code}:\n${output.slice(-4000)}`));
    });
  });
}

describe.skipIf(process.platform === "win32")("online share launcher", () => {
  it("prints a usable link and stops its local services", async () => {
    const directory = await mkdtemp(join(tmpdir(), "game-share-test-"));
    const executable = join(directory, "cloudflared");
    const pidFile = join(directory, "pids");
    const preload = join(directory, "preload.mjs");
    await writeFile(preload, `
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (input, options) => {
  const url = new URL(input);
  const match = url.hostname.match(/^port-(\\d+)\\.trycloudflare\\.com$/);
  return fetchOriginal(match ? \`http://127.0.0.1:\${match[1]}\${url.pathname}\` : input, options);
};
`);
    await writeFile(executable, `#!${process.execPath}
require("node:fs").appendFileSync(process.env.SHARE_TEST_PIDS, process.pid + "\\n");
const url = process.argv[process.argv.indexOf("--url") + 1];
const port = new URL(url).port;
console.error("https://port-" + port + ".trycloudflare.com");
console.error("Registered tunnel connection");
setInterval(() => {}, 1000);
`, { mode: 0o755 });
    const child = spawn(process.execPath, ["--import", preload, "--import", "tsx", "scripts/onlineShare.ts"], {
      cwd: process.cwd(),
      env: { ...process.env, PATH: `${directory}${delimiter}${process.env.PATH ?? ""}`, CLOUDFLARED_PATH: executable, SHARE_TEST_PIDS: pidFile },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let webPort = "";
    let gamePort = "";
    let pids: number[] = [];
    try {
      const [, link] = await waitForOutput(child, /Share this link:\s*(https:\/\/[^\s]+)/);
      const share = new URL(link);
      webPort = share.hostname.match(/^port-(\d+)\.trycloudflare\.com$/)?.[1] ?? "";
      const game = new URL(share.searchParams.get("server")!);
      gamePort = game.hostname.match(/^port-(\d+)\.trycloudflare\.com$/)?.[1] ?? "";
      expect(webPort).not.toBe("");
      expect(gamePort).not.toBe("");
      expect(gamePort).not.toBe(webPort);
      expect(share.searchParams.has("online")).toBe(false);
      pids = (await readFile(pidFile, "utf8")).trim().split("\n").map(Number);
      expect(pids).toHaveLength(2);
      const page = await fetch(`http://127.0.0.1:${webPort}/`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain("game-canvas");
      const client = new Client(`http://127.0.0.1:${gamePort}`);
      const first = await client.create("game");
      const second = await client.joinById(first.roomId);
      expect(first.roomId).toBe(second.roomId);
      await first.leave();
      await second.leave();
    } finally {
      const exited = new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) resolve();
        else child.once("exit", () => resolve());
      });
      child.kill("SIGINT");
      await exited;
      await new Promise((resolve) => setTimeout(resolve, 200));
      await rm(directory, { recursive: true, force: true });
    }
    for (const pid of pids) expect(() => process.kill(pid, 0)).toThrow();
    await expect(fetch(`http://127.0.0.1:${webPort}/`)).rejects.toThrow();
    await expect(fetch(`http://127.0.0.1:${gamePort}/`)).rejects.toThrow();
  }, 45_000);

  it("reports tunnel startup failure and exits without printing a link", async () => {
    const directory = await mkdtemp(join(tmpdir(), "game-share-failure-"));
    await writeFile(join(directory, "cloudflared"), \`#!\${process.execPath}\nconsole.error('test tunnel failure'); process.exit(1);\n\`, { mode: 0o755 });
    const child = spawn(process.execPath, ["--import", "tsx", "scripts/onlineShare.ts"], {
      cwd: process.cwd(),
      env: { ...process.env, PATH: `${directory}${delimiter}${process.env.PATH ?? ""}`, CLOUDFLARED_PATH: join(directory, "cloudflared") },
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      const output = waitForOutput(child, /tunnel stopped \(1\)\.[\s\S]*test tunnel failure/);
      const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));
      await expect(output).resolves.toBeTruthy();
      expect(await exited).toBe(1);
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGINT");
      await rm(directory, { recursive: true, force: true });
    }
  }, 45_000);
});
