import { paintRoads } from "../../src/presentation/proceduralLayout.js";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium, type Browser } from "playwright";
import { build, preview } from "vite";
import { server } from "../app.config.js";
import { GameRoom } from "../rooms/GameRoom.js";
import { officialMapCatalog } from "../officialMaps.js";
import { CUSTOM_MAP_LIBRARY_KEY } from "../../src/presentation/customMapLibrary.js";
import type { BenchmarkFrame } from "../../src/benchmarkCapture.js";
import { benchmarkMap, botSpawn, percentile, benchmarkSchedule, type Workload } from "./scenario.js";

import { benchmarkRoute } from "../../src/benchmarkCamera.js";
import { frameSpikes, distribution, TickProfile } from "./profile.js";

function integer(name: string, fallback: number, min: number, max: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be ${min}–${max}`);
  return value;
}
const settings = {
  camera: benchmarkRoute(process.env.BENCHMARK_CAMERA),
  full: process.env.BENCHMARK_FULL === "1" && process.env.BENCHMARK_DIAGNOSTIC !== "1",
  diagnostic: process.env.BENCHMARK_DIAGNOSTIC === "1",
  rigs: process.env.BENCHMARK_RIGS !== "0",
  terrain: process.env.BENCHMARK_TERRAIN === "1",
  twoClients: process.env.BENCHMARK_TWO_CLIENTS === "1",
  maxBots: integer("BENCHMARK_MAX_BOTS", 50, 5, 50),
  maxBuildings: integer("BENCHMARK_MAX_BUILDINGS", 50, 5, 50),
  seconds: process.env.BENCHMARK_SECONDS ? integer("BENCHMARK_SECONDS", 30, 2, 120) : undefined,
  seed: integer("BENCHMARK_SEED", 12345, 0, 2 ** 31 - 1),
  destruction: process.env.BENCHMARK_DESTRUCTION !== "0",
  headless: Boolean(process.env.CI) || process.env.BENCHMARK_HEADLESS === "1",
};
const { smokeSeconds, workloads } = benchmarkSchedule(settings);
const output = join("benchmark-results", settings.camera === "ground" ? "ground" : "", settings.terrain ? "terrain" : "", settings.diagnostic ? "diagnostic" : "");
// Dense maps can require more than 90 seconds to deploy on hosted software rendering.
const DEPLOY_TIMEOUT_MS = 180_000;
const mean = (values: readonly number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const peak = (values: readonly number[]) => values.length ? Math.max(...values) : null;
const mib = (bytes: number) => bytes / 1024 / 1024;
type StageResult = Workload & {
  serverPhasesMs: ReturnType<TickProfile["report"]>;
  clientPhasesMs: Record<string, ReturnType<typeof distribution>>;
  spikes: ReturnType<typeof frameSpikes>;
  rigsPeak: number;
  blastMs: number | null;
  peerVerified?: boolean;
  source: string; seconds: number; elapsedSeconds: number;
  fps: number; lowFps: number; p95FrameMs: number; frames: number;
  serverTicks: number; serverTickMeanMs: number | null; serverTickP95Ms: number | null;
  serverPhysicsMs: number | null; serverActiveBodies: number; serverTickHz: number; clientBodiesPeak: number | null;
  drawCallsMean: number | null; trianglesMean: number | null; debrisPeak: number | null;
  clientHeapPeakMiB: number | null; serverRSSMiB: number; serverHeapMiB: number;
  damagedBricks: number; runtimeErrors: string[];
  renderer: string; width: number; height: number;
};
const results: StageResult[] = [];
let failure: string | null = null;
const report = () => ({
  schemaVersion: 3, commit: process.env.GITHUB_SHA ?? null, settings, node: process.version,
  platform: `${process.platform} ${process.arch}`, cpu: cpus()[0]?.model,
  note: "One measured viewport and server-owned bots. Optional peer joins after timing. Hosted software-rendered FPS is relative only. Tick timing excludes patch encoding and transport. Server memory includes the benchmark harness and Vite build process.",
  results, failure,
});
function writeReport() {
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "report.json"), JSON.stringify(report(), null, 2));
}
function summary() {
  const fmt = (n: number | null) => n === null ? "n/a" : n.toFixed(1);
  const rows = results.map(r => `| ${r.source} (blast ${+r.destruction}, rigs ${+r.rigs}) | ${r.bots} | ${r.buildings} | ${fmt(r.fps)} | ${fmt(r.lowFps)} | ${fmt(r.p95FrameMs)} | ${r.spikes.over50} | ${fmt(r.serverTickP95Ms)} | ${fmt(r.serverTickHz)} | ${fmt(r.serverPhysicsMs)} | ${fmt(r.drawCallsMean)} | ${fmt(r.trianglesMean)} | ${r.serverActiveBodies} | ${fmt(r.clientHeapPeakMiB)} | ${fmt(r.serverRSSMiB)} | ${r.damagedBricks} |`);
  const markdown = [
    "## Game02 performance playtest · " + settings.camera,
    "Informational timings; crashes, missing stages, connection errors and invalid workload fail. Hosted FPS is not the M1 hardware baseline.",
    "", "| Map | Bots | Buildings | FPS | 1% low | Frame p95 ms | >50 ms frames | Tick p95 ms | Tick Hz | Server physics ms | Draw calls | Triangles | Active server bodies | Client heap MiB | Server RSS MiB | Damaged bricks |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...rows, "", failure ? "Benchmark failed; see report.json and job log." : "Benchmark completed.",
  ].join("\n");
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + "\n");
}

let active: { profile: TickProfile; room?: GameRoom; ticks: number[]; physicsMs: number; physicsSteps: number; sampling: boolean; errors: string[] } | undefined;
const originalJoin = GameRoom.prototype.onJoin;
const originalTick = GameRoom.prototype["tick"];
// Only this isolated process installs these hooks. Normal room limits and code stay unchanged.
GameRoom.prototype.onJoin = function(client, options) {
  originalJoin.call(this, client, options);
  if (active && !active.room) active.room = this;
};
GameRoom.prototype["tick"] = function(deltaMs: number) {
  const target = active?.room === this && active.sampling ? active : undefined;
  const start = performance.now();
  target?.profile.begin();
  try { originalTick.call(this, deltaMs); }
  catch (error) { target?.errors.push(String(error)); throw error; }
  if (target) {
    target.ticks.push(performance.now() - start);
    target.profile.end();
    const physics = this.boxes?.sandbox.takeStepStats();
    if (physics) {
      target.physicsMs += physics.averageMs * physics.steps;
      target.physicsSteps += physics.steps;
    }
  }
};

async function runStage(browser: Browser, clientUrl: string, serverUrl: string, stage: Workload & { seconds: number }, official?: ReturnType<typeof officialMapCatalog>[number]) {
  const map = official ? undefined : benchmarkMap(stage.buildings, settings.seed);
  if (map && settings.terrain) paintRoads(map, map.bounds.maxX, { biome: "jungle" });
  const mapId = official?.map.id ?? map!.id;
  const selection = official ? `official:${mapId}` : `custom:${mapId}`;
  // Official cards use the official: key; use the actual card selection via the arrival route.
  const source = official ? "official smoke" : "custom";
  const { seconds } = stage;
  console.log(`Starting ${source}: ${stage.bots} bots / ${stage.buildings} buildings (${seconds}s)`);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors: string[] = [];
  active = { profile: new TickProfile(), ticks: [], physicsMs: 0, physicsSteps: 0, sampling: false, errors };
  const metrics = active;
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("crash", () => errors.push("Browser page crashed"));
  page.on("console", message => {
    if (message.type() !== "error") return;
    const { url } = message.location();
    errors.push(url ? `${message.text()} (${url})` : message.text());
  });
  try {
    if (map) await context.addInitScript(({ key, value }) => localStorage.setItem(key, value),
      { key: CUSTOM_MAP_LIBRARY_KEY, value: JSON.stringify([map]) });
    const url = new URL(clientUrl);
    url.searchParams.set("server", serverUrl);
    url.searchParams.set("deployMap", selection);
    url.searchParams.set("benchmark", "1");
    url.searchParams.set("camera", settings.camera);
    url.searchParams.set("rigs", stage.rigs ? "1" : "0");
    await page.goto(url.href, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForFunction(id => window.__game02Benchmark?.ready && window.__game02Benchmark.mapId === id,
      mapId, { timeout: DEPLOY_TIMEOUT_MS });
    const room = metrics.room;
    if (!room?.boxes) throw new Error("Missing authoritative benchmark room");
    if (room["runtimeMapDefinition"]?.id !== mapId) throw new Error("Connected to the wrong map");
    // Authored benchmark maps carry one player spawn. Scale actual server AI without changing the shipped limit.
    const existing = [...room.state.players.values()].filter(actor => actor.bot).length;
    if (existing > stage.bots) throw new Error("Unexpected authored bot count");
    for (let i = existing; i < stage.bots; i++) room["addBot"](i % 2 === 0 ? 1 : 2, botSpawn(i));
    await page.waitForFunction(count => window.__game02Benchmark?.bots === count, stage.bots, { timeout: 45_000 });
    await sleep(3_000);
    const startBricks = room.bricks.intactCount;
    room.boxes.sandbox.takeStepStats();
    metrics.profile.instrument(room, ["tickSparring", "visibleOpponent", "moveBots", "stepFirearmProjectiles",
      "tickBoxes", "tickFieldTools", "tickPlayerLifecycle", "damageBricks"]);
    metrics.profile.instrument(room.boxes, ["step", "moveSoldier", "castBox"]);
    metrics.sampling = true;
    await page.evaluate(() => window.__game02Benchmark!.start());
    const start = performance.now();
    // Controlled damage through the existing authoritative blast + fracture path, during measurement.
    await sleep(seconds * 1000 / 3);
    let blastMs = null;
    if (stage.destruction) {
      const wall = room.bricks.bricks.find(b => b.grounded && room.bricks.isIntact(b.index));
      const owner = room.clients[0]?.sessionId;
      if (!wall || !owner) throw new Error("No suitable structural destruction target");
      const [x, y, z] = wall.position;
      const position = { x, y, z };
      const blastStart = performance.now();
      room.boxes.applyBlastImpulse(position, owner);
      room["applyExplosion"](position, owner, undefined, 1, "launcher");
      if (room.bricks.intactCount === startBricks) {
        room.damageBricks([{ index: wall.index, damage: wall.maxIntegrity * 2 }], position, 7, owner);
      }
      blastMs = performance.now() - blastStart;
    }
    await sleep(Math.max(0, seconds * 1000 - (performance.now() - start)));
    const capture = await page.evaluate(() => {
      const b = window.__game02Benchmark!;
      return { ready: b.ready, connected: b.connected, bots: b.bots, mapId: b.mapId,
        renderer: b.renderer, width: b.width, height: b.height, frames: b.stop() };
    });
    metrics.sampling = false;
    const elapsedSeconds = (performance.now() - start) / 1000;
    const frames: BenchmarkFrame[] = capture.frames;
    if (!capture.ready || !capture.connected || capture.bots !== stage.bots || capture.mapId !== mapId) errors.push("Session did not remain synchronized at the requested load");
    if (frames.length < 2 || !metrics.ticks.length || !frames.some(f => f.calls > 0 && f.triangles > 0)) throw new Error("No valid rendered frame or server tick samples");
    const frameMs = frames.map(f => f.ms);
    const frameMean = mean(frameMs)!;
    const memory = process.memoryUsage();
    let activeBodies = 0;
    room.boxes.sandbox.world.forEachRigidBody(body => { if (body.isDynamic() && !body.isSleeping()) activeBodies++; });
    const damagedBricks = startBricks - room.bricks.intactCount;
    if (stage.destruction && damagedBricks <= 0) errors.push("Controlled destruction did not destroy any bricks");
    const rigsPeak = peak(frames.map(f => f.rigs))!;
    if (stage.rigs !== (rigsPeak > 0)) errors.push("Client rig workload mismatch");
    const phases = ["updateMs", "simulationMs", "rigMs", "renderMs"] as const;
    results.push({
      spikes: frameSpikes(frames), rigsPeak, blastMs, serverPhasesMs: metrics.profile.report(),
      clientPhasesMs: Object.fromEntries(phases.map(key => [key, distribution(frames.map(f => f[key]))])),
      source, ...stage, elapsedSeconds, fps: 1000 / frameMean,
      lowFps: 1000 / mean([...frameMs].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(frameMs.length * 0.01))))!,
      p95FrameMs: percentile(frameMs, 0.95)!, frames: frames.length,
      serverTicks: metrics.ticks.length, serverTickHz: metrics.ticks.length / elapsedSeconds, serverTickMeanMs: mean(metrics.ticks), serverTickP95Ms: percentile(metrics.ticks, 0.95),
      serverPhysicsMs: metrics.physicsSteps ? metrics.physicsMs / metrics.physicsSteps : null,
      serverActiveBodies: activeBodies, clientBodiesPeak: peak(frames.map(f => f.bodies)),
      drawCallsMean: mean(frames.map(f => f.calls)), trianglesMean: mean(frames.map(f => f.triangles)),
      debrisPeak: peak(frames.map(f => f.debris)),
      clientHeapPeakMiB: peak(frames.flatMap(f => f.heapBytes === null ? [] : [mib(f.heapBytes)])),
      serverRSSMiB: mib(memory.rss), serverHeapMiB: mib(memory.heapUsed), damagedBricks,
      runtimeErrors: [...errors], renderer: capture.renderer, width: capture.width, height: capture.height,
    });
    writeReport();
    if (errors.length) throw new Error(errors.join("\n"));
    // Join after the sample window so the second viewport does not skew the FPS baseline.
    if (settings.twoClients) {
      const peer = await context.newPage();
      peer.on("pageerror", e => errors.push(e.message));
      peer.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      await peer.goto(url.href, { waitUntil: "domcontentloaded" });
      await peer.waitForFunction(({ id, bots }) => {
        const b = window.__game02Benchmark;
        return b?.ready && b.connected && b.mapId === id && b.bots === bots;
      }, { id: mapId, bots: stage.bots }, { timeout: DEPLOY_TIMEOUT_MS });
      const primaryConnected = await page.evaluate(id => {
        const b = window.__game02Benchmark;
        return b?.connected && b.ready && b.mapId === id;
      }, mapId);
      if (!primaryConnected || room.clients.length !== 2 || errors.length) throw new Error("Peer synchronization failed " + errors.join(" "));
      results[results.length - 1].peerVerified = true;
      writeReport();
      console.log("Two clients synchronized on " + source);
      await peer.close();
    }
  } catch (error) {
    const connectionStatus = await page.locator("#connection-status").textContent({ timeout: 5_000 })
      .catch(() => null);
    const workload = `${source}: ${stage.bots} bots / ${stage.buildings} buildings`;
    const detail = connectionStatus?.trim() || "Connection status unavailable";
    const message = `${workload} failed (${detail}; server room joined: ${Boolean(metrics.room)}): ${String(error)}`;
    console.error(message, errors, error);
    throw new Error(message, { cause: error });
  } finally {
    metrics.sampling = false;
    await metrics.room?.disconnect();
    await context.close();
    active = undefined;
  }
}

const outDir = mkdtempSync(join(tmpdir(), "game02-benchmark-"));
let browser: Browser | undefined;
let web: Awaited<ReturnType<typeof preview>> | undefined;
let listening = false;
try {
  await server.listen(0, "127.0.0.1");
  listening = true;
  const address = server.transport.server?.address();
  if (!address || typeof address === "string") throw new Error("Missing loopback server address");
  const serverUrl = `http://127.0.0.1:${address.port}`;
  await build({ mode: "benchmark", build: { outDir, emptyOutDir: true }, logLevel: "warn" });
  web = await preview({ mode: "benchmark", build: { outDir }, preview: { host: "127.0.0.1", port: 0 }, logLevel: "warn" });
  const webAddress = web.httpServer.address();
  if (!webAddress || typeof webAddress === "string") throw new Error("Missing browser server address");
  const clientUrl = `http://127.0.0.1:${webAddress.port}/`;
  browser = await chromium.launch({
    channel: process.env.BENCHMARK_CHROMIUM_PATH ? undefined : "chromium",
    executablePath: process.env.BENCHMARK_CHROMIUM_PATH,
    headless: settings.headless,
    args: settings.headless ? ["--enable-unsafe-swiftshader"] : [],
  });
  const official = officialMapCatalog().find(entry => entry.map.mode === "training-range");
  if (official) await runStage(browser, clientUrl, serverUrl, {
    seconds: smokeSeconds, rigs: settings.rigs, destruction: settings.destruction, bots: 5, buildings: official.map.entities.filter(e => e.kind === "structure").length,
  }, official);
  else throw new Error("No official Training Range available for parity smoke");
  for (const stage of workloads) {
    await runStage(browser, clientUrl, serverUrl, stage);
  }
} catch (error) {
  failure = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (web) await new Promise<void>(resolve => web!.httpServer.close(() => resolve()));
  if (listening) await server.gracefullyShutdown(false);
  rmSync(outDir, { recursive: true, force: true });
  writeReport();
  summary();
}
