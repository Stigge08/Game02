// @vitest-environment node
import { Client, type Room } from "@colyseus/sdk";
import { listen, matchMaker } from "colyseus";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { server } from "../app.config.js";
import { GameRoom } from "./GameRoom.js";
import type { GameState } from "../../shared/gameState.js";
import { EYE_HEIGHT, GAME_ROOM, MESSAGES } from "../../shared/protocol.js";
import { BASE_DESTRUCTION_ROOM, PRACTICE_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession.js";
import { BASE_BRICKS, BASE_BRICK_IDS, BASE_CENTERS } from "../../shared/baseDestruction.js";
import { RECONNECT_SECONDS, SESSION_MESSAGES, type SessionSnapshot, type InventorySnapshot } from "../../shared/session.js";
import { ARENA_BRICKS } from "../../shared/fracture.js";
import { getDefaultSoldierLoadout } from "../../shared/soldierLoadouts.js";
import { getDevelopmentScenario } from "../../shared/developmentScenarios.js";
import { getLauncher, GRENADE_LAUNCHER_INDEX } from "../../shared/weapons.js";

const PORT = 2607;
const endpoint = `http://localhost:${PORT}`;
const pose = { x: 0, y: 0, z: 12, yaw: 0, pitch: 0 };

function authoritative(room: Room<any, GameState>): GameRoom {
  const local = matchMaker.getLocalRoomById(room.roomId);
  if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
  return local;
}

function snapshot(room: Room): Promise<SessionSnapshot> {
  return new Promise((resolve) => {
    room.onMessage(SESSION_MESSAGES.snapshot, resolve);
    room.send(SESSION_MESSAGES.synchronize, {});
  });
}

async function drop(room: Room, local: GameRoom) {
  room.reconnection.enabled = false;
  room.connection.close(4010);
  await expect.poll(() => local.clients.some((client) => client.sessionId === room.sessionId)).toBe(false);
}

describe("authoritative session recovery", () => {
  beforeAll(async () => {
    GameRoom.targetsFire = false;
    await listen(server, PORT);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await server.gracefullyShutdown(false);
  });

  it("sends private complete replacement snapshots and accepted inventory corrections", async () => {
    const client = new Client(endpoint);
    const room = await client.create<GameState>(GAME_ROOM);
    const observer = await client.joinOrCreate<GameState>(GAME_ROOM, { scenario: "standard" });
    expect(observer.roomId).toBe(room.roomId);
    const observed: unknown[] = [];
    observer.onMessage(SESSION_MESSAGES.snapshot, (value) => observed.push(value));
    observer.onMessage(SESSION_MESSAGES.inventory, (value) => observed.push(value));
    const inventory: InventorySnapshot[] = [];
    room.onMessage(SESSION_MESSAGES.inventory, (value) => inventory.push(value));
    try {
      const local = authoritative(room);
      room.send(MESSAGES.pose, pose);
      await expect.poll(() => local.state.players.get(room.sessionId)?.z).toBe(12);
      const initial = await snapshot(room);
      inventory.length = 0;
      await expect.poll(() => observed.length).toBe(1);
      observed.length = 0;
      expect(initial).toMatchObject({ version: 2, scenario: "standard", pose, health: 100, bricks: [] });
      room.send(MESSAGES.shot, { weapon: 0, origin: { x: 0, y: EYE_HEIGHT, z: 12 }, direction: { x: 0, y: 1, z: 0 } });
      await expect.poll(() => inventory.length).toBe(1);
      expect(inventory[0].weapons[0].ammo).toBe(initial.inventory.weapons[0].ammo - 1);
      room.send(MESSAGES.reloadWeapon, { weapon: 0 });
      await expect.poll(() => inventory.length).toBe(2);
      expect(inventory[1].weapons[0].reloadTimer).toBeGreaterThan(0);
      await expect.poll(() => inventory.length, { timeout: 5000 }).toBe(3);
      expect(inventory[2].weapons[0].ammo).toBe(initial.inventory.weapons[0].ammo);
      room.send(MESSAGES.shot, { weapon: 0, origin: { x: 1000, y: 0, z: 0 }, direction: { x: 0, y: 1, z: 0 } });
      await expect.poll(() => inventory.length).toBe(4);
      expect(inventory[3].weapons[0].ammo).toBe(initial.inventory.weapons[0].ammo);
      room.send(MESSAGES.explosive, {
        kind: "stickyBomb", origin: { x: 0, y: EYE_HEIGHT, z: 12 }, direction: { x: 0, y: 1, z: 0 },
      });
      await expect.poll(() => inventory.length).toBe(5);
      expect(inventory[4].stickyAmmo).toBe(initial.inventory.stickyAmmo - 1);
      expect(inventory[4].grenades).toBe(2);
      const brick = ARENA_BRICKS[0];
      local.damageBricks([{ index: 0, damage: 1 }], { x: 0, y: 0, z: 0 }, 0);
      expect((await snapshot(room)).bricks).toContainEqual({ index: 0, value: brick.maxIntegrity - 1 });
      local.bricks.restore([]);
      expect((await snapshot(room)).bricks).toEqual([]);
      expect(observed).toEqual([]);
    } finally {
      await observer.leave();
      await room.leave();
    }
  });

  it("recovers a reload token in a new SDK client without resetting accepted state or owned bots", async () => {
    const room = await new Client(endpoint).create<GameState>(PRACTICE_ROOM);
    const local = authoritative(room);
    expect(local.sim.targets).toEqual([]);
    expect(local.state.targets.size).toBe(0);
    const owner = room.sessionId;
    const token = room.reconnectionToken;
    let recovered: typeof room | undefined;
    const reconnection = vi.spyOn(local, "allowReconnection");
    const launch = vi.spyOn(local.boxes!, "launchExplosive");
    try {
      room.send(MESSAGES.pose, pose);
      room.send(MESSAGES.spawnSparringBot, "teammate");
      room.send(MESSAGES.setClassLoadout, { classId: "assault", toolOptionIds: ["breach-kit"],
        primaryWeaponId: "short-barrel-rifle", launcherId: "rocket-launcher" });
      room.send(MESSAGES.lockClassLoadout, {});
      const queued = getDefaultSoldierLoadout("engineer");
      room.send(MESSAGES.setClassLoadout, { classId: queued.classId, toolOptionIds: queued.defaultToolOptionIds,
        primaryWeaponId: "designated-marksman-rifle", launcherId: "grenade-launcher" });
      room.send(MESSAGES.botDifficulty, { percent: 35 });
      await expect.poll(() => local.state.players.size).toBe(2);
      const before = await snapshot(room);
      expect(before.loadout).toMatchObject({ primaryWeaponId: "short-barrel-rifle", launcherId: "rocket-launcher" });
      expect(before.pendingLoadout).toMatchObject({ classId: "engineer", primaryWeaponId: "designated-marksman-rifle", launcherId: "grenade-launcher" });
      room.onMessage(SESSION_MESSAGES.inventory, () => {});
      const explosive = { origin: { x: 0, y: EYE_HEIGHT, z: 12 }, direction: { x: 0, y: 1, z: 0 } };
      room.send(MESSAGES.explosive, { ...explosive, kind: "grenade" });
      room.send(MESSAGES.explosive, { ...explosive, kind: "impactGrenade" });
      await expect.poll(() => local["firearmAmmo"].get(owner)!.getAll()[GRENADE_LAUNCHER_INDEX].ammo).toBe(0);
      expect(launch).toHaveBeenCalledWith(owner, "impactGrenade", expect.any(Object), expect.any(Object),
        expect.objectContaining({ id: "rocket-launcher", projectileSpeed: getLauncher("rocket-launcher")!.projectileSpeed }));
      room.send(MESSAGES.shot, { weapon: 0, origin: { x: 0, y: EYE_HEIGHT, z: 12 }, direction: { x: 0, y: 1, z: 0 } });
      await expect.poll(() => local["firearmAmmo"].get(owner)!.getAll()[0].ammo)
        .toBe(before.inventory.weapons[0].ammo - 1);
      room.send(MESSAGES.reloadWeapon, { weapon: 0 });
      await expect.poll(() => local["firearmAmmo"].get(owner)!.getAll()[0].reloadTimer).toBeGreaterThan(0);
      local.boxes!.sandbox.bodies[0].setTranslation({ x: 1, y: 1, z: 11 }, true);
      room.send(MESSAGES.grab, { boxId: local.boxes!.snapshot(0).id });
      await expect.poll(() => local.boxes!.hasHeldObject(owner)).toBe(true);
      const botId = [...local.state.players.values()].find((actor) => actor.bot)!.id;
      const brick = ARENA_BRICKS[0];
      await drop(room, local);
      expect(local.boxes!.hasHeldObject(owner)).toBe(false);
      expect(reconnection).toHaveBeenCalledWith(expect.objectContaining({ sessionId: owner }), RECONNECT_SECONDS);
      await expect(new Client(endpoint).joinById(room.roomId)).rejects.toThrow();
      const actor = local.state.players.get(owner)!;
      // Exercise live authoritative changes while the transport is absent.
      local["damagePlayer"](actor, 27, "");
      local.damageBricks([{ index: 0, damage: 2 }], { x: 0, y: 0, z: 0 }, 0);
      await expect.poll(() => local["firearmAmmo"].get(owner)!.getAll()[0].reloadTimer, { timeout: 5000 }).toBe(0);
      recovered = await new Client(endpoint).reconnect<GameState>(token);
      const after = await snapshot(recovered);
      expect(recovered.sessionId).toBe(owner);
      expect(after).toMatchObject({
        pose: before.pose, health: 73, botDifficulty: 35,
        loadout: before.loadout, pendingLoadout: before.pendingLoadout,
      });
      expect(after.inventory.weapons[0].ammo).toBe(before.inventory.weapons[0].ammo);
      expect(after.inventory.weapons[0].reserveAmmo).toBe(before.inventory.weapons[0].reserveAmmo - 1);
      expect(after.inventory.grenades).toBe(before.inventory.grenades - 1);
      expect(after.inventory.weapons[GRENADE_LAUNCHER_INDEX]).toMatchObject({ ammo: 0, reserveAmmo: 1 });
      expect(after.bricks).toContainEqual({ index: 0, value: brick.maxIntegrity - 2 });
      expect(local.state.players.size).toBe(2);
      expect(local.state.players.has(botId)).toBe(true);
      recovered.send(MESSAGES.pose, { ...pose, x: 17 });
      await expect.poll(() => actor.x).toBeGreaterThan(0);
      expect(actor.x).toBeLessThan(10);
      await expect(new Client(endpoint).reconnect<GameState>(token)).rejects.toThrow();
    } finally {
      reconnection.mockRestore();
      launch.mockRestore();
      await recovered?.leave();
    }
  });

  it("recovers the current downed/dead/respawn lifecycle rather than pre-drop health and ammo", async () => {
    const room = await new Client(endpoint).create<GameState>(GAME_ROOM);
    const local = authoritative(room);
    const owner = room.sessionId;
    let recovered: typeof room | undefined;
    try {
      const token = room.reconnectionToken;
      const actor = local.state.players.get(owner)!;
      local["firearmAmmo"].get(owner)!.getAll()[0].ammo = 1;
      await drop(room, local);
      local["damagePlayer"](actor, 100, "");
      expect(actor.downed).toBe(true);
      recovered = await new Client(endpoint).reconnect<GameState>(token);
      expect(await snapshot(recovered)).toMatchObject({ health: 0, alive: true, downed: true });
      const secondToken = recovered.reconnectionToken;
      await drop(recovered, local);
      local["finishPlayerDeath"](actor, "");
      expect(actor.alive).toBe(false);
      local["respawn"](owner);
      recovered = await new Client(endpoint).reconnect<GameState>(secondToken);
      const current = await snapshot(recovered);
      expect(current).toMatchObject({ health: 100, alive: true, downed: false, deaths: 1 });
      expect(current.inventory.weapons[0].ammo).toBeGreaterThan(1);
    } finally {
      await recovered?.leave();
    }
  });

  it("recovers the remembered weapon independently from an unarmed menu pose", async () => {
    const original = await new Client(endpoint).create<GameState>(GAME_ROOM);
    const local = authoritative(original);
    let recovered: typeof original | undefined;
    try {
      original.onMessage(SESSION_MESSAGES.inventory, () => {});
      original.send(MESSAGES.selectWeapon, { weapon: 1 });
      original.send(MESSAGES.pose, { ...pose, equippedWeapon: -1 });
      await expect.poll(() => local.state.players.get(original.sessionId)?.equippedWeapon).toBe(-1);
      const before = await snapshot(original);
      expect(before).toMatchObject({ inventory: { selectedWeapon: 1 }, pose: { equippedWeapon: -1 } });
      const token = original.reconnectionToken;
      await drop(original, local);
      recovered = await new Client(endpoint).reconnect<GameState>(token);
      expect(await snapshot(recovered)).toMatchObject({ inventory: { selectedWeapon: 1 }, pose: { equippedWeapon: -1 } });
    } finally { await recovered?.leave(); }
  });

  it("recovers a Base Destruction slot without replacing a second bot and does not backfill a locked team", async () => {
    const client = new Client(endpoint);
    const host = await client.create<GameState>(BASE_DESTRUCTION_ROOM);
    host.onMessage("*", () => {});
    const guest = await client.joinById<GameState>(host.roomId);
    guest.onMessage("*", () => {});
    const local = authoritative(host);
    const id = guest.sessionId;
    const before = [...local.state.players.keys()].sort();
    const allow = local.allowReconnection.bind(local);
    const reservation = vi.spyOn(local, "allowReconnection");
    let recovered: typeof guest | undefined;
    try {
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => local.state.round.active).toBe(true);
      const token = guest.reconnectionToken;
      await drop(guest, local);
      expect(reservation.mock.calls.at(-1)?.[1]).toBe(RECONNECT_SECONDS);
      local.damageBricks(BASE_BRICK_IDS[2].map((index) => ({ index, damage: BASE_BRICKS[index].maxIntegrity })), BASE_CENTERS[2], 3);
      recovered = await client.reconnect<GameState>(token);
      recovered.onMessage("*", () => {});
      const state = await snapshot(recovered);
      expect(state.alive).toBe(true);
      await expect.poll(() => recovered?.state.round.redBase).toBe(0);
      expect([...local.state.players.keys()].sort()).toEqual(before);
      expect(recovered.sessionId).toBe(id);
      reservation.mockImplementationOnce((peer) => allow(peer, 0.25));
      await drop(recovered, local);
      await expect.poll(() => local.state.players.has(id)).toBe(false);
      expect([...local.state.players.values()].filter((actor) => actor.team === 2)).toHaveLength(1);
    } finally {
      reservation.mockRestore();
      if (recovered?.connection.isOpen) await recovered.leave();
      if (guest.connection.isOpen) await guest.leave();
      await host.leave();
    }
  });

  it("releases held/continuous interactions but retains the ticking checkpoint round until final expiry", async () => {
    const room = await new Client(endpoint).create<GameState>(CHECKPOINT_ROOM);
    const local = authoritative(room);
    local.autoDispose = false;
    const owner = room.sessionId;
    const token = room.reconnectionToken;
    const allow = local.allowReconnection.bind(local);
    const reservation = vi.spyOn(local, "allowReconnection").mockImplementation((client) => allow(client, 0.25));
    try {
      room.send(MESSAGES.startCheckpoint, {});
      await expect.poll(() => local.state.round.active).toBe(true);
      const release = vi.spyOn(local.boxes!, "release");
      local["repairIntents"].set(owner, { target: { kind: "brick", id: 0 }, expires: Date.now() + 1000 });
      await drop(room, local);
      expect(release).toHaveBeenCalledWith(owner);
      expect(local["repairIntents"].has(owner)).toBe(false);
      expect(local.state.players.size).toBe(4);
      expect(local.state.round.active).toBe(true);
      await expect.poll(() => local.state.players.size).toBe(0);
      await expect(new Client(endpoint).reconnect<GameState>(token)).rejects.toThrow();
      const fresh = await new Client(endpoint).joinById<GameState>(room.roomId);
      expect(fresh.sessionId).not.toBe(owner);
      await fresh.leave();
    } finally {
      reservation.mockRestore();
      await local.disconnect();
    }
  });

  it("validates startup scenario gating and uses the ordinary authoritative physics world", async () => {
    vi.stubEnv("GAME02_DEVELOPMENT_SCENARIOS", "");
    await expect(new Client(endpoint).create(GAME_ROOM, { scenario: "missing" })).rejects.toThrow(/Unknown development scenario/);
    await expect(new Client(endpoint).create(GAME_ROOM, { scenario: null })).rejects.toThrow(/Unknown development scenario/);
    await expect(new Client(endpoint).create(GAME_ROOM, { scenario: "quiet" })).rejects.toThrow(/Development scenarios require/);
    vi.stubEnv("GAME02_DEVELOPMENT_SCENARIOS", "1");
    await expect(new Client(endpoint).create(PRACTICE_ROOM, { scenario: "physics" })).rejects.toThrow(/Development scenarios require/);
    for (const id of ["quiet", "invincible", "physics", "stress-100", "stress-500"]) {
      const room = await new Client(endpoint).create<GameState>(GAME_ROOM, { scenario: id });
      try {
        const local = authoritative(room);
        const scenario = getDevelopmentScenario(id)!;
        expect(local.boxes?.boxCount).toBe(scenario.boxes.length);
        expect(local.sim.targets.length).toBe(scenario.targets.length);
        expect((await snapshot(room)).scenario).toBe(id);
        const actor = local.state.players.get(room.sessionId)!;
        local["damagePlayer"](actor, 1, "");
        expect(actor.health).toBe(id === "invincible" ? 100 : 99);
        if (id === "physics") {
          const index = scenario.boxes.findIndex((box) => box.explosive);
          const explosions: { impulseMultiplier: number }[] = [];
          local.boxes!.damageBox(index, 150, room.sessionId);
          local.boxes!.step(1 / 30, () => {}, (explosion) => explosions.push(explosion));
          expect(explosions).toContainEqual(expect.objectContaining({ impulseMultiplier: 1 }));
          expect(local.boxes!.sandbox.bodies[index].isEnabled()).toBe(false);
        }
      } finally {
        await room.leave();
      }
    }
    vi.unstubAllEnvs();
  });

  it("rejects mismatched, omitted and unknown scenario joins without retaining actors or reservations", async () => {
    vi.stubEnv("GAME02_DEVELOPMENT_SCENARIOS", "1");
    const room = await new Client(endpoint).create<GameState>(GAME_ROOM, { scenario: "physics" });
    const local = authoritative(room);
    try {
      await expect(new Client(endpoint).joinById(room.roomId)).rejects.toThrow(/scenario does not match/);
      await expect(new Client(endpoint).joinById(room.roomId, { scenario: "standard" })).rejects.toThrow(/scenario does not match/);
      await expect(new Client(endpoint).joinById(room.roomId, { scenario: "unknown" })).rejects.toThrow(/Unknown development scenario/);
      await expect.poll(() => local.clients.length).toBe(1);
      expect(local.state.players.size).toBe(1);
      expect(local["dropped"].size).toBe(0);
      const peer = await new Client(endpoint).joinById<GameState>(room.roomId, { scenario: "physics" });
      expect(local.state.players.has(peer.sessionId)).toBe(true);
      await peer.leave();
      await expect.poll(() => local.clients.length).toBe(1);
    } finally {
      await room.leave();
      vi.unstubAllEnvs();
    }
  });
});
