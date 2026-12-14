// @vitest-environment node
import { Client } from "@colyseus/sdk";
import { listen, matchMaker } from "colyseus";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
import { WEAPON_RULES, type FractureMessage, type WeaponEffectMessage } from "../../shared/protocol.js";
import { ARENA_BRICKS, BRICK_DESTROYED, BRICK_DETACHED, firearmBrickDamage } from "../../shared/fracture.js";
import { TARGET_DEFS, TARGET_RULES } from "../../shared/targets.js";
import { EXPLOSIVE_BARREL } from "../../shared/barrels.js";
import type { MedicalKitFeedback } from "../../shared/medicalKit.js";
import { AMMO_CRATE, STICKY_BOMB_CAPACITY, type AmmoSupplyMessage } from "../../shared/ammoCrate.js";
import { WEAPON_CATALOGUE } from "../../shared/weapons.js";
import { CHECKPOINT_ROOM, PRACTICE_ROOM } from "../../shared/playSession.js";
import { CHECKPOINT_BRICKS, CHECKPOINT_POINT, CHECKPOINT_RULES } from "../../shared/checkpoint.js";
import type { GameState } from "../../shared/gameState.js";
import { SPARRING_BRAIN_TUNING as BOT } from "./sparringBrain.js";
import { SENTRY, type SentryFeedback } from "../../shared/sentry.js";

const PORT = 2599;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

function brickAt(componentId: string, x: number, y: number) {
  const brick = ARENA_BRICKS.find((candidate) => candidate.componentId === componentId &&
    Math.abs(candidate.position[0] - x) <= candidate.size[0] / 2 &&
    Math.abs(candidate.position[1] - y) <= candidate.size[1] / 2);
  if (!brick) throw new Error(`No brick of ${componentId} at ${x}, ${y}`);
  return brick;
}

/** Replicated brick value; absent keys are pristine. */
function brickValue(room: { state: { bricks: { get(key: string): number | undefined } } }, index: number): number {
  return room.state.bricks.get(String(index)) ?? ARENA_BRICKS[index].maxIntegrity;
}

describe("game room", () => {
  beforeAll(async () => {
    GameRoom.targetsFire = false;
    await listen(server, PORT);
  });
  afterAll(async () => {
    await server.gracefullyShutdown(false);
  });

  it("spawns bounded teammate and enemy soldiers and removes an owned bot", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(PRACTICE_ROOM);
    try {
      room.onMessage(MESSAGES.sparringNotice, () => {});
      room.send(MESSAGES.spawnSparringBot, "teammate");
      room.send(MESSAGES.spawnSparringBot, "enemy");
      await expect.poll(() => room.state.players.size).toBe(3);
      const actors = [...room.state.players.values()];
      const ally = actors.find((actor) => actor.bot && actor.team === 1)!;
      const enemy = actors.find((actor) => actor.bot && actor.team === 2)!;
      expect(ally.id).not.toBe(enemy.id);
      room.send(MESSAGES.spawnSparringBot, "enemy");
      room.send(MESSAGES.spawnSparringBot, "enemy");
      await expect.poll(() => room.state.players.size).toBe(4);
      room.send(MESSAGES.removeSparringBot, ally.id);
      await expect.poll(() => room.state.players.has(ally.id)).toBe(false);
    } finally {
      await room.leave();
    }
  });

  it("replicates bot patrol positions more frequently than bot decisions", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(PRACTICE_ROOM);
    try {
      room.onMessage(MESSAGES.sparringNotice, () => {});
      // Keep the host out of perception range so the bot patrols instead of stopping to aim.
      room.send(MESSAGES.pose, { ...pose, x: -16, z: -16 });
      await expect.poll(() => room.state.players.get(room.sessionId)?.z).toBe(-16);
      room.send(MESSAGES.spawnSparringBot, "enemy");
      await expect.poll(() => room.state.players.size).toBe(2);
      const enemy = [...room.state.players.values()].find((actor) => actor.bot)!;
      const start = { x: enemy.x, z: enemy.z };
      await expect.poll(() => Math.hypot(enemy.x - start.x, enemy.z - start.z)).toBeGreaterThan(0.25);
      const positions = new Set<string>();
      const record = () => positions.add(`${enemy.x},${enemy.z}`);
      const sampleMs = 5 * BOT.updateIntervalSeconds * 1000;
      room.onStateChange(record);
      await wait(sampleMs);
      room.onStateChange.remove(record);
      expect(positions.size).toBeGreaterThan(5);
    } finally {
      await room.leave();
    }
  });

  it("shows a readable aim warning and leaves time to respond after one carbine hit", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(PRACTICE_ROOM);
    const shots: number[] = [];
    const bearings: number[] = [];
    try {
      room.onMessage(MESSAGES.sparringNotice, () => {});
      room.onMessage(MESSAGES.downed, () => {});
      room.onMessage(MESSAGES.weaponEffect, () => shots.push(performance.now()));
      room.onMessage(MESSAGES.damageBearing, (bearing: number) => bearings.push(bearing));
      room.send(MESSAGES.spawnSparringBot, "enemy");
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      await expect.poll(() => local.state.players.size).toBe(2);
      const enemy = [...local.state.players.values()].find((actor) => actor.bot)!;
      const host = local.state.players.get(room.sessionId)!;
      Object.assign(host, { x: enemy.x + 2 * Math.sin(enemy.yaw), y: 0, z: enemy.z - 2 * Math.cos(enemy.yaw) });
      const exposedAt = performance.now();
      await expect.poll(() => enemy.aiming).toBe(true);
      expect(host.health).toBe(PLAYER_MAX_HEALTH);
      expect(bearings).toHaveLength(0);
      await expect.poll(() => room.state.players.get(room.sessionId)?.health, { timeout: 2500 }).toBe(PLAYER_MAX_HEALTH - WEAPON_RULES[0].damage);
      expect(shots[0] - exposedAt).toBeGreaterThanOrEqual(BOT.reactionSeconds * 1000 - 50);
      expect(bearings).toHaveLength(1);
      const bearing = bearings[0];
      expect(Math.sin(bearing) * (enemy.x - host.x) - Math.cos(bearing) * (enemy.z - host.z)).toBeGreaterThan(1.9);
      await expect.poll(() => room.state.players.get(room.sessionId)?.downed, { timeout: 2000 }).toBe(true);
      expect(shots).toHaveLength(2);
      expect(shots[1] - shots[0]).toBeGreaterThanOrEqual(BOT.shotIntervalSeconds * 1000 - 50);
    } finally {
      await room.leave();
    }
  }, 6000);

  it("starts a separate 2v2 checkpoint room and restores breached bricks and scores on restart", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(CHECKPOINT_ROOM);
    try {
      room.onMessage(MESSAGES.fracture, () => {});
      room.onMessage(MESSAGES.resetCheckpointWorld, () => {});
      room.onMessage(MESSAGES.respawned, () => {});
      room.onMessage(MESSAGES.sparringNotice, () => {});
      await expect.poll(() => room.state.players.size).toBe(4);
      const actors = [...room.state.players.values()];
      expect(actors.filter((actor) => actor.team === 1)).toHaveLength(2);
      expect(actors.filter((actor) => actor.team === 2 && actor.bot)).toHaveLength(2);
      expect(room.state.targets.size).toBe(0);
      expect(room.state.boxes.size).toBe(0);
      expect(room.state.round).toMatchObject({ number: 1, active: false, blue: 0, red: 0 });
      room.send(MESSAGES.restartCheckpoint, {});
      room.send(MESSAGES.startCheckpoint, {});
      await expect.poll(() => room.state.round.active).toBe(true);

      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      const host = local.state.players.get(room.sessionId);
      if (!host) throw new Error("Missing authoritative actor");
      room.send(MESSAGES.pose, { ...pose, x: CHECKPOINT_POINT.x, z: CHECKPOINT_POINT.z });
      await wait(150);
      expect(room.state.players.get(room.sessionId)?.z).toBeLessThan(-10);
      // Put the actor at the point without waiting for a full human traversal.
      Object.assign(host, { x: CHECKPOINT_POINT.x, z: CHECKPOINT_POINT.z });
      await expect.poll(() => room.state.round.blue, { timeout: 5000 }).toBeGreaterThan(0);
      const brick = CHECKPOINT_BRICKS[0];
      local.damageBricks([{ index: brick.index, damage: brick.maxIntegrity }], { x: 6, y: 1, z: 0 }, 3);
      await expect.poll(() => room.state.bricks.has(String(brick.index))).toBe(true);
      expect(local.boxes.isBrickIntact(brick.index)).toBe(false);

      // The rule tests drive the full time-to-win; exercise the real restart request on the finished state.
      local.state.round.blue = CHECKPOINT_RULES.scoreLimit;
      local.state.round.winner = 1;
      room.send(MESSAGES.restartCheckpoint, {});
      await expect.poll(() => room.state.round.number).toBe(2);
      expect(room.state.round).toMatchObject({ active: false, winner: 0, blue: 0, red: 0 });
      expect(room.state.bricks.size).toBe(0);
      expect(local.boxes.isBrickIntact(brick.index)).toBe(true);
    } finally {
      await room.leave();
    }
  }, 10000);

  it("validates sentry variants, owner controls, carrying, replay, late join and incoming firearms", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create(GAME_ROOM);
    const mover = await client.joinById(owner.roomId);
    let late: typeof owner | undefined;
    const feedback: SentryFeedback[] = [];
    for (const room of [owner, mover]) {
      room.onMessage("*", () => {});
      room.onMessage(MESSAGES.sentryFeedback, (message) => feedback.push(message));
    }
    try {
      owner.send(MESSAGES.pose, { ...pose, x: 5, z: 12 });
      mover.send(MESSAGES.pose, { ...pose, x: 7, z: 12 });
      owner.send(MESSAGES.setClassLoadout, { classId: "engineer", toolOptionIds: ["sentry-gun-kit-heavy"] });
      await wait(150);
      const deploy = { requestId: "deploy-sentry", action: "place", variant: "heavy", point: { x: 5, y: 0, z: 10.8 }, yaw: 0 };
      mover.send(MESSAGES.sentryAction, { ...deploy, requestId: "spoof-sentry" });
      owner.send(MESSAGES.sentryAction, { ...deploy, requestId: "wrong-variant", variant: "light" });
      owner.send(MESSAGES.sentryAction, deploy);
      owner.send(MESSAGES.sentryAction, deploy);
      await vi.waitFor(() => expect(owner.state.sentries.size).toBe(1), { timeout: 3000 });
      const sentry = [...owner.state.sentries.values()][0];
      expect(sentry).toBeDefined();
      expect(owner.state.sentries.size).toBe(1);
      expect(mover.state.sentries.get(sentry.id)).toMatchObject({ variant: "heavy", ownerId: owner.sessionId, health: SENTRY.health });
      expect(feedback.filter((item) => item.requestId === deploy.requestId)).toHaveLength(2);
      expect(feedback.find((item) => item.requestId === "spoof-sentry")?.ok).toBe(false);
      expect(feedback.find((item) => item.requestId === "wrong-variant")?.ok).toBe(false);
      mover.send(MESSAGES.sentryAction, { requestId: "owner-only", action: "toggle", id: sentry.id });
      mover.send(MESSAGES.sentryAction, { requestId: "active-grab", action: "grab", id: sentry.id });
      await vi.waitFor(() => {
        expect(feedback.find((item) => item.requestId === "owner-only")?.ok).toBe(false);
        expect(feedback.find((item) => item.requestId === "active-grab")?.ok).toBe(false);
      }, { timeout: 3000 });
      owner.send(MESSAGES.sentryAction, { requestId: "deactivate", action: "toggle", id: sentry.id });
      await vi.waitFor(() => expect(owner.state.sentries.get(sentry.id)?.state).toBe("inactive"), { timeout: 3000 });
      mover.send(MESSAGES.sentryAction, { requestId: "carry", action: "grab", id: sentry.id });
      await vi.waitFor(() => expect(mover.state.sentries.get(sentry.id)?.holder).toBe(mover.sessionId), { timeout: 3000 });
      expect(mover.state.sentries.get(sentry.id)?.holder).toBe(mover.sessionId);
      const age = sentry.age;
      mover.send(MESSAGES.sentryAction, { requestId: "reposition", action: "place", id: sentry.id,
        variant: "heavy", point: { x: 7, y: 0, z: 10 }, yaw: 0 });
      await vi.waitFor(() => {
        expect(feedback.find((item) => item.requestId === "reposition")?.ok).toBe(true);
        expect(owner.state.sentries.get(sentry.id)).toMatchObject({
          ownerId: owner.sessionId, holder: "", variant: "heavy", health: SENTRY.health, rounds: SENTRY.variants.heavy.rounds,
        });
      }, { timeout: 3000 });
      expect(sentry.age).toBeGreaterThan(age);
      late = await client.joinById(owner.roomId);
      late.onMessage("*", () => {});
      await vi.waitFor(() => expect(late!.state.sentries.get(sentry.id))
        .toMatchObject({ ownerId: owner.sessionId, variant: "heavy" }), { timeout: 3000 });
      const origin = { x: 5, y: EYE_HEIGHT, z: 12 };
      const direction = { x: 2, y: sentry.y - EYE_HEIGHT, z: -2 };
      owner.send(MESSAGES.shot, { weapon: 0, origin, direction });
      await vi.waitFor(() => expect(owner.state.sentries.get(sentry.id)?.health).toBe(SENTRY.health - WEAPON_RULES[0].damage), { timeout: 3000 });
      expect(owner.state.sentries.get(sentry.id)?.health).toBe(SENTRY.health - WEAPON_RULES[0].damage);
      owner.send(MESSAGES.shot, { weapon: 0, origin, direction });
      await vi.waitFor(() => {
        expect(mover.state.sentries.has(sentry.id)).toBe(false);
        expect(late!.state.sentries.has(sentry.id)).toBe(false);
      }, { timeout: 3000 });
    } finally {
      await late?.leave();
      await owner.leave();
      await mover.leave();
    }
  }, 10000);

  it("Heavy sentry shells explode on an intercepting barrel and damage nearby players", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create(GAME_ROOM);
    owner.onMessage("*", () => {});
    const explosions: { x: number; y: number; z: number; impulseMultiplier?: number }[] = [];
    owner.onMessage(MESSAGES.explosion, (event) => explosions.push(event));
    let intercept: ReturnType<typeof vi.spyOn> | undefined;
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing local room");
      owner.send(MESSAGES.pose, { ...pose, x: 5, z: 12 });
      owner.send(MESSAGES.setClassLoadout, { classId: "engineer", toolOptionIds: ["sentry-gun-kit-heavy"] });
      await wait(100);
      const barrelIndex = local.boxes.sandbox.boxBarrels.findIndex((kind) => kind === "explosive");
      const barrel = local.boxes.sandbox.bodies[barrelIndex];
      let moved = false;
      const broadcast = local.broadcast.bind(local);
      intercept = vi.spyOn(local, "broadcast").mockImplementation((type, message, options) => {
        const effect: WeaponEffectMessage = message;
        if (!moved && type === MESSAGES.weaponEffect && effect.kind === "sentry-shell" && effect.shooterId.startsWith("sentry")) {
          barrel.setTranslation({ x: 5, y: 0.9, z: 9.1 }, true);
          barrel.setGravityScale(0, true);
          barrel.setLinvel({ x: 0, y: 0, z: 0 }, true);
          barrel.setAngvel({ x: 0, y: 0, z: 0 }, true);
          Object.assign(local.state.players.get(owner.sessionId)!, { x: 6.5, z: 10.1 });
          moved = true;
        }
        return broadcast(type, message, options);
      });
      owner.send(MESSAGES.sentryAction, { requestId: "destruction-sentry", action: "place",
        variant: "heavy", point: { x: 5, y: 0, z: 10.5 }, yaw: 0 });
      await vi.waitFor(() => expect(moved).toBe(true), { timeout: 5000 });
      await vi.waitFor(() => {
        expect(explosions[0]).toMatchObject({ impulseMultiplier: 1 });
        expect(explosions[0].z).toBeGreaterThan(9.1);
        expect([...owner.state.sentries.values()][0]?.rounds).toBe(SENTRY.variants.heavy.rounds - 1);
        expect(owner.state.players.get(owner.sessionId)!.health).toBeLessThan(PLAYER_MAX_HEALTH);
      }, { timeout: 3000 });
      expect(local.boxes.snapshot(barrelIndex)).toMatchObject({ active: true, burning: true });
      expect(explosions).toHaveLength(1);
    } finally {
      intercept?.mockRestore();
      await owner.leave();
    }
  }, 10000);

  it("syncs players joining and leaving and limits teleporting", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const a = await client.joinOrCreate(GAME_ROOM);
    const b = await client.joinOrCreate(GAME_ROOM);
    await wait(200);
    expect(b.state.players.size).toBe(2);

    a.send(MESSAGES.pose, { ...pose, x: 1, z: 2, yaw: 0.5, crouching: true, grounded: false, verticalVelocity: 5, aiming: true, equippedWeapon: 1 });
    await wait(200);
    const seen = b.state.players.get(a.sessionId);
    expect(seen).toMatchObject({ id: a.sessionId, x: 1, z: 2, yaw: 0.5, crouching: true, grounded: false, verticalVelocity: 5, aiming: true, equippedWeapon: 1 });

    a.send(MESSAGES.pose, { ...pose, x: 17, z: 2 });
    a.send(MESSAGES.pose, { ...pose, x: "bad" });
    await wait(200);
    expect(b.state.players.get(a.sessionId)!.x).toBeLessThan(5);

    await a.leave();
    await wait(200);
    expect(b.state.players.size).toBe(1);
    await b.leave();
  });

  it("validates and replicates class tool loadouts and checks tool ownership", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.joinOrCreate(GAME_ROOM);
    const confirmed: { classId: string; toolOptionIds: string[] }[] = [];
    const loadoutRejected: { reason: string }[] = [];
    const validated: { requestId: string; toolOptionId: string }[] = [];
    const actionRejected: { requestId: string; reason: string }[] = [];
    room.onMessage(MESSAGES.classLoadoutConfirmed, (message) => confirmed.push(message));
    room.onMessage(MESSAGES.classLoadoutRejected, (message) => loadoutRejected.push(message));
    room.onMessage(MESSAGES.classToolValidated, (message) => validated.push(message));
    room.onMessage(MESSAGES.classToolRejected, (message) => actionRejected.push(message));

    try {
      await wait(100);
      const player = room.state.players.get(room.sessionId)!;
      expect(player.classId).toBe("assault");
      expect([...player.toolOptionIds]).toEqual(["breach-kit"]);

      room.send(MESSAGES.setClassLoadout, {
        classId: "support",
        toolOptionIds: ["compact-artillery"],
      });
      await wait(150);
      expect(player.classId).toBe("support");
      expect([...player.toolOptionIds]).toEqual(["compact-artillery"]);
      expect(confirmed.at(-1)).toEqual({
        classId: "support",
        toolOptionIds: ["compact-artillery"],
      });

      room.send(MESSAGES.useClassTool, {
        requestId: "valid-tool-request",
        toolOptionId: "compact-artillery",
      });
      room.send(MESSAGES.useClassTool, {
        requestId: "wrong-class-tool",
        toolOptionId: "repair-tool",
      });
      room.send(MESSAGES.useClassTool, {
        requestId: "",
        toolOptionId: "",
      });
      await wait(150);
      expect(validated).toContainEqual({
        requestId: "valid-tool-request",
        toolOptionId: "compact-artillery",
      });
      expect(actionRejected).toContainEqual({
        requestId: "wrong-class-tool",
        reason: "TOOL_NOT_EQUIPPED",
      });
      expect(actionRejected).toContainEqual({
        requestId: "",
        reason: "INVALID_REQUEST",
      });

      room.send(MESSAGES.setClassLoadout, {
        classId: "engineer",
        toolOptionIds: ["compact-artillery"],
      });
      await wait(100);
      expect(loadoutRejected).toContainEqual({ reason: "INVALID_LOADOUT" });
      expect(player.classId).toBe("support");

      room.send(MESSAGES.lockClassLoadout, {});
      room.send(MESSAGES.setClassLoadout, {
        classId: "engineer",
        toolOptionIds: ["repair-tool"],
      });
      await wait(150);
      expect(loadoutRejected).toContainEqual({ reason: "LOADOUT_LOCKED" });
      expect(player.classId).toBe("support");
    } finally {
      await room.leave();
    }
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
    expect(hits[1]).toMatchObject({ killed: false, health: 0 });
    expect(deaths).toHaveLength(0);
    const downed = shooter.state.players.get(victim.sessionId)!;
    expect(downed).toMatchObject({ alive: true, downed: true, health: 0, deaths: 0 });
    expect(shooter.state.players.get(shooter.sessionId)!.kills).toBe(0);

    // A downed player cannot move or be targeted again.
    victim.send(MESSAGES.pose, { ...pose, x: -3, z: 5 });
    shooter.send(MESSAGES.shot, shot(1));
    await wait(300);
    expect(downed.x).toBe(-5);
    expect(hits).toHaveLength(2);

    // The downed player can request an early respawn after three seconds.
    await wait(3100);
    victim.send(MESSAGES.earlyRespawn, {});
    await wait(RESPAWN_DELAY_SECONDS * 1000 + 200);
    expect(deaths).toHaveLength(1);
    expect(respawns).toHaveLength(1);
    expect(downed).toMatchObject({ alive: true, downed: false, health: PLAYER_MAX_HEALTH, deaths: 1 });
    expect(SPAWN_POINTS.some((spawn) => spawn.x === downed.x && spawn.z === downed.z)).toBe(true);

    await shooter.leave();
    await victim.leave();
  }, 10_000);

  it("revives a downed player after three uninterrupted seconds within range", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const reviver = await client.create(GAME_ROOM);
    const victim = await client.joinById(reviver.roomId);
    const attacker = await client.joinById(reviver.roomId);
    const revived: { victim: string; reviver: string; health: number }[] = [];
    const reviveStatuses: { active: boolean; progressSeconds: number; reason?: string }[] = [];
    reviver.onMessage(MESSAGES.revived, (message) => revived.push(message));
    reviver.onMessage(MESSAGES.reviveStatus, (message) => reviveStatuses.push(message));
    try {
      reviver.send(MESSAGES.pose, { ...pose, x: -7.4, z: 5 });
      victim.send(MESSAGES.pose, { ...pose, x: -5, z: 5 });
      attacker.send(MESSAGES.pose, { ...pose, x: -10, z: 5 });
      await wait(250);
      const shot = (weapon: number, x = -7.4) => ({
        weapon,
        origin: { x, y: EYE_HEIGHT, z: 5 },
        direction: { x: 1, y: 0, z: 0 },
      });
      reviver.send(MESSAGES.shot, shot(0));
      await wait(200);
      reviver.send(MESSAGES.shot, shot(1));
      await wait(250);
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({
        alive: true, downed: true, health: 0,
      });

      reviver.send(MESSAGES.startRevive, { victimId: victim.sessionId });
      await wait(1000);
      expect(reviveStatuses.some((status) => status.active && status.progressSeconds > 0)).toBe(true);
      attacker.send(MESSAGES.shot, shot(0, -10));
      await wait(250);
      expect(reviver.state.players.get(reviver.sessionId)!.health).toBe(25);
      expect(reviveStatuses.at(-1)).toMatchObject({ active: false, reason: "damaged" });
      await wait(2100);
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({
        alive: true, downed: true, health: 0,
      });

      // The interrupted attempt can be restarted after the damage event.
      reviver.send(MESSAGES.startRevive, { victimId: victim.sessionId });
      await wait(3300);
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({
        alive: true, downed: false, health: 80, deaths: 0,
      });
      expect(revived).toContainEqual({
        victim: victim.sessionId, reviver: reviver.sessionId, health: 80,
      });
      expect(reviveStatuses.at(-1)).toMatchObject({ active: false, reason: "completed" });
    } finally {
      await reviver.leave();
      await victim.leave();
      await attacker.leave();
    }
  }, 12_000);

  it("cancels a revive when the reviver leaves the 2.5 m radius", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const reviver = await client.create(GAME_ROOM);
    const victim = await client.joinById(reviver.roomId);
    const reviveStatuses: { active: boolean; reason?: string }[] = [];
    reviver.onMessage(MESSAGES.reviveStatus, (message) => reviveStatuses.push(message));
    try {
      reviver.send(MESSAGES.pose, { ...pose, x: -7.4, z: 5 });
      victim.send(MESSAGES.pose, { ...pose, x: -5, z: 5 });
      await wait(250);
      const shot = (weapon: number) => ({
        weapon,
        origin: { x: -7.4, y: EYE_HEIGHT, z: 5 },
        direction: { x: 1, y: 0, z: 0 },
      });
      reviver.send(MESSAGES.shot, shot(0));
      await wait(200);
      reviver.send(MESSAGES.shot, shot(1));
      await wait(250);
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({
        alive: true, downed: true, health: 0,
      });

      reviver.send(MESSAGES.startRevive, { victimId: victim.sessionId });
      await wait(1000);
      reviver.send(MESSAGES.pose, { ...pose, x: -9.5, z: 5 });
      await wait(2200);
      expect(reviveStatuses.at(-1)).toMatchObject({ active: false, reason: "out-of-range" });
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({
        alive: true, downed: true, health: 0,
      });
    } finally {
      await reviver.leave();
      await victim.leave();
    }
  }, 8_000);

  it("blocks online shots through the intact test structure and chips the brick it hits", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const victim = await client.joinById(shooter.roomId);
    const hits: unknown[] = [];
    const effects: WeaponEffectMessage[] = [];
    const ownEffects: WeaponEffectMessage[] = [];
    const fractures: FractureMessage[] = [];
    shooter.onMessage(MESSAGES.hit, (message) => hits.push(message));
    shooter.onMessage(MESSAGES.weaponEffect, (message) => ownEffects.push(message));
    victim.onMessage(MESSAGES.weaponEffect, (message) => effects.push(message));
    victim.onMessage(MESSAGES.fracture, (message) => fractures.push(message));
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
      expect(victim.state.bricks.size).toBe(0);
      expect(effects[0].kind).toBe("firearm");
      if (effects[0].kind !== "firearm") throw new Error("Missing firearm effect");
      expect(effects[0].end.z).toBeCloseTo(2.55);
      victim.send(MESSAGES.pose, { ...pose, x: 8.5, z: 0 });
      await wait(200);
      shooter.send(MESSAGES.shot, { ...shot, weapon: 1 });
      await wait(200);
      expect(hits).toHaveLength(1);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(25);
      const brick = brickAt("test-wall-north", 8.5, EYE_HEIGHT);
      expect(brickValue(victim, brick.index)).toBe(brick.maxIntegrity - firearmBrickDamage(WEAPON_RULES[1].damage));
      expect(victim.state.bricks.size).toBe(1);
      expect(fractures).toHaveLength(1);
      expect(fractures[0].z).toBeCloseTo(1.2);
      expect(effects[1].kind).toBe("firearm");
      if (effects[1].kind !== "firearm") throw new Error("Missing firearm effect");
      expect(effects[1].end.z).toBeCloseTo(1.2);
      expect(ownEffects).toEqual([]);
    } finally {
      await shooter.leave();
      await victim.leave();
    }
  });

  it("blasts a breach that observers and late joiners see and shots pass through", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const victim = await client.joinById(shooter.roomId);
    const fractures: FractureMessage[] = [];
    victim.onMessage(MESSAGES.fracture, (message) => fractures.push(message));
    victim.onMessage(MESSAGES.explosion, () => {});
    const lateBricks = new Map<number, number>();
    const lateFractures: FractureMessage[] = [];
    const late = new NetworkClient(`http://localhost:${PORT}`, {
      onBricks: (updates) => {
        for (const { index, value } of updates) lateBricks.set(index, value);
      },
      onFracture: (impact) => lateFractures.push(impact),
    }, new NetSimulator({ latencyMs: 200, jitterMs: 0, loss: 0 }));
    try {
      shooter.send(MESSAGES.pose, { ...pose, x: 8.5, z: 3.7 });
      victim.send(MESSAGES.pose, { ...pose, x: 8.5, z: 0 });
      await wait(250);
      const shot = {
        weapon: 1, origin: { x: 8.5, y: EYE_HEIGHT, z: 3.7 }, direction: { x: 0, y: 0, z: -1 },
      };
      shooter.send(MESSAGES.explosive, {
        kind: "impactGrenade", origin: shot.origin, direction: shot.direction,
      });
      await wait(600);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(100);
      const hole = brickAt("test-wall-north", 8.5, EYE_HEIGHT);
      expect(brickValue(victim, hole.index)).toBe(BRICK_DESTROYED);
      const wall = ARENA_BRICKS.filter((brick) => brick.componentId === "test-wall-north");
      expect(wall.some((brick) => brickValue(victim, brick.index) > 0)).toBe(true);
      expect(fractures).toHaveLength(1);
      expect(fractures[0].strength).toBeGreaterThan(0);
      await late.connect();
      await wait(450);
      expect(lateBricks).toEqual(new Map([...shooter.state.bricks].map(([key, value]) => [Number(key), value])));
      expect(lateFractures).toEqual([]);
      shooter.send(MESSAGES.shot, shot);
      await wait(250);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(0);
    } finally {
      await late.disconnect();
      await shooter.leave();
      await victim.leave();
    }
  });

  it("synchronizes brick damage in both buildings for observers and late joiners", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const first = await client.create(GAME_ROOM);
    const second = await client.joinById(first.roomId);
    const explosions: { x: number; z: number }[] = [];
    first.onMessage(MESSAGES.explosion, (message) => explosions.push(message));
    second.onMessage(MESSAGES.explosion, () => {});
    const lateBricks = new Map<number, number>();
    const late = new NetworkClient(`http://localhost:${PORT}`, {
      onBricks: (updates) => {
        for (const { index, value } of updates) lateBricks.set(index, value);
      },
    });

    try {
      const locations = [
        { room: first, x: -10.7, z: -2.5, id: "building-left-wall-south-east" },
        { room: second, x: 14, z: -5.3, id: "building-right-wall-south-east" },
      ];
      const damaged = (room: typeof first, id: string) =>
        ARENA_BRICKS.filter((brick) => brick.componentId === id && brickValue(room, brick.index) < brick.maxIntegrity);
      for (const { room, x, z } of locations) room.send(MESSAGES.pose, { ...pose, x, z });
      await wait(250);
      for (const { room, x, z } of locations) {
        room.send(MESSAGES.shot, {
          weapon: 1, origin: { x, y: EYE_HEIGHT, z }, direction: { x: 0, y: 0, z: -1 },
        });
      }
      await wait(250);
      for (const { id } of locations) expect(damaged(first, id)).toHaveLength(1);
      for (const { room, x, z } of locations) {
        room.send(MESSAGES.explosive, {
          kind: "impactGrenade", origin: { x, y: EYE_HEIGHT, z }, direction: { x: 0, y: 0, z: -1 },
        });
      }
      await wait(700);
      expect(explosions).toHaveLength(2);
      for (const { id } of locations) {
        const destroyed = damaged(first, id).filter((brick) => brickValue(first, brick.index) === BRICK_DESTROYED);
        expect(destroyed.length, id).toBeGreaterThan(2);
        expect(damaged(second, id).map((brick) => brickValue(second, brick.index)))
          .toEqual(damaged(first, id).map((brick) => brickValue(first, brick.index)));
      }
      await late.connect();
      await wait(250);
      expect(lateBricks.size).toBe(first.state.bricks.size);
      for (const [key, value] of first.state.bricks) expect(lateBricks.get(Number(key))).toBe(value);
    } finally {
      await late.disconnect();
      await first.leave();
      await second.leave();
    }
  });

  it("collapses a building whose ground bricks are gone and replicates it to a late joiner", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    const lateBricks = new Map<number, number>();
    const late = new NetworkClient(`http://localhost:${PORT}`, {
      onBricks: (updates) => {
        for (const { index, value } of updates) lateBricks.set(index, value);
      },
    });
    room.onMessage(MESSAGES.fracture, () => {});
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing local room");
      const building = ARENA_BRICKS.filter((brick) => brick.componentId.startsWith("building-left"));
      const grounded = building.filter((brick) => brick.grounded);
      local.damageBricks(grounded.map((brick) => ({ index: brick.index, damage: 999 })), { x: -12, y: 1, z: -9 }, 7);
      await wait(150);
      const roof = building.filter((brick) => brick.componentId === "building-left-roof");
      expect(roof.every((brick) => brickValue(room, brick.index) === BRICK_DETACHED)).toBe(true);
      expect(roof.every((brick) => !local.boxes!.isBrickIntact(brick.index))).toBe(true);
      const otherRoof = ARENA_BRICKS.filter((brick) => brick.componentId === "building-right-roof");
      expect(otherRoof.every((brick) => room.state.bricks.get(String(brick.index)) === undefined)).toBe(true);
      await late.connect();
      await wait(250);
      expect(roof.every((brick) => lateBricks.get(brick.index) === BRICK_DETACHED)).toBe(true);
    } finally {
      await late.disconnect();
      await room.leave();
    }
  });

  it("applies one authoritative brick blast regardless of the number of nearby players", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const single = await client.create(GAME_ROOM);
    const multiple = await client.create(GAME_ROOM);
    const observer = await client.joinById(multiple.roomId);
    for (const room of [single, multiple, observer]) {
      room.onMessage(MESSAGES.explosion, () => {});
      room.onMessage(MESSAGES.fracture, () => {});
    }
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
      const state = (room: typeof single) => [...room.state.bricks].sort(([a], [b]) => Number(a) - Number(b));
      expect(brickValue(single, brickAt("test-wall-north", 8.5, EYE_HEIGHT).index)).toBe(BRICK_DESTROYED);
      expect(state(single).length).toBeGreaterThan(3);
      expect(state(multiple)).toEqual(state(single));
    } finally {
      await single.leave();
      await multiple.leave();
      await observer.leave();
    }
  });

  it("stops online AI projectiles at intact bricks and lets them through a breach", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    room.onMessage(MESSAGES.fracture, () => {});
    try {
      room.send(MESSAGES.pose, { ...pose, x: 8.5, z: 0 });
      await wait(200);
      const localRoom = matchMaker.getLocalRoomById(room.roomId);
      if (!(localRoom instanceof GameRoom) || !localRoom.boxes) throw new Error("Missing local room");
      const shoot = (id: string) => localRoom.sim.projectiles.push({
        id, shooter: "target", kind: "bullet", damage: 10, speed: 10, radius: 0.16, boxImpulse: 1.5, x: 8.5, y: 1.2, z: 3.7,
        dx: 0, dy: 0, dz: -1, remaining: 20,
      });
      shoot("blocked");
      await wait(600);
      expect(localRoom.sim.projectiles.find((projectile) => projectile.id === "blocked")).toBeUndefined();
      expect(room.state.players.get(room.sessionId).health).toBe(100);
      const breach = ARENA_BRICKS.filter((brick) => brick.componentId === "test-wall-north" &&
        Math.abs(brick.position[0] - 8.5) < 0.6 && brick.position[1] < 2);
      localRoom.damageBricks(breach.map((brick) => ({ index: brick.index, damage: 999 })), { x: 8.5, y: 1, z: 2 }, 3);
      shoot("clear");
      await wait(600);
      expect(room.state.players.get(room.sessionId).health).toBeLessThan(100);
    } finally {
      await room.leave();
    }
  });

  it("applies normal blast damage when a target's launcher round hits", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    const explosions: { x: number; z: number }[] = [];
    room.onMessage(MESSAGES.explosion, (position) => explosions.push(position));
    try {
      room.send(MESSAGES.pose, { ...pose, x: 0, z: 11 });
      await wait(200);
      const localRoom = matchMaker.getLocalRoomById(room.roomId);
      if (!(localRoom instanceof GameRoom)) throw new Error("Missing local room");
      localRoom.sim.projectiles.push({
        id: "target-launcher",
        shooter: "target-right",
        kind: "impactGrenade",
        x: 0, y: 1.2, z: 8.8,
        dx: 0, dy: 0, dz: 1,
        damage: 0, speed: 25, radius: 0.16, boxImpulse: 0, remaining: 5,
      });
      await wait(400);
      expect(explosions).toHaveLength(1);
      const health = room.state.players.get(room.sessionId)!.health;
      expect(health).toBeLessThan(PLAYER_MAX_HEALTH);
      expect(health).toBeGreaterThanOrEqual(90);
    } finally {
      await room.leave();
    }
  });

  it("allows each player to disable bot weapon damage without disabling explosions", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    const explosions: unknown[] = [];
    room.onMessage(MESSAGES.explosion, (position) => explosions.push(position));
    try {
      room.send(MESSAGES.botDifficulty, { percent: 0 });
      room.send(MESSAGES.pose, { ...pose, x: 0, z: 11 });
      await wait(200);
      const localRoom = matchMaker.getLocalRoomById(room.roomId);
      if (!(localRoom instanceof GameRoom)) throw new Error("Missing local room");
      localRoom.sim.projectiles.push({
        id: "target-launcher-zero",
        shooter: "target-right",
        kind: "impactGrenade",
        x: 0, y: 1.2, z: 8.8,
        dx: 0, dy: 0, dz: 1,
        damage: 0, speed: 25, radius: 0.16, boxImpulse: 0, remaining: 5,
      });
      await wait(400);
      expect(explosions).toHaveLength(1);
      expect(room.state.players.get(room.sessionId)!.health).toBe(PLAYER_MAX_HEALTH);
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
      expect(shooter.state.bricks.size).toBe(0);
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
        expect(second.state.bricks.size).toBe(0);
      } finally {
        await second.leave();
      }
    } finally {
      if (shooter.connection.isOpen) await shooter.leave();
    }
  });

  it("detonates an explosive barrel after two server-validated shots for every client", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const observer = await client.joinById(shooter.roomId);
    const hits: { id: string; health?: number }[] = [];
    const seen: { x: number; z: number; impulseMultiplier?: number }[] = [];
    shooter.onMessage(MESSAGES.boxHit, (hit) => hits.push(hit));
    observer.onMessage(MESSAGES.explosion, (explosion) => seen.push(explosion));
    try {
      const eye = { x: 7.5, y: EYE_HEIGHT, z: 9.4 };
      shooter.send(MESSAGES.pose, { ...pose, x: eye.x, z: eye.z });
      observer.send(MESSAGES.pose, { ...pose, x: -12, z: 11 });
      await wait(400);
      const shot = { weapon: 1, origin: eye, direction: { x: 0, y: 0.5 - EYE_HEIGHT, z: 13.5 - eye.z } };
      shooter.send(MESSAGES.shot, shot);
      await wait(300);
      expect(hits).toEqual([expect.objectContaining({ id: "barrel-explosive-1", health: 50 })]);
      expect(observer.state.boxes.get("barrel-explosive-1")!.active).toBe(true);
      shooter.send(MESSAGES.shot, shot);
      // The neighbouring barrels use staggered 0.5–1.5 s critical fuses.
      await wait(1_800);
      expect(hits[1]).toMatchObject({ id: "barrel-explosive-1", health: 0 });
      // The neighbouring explosive barrels are set off in a chain.
      expect(seen).toHaveLength(3);
      expect(seen.every((event) => event.impulseMultiplier === EXPLOSIVE_BARREL.blastImpulseMultiplier)).toBe(true);
      expect(seen[0].x).toBeCloseTo(7.5, 0);
      for (const id of ["barrel-explosive-1", "barrel-explosive-2", "barrel-explosive-3"]) {
        expect(observer.state.boxes.get(id)!.active).toBe(false);
      }
      expect(observer.state.boxes.get("barrel-wood-1")!.active).toBe(true);
    } finally {
      await observer.leave();
      await shooter.leave();
    }
  });

  it("syncs server-owned targets and lets players shoot them", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    const hits: { victim: string; damage: number; health: number; killed: boolean }[] = [];
    room.onMessage(MESSAGES.hit, (message) => hits.push(message));
    await wait(200);
    expect(room.state.targets.size).toBe(TARGET_DEFS.length);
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

  it("lets a different player move a sticky bomb but only its thrower can detonate it", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create(GAME_ROOM);
    const mover = await client.joinById(owner.roomId);
    const explosions: { x: number; y: number; z: number }[] = [];
    owner.onMessage(MESSAGES.explosion, (position) => explosions.push(position));
    try {
      owner.send(MESSAGES.pose, { ...pose, x: -10, z: 12 });
      mover.send(MESSAGES.pose, { ...pose, x: -9, z: 12 });
      await wait(250);
      owner.send(MESSAGES.explosive, {
        kind: "stickyBomb",
        origin: { x: -10, y: EYE_HEIGHT, z: 12 },
        direction: { x: 1, y: 0, z: 0 },
      });
      await wait(650);
      const localRoom = matchMaker.getLocalRoomById(owner.roomId);
      if (!(localRoom instanceof GameRoom) || !localRoom.boxes) throw new Error("Missing local room");
      const deployed = localRoom.boxes.explosiveSnapshots().find((bomb) => bomb.kind === "stickyBomb");
      if (!deployed) throw new Error("Sticky bomb was not created");
      mover.send(MESSAGES.pose, { ...pose, x: deployed.x - 0.5, y: 0, z: deployed.z });
      await wait(100);
      expect(owner.state.explosives.get(deployed.id)).toMatchObject({
        ownerId: owner.sessionId,
        lifecycle: "placed",
        placementMode: "surface-attached",
      });
      mover.send(MESSAGES.grabSticky, { stickyId: deployed.id });
      await wait(250);
      expect(owner.state.explosives.get(deployed.id)).toMatchObject({
        ownerId: owner.sessionId,
        holder: mover.sessionId,
        lifecycle: "held",
      });
      mover.send(MESSAGES.detonateSticky, {});
      await wait(150);
      expect(owner.state.explosives.has(deployed.id)).toBe(true);
      expect(explosions).toHaveLength(0);
      owner.send(MESSAGES.detonateSticky, {});
      await wait(250);
      expect(owner.state.explosives.has(deployed.id)).toBe(false);
      expect(explosions).toHaveLength(1);
    } finally {
      await owner.leave();
      await mover.leave();
    }
  });

  it("authoritatively deploys, moves, heals and removes a medical kit for both clients", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create(GAME_ROOM);
    const mover = await client.joinById(owner.roomId);
    const effectsA: unknown[] = [];
    const effectsB: unknown[] = [];
    const rejected: { reason: string }[] = [];
    const feedback: (MedicalKitFeedback | null)[] = [];
    const pickups: unknown[] = [];
    const ownerPickups: unknown[] = [];
    owner.onMessage(MESSAGES.medicalKitDepleted, (effect) => effectsA.push(effect));
    mover.onMessage(MESSAGES.medicalKitDepleted, (effect) => effectsB.push(effect));
    mover.onMessage(MESSAGES.classToolRejected, (result) => rejected.push(result));
    owner.onMessage(MESSAGES.classToolRejected, (result) => rejected.push(result));
    mover.onMessage(MESSAGES.medicalKitFeedback, (status) => feedback.push(status));
    mover.onMessage(MESSAGES.packPickupFeedback, (result) => pickups.push(result));
    owner.onMessage(MESSAGES.packPickupFeedback, (result) => ownerPickups.push(result));
    try {
      owner.send(MESSAGES.setClassLoadout, { classId: "medic", toolOptionIds: ["medical-kit"] });
      owner.send(MESSAGES.pose, { ...pose, x: -10, z: 12 });
      mover.send(MESSAGES.useClassTool, { requestId: "spoof", toolOptionId: "medical-kit" });
      await wait(200);
      expect(rejected).toContainEqual(expect.objectContaining({ reason: "TOOL_NOT_EQUIPPED" }));
      owner.send(MESSAGES.useClassTool, { requestId: "deploy", toolOptionId: "medical-kit" });
      await wait(300);
      const localRoom = matchMaker.getLocalRoomById(owner.roomId);
      if (!(localRoom instanceof GameRoom) || !localRoom.boxes) throw new Error("Missing local room");
      const kit = [...localRoom.state.medicalKits.values()][0];
      if (!kit) throw new Error("Medical kit was not deployed");
      expect(mover.state.medicalKits.get(kit.id)).toMatchObject({ ownerId: owner.sessionId, remaining: 1 });
      owner.send(MESSAGES.useClassTool, { requestId: "duplicate-kit", toolOptionId: "medical-kit" });
      await wait(100);
      expect(rejected).toContainEqual(expect.objectContaining({ reason: "KIT_ALREADY_DEPLOYED" }));
      expect(localRoom.state.medicalKits.size).toBe(1);
      const moverState = localRoom.state.players.get(mover.sessionId)!;
      Object.assign(moverState, { x: kit.x + 10, y: 0, z: kit.z });
      mover.send(MESSAGES.grabMedicalKit, { id: kit.id, requestId: "too-far" });
      await wait(100);
      expect(pickups).toEqual([{ requestId: "too-far", result: "out-of-range" }]);
      expect(owner.state.medicalKits.get(kit.id)?.holder).toBe("");
      Object.assign(moverState, { x: kit.x, y: Math.max(0, kit.y - EYE_HEIGHT), z: kit.z });
      mover.send(MESSAGES.grabMedicalKit, { id: kit.id, requestId: "grab-medic" });
      await wait(200);
      expect(pickups.at(-1)).toEqual({ requestId: "grab-medic", result: "picked-up" });
      expect(ownerPickups).toEqual([]);
      expect(owner.state.medicalKits.get(kit.id)).toMatchObject({ ownerId: owner.sessionId, holder: mover.sessionId });
      mover.send(MESSAGES.release, {});
      await wait(100);
      Object.assign(moverState, { x: kit.x, y: kit.y, z: kit.z, health: 99 });
      await wait(400);
      expect(mover.state.players.get(mover.sessionId)!.health).toBe(PLAYER_MAX_HEALTH);
      expect(owner.state.medicalKits.has(kit.id)).toBe(false);
      expect(mover.state.medicalKits.has(kit.id)).toBe(false);
      expect(effectsA).toHaveLength(1);
      expect(effectsB).toHaveLength(1);
      owner.send(MESSAGES.useClassTool, { requestId: "deploy-again", toolOptionId: "medical-kit" });
      await wait(150);
      const secondKit = [...localRoom.state.medicalKits.values()][0];
      if (!secondKit) throw new Error("Second medical kit was not deployed");
      expect(secondKit.id).not.toBe(kit.id);
      moverState.health = PLAYER_MAX_HEALTH - 2;
      // Follow the thrown kit so this checks fresh-kit accounting, not projectile drift.
      await vi.waitFor(() => {
        Object.assign(moverState, { x: secondKit.x, y: secondKit.y, z: secondKit.z });
        expect(mover.state.players.get(mover.sessionId)!.health).toBe(PLAYER_MAX_HEALTH);
        expect(owner.state.medicalKits.has(secondKit.id)).toBe(false);
      }, { timeout: 3000, interval: 25 });
      expect(feedback).toContainEqual(expect.objectContaining({ state: "healing" }));
      expect(feedback).toContainEqual(expect.objectContaining({ state: "full" }));
    } finally {
      await owner.leave();
      await mover.leave();
    }
  });

  it.each(["standard", "upgraded"] as const)("atomically resupplies from a %s ammunition crate and replicates portability and depletion", async (variant) => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create(GAME_ROOM);
    const mover = await client.joinById(owner.roomId);
    const third = await client.joinById(owner.roomId);
    const suppliesA: AmmoSupplyMessage[] = [], suppliesB: AmmoSupplyMessage[] = [], suppliesC: AmmoSupplyMessage[] = [];
    const burstsA: unknown[] = [], burstsB: unknown[] = [];
    const pickups: unknown[] = [];
    const rejections: { reason: string }[] = [];
    for (const room of [owner, mover, third]) room.onMessage("*", () => {});
    owner.onMessage(MESSAGES.ammoSupply, (message) => suppliesA.push(message));
    mover.onMessage(MESSAGES.ammoSupply, (message) => suppliesB.push(message));
    mover.onMessage(MESSAGES.packPickupFeedback, (message) => pickups.push(message));
    third.onMessage(MESSAGES.ammoSupply, (message) => suppliesC.push(message));
    owner.onMessage(MESSAGES.ammoCrateDepleted, (effect) => burstsA.push(effect));
    mover.onMessage(MESSAGES.ammoCrateDepleted, (effect) => burstsB.push(effect));
    owner.onMessage(MESSAGES.classToolRejected, (message) => rejections.push(message));
    mover.onMessage(MESSAGES.classToolRejected, (message) => rejections.push(message));
    const toolOptionId = variant === "standard" ? "ammo-supply-kit" : "ammo-supply-kit-upgraded";
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing local room");
      for (const room of [owner, mover, third]) room.send(MESSAGES.pose, { ...pose, x: -10, z: 12 });
      owner.send(MESSAGES.setClassLoadout, { classId: "support", toolOptionIds: [toolOptionId] });
      mover.send(MESSAGES.useClassTool, { requestId: "spoof-ammo", toolOptionId });
      await wait(100);
      owner.send(MESSAGES.useClassTool, { requestId: "ammo-deploy", toolOptionId });
      await wait(150);
      const crate = [...local.state.ammoCrates.values()][0];
      if (!crate) throw new Error("Crate not deployed");
      // Park the thrown pack in clear space while testing request/stock semantics.
      const parkCrate = () => {
        let parked = false;
        local.boxes!.sandbox.world.bodies.forEach((body) => {
          const point = body.translation();
          if (Math.hypot(point.x - crate.x, point.y - crate.y, point.z - crate.z) > 0.001) return;
          body.setGravityScale(0, true);
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          body.setTranslation({ x: -10, y: 0.2, z: 10 }, true);
          parked = true;
        });
        expect(parked).toBe(true);
      };
      parkCrate();
      await wait(100);
      const nearby = (room: typeof owner) => Object.assign(local.state.players.get(room.sessionId)!, { x: -9.3, y: 0, z: 10 });
      nearby(owner); nearby(mover); nearby(third);
      expect(mover.state.ammoCrates.get(crate.id)).toMatchObject({ capacity: AMMO_CRATE.charges[variant], ownerId: owner.sessionId });
      expect(rejections).toContainEqual(expect.objectContaining({ reason: "TOOL_NOT_EQUIPPED" }));
      owner.send(MESSAGES.useClassTool, { requestId: "duplicate-ammo", toolOptionId });
      third.send(MESSAGES.useAmmoCrate, { id: crate.id, reserves: [999], stickyAmmo: 999 });
      mover.send(MESSAGES.useAmmoCrate, { id: null });
      await wait(100);
      expect(rejections).toContainEqual(expect.objectContaining({ reason: "KIT_ALREADY_DEPLOYED" }));
      expect(suppliesC.at(-1)?.result).toBe("full");
      expect(suppliesB.at(-1)?.result).toBe("invalid-request");
      expect(local.state.ammoCrates.get(crate.id)?.remaining).toBe(AMMO_CRATE.charges[variant]);
      mover.send(MESSAGES.grabAmmoCrate, { id: "missing", requestId: "missing-crate" });
      mover.send(MESSAGES.grabAmmoCrate, { id: crate.id, requestId: "grab-ammo" });
      await wait(100);
      expect(pickups).toEqual([{ requestId: "missing-crate", result: "unavailable" }, { requestId: "grab-ammo", result: "picked-up" }]);
      expect(owner.state.ammoCrates.get(crate.id)).toMatchObject({ ownerId: owner.sessionId, holder: mover.sessionId });
      mover.send(MESSAGES.useAmmoCrate, { id: crate.id });
      await wait(60);
      expect(suppliesB.at(-1)?.result).toBe("unavailable");
      mover.send(MESSAGES.release, {});
      await wait(100);
      parkCrate();
      // Spend and reload firearms through the real authority path.
      for (const room of [owner, mover]) {
        const player = local.state.players.get(room.sessionId)!;
        room.send(MESSAGES.shot, { weapon: 0, origin: { x: player.x, y: EYE_HEIGHT, z: player.z }, direction: { x: 0, y: 1, z: 0 } });
        room.send(MESSAGES.reloadWeapon, { weapon: 0 });
        if (variant === "upgraded" && room === owner) {
          room.send(MESSAGES.selectWeapon, { weapon: -1 });
        } else {
          room.send(MESSAGES.explosive, { kind: "stickyBomb", origin: { x: player.x, y: EYE_HEIGHT, z: player.z }, direction: { x: 0, y: 1, z: 0 } });
        }
      }
      await wait(WEAPON_CATALOGUE[0].reloadTime * 1000 + 150);
      if (variant === "upgraded") {
        owner.send(MESSAGES.useAmmoCrate, { id: crate.id });
        await wait(100);
        expect(suppliesA.at(-1)?.result).toBe("full");
        expect(local.state.ammoCrates.get(crate.id)?.remaining).toBe(AMMO_CRATE.charges.upgraded);
        owner.send(MESSAGES.selectWeapon, { weapon: 0 });
        await wait(WEAPON_CATALOGUE[0].reloadTime * 1000 + 150);
      }
      Object.assign(local.state.players.get(third.sessionId)!, { x: 10 });
      third.send(MESSAGES.useAmmoCrate, { id: crate.id });
      await wait(70);
      expect(suppliesC.at(-1)?.result).toBe("out-of-range");
      nearby(owner); nearby(mover);
      owner.send(MESSAGES.useAmmoCrate, { id: crate.id });
      owner.send(MESSAGES.useAmmoCrate, { id: crate.id });
      mover.send(MESSAGES.useAmmoCrate, { id: crate.id });
      await wait(150);
      const successes = [...suppliesA, ...suppliesB].filter((message) => message.result === "resupplied");
      expect(successes, JSON.stringify({ suppliesA, suppliesB, x: crate.x, y: crate.y, z: crate.z }))
        .toHaveLength(variant === "standard" ? 1 : 2);
      for (const success of successes) {
        expect(success.reserves).toEqual(WEAPON_CATALOGUE.map((weapon) => weapon.reserve));
        expect(success.stickyAmmo).toBe(STICKY_BOMB_CAPACITY);
      }
      if (variant === "upgraded") {
        expect(suppliesA.some((message) => message.result === "already-served")).toBe(true);
        expect(mover.state.ammoCrates.get(crate.id)?.remaining).toBe(1);
        expect(mover.state.ammoCrates.get(crate.id)?.supplyFraction).toBeCloseTo(1 / AMMO_CRATE.charges.upgraded);
        nearby(third);
        third.send(MESSAGES.explosive, { kind: "stickyBomb", origin: { x: -9.3, y: EYE_HEIGHT, z: 10 }, direction: { x: 0, y: 1, z: 0 } });
        third.send(MESSAGES.useAmmoCrate, { id: crate.id });
        await wait(150);
        expect(suppliesC.at(-1)?.result).toBe("resupplied");
      }
      expect(owner.state.ammoCrates.has(crate.id)).toBe(false);
      expect(mover.state.ammoCrates.has(crate.id)).toBe(false);
      expect(burstsA).toHaveLength(1);
      expect(burstsB).toHaveLength(1);
      owner.send(MESSAGES.useClassTool, { requestId: "fresh-ammo", toolOptionId });
      await wait(100);
      expect(mover.state.ammoCrates.size).toBe(1);
      await owner.leave();
      await wait(100);
      expect(mover.state.ammoCrates.size).toBe(0);
    } finally {
      if (owner.connection.isOpen) await owner.leave();
      await mover.leave();
      await third.leave();
    }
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

  it("limits sticky bombs to five, refills on reload without clearing them, then detonates the batch", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const player = await client.create(GAME_ROOM);
    const ammo: number[] = [];
    const rejected: string[] = [];
    const explosions: { x: number; y: number; z: number }[] = [];
    player.onMessage(MESSAGES.stickyAmmo, (message: { ammo: number }) => ammo.push(message.ammo));
    player.onMessage(MESSAGES.explosiveRejected, (message: string) => rejected.push(message));
    player.onMessage(MESSAGES.explosion, (message) => explosions.push(message));
    try {
      player.send(MESSAGES.pose, { ...pose, x: 8.5, z: 3.7 });
      await wait(250);
      const bomb = {
        kind: "stickyBomb",
        origin: { x: 8.5, y: EYE_HEIGHT, z: 3.7 },
        direction: { x: 0, y: 0, z: -1 },
      };
      for (let i = 0; i < 5; i += 1) {
        player.send(MESSAGES.explosive, bomb);
        await wait(300);
      }
      await wait(250);
      expect(ammo.at(-1)).toBe(0);
      expect(player.state.explosives.size).toBe(5);
      player.send(MESSAGES.explosive, bomb);
      await wait(150);
      expect(rejected).toContain("NO STICKY BOMBS — RELOAD");

      await wait(1_200);
      player.send(MESSAGES.reloadSticky, {});
      await wait(150);
      expect(ammo.at(-1)).toBe(5);
      expect(player.state.explosives.size).toBe(5);

      player.send(MESSAGES.detonateSticky, {});
      await wait(350);
      expect(explosions).toHaveLength(5);
      expect(player.state.explosives.size).toBe(0);
    } finally {
      await player.leave();
    }
  }, 10_000);
});
