import { performance } from "node:perf_hooks";
import { cpus } from "node:os";
import RAPIER from "@dimforge/rapier3d-compat";
import { createPhysicsSandbox, PHYSICS_TIMESTEP } from "../../src/game/physicsSandbox.js";
import { FractureDebris } from "../../src/game/fractureDebris.js";
import { RagdollPhysics } from "../../src/game/ragdollPhysics.js";
import { ARENA_COLLIDERS, BRICK_COLLIDERS } from "../../shared/arena.js";
import {
  ARENA_BRICKS,
  BrickIntegrity,
  MAX_FRACTURE_PIECES,
  connectedGroups,
} from "../../shared/fracture.js";
import { RAGDOLL_BUDGET } from "../../shared/ragdolls.js";

// Client-side worst case: every structure brick as a static collider, a collapsing hut island,
// the fracture piece budget filled with chips, and the ragdoll budget filled.
const WARMUP_STEPS = 60;
const SAMPLE_STEPS = 600;

const sandbox = await createPhysicsSandbox([...ARENA_COLLIDERS, ...BRICK_COLLIDERS]);
const events = new RAPIER.EventQueue(true);
const debris = new FractureDebris(sandbox.world, ARENA_BRICKS);
const ragdolls = new RagdollPhysics(sandbox.world);
const bricks = new BrickIntegrity();
const base = ARENA_COLLIDERS.length;

const spawnStart = performance.now();
const hut = ARENA_BRICKS.filter((brick) => brick.componentId.startsWith("test-") && brick.grounded);
const changes = bricks.applyDamages(hut.map((brick) => ({ index: brick.index, damage: 999 })));
for (const change of changes) sandbox.setStaticColliderEnabled(base + change.index, false);
const impact = { origin: { x: 8.5, y: 1, z: 2.5 }, strength: 7 };
debris.spawnDestroyed(changes.filter((change) => change.value === 0).map((change) => change.index), impact);
const detached = changes.filter((change) => change.value < 0).map((change) => change.index);
for (const island of connectedGroups(detached, bricks.adjacency)) debris.spawnIsland(island, impact);
const walls = ARENA_BRICKS.filter((brick) => brick.componentId.startsWith("building") && brick.kind === "wall");
for (let i = 0; debris.size < MAX_FRACTURE_PIECES && i < walls.length; i += 4) {
  debris.spawnDestroyed(walls.slice(i, i + 4).map((brick) => brick.index), { origin: { x: walls[i].position[0], y: 1, z: walls[i].position[2] + 1 }, strength: 5 });
}
for (let i = 0; i < RAGDOLL_BUDGET; i += 1) {
  ragdolls.spawn(`ragdoll-${i}`, { position: { x: -6 + i * 1.5, y: 0, z: 6 }, yaw: i, impulse: { x: 20, y: 10, z: 0 } });
}
const spawnMs = performance.now() - spawnStart;

const step = () => sandbox.step(PHYSICS_TIMESTEP, undefined, () => {
  debris.afterStep(events, PHYSICS_TIMESTEP);
  debris.step(PHYSICS_TIMESTEP);
  ragdolls.step(PHYSICS_TIMESTEP);
}, events);
for (let i = 0; i < WARMUP_STEPS; i += 1) step();
const times: number[] = [];
for (let i = 0; i < SAMPLE_STEPS; i += 1) {
  const start = performance.now();
  step();
  times.push(performance.now() - start);
}
const sorted = [...times].sort((a, b) => a - b);
const percentile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];

console.log(JSON.stringify({
  node: process.version,
  platform: `${process.platform} ${process.arch}`,
  cpu: cpus()[0]?.model,
  stepSeconds: PHYSICS_TIMESTEP,
  bricks: ARENA_BRICKS.length,
  fracturePieces: debris.size,
  ragdolls: ragdolls.size,
  rigidBodies: sandbox.world.bodies.len(),
  colliders: sandbox.world.colliders.len(),
  spawnMs,
  meanMs: times.reduce((sum, value) => sum + value, 0) / times.length,
  p95Ms: percentile(0.95),
  p99Ms: percentile(0.99),
  maxMs: sorted[sorted.length - 1],
  note: "Node Rapier stepping only; the browser additionally renders instanced bricks and pieces.",
}, null, 2));
sandbox.world.free();
