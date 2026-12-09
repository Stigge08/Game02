import { performance } from "node:perf_hooks";
import { cpus } from "node:os";
import { GameRoom } from "../rooms/GameRoom.js";
import { PlayerState } from "../../shared/gameState.js";
import { TEST_STRUCTURE } from "../../shared/structures.js";

const WARMUP_TICKS = 180;
const SAMPLE_TICKS = 600;
const TICK_MS = 1000 / 30;
const withDebris = process.argv.includes("--debris");

async function benchmark(playerCount: number) {
  const room = new GameRoom();
  let tick: ((deltaMs: number) => void) | undefined;
  room.setSimulationInterval = (callback) => { tick = callback; };
  await room.onCreate();
  if (!tick || !room.boxes) throw new Error("Server simulation did not initialize");
  const runTick = tick;
  try {
    room.sim.firing = false;
    for (let i = 0; i < playerCount; i += 1) {
      const player = new PlayerState();
      player.id = `benchmark-${i}`;
      player.x = -14 + (i % 4) * 2;
      player.z = 12 + Math.floor(i / 4) * 2;
      room.state.players.set(player.id, player);
      room.boxes.addPlayer(player.id, player);
    }
    if (withDebris) {
      for (const component of TEST_STRUCTURE.components) room.boxes.setStructureAttached(component.id, false);
    }
    for (let i = 0; i < WARMUP_TICKS; i += 1) runTick(TICK_MS);
    const times: number[] = [];
    for (let i = 0; i < SAMPLE_TICKS; i += 1) {
      const start = performance.now();
      runTick(TICK_MS);
      times.push(performance.now() - start);
    }
    const sorted = [...times].sort((a, b) => a - b);
    const percentile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];
    return {
      players: playerCount,
      boxes: room.boxes.boxCount,
      debris: room.boxes.debris.size,
      meanMs: times.reduce((sum, value) => sum + value, 0) / times.length,
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      maxMs: sorted[sorted.length - 1],
    };
  } finally {
    room.onDispose();
  }
}

console.log(JSON.stringify({
  node: process.version,
  platform: `${process.platform} ${process.arch}`,
  cpu: cpus()[0]?.model,
  warmupTicks: WARMUP_TICKS,
  sampleTicks: SAMPLE_TICKS,
  tickMs: TICK_MS,
  withDebris,
  note: "Synchronous room simulation only; AI fire, networking, state encoding and real-time scheduling are excluded.",
  results: [await benchmark(2), await benchmark(8)],
}, null, 2));
