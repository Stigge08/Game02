import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listen } from "colyseus";
import { NetworkClient, onlineSettings, type NetworkStatus, type PlayerClassLoadoutSnapshot } from "../src/net/networkClient.js";
import { NetSimulator } from "../src/net/netConditions.js";
import { server } from "./app.config.js";
import { GameRoom } from "./rooms/GameRoom.js";
import { BRICK_DESTROYED } from "../shared/fracture.js";
import { EYE_HEIGHT } from "../shared/protocol.js";
import { WEAPON_CATALOGUE } from "../shared/weapons.js";
import * as THREE from "three";
import { PlayerView } from "../src/presentation/playerView.js";
import type { WeaponEffectMessage } from "../shared/protocol.js";

const PORT = 2598;
const URL = `http://localhost:${PORT}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

describe("online settings", () => {
  it("is opt-in and builds the default or overridden server URL", () => {
    const base = { protocol: "http:", hostname: "127.0.0.1" };
    expect(onlineSettings({ ...base, search: "" }).enabled).toBe(false);
    expect(onlineSettings({ ...base, search: "?latency=120" }).enabled).toBe(false);
    expect(onlineSettings({ ...base, search: "?online=1" })).toEqual({
      enabled: true,
      url: "http://127.0.0.1:2567",
    });
    expect(onlineSettings({ ...base, search: "?online=1&server=http://x:1" }).url).toBe("http://x:1");
    expect(onlineSettings({ protocol: "https:", hostname: "g.example", search: "?online=1" }).url).toBe(
      "https://g.example:2567",
    );
  });
});

describe("network client", () => {
  beforeAll(async () => {
    GameRoom.targetsFire = false;
    await listen(server, PORT);
  });
  afterAll(async () => {
    await server.gracefullyShutdown(false);
  });

  it("keeps queued classes out of active loadout events and lets the current class cancel the queue", async () => {
    const active: PlayerClassLoadoutSnapshot[] = [], confirmed: PlayerClassLoadoutSnapshot[] = [], queued: PlayerClassLoadoutSnapshot[] = [];
    const client = new NetworkClient(URL, {
      onLocalClassLoadout: (loadout) => active.push(loadout),
      onClassLoadoutConfirmed: (loadout) => confirmed.push(loadout),
      onClassLoadoutQueued: (loadout) => queued.push(loadout),
    });
    try {
      await client.connect();
      client.sendClassLoadout("recon", ["proximity-bomb-kit"]);
      await expect.poll(() => confirmed.at(-1)?.classId).toBe("recon");
      await expect.poll(() => active.at(-1)?.classId).toBe("recon");
      client.lockClassLoadout();
      client.sendClassLoadout("assault", ["breach-kit"]);
      await expect.poll(() => queued.at(-1)).toEqual({ classId: "assault", toolOptionIds: ["breach-kit"] });
      expect(confirmed.at(-1)?.classId).toBe("recon");
      expect(active.at(-1)?.classId).toBe("recon");
      const count = confirmed.length;
      client.sendClassLoadout("recon", ["proximity-bomb-kit"]);
      await expect.poll(() => confirmed.length).toBe(count + 1);
      expect(confirmed.at(-1)).toEqual({ classId: "recon", toolOptionIds: ["proximity-bomb-kit"] });
      expect(queued).toHaveLength(1);
    } finally { await client.disconnect(); }
  });

  it("accepts third-person converged eye-origin shots but not camera-origin shots", async () => {
    const shooter = new NetworkClient(URL);
    let firearmEffects = 0;
    const victim = new NetworkClient(URL, {
      onWeaponEffect: (effect) => {
        if (effect.kind === "firearm" && effect.shooterId === shooter.localId) firearmEffects++;
      },
    });
    const target = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 0.3), new THREE.MeshBasicMaterial());
    target.position.set(-5, 1.5, 5);
    try {
      await shooter.connect();
      await victim.connect();
      const feet = new THREE.Vector3(-10, 0, 4.35);
      shooter.update(0.1, { ...pose, x: feet.x, z: feet.z, yaw: Math.PI / 2, pitch: -0.08 });
      victim.update(0.1, { ...pose, x: -5, z: 5 });
      await wait(200);
      const camera = new THREE.PerspectiveCamera();
      const view = new PlayerView(camera);
      view.setMode("third-person");
      view.update(feet, Math.PI / 2, -0.08, EYE_HEIGHT, false, 1 / 60, []);
      const aim = view.aimDirection(view.eye, [target]);
      const direction = { x: aim.x, y: aim.y, z: aim.z };
      shooter.sendShot({ weapon: 0, origin: { x: view.eye.x, y: view.eye.y, z: view.eye.z }, direction });
      await wait(200);
      expect(victim.localState.health).toBe(100 - WEAPON_CATALOGUE[0].damage);
      expect(firearmEffects).toBe(1);
      await wait(1000 / WEAPON_CATALOGUE[1].fireRate);
      shooter.sendShot({ weapon: 1, origin: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, direction });
      await wait(200);
      expect(victim.localState).toMatchObject({ health: 25, alive: true, downed: false });
      expect(firearmEffects).toBe(1);
    } finally {
      await shooter.disconnect();
      await victim.disconnect();
      target.geometry.dispose();
      target.material.dispose();
    }
  });

  it("reports remote joins, throttled pose updates and leaves", async () => {
    const log: string[] = [];
    const poses: { id: string; x: number }[] = [];
    const statuses: NetworkStatus[] = [];
    const first = new NetworkClient(URL, {
      onStatus: (status) => statuses.push(status),
      onRemoteJoin: (id) => log.push(`join:${id}`),
      onRemoteLeave: (id) => log.push(`leave:${id}`),
      onRemotePose: (id, remote) => poses.push({ id, x: remote.x }),
    });

    const second = new NetworkClient(URL);
    await first.connect();
    await second.connect();
    expect(statuses).toEqual(["connecting", "online"]);
    await wait(200);
    expect(log).toEqual([`join:${second.localId}`]);
    expect(first.remotePlayerCount).toBe(1);

    // Frames inside the send interval do not send; unchanged poses are not resent.
    second.update(0.01, { ...pose, x: 1 });
    second.update(0.06, { ...pose, x: 1 });
    second.update(0.06, { ...pose, x: 1 });
    await wait(200);
    expect(poses.at(-1)).toEqual({ id: second.localId, x: 1 });
    expect(poses.filter((entry) => entry.x === 1)).toHaveLength(1);

    await second.disconnect();
    await wait(200);
    expect(log.at(-1)).toMatch(/^leave:/);
    expect(first.remotePlayerCount).toBe(0);
    await first.disconnect();
    expect(first.status).toBe("offline");
  });

  it("shows a late joiner the players already in the room", async () => {
    const early = new NetworkClient(URL);
    await early.connect();
    early.update(0.1, { ...pose, x: 3, z: 4 });
    await wait(200);
    const seen: { id: string; x: number; z: number }[] = [];
    const late = new NetworkClient(URL, {
      onRemoteJoin: (id, remote) => seen.push({ id, x: remote.x, z: remote.z }),
    });
    await late.connect();
    await wait(200);
    expect(seen).toEqual([{ id: early.localId, x: 3, z: 4 }]);
    await early.disconnect();
    await late.disconnect();
  });

  it("delivers server-decided hits, deaths and local state to clients", async () => {
    const hits: { damage: number; killed: boolean }[] = [];
    const alive: [string, boolean][] = [];
    const states: { health: number; alive: boolean; downed: boolean }[] = [];
    const shooter = new NetworkClient(URL, {
      onHit: (hit) => hits.push(hit),
      onRemoteAlive: (id, isAlive) => alive.push([id, isAlive]),
    });
    const victim = new NetworkClient(URL, { onLocalState: (state) => states.push(state) });
    await shooter.connect();
    await victim.connect();
    shooter.update(0.1, { ...pose, x: -10, z: 5 });
    victim.update(0.1, { ...pose, x: -5, z: 5 });
    await wait(200);

    shooter.sendShot({
      weapon: 0,
      origin: { x: -10, y: 1.72, z: 5 },
      direction: { x: 1, y: 0, z: 0 },
    });
    await wait(200);
    expect(hits).toEqual([expect.objectContaining({ damage: 75, killed: false })]);
    expect(victim.localState).toMatchObject({ health: 25, alive: true });

    await wait(250);
    shooter.sendShot({
      weapon: 1,
      origin: { x: -10, y: 1.72, z: 5 },
      direction: { x: 1, y: 0, z: 0 },
    });
    await wait(200);
    expect(hits.at(-1)).toMatchObject({ killed: false, health: 0 });
    expect(victim.localState).toMatchObject({ health: 0, alive: true, downed: true, deaths: 0 });
    expect(shooter.localState.kills).toBe(0);
    expect(alive).toEqual([]);
    expect(states.at(-1)).toMatchObject({ alive: true, downed: true });

    await wait(3100);
    victim.requestEarlyRespawn();
    await wait(2_700);
    expect(victim.localState).toMatchObject({ health: 100, alive: true, downed: false, deaths: 1 });
    expect(shooter.localState.kills).toBe(1);
    expect(alive).toContainEqual([victim.localId, false]);
    expect(states.at(-1)).toMatchObject({ alive: true, downed: false });
    await shooter.disconnect();
    await victim.disconnect();
  }, 10_000);

  it("delivers validated remote firearm and launcher effects without echoing the shooter", async () => {
    const remoteEffects: WeaponEffectMessage[] = [];
    const ownEffects: WeaponEffectMessage[] = [];
    const shooter = new NetworkClient(URL, { onWeaponEffect: (effect) => ownEffects.push(effect) });
    const observer = new NetworkClient(URL, { onWeaponEffect: (effect) => remoteEffects.push(effect) });
    try {
      await shooter.connect();
      await observer.connect();
      shooter.update(0.1, { ...pose, x: -10, z: 5 });
      observer.update(0.1, { ...pose, x: -5, z: 5 });
      await wait(250);
      const shot = { weapon: 0, origin: { x: -10, y: 1.72, z: 5 }, direction: { x: 2, y: 0, z: 0 } };
      shooter.sendShot(shot);
      shooter.sendShot(shot);
      await wait(250);
      expect(ownEffects).toEqual([]);
      expect(remoteEffects).toHaveLength(1);
      const effect = remoteEffects[0];
      expect(effect.kind).toBe("firearm");
      if (effect.kind !== "firearm") throw new Error("Missing firearm effect");
      expect(effect.shooterId).toBe(shooter.localId);
      expect(effect.origin).toEqual(shot.origin);
      expect(effect.end.x).toBeCloseTo(-5.35);
      expect(effect.end.y).toBeCloseTo(1.72);
      expect(effect.end.z).toBeCloseTo(5);

      shooter.sendShot({ ...shot, origin: { x: -5, y: 1.72, z: 5 } });
      await wait(200);
      expect(remoteEffects).toHaveLength(1);
      shooter.sendExplosive({ kind: "impactGrenade", origin: shot.origin, direction: shot.direction });
      await wait(250);
      expect(remoteEffects[1]).toEqual({ kind: "launcher", shooterId: shooter.localId });
      shooter.sendExplosive({ kind: "impactGrenade", origin: shot.origin, direction: shot.direction });
      shooter.sendExplosive({ kind: "grenade", origin: shot.origin, direction: shot.direction });
      await wait(200);
      expect(remoteEffects).toHaveLength(2);
      expect(ownEffects).toEqual([]);
    } finally {
      await observer.disconnect();
      await shooter.disconnect();
    }
  });

  it("ends a remote tracer at a dynamic box", async () => {
    const effects: WeaponEffectMessage[] = [];
    const boxHits: string[] = [];
    const shooter = new NetworkClient(URL, { onBoxHit: (hit) => boxHits.push(hit.id) });
    const observer = new NetworkClient(URL, { onWeaponEffect: (effect) => effects.push(effect) });
    try {
      await shooter.connect();
      await observer.connect();
      shooter.update(0.1, { ...pose, x: -8, z: 4.5 });
      observer.update(0.1, { ...pose, x: -12, z: 8 });
      await wait(400);
      shooter.sendShot({
        weapon: 0, origin: { x: -8, y: 1.72, z: 4.5 }, direction: { x: 1, y: 0, z: 0 },
      });
      await wait(250);
      expect(boxHits).toHaveLength(1);
      const effect = effects[0];
      expect(effect.kind).toBe("firearm");
      if (effect.kind !== "firearm") throw new Error("Missing firearm effect");
      expect(effect.end.x).toBeGreaterThan(-5.5);
      expect(effect.end.x).toBeLessThan(-4);
    } finally {
      await observer.disconnect();
      await shooter.disconnect();
    }
  });

  it("delays and drops traffic under simulated network conditions", async () => {
    const arrivals: { x: number; at: number }[] = [];
    const watcher = new NetworkClient(URL, {
      onRemotePose: (_id, remote) => arrivals.push({ x: remote.x, at: Date.now() }),
    });
    const slow = new NetworkClient(URL, {}, new NetSimulator({ latencyMs: 300, jitterMs: 0, loss: 0 }));
    await watcher.connect();
    await slow.connect();
    await wait(200);
    const sentAt = Date.now();
    slow.update(0.1, { ...pose, x: 4 });
    await wait(150);
    expect(arrivals.some((arrival) => arrival.x === 4)).toBe(false);
    await wait(400);
    const delivered = arrivals.find((arrival) => arrival.x === 4);
    expect(delivered).toBeDefined();
    expect(delivered!.at - sentAt).toBeGreaterThanOrEqual(290);
    await slow.disconnect();

    const lossy = new NetworkClient(URL, {}, new NetSimulator({ latencyMs: 1, jitterMs: 0, loss: 0.9 }, () => 0.5));
    await lossy.connect();
    await wait(200);
    lossy.update(0.1, { ...pose, x: 7 });
    await wait(200);
    expect(arrivals.some((arrival) => arrival.x === 7)).toBe(false);
    await lossy.disconnect();
    await watcher.disconnect();
  });

  it("delays fracture impacts and brick batches while preserving late-join state", async () => {
    const bricks = new Map<number, number>();
    const events: string[] = [];
    const observer = new NetworkClient(URL, {
      onBricks: (updates) => {
        events.push("bricks");
        for (const { index, value } of updates) bricks.set(index, value);
      },
      onFracture: () => events.push("fracture"),
    }, new NetSimulator({ latencyMs: 250, jitterMs: 0, loss: 0 }));
    const shooter = new NetworkClient(URL, {}, new NetSimulator({ latencyMs: 250, jitterMs: 0, loss: 0 }));
    const lateBricks = new Map<number, number>();
    const lateFractures: unknown[] = [];
    const late = new NetworkClient(URL, {
      onBricks: (updates) => {
        for (const { index, value } of updates) lateBricks.set(index, value);
      },
      onFracture: (impact) => lateFractures.push(impact),
    }, new NetSimulator({ latencyMs: 250, jitterMs: 0, loss: 0 }));
    try {
      await observer.connect();
      await shooter.connect();
      shooter.update(0.1, { ...pose, x: 8.5, z: 3.7 });
      await wait(350);
      expect(bricks.size).toBe(0);
      shooter.sendExplosive({
        kind: "impactGrenade", origin: { x: 8.5, y: 1.72, z: 3.7 }, direction: { x: 0, y: 0, z: -1 },
      });
      await wait(300);
      expect(bricks.size).toBe(0);
      await wait(550);
      expect([...bricks.values()]).toContain(BRICK_DESTROYED);
      expect(events.slice(0, 2)).toEqual(["fracture", "bricks"]);
      await late.connect();
      await wait(100);
      expect(lateBricks.size).toBe(0);
      await wait(350);
      expect(lateBricks).toEqual(bricks);
      expect(lateFractures).toEqual([]);
    } finally {
      await late.disconnect();
      await shooter.disconnect();
      await observer.disconnect();
    }
  });

  it("does not deliver delayed brick state after disconnecting", async () => {
    const updates: unknown[] = [];
    const client = new NetworkClient(URL, {
      onBricks: (batch) => updates.push(batch),
      onFracture: (impact) => updates.push(impact),
    }, new NetSimulator({ latencyMs: 400, jitterMs: 0, loss: 0 }));
    const shooter = new NetworkClient(URL);
    try {
      await client.connect();
      await shooter.connect();
      shooter.update(0.1, { ...pose, x: 8.5, z: 3.7 });
      await wait(150);
      shooter.sendExplosive({
        kind: "impactGrenade", origin: { x: 8.5, y: 1.72, z: 3.7 }, direction: { x: 0, y: 0, z: -1 },
      });
      await wait(250);
      await client.disconnect();
      await wait(500);
      expect(updates).toEqual([]);
    } finally {
      await shooter.disconnect();
    }
  });

  it("delivers one brick batch per patch when latency is simulated", async () => {
    const pending: (() => void)[] = [];
    const batches: { index: number; value: number }[][] = [];
    const simulator = new NetSimulator(
      { latencyMs: 100, jitterMs: 0, loss: 0 }, () => 0, () => 0,
      (work) => pending.push(work),
    );
    const client = new NetworkClient(URL, {
      onBricks: (batch) => batches.push(batch),
    }, simulator);
    const shooter = new NetworkClient(URL);
    try {
      await client.connect();
      await shooter.connect();
      shooter.update(0.1, { ...pose, x: 8.5, z: 3.7 });
      await wait(150);
      shooter.sendExplosive({
        kind: "impactGrenade", origin: { x: 8.5, y: 1.72, z: 3.7 }, direction: { x: 0, y: 0, z: -1 },
      });
      await wait(500);
      expect(batches).toHaveLength(0);
      while (pending.length) pending.shift()!();
      expect(batches).toHaveLength(1);
      expect(batches[0].length).toBeGreaterThan(1);
    } finally {
      await shooter.disconnect();
      await client.disconnect();
    }
  });

  it("reports an error when the server is unreachable", async () => {
    const statuses: NetworkStatus[] = [];
    const client = new NetworkClient("http://localhost:1", {
      onStatus: (status) => statuses.push(status),
    });
    await client.connect();
    expect(statuses).toEqual(["connecting", "error"]);
    client.update(1, pose);
  });
});
