import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { matchMaker } from "colyseus";
import { NetworkClient, resolveServerUrl, clearStoredSession, type SessionStorage, type NetworkStatus, type PlayerClassLoadoutSnapshot } from "../src/net/networkClient.js";
import { Client, type Room } from "@colyseus/sdk";
import {
  type GameState, PlayerState, TargetNetState, BoxNetState, ProjectileNetState,
  ExplosiveNetState, MedicalKitNetState, AmmoCrateNetState, SentryNetState, FieldToolNetState, RagdollNetState,
} from "../shared/gameState.js";
import type { SessionSnapshot } from "../shared/session.js";
import type { RuntimeMapDefinition } from "../shared/runtimeMap.js";
import { NetSimulator } from "../src/net/netConditions.js";
import { server } from "./app.config.js";
import { CheckpointRoom, GameRoom } from "./rooms/GameRoom.js";
import { SessionWorldLoad } from "../src/game/sessionWorldLoad.js";
import { BRICK_DESTROYED, BrickIntegrity } from "../shared/fracture.js";
import { EYE_HEIGHT, GAME_ROOM, MESSAGES } from "../shared/protocol.js";
import { CHECKPOINT_ROOM } from "../shared/playSession.js";
import { WEAPON_CATALOGUE } from "../shared/weapons.js";
import * as THREE from "three";
import { PlayerView } from "../src/presentation/playerView.js";
import type { WeaponEffectMessage } from "../shared/protocol.js";
import { convertCustomMapToRuntime } from "../src/adapters/runtimeMapConversion.js";
import { parseCustomMap } from "../src/presentation/mapEditorData.js";
import { OFFICIAL_MAP_ROOM_PREFIX } from "../shared/officialMaps.js";
import * as officialMaps from "./officialMaps.js";
import { fetchOfficialMapCatalog } from "../src/net/officialMapCatalog.js";

let port: number;
let URL: string;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
const transport = (client: NetworkClient) => (client as unknown as { room: Room<GameState> }).room;
function memoryStorage(initial?: Map<string, string>): SessionStorage & { values: Map<string, string> } {
  const values = new Map(initial);
  return {
    values, getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

describe("server URL resolution", () => {
  it("uses development hostname defaults and explicit or production configuration", () => {
    const base = { protocol: "http:", hostname: "127.0.0.1" };
    expect(resolveServerUrl({ ...base, search: "" }, { development: true })).toBe("http://127.0.0.1:2567");
    expect(resolveServerUrl({ ...base, search: "?server=http://x:1" }, { development: false })).toBe("http://x:1");
    expect(resolveServerUrl({ ...base, search: "" }, { development: false, serverUrl: "wss://game.example/" })).toBe("wss://game.example");
    expect(resolveServerUrl({ ...base, hostname: "::1", search: "" }, { development: true })).toBe("http://[::1]:2567");
  });
  it("rejects absent production configuration, invalid overrides and mixed content", () => {
    const location = { protocol: "https:", hostname: "game.example", search: "" };
    expect(() => resolveServerUrl(location, { development: false })).toThrow("required");
    for (const server of ["", "ftp://example.com", "//example.com", "garbage", "https://user:pass@example.com", "http://example.com", "ws://example.com"]) {
      expect(() => resolveServerUrl({ ...location, search: `?server=${encodeURIComponent(server)}` }, {
        development: true, serverUrl: "https://valid.example",
      })).toThrow();
    }
  });
});

describe("network client", () => {
  beforeAll(async () => {
    GameRoom.targetsFire = false;
    GameRoom.seedTraining = false;
    await server.listen(0);
    const address = server.transport.server?.address();
    if (!address || typeof address === "string") throw new Error("Missing test server address");
    port = address.port;
    URL = `http://localhost:${port}`;
  });
  afterAll(async () => {
    await server.gracefullyShutdown(false);
  });

  it("joins the standard scenario room created by an SDK client without explicit scenario options", async () => {
    const raw = await new Client(URL).create<GameState>(GAME_ROOM);
    raw.onMessage("*", () => {});
    const client = new NetworkClient(URL);
    try {
      await client.connect();
      expect(transport(client).roomId).toBe(raw.roomId);
      expect(client.snapshot!.scenario).toBe("standard");
      expect(client.remotePlayerCount).toBe(1);
    } finally { await client.disconnect(); await raw.leave(); }
  });

  it("uses the server's official definition and keeps its room and recovery separate from an identical import", async () => {
    const editorMap = parseCustomMap(JSON.parse(readFileSync(
      new globalThis.URL("../tests/fixtures/destruction-test-map.game02map.json", import.meta.url), "utf8",
    )));
    const map = convertCustomMapToRuntime(editorMap, "training-range");
    const roomKey = `${OFFICIAL_MAP_ROOM_PREFIX}${"a".repeat(64)}`;
    const staleKey = `${OFFICIAL_MAP_ROOM_PREFIX}${"b".repeat(64)}`;
    const catalogSpy = vi.spyOn(officialMaps, "officialMapCatalog").mockReturnValue([{ roomKey, map }]);
    const storage = memoryStorage();
    const localTeamChanged = vi.fn();
    const remoteTeamChanged = vi.fn();
    const client = new NetworkClient(URL, { onPlayerTeam: localTeamChanged }, undefined, GAME_ROOM, { storage });
    const peer = new NetworkClient(URL, { onPlayerTeam: remoteTeamChanged });
    let imported: NetworkClient | undefined;
    let reloaded: NetworkClient | undefined;
    try {
      const entries = await fetchOfficialMapCatalog(URL.replace("http:", "ws:"));
      expect(entries).toEqual([{ roomKey, map }]);
      await expect(new GameRoom().onCreate({ runtimeMapId: roomKey, runtimeMap: map })).rejects.toThrow("not by a client map payload");
      await expect(new GameRoom().onCreate({ runtimeMapId: staleKey })).rejects.toThrow("unavailable or has changed");
      await expect(new CheckpointRoom().onCreate({ runtimeMapId: roomKey })).rejects.toThrow("unavailable or has changed");

      client.setRuntimeMap(entries[0].map, entries[0].roomKey);
      await client.connect();
      expect(client.activeMapKey).toBe(roomKey);
      expect(client.snapshot?.runtimeMap).toEqual(map);
      const originalRoom = transport(client);
      const originalPlayer = client.localId;
      peer.setRuntimeMap(map, roomKey);
      await peer.connect();
      expect(transport(peer).roomId).toBe(originalRoom.roomId);
      client.sendTrainingAction({ kind: "switch-team", team: 2 });
      await expect.poll(() => localTeamChanged.mock.calls).toContainEqual([originalPlayer, 2]);
      await expect.poll(() => remoteTeamChanged.mock.calls).toContainEqual([originalPlayer, 2]);

      const importedTeamChanged = vi.fn();
      imported = new NetworkClient(URL, { onPlayerTeam: importedTeamChanged }, undefined, GAME_ROOM, { storage: memoryStorage(storage.values) });
      imported.setRuntimeMap(map);
      await imported.connect();
      expect(imported.resumed).toBe(false);
      expect(imported.snapshot?.runtimeMap).toEqual(map);
      expect(transport(imported).roomId).not.toBe(originalRoom.roomId);
      imported.sendTrainingAction({ kind: "switch-team", team: 2 });
      await expect.poll(() => importedTeamChanged.mock.calls).toContainEqual([imported!.localId, 2]);

      reloaded = new NetworkClient(URL, {}, undefined, GAME_ROOM, { storage: memoryStorage(storage.values) });
      reloaded.setRuntimeMap(map, roomKey);
      originalRoom.reconnection.enabled = false;
      originalRoom.connection.close();
      await expect.poll(() => client.status).toBe("ended");
      await reloaded.connect();
      expect(reloaded.resumed).toBe(true);
      expect(reloaded.localId).toBe(originalPlayer);
      expect(reloaded.teamOf(originalPlayer!)).toBe(2);
      expect(transport(reloaded).roomId).toBe(originalRoom.roomId);

      reloaded.setRuntimeMap(undefined);
      await reloaded.connectFresh();
      expect(reloaded.snapshot?.runtimeMap).toBeUndefined();
      expect(transport(reloaded).roomId).not.toBe(originalRoom.roomId);
      reloaded.setRuntimeMap(map, roomKey);
      await reloaded.connectFresh();
      expect(reloaded.snapshot?.runtimeMap).toEqual(map);
      expect(transport(reloaded).roomId).toBe(originalRoom.roomId);
    } finally {
      await reloaded?.disconnect();
      await imported?.disconnect();
      await peer.disconnect();
      await client.disconnect();
      catalogSpy.mockRestore();
    }
  });

  it("keeps a default NetworkClient out of an existing physics scenario room", async () => {
    vi.stubEnv("GAME02_DEVELOPMENT_SCENARIOS", "1");
    let fixture: Room<GameState> | undefined;
    const standard = new NetworkClient(URL);
    const physics = new NetworkClient(URL, {}, undefined, GAME_ROOM, { scenario: "physics" });
    try {
      fixture = await new Client(URL).create<GameState>(GAME_ROOM, { scenario: "physics" });
      fixture.onMessage("*", () => {});
      await standard.connect();
      await physics.connect();
      expect(standard.status).toBe("online");
      expect(standard.snapshot!.scenario).toBe("standard");
      expect(transport(standard).roomId).not.toBe(fixture.roomId);
      expect(standard.remotePlayerCount).toBe(0);
      expect(physics.snapshot!.scenario).toBe("physics");
      expect(transport(physics).roomId).toBe(fixture.roomId);
      expect(physics.remotePlayerCount).toBe(1);
      expect(transport(standard).state.boxes.has("physics-explosive-cuboid")).toBe(false);
      expect(transport(physics).state.boxes.has("physics-explosive-cuboid")).toBe(true);
    } finally {
      await standard.disconnect();
      await physics.disconnect();
      await fixture?.leave();
      vi.unstubAllEnvs();
    }
  });

  it("applies full state and private session before enabling gameplay, then recovers the same room", async () => {
    vi.stubEnv("GAME02_DEVELOPMENT_SCENARIOS", "1");
    const order: string[] = [], snapshots: SessionSnapshot[] = [], inventories: number[] = [];
    const helmets = new Map<string, boolean>();
    let knockoffs = 0;
    const storage = memoryStorage();
    const client = new NetworkClient(URL, {
      onStatus: (status) => order.push(status),
      onWorldReset: () => { order.push("reset"); helmets.clear(); },
      onPlayerHelmet: (id, equipped) => { helmets.set(id, equipped); },
      onWeaponEffect: (effect) => { if (effect.kind === "helmet-knockoff") knockoffs++; },
      onBox: () => order.push("box"),
      onSession: (snapshot, resumed) => {
        expect(client.status).toBe("synchronizing");
        order.push(resumed ? "resume" : "session");
        snapshots.push(snapshot);
      },
      onInventory: (inventory) => inventories.push(inventory.weapons[0].ammo),
    }, undefined, GAME_ROOM, { storage, scenario: "quiet" });
    const observer = new NetworkClient(URL, {}, undefined, GAME_ROOM, { scenario: "quiet" });
    try {
      await client.connect();
      await observer.connect();
      expect(order.indexOf("reset")).toBeLessThan(order.indexOf("box"));
      expect(order.indexOf("box")).toBeLessThan(order.indexOf("session"));
      expect(order.indexOf("session")).toBeLessThan(order.indexOf("online"));
      const room = transport(client), id = client.localId;
      const local = matchMaker.getLocalRoomById(room.roomId)! as GameRoom;
      expect(helmets.get(id!)).toBe(true);
      await expect.poll(() => helmets.get(observer.localId!)).toBe(true);
      const token = [...storage.values.values()][0];
      client.lockClassLoadout();
      client.sendClassLoadout("recon", ["proximity-bomb-kit"]);
      client.update(0.1, { ...pose, x: -10, z: 5 });
      await expect.poll(() => room.state.players.get(id!)?.x).toBe(-10);
      client.sendShot({ weapon: 0, origin: { x: -10, y: EYE_HEIGHT, z: 5 }, direction: { x: 0, y: 0, z: -1 } });
      await expect.poll(() => inventories.at(-1)).toBe(snapshots[0].inventory.weapons[0].ammo - 1);
      const player = local.state.players.get(id!)!;
      local["damagePlayer"](player, 10, observer.localId!, undefined, {
        shooterId: observer.localId!, point: { x: player.x, y: player.y + EYE_HEIGHT, z: player.z + 0.35 },
        direction: { x: 0, y: 0, z: -1 },
      });
      await expect.poll(() => helmets.get(id!)).toBe(false);
      expect(knockoffs).toBe(1);
      room.connection.close();
      await expect.poll(() => client.status).toBe("reconnecting");
      client.update(1, { ...pose, x: 20 });
      client.sendWeaponReload(0);
      local.state.players.get(id!)!.health = 37;
      const brickState = (local as unknown as { bricks: BrickIntegrity }).bricks;
      for (const change of brickState.applyDamages([{ index: 0, damage: 1e6 }])) {
        local.state.bricks.set(String(change.index), change.value);
      }
      observer.update(0.1, { ...pose, x: 3, z: 4 });
      await expect.poll(() => client.status, { timeout: 5000 }).toBe("online");
      expect(transport(client)).toBe(room);
      expect(client.localId).toBe(id);
      expect(client.resumed).toBe(true);
      expect(helmets.get(id!)).toBe(false);
      expect(knockoffs).toBe(1);
      expect(client.snapshot).toMatchObject({
        health: 37, pose: { x: -10, z: 5 }, pendingLoadout: { classId: "recon" },
      });
      expect(client.snapshot!.inventory.weapons[0].ammo).toBe(snapshots[0].inventory.weapons[0].ammo - 1);
      expect(client.snapshot!.bricks).toContainEqual({ index: 0, value: BRICK_DESTROYED });
      expect(client.remotePlayerCount).toBe(1);
      expect(order.at(-1)).toBe("online");
      expect(order.indexOf("resume")).toBeGreaterThan(order.lastIndexOf("reset"));
      expect([...storage.values.values()][0]).not.toBe(token);
      expect(room.reconnection.maxEnqueuedMessages).toBe(0);
      expect(room.reconnection.minUptime).toBe(0);
      expect(room.reconnection.enqueuedMessages).toEqual([]);
    } finally { await observer.disconnect(); await client.disconnect(); vi.unstubAllEnvs(); }
  });

  it("reloads a live-recovered rotated token and makes expired recovery require an explicit fresh join", async () => {
    const storage = memoryStorage();
    const first = new NetworkClient(URL, {}, undefined, GAME_ROOM, { storage });
    let reloaded: NetworkClient | undefined;
    try {
      await first.connect();
      const id = first.localId;
      const oldRequest = first.sendClassToolAction("invalid");
      const initialRecord = [...storage.values.values()][0];
      transport(first).connection.close();
      await expect.poll(() => first.status).toBe("reconnecting");
      await expect.poll(() => first.status, { timeout: 5000 }).toBe("online");
      expect([...storage.values.values()][0]).not.toBe(initialRecord);
      const reloadStorage = memoryStorage(storage.values);
      const room = transport(first);
      room.reconnection.enabled = false;
      room.connection.close();
      await expect.poll(() => first.status).toBe("ended");
      reloaded = new NetworkClient(URL, {}, undefined, GAME_ROOM, { storage: reloadStorage });
      await reloaded.connect();
      expect(reloaded.localId).toBe(id);
      expect(reloaded.resumed).toBe(true);
      expect(reloaded.sendClassToolAction("invalid")).not.toBe(oldRequest);
      const expiredStorage = memoryStorage(reloadStorage.values);
      const reloadedRoom = transport(reloaded);
      const local = matchMaker.getLocalRoomById(reloadedRoom.roomId)! as GameRoom;
      const allowReconnection = local.allowReconnection.bind(local);
      const reservation = vi.spyOn(local, "allowReconnection").mockImplementation((client) => allowReconnection(client, 0.05));
      try {
        reloadedRoom.reconnection.enabled = false;
        reloadedRoom.connection.close();
        await expect.poll(() => local.state.players.has(id!)).toBe(false);
      } finally { reservation.mockRestore(); }
      const invalid = new NetworkClient(URL, {}, undefined, GAME_ROOM, { storage: expiredStorage });
      try {
        await invalid.connect();
        expect(invalid.status).toBe("ended");
        expect(invalid.localId).toBeUndefined();
        expect(expiredStorage.values.size).toBe(0);
        await invalid.connect();
        expect(invalid.status).toBe("ended");
        await invalid.connectFresh();
        expect(invalid.status).toBe("online");
        expect(invalid.localId).not.toBe(id);
        clearStoredSession(expiredStorage);
        expect(expiredStorage.values.size).toBe(0);
      } finally { await invalid.disconnect(); }
    } finally { await reloaded?.disconnect(); await first.disconnect(); }
  });

  it("clears every stale world mirror and replays each surviving entity once after a drop", async () => {
    const kinds = ["players", "targets", "boxes", "projectiles", "explosives", "medicalKits", "ammoCrates", "sentries", "fieldTools", "ragdolls"] as const;
    type Kind = typeof kinds[number];
    const displayed = new Map<Kind, Set<string>>(kinds.map((kind) => [kind, new Set<string>()]));
    const replayCounts = new Map<string, number>();
    let replayedRound: { sourceId: string; kind: string; qy: number; qw: number } | undefined;
    let sawLiveRound = false;
    let replayedExplosiveLauncher: string | undefined;
    let rebuilding = false;
    const add = (kind: Kind, id: string) => {
      displayed.get(kind)!.add(id);
      if (rebuilding) {
        const key = `${kind}:${id}`;
        replayCounts.set(key, (replayCounts.get(key) ?? 0) + 1);
      }
    };
    const remove = (kind: Kind, id: string) => { displayed.get(kind)!.delete(id); };
    const client = new NetworkClient(URL, {
      onWorldReset: () => {
        for (const values of displayed.values()) values.clear();
        replayCounts.clear();
        rebuilding = true;
      },
      onSession: () => { rebuilding = false; },
      onRemoteJoin: (id) => add("players", id), onRemoteLeave: (id) => remove("players", id),
      onTarget: (id) => add("targets", id), onBox: (id) => add("boxes", id),
      onProjectile: (id, projectile, replaying) => {
        add("projectiles", id);
        if (id === "kept") {
          if (replaying) replayedRound = projectile;
          else sawLiveRound = true;
        }
      },
      onProjectileRemove: (id) => remove("projectiles", id),
      onExplosive: (id, explosive, replaying) => {
        add("explosives", id);
        if (id === "kept" && replaying) replayedExplosiveLauncher = explosive.launcherId;
      },
      onExplosiveRemove: (id) => remove("explosives", id),
      onMedicalKit: ({ id }) => add("medicalKits", id), onMedicalKitRemove: (id) => remove("medicalKits", id),
      onAmmoCrate: ({ id }) => add("ammoCrates", id), onAmmoCrateRemove: (id) => remove("ammoCrates", id),
      onSentry: ({ id }) => add("sentries", id), onSentryRemove: (id) => remove("sentries", id),
      onRagdoll: ({ id }) => add("ragdolls", id), onRagdollRemove: (id) => remove("ragdolls", id),
      onFieldTools: (devices) => {
        displayed.get("fieldTools")!.clear();
        for (const id of devices.keys()) add("fieldTools", id);
      },
    });
    try {
      await client.connect();
      const room = transport(client);
      const local = matchMaker.getLocalRoomById(room.roomId)! as GameRoom;
      // Isolate replication fixtures from unrelated simulation expiry and motion.
      local.setSimulationInterval(() => {}, 1000);
      const seed = (id: string) => {
        const transform = { x: 0, y: 1, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
        const pack = { id, ownerId: id, holder: "", ...transform, remaining: 100, capacity: 100 };
        local.state.players.set(id, new PlayerState({ id }));
        local.state.targets.set(id, new TargetNetState({ id }));
        local.state.boxes.set(id, new BoxNetState({ id }));
        local.state.projectiles.set(id, new ProjectileNetState(id === "kept"
          ? { id, kind: "launcher-round", sourceId: "heavy-sentry", qy: -0.5, qw: Math.sqrt(0.75) }
          : { id }));
        local.state.explosives.set(id, new ExplosiveNetState(id === "kept"
          ? { id, kind: "impactGrenade", launcherId: "grenade-launcher" }
          : { id, kind: "grenade" }));
        local.state.medicalKits.set(id, new MedicalKitNetState(pack));
        local.state.ammoCrates.set(id, new AmmoCrateNetState(pack));
        local.state.sentries.set(id, new SentryNetState({
          id, variant: "light", ownerId: id, holder: "", ...transform, aimYaw: 0, aimPitch: 0,
          health: 100, rounds: 10, age: 0, state: "active",
        }));
        local.state.fieldTools.set(id, new FieldToolNetState({
          kind: "artillery", x: 0, y: 0, z: 0, rounds: 1, armed: true, warning: false,
          strikeX: 0, strikeY: 0, strikeZ: 0, operator: "", baseYaw: 0, aimYaw: 0, aimPitch: 0, moving: false, health: 100,
        }));
        local.state.ragdolls.set(id, new RagdollNetState({ id, kind: "player", remaining: 5 }));
      };
      seed("gone");
      seed("kept");
      await expect.poll(() => kinds.every((kind) => displayed.get(kind)!.has("gone"))).toBe(true);
      await expect.poll(() => sawLiveRound).toBe(true);
      room.connection.close();
      await expect.poll(() => client.status).toBe("reconnecting");
      for (const kind of kinds) {
        local.state[kind].delete("gone");
        displayed.get(kind)!.add("stale-presentation");
      }
      seed("new");
      await expect.poll(() => client.status, { timeout: 5000 }).toBe("online");
      for (const kind of kinds) {
        const expected = new Set([...local.state[kind].keys()].filter((id) => kind !== "players" || id !== client.localId));
        expect(displayed.get(kind), kind).toEqual(expected);
        expect(displayed.get(kind)!.has("gone"), kind).toBe(false);
        expect(displayed.get(kind)!.has("kept"), kind).toBe(true);
        expect(displayed.get(kind)!.has("new"), kind).toBe(true);
      }
      expect([...replayCounts.values()].every((count) => count === 1)).toBe(true);
      expect(replayedRound).toMatchObject({ sourceId: "heavy-sentry", kind: "launcher-round", qy: -0.5 });
      expect(replayedRound?.qw).toBeCloseTo(Math.sqrt(0.75));
      expect(replayedExplosiveLauncher).toBe("grenade-launcher");
    } finally { await client.disconnect(); }
  });

  it("replays unchanged world mirrors and delivers an exact pristine brick reset after recovery", async () => {
    const displayed = new Map<number, number>();
    let resetCount = 0;
    let replayedTraining: { frozen: boolean; mirror: boolean; mirrorX: number } | undefined;
    const targets = new Set<string>(), boxes = new Set<string>();
    const client = new NetworkClient(URL, {
      onWorldReset: () => { resetCount++; displayed.clear(); targets.clear(); boxes.clear(); replayedTraining = undefined; },
      onTarget: (id) => { targets.add(id); },
      onBox: (id) => { boxes.add(id); },
      onTraining: ({ frozen, mirror, mirrorX }) => { replayedTraining = { frozen, mirror, mirrorX }; },
      onSession: (snapshot) => {
        for (const brick of snapshot.bricks) displayed.set(brick.index, brick.value);
      },
    });
    try {
      await client.connect();
      const room = transport(client);
      const local = matchMaker.getLocalRoomById(room.roomId)! as GameRoom;
      local.state.targets.set("recovery-fixture", new TargetNetState({ id: "recovery-fixture" }));
      const bricks = (local as unknown as { bricks: BrickIntegrity }).bricks;
      const change = bricks.applyDamages([{ index: 0, damage: 1 }]).find((value) => value.index === 0)!;
      local.state.bricks.set("0", change.value);
      transport(client).connection.close();
      await expect.poll(() => client.status).toBe("reconnecting");
      Object.assign(local.state.training, { frozen: true, mirror: true, mirrorX: 8 });
      await expect.poll(() => client.status, { timeout: 5000 }).toBe("online");
      expect(displayed.get(0)).toBe(change.value);
      expect(replayedTraining).toEqual({ frozen: true, mirror: true, mirrorX: 8 });
      const previousTargets = new Set(targets), previousBoxes = new Set(boxes);
      transport(client).connection.close();
      await expect.poll(() => client.status).toBe("reconnecting");
      const repaired = bricks.repair(0, 100000)!;
      local.state.bricks.set("0", repaired.value);
      await expect.poll(() => client.status, { timeout: 5000 }).toBe("online");
      expect(resetCount).toBe(3);
      expect(displayed.size).toBe(0);
      expect(client.snapshot!.bricks).toEqual([]);
      expect(replayedTraining).toEqual({ frozen: true, mirror: true, mirrorX: 8 });
      expect(targets).toEqual(previousTargets);
      expect(boxes).toEqual(previousBoxes);
      expect(targets.size).toBeGreaterThan(0);
      expect(boxes.size).toBeGreaterThan(0);
    } finally { await client.disconnect(); }
  });

  it("discards delayed sends and received poses across a transport drop without replaying actions", async () => {
    const pending: (() => void)[] = [], received: number[] = [];
    const client = new NetworkClient(URL, { onRemotePose: (_id, value) => received.push(value.x) },
      new NetSimulator({ latencyMs: 100, jitterMs: 0, loss: 0 }, () => 0, () => 0, (work) => pending.push(work)));
    const peer = new NetworkClient(URL);
    try {
      await client.connect();
      await peer.connect();
      const initialAmmo = client.snapshot!.inventory.weapons[0].ammo;
      peer.update(0.1, { ...pose, x: 2 });
      await expect.poll(() => pending.length).toBeGreaterThan(0);
      client.update(0.1, { ...pose, x: -10, z: 5 });
      client.sendShot({ weapon: 0, origin: { x: -10, y: EYE_HEIGHT, z: 5 }, direction: { x: 0, y: 0, z: -1 } });
      const count = pending.length;
      transport(client).connection.close();
      await expect.poll(() => client.status).toBe("reconnecting");
      peer.update(0.1, { ...pose, x: 4 });
      await expect.poll(() => client.status, { timeout: 5000 }).toBe("online");
      while (pending.length) pending.shift()!();
      await wait(100);
      expect(count).toBeGreaterThan(1);
      expect(received).not.toContain(2);
      expect(client.snapshot!.inventory.weapons[0].ammo).toBe(initialAmmo);
      expect(transport(client).state.players.get(client.localId!)!.x).not.toBe(-10);
    } finally { await peer.disconnect(); await client.disconnect(); }
  });

  it.each(["official", "imported"] as const)("discards delayed damage when restarting an %s Checkpoint round", async (source) => {
    const pending: (() => void)[] = [];
    const onBricks = vi.fn(), onFracture = vi.fn(), onCheckpointReset = vi.fn();
    const client = new NetworkClient(URL, { onBricks, onFracture, onCheckpointReset },
      new NetSimulator({ latencyMs: 100, jitterMs: 0, loss: 0 }, () => 0, () => 0, (work) => pending.push(work)),
      CHECKPOINT_ROOM);
    if (source === "imported") {
      const editorMap = parseCustomMap(JSON.parse(readFileSync(
        new globalThis.URL("../tests/fixtures/destruction-test-map.game02map.json", import.meta.url), "utf8",
      )));
      for (const team of [1, 2] as const) {
        editorMap.objects.push({
          id: `spawn-team-${team}`, kind: "marker", markerType: "spawn-point",
          markerConfig: { kind: "spawn-point", assignment: `team-${team}` },
          position: [0, 0, team === 1 ? -12 : 12], rotation: [0, 0, 0], scale: [1, 1, 1],
        });
      }
      editorMap.objects.push({
        id: "capture-zone", kind: "marker", markerType: "objective",
        markerConfig: { kind: "objective", radius: 5, occupancyHeight: 2 },
        position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
      });
      client.setRuntimeMap(convertCustomMapToRuntime(editorMap, "checkpoint"));
    }
    try {
      await client.connect();
      expect(client.status).toBe("online");
      expect(client.snapshot?.runtimeMap !== undefined).toBe(source === "imported");
      const room = transport(client);
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative Checkpoint room");
      const { index, maxIntegrity } = local.bricks.bricks[0];
      const impact = { x: 0, y: 1, z: 0 };

      local.damageBricks([{ index, damage: maxIntegrity }], impact, 3);
      await expect.poll(() => room.state.bricks.get(String(index))).toBe(BRICK_DESTROYED);
      expect(pending.length).toBeGreaterThanOrEqual(2);
      expect(local.boxes.isBrickIntact(index)).toBe(false);
      local.state.round.winner = 1;
      room.send(MESSAGES.restartCheckpoint, {});
      await expect.poll(() => room.state.round.number).toBe(2);
      expect(onCheckpointReset).toHaveBeenCalledOnce();
      expect(room.state.bricks.size).toBe(0);
      expect(local.boxes.isBrickIntact(index)).toBe(true);
      pending.splice(0).forEach((deliver) => deliver());
      expect(onBricks).not.toHaveBeenCalled();
      expect(onFracture).not.toHaveBeenCalled();

      const fresh = local.damageBricks([{ index, damage: 1 }], impact, 3);
      await expect.poll(() => room.state.bricks.get(String(index))).toBe(maxIntegrity - 1);
      pending.splice(0).forEach((deliver) => deliver());
      expect(onBricks).toHaveBeenCalledExactlyOnceWith([{ index, value: maxIntegrity - 1 }]);
      expect(onFracture).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ changes: fresh }));
    } finally { await client.disconnect(); }
  });

  it("keeps the active room and its recovery scope while a different map is selected", async () => {
    const storage = memoryStorage();
    const client = new NetworkClient(URL, {}, undefined, GAME_ROOM, { storage });
    const pendingMap: RuntimeMapDefinition = {
      formatVersion: 1,
      id: "pending-map-selection",
      name: "Pending map",
      mode: "training-range",
      bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      entities: [],
    };
    try {
      await client.connect();
      const activeRoom = transport(client);
      const activeRoomId = activeRoom.roomId;
      const activePlayerId = client.localId;
      client.setRuntimeMap(pendingMap);
      await wait(0);
      expect(client.status).toBe("online");
      expect(transport(client)).toBe(activeRoom);
      expect(activeRoom.roomId).toBe(activeRoomId);
      expect(client.localId).toBe(activePlayerId);
      expect(client.snapshot?.runtimeMap).toBeUndefined();
    } finally {
      await client.disconnect();
    }
  });

  it("keeps an imported room synchronized while its world loads and ignores the load after switching back", async () => {
    const map: RuntimeMapDefinition = {
      formatVersion: 1,
      id: "async-world",
      name: "Async world",
      mode: "training-range",
      bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      entities: [{
        id: "spawn",
        kind: "spawn-point",
        spawn: { id: "spawn", position: { x: 0, y: 0, z: 0 }, assignment: "inherit" },
      }],
    };
    let finishAssets!: () => void;
    const assets = new Promise<void>((resolve) => { finishAssets = resolve; });
    const installed: string[] = [];
    const onFailure = vi.fn();
    const load = new SessionWorldLoad(vi.fn(), onFailure);
    let pendingLoad: Promise<void> | undefined;
    const client = new NetworkClient(URL, {
      onStatus: (status) => { if (status !== "online") load.invalidate(); },
      onSession: (snapshot) => {
        pendingLoad = load.load(async (isCurrent) => {
          if (snapshot.runtimeMap) await assets;
          if (isCurrent()) installed.push(snapshot.runtimeMap?.id ?? "official");
        });
      },
    }, undefined, GAME_ROOM, { storage: memoryStorage() });
    try {
      await client.connect();
      expect(load.status).toBe("ready");
      client.setRuntimeMap(map);
      await client.connectFresh();
      const importedLoad = pendingLoad;
      expect(importedLoad).toBeDefined();
      expect(client.snapshot?.runtimeMap?.id).toBe(map.id);
      expect(client.status).toBe("online");
      expect(load.status).toBe("loading");

      client.setRuntimeMap(undefined);
      await client.connectFresh();
      finishAssets();
      await importedLoad;
      expect(client.snapshot?.runtimeMap).toBeUndefined();
      expect(load.status).toBe("ready");
      expect(installed).toEqual(["official", "official"]);
      expect(onFailure).not.toHaveBeenCalled();
    } finally {
      finishAssets();
      await client.disconnect();
    }
  });

  it("cancels a pending join and scopes saved recovery to its endpoint and mode", async () => {
    const statuses: NetworkStatus[] = [];
    const cancelled = new NetworkClient(URL, { onStatus: (status) => statuses.push(status) });
    const joining = cancelled.connect();
    await cancelled.disconnect();
    await joining;
    expect(cancelled.status).toBe("disconnected");
    expect(cancelled.localId).toBeUndefined();
    expect(statuses).not.toContain("online");

    const storage = memoryStorage();
    const original = new NetworkClient(URL, {}, undefined, GAME_ROOM, { storage });
    const other = new NetworkClient(`http://127.0.0.1:${port}`, {}, undefined, GAME_ROOM, { storage });
    try {
      await original.connect();
      await other.connect();
      expect(other.resumed).toBe(false);
      expect(other.localId).not.toBe(original.localId);
      expect(original.status).toBe("online");
    } finally { await other.disconnect(); await original.disconnect(); }
  });

  it("keeps queued classes out of active loadout events and lets the current class cancel the queue", async () => {
    const active: PlayerClassLoadoutSnapshot[] = [], confirmed: PlayerClassLoadoutSnapshot[] = [], queued: PlayerClassLoadoutSnapshot[] = [];
    const client = new NetworkClient(URL, {
      onLocalClassLoadout: (loadout) => active.push(loadout),
      onClassLoadoutConfirmed: (loadout) => confirmed.push(loadout),
      onClassLoadoutQueued: (loadout) => queued.push(loadout),
    }, undefined, CHECKPOINT_ROOM);
    try {
      await client.connect();
      client.sendClassLoadout("recon", ["proximity-bomb-kit"]);
      await expect.poll(() => confirmed.at(-1)?.classId).toBe("recon");
      await expect.poll(() => active.at(-1)?.classId).toBe("recon");
      client.lockClassLoadout();
      client.sendClassLoadout("assault", ["breach-kit"]);
      await expect.poll(() => queued.at(-1)).toEqual({ classId: "assault", toolOptionIds: ["breach-kit"],
        primaryWeaponId: "assault-rifle", launcherId: "grenade-launcher" });
      expect(confirmed.at(-1)?.classId).toBe("recon");
      expect(active.at(-1)?.classId).toBe("recon");
      const count = confirmed.length;
      client.sendClassLoadout("recon", ["proximity-bomb-kit"]);
      await expect.poll(() => confirmed.length).toBe(count + 1);
      expect(confirmed.at(-1)).toEqual({ classId: "recon", toolOptionIds: ["proximity-bomb-kit"],
        primaryWeaponId: "bolt-action-rifle", launcherId: "grenade-launcher" });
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
      const healthAfterHeadHit = victim.localState.health;
      expect(healthAfterHeadHit).toBeGreaterThanOrEqual(100 - WEAPON_CATALOGUE[0].damage * 0.35);
      expect(healthAfterHeadHit).toBeLessThanOrEqual(100 - WEAPON_CATALOGUE[0].damage * 0.15);
      expect(firearmEffects).toBe(1);
      await wait(1000 / WEAPON_CATALOGUE[1].fireRate);
      shooter.sendShot({ weapon: 1, origin: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, direction });
      await wait(200);
      expect(victim.localState).toMatchObject({ health: healthAfterHeadHit, alive: true, downed: false });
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
    expect(statuses).toEqual(["connecting", "synchronizing", "online"]);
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
    expect(first.status).toBe("disconnected");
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
    try {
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
      expect(hits).toEqual([expect.objectContaining({ damage: expect.any(Number), killed: false })]);
      expect(hits[0].damage).toBeCloseTo(100 - victim.localState.health);
      expect(victim.localState).toMatchObject({ alive: true, downed: false });

      await wait(250);
      shooter.sendShot({
        weapon: 1,
        origin: { x: -10, y: 1.72, z: 5 },
        direction: { x: 1, y: 0, z: 0 },
      });
      await wait(200);
      expect(hits.at(-1)).toMatchObject({ killed: false, health: 0 });
      expect(victim.localState).toMatchObject({ health: 0, alive: true, downed: true, deaths: 0 });
      expect(shooter.localState.kills).toBe(1);
      expect(alive).toEqual([]);
      expect(states.at(-1)).toMatchObject({ alive: true, downed: true });

      await wait(3100);
      victim.requestEarlyRespawn();
      await wait(2_700);
      expect(victim.localState).toMatchObject({ health: 100, alive: true, downed: false, deaths: 1 });
      expect(shooter.localState.kills).toBe(1);
      expect(alive).toContainEqual([victim.localId, false]);
      expect(states.at(-1)).toMatchObject({ alive: true, downed: false });
    } finally {
      await shooter.disconnect();
      await victim.disconnect();
    }
  }, 10_000);

  it("shares accepted firearm effects with the shooter and observer but only relays remote launcher effects", async () => {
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
      expect(remoteEffects).toHaveLength(4);
      expect(ownEffects).toEqual(remoteEffects);
      const departure = remoteEffects[0];
      expect(departure).toMatchObject({ kind: "firearm-launch", shooterId: shooter.localId, slot: 0,
        launch: { origin: shot.origin } });
      if (departure.kind !== "firearm-launch") throw new Error("Missing firearm launch");
      const effect = remoteEffects[1];
      expect(effect.kind).toBe("firearm");
      if (effect.kind !== "firearm") throw new Error("Missing firearm effect");
      expect(effect.shooterId).toBe(shooter.localId);
      expect(effect.bulletId).toBe(departure.id);
      expect(effect.flightTime).toBeGreaterThan(0);
      expect(effect.origin).toEqual(shot.origin);
      expect(effect.end.x).toBeCloseTo(-5.35);
      expect(effect.end.y).toBeCloseTo(1.72);
      expect(effect.end.z).toBeCloseTo(5);
      expect(remoteEffects[2]).toMatchObject({
        kind: "firearm-impact", shooterId: shooter.localId, target: observer.localId, origin: shot.origin,
        point: effect.end,
      });
      expect(remoteEffects[3]).toMatchObject({ kind: "helmet-knockoff", target: observer.localId });

      shooter.sendShot({ ...shot, origin: { x: -5, y: 1.72, z: 5 } });
      await wait(200);
      expect(remoteEffects).toHaveLength(4);
      shooter.sendExplosive({ kind: "impactGrenade", origin: shot.origin, direction: shot.direction });
      await wait(250);
      expect(remoteEffects[4]).toEqual({ kind: "launcher", shooterId: shooter.localId });
      shooter.sendExplosive({ kind: "impactGrenade", origin: shot.origin, direction: shot.direction });
      shooter.sendExplosive({ kind: "grenade", origin: shot.origin, direction: shot.direction });
      await wait(200);
      expect(remoteEffects).toHaveLength(5);
      expect(ownEffects).toEqual(remoteEffects.slice(0, 4));
    } finally {
      await observer.disconnect();
      await shooter.disconnect();
    }
  });

  it("ends an authoritative bullet at a dynamic box", async () => {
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
      const effect = effects.find(({ kind }) => kind === "firearm");
      if (effect?.kind !== "firearm") throw new Error("Missing firearm endpoint");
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
