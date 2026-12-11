import { performance } from "node:perf_hooks";
import { cpus } from "node:os";
import { GameRoom } from "../rooms/GameRoom.js";
import { PlayerState } from "../../shared/gameState.js";
import { ARENA_BRICKS } from "../../shared/fracture.js";

const WARMUP_TICKS = 180;
const SAMPLE_TICKS = 600;
const TICK_MS = 1000 / 30;
// --breach collapses the test hut and blasts holes in both buildings before sampling.
const withBreach = process.argv.includes("--breach");
const withRagdolls = process.argv.includes("--ragdolls");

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
    let breachMs = 0;
    if (withBreach) {
      const hut = ARENA_BRICKS.filter((brick) => brick.componentId.startsWith("test-") && brick.grounded);
      const holes = ARENA_BRICKS.filter((brick) => brick.componentId.endsWith("wall-north") &&
        brick.componentId.startsWith("building") && brick.position[1] < 2);
      const start = performance.now();
      room.damageBricks([...hut, ...holes].map((brick) => ({ index: brick.index, damage: 999 })), { x: 0, y: 1, z: 0 }, 7);
      breachMs = performance.now() - start;
    }
    if (withRagdolls) {
      for (let i = 0; i < 8; i += 1) {
        room.ragdolls.spawn(`benchmark-ragdoll-${i}`, i % 2 === 0 ? "player" : "target", {
          weaponSlot: 0, x: -10 + i * 2.5, y: 0, z: -10, yaw: 0, vx: 0, vy: 0, vz: 0, ix: 0, iy: 0, iz: 0,
        });
      }
    }
    const ragdollsAtPeak = room.ragdolls.size;
    for (let i = 0; i < WARMUP_TICKS; i += 1) runTick(TICK_MS);
    const memoryBefore = process.memoryUsage();
    const times: number[] = [];
    for (let i = 0; i < SAMPLE_TICKS; i += 1) {
      const start = performance.now();
      runTick(TICK_MS);
      times.push(performance.now() - start);
    }
    const sorted = [...times].sort((a, b) => a - b);
    const percentile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];
    const memoryAfter = process.memoryUsage();
    return {
      players: playerCount,
      boxes: room.boxes.boxCount,
      intactBricks: room.bricks.intactCount,
      replicatedBricks: room.state.bricks.size,
      breachMs,
      ragdolls: room.ragdolls.size,
      ragdollsAtPeak,
      rigidBodies: room.boxes.sandbox.world.bodies.len(),
      colliders: room.boxes.sandbox.world.colliders.len(),
      meanMs: times.reduce((sum, value) => sum + value, 0) / times.length,
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      maxMs: sorted[sorted.length - 1],
      heapUsedBytes: [memoryBefore.heapUsed, memoryAfter.heapUsed],
      rssBytes: [memoryBefore.rss, memoryAfter.rss],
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
  withBreach,
  withRagdolls,
  note: "Synchronous room simulation only; AI fire, networking, state encoding and real-time scheduling are excluded. Ragdolls and fracture pieces are client-simulated (see benchmark:fracture).",
  results: [await benchmark(2), await benchmark(8)],
}, null, 2));
