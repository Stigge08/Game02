// @vitest-environment node
import { Client } from "@colyseus/sdk";
import { listen, matchMaker } from "colyseus";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EYE_HEIGHT,
  GAME_ROOM,
  MAX_PLAYERS,
  MESSAGES,
  PLAYER_MAX_HEALTH,
  RESPAWN_DELAY_SECONDS,
  SPAWN_POINTS,
} from "../../shared/protocol.js";
import { server } from "../app.config.js";
import { NetworkClient } from "../../src/net/networkClient.js";
import { NetSimulator } from "../../src/net/netConditions.js";
import { GameRoom } from "./GameRoom.js";
import type { StructuralSnapshot } from "../../shared/structuralIntegrity.js";
import type { DebrisSnapshot } from "../../src/game/physicsDebris.js";

const PORT = 2599;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

describe("game room", () => {
  beforeAll(async () => {
    GameRoom.targetsFire = false;
    await listen(server, PORT);
  });
  afterAll(async () => {
    await server.gracefullyShutdown(false);
  });

  it("syncs players joining and leaving and limits teleporting", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const a = await client.joinOrCreate(GAME_ROOM);
    const b = await client.joinOrCreate(GAME_ROOM);
    await wait(200);
    expect(b.state.players.size).toBe(2);

    a.send(MESSAGES.pose, { ...pose, x: 1, z: 2, yaw: 0.5 });
    await wait(200);
    const seen = b.state.players.get(a.sessionId);
    expect(seen).toMatchObject({ id: a.sessionId, x: 1, z: 2, yaw: 0.5 });

    a.send(MESSAGES.pose, { ...pose, x: 17, z: 2 });
    a.send(MESSAGES.pose, { ...pose, x: "bad" });
    await wait(200);
    expect(b.state.players.get(a.sessionId)!.x).toBeLessThan(5);

    await a.leave();
    await wait(200);
    expect(b.state.players.size).toBe(1);
    await b.leave();
  });

  it("applies server-validated damage, death and respawn", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const victim = await client.joinById(shooter.roomId);
    const hits: { damage: number; health: number; killed: boolean }[] = [];
    const deaths: { victim: string; killer: string }[] = [];
    const respawns: { id: string }[] = [];
    shooter.onMessage(MESSAGES.hit, (message) => hits.push(message));
    shooter.onMessage(MESSAGES.died, (message) => deaths.push(message));
    shooter.onMessage(MESSAGES.respawned, (message) => respawns.push(message));
    await wait(200);

    // Fire along +x at z=5, clear of cover and the sweeping AI targets.
    shooter.send(MESSAGES.pose, { ...pose, x: -10, z: 5 });
    victim.send(MESSAGES.pose, { ...pose, x: -5, z: 5 });
    await wait(200);
    const shot = (weapon: number, y = EYE_HEIGHT) => ({
      weapon,
      origin: { x: -10, y, z: 5 },
      direction: { x: 1, y: 0, z: 0 },
    });

    // The client cannot pick damage or victim: only the weapon slot is used.
    shooter.send(MESSAGES.shot, { ...shot(0), damage: 1000, victim: shooter.sessionId });
    await wait(200);
    expect(hits).toEqual([{ victim: victim.sessionId, damage: 75, health: 25, killed: false }]);
    expect(shooter.state.players.get(victim.sessionId)!.health).toBe(25);

    // A shot fired from a fake origin is ignored.
    shooter.send(MESSAGES.shot, { ...shot(1), origin: { x: -6, y: EYE_HEIGHT, z: 5 } });
    await wait(300);
    expect(hits).toHaveLength(1);

    shooter.send(MESSAGES.shot, shot(1));
    await wait(200);
    expect(hits[1]).toMatchObject({ killed: true, health: 0 });
    expect(deaths).toEqual([{ victim: victim.sessionId, killer: shooter.sessionId }]);
    const dead = shooter.state.players.get(victim.sessionId)!;
    expect(dead).toMatchObject({ alive: false, deaths: 1 });
    expect(shooter.state.players.get(shooter.sessionId)!.kills).toBe(1);

    // Dead players cannot move or be shot again.
    victim.send(MESSAGES.pose, { ...pose, x: -3, z: 5 });
    shooter.send(MESSAGES.shot, shot(1));
    await wait(300);
    expect(dead.x).toBe(-5);
    expect(hits).toHaveLength(2);

    await wait(RESPAWN_DELAY_SECONDS * 1000);
    expect(respawns).toHaveLength(1);
    expect(dead).toMatchObject({ alive: true, health: PLAYER_MAX_HEALTH });
    expect(SPAWN_POINTS.some((spawn) => spawn.x === dead.x && spawn.z === dead.z)).toBe(true);

    await shooter.leave();
    await victim.leave();
  });

  it("blocks online shots through the intact test structure", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const victim = await client.joinById(shooter.roomId);
    const hits: unknown[] = [];
    shooter.onMessage(MESSAGES.hit, (message) => hits.push(message));
    try {
      shooter.send(MESSAGES.pose, { ...pose, x: 8.5, z: 3.7 });
      victim.send(MESSAGES.pose, { ...pose, x: 8.5, z: 2.2 });
      await wait(250);
      const shot = {
        weapon: 0,
        origin: { x: 8.5, y: EYE_HEIGHT, z: 3.7 },
        direction: { x: 0, y: 0, z: -1 },
      };
      shooter.send(MESSAGES.shot, shot);
      await wait(350);
      expect(hits).toHaveLength(1);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(25);
      expect(victim.state.structure.get("test-wall-north")!.integrity).toBe(100);
      victim.send(MESSAGES.pose, { ...pose, x: 8.5, z: 0 });
      await wait(200);
      shooter.send(MESSAGES.shot, { ...shot, weapon: 1 });
      await wait(200);
      expect(hits).toHaveLength(1);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(25);
      expect(victim.state.structure.get("test-wall-north")!.integrity).toBe(0);
    } finally {
      await shooter.leave();
      await victim.leave();
    }
  });

  it("synchronizes debris for late joiners and removes its cover on cleanup", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const victim = await client.joinById(shooter.roomId);
    const lateStates = new Map<string, StructuralSnapshot>();
    const debris = new Map<string, DebrisSnapshot>();
    const late = new NetworkClient(`http://localhost:${PORT}`, {
      onStructure: (id, snapshot) => lateStates.set(id, snapshot),
      onDebris: (snapshot) => debris.set(snapshot.id, snapshot),
      onDebrisRemove: (id) => debris.delete(id),
    }, new NetSimulator({ latencyMs: 200, jitterMs: 0, loss: 0 }));
    try {
      shooter.send(MESSAGES.pose, { ...pose, x: 8.5, z: 3.7 });
      victim.send(MESSAGES.pose, { ...pose, x: 8.5, z: 0 });
      await wait(250);
      const shot = {
        weapon: 1, origin: { x: 8.5, y: EYE_HEIGHT, z: 3.7 }, direction: { x: 0, y: 0, z: -1 },
      };
      shooter.send(MESSAGES.shot, shot);
      await wait(250);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(100);
      expect(shooter.state.structure.get("test-wall-north")).toMatchObject({ integrity: 0, supported: false });
      expect(victim.state.structure.get("test-wall-north")).toMatchObject({ integrity: 0, supported: false });
      await late.connect();
      await wait(350);
      expect(lateStates.get("test-wall-north")).toEqual({ id: "test-wall-north", integrity: 0, supported: false });
      expect(debris.get("test-wall-north")).toMatchObject({ id: "test-wall-north" });
      expect(debris.get("test-wall-north")!.remaining).toBeGreaterThan(0);
      expect(debris.get("test-wall-north")!.y).toBeGreaterThan(0);
      expect(shooter.state.debris.get("test-wall-north")).toBeDefined();
      const localRoom = matchMaker.getLocalRoomById(shooter.roomId);
      if (!(localRoom instanceof GameRoom) || !localRoom.boxes) throw new Error("Missing local room");
      localRoom.boxes.debris.step(31);
      await wait(100);
      expect(debris.has("test-wall-north")).toBe(true);
      await wait(300);
      expect(debris.has("test-wall-north")).toBe(false);
      expect(shooter.state.debris.has("test-wall-north")).toBe(false);
      shooter.send(MESSAGES.shot, shot);
      await wait(250);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(0);
    } finally {
      await late.disconnect();
      await shooter.leave();
      await victim.leave();
    }
  });

  it("synchronizes partial collapse when all supports are removed", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const first = await client.create(GAME_ROOM);
    const players = [first];
    for (let i = 0; i < 3; i += 1) players.push(await client.joinById(first.roomId));
    const lateStates = new Map<string, StructuralSnapshot>();
    const late = new NetworkClient(`http://localhost:${PORT}`, {
      onStructure: (id, snapshot) => lateStates.set(id, snapshot),
    });
    const locations = [
      { x: 5.8, z: 1.1, dx: 1, id: "test-support-nw" },
      { x: 11.2, z: 1.1, dx: -1, id: "test-support-ne" },
      { x: 5.8, z: 3.9, dx: 1, id: "test-support-sw" },
      { x: 11.2, z: 3.9, dx: -1, id: "test-support-se" },
    ];
    try {
      locations.forEach((location, index) => {
        players[index].send(MESSAGES.pose, { ...pose, x: location.x, z: location.z });
      });
      await wait(300);
      for (const [index, location] of locations.entries()) {
        const shot = {
          weapon: 1, origin: { x: location.x, y: EYE_HEIGHT, z: location.z },
          direction: { x: location.dx, y: 0, z: 0 },
        };
        players[index].send(MESSAGES.shot, shot);
        await wait(250);
        players[index].send(MESSAGES.shot, shot);
        await wait(250);
        expect(first.state.structure.get(location.id)).toMatchObject({ integrity: 0, supported: false });
        expect(first.state.structure.get("test-roof")!.supported).toBe(index < 3);
      }
      for (const room of players) {
        expect(room.state.structure.get("test-roof")).toMatchObject({ integrity: 40, supported: false });
        expect(room.state.structure.get("test-wall-north")).toMatchObject({ integrity: 20, supported: false });
      }
      await late.connect();
      await wait(200);
      expect(lateStates.get("test-roof")).toEqual({ id: "test-roof", integrity: 40, supported: false });
      expect(lateStates.get("test-wall-north")).toEqual({ id: "test-wall-north", integrity: 20, supported: false });
    } finally {
      await late.disconnect();
      await Promise.all(players.map((room) => room.leave()));
    }
  }, 10_000);

  it("syncs validated structural hits and reconstructs snapshots for late clients", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const observer = await client.joinById(shooter.roomId);
    const updates = new Map<string, StructuralSnapshot>();
    const late = new NetworkClient(`http://localhost:${PORT}`, {
      onStructure: (id, snapshot) => updates.set(id, snapshot),
    });
    const hitMessages: { id: string; integrity: number }[] = [];
    shooter.onMessage(MESSAGES.structureHit, (message) => hitMessages.push(message));
    try {
      shooter.send(MESSAGES.pose, { ...pose, x: 8.5, z: 3.7 });
      await wait(200);
      const shot = {
        weapon: 0, origin: { x: 8.5, y: EYE_HEIGHT, z: 3.7 }, direction: { x: 0, y: 0, z: -1 },
      };
      shooter.send(MESSAGES.shot, { ...shot, origin: { ...shot.origin, z: 2 } });
      await wait(150);
      shooter.send(MESSAGES.shot, { ...shot, direction: { x: 0, y: 0, z: 0 } });
      await wait(150);
      expect(observer.state.structure.get("test-wall-north")!.integrity).toBe(100);
      shooter.send(MESSAGES.shot, { ...shot, damage: 9999, victim: "test-roof" });
      shooter.send(MESSAGES.shot, shot);
      await wait(250);
      expect(hitMessages).toEqual([{ id: "test-wall-north", integrity: 25 }]);
      for (const room of [shooter, observer]) {
        expect(room.state.structure.get("test-wall-north")).toMatchObject({ integrity: 25, supported: true });
        expect(room.state.structure.get("test-support-nw")!.integrity).toBe(135);
        expect(room.state.structure.get("test-roof")!.integrity).toBe(200);
      }
      await late.connect();
      await wait(200);
      expect(updates.size).toBe(8);
      expect(updates.get("test-wall-north")).toEqual({ id: "test-wall-north", integrity: 25, supported: true });
      shooter.send(MESSAGES.shot, { ...shot, weapon: 1 });
      await wait(250);
      expect(updates.get("test-wall-north")).toEqual({ id: "test-wall-north", integrity: 0, supported: false });
      expect(updates.get("test-support-nw")!.integrity).toBe(115);
      shooter.send(MESSAGES.shot, shot);
      await wait(200);
      expect(observer.state.structure.get("test-support-nw")!.integrity).toBe(115);
      expect(observer.state.structure.get("test-wall-north")!.integrity).toBe(0);
    } finally {
      await late.disconnect();
      await shooter.leave();
      await observer.leave();
    }
  });

  it("applies authoritative explosive damage to exposed structure", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    const explosions: unknown[] = [];
    room.onMessage(MESSAGES.explosion, (message) => explosions.push(message));
    try {
      room.send(MESSAGES.pose, { ...pose, x: 8.5, z: 3.7 });
      await wait(200);
      room.send(MESSAGES.explosive, {
        kind: "impactGrenade",
        origin: { x: 8.5, y: EYE_HEIGHT, z: 3.7 },
        direction: { x: 0, y: 0, z: -1 },
      });
      await wait(600);
      expect(explosions).toHaveLength(1);
      expect(room.state.structure.get("test-wall-north")!.integrity).toBeLessThan(100);
      expect(room.state.structure.get("test-support-nw")!.integrity).toBeLessThan(150);
    } finally {
      await room.leave();
    }
  });

  it("applies one structural blast regardless of the number of nearby players", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const single = await client.create(GAME_ROOM);
    const multiple = await client.create(GAME_ROOM);
    const observer = await client.joinById(multiple.roomId);
    try {
      for (const shooter of [single, multiple]) {
        shooter.send(MESSAGES.pose, { ...pose, x: 8.5, z: 3.7 });
      }
      observer.send(MESSAGES.pose, { ...pose, x: 8.5, z: 4.5 });
      await wait(250);
      for (const shooter of [single, multiple]) {
        shooter.send(MESSAGES.explosive, {
          kind: "impactGrenade",
          origin: { x: 8.5, y: EYE_HEIGHT, z: 3.7 },
          direction: { x: 0, y: 0, z: -1 },
        });
      }
      await wait(600);
      const state = (room: typeof single) => [...room.state.structure.values()]
        .map((item) => ({ id: item.id, integrity: item.integrity, supported: item.supported }))
        .sort((a, b) => a.id.localeCompare(b.id));
      expect(single.state.structure.get("test-wall-north").integrity).toBe(0);
      expect(state(multiple)).toEqual(state(single));
    } finally {
      await single.leave();
      await multiple.leave();
      await observer.leave();
    }
  });

  it("stops online AI projectiles on detached debris", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    try {
      room.send(MESSAGES.pose, { ...pose, x: -12, z: 5 });
      await wait(200);
      const localRoom = matchMaker.getLocalRoomById(room.roomId);
      if (!(localRoom instanceof GameRoom) || !localRoom.boxes) throw new Error("Missing local room");
      localRoom.boxes.setStructureAttached("test-wall-north", false);
      const body = localRoom.boxes.debris.body("test-wall-north")!;
      body.setTranslation({ x: -12, y: 1.2, z: 8 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      await wait(150);
      const shoot = (id: string) => localRoom.sim.projectiles.push({
        id, shooter: "target", x: -12, y: 1.2, z: 9,
        dx: 0, dy: 0, dz: -1, remaining: 20,
      });
      shoot("blocked");
      await wait(600);
      expect(localRoom.sim.projectiles.find((projectile) => projectile.id === "blocked")).toBeUndefined();
      expect(room.state.players.get(room.sessionId).health).toBe(100);
      localRoom.boxes.debris.remove("test-wall-north");
      await wait(100);
      shoot("clear");
      await wait(600);
      expect(room.state.players.get(room.sessionId).health).toBeLessThan(100);
    } finally {
      await room.leave();
    }
  });

  it("does not damage structure behind static cover or a dynamic box", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const boxHits: string[] = [];
    shooter.onMessage(MESSAGES.boxHit, (hit: { id: string }) => boxHits.push(hit.id));
    try {
      shooter.send(MESSAGES.pose, { ...pose, x: -4, z: 1.8 });
      await wait(200);
      shooter.send(MESSAGES.shot, {
        weapon: 0, origin: { x: -4, y: EYE_HEIGHT, z: 1.8 }, direction: { x: 1, y: 0, z: 0 },
      });
      await wait(200);
      expect(shooter.state.structure.get("test-wall-west")!.integrity).toBe(100);
      await shooter.leave();

      const second = await client.create(GAME_ROOM);
      second.onMessage(MESSAGES.boxHit, (hit: { id: string }) => boxHits.push(hit.id));
      try {
        second.send(MESSAGES.pose, { ...pose, x: -8, z: 4.5 });
        await wait(400);
        second.send(MESSAGES.shot, {
          weapon: 0, origin: { x: -8, y: EYE_HEIGHT, z: 4.5 }, direction: { x: 15.1, y: 0, z: -0.6 },
        });
        await wait(250);
        expect(boxHits.length).toBeGreaterThan(0);
        expect(second.state.structure.get("test-support-sw")!.integrity).toBe(150);
      } finally {
        await second.leave();
      }
    } finally {
      if (shooter.connection.isOpen) await shooter.leave();
    }
  });

  it("syncs server-owned targets and lets players shoot them", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    const hits: { victim: string; damage: number; health: number; killed: boolean }[] = [];
    room.onMessage(MESSAGES.hit, (message) => hits.push(message));
    await wait(200);
    expect(room.state.targets.size).toBe(4);
    const target = room.state.targets.get("target-back")!;
    const startX = target.x;
    await wait(300);
    expect(target.x).not.toBe(startX);

    room.send(MESSAGES.pose, { ...pose, x: 0, z: -6 });
    await wait(150);
    const aim = (weapon: number) => {
      const dx = target.x - 0;
      const dy = 1.2 - EYE_HEIGHT;
      const dz = target.z + 6;
      return { weapon, origin: { x: 0, y: EYE_HEIGHT, z: -6 }, direction: { x: dx, y: dy, z: dz } };
    };
    room.send(MESSAGES.shot, aim(0));
    await wait(150);
    expect(hits).toEqual([{ victim: "target-back", damage: 75, health: 25, killed: false }]);
    expect(target.health).toBe(25);

    await wait(250);
    room.send(MESSAGES.shot, aim(1));
    await wait(150);
    expect(hits.at(-1)).toMatchObject({ victim: "target-back", killed: true });
    expect(target.alive).toBe(false);
    await wait(5300);
    expect(target).toMatchObject({ alive: true, health: 100 });
    await room.leave();
  }, 10_000);

  it("rejects joins beyond the player cap", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const rooms = [];
    for (let i = 0; i < MAX_PLAYERS; i += 1) rooms.push(await client.create(GAME_ROOM));
    const roomId = rooms[0].roomId;
    for (let i = 1; i < MAX_PLAYERS; i += 1) rooms.push(await client.joinById(roomId));
    await expect(client.joinById(roomId)).rejects.toThrow();
    await Promise.all(rooms.map((room) => room.leave()));
  });

  it("syncs boxes to every client and applies grabs, throws and shot impulses", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const a = await client.create(GAME_ROOM);
    const b = await client.joinById(a.roomId);
    const boxHits: { id: string; impulse: number }[] = [];
    a.onMessage(MESSAGES.boxHit, (message) => boxHits.push(message));
    await wait(300);
    expect(a.state.boxes.size).toBeGreaterThan(5);
    expect(b.state.boxes.size).toBe(a.state.boxes.size);

    // Stand south of the stack, facing -z (yaw 0), and grab the bottom box.
    a.send(MESSAGES.pose, { ...pose, x: -4.5, z: 6.5 });
    b.send(MESSAGES.pose, { ...pose, x: -4.5, z: 6.8 });
    await wait(200);
    b.send(MESSAGES.grab, { boxId: "physics-stack-bottom" });
    a.send(MESSAGES.grab, { boxId: "physics-stack-bottom" });
    a.send(MESSAGES.grab, "garbage");
    await wait(400);
    const box = b.state.boxes.get("physics-stack-bottom")!;
    expect([a.sessionId, b.sessionId]).toContain(box.holder);

    const holder = box.holder === a.sessionId ? a : b;
    const other = holder === a ? b : a;
    other.send(MESSAGES.release, {});
    other.send(MESSAGES.throw, { direction: { x: 0, y: 0, z: -1 } });
    await wait(200);
    expect(box.holder).toBe(holder.sessionId);

    holder.send(MESSAGES.throw, { direction: { x: 0, y: 0, z: -1 } });
    await wait(500);
    expect(box.holder).toBe("");
    expect(box.z).toBeLessThan(4.5);

    // Shooting a settled box applies an impulse and reports it to the shooter only.
    const gate = a.state.boxes.get("physics-gate-box-1")!;
    a.send(MESSAGES.pose, { ...pose, x: gate.x, z: 6 });
    await wait(300);
    a.send(MESSAGES.shot, {
      weapon: 1,
      origin: { x: gate.x, y: EYE_HEIGHT, z: 6 },
      direction: { x: 0, y: gate.y - EYE_HEIGHT, z: gate.z - 6 },
    });
    await wait(300);
    expect(boxHits.at(-1)).toMatchObject({ id: "physics-gate-box-1", impulse: 2.2 });

    await a.leave();
    await b.leave();
  }, 10_000);

  it("synchronizes explosives and applies server blast damage", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const a = await client.create(GAME_ROOM);
    const b = await client.joinById(a.roomId);
    const explosionsA: { x: number; y: number; z: number }[] = [];
    const explosionsB: { x: number; y: number; z: number }[] = [];
    const lateExplosives: string[] = [];
    const lateRemovals: string[] = [];
    const lateExplosions: { x: number; y: number; z: number }[] = [];
    const lateClient = new NetworkClient(`http://localhost:${PORT}`, {
      onExplosive: (id) => lateExplosives.push(id),
      onExplosiveRemove: (id) => lateRemovals.push(id),
      onExplosion: (position) => lateExplosions.push(position),
    });
    const rejected: string[] = [];
    a.onMessage(MESSAGES.explosion, (message) => explosionsA.push(message));
    b.onMessage(MESSAGES.explosion, (message) => explosionsB.push(message));
    a.onMessage(MESSAGES.explosiveRejected, (message) => rejected.push(message));
    try {
      await wait(200);
      a.send(MESSAGES.pose, { ...pose, x: -10, z: 12 });
      b.send(MESSAGES.pose, { ...pose, x: -8, z: 12 });
      await wait(200);
      const impact = {
        kind: "impactGrenade",
        origin: { x: -10, y: EYE_HEIGHT, z: 12 },
        direction: { x: 1, y: 0, z: 0 },
      };
      a.send(MESSAGES.explosive, { ...impact, direction: { x: 0, y: 0, z: 0 } });
      a.send(MESSAGES.explosive, { ...impact, direction: { x: Number.MAX_VALUE, y: Number.MAX_VALUE, z: 0 } });
      a.send(MESSAGES.explosive, { ...impact, kind: "invalid" });
      a.send(MESSAGES.explosive, { ...impact, origin: { x: -3, y: EYE_HEIGHT, z: 12 } });
      await wait(150);
      expect(rejected).toHaveLength(4);
      a.send(MESSAGES.explosive, impact);
      a.send(MESSAGES.explosive, impact);
      await wait(450);
      expect(rejected).toHaveLength(5);
      expect(explosionsA).toHaveLength(1);
      expect(explosionsB).toHaveLength(1);
      expect(explosionsA[0].x).toBeGreaterThan(-9);
      expect(explosionsA[0].x).toBeLessThan(-7);
      expect(b.state.players.get(b.sessionId)!.health).toBeLessThan(PLAYER_MAX_HEALTH);
      expect(a.state.players.get(a.sessionId)!.health).toBeLessThan(PLAYER_MAX_HEALTH);

      a.send(MESSAGES.explosive, {
        kind: "grenade",
        origin: impact.origin,
        direction: { x: 0, y: 0, z: 1 },
      });
      await wait(300);
      expect(a.state.explosives.size).toBe(1);
      expect(b.state.explosives.size).toBe(1);
      expect([...b.state.explosives.values()][0].kind).toBe("grenade");
      await lateClient.connect();
      expect(lateClient.status).toBe("online");
      await wait(200);
      expect(lateExplosives.length).toBeGreaterThan(0);
      await wait(2600);
      expect(explosionsA).toHaveLength(2);
      expect(explosionsB).toHaveLength(2);
      expect(b.state.explosives.size).toBe(0);
      expect(lateExplosions).toHaveLength(1);
      expect(lateRemovals).toContain(lateExplosives[0]);
    } finally {
      await lateClient.disconnect();
      await a.leave();
      await b.leave();
    }
  }, 10_000);
});
