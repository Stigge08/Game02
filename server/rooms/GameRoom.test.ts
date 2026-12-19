import { CONTRIBUTION_WEIGHTS } from "../application/contributionScore.js";
// @vitest-environment node
import { Client } from "@colyseus/sdk";
import { readFileSync } from "node:fs";
import { matchMaker } from "colyseus";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  ARENA_LIMITS,
  CROUCH_EYE_HEIGHT,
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
import { WEAPON_RULES, type ExplosionMessage, type FractureMessage, type WeaponEffectMessage } from "../../shared/protocol.js";
import { ARENA_BRICKS, BRICK_DESTROYED, BRICK_DETACHED, MAX_FRACTURE_PIECES, firearmBrickDamage, structuralBlastDamage } from "../../shared/fracture.js";
import { TARGET_DEFS, TARGET_RULES } from "../../shared/targets.js";
import { EXPLOSIVE_BARREL } from "../../shared/barrels.js";
import { EXPLOSIVE_RULES, GRENADE_CAPACITY, PROXIMITY_BOMB, STRUCTURAL_BLAST_MULTIPLIERS } from "../../shared/explosives.js";
import { MEDICAL_KIT, type MedicalKitFeedback } from "../../shared/medicalKit.js";
import { AMMO_CRATE, STICKY_BOMB_CAPACITY, SUPPLY_STATION_SIZE, stationSupplyPoint, type AmmoSupplyMessage } from "../../shared/ammoCrate.js";
import { GRENADE_LAUNCHER, GRENADE_LAUNCHER_INDEX, PERSONAL_WEAPONS, WEAPON_CATALOGUE } from "../../shared/weapons.js";
import { RANGE_RESUPPLY_STATIONS } from "../../shared/arena.js";
import { SESSION_MESSAGES, type InventorySnapshot, type SessionSnapshot } from "../../shared/session.js";
import { PUNCH } from "../../shared/melee.js";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../../shared/playSession.js";
import { BASE_AMMO_STATIONS, BASE_BARRELS, BASE_BRICKS, BASE_BRICK_IDS, BASE_CENTERS, BASE_DRAW, BASE_STATIONS, baseStandingPercent } from "../../shared/baseDestruction.js";
import { CHECKPOINT_BRICKS, CHECKPOINT_POINT, CHECKPOINT_RESUPPLY_STATIONS, CHECKPOINT_RULES, type CheckpointResult } from "../../shared/checkpoint.js";
import type { GameState } from "../../shared/gameState.js";
import { SparringBrain, SPARRING_BRAIN_TUNING as BOT } from "./sparringBrain.js";
import { REPAIR_TOOL, type RepairStatus } from "../../shared/repairTool.js";
import type { BinocularSpot } from "../../shared/binoculars.js";
import { FIELD_TOOLS } from "../../shared/fieldTools.js";
import { ARTILLERY, type ArtilleryFeedback } from "../../shared/artillery.js";
import { SENTRY, type SentryFeedback } from "../../shared/sentry.js";
import { canEarlyRespawnPlayer, downPlayerState, REVIVE_DURATION_SECONDS, REVIVE_HEALTH } from "../application/playerLifecycle.js";
import { getDefaultSoldierLoadout } from "../../shared/soldierLoadouts.js";
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { FractureDebris } from "../../src/game/fractureDebris.js";
import { PhysicsSandbox } from "../../src/game/physicsSandbox.js";
import { runtimeMapGroundColliders } from "../../shared/runtimeMapGround.js";
import { FracturePieceRenderer } from "../../src/adapters/rendering/three/fractureRenderer.js";
import { RuntimeMapFractureClient } from "../../src/game/runtimeMapFractureClient.js";
import { buildRuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import type { ClassLoadoutConfirmedMessage, HqLadderIntent, HqLadderPose } from "../../shared/protocol.js";
import { BASE_DESTRUCTION_LADDERS } from "../../shared/baseHqLadders.js";
import { FIELD_LADDER_ASSET_ID } from "../../shared/mapLadders.js";
import { createEmptyMap, parseCustomMap } from "../../src/presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "../../src/adapters/runtimeMapConversion.js";

let PORT = 0;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

function brickAt(componentId: string, x: number, y: number) {
  const brick = ARENA_BRICKS.find((candidate) => candidate.componentId === componentId &&
    Math.abs(candidate.position[0] - x) <= candidate.size[0] / 2 + 1e-6 &&
    Math.abs(candidate.position[1] - y) <= candidate.size[1] / 2 + 1e-6);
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
    GameRoom.seedTraining = false;
    vi.stubEnv("GAME02_DEVELOPMENT_SCENARIOS", "1");
    await server.listen(0);
    const address = server.transport.server?.address();
    if (!address || typeof address === "string") throw new Error("Missing test server address");
    PORT = address.port;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await server.gracefullyShutdown(false);
  });

  it.each([
    [BASE_DESTRUCTION_ROOM, MESSAGES.startBaseDestruction],
    [CHECKPOINT_ROOM, MESSAGES.startCheckpoint],
  ] as const)("fills %s with bots, replaces one on join, and transfers the host on final leave", async (mode, start) => {
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(mode);
    host.onMessage("*", () => {});
    try {
      await expect.poll(() => host.state.players.size).toBe(4);
      const current = () => [...host.state.players.values()];
      expect(current().filter((actor) => actor.bot).map((actor) => actor.team)).toEqual([1, 2, 2]);
      const redBots = current().filter((actor) => actor.bot && actor.team === 2).map((actor) => actor.id);
      const guest = await client.joinOrCreate<GameState>(mode);
      guest.onMessage("*", () => {});
      try {
        expect(guest.roomId).toBe(host.roomId);
        await expect.poll(() => host.state.players.get(guest.sessionId)?.team).toBe(2);
        expect(current()).toHaveLength(4);
        expect(current().filter((actor) => actor.bot && actor.team === 2)).toHaveLength(1);
        expect(redBots.filter((id) => !host.state.players.has(id))).toHaveLength(1);
        expect(host.state.players.get(guest.sessionId)).toMatchObject({ bot: false, alive: true, deaths: 0 });
        expect(current().every((actor) => actor.kills === 0)).toBe(true);
        guest.send(start, {});
        await wait(100);
        expect(host.state.round.active).toBe(false);
        await host.leave();
        await expect.poll(() => guest.state.round.host).toBe(guest.sessionId);
        await expect.poll(() => [...guest.state.players.values()].filter((actor) => actor.bot).length).toBe(3);
        guest.send(start, {});
        await expect.poll(() => guest.state.round.active).toBe(true);
      } finally { await guest.leave(); }
    } finally { if (host.connection.isOpen) await host.leave(); }
  });

  it("counts all six buildings toward 75% loss and restores the arena, including neutral cover and barrels, on restart", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(BASE_DESTRUCTION_ROOM);
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative base room");
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => host.state.round.active).toBe(true);
      local.setSimulationInterval();
      const barrel = BASE_BARRELS[0];
      const barrelIndex = local.boxes.indexOf(barrel.id);
      local.boxes.sandbox.bodies[barrelIndex].setTranslation({ x: 0, y: 1, z: 0 }, true);
      local.boxes.sandbox.setBoxEnabled(barrelIndex, false);
      const blue = [...BASE_BRICK_IDS[1]].sort((a, b) => BASE_BRICKS[b].position[1] - BASE_BRICKS[a].position[1]);
      const outpost = blue.filter((index) => BASE_BRICKS[index].componentId.startsWith("base-1-outpost-"));
      const surviving = blue.filter((index) => !BASE_BRICKS[index].componentId.startsWith("base-1-outpost-"));
      const neutral = BASE_BRICKS.find(({ componentId }) => componentId.startsWith("base-cover-"))!;
      const damage = (index: number) => ({ index, damage: BASE_BRICKS[index].maxIntegrity });
      const standingPercent = () => baseStandingPercent(host.state.round.blueBase, blue.length);
      await expect.poll(standingPercent).toBe(100);
      local.damageBricks([damage(neutral.index)], { x: 0, y: 1, z: 0 }, 3);
      expect(local.boxes.isBrickIntact(neutral.index)).toBe(false);
      expect(local.state.round.blueBase).toBe(blue.length);
      local.damageBricks(outpost.map(damage), BASE_CENTERS[1], 3);
      await expect.poll(() => host.state.round.blueBase).toBe(surviving.length);
      expect(surviving.every((index) => local.boxes!.isBrickIntact(index))).toBe(true);

      const [x, y, z] = BASE_BRICKS[surviving[0]].position;
      const flankImpact = { x, y, z };
      const aboveThreshold = surviving.length - Math.floor(blue.length / 4) - 1;
      local.damageBricks(surviving.slice(0, aboveThreshold).map(damage), flankImpact, 3);
      await expect.poll(() => host.state.round.blueBase).toBe(surviving.length - aboveThreshold);
      local.damageBricks([damage(surviving[aboveThreshold])], flankImpact, 3);
      await expect.poll(() => host.state.round.blueBase).toBe(0);
      expect(local.state.round.redBase).toBe(BASE_BRICK_IDS[2].length);
      expect(blue.every((index) => !local.boxes!.isBrickIntact(index))).toBe(true);
      expect(BASE_BRICK_IDS[2].every((index) => local.boxes!.isBrickIntact(index))).toBe(true);
      const bluePanes = BASE_BRICKS.filter(({ kind, componentId }) => kind === "pane" && componentId.startsWith("base-1-"));
      expect(bluePanes.every(({ index }) => local.bricks.value(index) === BRICK_DESTROYED)).toBe(true);
      expect(local.bricks.value(surviving.at(-1)!)).toBe(BRICK_DETACHED);
      local["evaluateBaseRound"]();
      expect(local.state.round.winner).toBe(0);

      const roster = await Promise.all([0, 1, 2].map(() => client.joinById<GameState>(host.roomId)));
      for (const room of roster) room.onMessage("*", () => {});
      try {
        const blueGuest = roster.map((room) => local.state.players.get(room.sessionId)!).find((actor) => actor.team === 1)!;
        expect(blueGuest).toMatchObject({ alive: false, health: 0 });
        local["respawn"](blueGuest.id);
        expect(blueGuest.alive).toBe(false);
        const survivor = local.state.players.get(host.sessionId)!;
        local["damagePlayer"](survivor, 10, "", undefined, {
          shooterId: "test-soldier", point: { x: survivor.x, y: survivor.y + EYE_HEIGHT, z: survivor.z + 0.35 },
          direction: { x: 0, y: 0, z: -1 },
        });
        expect(survivor.helmetEquipped).toBe(false);
        Object.assign(survivor, { downed: true, health: 0, bleedoutRemaining: 10 });
        host.send(MESSAGES.earlyRespawn, {});
        await wait(75);
        expect(survivor.downed).toBe(true);
        local["evaluateBaseRound"]();
        await expect.poll(() => host.state.round.winner).toBe(2);
        host.send(MESSAGES.restartBaseDestruction, {});
        await expect.poll(() => host.state.round.number).toBe(2);
        expect(local.state.round).toMatchObject({ active: false, blueBase: blue.length, winner: 0 });
        expect(local.state.bricks.size).toBe(0);
        expect(blue.every((index) => local.boxes!.isBrickIntact(index))).toBe(true);
        expect(bluePanes.every(({ index }) => local.boxes!.isBrickIntact(index))).toBe(true);
        expect(local.boxes!.isBrickIntact(neutral.index)).toBe(true);
        expect(local.boxes!.sandbox.bodies[barrelIndex].isEnabled()).toBe(true);
        expect(local.boxes!.sandbox.bodies[barrelIndex].translation()).toMatchObject({
          x: expect.closeTo(barrel.position.x), z: expect.closeTo(barrel.position.z),
        });
        expect(blueGuest.alive).toBe(true);
        expect([...local.state.players.values()].every((actor) => actor.helmetEquipped)).toBe(true);
        host.send(MESSAGES.startBaseDestruction, {});
        await expect.poll(() => host.state.round.active).toBe(true);
        expect(host.state.round).toMatchObject({ number: 2, winner: 0 });
      } finally { for (const room of roster) await room.leave(); }
    } finally { await host.leave(); }
  });

  it.each([
    ...BASE_DESTRUCTION_LADDERS.map((ladder) => ({ id: ladder.id, official: ladder, canopy: false })),
    { id: "offset imported Field Ladder", official: undefined, canopy: false },
    { id: "Base03 imported canopy Field Ladder", official: undefined, canopy: true },
  ])("sweeps the $id ladder from the accepted pose and releases on request or lost support", async ({ official, canopy }) => {
    const makeImportedMap = () => {
      const map = createEmptyMap(canopy ? "Base03 canopy" : "Offset Field Ladder");
      const yaw = canopy ? Math.PI / 2 : Math.PI / 4;
      const x = canopy ? 16 : 42, z = canopy ? 16 : -42;
      const edgeOffset = 1.7 + 0.16;
      map.bounds = { ...map.bounds, mode: "manual", minX: x - 8, maxX: x + 8, minZ: z - 8, maxZ: z + 8 };
      map.objects.push(
        { id: "spawn", kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment: canopy ? "team-1" : "inherit" },
          position: [x + 3, 0, z + 3], rotation: [0, 0, 0], scale: [1, 1, 1] },
        { id: "platform", kind: "asset", assetId: canopy ? "field-outpost" : "test-collapse-structure", teamOwner: canopy ? 1 : undefined,
          position: [x, 0, z], rotation: [0, canopy ? 0 : yaw, 0], scale: [1, 1, 1] },
        { id: "ladder", kind: "asset", assetId: FIELD_LADDER_ASSET_ID,
          position: canopy ? [18.5, 0, 16.5] : [x + edgeOffset * Math.sin(yaw), 0, z + edgeOffset * Math.cos(yaw)],
          rotation: [0, yaw, 0], scale: [1, canopy ? 1 : 3.225 / 2.5, 1] },
      );
      if (canopy) {
        map.objects.push(
          { id: "red-spawn", kind: "marker", markerType: "spawn-point", markerConfig: { kind: "spawn-point", assignment: "team-2" },
            position: [14, 0, 10], rotation: [0, 0, 0], scale: [1, 1, 1] },
          { id: "red-outpost", kind: "asset", assetId: "field-outpost", teamOwner: 2,
            position: [14, 0, 10], rotation: [0, 0, 0], scale: [1, 1, 1] },
        );
      }
      return convertCustomMapToRuntime(parseCustomMap(map), canopy ? "base-destruction" : "training-range");
    };
    const runtimeMap = official ? undefined : makeImportedMap();
    const importedWorld = runtimeMap ? buildRuntimeMapWorld(runtimeMap) : undefined;
    const ladder = official ?? importedWorld?.ladders[0];
    if (!ladder) throw new Error("Missing test ladder");
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(
      official || canopy ? BASE_DESTRUCTION_ROOM : GAME_ROOM, runtimeMap ? { runtimeMap } : {},
    );
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative base room");
      if (official || canopy) {
        host.send(MESSAGES.startBaseDestruction, {});
        await expect.poll(() => host.state.round.active).toBe(true);
      }
      local.setSimulationInterval();
      const player = local.state.players.get(host.sessionId)!;
      const { mount, exit, outward } = ladder;
      const yaw = Math.atan2(-outward.x, outward.z);
      const trigger = { x: mount.x + outward.x * 0.15, y: mount.y + 0.02, z: mount.z + outward.z * 0.15 };
      Object.assign(player, trigger);
      const updates: HqLadderPose[] = [];
      host.onMessage(MESSAGES.hqLadderPose, (update: HqLadderPose) => updates.push(update));
      const send = (intent: HqLadderIntent, heading = yaw, position = trigger) => {
        const previousAt = Date.now() - 50;
        local["lastPoseAt"].set(player.id, previousAt);
        host.send(MESSAGES.pose, { ...position, yaw: heading, pitch: 0, hqLadder: intent });
        return previousAt;
      };
      const step = async (intent: HqLadderIntent) => {
        const index = updates.length;
        send(intent, yaw, { x: trigger.x + 3, y: 8, z: trigger.z + 5 });
        await expect.poll(() => updates.length, { interval: 1 }).toBe(index + 1);
        return updates[index];
      };
      const ignored = send("up", yaw + Math.PI);
      await expect.poll(() => local["lastPoseAt"].get(player.id)).toBeGreaterThan(ignored);
      expect(local["hqClimbers"].has(player.id)).toBe(false);
      Object.assign(player, { ...trigger, z: trigger.z + 1 });
      const distant = send("up", yaw, { ...trigger, z: trigger.z + 1 });
      await expect.poll(() => local["lastPoseAt"].get(player.id)).toBeGreaterThan(distant);
      expect(local["hqClimbers"].has(player.id)).toBe(false);
      expect(updates).toHaveLength(0);

      Object.assign(player, trigger);
      const mounted = await step("up");
      expect(mounted).toMatchObject({ mounted: true, x: expect.closeTo(mount.x, 1), y: expect.closeTo(trigger.y, 1) });
      let climbed = mounted;
      for (let i = 0; climbed.mounted && i < 80; i++) climbed = await step("up");
      expect(climbed).toMatchObject({
        mounted: false, x: expect.closeTo(exit.x, 1), y: expect.closeTo(exit.y, 1), z: expect.closeTo(exit.z, 1),
      });
      let descended = await step("down");
      expect(descended.mounted).toBe(true);
      for (let i = 0; descended.mounted && i < 80; i++) descended = await step("down");
      expect(descended).toMatchObject({ mounted: false, x: expect.closeTo(mount.x, 1), y: expect.closeTo(mount.y, 1) });

      expect((await step("up")).mounted).toBe(true);
      const lifted = await step("up");
      expect(lifted.y).toBeGreaterThan(0.1);
      const held = await step("hold");
      expect(held).toMatchObject({
        x: expect.closeTo(lifted.x, 4), y: expect.closeTo(lifted.y, 4), z: expect.closeTo(lifted.z, 4), mounted: true,
      });
      expect(await step("release")).toEqual({ ...held, mounted: false });
      Object.assign(player, trigger);
      const remounted = await step("up");
      expect(remounted.mounted).toBe(true);
      const index = importedWorld ? ladder.landingSupports?.at(-1) : ladder.supports[0];
      if (index === undefined) throw new Error("Missing test ladder support");
      const worldBricks = importedWorld?.bricks ?? BASE_BRICKS;
      local.damageBricks([{ index, damage: worldBricks[index].maxIntegrity }], trigger, 0);
      await expect.poll(() => updates.at(-1)).toEqual({ ...remounted, mounted: false });
      expect(local["hqClimbers"].has(player.id)).toBe(false);
      Object.assign(player, trigger);
      if (importedWorld) {
        let atTop = await step("up");
        for (let i = 0; i < 80; i++) atTop = await step("up");
        expect(atTop).toMatchObject({
          mounted: true, x: expect.closeTo(mount.x, 2), z: expect.closeTo(mount.z, 2), y: expect.closeTo(exit.y, 1),
        });
        let backDown = await step("down");
        for (let i = 0; backDown.mounted && i < 80; i++) backDown = await step("down");
        expect(backDown).toMatchObject({ mounted: false, y: expect.closeTo(mount.y, 1) });
      } else {
        const damaged = send("up");
        await expect.poll(() => local["lastPoseAt"].get(player.id)).toBeGreaterThan(damaged);
        expect(local["hqClimbers"].has(player.id)).toBe(false);
      }
    } finally { await host.leave(); }
  }, 10000);

  it("only lets teammates use standing Base Destruction depots", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(BASE_DESTRUCTION_ROOM);
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative base room");
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => host.state.round.active).toBe(true);
      local.setSimulationInterval();
      const player = local.state.players.get(host.sessionId)!;
      const friendlyHealth = BASE_STATIONS.find(({ team, kind }) => team === player.team && kind === "health")!;
      const enemyHealth = BASE_STATIONS.find(({ team, kind }) => team !== player.team && kind === "health")!;
      const place = (station: typeof friendlyHealth) =>
        Object.assign(player, { x: station.x, y: 0, z: station.z - Math.sign(station.z) * 1.2 });
      player.health = 60;
      place(enemyHealth);
      local["tickBoxes"](0.75);
      expect(player.health).toBe(60);
      place(friendlyHealth);
      local["tickBoxes"](0.5);
      expect(player.health).toBe(60);
      local["tickBoxes"](0.25);
      expect(player.health).toBe(60 + MEDICAL_KIT.healingPerSecond * 0.25);
      local.damageBricks(friendlyHealth.roof.map((index) => ({ index, damage: BASE_BRICKS[index].maxIntegrity })), player, 3);
      local["tickBoxes"](0.25);
      expect(player.health).toBe(60 + MEDICAL_KIT.healingPerSecond * 0.25);

      const weapon = local["firearmAmmo"].get(player.id)!.getAll()[0];
      weapon.reserveAmmo = 0;
      for (const [index, station] of BASE_AMMO_STATIONS.entries()) {
        place(station);
        if (station.id.endsWith("-hq-supply")) {
          if (station.team === player.team) {
            local["tickBoxes"](AMMO_CRATE.chargeSeconds);
            expect(weapon.reserveAmmo).toBe(0);
            Object.assign(player, { x: station.x + 1.92, z: station.z });
            local["tickBoxes"](AMMO_CRATE.chargeSeconds);
            expect(weapon.reserveAmmo).toBe(0);
          }
          Object.assign(player, { x: station.x, z: station.z + Math.sign(station.z) * 1.2 });
        }
        local["tickBoxes"](AMMO_CRATE.chargeSeconds);
        if (station.team !== player.team) {
          expect(weapon.reserveAmmo).toBe(0);
          continue;
        }
        expect(weapon.reserveAmmo).toBeGreaterThan(0);
        weapon.reserveAmmo = 0;
        local.damageBricks(station.roof.map((index) => ({ index, damage: BASE_BRICKS[index].maxIntegrity })), player, 3);
        expect(local.boxes.sandbox.staticColliders[index].isEnabled()).toBe(false);
        local["tickBoxes"](AMMO_CRATE.chargeSeconds);
        expect(weapon.reserveAmmo).toBe(0);
      }
      Object.assign(local.state.round, { winner: player.team === 1 ? 2 : 1, active: false });
      host.send(MESSAGES.restartBaseDestruction, {});
      await expect.poll(() => host.state.round.number).toBe(2);
      expect(BASE_AMMO_STATIONS.every((_, index) => local.boxes!.sandbox.staticColliders[index].isEnabled())).toBe(true);
    } finally { await host.leave(); }
  });

  it("replicates authoritative swimming and rejects forged surface heights", async () => {
    const map = createEmptyMap();
    map.objects.push({ id: "spawn", kind: "marker", markerType: "spawn-point", name: "Spawn",
      markerConfig: { kind: "spawn-point", assignment: "inherit" }, position: [0, 0, 0],
      rotation: [0, 0, 0], scale: [1, 1, 1] });
    map.waterBodies = [{ id: "lake", kind: "lake", surfaceY: 3, waves: [],
      polygon: [[-10, -10], [10, -10], [10, 10], [-10, 10]] }];
    const runtimeMap = convertCustomMapToRuntime(parseCustomMap(map), "training-range");
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(GAME_ROOM, { runtimeMap });
    host.onMessage("*", () => {});
    let guest: typeof host | undefined;
    try {
      const observer = guest = await client.joinById<GameState>(host.roomId);
      observer.onMessage("*", () => {});
      const swimmer = () => observer.state.players.get(host.sessionId);
      await expect.poll(() => swimmer()?.swimming).toBe(true);
      await expect.poll(() => swimmer()?.y ?? 0).toBeGreaterThan(1.4);
      host.send(MESSAGES.pose, { x: 0, z: 0, y: 99, yaw: 1, pitch: 0, grounded: true,
        verticalVelocity: 100, swimInput: -1 });
      await expect.poll(() => swimmer()?.yaw).toBe(1);
      expect(swimmer()?.grounded).toBe(false);
      expect(swimmer()?.y).toBeLessThan(2.2);
      expect(observer.state.waterTimeMs).toBeGreaterThan(0);
    } finally {
      await guest?.leave();
      await host.leave();
    }
  });

  it("charges at placed lockers and authored ammo and medical markers", async () => {
    const map = createEmptyMap();
    map.objects.push(
      { id: "spawn", kind: "marker", markerType: "spawn-point", name: "Spawn",
        markerConfig: { kind: "spawn-point", assignment: "inherit" }, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "locker", kind: "asset", assetId: "supply-locker", name: "Locker",
        position: [-4, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "ammo", kind: "marker", markerType: "ammo-crate", name: "Ammo",
        markerConfig: { kind: "ammo-crate", variant: "standard" }, position: [4, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "medical", kind: "marker", markerType: "medical-crate", name: "Medical",
        markerConfig: { kind: "medical-crate", variant: "standard" }, position: [0, 0, -4], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const runtimeMap = convertCustomMapToRuntime(parseCustomMap(map), "training-range");
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM, { runtimeMap });
    const supplies: AmmoSupplyMessage[] = [];
    room.onMessage(MESSAGES.ammoSupply, (status) => supplies.push(status));
    room.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      local.setSimulationInterval();
      const player = local.state.players.get(room.sessionId);
      const weapon = local["firearmAmmo"].get(room.sessionId)?.getAll()[0];
      if (!player || !weapon) throw new Error("Missing authoritative player or loadout");

      for (const [index, x] of [-4, 4].entries()) {
        Object.assign(player, { x, y: 0, z: 1 });
        weapon.reserveAmmo = 0;
        const magazine = weapon.ammo;
        local["tickBoxes"](0.25);
        expect(weapon.reserveAmmo).toBe(0);
        await expect.poll(() => supplies.filter(({ result }) => result === "charging").length).toBe(index + 1);
        local["tickBoxes"](0.25);
        expect(weapon.reserveAmmo).toBe(weapon.reserve);
        expect(weapon.ammo).toBe(magazine);
        await expect.poll(() => supplies.filter(({ result }) => result === "resupplied").length).toBe(index + 1);
      }
      Object.assign(player, { x: 0, y: 0, z: -5, health: 60 });
      local["tickBoxes"](0.5);
      expect(player.health).toBe(60);
      local["tickBoxes"](0.25);
      expect(player.health).toBe(60 + MEDICAL_KIT.healingPerSecond * 0.25);
    } finally { await room.leave(); }
  });

  it("disables a fallen team's authored supplies without disabling neutral or opposing supplies", async () => {
    const map = createEmptyMap();
    for (const team of [1, 2] as const) {
      const x = team === 1 ? -12 : 12;
      map.objects.push(
        { id: `base-${team}`, kind: "asset", assetId: "field-outpost", name: `Base ${team}`, teamOwner: team,
          position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        { id: `spawn-${team}`, kind: "marker", markerType: "spawn-point", name: `Spawn ${team}`, teamOwner: team,
          markerConfig: { kind: "spawn-point", assignment: team === 1 ? "team-1" : "team-2" },
          position: [x, 0, 8], rotation: [0, 0, 0], scale: [1, 1, 1] },
      );
    }
    for (const [id, teamOwner, x] of [["blue", 1, -6], ["neutral", null, 0], ["red", 2, 6]] as const) {
      map.objects.push({ id, kind: "asset", assetId: "supply-locker", name: id, teamOwner,
        position: [x, 0, 8], rotation: [0, 0, 0], scale: [1, 1, 1] });
    }
    const runtimeMap = convertCustomMapToRuntime(parseCustomMap(map), "base-destruction");
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(BASE_DESTRUCTION_ROOM, { runtimeMap });
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      const runtimePhysics = local["runtimeMapPhysics"];
      const actor = local.state.players.get(host.sessionId);
      const weapon = local["firearmAmmo"].get(host.sessionId)?.getAll()[0];
      if (!runtimePhysics || !actor || !weapon) throw new Error("Missing imported room or player loadout");
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => host.state.round.active).toBe(true);
      local.setSimulationInterval();
      const trySupply = (x: number) => {
        Object.assign(actor, { x, y: 0, z: 9 });
        weapon.reserveAmmo = 0;
        local["tickBoxes"](AMMO_CRATE.chargeSeconds);
        return weapon.reserveAmmo;
      };
      expect(trySupply(-6)).toBe(weapon.reserve);
      const enemyIndex = runtimePhysics.world.teamBrickIds[2][0];
      const damage = Math.min(10, local.bricks.bricks[enemyIndex].maxIntegrity - 1);
      local.damageBricks([{ index: enemyIndex, damage }], actor, 3, actor.id);
      expect(actor.structureDamage).toBe(damage);
      const teamBricks = runtimePhysics.world.teamBrickIds[1];
      local.damageBricks(teamBricks.map((index) => ({ index, damage: local.bricks.bricks[index].maxIntegrity })), actor, 3, actor.id);
      expect(actor.structureDamage).toBe(damage);
      expect(local.state.round.blueBase).toBe(0);
      expect(trySupply(-6)).toBe(0);
      expect(trySupply(0)).toBe(weapon.reserve);
      expect(runtimePhysics.refreshSupplyBlockers().map(({ minX, maxX }) => (minX + maxX) / 2)).toEqual([0, 6]);
      local.state.round.winner = 2;
      host.send(MESSAGES.restartBaseDestruction, {});
      await expect.poll(() => host.state.round.number).toBe(2);
      expect(runtimePhysics.refreshSupplyBlockers()).toHaveLength(3);
    } finally { await host.leave(); }
  });

  it.each([
    { site: "HQ", window: "base-1-hq-office-front-window-pane", frame: "base-1-hq-office-front-window-frame-top",
      blast: "base-1-hq-office-rear-window-pane" },
    { site: "HQ upper floor", window: "base-1-hq-office-upper-front-window-pane", frame: "base-1-hq-office-upper-front-lintel",
      blast: "base-1-hq-office-upper-rear-window-pane", floor: "base-1-hq-office-upper-floor" },
    { site: "outpost", window: "base-1-outpost-observation-window-pane", frame: "base-1-outpost-observation-sill",
      blast: "base-2-outpost-observation-window-pane" },
  ])("stops the first shot at the $site window and shatters panes from shots and blasts", async ({ window, frame, blast, floor }) => {
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(BASE_DESTRUCTION_ROOM);
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative base room");
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => host.state.round.active).toBe(true);
      local.setSimulationInterval();
      const pane = BASE_BRICKS.find(({ componentId }) => componentId === window)!;
      const frameBrick = BASE_BRICKS.find(({ componentId }) => componentId === frame)!;
      const [x, centerY, z] = pane.position;
      const deck = floor ? BASE_BRICKS.find(({ componentId }) => componentId === floor) : undefined;
      const y = deck ? deck.position[1] + deck.size[1] / 2 + EYE_HEIGHT : centerY;
      const approach = deck ? 6.5 : 1;
      const enemy = [...local.state.players.values()].find((actor) => actor.team === 2)!;
      Object.assign(enemy, { x, y: Math.max(0, y - EYE_HEIGHT), z: z - 1 });
      const health = enemy.health;
      const standing = local.state.round.blueBase;
      const shoot = () => local["resolveFirearmRay"]({ x, y, z: z + approach }, { x: 0, y: 0, z: -1 }, approach + 2,
        { damage: 30, boxImpulse: 0 }, host.sessionId);
      expect(shoot()).toMatchObject({ hit: true, distance: expect.closeTo(approach - pane.size[2] / 2) });
      expect(enemy.health).toBe(health);
      expect(local.boxes.isBrickIntact(pane.index)).toBe(false);
      expect(local.bricks.isIntact(frameBrick.index)).toBe(true);
      expect(local.state.round.blueBase).toBe(standing);
      expect(shoot().distance).toBeGreaterThan(approach + 0.5);
      expect(enemy.health).toBeLessThan(health);
      await expect.poll(() => host.state.bricks.get(String(pane.index))).toBe(BRICK_DESTROYED);
      const otherPane = BASE_BRICKS.find(({ componentId }) => componentId === blast)!;
      const [blastX, blastY, blastZ] = otherPane.position;
      local["applyExplosion"]({ x: blastX, y: blastY, z: blastZ + 1.3 }, host.sessionId, undefined, 1, "grenade");
      expect(local.bricks.value(otherPane.index)).toBe(BRICK_DESTROYED);
    } finally { await host.leave(); }
  });

  it.each(["standard", "grenade", "launcher", "barrel"] as const)(
    "applies the configured %s structural blast strength at the same distance", async (source) => {
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(BASE_DESTRUCTION_ROOM);
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative base room");
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => host.state.round.active).toBe(true);
      local.setSimulationInterval();
      const brick = BASE_BRICKS.find(({ componentId }) => componentId === "base-boundary-x--1")!;
      const [x, y, z] = brick.position;
      const origin = { x: x + brick.size[0] / 2 + 1.325, y, z };
      const player = local.state.players.get(host.sessionId)!;
      Object.assign(player, { x: origin.x + 2.4, y: 0, z: origin.z });
      const impulse = source === "barrel" ? EXPLOSIVE_BARREL.blastImpulseMultiplier : 1;
      local["applyExplosion"](origin, host.sessionId, undefined, impulse, source);
      const expectedDamage = Math.min(brick.maxIntegrity, structuralBlastDamage(1.325, STRUCTURAL_BLAST_MULTIPLIERS[source]));
      expect(brick.maxIntegrity - local.bricks.value(brick.index)).toBe(expectedDamage);
      expect(local.boxes.isBrickIntact(brick.index)).toBe(expectedDamage < brick.maxIntegrity);
      expect(player.health).toBe(PLAYER_MAX_HEALTH - 38);
    } finally { await host.leave(); }
  });

  it("lets both bots pass the radar HQ on their ground routes", async () => {
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(BASE_DESTRUCTION_ROOM);
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative base room");
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => host.state.round.active).toBe(true);
      local.setSimulationInterval();
      const enemies = [...local.state.players.values()].filter((player) => player.bot && player.team === 2);
      expect(enemies).toHaveLength(2);
      const delta = 1 / 60;
      for (let step = 0; step < 60 * 12 && enemies.some((bot) => bot.z >= 5); step++) {
        local["tickSparring"](delta, enemies);
        local.boxes!.sandbox.step(delta);
      }
      for (const { y, z } of enemies) {
        expect(y).toBeLessThan(0.1);
        expect(z).toBeLessThan(5);
      }
    } finally { await host.leave(); }
  });

  it("keeps the round going after both bases collapse and draws when neither has a standing actor", async () => {
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(BASE_DESTRUCTION_ROOM);
    host.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative base room");
      host.send(MESSAGES.startBaseDestruction, {});
      await expect.poll(() => host.state.round.active).toBe(true);
      local.setSimulationInterval();
      local.damageBricks(BASE_BRICKS.map(({ index, maxIntegrity }) => ({ index, damage: maxIntegrity })),
        { x: 0, y: 1, z: 0 }, 3);
      local["evaluateBaseRound"]();
      expect(local.state.round).toMatchObject({ blueBase: 0, redBase: 0, winner: 0 });
      for (const actor of local.state.players.values()) actor.downed = true;
      local["evaluateBaseRound"]();
      await expect.poll(() => host.state.round.winner).toBe(BASE_DRAW);
    } finally { await host.leave(); }
  });

  it("damages and detaches structures from the saved Map Editor destruction test map", async () => {
    // This is the same versioned JSON document written by MapEditor.saveMap().
    const editorMap = parseCustomMap(JSON.parse(readFileSync(
      new URL("../../tests/fixtures/destruction-test-map.game02map.json", import.meta.url), "utf8",
    )));
    const spawn = editorMap.objects.find(({ id }) => id === "spawn-main");
    if (!spawn) throw new Error("Missing authored spawn in the destruction test map");
    spawn.markerConfig = { kind: "spawn-point", assignment: "team-2" };
    const convertedMap = convertCustomMapToRuntime(editorMap, "training-range");
    // Extend the editor map beyond the sandbox floor so this integration test
    // exercises the generated runtime-map ground strips as well as the base floor.
    const runtimeMap = {
      ...convertedMap,
      bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 },
    };
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM, { runtimeMap });
    const fractures: FractureMessage[] = [];
    host.onMessage(MESSAGES.fracture, (message: FractureMessage) => fractures.push(message));
    const local = matchMaker.getLocalRoomById(host.roomId);
    if (!(local instanceof GameRoom)) throw new Error("Missing imported destruction test room");
    try {
      await expect.poll(() => host.state.players.get(host.sessionId)).toMatchObject({
        x: spawn.position[0], z: spawn.position[2],
      });
      const wallBrick = local.bricks.bricks.find((brick) => brick.componentId === "test-wall-panel");
      expect(wallBrick).toBeDefined();
      const wallChanges = local.damageBricks(
        [{ index: wallBrick!.index, damage: wallBrick!.maxIntegrity }],
        { x: -6, y: wallBrick!.position[1], z: -1 },
        3,
      );
      expect(wallChanges.some(({ index, value }) => index === wallBrick!.index && value === 0)).toBe(true);
      await expect.poll(() => host.state.bricks.get(String(wallBrick!.index))).toBe(0);
      await expect.poll(() => fractures.length).toBe(1);
      expect(fractures[0].changes?.some(({ index, value, previous }) =>
        index === wallBrick!.index && value === 0 && previous === wallBrick!.maxIntegrity,
      )).toBe(true);

      const collapseWalls = local.bricks.bricks.filter((brick) =>
        brick.componentId === "test-collapse-wall-a" || brick.componentId === "test-collapse-wall-b");
      const collapseRoof = local.bricks.bricks.filter((brick) => brick.componentId === "test-collapse-roof");
      expect(collapseWalls.length).toBeGreaterThan(0);
      expect(collapseRoof.length).toBeGreaterThan(0);
      const collapseChanges = local.damageBricks(
        collapseWalls.map((brick) => ({ index: brick.index, damage: brick.maxIntegrity })),
        { x: 6, y: 1.5, z: 0 },
        3,
      );
      expect(collapseChanges.some(({ index, value }) =>
        local.bricks.bricks[index].componentId === "test-collapse-roof" && value === -1,
      )).toBe(true);
      await expect.poll(() => fractures.length).toBe(2);
      expect(fractures[1].changes?.some(({ index, value }) =>
        local.bricks.bricks[index].componentId === "test-collapse-roof" && value === -1,
      )).toBe(true);
    } finally {
      await host.leave();
    }
  });

  it("replicates saved editor-map shot damage into rendered chips and a falling roof island", async () => {
    const editorMap = parseCustomMap(JSON.parse(readFileSync(
      new URL("../../tests/fixtures/destruction-test-map.game02map.json", import.meta.url), "utf8",
    )));
    const convertedMap = convertCustomMapToRuntime(editorMap, "training-range");
    // Extend beyond the default sandbox floor so the ground probe tests the generated outer strips.
    const runtimeMap = {
      ...convertedMap,
      bounds: { minX: -120, maxX: 120, minZ: -120, maxZ: 120 },
    };
    const host = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM, { runtimeMap });
    host.onMessage("*", () => {});
    const local = matchMaker.getLocalRoomById(host.roomId);
    if (!(local instanceof GameRoom)) throw new Error("Missing authoritative editor-map room");

    await RAPIER.init();
    const clientWorld = buildRuntimeMapWorld(runtimeMap);
    const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const physicsSandbox = new PhysicsSandbox(physics, [], []);
    const physicsEvents = new RAPIER.EventQueue(true);
    const debris = new FractureDebris(physics, ARENA_BRICKS);
    const registeredBricks = debris.registerBricks(clientWorld.bricks);

    // Mirror applyRuntimeMap: register structural colliders first, then the
    // additional ground AABBs returned by the production ground builder.
    const runtimeBrickColliders = clientWorld.bricks.map((brick) => {
      const collider = physicsSandbox.addStaticBoxCollider(
        { x: brick.position[0], y: brick.position[1], z: brick.position[2] },
        { x: brick.size[0], y: brick.size[1], z: brick.size[2] },
      );
      const halfRoll = (brick.roll ?? 0) / 2;
      const halfYaw = (brick.yaw ?? 0) / 2;
      collider.setRotation({
        x: Math.sin(halfYaw) * Math.sin(halfRoll),
        y: Math.sin(halfYaw) * Math.cos(halfRoll),
        z: Math.cos(halfYaw) * Math.sin(halfRoll),
        w: Math.cos(halfYaw) * Math.cos(halfRoll),
      });
      return collider;
    });
    const generatedGroundColliders = runtimeMapGroundColliders(runtimeMap.bounds).map((ground) => {
      const collider = physicsSandbox.addStaticBoxCollider(
        { x: (ground.minX + ground.maxX) / 2, y: (ground.minY + ground.maxY) / 2, z: (ground.minZ + ground.maxZ) / 2 },
        { x: ground.maxX - ground.minX, y: ground.maxY - ground.minY, z: ground.maxZ - ground.minZ },
      );
      collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
      return collider;
    });
    const fractureClient = new RuntimeMapFractureClient(
      clientWorld, debris, registeredBricks.map(({ index }) => index), {
        onBrickChange: (change) => runtimeBrickColliders[change.index]?.setEnabled(change.value > 0),
      },
    );
    // A probe piece over the generated outer ground strip proves that the
    // custom-map collider (not only the default sandbox floor) catches debris.
    const groundProbe = debris.registerBricks([{
      ...clientWorld.bricks[0],
      position: [110, 1, 0],
    }])[0];
    const renderer = new FracturePieceRenderer(
      new THREE.Scene(),
      () => 0xc3b295,
      new THREE.MeshBasicMaterial(),
      new THREE.MeshBasicMaterial(),
      ARENA_BRICKS.length + MAX_FRACTURE_PIECES * 4,
      MAX_FRACTURE_PIECES * 4,
    );
    let brickBatches = 0;
    let fractureMessages = 0;
    const network = new NetworkClient(`http://localhost:${PORT}`, {
      onBricks: (updates) => { brickBatches += 1; fractureClient.onBricks(updates); },
      onFracture: (impact) => { fractureMessages += 1; fractureClient.onFracture(impact); },
    }, new NetSimulator({ latencyMs: 0, jitterMs: 0, loss: 0 }), GAME_ROOM, {
      scenario: "standard",
      storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    });
    network.setRuntimeMap(runtimeMap);

    try {
      await network.connect();
      expect(network.status).toBe("online");
      // onSession clears stale presentation state; create the ground probe after joining.
      debris.spawnDestroyed([groundProbe.index]);
      const groundProbePiece = [...debris.values()].find((piece) =>
        piece.parts.some(({ brick }) => brick === groundProbe.index),
      );
      expect(groundProbePiece).toBeDefined();
      const groundProbeColliderHandles = new Set(
        Array.from({ length: groundProbePiece!.body.numColliders() }, (_, index) =>
          groundProbePiece!.body.collider(index).handle,
        ),
      );
      const generatedGroundHandles = new Set(generatedGroundColliders.map((collider) => collider.handle));
      let groundProbeContact = false;

      // Fire through the actual client message and server projectile path. The observer
      // NetworkClient receives the resulting state patch and fracture message via Colyseus.
      const wallBricks = local.bricks.bricks.filter(({ componentId }) => componentId === "test-wall-panel");
      const wallBrick = [...wallBricks]
        .sort((a, b) => Math.abs(a.position[1] - EYE_HEIGHT) - Math.abs(b.position[1] - EYE_HEIGHT))[0];
      expect(wallBricks.length).toBeGreaterThan(0);
      expect(wallBrick).toBeDefined();
      const shooter = local.state.players.get(host.sessionId);
      expect(shooter).toBeDefined();
      Object.assign(shooter!, { x: wallBrick!.position[0], y: 0, z: 8, yaw: 0 });
      const shotEffects: WeaponEffectMessage[] = [];
      host.onMessage(MESSAGES.weaponEffect, (effect: WeaponEffectMessage) => shotEffects.push(effect));
      const shot = {
        weapon: 0,
        origin: { x: wallBrick!.position[0], y: EYE_HEIGHT, z: 8 },
        direction: { x: 0, y: 0, z: -1 },
      };
      for (let shotIndex = 0; shotIndex < 12 &&
        !wallBricks.some(({ index }) => !local.bricks.isIntact(index)); shotIndex += 1) {
        const launchesBefore = shotEffects.filter(({ kind }) => kind === "firearm-launch").length;
        const impactsBefore = shotEffects.filter(({ kind }) => kind === "firearm").length;
        host.send(MESSAGES.shot, shot);
        await expect.poll(() => shotEffects.filter(({ kind }) => kind === "firearm-launch").length)
          .toBe(launchesBefore + 1);
        // Advance the authoritative projectile simulation deterministically in this room test.
        for (let step = 0; step < 30 &&
          shotEffects.filter(({ kind }) => kind === "firearm").length === impactsBefore; step += 1) {
          local["stepFirearmProjectiles"](1 / 60);
        }
        await expect.poll(() => shotEffects.filter(({ kind }) => kind === "firearm").length)
          .toBeGreaterThan(impactsBefore);
        await wait(150);
      }
      expect(shotEffects.some(({ kind }) => kind === "firearm-launch")).toBe(true);
      expect(shotEffects.some(({ kind }) => kind === "surface-impact")).toBe(true);
      expect(wallBricks.some(({ index }) => !local.bricks.isIntact(index)), JSON.stringify({
        aim: { index: wallBrick!.index, position: wallBrick!.position },
        projectileEnds: shotEffects.filter((effect) => effect.kind === "firearm").map((effect) => effect.end),
        damagedWallBricks: local.bricks.snapshot().filter(({ index }) =>
          local.bricks.bricks[index].componentId === "test-wall-panel"),
      })).toBe(true);
      await expect.poll(() => debris.size).toBeGreaterThan(0);
      await expect.poll(() => fractureMessages).toBeGreaterThan(0);
      renderer.update(debris.values());
      expect(renderer.drawnCount).toBeGreaterThan(0);
      expect([...debris.values()].every(({ body }) => body.isDynamic() && body.numColliders() > 0)).toBe(true);

      // Run the same client-local bodies through fixed Rapier steps with the
      // sandbox floor and contact-force queue enabled. Chips must not fall through
      // the ground or disappear immediately after their initial render.
      for (let step = 0; step < 180; step += 1) {
        physicsSandbox.step(1 / 60, undefined, () => {
          debris.afterStep(physicsEvents, physicsSandbox.timestep);
          debris.step(physicsSandbox.timestep);
          physicsEvents.drainCollisionEvents((first, second, started) => {
            if (!started) return;
            if ((groundProbeColliderHandles.has(first) && generatedGroundHandles.has(second)) ||
              (groundProbeColliderHandles.has(second) && generatedGroundHandles.has(first))) {
              groundProbeContact = true;
            }
          });
        }, physicsEvents);
      }
      expect(debris.size).toBeGreaterThan(0);
      expect([...debris.values()].every(({ body }) => body.isDynamic() && body.translation().y > -0.5)).toBe(true);
      const groundProbePieces = [...debris.values()].filter((piece) =>
        piece.parts.some(({ brick }) => brick === groundProbe.index),
      );
      expect(groundProbePieces.length).toBeGreaterThan(0);
      expect(groundProbePieces.every(({ body }) => body.translation().y > 0 && body.translation().y < 1))
        .toBe(true);
      expect(groundProbeContact, "ground probe must emit a Rapier contact with generated custom-map ground").toBe(true);
      expect(Math.abs(groundProbePiece!.body.linvel().y), "ground probe should have settled vertically").toBeLessThan(0.25);
      renderer.update(debris.values());
      expect(renderer.drawnCount).toBeGreaterThan(0);

      // Destroy both supports through the authoritative room physics. The roof must
      // arrive as a compound dynamic island, not merely disappear from the brick mesh.
      const supports = local.bricks.bricks.filter(({ componentId }) =>
        componentId === "test-collapse-wall-a" || componentId === "test-collapse-wall-b");
      const roof = local.bricks.bricks.filter(({ componentId }) => componentId === "test-collapse-roof");
      expect(supports.length).toBeGreaterThan(0);
      expect(roof.length).toBeGreaterThan(0);

      // Exercise the authoritative explosion path against the imported map before
      // forcing the remaining supports down for the compound-roof assertion.
      const blastTarget = supports[0];
      // Put the blast inside the target brick so exposure is deterministic and
      // the assertion isolates custom-map blast damage from intervening cover.
      const blastOrigin = {
        x: blastTarget.position[0],
        y: blastTarget.position[1],
        z: blastTarget.position[2],
      };
      const integrityBeforeBlast = local.bricks.value(blastTarget.index);
      const blastExposed = local["boxes"]!.brickBlastExposed(blastOrigin, blastTarget.index, blastOrigin);
      expect(blastExposed, JSON.stringify({
        target: { index: blastTarget.index, componentId: blastTarget.componentId, position: blastTarget.position },
        blastOrigin,
        integrityBeforeBlast,
      })).toBe(true);
      const fracturesBeforeBlast = fractureMessages;
      local["applyExplosion"](blastOrigin, host.sessionId, undefined, 1, "grenade");
      expect(local.bricks.value(blastTarget.index)).toBeLessThan(integrityBeforeBlast);
      await expect.poll(() => fractureMessages).toBeGreaterThan(fracturesBeforeBlast);

      const fracturesBeforeCollapse = fractureMessages;
      const collapseChanges = local.damageBricks(
        supports.map(({ index, maxIntegrity }) => ({ index, damage: maxIntegrity })),
        { x: 6, y: 1.5, z: 0 },
        3,
      );
      expect(collapseChanges.some(({ index, value }) =>
        local.bricks.bricks[index].componentId === "test-collapse-roof" && value === BRICK_DETACHED,
      )).toBe(true);
      await expect.poll(() => [...debris.values()].some((piece) =>
        piece.islandSource !== undefined && piece.parts.length > 1,
      )).toBe(true);
      await expect.poll(() => fractureMessages).toBeGreaterThan(fracturesBeforeCollapse);

      renderer.update(debris.values());
      expect(renderer.drawnCount).toBeGreaterThan(0);
      const roofIsland = [...debris.values()].find((piece) =>
        piece.islandSource !== undefined && piece.parts.length > 1,
      );
      expect(roofIsland).toBeDefined();
      const roofDebrisIndexes = new Set(roof.map(({ index }) => registeredBricks[index].index));
      const startVerticalSpeed = roofIsland!.body.linvel().y;
      for (let step = 0; step < 20; step += 1) physicsSandbox.step(1 / 60, undefined, undefined, physicsEvents);
      // The impact may initially launch a detached section upward; gravity must
      // still accelerate the compound body downward during the fixed-step simulation.
      expect(roofIsland!.body.linvel().y).toBeLessThan(startVerticalSpeed - 2.5);

      // Continue through landing. Large sections may shatter on impact, but their
      // resulting pieces must remain above the sandbox floor and render afterwards.
      for (let step = 0; step < 180; step += 1) {
        physicsSandbox.step(1 / 60, undefined, () => {
          debris.afterStep(physicsEvents, physicsSandbox.timestep);
          debris.step(physicsSandbox.timestep);
        }, physicsEvents);
      }
      const landedRoofDebris = [...debris.values()].filter((piece) =>
        piece.parts.some(({ brick }) => roofDebrisIndexes.has(brick)),
      );
      expect(landedRoofDebris.length).toBeGreaterThan(0);
      expect(landedRoofDebris.every(({ body }) => body.translation().y > -0.5)).toBe(true);
      renderer.update(debris.values());
      expect(renderer.drawnCount).toBeGreaterThan(0);
      expect(brickBatches).toBeGreaterThan(0);
    } finally {
      await network.disconnect();
      await host.leave();
      fractureClient.clear();
      debris.clear();
      renderer.dispose();
      physicsEvents.free();
      physics.free();
    }
  });

  it.each(["imported", "Legacy"] as const)("clamps client poses to %s room bounds before replication", async (source) => {
    const bounds = source === "imported" ? { minX: 35, maxX: 45, minZ: -65, maxZ: -55 } : ARENA_LIMITS;
    const runtimeMap = source === "imported" ? {
      formatVersion: 1,
      id: "pose-bounds-test",
      name: "Pose bounds test",
      mode: "training-range",
      bounds,
      entities: [{
        id: "spawn", kind: "spawn-point", spawn: {
          id: "spawn", position: { x: 40, y: 0, z: -60 }, assignment: "inherit",
        },
      }],
    } : undefined;
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(GAME_ROOM, runtimeMap ? { runtimeMap } : {});
    host.onMessage("*", () => {});
    let guest: typeof host | undefined;
    try {
      const observer = guest = await client.joinById<GameState>(host.roomId);
      observer.onMessage("*", () => {});
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");

      const highEdge = { x: bounds.maxX, z: bounds.minZ };
      const lowEdge = { x: bounds.minX, z: bounds.maxZ };
      const outside = { ...pose, x: highEdge.x + 2, z: highEdge.z - 2 };
      host.send(MESSAGES.pose, outside);
      observer.send(MESSAGES.pose, { ...pose, x: lowEdge.x - 2, z: lowEdge.z + 2 });
      await expect.poll(() => observer.state.players.get(host.sessionId)).toMatchObject(highEdge);
      await expect.poll(() => host.state.players.get(observer.sessionId)).toMatchObject(lowEdge);
      expect(local.state.players.get(host.sessionId)).toMatchObject(highEdge);
      expect(local.state.players.get(observer.sessionId)).toMatchObject(lowEdge);

      host.send(MESSAGES.pose, { ...outside, yaw: 1 });
      await expect.poll(() => observer.state.players.get(host.sessionId)).toMatchObject({ ...highEdge, yaw: 1 });
      expect(local.state.players.get(host.sessionId)).toMatchObject(highEdge);
    } finally {
      await guest?.leave();
      await host.leave();
    }
  });

  it.each(["legacy", "imported"] as const)("lets a Training Range guest switch teams on a %s map", async (map) => {
    const runtimeMap = map === "imported" ? {
      formatVersion: 1, id: "team-switch", name: "Team switch", mode: "training-range",
      bounds: { minX: 80, maxX: 120, minZ: -20, maxZ: 20 },
      entities: [{ id: "spawn", kind: "spawn-point", spawn: {
        id: "spawn", position: { x: 100, y: 0, z: 0 }, assignment: "inherit",
      } }],
    } : undefined;
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(GAME_ROOM, { runtimeMap });
    const guest = await client.joinById<GameState>(host.roomId);
    host.onMessage("*", () => {});
    guest.onMessage("*", () => {});
    const local = matchMaker.getLocalRoomById(host.roomId);
    if (!(local instanceof GameRoom)) throw new Error("Missing Training Range");
    try {
      const actor = local.state.players.get(guest.sessionId)!;
      const x = actor.x;
      actor.kills = 2;
      guest.send(MESSAGES.trainingAction, { kind: "switch-team", team: 2, playerId: host.sessionId });
      await expect.poll(() => host.state.players.get(guest.sessionId)).toMatchObject({ team: 2, kills: 2, x });
      expect(host.state.players.get(host.sessionId)?.team).not.toBe(2);

      guest.send(MESSAGES.trainingAction, { kind: "switch-team", team: 2 });
      guest.send(MESSAGES.trainingAction, { kind: "switch-team", team: 3 });
      await expect.poll(() => guest.state.players.get(guest.sessionId)?.team).toBe(2);
      guest.send(MESSAGES.trainingAction, { kind: "switch-team", team: 1 });
      await expect.poll(() => host.state.players.get(guest.sessionId)?.team).toBe(1);

      downPlayerState(actor);
      const refused = vi.fn();
      guest.onMessage(MESSAGES.sparringNotice, refused);
      guest.send(MESSAGES.trainingAction, { kind: "switch-team", team: 2 });
      await expect.poll(() => refused.mock.calls.length).toBe(1);
      expect(actor.team).toBe(1);
    } finally {
      await guest.leave();
      await host.leave();
    }
  });

  it("rejects Training Range team requests in Checkpoint", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(CHECKPOINT_ROOM);
    room.onMessage("*", () => {});
    try {
      await expect.poll(() => room.state.players.get(room.sessionId)?.team).toBe(1);
      room.send(MESSAGES.trainingAction, { kind: "switch-team", team: 2 });
      const sync = vi.fn();
      room.onMessage(SESSION_MESSAGES.snapshot, sync);
      room.send(SESSION_MESSAGES.synchronize, {});
      await expect.poll(() => sync.mock.calls.length).toBe(1);
      expect(room.state.players.get(room.sessionId)?.team).toBe(1);
    } finally { await room.leave(); }
  });

  it("places training items and transfers host controls on an offset imported Training Range", async () => {
    const runtimeMap = {
      formatVersion: 1 as const,
      id: "host-controls-test",
      name: "Host controls test",
      mode: "training-range" as const,
      bounds: { minX: 80, maxX: 120, minZ: -20, maxZ: 20 },
      entities: [
        { id: "spawn-one", kind: "spawn-point" as const, spawn: {
          id: "spawn-one", position: { x: 96, y: 0, z: 0 }, assignment: "inherit" as const,
        } },
        { id: "spawn-two", kind: "spawn-point" as const, spawn: {
          id: "spawn-two", position: { x: 104, y: 0, z: 0 }, assignment: "inherit" as const,
        } },
      ],
    };
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(GAME_ROOM, { runtimeMap });
    const guest = await client.joinById<GameState>(host.roomId);
    host.onMessage("*", () => {});
    guest.onMessage("*", () => {});
    const local = matchMaker.getLocalRoomById(host.roomId);
    if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing imported Training Range");
    try {
      expect(host.state.training.host).toBe(host.sessionId);
      expect(local.boxes.indexOf("training-barrel-explosive-0")).toBeGreaterThanOrEqual(0);
      host.send(MESSAGES.pose, { ...pose, x: 100, z: 4 });
      await expect.poll(() => local.state.players.get(host.sessionId)?.z).toBe(4);

      const denied = vi.fn();
      guest.onMessage(MESSAGES.sparringNotice, denied);
      guest.send(MESSAGES.trainingAction, { kind: "spawn", item: "mirror" });
      await expect.poll(() => denied.mock.calls.length).toBe(1);
      expect(host.state.training.mirror).toBe(false);

      host.send(MESSAGES.trainingAction, { kind: "spawn", item: "standing-enemy", classId: "recon" });
      await expect.poll(() => [...local.state.players.values()].filter(actor => actor.bot).length).toBe(1);
      const bot = [...local.state.players.values()].find(actor => actor.bot)!;
      expect(bot).toMatchObject({ team: 2, classId: "recon" });

      host.send(MESSAGES.trainingAction, { kind: "spawn", item: "explosive-barrel" });
      const barrelIndex = local.boxes.indexOf("training-barrel-explosive-0");
      await expect.poll(() => local.boxes!.snapshot(barrelIndex).active).toBe(true);
      const botStep = vi.spyOn(SparringBrain.prototype, "step");
      try {
        host.send(MESSAGES.trainingAction, { kind: "freeze", frozen: true });
        await expect.poll(() => guest.state.training.frozen).toBe(true);
        const frozenSteps = botStep.mock.calls.length;
        local["tickSparring"](BOT.updateIntervalSeconds, [...local.state.players.values()]);
        expect(botStep).toHaveBeenCalledTimes(frozenSteps);

        const attacker = local.state.players.get(host.sessionId)!;
        local["damagePlayer"](bot, PLAYER_MAX_HEALTH, attacker.id);
        await expect.poll(() => guest.state.players.get(bot.id)).toMatchObject({ downed: true, deaths: 0 });
        expect(guest.state.players.get(attacker.id)).toMatchObject({ kills: 1, damageDealt: PLAYER_MAX_HEALTH });
        local["tickPlayerLifecycle"](bot.bleedoutRemaining);
        local["tickPlayerLifecycle"](1);
        await expect.poll(() => guest.state.players.get(bot.id)?.deaths).toBe(1);
        expect(guest.state.players.get(attacker.id)?.kills).toBe(1);
      } finally {
        botStep.mockRestore();
      }

      host.send(MESSAGES.trainingAction, { kind: "clear" });
      await expect.poll(() => local.state.players.size).toBe(2);
      expect(local.state.training.mirror).toBe(false);
      expect(local.boxes.snapshot(barrelIndex)).toMatchObject({ active: false, burning: false });

      await host.leave();
      await expect.poll(() => guest.state.training.host).toBe(guest.sessionId);
      guest.send(MESSAGES.pose, { ...pose, x: 100, z: 4 });
      await expect.poll(() => local.state.players.get(guest.sessionId)?.z).toBe(4);
      guest.send(MESSAGES.trainingAction, { kind: "spawn", item: "mirror", point: { x: 100, y: 0, z: 2 } });
      await expect.poll(() => guest.state.training.mirror).toBe(true);
    } finally {
      if (host.connection.isOpen) await host.leave();
      await guest.leave();
    }
  });

  it("authorizes host-only placement, freeze and clear, and transfers control after leaving", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create<GameState>(GAME_ROOM);
    const guest = await client.joinById<GameState>(room.roomId);
    room.onMessage("*", () => {});
    guest.onMessage("*", () => {});
    const local = matchMaker.getLocalRoomById(room.roomId);
    if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative range");
    const point = { x: 10, y: 0, z: 12 };
    try {
      room.send(MESSAGES.pose, { ...pose, x: 10, z: 14 });
      await expect.poll(() => local.state.players.get(room.sessionId)?.x).toBe(10);
      room.send(MESSAGES.trainingAction, { kind: "spawn", item: "standing-enemy", point: { ...point, x: 25 } });
      room.send(MESSAGES.trainingAction, { kind: "spawn", item: "standing-enemy", classId: "recon", point });
      await expect.poll(() => guest.state.players.size).toBe(3);
      const enemy = [...local.state.players.values()].find(actor => actor.bot)!;
      expect(enemy).toMatchObject({ ...point, team: 2, classId: "recon" });
      const denied = vi.fn();
      guest.onMessage(MESSAGES.sparringNotice, denied);
      guest.send(MESSAGES.trainingAction, { kind: "freeze", frozen: true });
      guest.send(MESSAGES.trainingAction, { kind: "clear" });
      guest.send(MESSAGES.trainingAction, { kind: "spawn", item: "mirror", point });
      await expect.poll(() => denied.mock.calls.length).toBe(3);
      expect(local.state.training).toMatchObject({ frozen: false, mirror: false });
      expect(enemy).toMatchObject({ ...point, aiming: false });
      room.send(MESSAGES.trainingAction, { kind: "spawn", item: "explosive-barrel", point: { ...point, x: 11.2 } });
      const box = local.boxes.indexOf("training-barrel-explosive-0");
      await expect.poll(() => local.boxes!.snapshot(box).active).toBe(true);
      expect(local.boxes.damageBox(box, 10, room.sessionId)).toBe(EXPLOSIVE_BARREL.maxHealth - 10);
      expect(local.boxes.snapshot(box).burning).toBe(true);
      room.send(MESSAGES.trainingAction, { kind: "spawn", item: "mirror", point: { ...point, x: 8.8 } });
      await expect.poll(() => guest.state.training.mirror).toBe(true);
      room.send(MESSAGES.trainingAction, { kind: "freeze", frozen: true });
      await expect.poll(() => guest.state.training.frozen).toBe(true);
      const health = enemy.health;
      local["resolveFirearmRay"]({ x: 10, y: 1, z: 14 }, { x: 0, y: 0, z: -1 }, 4,
        { damage: 10, boxImpulse: 1 }, room.sessionId);
      expect(enemy.health).toBeLessThan(health);
      await room.leave();
      await expect.poll(() => guest.state.training.host).toBe(guest.sessionId);
      guest.send(MESSAGES.trainingAction, { kind: "clear" });
      await expect.poll(() => guest.state.players.size).toBe(1);
      expect(guest.state.training.mirror).toBe(false);
      expect(local.boxes.snapshot(box)).toMatchObject({ active: false, burning: false });
      expect(local.boxes.snapshot(local.boxes.indexOf("barrel-wood-1")).active).toBe(true);
      guest.send(MESSAGES.pose, { ...pose, x: 10, z: 14 });
      await expect.poll(() => local.state.players.get(guest.sessionId)?.x).toBe(10);
      guest.send(MESSAGES.trainingAction, { kind: "spawn", item: "explosive-barrel" });
      await expect.poll(() => local.boxes!.snapshot(box).active).toBe(true);
      expect(local.boxes.snapshot(box).burning).toBe(false);
      expect(local.boxes.damageBox(box, 10, guest.sessionId)).toBe(EXPLOSIVE_BARREL.maxHealth - 10);
    } finally {
      if (room.connection.isOpen) await room.leave();
      await guest.leave();
    }
  });

  it.each([["wooden-barrel", 6, 0.8], ["standing-enemy", 3, 0.68]] as const)(
    "repeatedly spawns %s in nearby open space without moving the host", async (item, count, diameter) => {
      const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
      room.onMessage("*", () => {});
      try {
        const host = { x: 10, y: 0, z: 14, yaw: 0 };
        room.send(MESSAGES.pose, { ...pose, ...host, pitch: 1 });
        await expect.poll(() => room.state.players.get(room.sessionId)?.x).toBe(host.x);
        const spawned = () => item === "wooden-barrel"
          ? [...room.state.boxes.values()].filter(box => box.active && box.id.startsWith("training-barrel-wooden-"))
          : [...room.state.players.values()].filter(actor => actor.bot);
        for (let i = 0; i < count; i++) room.send(MESSAGES.trainingAction, { kind: "spawn", item });
        await expect.poll(() => spawned().length).toBe(count);
        const positions = spawned();
        expect(positions[0].x).toBeCloseTo(host.x, 1);
        expect(host.z - positions[0].z).toBeLessThan(1.05);
        for (const [index, actor] of positions.entries()) {
          expect(actor.z).toBeLessThan(host.z);
          expect(Math.hypot(actor.x - host.x, actor.z - host.z)).toBeLessThan(3);
          for (const other of positions.slice(0, index)) {
            expect(Math.hypot(actor.x - other.x, actor.z - other.z)).toBeGreaterThan(diameter - 0.05);
          }
        }
      } finally { await room.leave(); }
    },
  );

  it("replicates bot patrol positions more frequently than bot decisions", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
    const decisions = vi.spyOn(SparringBrain.prototype, "step");
    try {
      room.onMessage(MESSAGES.sparringNotice, () => {});
      // Keep the host out of perception range so the bot patrols instead of stopping to aim.
      room.send(MESSAGES.pose, { ...pose, x: -16, z: -16 });
      await expect.poll(() => room.state.players.get(room.sessionId)?.z).toBe(-16);
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      expect(local["spawnTrainingItem"]("enemy", { x: 8, y: 0, z: 12 }, "assault")).toBeUndefined();
      await expect.poll(() => room.state.players.size).toBe(2);
      const enemy = [...room.state.players.values()].find((actor) => actor.bot)!;
      const start = { x: enemy.x, z: enemy.z };
      await expect.poll(() => Math.hypot(enemy.x - start.x, enemy.z - start.z)).toBeGreaterThan(0.25);
      const positions = new Set<string>();
      const record = () => positions.add(`${enemy.x},${enemy.z}`);
      const startDecisions = decisions.mock.calls.length;
      room.onStateChange(record);
      try {
        await expect.poll(() => {
          const decisionCount = decisions.mock.calls.length - startDecisions;
          return decisionCount >= 5 && positions.size > 5 && positions.size > decisionCount;
        }, { timeout: 5000 }).toBe(true);
      } finally {
        room.onStateChange.remove(record);
      }
      room.send(MESSAGES.trainingAction, { kind: "freeze", frozen: true });
      await expect.poll(() => room.state.training.frozen).toBe(true);
      const frozen = [enemy.x, enemy.y, enemy.z, enemy.yaw, enemy.pitch, enemy.aiming];
      const frozenDecisions = decisions.mock.calls.length;
      await wait(300);
      expect([enemy.x, enemy.y, enemy.z, enemy.yaw, enemy.pitch, enemy.aiming]).toEqual(frozen);
      expect(decisions.mock.calls.length).toBe(frozenDecisions);
      room.send(MESSAGES.trainingAction, { kind: "freeze", frozen: false });
      await expect.poll(() => decisions.mock.calls.length).toBeGreaterThan(frozenDecisions);
    } finally {
      decisions.mockRestore();
      await room.leave();
    }
  }, 10_000);

  it("gently separates an idle bot from a hostile actor, but not a teammate or a downed actor", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
    try {
      room.onMessage("*", () => {});
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      expect(local["spawnTrainingItem"]("enemy", { x: 8, y: 0, z: 10 }, "assault")).toBeUndefined();
      await expect.poll(() => local.state.players.size).toBe(2);
      local.setSimulationInterval();
      const bot = [...local.state.players.values()].find((actor) => actor.bot)!;
      const host = local.state.players.get(room.sessionId)!;
      const botIntent = local["bots"].get(bot.id)!;
      botIntent.move = undefined;
      Object.assign(bot, { x: 8, y: 0, z: 12 });
      Object.assign(host, { x: 8.3, y: 0, z: 12, team: bot.team });
      local.boxes.setPose(bot.id, bot);
      local.boxes.sandbox.world.step();
      local["moveBots"](1 / 60);
      expect(bot.x).toBe(8);
      Object.assign(host, { team: 1, downed: true });
      local["moveBots"](1 / 60);
      expect(bot.x).toBe(8);
      host.downed = false;
      local["moveBots"](1 / 60);
      expect(bot.x).toBeLessThan(8);
      expect(bot.x).toBeGreaterThan(7.98);
      expect(host.x).toBe(8.3);
    } finally { await room.leave(); }
  });

  it("shows an aim warning and uses the bot's equipped rifle against torso armor", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
    const shots: number[] = [];
    const bearings: number[] = [];
    try {
      room.onMessage(MESSAGES.sparringNotice, () => {});
      room.onMessage(MESSAGES.downed, () => {});
      room.onMessage(MESSAGES.weaponEffect, (effect: WeaponEffectMessage) => {
        if (effect.kind === "firearm-launch") shots.push(performance.now());
      });
      room.onMessage(MESSAGES.damageBearing, (bearing: number) => bearings.push(bearing));
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      expect(local["spawnTrainingItem"]("enemy", { x: 8, y: 0, z: 10 }, "assault")).toBeUndefined();
      await expect.poll(() => local.state.players.size).toBe(2);
      const enemy = [...local.state.players.values()].find((actor) => actor.bot)!;
      const host = local.state.players.get(room.sessionId)!;
      Object.assign(host, { x: enemy.x + 2 * Math.sin(enemy.yaw), y: 0, z: enemy.z - 2 * Math.cos(enemy.yaw) });
      const exposedAt = performance.now();
      await expect.poll(() => enemy.aiming).toBe(true);
      expect(host.health).toBe(PLAYER_MAX_HEALTH);
      expect(bearings).toHaveLength(0);
      const rifle = WEAPON_CATALOGUE.find((weapon) => weapon.id === "assault-rifle")!;
      expect(enemy.primaryWeaponId).toBe(rifle.id);
      await expect.poll(() => room.state.players.get(room.sessionId)?.health, { timeout: 2500 })
        .toBeCloseTo(PLAYER_MAX_HEALTH - rifle.damage * 0.8);
      expect(shots[0] - exposedAt).toBeGreaterThanOrEqual(BOT.reactionSeconds * 1000 - 50);
      expect(bearings).toHaveLength(1);
      const bearing = bearings[0];
      expect(Math.sin(bearing) * (enemy.x - host.x) - Math.cos(bearing) * (enemy.z - host.z)).toBeGreaterThan(1.9);
      await expect.poll(() => room.state.players.get(room.sessionId)?.downed, { timeout: 2000 }).toBe(true);
      expect(shots).toHaveLength(3);
      expect(shots[1] - shots[0]).toBeGreaterThanOrEqual(BOT.shotIntervalSeconds * 1000 - 50);
    } finally {
      await room.leave();
    }
  }, 6000);

  it("captures and replicates the score in an imported checkpoint room with only humans", async () => {
    const map = createEmptyMap();
    map.objects.push(
      { id: "blue", kind: "marker", markerType: "spawn-point", name: "Blue",
        markerConfig: { kind: "spawn-point", assignment: "team-1" }, position: [8, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "red", kind: "marker", markerType: "spawn-point", name: "Red",
        markerConfig: { kind: "spawn-point", assignment: "team-2" }, position: [-9, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { id: "point", kind: "marker", markerType: "objective", name: "Point",
        markerConfig: { kind: "objective", radius: 3, occupancyHeight: 2 }, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    );
    const runtimeMap = convertCustomMapToRuntime(parseCustomMap(map), "checkpoint");
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(CHECKPOINT_ROOM, { runtimeMap });
    host.onMessage("*", () => {});
    let guest: typeof host | undefined;
    try {
      guest = await client.joinById<GameState>(host.roomId, { runtimeMap });
      guest.onMessage("*", () => {});
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      const actor = local.state.players.get(host.sessionId);
      if (!actor) throw new Error("Missing authoritative host");
      expect([...local.state.players.values()].map(({ bot }) => bot)).toEqual([false, false]);
      Object.assign(actor, pose);
      expect(local.state.round).toMatchObject({ active: false, owner: 0, blue: 0, red: 0 });
      host.send(MESSAGES.startCheckpoint, {});
      await expect.poll(() => host.state.round.blue, { timeout: 5000 }).toBeGreaterThan(0);
      const observer = guest;
      await expect.poll(() => [host.state.round, observer.state.round].map(({ owner, blue, red }) => ({
        owner, matchingPositiveScore: blue > 0 && blue === host.state.round.blue, red,
      }))).toEqual([
        { owner: 1, matchingPositiveScore: true, red: 0 },
        { owner: 1, matchingPositiveScore: true, red: 0 },
      ]);
    } finally {
      await guest?.leave();
      await host.leave();
    }
  }, 10000);

  it("starts a separate 2v2 checkpoint room and restores breached bricks and scores on restart", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(CHECKPOINT_ROOM);
    let guest: typeof room | undefined;
    const results: CheckpointResult[] = [];
    room.onMessage(MESSAGES.checkpointResult, (value) => results.push(value));
    room.onMessage("*", () => {});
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
      await expect.poll(() => room.state.players.get(host.id)?.objectivePoints).toBeGreaterThan(0);
      expect(room.state.players.get(host.id)?.captures).toBe(1);
      const screen = CHECKPOINT_BRICKS.find(({ componentId }) => componentId === "checkpoint-spawn-screen-1")!;
      const damaged = [CHECKPOINT_BRICKS[0], screen];
      local.damageBricks(damaged.map(({ index, maxIntegrity }) => ({ index, damage: maxIntegrity })), { x: 6, y: 1, z: 0 }, 3);
      for (const { index } of damaged) {
        await expect.poll(() => room.state.bricks.get(String(index))).toBe(BRICK_DESTROYED);
        expect(local.boxes.isBrickIntact(index)).toBe(false);
      }

      const round = local["round"]!;
      round.step(CHECKPOINT_RULES.captureSeconds + CHECKPOINT_RULES.scoreLimit,
        [{ ...CHECKPOINT_POINT, y: 0, team: 1, health: 100, downed: false }]);
      await expect.poll(() => results[0]?.winner).toBe(1);
      expect(results[0]).toMatchObject({ round: 1, blue: CHECKPOINT_RULES.scoreLimit, red: 0 });
      expect(results[0].players).toHaveLength(4);
      const snapshots: SessionSnapshot[] = [];
      room.onMessage(SESSION_MESSAGES.snapshot, (value) => snapshots.push(value));
      host.kills += 1;
      await expect.poll(() => room.state.finalScoreboard.get(host.id)?.kills)
        .toBe(results[0].players.find(player => player.id === host.id)?.kills);
      room.send(SESSION_MESSAGES.synchronize, {});
      await expect.poll(() => snapshots[0]?.result).toEqual(results[0]);
      guest = await new Client(`http://localhost:${PORT}`).joinById<GameState>(room.roomId);
      const notices: string[] = [];
      guest.onMessage(MESSAGES.sparringNotice, (value) => notices.push(value));
      guest.onMessage("*", () => {});
      const guestId = guest.sessionId;
      await expect.poll(() => local.state.players.get(guestId)?.alive).toBe(false);
      guest.send(MESSAGES.restartCheckpoint, {});
      await expect.poll(() => notices).toContain("The host can restart after the round ends.");
      expect(local.state.round.number).toBe(1);
      room.send(MESSAGES.restartCheckpoint, {});
      await expect.poll(() => room.state.round.number).toBe(2);
      expect(room.state.round).toMatchObject({ active: false, winner: 0, blue: 0, red: 0 });
      expect(room.state.bricks.size).toBe(0);
      for (const { index } of damaged) expect(local.boxes.isBrickIntact(index)).toBe(true);
      expect(local.state.players.get(guestId)?.alive).toBe(true);
      room.send(SESSION_MESSAGES.synchronize, {});
      await expect.poll(() => snapshots.length).toBe(2);
      expect(snapshots[1].result).toBeUndefined();
      expect(room.state.finalScoreboard.size).toBe(0);
    } finally {
      await guest?.leave();
      await room.leave();
    }
  }, 10000);

  it("validates sentry variants, owner controls, carrying, replay, late join and incoming firearms", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const scenario = { scenario: "legacy-targets" };
    const owner = await client.create(GAME_ROOM, scenario);
    const mover = await client.joinById(owner.roomId, scenario);
    let late: typeof owner | undefined;
    const feedback: SentryFeedback[] = [];
    for (const room of [owner, mover]) {
      room.onMessage("*", () => {});
      room.onMessage(MESSAGES.sentryFeedback, (message) => feedback.push(message));
    }
    try {
      owner.send(MESSAGES.pose, { ...pose, x: 5, z: 12 });
      mover.send(MESSAGES.pose, { ...pose, x: 7, z: 12 });
      owner.send(MESSAGES.setClassLoadout, { classId: "support", primaryWeaponId: "arc-carbine",
        toolOptionIds: ["ammo-supply-kit-upgraded", "sentry-gun-kit-heavy"] });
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
      late = await client.joinById(owner.roomId, scenario);
      late.onMessage("*", () => {});
      await vi.waitFor(() => expect(late!.state.sentries.get(sentry.id))
        .toMatchObject({ ownerId: owner.sessionId, variant: "heavy" }), { timeout: 3000 });
      const origin = { x: 5, y: EYE_HEIGHT, z: 12 };
      const direction = { x: 2, y: sentry.y - EYE_HEIGHT, z: -2 };
      owner.send(MESSAGES.shot, { weapon: 0, origin, direction });
      await vi.waitFor(() => expect(owner.state.sentries.get(sentry.id)?.health).toBe(SENTRY.health - WEAPON_RULES[0].damage), { timeout: 3000 });
      expect(owner.state.sentries.get(sentry.id)?.health).toBe(SENTRY.health - WEAPON_RULES[0].damage);
      await wait(1000 / WEAPON_RULES[0].shotsPerSecond);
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

  it("acquires enemy soldiers, respects friendly blockers and damages enemies in Training Range", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
    room.onMessage("*", () => {});
    const decisions = vi.spyOn(SparringBrain.prototype, "step").mockReturnValue({
      move: undefined, aim: undefined, fire: false, state: "idle",
    });
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      expect(local["spawnTrainingItem"]("teammate", { x: 8, y: 0, z: 12 }, "assault")).toBeUndefined();
      expect(local["spawnTrainingItem"]("enemy", { x: 8, y: 0, z: 10 }, "assault")).toBeUndefined();
      await expect.poll(() => local.state.players.size).toBe(3);
      local.setSimulationInterval();
      const owner = local.state.players.get(room.sessionId)!;
      const ally = [...local.state.players.values()].find((actor) => actor.bot && actor.team === 1)!;
      const enemy = [...local.state.players.values()].find((actor) => actor.team === 2)!;
      Object.assign(owner, { x: 12, y: 0, z: 13 });
      Object.assign(ally, { x: 12, y: 0, z: 9 });
      Object.assign(enemy, { x: 12, y: 0, z: 6 });
      for (const actor of [owner, ally, enemy]) {
        local.boxes.setAlive(actor.id, true, actor);
        // Keep Rapier's actor colliders aligned with the authoritative test poses.
        local.boxes.teleportPlayer(actor.id, actor);
      }
      local.boxes.sandbox.world.propagateModifiedBodyPositionsToColliders();
      const sentries = local["sentries"]!;
      const placed = sentries.place(owner.id, "light", { x: 12, y: EYE_HEIGHT, z: 13 }, { x: 12, y: 0, z: 10.8 }, 0);
      expect(placed).toMatchObject({ ok: true });
      for (let step = 0; step < (SENTRY.activationDelay + 0.3) * 60; step++) local["tick"](1000 / 60);
      expect(enemy.health).toBe(PLAYER_MAX_HEALTH);
      expect(ally.health).toBe(PLAYER_MAX_HEALTH);
      ally.x = 14;
      local.boxes.setAlive(ally.id, true, ally);
      local.boxes.teleportPlayer(ally.id, ally);
      local.boxes.sandbox.world.propagateModifiedBodyPositionsToColliders();
      expect(sentries.visible({ x: 12, y: 1.2, z: 10.8 }, { x: enemy.x, y: enemy.y + EYE_HEIGHT / 2, z: enemy.z + 0.5 }, placed.id),
        "enemy must have a clear sentry firing lane after the ally moves").toBe(true);
      for (let step = 0; step < 180 && enemy.health === PLAYER_MAX_HEALTH; step++) local["tick"](1000 / 60);
      expect(enemy.health).toBeLessThan(PLAYER_MAX_HEALTH);
      await expect.poll(() => room.state.players.get(enemy.id)?.health).toBeLessThan(PLAYER_MAX_HEALTH);
      expect(ally.health).toBe(PLAYER_MAX_HEALTH);
      expect(owner.health).toBe(PLAYER_MAX_HEALTH);
      expect(sentries.snapshots()[0].rounds).toBeLessThan(SENTRY.variants.light.rounds);
      const origin = { x: 12, y: EYE_HEIGHT, z: 13 }, direction = { x: 0, y: 0, z: -1 };
      ally.x = 12;
      local["resolveFirearmRay"](origin, direction, 10, WEAPON_RULES[0], owner.id);
      expect(ally).toMatchObject({ helmetEquipped: true, health: PLAYER_MAX_HEALTH });
      expect(enemy.helmetEquipped).toBe(true);
      ally.x = 14;
      local["resolveFirearmRay"](origin, direction, 10, WEAPON_RULES[0], owner.id);
      await expect.poll(() => room.state.players.get(enemy.id)?.helmetEquipped).toBe(false);
    } finally { decisions.mockRestore(); await room.leave(); }
  }, 7000);

  it("Heavy sentry shells explode on an intercepting barrel and damage nearby players", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create(GAME_ROOM, { scenario: "physics" });
    owner.onMessage("*", () => {});
    const explosions: ExplosionMessage[] = [];
    owner.onMessage(MESSAGES.explosion, (event) => explosions.push(event));
    let intercept: ReturnType<typeof vi.spyOn> | undefined;
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing local room");
      owner.send(MESSAGES.pose, { ...pose, x: 5, z: 12 });
      owner.send(MESSAGES.setClassLoadout, { classId: "support", toolOptionIds: ["sentry-gun-kit-heavy"] });
      await wait(100);
      const barrelIndex = local.boxes.sandbox.boxBarrels.findIndex((kind) => kind === "explosive");
      expect(barrelIndex, "standard scenario must include an explosive barrel").toBeGreaterThanOrEqual(0);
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
        expect(explosions[0]).toMatchObject({ impulseMultiplier: 1, visualPreset: "launcher" });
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

  it("ignores a sentry's own collider but stops its bullets at allies without damaging them", async () => {
    const owner = await new Client(`http://localhost:${PORT}`).create(GAME_ROOM, { scenario: "legacy-targets" });
    const victim = await new Client(`http://localhost:${PORT}`).joinById(owner.roomId, { scenario: "legacy-targets" });
    owner.onMessage("*", () => {});
    victim.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      const ownerState = local.state.players.get(owner.sessionId)!;
      const victimState = local.state.players.get(victim.sessionId)!;
      Object.assign(ownerState, { x: 12, y: 0, z: 12, team: 1 });
      Object.assign(victimState, { x: 14, y: 0, z: 10.8, team: 1 });
      local.boxes.teleportPlayer(owner.sessionId, { x: 12, y: 0, z: 12 });
      local.boxes.teleportPlayer(victim.sessionId, { x: 14, y: 0, z: 10.8 });
      const eye = { x: 12, y: EYE_HEIGHT, z: 12 };
      const placed = local["sentries"]!.place(owner.sessionId, "light", eye, { x: 12, y: 0, z: 10.8 }, 0);
      expect(placed.ok, `sentry placement failed: ${placed.reason}`).toBe(true);
      const origin = { x: 12, y: 0.5, z: 10.8 }, direction = { x: 1, y: 0, z: 0 };
      expect(local["sentries"]!.cast(origin, direction, 10)?.id).toBe(placed.id);
      const target = local.sim.targets[0];
      for (const entry of local.sim.targets) entry.alive = entry === target;
      Object.assign(target, { x: 16, z: 10.8 });
      const rule = { damage: SENTRY.variants.light.damage, boxImpulse: SENTRY.variants.light.impulse };
      const hit = local["resolveFirearmRay"](origin, direction, 10, rule, owner.sessionId, undefined, placed.id);
      expect(hit).toMatchObject({ hit: true });
      expect(hit.distance).toBeGreaterThan(1);
      expect(hit.distance).toBeLessThan(3);
      expect(victimState.health).toBe(PLAYER_MAX_HEALTH);
      expect(target.health).toBe(TARGET_RULES.health);
      victimState.team = 2;
      local["resolveFirearmRay"](origin, direction, 10, rule, owner.sessionId, undefined, placed.id);
      expect(victimState.health).toBe(PLAYER_MAX_HEALTH - rule.damage);
      expect(target.health).toBe(TARGET_RULES.health);
      victimState.alive = false;
      local["resolveFirearmRay"](origin, direction, 10, rule, owner.sessionId, undefined, placed.id);
      expect(target.health).toBe(TARGET_RULES.health - rule.damage);
    } finally {
      await victim.leave();
      await owner.leave();
    }
  });

  it("keeps fracture debris and death ragdolls out of authoritative collision and blast cover", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create(GAME_ROOM, { scenario: "legacy-targets" });
    room.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      const world = local.boxes.sandbox.world;
      const bodyCount = world.bodies.len(), colliderCount = world.colliders.len();
      const target = local.sim.targets[0];
      for (const entry of local.sim.targets) entry.alive = entry === target;
      Object.assign(target, { x: 12, z: 12 });
      local["resolveFirearmRay"]({ x: 10, y: 1, z: 12 }, { x: 1, y: 0, z: 0 }, 5,
        { damage: TARGET_RULES.health, boxImpulse: 1 }, room.sessionId);
      expect(target.alive).toBe(false);
      expect(local.ragdolls.size).toBe(1);
      local.damageBricks([{ index: 0, damage: ARENA_BRICKS[0].maxIntegrity }], { x: 0, y: 0, z: 0 }, 3);
      expect(local.bricks.isIntact(0)).toBe(false);
      expect(world.bodies.len()).toBe(bodyCount);
      expect(world.colliders.len()).toBe(colliderCount);
      expect(local.boxes.blastStrength({ x: 11, y: 1, z: 12 }, { x: 13, y: 1, z: 12 })).toBeGreaterThan(0);
    } finally { await room.leave(); }
  });

  it("syncs players joining and leaving and limits teleporting", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const a = await client.joinOrCreate(GAME_ROOM);
    const b = await client.joinOrCreate(GAME_ROOM);
    await wait(200);
    expect(b.state.players.size).toBe(2);
    for (const actor of [a.state.players.get(a.sessionId)!, b.state.players.get(b.sessionId)!]) {
      expect(SPAWN_POINTS.some((spawn) => spawn.x === actor.x && spawn.z === actor.z)).toBe(true);
    }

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

  it("replicates area repair, continues around a completed anchor and stops on release", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const engineer = await client.create<GameState>(GAME_ROOM);
    const observer = await client.joinById<GameState>(engineer.roomId);
    const progress: RepairStatus[] = [];
    engineer.onMessage(MESSAGES.repairStatus, (message) => { if (message) progress.push(message); });
    for (const room of [engineer, observer]) room.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(engineer.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      const brick = brickAt("test-wall-north", 8.5, EYE_HEIGHT);
      const [x, y, z] = brick.position;
      const neighbor = ARENA_BRICKS.find((candidate) => candidate.componentId === brick.componentId &&
        candidate.index !== brick.index && Math.hypot(candidate.position[0] - x, candidate.position[1] - y, candidate.position[2] - z) <
        REPAIR_TOOL.structuralRadius)!;
      const distant = ARENA_BRICKS.find((candidate) => candidate.componentId === brick.componentId &&
        Math.hypot(candidate.position[0] - x, candidate.position[1] - y, candidate.position[2] - z) > REPAIR_TOOL.structuralRadius)!;
      const distance = REPAIR_TOOL.reach - 0.5;
      observer.send(MESSAGES.pose, { ...pose, x: -12, z: 12 });
      engineer.send(MESSAGES.pose, { ...pose, x, z: z + distance, pitch: Math.atan2(y - EYE_HEIGHT, distance) });
      engineer.send(MESSAGES.setClassLoadout, { classId: "engineer", toolOptionIds: ["sentry-gun-kit"] });
      const damage = REPAIR_TOOL.integrityPerUse + 5;
      const neighborDamage = REPAIR_TOOL.integrityPerUse * 2 + 5;
      local.damageBricks([{ index: brick.index, damage }, { index: neighbor.index, damage: neighborDamage },
        { index: distant.index, damage }], { x, y, z }, 1);
      await expect.poll(() => brickValue(observer, brick.index)).toBe(brick.maxIntegrity - damage);
      await expect.poll(() => engineer.state.players.get(engineer.sessionId)?.classId).toBe("engineer");
      const target = { kind: "brick", id: brick.index };
      engineer.send(MESSAGES.repairIntent, target);
      engineer.send(MESSAGES.repairIntent, target);
      await expect.poll(() => brickValue(observer, brick.index)).toBe(brick.maxIntegrity - 5);
      await expect.poll(() => brickValue(observer, neighbor.index)).toBe(neighbor.maxIntegrity - neighborDamage + REPAIR_TOOL.integrityPerUse);
      expect(progress).toHaveLength(1);
      expect(progress[0].bricks).toEqual(expect.arrayContaining([brick.index, neighbor.index]));
      engineer.send(MESSAGES.repairIntent, null);
      await wait(REPAIR_TOOL.cooldownSeconds * 1000 + 100);
      expect(brickValue(observer, brick.index)).toBe(brick.maxIntegrity - 5);
      expect(brickValue(observer, neighbor.index)).toBe(neighbor.maxIntegrity - neighborDamage + REPAIR_TOOL.integrityPerUse);
      engineer.send(MESSAGES.pose, { ...pose, x, z: z + distance, yaw: Math.PI });
      engineer.send(MESSAGES.repairIntent, target);
      await expect.poll(() => engineer.state.players.get(engineer.sessionId)?.yaw).toBeCloseTo(Math.PI);
      expect(brickValue(observer, brick.index)).toBe(brick.maxIntegrity - 5);
      engineer.send(MESSAGES.pose, { ...pose, x, z: z + distance, pitch: Math.atan2(y - EYE_HEIGHT, distance) });
      engineer.send(MESSAGES.repairIntent, target);
      await expect.poll(() => brickValue(observer, brick.index)).toBe(brick.maxIntegrity);
      expect(brickValue(observer, neighbor.index)).toBe(neighbor.maxIntegrity - 5);
      await wait(REPAIR_TOOL.cooldownSeconds * 1000 + 100);
      // A stale anchor from a crosshair sweep repairs the aimed area, never the remote brick.
      engineer.send(MESSAGES.repairIntent, { kind: "brick", id: distant.index });
      await expect.poll(() => brickValue(observer, neighbor.index)).toBe(neighbor.maxIntegrity);
      expect(progress).toHaveLength(3);
      expect(progress.at(-1)?.integrity).toBe(progress.at(-1)?.maximum);
      expect(brickValue(observer, distant.index)).toBe(distant.maxIntegrity - damage);
    } finally {
      await observer.leave();
      await engineer.leave();
    }
  });

  it("shares a server-confirmed binocular spot only with the spotter and teammates", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const recon = await client.create<GameState>(GAME_ROOM);
    const ally = await client.joinById<GameState>(recon.roomId);
    const enemy = await client.joinById<GameState>(recon.roomId);
    const rooms = [recon, ally, enemy];
    const spots = [[], [], []] as BinocularSpot[][];
    rooms.forEach((room, index) => {
      room.onMessage("*", () => {});
      room.onMessage(MESSAGES.binocularSpot, (spot) => spots[index].push(spot));
    });
    try {
      const local = matchMaker.getLocalRoomById(recon.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      local.state.players.get(recon.sessionId)!.team = 1;
      local.state.players.get(ally.sessionId)!.team = 1;
      local.state.players.get(enemy.sessionId)!.team = 2;
      recon.send(MESSAGES.pose, { ...pose, x: 0, z: 11 });
      ally.send(MESSAGES.pose, { ...pose, x: 4, z: 11 });
      enemy.send(MESSAGES.pose, { ...pose, x: 0, z: 8 });
      recon.send(MESSAGES.setClassLoadout, { classId: "recon", toolOptionIds: ["proximity-bomb-kit"] });
      await expect.poll(() => recon.state.players.get(enemy.sessionId)?.z).toBe(8);
      await expect.poll(() => recon.state.players.get(recon.sessionId)?.classId).toBe("recon");
      recon.send(MESSAGES.useClassTool, { requestId: "spot", toolOptionId: "binoculars" });
      await expect.poll(() => spots[1][0]?.targetId).toBe(enemy.sessionId);
      expect(spots[0]).toEqual([{ targetId: enemy.sessionId, position: { x: 0, y: 0, z: 8 }, remainingMs: 30_000 }]);
      expect(spots[2]).toEqual([]);
      const snapshots: (SessionSnapshot | undefined)[] = [];
      rooms.forEach((room, index) => {
        room.onMessage(SESSION_MESSAGES.snapshot, (value) => { snapshots[index] = value; });
        room.send(SESSION_MESSAGES.synchronize, {});
      });
      await expect.poll(() => snapshots[2]?.spots).toEqual([]);
      expect(snapshots[1]?.spots[0]).toMatchObject({ targetId: enemy.sessionId, position: { x: 0, y: 0, z: 8 } });
      expect(snapshots[1]?.spots[0].remainingMs).toBeLessThan(30_000);
    } finally {
      await Promise.all(rooms.map((room) => room.leave()));
    }
  });

  it("locks artillery targeting, releases its operator and automatically fires impact shells through depletion", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const support = await client.create<GameState>(GAME_ROOM);
    const observer = await client.joinById<GameState>(support.roomId);
    const explosions: { x: number; y: number; z: number }[] = [];
    const depleted: { x: number; y: number; z: number }[] = [];
    observer.onMessage(MESSAGES.explosion, (message) => explosions.push(message));
    observer.onMessage(MESSAGES.deployableDepleted, (message) => depleted.push(message));
    for (const room of [support, observer]) room.onMessage("*", () => {});
    try {
      support.send(MESSAGES.pose, { ...pose, x: 5, z: 12, pitch: -1 });
      observer.send(MESSAGES.pose, { ...pose, x: -12, z: 12 });
      support.send(MESSAGES.setClassLoadout, { classId: "support", toolOptionIds: ["compact-artillery"] });
      await expect.poll(() => support.state.players.get(support.sessionId)?.classId).toBe("support");
      support.send(MESSAGES.useClassTool, { requestId: "place-artillery", toolOptionId: "compact-artillery" });
      const device = () => observer.state.fieldTools.get(support.sessionId);
      await expect.poll(() => device()?.armed).toBe(true);
      expect(device()?.rounds).toBe(FIELD_TOOLS.artillery.rounds);
      expect(device()?.operator).toBe(support.sessionId);
      support.send(MESSAGES.pose, { ...pose, x: 12, z: 12, pitch: -0.45 });
      await expect.poll(() => support.state.players.get(support.sessionId)?.pitch).toBeCloseTo(-0.45);
      expect(support.state.players.get(support.sessionId)?.x).toBe(5);
      const request = { requestId: "fire-artillery", owner: support.sessionId, action: "target", yaw: 0, pitch: ARTILLERY.initialPitch };
      support.send(MESSAGES.artilleryAction, request);
      await expect.poll(() => device()?.warning).toBe(true);
      expect(device()?.operator).toBe("");
      expect(device()?.rounds).toBe(FIELD_TOOLS.artillery.rounds);
      expect(explosions).toHaveLength(0);
      const strike = { x: device()!.strikeX, z: device()!.strikeZ };
      support.send(MESSAGES.artilleryAction, request);
      await expect.poll(() => [...observer.state.projectiles.keys()].some((id) => id.startsWith("artillery-shell")),
        { timeout: FIELD_TOOLS.artillery.warningSeconds * 1000 + 2000 }).toBe(true);
      expect(device()?.rounds).toBe(FIELD_TOOLS.artillery.rounds - 1);
      await expect.poll(() => explosions.length, { timeout: 4000 }).toBeGreaterThanOrEqual(1);
      expect(explosions[0].x).toBeCloseTo(strike.x);
      expect(explosions[0].z).toBeCloseTo(strike.z);
      await expect.poll(() => device(), { timeout: FIELD_TOOLS.artillery.cooldown * FIELD_TOOLS.artillery.rounds * 1000 }).toBeUndefined();
      expect(depleted).toHaveLength(1);
      expect([...observer.state.projectiles.keys()].some((id) => id.startsWith("artillery-shell"))).toBe(true);
      await expect.poll(() => explosions.length, { timeout: ARTILLERY.flightSeconds * 1000 }).toBeGreaterThanOrEqual(FIELD_TOOLS.artillery.rounds);
      support.send(MESSAGES.pose, { ...pose, x: 5, z: 12, yaw: Math.PI / 2, pitch: -1 });
      await expect.poll(() => support.state.players.get(support.sessionId)?.yaw).toBeCloseTo(Math.PI / 2);
      support.send(MESSAGES.useClassTool, { requestId: "second-artillery", toolOptionId: "compact-artillery" });
      await expect.poll(() => device()?.operator).toBe(support.sessionId);
      expect(device()?.rounds).toBe(FIELD_TOOLS.artillery.rounds);
      expect(device()?.baseYaw).toBeCloseTo(Math.PI / 2);
      expect(device()?.aimYaw).toBeCloseTo(Math.PI / 2);
    } finally {
      await observer.leave();
      await support.leave();
    }
  }, 20000);

  it("picks up active artillery with E intent and preserves damage and spent ammo through carried relocation", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create<GameState>(GAME_ROOM);
    const ally = await client.joinById<GameState>(owner.roomId);
    const feedback: ArtilleryFeedback[] = [];
    for (const room of [owner, ally]) room.onMessage("*", () => {});
    ally.onMessage(MESSAGES.artilleryFeedback, (value) => feedback.push(value));
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing local room");
      owner.send(MESSAGES.pose, { ...pose, x: 5, z: 12, pitch: -1 });
      ally.send(MESSAGES.pose, { ...pose, x: 6.5, z: 12, pitch: -1 });
      owner.send(MESSAGES.setClassLoadout, { classId: "support", toolOptionIds: ["compact-artillery"] });
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.classId).toBe("support");
      local.state.players.get(owner.sessionId)!.team = 1;
      local.state.players.get(ally.sessionId)!.team = 2;
      owner.send(MESSAGES.useClassTool, { requestId: "deploy", toolOptionId: "compact-artillery" });
      const device = () => ally.state.fieldTools.get(owner.sessionId);
      await expect.poll(() => device()?.operator).toBe(owner.sessionId);
      ally.send(MESSAGES.artilleryAction, { requestId: "enemy", owner: owner.sessionId, action: "move" });
      await expect.poll(() => feedback.at(-1)?.reason).toBe("TEAMMATES ONLY");
      local.state.players.get(ally.sessionId)!.team = 1;
      ally.send(MESSAGES.artilleryAction, { requestId: "occupied", owner: owner.sessionId, action: "move" });
      await expect.poll(() => feedback.at(-1)?.reason).toBe("ARTILLERY OCCUPIED");
      owner.send(MESSAGES.artilleryAction, { requestId: "salvo", owner: owner.sessionId, action: "target", yaw: 0, pitch: ARTILLERY.initialPitch });
      await expect.poll(() => device()?.warning).toBe(true);
      await expect.poll(() => device()?.rounds, { timeout: FIELD_TOOLS.artillery.warningSeconds * 1000 + 2000 })
        .toBe(FIELD_TOOLS.artillery.rounds - 1);
      const shooter = ally.state.players.get(ally.sessionId)!;
      const origin = { x: shooter.x, y: shooter.y + EYE_HEIGHT, z: shooter.z };
      const offset = { x: device()!.x - origin.x, y: ARTILLERY.muzzleHeight / 2 - origin.y, z: device()!.z - origin.z };
      const length = Math.hypot(offset.x, offset.y, offset.z);
      ally.send(MESSAGES.shot, { weapon: 0, origin, direction: { x: offset.x / length, y: offset.y / length, z: offset.z / length } });
      await expect.poll(() => device()?.health).toBeLessThan(ARTILLERY.health);
      const health = device()!.health;
      const rounds = device()!.rounds;
      const originalX = device()!.x;
      ally.send(MESSAGES.artilleryAction, { requestId: "move", owner: owner.sessionId, action: "move" });
      await expect.poll(() => device()?.moving).toBe(true);
      expect(device()?.warning).toBe(false);
      expect(device()?.operator).toBe(ally.sessionId);
      const beforeWalking = ally.state.players.get(ally.sessionId)!.x;
      ally.send(MESSAGES.pose, { ...pose, x: beforeWalking + 1, z: 12, pitch: -1 });
      await expect.poll(() => ally.state.players.get(ally.sessionId)!.x).toBeGreaterThan(beforeWalking);
      expect(ally.state.players.get(ally.sessionId)?.crouching).toBe(false);
      await expect.poll(() => device()?.x).toBe(ally.state.players.get(ally.sessionId)!.x);
      ally.send(MESSAGES.artilleryAction, { requestId: "place", owner: owner.sessionId, action: "place" });
      await expect.poll(() => feedback.at(-1)?.requestId).toBe("place");
      expect(feedback.at(-1)?.ok).toBe(true);
      await expect.poll(() => device()?.moving).toBe(false);
      expect(device()?.x).not.toBe(originalX);
      expect(device()?.rounds).toBe(rounds);
      expect(device()?.health).toBe(health);
      expect(device()?.warning).toBe(false);
      expect(ally.state.players.get(ally.sessionId)?.crouching).toBe(true);
      ally.send(MESSAGES.artilleryAction, { requestId: "exit", owner: owner.sessionId, action: "exit" });
      await expect.poll(() => device()?.operator).toBe("");
    } finally { await ally.leave(); await owner.leave(); }
  });

  it("validates and replicates class tool loadouts and checks tool ownership", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.joinOrCreate(GAME_ROOM);
    const confirmed: ClassLoadoutConfirmedMessage[] = [];
    const loadoutRejected: { reason: string }[] = [];
    const validated: { requestId: string; toolOptionId: string }[] = [];
    const actionRejected: { requestId: string; reason: string }[] = [];
    room.onMessage(MESSAGES.classLoadoutConfirmed, (message) => confirmed.push(message));
    room.onMessage(MESSAGES.classLoadoutRejected, (message) => loadoutRejected.push(message));
    room.onMessage(MESSAGES.classToolValidated, (message) => validated.push(message));
    room.onMessage(MESSAGES.classToolRejected, (message) => actionRejected.push(message));

    try {
      await expect.poll(() => room.state.players?.get(room.sessionId)?.classId).toBe("assault");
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
        primaryWeaponId: "light-machine-gun",
        launcherId: "grenade-launcher",
      });

      room.send(MESSAGES.pose, { ...pose, x: 5, z: 12, pitch: -1 });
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

      for (const [primaryWeaponId, launcherId] of [["sidekick", "rocket-launcher"], ["assault-rifle", "arc-carbine"]]) {
        room.send(MESSAGES.setClassLoadout, { classId: "support", toolOptionIds: ["compact-artillery"], primaryWeaponId, launcherId });
      }
      await expect.poll(() => loadoutRejected.length).toBe(3);
      expect(player.primaryWeaponId).toBe("light-machine-gun");
      expect(player.launcherId).toBe("grenade-launcher");

    } finally {
      await room.leave();
    }
  });

  it("applies a guest's deployed Training Range loadout immediately and refills every ammo slot without respawning", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const host = await client.create<GameState>(GAME_ROOM);
    const guest = await client.joinById<GameState>(host.roomId);
    host.onMessage("*", () => {});
    guest.onMessage("*", () => {});
    const inventories: InventorySnapshot[] = [];
    guest.onMessage(SESSION_MESSAGES.inventory, (inventory: InventorySnapshot) => inventories.push(inventory));
    try {
      const local = matchMaker.getLocalRoomById(host.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative range");
      const actor = local.state.players.get(guest.sessionId)!;
      const weapons = local["firearmAmmo"].get(actor.id)!.getAll();
      const pose = { x: actor.x, y: actor.y, z: actor.z };
      actor.health = 63;
      for (const weapon of weapons) Object.assign(weapon, { ammo: 0, reserveAmmo: 0 });
      local["grenades"].set(actor.id, 0);
      local["stickyAmmo"].set(actor.id, 0);
      guest.send(MESSAGES.lockClassLoadout, {});
      const loadout = { classId: "recon", toolOptionIds: ["proximity-bomb-kit"],
        primaryWeaponId: "designated-marksman-rifle", launcherId: "rocket-launcher" };
      guest.send(MESSAGES.setClassLoadout, loadout);
      await expect.poll(() => host.state.players.get(actor.id)?.classId).toBe(loadout.classId);
      expect(actor).toMatchObject({ ...pose, health: 63, alive: true,
        primaryWeaponId: loadout.primaryWeaponId, launcherId: loadout.launcherId });
      expect(local["pendingClassLoadouts"].has(actor.id)).toBe(false);
      await expect.poll(() => inventories.at(-1)).toMatchObject({
        grenades: GRENADE_CAPACITY, stickyAmmo: STICKY_BOMB_CAPACITY,
        weapons: local["firearmAmmo"].get(actor.id)!.getAll().map(weapon => ({
          ammo: weapon.magazineSize, reserveAmmo: weapon.reserve, reloadTimer: 0,
        })),
      });
    } finally { await guest.leave(); await host.leave(); }
  });

  it.each([
    { classId: "medic", toolOptionIds: [], tool: "medical-kit", wrongVariant: "medical-kit-upgraded",
      capacity: MEDICAL_KIT.capacity.standard },
    { classId: "medic", toolOptionIds: ["medical-kit-upgraded"], tool: "medical-kit-upgraded", wrongVariant: "medical-kit",
      capacity: MEDICAL_KIT.capacity.upgraded },
    { classId: "support", toolOptionIds: ["compact-artillery"], tool: "ammo-supply-kit", wrongVariant: "ammo-supply-kit-upgraded",
      capacity: AMMO_CRATE.capacity.standard },
    { classId: "support", toolOptionIds: ["compact-artillery", "ammo-supply-kit-upgraded"], tool: "ammo-supply-kit-upgraded",
      wrongVariant: "ammo-supply-kit", capacity: AMMO_CRATE.capacity.upgraded },
  ])("authorizes built-in $tool independently of deployable slots and rejects the other variant", async ({
    classId, toolOptionIds, tool, wrongVariant, capacity,
  }) => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
    const rejections: { requestId: string; reason: string }[] = [];
    room.onMessage("*", () => {});
    room.onMessage(MESSAGES.classToolRejected, (message) => rejections.push(message));
    try {
      room.send(MESSAGES.setClassLoadout, { classId, toolOptionIds });
      room.send(MESSAGES.pose, { ...pose, x: -10, z: 12 });
      await expect.poll(() => room.state.players.get(room.sessionId)?.classId).toBe(classId);
      room.send(MESSAGES.lockClassLoadout, {});
      room.send(MESSAGES.useClassTool, { requestId: "wrong-variant", toolOptionId: wrongVariant });
      await expect.poll(() => rejections).toContainEqual({ requestId: "wrong-variant", reason: "TOOL_NOT_EQUIPPED" });
      room.send(MESSAGES.useClassTool, { requestId: "builtin-pack", toolOptionId: tool });
      const packs = classId === "medic" ? room.state.medicalKits : room.state.ammoCrates;
      await expect.poll(() => packs.size).toBe(1);
      expect([...packs.values()][0]).toMatchObject({ ownerId: room.sessionId, capacity, remaining: capacity, holder: "" });
      room.send(MESSAGES.useClassTool, { requestId: "second-pack", toolOptionId: tool });
      await expect.poll(() => rejections).toContainEqual({ requestId: "second-pack", reason: "KIT_ALREADY_DEPLOYED" });
      expect(packs.size).toBe(1);
      if (classId === "support") expect([...room.state.players.get(room.sessionId)!.toolOptionIds]).toContain("compact-artillery");
    } finally {
      await room.leave();
    }
  });

  it("applies server-validated damage, death and respawn", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const victim = await client.joinById(shooter.roomId);
    const hits: { damage: number; health: number; killed: boolean }[] = [];
    const knockoffs: WeaponEffectMessage[] = [];
    const deaths: { victim: string; killer: string }[] = [];
    const respawns: { id: string }[] = [];
    shooter.onMessage(MESSAGES.hit, (message) => hits.push(message));
    victim.onMessage(MESSAGES.weaponEffect, (effect: WeaponEffectMessage) => {
      if (effect.kind === "helmet-knockoff") knockoffs.push(effect);
    });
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
    expect(hits).toEqual([{ victim: victim.sessionId, damage: expect.any(Number), health: expect.any(Number), killed: false }]);
    expect(hits[0].damage).toBeGreaterThanOrEqual(WEAPON_RULES[0].damage * (1 - 0.85));
    expect(hits[0].damage).toBeLessThanOrEqual(WEAPON_RULES[0].damage * (1 - 0.65));
    expect(hits[0].health).toBeCloseTo(PLAYER_MAX_HEALTH - hits[0].damage);
    expect(shooter.state.players.get(victim.sessionId)).toMatchObject({ helmetEquipped: false, downed: false });
    expect(knockoffs).toEqual([expect.objectContaining({
      kind: "helmet-knockoff", shooterId: shooter.sessionId, target: victim.sessionId, classId: "assault",
      point: expect.objectContaining({ z: 5 }), direction: expect.objectContaining({ z: 0 }),
    })]);
    const knockoff = knockoffs[0];
    if (knockoff.kind !== "helmet-knockoff") throw new Error("Missing helmet knockoff");
    expect(knockoff.point.y).toBeLessThan(EYE_HEIGHT);
    expect(knockoff.direction.x).toBeCloseTo(1);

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
    expect(knockoffs).toHaveLength(1);
    expect(shooter.state.players.get(shooter.sessionId)).toMatchObject({ kills: 1, damageDealt: PLAYER_MAX_HEALTH });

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
    expect(shooter.state.players.get(shooter.sessionId)?.kills).toBe(1);
    expect(respawns).toHaveLength(1);
    expect(downed).toMatchObject({ alive: true, downed: false, health: PLAYER_MAX_HEALTH, deaths: 1, helmetEquipped: true });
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
      reviver.send(MESSAGES.setClassLoadout, { classId: "medic", toolOptionIds: [] });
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

      const downScore = Math.floor(CONTRIBUTION_WEIGHTS.kills + PLAYER_MAX_HEALTH * CONTRIBUTION_WEIGHTS.damageDealt);
      expect(reviver.state.players.get(reviver.sessionId)).toMatchObject({
        kills: 1, revivedEnemyDowns: 0, contributionScore: downScore,
      });
      await wait(300);
      expect(reviveStatuses).toHaveLength(0);
      reviver.send(MESSAGES.reviveIntent, { victimId: victim.sessionId });
      await wait(1000);
      expect(reviveStatuses.some((status) => status.active && status.progressSeconds > 0)).toBe(true);
      attacker.send(MESSAGES.shot, shot(0, -10));
      await wait(250);
      expect(reviver.state.players.get(reviver.sessionId)).toMatchObject({ helmetEquipped: false, downed: false });
      expect(reviver.state.players.get(reviver.sessionId)!.health).toBeLessThan(PLAYER_MAX_HEALTH);
      expect(reviveStatuses).toContainEqual(expect.objectContaining({ active: false, reason: "damaged" }));
      await wait(2100);
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({
        alive: true, downed: true, health: 0,
      });

      expect(reviveStatuses.at(-1)).toMatchObject({ active: false, reason: "damaged" });
      expect(reviver.state.players.get(reviver.sessionId)?.contributionScore).toBe(downScore);
      reviver.send(MESSAGES.reviveIntent, { victimId: victim.sessionId });
      await expect.poll(() => revived.length, { timeout: 3500 }).toBe(1);
      await expect.poll(() => victim.state.players.get(victim.sessionId)?.downed).toBe(false);
      await expect.poll(() => victim.state.players.get(reviver.sessionId)?.revives).toBe(1);
      expect(victim.state.players.get(reviver.sessionId)).toMatchObject({
        damageDealt: PLAYER_MAX_HEALTH, kills: 1, revivedEnemyDowns: 1,
        contributionScore: Math.floor(downScore - CONTRIBUTION_WEIGHTS.kills * 0.25 + CONTRIBUTION_WEIGHTS.revives),
      });
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({
        alive: true, downed: false, health: 80, deaths: 0, helmetEquipped: false,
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
      reviver.send(MESSAGES.setClassLoadout, { classId: "medic", toolOptionIds: [] });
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

      reviver.send(MESSAGES.reviveIntent, { victimId: victim.sessionId });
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

  it("revives a checkpoint bot only while E intent is held and validates teammates", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(CHECKPOINT_ROOM);
    room.onMessage("*", () => {});
    const statuses: { active: boolean; progressSeconds: number; reason?: string }[] = [];
    room.onMessage(MESSAGES.reviveStatus, (status) => statuses.push(status));
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      const host = local.state.players.get(room.sessionId)!;
      const ally = [...local.state.players.values()].find((actor) => actor.bot && actor.team === host.team)!;
      const enemy = [...local.state.players.values()].find((actor) => actor.team !== host.team)!;
      Object.assign(host, { x: 0, y: 0, z: 0 });
      Object.assign(ally, { x: 1, y: 0, z: 0 });
      Object.assign(enemy, { x: -1, y: 0, z: 0 });
      downPlayerState(ally);
      downPlayerState(enemy);
      local.state.round.active = true;
      local["tickPlayerLifecycle"](4);
      expect(ally).toMatchObject({ alive: true, downed: true, deaths: 0 });
      expect(statuses).toHaveLength(0);
      for (const classId of ["assault", "support", "engineer", "recon"] as const) {
        room.send(MESSAGES.setClassLoadout, {
          classId, toolOptionIds: [...getDefaultSoldierLoadout(classId).defaultToolOptionIds],
        });
        await expect.poll(() => host.classId).toBe(classId);
        const count = statuses.length;
        room.send(MESSAGES.reviveIntent, { victimId: ally.id });
        await expect.poll(() => statuses.length).toBe(count + 1);
        expect(statuses.at(-1)?.reason).toBe("medic-required");
        expect(local["reviveTargets"].size).toBe(0);
      }
      room.send(MESSAGES.setClassLoadout, { classId: "medic", toolOptionIds: [] });
      await expect.poll(() => host.classId).toBe("medic");
      room.send(MESSAGES.reviveIntent, { victimId: enemy.id });
      await expect.poll(() => statuses.at(-1)?.reason).toBe("invalid-target");
      room.send(MESSAGES.reviveIntent, { victimId: ally.id });
      await expect.poll(() => statuses.at(-1)?.active).toBe(true);
      local["tickPlayerLifecycle"](1);
      room.send(MESSAGES.reviveIntent, { victimId: null });
      await expect.poll(() => statuses.at(-1)?.reason).toBe("released");
      local["tickPlayerLifecycle"](REVIVE_DURATION_SECONDS);
      expect(ally.downed).toBe(true);
      room.send(MESSAGES.reviveIntent, { victimId: ally.id });
      await expect.poll(() => statuses.at(-1)?.active).toBe(true);
      local["tickPlayerLifecycle"](REVIVE_DURATION_SECONDS - 0.2);
      expect(ally.downed).toBe(true);
      room.send(MESSAGES.reviveIntent, { victimId: ally.id });
      await wait(50);
      local["tickPlayerLifecycle"](0.3);
      expect(ally).toMatchObject({ alive: true, downed: false, health: REVIVE_HEALTH, deaths: 0 });
    } finally { await room.leave(); }
  });

  it.each(["medic", "support", "engineer", "recon", "assault"] as const)(
    "includes the selected %s loadout atomically in the next spawn after death", async (classId) => {
      const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
      room.onMessage("*", () => {});
      const spawns: import("../../shared/protocol.js").RespawnedMessage[] = [];
      const confirmations: ClassLoadoutConfirmedMessage[] = [];
      room.onMessage(MESSAGES.respawned, (message) => spawns.push(message));
      room.onMessage(MESSAGES.classLoadoutConfirmed, (message) => confirmations.push(message));
      try {
        const local = matchMaker.getLocalRoomById(room.roomId);
        if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
        const player = local.state.players.get(room.sessionId)!;
        const initial = classId === "assault" ? "engineer" : "assault";
        room.send(MESSAGES.setClassLoadout, {
          classId: initial, toolOptionIds: [...getDefaultSoldierLoadout(initial).defaultToolOptionIds],
        });
        room.send(MESSAGES.lockClassLoadout, {});
        await expect.poll(() => local["classLoadoutLocked"].has(player.id)).toBe(true);
        downPlayerState(player);
        local["finishPlayerDeath"](player, "");
        await expect.poll(() => room.state.players.get(player.id)?.alive).toBe(false);
        const defaults = getDefaultSoldierLoadout(classId);
        const loadout = { classId, toolOptionIds: [...defaults.defaultToolOptionIds],
          primaryWeaponId: defaults.primaryWeaponId, launcherId: "rocket-launcher" };
        room.send(MESSAGES.setClassLoadout, loadout);
        await expect.poll(() => confirmations.at(-1)).toEqual({ ...loadout, pendingRespawn: true });
        local["respawn"](player.id);
        await expect.poll(() => spawns.length).toBe(1);
        expect(spawns[0]).toMatchObject({ id: player.id, loadout });
        await expect.poll(() => room.state.players.get(player.id)?.classId).toBe(classId);
        expect(local["firearmAmmo"].get(player.id)?.getAll()[0].ammo)
          .toBe(WEAPON_CATALOGUE.find((weapon) => weapon.id === defaults.primaryWeaponId)?.magazineSize);
      } finally { await room.leave(); }
    },
  );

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
      const healthAfterHit = victim.state.players.get(victim.sessionId)!.health;
      expect(healthAfterHit).toBeLessThan(PLAYER_MAX_HEALTH);
      expect(victim.state.bricks.size).toBe(0);
      expect(effects[0]).toMatchObject({ kind: "firearm-launch", slot: 0 });
      expect(effects[1].kind).toBe("firearm");
      if (effects[1].kind !== "firearm") throw new Error("Missing firearm effect");
      expect(effects[1].end.z).toBeCloseTo(2.55);
      expect(effects[2]).toMatchObject({
        kind: "firearm-impact", target: victim.sessionId, origin: shot.origin,
      });
      victim.send(MESSAGES.pose, { ...pose, x: 8.5, z: 0 });
      await wait(200);
      shooter.send(MESSAGES.shot, { ...shot, weapon: 1 });
      await wait(200);
      expect(hits).toHaveLength(1);
      expect(victim.state.players.get(victim.sessionId)!.health).toBe(healthAfterHit);
      const brick = brickAt("test-wall-north", 8.5, EYE_HEIGHT);
      expect(brickValue(victim, brick.index)).toBe(brick.maxIntegrity - firearmBrickDamage(WEAPON_RULES[1].damage));
      expect(victim.state.bricks.size).toBe(1);
      expect(fractures).toHaveLength(1);
      expect(fractures[0].z).toBeCloseTo(1.2);
      expect(fractures[0].changes).toEqual(expect.arrayContaining([
        expect.objectContaining({ index: brick.index, value: brick.maxIntegrity - firearmBrickDamage(WEAPON_RULES[1].damage) }),
      ]));
      expect(effects).toHaveLength(7);
      expect(effects[6]).toMatchObject({ kind: "surface-impact", damage: WEAPON_RULES[1].damage });
      expect(effects[3].kind).toBe("helmet-knockoff");
      expect(effects[4]).toMatchObject({ kind: "firearm-launch", slot: 1 });
      expect(effects[5].kind).toBe("firearm");
      if (effects[5].kind !== "firearm") throw new Error("Missing firearm effect");
      expect(effects[5].end.z).toBeCloseTo(1.2);
      expect(ownEffects).toEqual(effects);
    } finally {
      await shooter.leave();
      await victim.leave();
    }
  });

  it("waits for the bullet to travel, passing through a downed actor without shortening bleedout", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create<GameState>(GAME_ROOM);
    const downed = await client.joinById<GameState>(shooter.roomId);
    const standing = await client.joinById<GameState>(shooter.roomId);
    const effects: WeaponEffectMessage[] = [];
    for (const room of [shooter, downed, standing]) room.onMessage("*", () => {});
    shooter.onMessage(MESSAGES.weaponEffect, (effect) => effects.push(effect));
    try {
      const local = matchMaker.getLocalRoomById(shooter.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      local.setSimulationInterval();
      const attacker = local.state.players.get(shooter.sessionId)!;
      const casualty = local.state.players.get(downed.sessionId)!;
      const victim = local.state.players.get(standing.sessionId)!;
      Object.assign(attacker, { x: -10, z: 12 });
      Object.assign(casualty, { x: -10, z: 11, downed: true, health: 0, bleedoutRemaining: 8 });
      Object.assign(victim, { x: -10, z: 10 });
      shooter.send(MESSAGES.shot, {
        weapon: 0, origin: { x: -10, y: 1, z: 12 }, direction: { x: 0, y: 0, z: -1 },
      });
      await expect.poll(() => effects).toMatchObject([{ kind: "firearm-launch", slot: 0 }]);
      expect(victim.health).toBe(PLAYER_MAX_HEALTH);
      local["stepFirearmProjectiles"](0.005);
      expect(victim.health).toBe(PLAYER_MAX_HEALTH);
      local["stepFirearmProjectiles"](0.01);
      await expect.poll(() => effects).toMatchObject([
        { kind: "firearm-launch" },
        { kind: "firearm" },
        { kind: "firearm-impact", target: standing.sessionId },
      ]);
      expect(victim.health).toBe(PLAYER_MAX_HEALTH - WEAPON_RULES[0].damage);
      expect(casualty).toMatchObject({ alive: true, downed: true, health: 0, bleedoutRemaining: 8 });
    } finally {
      await standing.leave();
      await downed.leave();
      await shooter.leave();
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
      // Blast tuning may destroy the full wall section; the breach is verified by the target brick and shot-through checks below.
      expect(fractures).toHaveLength(1);
      expect(fractures[0].strength).toBeGreaterThan(0);
      await late.connect();
      await wait(450);
      expect(lateBricks).toEqual(new Map([...shooter.state.bricks].map(([key, value]) => [Number(key), value])));
      expect(lateFractures).toEqual([]);
      shooter.send(MESSAGES.shot, shot);
      await wait(250);
      expect(victim.state.players.get(victim.sessionId)).toMatchObject({ helmetEquipped: false, downed: false });
      expect(victim.state.players.get(victim.sessionId)!.health).toBeLessThan(PLAYER_MAX_HEALTH);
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
    const explosions: ExplosionMessage[] = [];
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
      expect(explosions.map(({ visualPreset }) => visualPreset)).toEqual(["launcher", "launcher"]);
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

  it("clears the last footing of a hard collapse and syncs a larger gentle remnant to a late joiner", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM);
    const lateBricks = new Map<number, number>();
    const lateRubble = new Set<string>();
    const late = new NetworkClient(`http://localhost:${PORT}`, {
      onBricks: (updates) => {
        for (const { index, value } of updates) lateBricks.set(index, value);
      },
      onRubble: (id) => lateRubble.add(id),
      onRubbleRemove: (id) => lateRubble.delete(id),
    });
    const fractures: FractureMessage[] = [];
    room.onMessage(MESSAGES.fracture, (message) => fractures.push(message));
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing local room");
      const building = ARENA_BRICKS.filter((brick) => brick.componentId.startsWith("building-left"));
      const grounded = building.filter((brick) => brick.grounded);
      const footing = grounded.find(({ componentId }) => componentId.endsWith("support-nw"))!;
      local.damageBricks(grounded.filter(({ index }) => index !== footing.index).map(({ index }) => ({ index, damage: 999 })),
        { x: -12, y: 1, z: -9 }, 7);
      await wait(150);
      const roof = building.filter((brick) => brick.componentId === "building-left-roof");
      expect(local.boxes.isBrickIntact(footing.index)).toBe(false);
      expect(brickValue(room, footing.index)).toBe(BRICK_DESTROYED);
      expect(fractures[0]?.collapses).toContainEqual({ brick: expect.any(Number), x: expect.any(Number), z: expect.any(Number) });
      expect(fractures[0].collapses?.some(({ x, z }) => x > 0 && z > 0)).toBe(true);
      expect(roof.every((brick) => brickValue(room, brick.index) === BRICK_DETACHED)).toBe(true);
      expect(roof.every((brick) => !local.boxes!.isBrickIntact(brick.index))).toBe(true);
      const otherRoof = ARENA_BRICKS.filter((brick) => brick.componentId === "building-right-roof");
      expect(otherRoof.every((brick) => room.state.bricks.get(String(brick.index)) === undefined)).toBe(true);

      const marker = ARENA_BRICKS.filter(({ componentId }) => componentId === "arena-marker--9");
      const [x, y, z] = marker[0].position;
      local["publishBrickChanges"](local.bricks.detach(marker.map(({ index }) => index)), { x, y, z }, 1);
      await expect.poll(() => [...room.state.rubble.values()].map(({ source }) => source), { timeout: 3000 })
        .toEqual([marker[0].index]);
      const [id, chunk] = [...room.state.rubble][0];
      await late.connect();
      await expect.poll(() => roof.every((brick) => lateBricks.get(brick.index) === BRICK_DETACHED)).toBe(true);
      expect(lateBricks.get(footing.index)).toBe(BRICK_DESTROYED);
      await expect.poll(() => lateRubble.has(id)).toBe(true);
      local["resolveFirearmRay"]({ x: chunk.x, y: chunk.y + 0.8, z: chunk.z }, { x: 0, y: -1, z: 0 },
        1, { damage: 120, boxImpulse: 0 }, room.sessionId);
      await expect.poll(() => lateRubble.has(id)).toBe(false);
      expect(room.state.rubble.has(id)).toBe(false);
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
    const explosions: ExplosionMessage[] = [];
    room.onMessage(MESSAGES.explosion, (position) => explosions.push(position));
    try {
      room.send(MESSAGES.pose, { ...pose, x: 0, z: 11 });
      await expect.poll(() => room.state.players.get(room.sessionId)?.z).toBe(11);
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
      await expect.poll(() => explosions.length).toBe(1);
      expect(explosions[0].visualPreset).toBe("launcher");
      const health = () => room.state.players.get(room.sessionId)!.health;
      await expect.poll(health).toBeLessThan(PLAYER_MAX_HEALTH);
      expect(health()).toBeGreaterThanOrEqual(90);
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

  it("detonates an explosive barrel after three server-validated Sidekick shots for every client", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const shooter = await client.create(GAME_ROOM);
    const observer = await client.joinById(shooter.roomId);
    const hits: { id: string; health?: number }[] = [];
    const seen: ExplosionMessage[] = [];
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
      expect(hits).toEqual([expect.objectContaining({ id: "barrel-explosive-1", health: EXPLOSIVE_BARREL.maxHealth - 100 })]);
      const burningBarrel = observer.state.boxes.get("barrel-explosive-1");
      if (!burningBarrel) throw new Error("Missing replicated barrel");
      expect(burningBarrel).toMatchObject({ active: true, burning: true });
      const firstFuse = burningBarrel.burnFuseTenths;
      expect(firstFuse).toBeGreaterThan(0);
      await expect.poll(() => burningBarrel.burnFuseTenths).toBeLessThan(firstFuse);
      shooter.send(MESSAGES.shot, shot);
      await wait(300);
      expect(hits[1]).toMatchObject({ id: "barrel-explosive-1", health: EXPLOSIVE_BARREL.maxHealth - 200 });
      expect(seen).toHaveLength(0);
      shooter.send(MESSAGES.shot, shot);
      await expect.poll(() => seen.length, { timeout: 4500 }).toBe(3);
      expect(hits[2]).toMatchObject({ id: "barrel-explosive-1", health: 0 });
      expect(seen.map((event) => event.visualPreset)).toEqual(["barrel", "barrel", "barrel"]);
      expect(seen.every((event) => event.impulseMultiplier === EXPLOSIVE_BARREL.blastImpulseMultiplier)).toBe(true);
      expect(seen[0].x).toBeCloseTo(7.5, 0);
      for (const id of ["barrel-explosive-1", "barrel-explosive-2", "barrel-explosive-3"]) {
        await expect.poll(() => observer.state.boxes.get(id)).toMatchObject({ active: false, burning: false, burnFuseTenths: 0 });
      }
      expect(observer.state.boxes.get("barrel-wood-1")!.active).toBe(true);
    } finally {
      await observer.leave();
      await shooter.leave();
    }
  });

  it("syncs server-owned targets and lets players shoot them", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const room = await client.create(GAME_ROOM, { scenario: "legacy-targets" });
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
    const host = await client.create(GAME_ROOM);
    const occupants = [host];
    try {
      for (let i = 1; i < MAX_PLAYERS; i += 1) occupants.push(await client.joinById(host.roomId));
      await expect(client.joinById(host.roomId)).rejects.toThrow();
    } finally {
      await Promise.all(occupants.map((room) => room.leave()));
    }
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
      expect(Math.abs(deployed.qw)).toBeLessThan(0.99);
      mover.send(MESSAGES.pose, { ...pose, x: deployed.x - 0.5, y: 0, z: deployed.z });
      await wait(100);
      expect(owner.state.explosives.get(deployed.id)).toMatchObject({
        ownerId: owner.sessionId,
        lifecycle: "placed",
        placementMode: "surface-attached",
        qx: deployed.qx,
        qy: deployed.qy,
        qz: deployed.qz,
        qw: deployed.qw,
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

  it("authoritatively deploys, moves and preserves medical stock across small repeat top-ups for both clients", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create(GAME_ROOM);
    const mover = await client.joinById(owner.roomId);
    const effectsA: unknown[] = [];
    const effectsB: unknown[] = [];
    const rejected: { reason: string }[] = [];
    const feedback: (MedicalKitFeedback | null)[] = [];
    const ownerFeedback: (MedicalKitFeedback | null)[] = [];
    const pickups: unknown[] = [];
    const ownerPickups: unknown[] = [];
    owner.onMessage(MESSAGES.medicalKitDepleted, (effect) => effectsA.push(effect));
    mover.onMessage(MESSAGES.medicalKitDepleted, (effect) => effectsB.push(effect));
    mover.onMessage(MESSAGES.classToolRejected, (result) => rejected.push(result));
    owner.onMessage(MESSAGES.classToolRejected, (result) => rejected.push(result));
    mover.onMessage(MESSAGES.medicalKitFeedback, (status) => feedback.push(status));
    owner.onMessage(MESSAGES.medicalKitFeedback, (status) => ownerFeedback.push(status));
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
      expect(mover.state.medicalKits.get(kit.id)).toMatchObject({ ownerId: owner.sessionId, remaining: MEDICAL_KIT.capacity.standard });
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
      Object.assign(moverState, { x: kit.x, y: kit.y, z: kit.z, health: 95 });
      await vi.waitFor(() => {
        Object.assign(moverState, { x: kit.x, y: kit.y, z: kit.z });
        expect(mover.state.players.get(mover.sessionId)!.health).toBe(PLAYER_MAX_HEALTH);
        expect(owner.state.medicalKits.get(kit.id)?.remaining).toBeCloseTo(MEDICAL_KIT.capacity.standard - 5);
      }, { timeout: 2000, interval: 25 });
      expect(mover.state.medicalKits.get(kit.id)?.supplyFraction).toBeCloseTo((MEDICAL_KIT.capacity.standard - 5) / MEDICAL_KIT.capacity.standard);
      await expect.poll(() => mover.state.players.get(owner.sessionId)?.healingDone).toBeCloseTo(5);
      expect(feedback.find((status) => status?.state === "healing" && status.origin)?.origin)
        .toMatchObject({ x: expect.any(Number), y: expect.any(Number), z: expect.any(Number) });
      expect(ownerFeedback.some((status) => status?.origin)).toBe(false);
      expect(effectsA).toHaveLength(0);
      expect(effectsB).toHaveLength(0);
      moverState.health = PLAYER_MAX_HEALTH - 2;
      await vi.waitFor(() => {
        Object.assign(moverState, { x: kit.x, y: kit.y, z: kit.z });
        expect(mover.state.players.get(mover.sessionId)!.health).toBe(PLAYER_MAX_HEALTH);
        expect(owner.state.medicalKits.get(kit.id)?.remaining).toBeCloseTo(MEDICAL_KIT.capacity.standard - 7);
      }, { timeout: 3000, interval: 25 });
      expect(feedback).toContainEqual(expect.objectContaining({ state: "healing" }));
      expect(feedback).toContainEqual(expect.objectContaining({ state: "full" }));
    } finally {
      await owner.leave();
      await mover.leave();
    }
  });

  it.each(["standard", "upgraded"] as const)("proportionally resupplies from a %s ammunition crate and replicates portability and repeat use", async (variant) => {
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
      owner.send(MESSAGES.setClassLoadout, { classId: "support", primaryWeaponId: "arc-carbine", toolOptionIds: [toolOptionId] });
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
      expect(mover.state.ammoCrates.get(crate.id)).toMatchObject({ capacity: AMMO_CRATE.capacity[variant], ownerId: owner.sessionId });
      expect(rejections).toContainEqual(expect.objectContaining({ reason: "TOOL_NOT_EQUIPPED" }));
      owner.send(MESSAGES.useClassTool, { requestId: "duplicate-ammo", toolOptionId });
      await wait(100);
      expect(rejections).toContainEqual(expect.objectContaining({ reason: "KIT_ALREADY_DEPLOYED" }));
      expect(suppliesC).toEqual([]);
      expect(suppliesB).toEqual([]);
      expect(local.state.ammoCrates.get(crate.id)?.remaining).toBe(AMMO_CRATE.capacity[variant]);
      mover.send(MESSAGES.grabAmmoCrate, { id: "missing", requestId: "missing-crate" });
      mover.send(MESSAGES.grabAmmoCrate, { id: crate.id, requestId: "grab-ammo" });
      await wait(100);
      expect(pickups).toEqual([{ requestId: "missing-crate", result: "unavailable" }, { requestId: "grab-ammo", result: "picked-up" }]);
      expect(owner.state.ammoCrates.get(crate.id)).toMatchObject({ ownerId: owner.sessionId, holder: mover.sessionId });
      await wait(60);
      expect(suppliesB).toEqual([]);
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
        owner.send(MESSAGES.selectWeapon, { weapon: 0 });
        await wait(WEAPON_CATALOGUE[0].reloadTime * 1000 + 150);
      }
      Object.assign(local.state.players.get(third.sessionId)!, { x: 10 });
      expect(suppliesC).toEqual([]);
      nearby(owner);
      await expect.poll(() => suppliesA.some(({ result, progress }) => result === "charging" && (progress ?? 0) > 0)).toBe(true);
      expect(suppliesA.some(({ result }) => result === "resupplied")).toBe(false);
      Object.assign(local.state.players.get(owner.sessionId)!, { x: 10 });
      await expect.poll(() => suppliesA.at(-1)?.result).toBe("interrupted");
      nearby(owner); nearby(mover);
      await expect.poll(() => suppliesA.some(({ result, progress }, index) =>
        suppliesA[index - 1]?.result === "interrupted" && result === "charging" && progress === 0)).toBe(true);
      await expect.poll(() => [...suppliesA, ...suppliesB].filter(({ result }) => result === "resupplied").length,
        { timeout: (AMMO_CRATE.chargeSeconds + 2) * 1000 }).toBe(2);
      const successes = [...suppliesA, ...suppliesB].filter((message) => message.result === "resupplied");
      expect(successes, JSON.stringify({ suppliesA, suppliesB, x: crate.x, y: crate.y, z: crate.z }))
        .toHaveLength(2);
      for (const success of successes) {
        expect(success.reserves).toEqual(PERSONAL_WEAPONS.map((weapon) => weapon.reserve));
        expect(success.origin?.x).toBeCloseTo(crate.x);
        expect(success.origin?.z).toBeCloseTo(crate.z);
      }
      expect([...suppliesA, ...suppliesB, ...suppliesC].some(({ result, origin }) => result !== "resupplied" && origin)).toBe(false);
      expect(suppliesB.find(({ result }) => result === "resupplied")?.stickyAmmo).toBe(STICKY_BOMB_CAPACITY);
      await expect.poll(() => mover.state.players.get(owner.sessionId)?.ammoSupplied).toBe(2);
      expect(suppliesA.find(({ result }) => result === "resupplied")?.stickyAmmo).toBeUndefined();
      const roundsPerLoadout = PERSONAL_WEAPONS.reduce((total, weapon) => total + weapon.reserve, 0) +
        STICKY_BOMB_CAPACITY + GRENADE_CAPACITY;
      const remaining = AMMO_CRATE.capacity[variant] - 3 / roundsPerLoadout;
      await expect.poll(() => mover.state.ammoCrates.get(crate.id)?.remaining).toBeCloseTo(remaining);
      expect(mover.state.ammoCrates.get(crate.id)?.supplyFraction).toBeCloseTo(remaining / AMMO_CRATE.capacity[variant]);
      const ownerState = local.state.players.get(owner.sessionId)!;
      owner.send(MESSAGES.shot, { weapon: 0, origin: { x: ownerState.x, y: EYE_HEIGHT, z: ownerState.z }, direction: { x: 0, y: 1, z: 0 } });
      owner.send(MESSAGES.reloadWeapon, { weapon: 0 });
      await expect.poll(() => suppliesA.filter(({ result }) => result === "resupplied").length,
        { timeout: (WEAPON_CATALOGUE[0].reloadTime + AMMO_CRATE.chargeSeconds + 2) * 1000 }).toBe(2);
      await expect.poll(() => mover.state.ammoCrates.get(crate.id)?.remaining).toBeCloseTo(remaining - 1 / roundsPerLoadout);
      expect(burstsA).toHaveLength(0);
      expect(burstsB).toHaveLength(0);
      await owner.leave();
      await wait(100);
      expect(mover.state.ammoCrates.size).toBe(0);
    } finally {
      if (owner.connection.isOpen) await owner.leave();
      await mover.leave();
      await third.leave();
    }
  }, 15_000);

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

  it.each(["rocket-launcher", "grenade-launcher"])("replicates the equipped %s on its airborne round", async (launcherId) => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
    room.onMessage("*", () => {});
    try {
      const defaults = getDefaultSoldierLoadout("assault");
      room.send(MESSAGES.setClassLoadout, {
        classId: "assault", toolOptionIds: [...defaults.defaultToolOptionIds],
        primaryWeaponId: defaults.primaryWeaponId, launcherId,
      });
      room.send(MESSAGES.pose, { ...pose, x: -10, z: 12 });
      await expect.poll(() => room.state.players.get(room.sessionId)).toMatchObject({ launcherId, x: -10, z: 12 });
      room.send(MESSAGES.explosive, {
        kind: "impactGrenade", origin: { x: -10, y: EYE_HEIGHT, z: 12 },
        direction: { x: 1, y: 1, z: 0 },
      });
      const round = () => [...room.state.explosives.values()][0];
      await expect.poll(round).toMatchObject({ kind: "impactGrenade", launcherId });
      const { qx, qy, qz, qw } = round();
      expect(2 * (qw * qy + qx * qz)).toBeLessThan(-0.6); // -Z nose faces +X.
      expect(2 * (qw * qx - qy * qz)).toBeGreaterThan(0.4); // And upward.
    } finally { await room.leave(); }
  });

  it.each(["medic", "support", "engineer", "recon", "assault"])(
    "rejects breach throws, reloads and detonation without an equipped Assault kit for %s", async (classId) => {
      const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
      const rejected: string[] = [];
      room.onMessage("*", () => {});
      room.onMessage(MESSAGES.explosiveRejected, (reason: string) => rejected.push(reason));
      try {
        room.send(MESSAGES.setClassLoadout, { classId, toolOptionIds: [] });
        room.send(MESSAGES.pose, { ...pose, x: -10, z: 12 });
        await expect.poll(() => room.state.players.get(room.sessionId)?.x).toBe(-10);
        const request = { origin: { x: -10, y: EYE_HEIGHT, z: 12 }, direction: { x: 0, y: 0, z: -1 } };
        room.send(MESSAGES.explosive, { ...request, kind: "stickyBomb" });
        room.send(MESSAGES.reloadSticky, {});
        room.send(MESSAGES.detonateSticky, {});
        await expect.poll(() => rejected).toEqual(Array(3).fill("ASSAULT BREACH KIT REQUIRED"));
        expect(room.state.explosives.size).toBe(0);
        room.send(MESSAGES.explosive, { ...request, kind: "grenade" });
        await expect.poll(() => room.state.explosives.size).toBe(1);
        expect([...room.state.explosives.values()][0].kind).toBe("grenade");
      } finally {
        await room.leave();
      }
    },
  );

  it.each([
    { initial: "assault", initialTool: "breach-kit", initialBomb: "stickyBomb", next: "recon", nextTool: "proximity-bomb-kit", nextBomb: "proximityBomb" },
    { initial: "recon", initialTool: "proximity-bomb-kit", initialBomb: "proximityBomb", next: "assault", nextTool: "breach-kit", nextBomb: "stickyBomb" },
  ] as const)("queues $initial to $next until respawn while keeping the current bomb usable", async ({ initial, initialTool, initialBomb, next, nextTool, nextBomb }) => {
    const client = new Client(`http://localhost:${PORT}`);
    const fixture = { scenario: "quiet" };
    const owner = await client.create<GameState>(GAME_ROOM, fixture), shooter = await client.joinById<GameState>(owner.roomId, fixture);
    const confirmations: ClassLoadoutConfirmedMessage[] = [];
    const loadoutRejected: { reason: string }[] = [], explosiveRejected: string[] = [];
    owner.onMessage("*", () => {}); shooter.onMessage("*", () => {});
    owner.onMessage(MESSAGES.classLoadoutConfirmed, (message) => confirmations.push(message));
    owner.onMessage(MESSAGES.classLoadoutRejected, (message) => loadoutRejected.push(message));
    owner.onMessage(MESSAGES.explosiveRejected, (message) => explosiveRejected.push(message));
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing local room");
      const spawn = SPAWN_POINTS[0];
      local.pickSpawn = () => spawn;
      owner.send(MESSAGES.setClassLoadout, { classId: initial, toolOptionIds: [initialTool] });
      owner.send(MESSAGES.pose, { ...pose, x: -5, z: 5 });
      shooter.send(MESSAGES.pose, { ...pose, x: -10, z: 5 });
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.classId).toBe(initial);
      await expect.poll(() => owner.state.players.get(shooter.sessionId)?.x).toBe(-10);
      owner.send(MESSAGES.lockClassLoadout, {});
      owner.send(MESSAGES.setClassLoadout, { classId: next, toolOptionIds: [nextTool] });
      await expect.poll(() => confirmations.at(-1)).toMatchObject({ classId: next, pendingRespawn: true });
      owner.send(MESSAGES.setClassLoadout, { classId: initial, toolOptionIds: [initialTool] });
      await expect.poll(() => confirmations.at(-1)).toMatchObject({ classId: initial, pendingRespawn: false });
      owner.send(MESSAGES.setClassLoadout, { classId: next, toolOptionIds: [nextTool] });
      await expect.poll(() => confirmations.at(-1)).toMatchObject({ classId: next, pendingRespawn: true });
      owner.send(MESSAGES.setClassLoadout, { classId: initial, toolOptionIds: [nextTool] });
      await expect.poll(() => loadoutRejected).toContainEqual({ reason: "INVALID_LOADOUT" });
      expect(owner.state.players.get(owner.sessionId)?.classId).toBe(initial);
      owner.send(MESSAGES.explosive, {
        kind: initialBomb, origin: { x: -5, y: EYE_HEIGHT, z: 5 }, direction: { x: 0, y: -1, z: 0 },
      });
      await expect.poll(() => [...owner.state.explosives.values()][0]?.kind).toBe(initialBomb);
      owner.send(MESSAGES.explosive, {
        kind: nextBomb, origin: { x: -5, y: EYE_HEIGHT, z: 5 }, direction: { x: 0, y: -1, z: 0 },
      });
      await expect.poll(() => explosiveRejected).toContain(next === "recon"
        ? "RECON PROXIMITY BOMB KIT REQUIRED" : "ASSAULT BREACH KIT REQUIRED");

      local.state.players.get(owner.sessionId)!.health = 1;
      shooter.send(MESSAGES.shot, {
        weapon: 1, origin: { x: -10, y: EYE_HEIGHT, z: 5 }, direction: { x: 1, y: 0, z: 0 },
      });
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.downed).toBe(true);
      await expect.poll(() => {
        const player = local.state.players.get(owner.sessionId);
        return player !== undefined && canEarlyRespawnPlayer(player);
      }, { timeout: 5000 }).toBe(true);
      owner.send(MESSAGES.earlyRespawn, {});
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.classId,
        { timeout: RESPAWN_DELAY_SECONDS * 1000 + 2000 }).toBe(next);
      expect(owner.state.players.get(owner.sessionId)).toMatchObject({ alive: true, downed: false });
      expect([...owner.state.players.get(owner.sessionId)!.toolOptionIds]).toEqual([nextTool]);
      expect(confirmations.at(-1)).toEqual({ classId: next, toolOptionIds: [nextTool],
        primaryWeaponId: getDefaultSoldierLoadout(next).primaryWeaponId, launcherId: "grenade-launcher" });
      expect(owner.state.explosives.size).toBe(0);
      owner.send(MESSAGES.explosive, {
        kind: nextBomb, origin: { ...spawn, y: spawn.y + EYE_HEIGHT }, direction: { x: 0, y: -1, z: 0 },
      });
      await expect.poll(() => [...owner.state.explosives.values()][0]?.kind).toBe(nextBomb);
    } finally { await owner.leave(); await shooter.leave(); }
  }, 20_000);

  it.each(["arming", "cover", "dead target"] as const)("triggers proximity bombs on training targets after checking %s", async (condition) => {
    const owner = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM, { scenario: "legacy-targets" });
    const explosions: unknown[] = [], hits: { victim: string }[] = [];
    owner.onMessage("*", () => {});
    owner.onMessage(MESSAGES.explosion, (message) => explosions.push(message));
    owner.onMessage(MESSAGES.hit, (message) => hits.push(message));
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing local physics");
      const target = local.sim.targets.find((candidate) => candidate.def.id === "target-practice")!;
      const { invincible: _invincible, ...damageableFixture } = target.def;
      target.def = damageableFixture;
      const x = target.x, z = target.z + PROXIMITY_BOMB.triggerRadius / 2;
      const cover = condition === "cover" ? local.boxes.sandbox.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.5, 1.5, 0.04).setTranslation(x, 1.5, (target.z + z) / 2)) : undefined;
      if (condition === "dead target") {
        target.alive = false;
        target.health = 0;
        target.respawnTimer = PROXIMITY_BOMB.lifetime;
      }
      owner.send(MESSAGES.setClassLoadout, { classId: "recon", toolOptionIds: ["proximity-bomb-kit"] });
      owner.send(MESSAGES.pose, { ...pose, x, z });
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.classId).toBe("recon");
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.z).toBe(z);
      owner.send(MESSAGES.explosive, {
        kind: "proximityBomb", origin: { x, y: EYE_HEIGHT, z }, direction: { x: 0, y: -1, z: 0 },
      });
      await expect.poll(() => owner.state.explosives.size).toBe(1);
      if (condition === "arming") {
        await wait(PROXIMITY_BOMB.armSeconds * 500);
        expect(explosions).toHaveLength(0);
      } else {
        await expect.poll(() => [...owner.state.explosives.values()][0]?.armed,
          { timeout: PROXIMITY_BOMB.armSeconds * 1000 + 2000 }).toBe(true);
        expect(explosions).toHaveLength(0);
        if (cover) local.boxes.sandbox.world.removeCollider(cover, true);
        else { target.alive = true; target.health = TARGET_RULES.health; }
      }
      await expect.poll(() => explosions.length, { timeout: PROXIMITY_BOMB.armSeconds * 1000 + 2000 }).toBe(1);
      await expect.poll(() => owner.state.explosives.size).toBe(0);
      expect(target.health).toBeLessThan(TARGET_RULES.health);
      expect(hits).toContainEqual(expect.objectContaining({ victim: target.def.id }));
    } finally { await owner.leave(); }
  });

  it("validates Recon proximity bombs, replicates arming and triggers only on exposed enemies", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const owner = await client.create<GameState>(GAME_ROOM), ally = await client.joinById<GameState>(owner.roomId);
    const rejected: string[] = [], ammo: number[] = [], explosions: unknown[] = [];
    owner.onMessage("*", () => {}); ally.onMessage("*", () => {});
    owner.onMessage(MESSAGES.explosiveRejected, (reason: string) => rejected.push(reason));
    owner.onMessage(MESSAGES.stickyAmmo, (message: { ammo: number }) => ammo.push(message.ammo));
    owner.onMessage(MESSAGES.explosion, (message) => explosions.push(message));
    try {
      const local = matchMaker.getLocalRoomById(owner.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing local room");
      local.state.players.get(owner.sessionId)!.team = 1;
      local.state.players.get(ally.sessionId)!.team = 1;
      owner.send(MESSAGES.pose, { ...pose, x: 5, z: 12 });
      ally.send(MESSAGES.pose, { ...pose, x: 6, z: 12 });
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.x).toBe(5);
      await expect.poll(() => ally.state.players.get(ally.sessionId)?.x).toBe(6);
      const request = { kind: "proximityBomb", origin: { x: 5, y: EYE_HEIGHT, z: 12 }, direction: { x: 0, y: -1, z: 0 } };
      owner.send(MESSAGES.explosive, request);
      await expect.poll(() => rejected).toContain("RECON PROXIMITY BOMB KIT REQUIRED");
      expect(owner.state.explosives.size).toBe(0);
      owner.send(MESSAGES.setClassLoadout, { classId: "recon", toolOptionIds: ["proximity-bomb-kit"] });
      await expect.poll(() => owner.state.players.get(owner.sessionId)?.classId).toBe("recon");
      owner.send(MESSAGES.explosive, request);
      await expect.poll(() => owner.state.explosives.size).toBe(1);
      const bomb = () => [...ally.state.explosives.values()][0];
      await expect.poll(() => bomb()?.armed, { timeout: PROXIMITY_BOMB.armSeconds * 1000 + 2000 }).toBe(true);
      expect(bomb()?.kind).toBe("proximityBomb");
      expect(ammo.at(-1)).toBe(STICKY_BOMB_CAPACITY - 1);
      expect(explosions).toHaveLength(0);
      owner.send(MESSAGES.detonateSticky, {});
      await expect.poll(() => rejected).toContain("ASSAULT BREACH KIT REQUIRED");
      expect(owner.state.explosives.size).toBe(1);
      owner.send(MESSAGES.reloadSticky, {});
      await expect.poll(() => rejected).toContain("RESUPPLY REQUIRED");
      expect(ammo.at(-1)).toBe(STICKY_BOMB_CAPACITY - 1);
      expect(owner.state.explosives.size).toBe(1);
      const id = bomb()!.id;
      ally.send(MESSAGES.grabSticky, { stickyId: id });
      await expect.poll(() => bomb()?.holder).toBe(ally.sessionId);
      expect(bomb()?.armed).toBe(false);
      expect(bomb()?.ownerId).toBe(owner.sessionId);
      ally.send(MESSAGES.throw, { direction: { x: 0, y: -1, z: 0 } });
      await expect.poll(() => bomb()?.holder).toBe("");
      await expect.poll(() => bomb()?.armed, { timeout: PROXIMITY_BOMB.armSeconds * 1000 + 2000 }).toBe(true);
      const location = { x: bomb()!.x + PROXIMITY_BOMB.triggerRadius / 4, z: bomb()!.z };
      ally.send(MESSAGES.pose, { ...pose, ...location });
      await expect.poll(() => {
        const actor = ally.state.players.get(ally.sessionId)!;
        return Math.hypot(actor.x - bomb()!.x, actor.y + EYE_HEIGHT / 2 - bomb()!.y, actor.z - bomb()!.z);
      }).toBeLessThan(PROXIMITY_BOMB.triggerRadius);
      await wait(100);
      expect(explosions).toHaveLength(0);
      local.state.players.get(ally.sessionId)!.team = 2;
      await expect.poll(() => explosions.length).toBe(1);
      await expect.poll(() => owner.state.explosives.size).toBe(0);
      expect(ally.state.players.get(ally.sessionId)!.health).toBeLessThan(PLAYER_MAX_HEALTH);
    } finally { await owner.leave(); await ally.leave(); }
  });

  it.each([
    [GAME_ROOM, RANGE_RESUPPLY_STATIONS],
    [CHECKPOINT_ROOM, CHECKPOINT_RESUPPLY_STATIONS],
  ] as const)("uses station cover for hitscan and physics in %s without blocking overhead", async (mode, stations) => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(mode);
    room.onMessage("*", () => {});
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      const { world } = local.boxes.sandbox;
      const direction = { x: 1, y: 0, z: 0 };
      for (const station of stations) {
        const origin = { x: station.x - 1, y: SUPPLY_STATION_SIZE[1] / 2, z: station.z };
        const range = 1.8;
        const distance = 1 - SUPPLY_STATION_SIZE[0] / 2;
        const trace = (start: typeof origin) => local["resolveFirearmRay"](start, direction, range,
          { damage: 0, boxImpulse: 0 }, room.sessionId).distance;
        expect(trace(origin)).toBeCloseTo(distance);
        await expect.poll(() => world.castRay(new RAPIER.Ray(origin, direction), range, true)?.timeOfImpact)
          .toBeCloseTo(distance);
        expect(trace({ ...origin, y: SUPPLY_STATION_SIZE[1] + 0.1 })).toBe(range);
      }
    } finally { await room.leave(); }
  });

  it("spends finite launcher and hand grenade rounds, reloads from reserve, then caps station refills", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM);
    const inventory: InventorySnapshot[] = [];
    const supplies: AmmoSupplyMessage[] = [];
    const rejected: string[] = [];
    room.onMessage("*", () => {});
    room.onMessage(SESSION_MESSAGES.inventory, (value) => inventory.push(value));
    room.onMessage(MESSAGES.explosiveRejected, (value) => rejected.push(value));
    room.onMessage(MESSAGES.ammoSupply, (value) => supplies.push(value));
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      const actor = local.state.players.get(room.sessionId)!;
      room.send(MESSAGES.pose, { ...pose, x: -9, z: 12 });
      await expect.poll(() => actor.x).toBe(-9);
      const fuse = { origin: { x: -9, y: EYE_HEIGHT, z: 12 }, direction: { x: 0, y: 1, z: 0 } };
      const launcher = () => inventory.at(-1)?.weapons[GRENADE_LAUNCHER_INDEX];
      room.send(MESSAGES.explosive, { ...fuse, kind: "impactGrenade", origin: { x: 40, y: 0, z: 0 } });
      await expect.poll(() => rejected).toContain("EXPLOSIVE REQUEST REJECTED");
      expect(launcher()).toMatchObject({ ammo: 1, reserveAmmo: 1 });
      room.send(MESSAGES.explosive, { ...fuse, kind: "impactGrenade" });
      await expect.poll(() => launcher()?.ammo).toBe(0);
      room.send(MESSAGES.reloadWeapon, { weapon: GRENADE_LAUNCHER_INDEX });
      await expect.poll(() => launcher()?.ammo, { timeout: GRENADE_LAUNCHER.reloadTime * 1000 + 2000 }).toBe(1);
      expect(launcher()?.reserveAmmo).toBe(0);
      room.send(MESSAGES.explosive, { ...fuse, kind: "impactGrenade" });
      await expect.poll(() => launcher()?.ammo).toBe(0);
      room.send(MESSAGES.explosive, { ...fuse, kind: "impactGrenade" });
      await expect.poll(() => rejected.at(-1)).toBe("OUT OF AMMO — RESUPPLY REQUIRED");
      for (let stock = GRENADE_CAPACITY - 1; stock >= 0; stock -= 1) {
        room.send(MESSAGES.explosive, { ...fuse, kind: "grenade" });
        await expect.poll(() => inventory.at(-1)?.grenades).toBe(stock);
        if (stock > 0) await wait(EXPLOSIVE_RULES.grenade.cooldown * 1000);
      }
      room.send(MESSAGES.explosive, { ...fuse, kind: "grenade" });
      await expect.poll(() => rejected.filter((value) => value === "OUT OF AMMO — RESUPPLY REQUIRED").length).toBe(2);
      const station = RANGE_RESUPPLY_STATIONS[0];
      Object.assign(actor, { x: station.x, z: station.z + 1 });
      await expect.poll(() => inventory.at(-1)?.grenades, { timeout: 5000 }).toBe(2);
      expect(launcher()).toMatchObject({ ammo: 0, reserveAmmo: 1 });
      await expect.poll(() => supplies.find(({ result }) => result === "resupplied")).toMatchObject({
        source: "station", origin: stationSupplyPoint(station),
      });
    } finally { await room.leave(); }
  }, 12_000);

  it("preserves punch and firearm effects on the invincible practice dummy", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM, { scenario: "legacy-targets" });
    const effects: WeaponEffectMessage[] = [];
    const damage: unknown[] = [];
    room.onMessage("*", () => {});
    room.onMessage(MESSAGES.weaponEffect, (message) => effects.push(message));
    room.onMessage(MESSAGES.hit, (message) => damage.push(message));
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      local.setSimulationInterval();
      const dummy = local["sim"].targets.find(({ def }) => def.id === "target-practice")!;
      const peer = local.clients.find(({ sessionId }) => sessionId === room.sessionId);
      if (!peer) throw new Error("Missing practice shooter");
      const origin = { x: dummy.x, y: 1.4, z: dummy.z + 1 };
      const direction = { x: 0, y: 0, z: -1 };
      for (const melee of [true, false]) {
        expect(local["resolveFirearmRay"](origin, direction, PUNCH.reach, { damage: TARGET_RULES.health * 2, boxImpulse: 0 },
          room.sessionId, peer, undefined, undefined, melee).hit).toBe(true);
      }
      await expect.poll(() => effects).toMatchObject([
        { kind: "punch-impact", contact: "actor", target: dummy.def.id },
        { kind: "firearm-impact", target: dummy.def.id, origin, direction },
      ]);
      expect(dummy).toMatchObject({ alive: true, health: TARGET_RULES.health });
      expect(damage).toEqual([]);
    } finally { await room.leave(); }
  });

  it("resolves one punch at impact, nudges exposed props and respects cooldown, cover and reach", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const attacker = await client.create<GameState>(GAME_ROOM);
    const victim = await client.joinById<GameState>(attacker.roomId);
    const rejected: string[] = [];
    const attacks: WeaponEffectMessage[] = [];
    const victimAttacks: WeaponEffectMessage[] = [];
    const damage: unknown[] = [];
    for (const room of [attacker, victim]) room.onMessage("*", () => {});
    attacker.onMessage(MESSAGES.punchRejected, (value) => rejected.push(value));
    attacker.onMessage(MESSAGES.weaponEffect, (value) => attacks.push(value));
    attacker.onMessage(MESSAGES.hit, (value) => damage.push(value));
    victim.onMessage(MESSAGES.weaponEffect, (value) => victimAttacks.push(value));
    try {
      const local = matchMaker.getLocalRoomById(attacker.roomId);
      if (!(local instanceof GameRoom) || !local.boxes) throw new Error("Missing authoritative room");
      local.setSimulationInterval();
      const a = local.state.players.get(attacker.sessionId)!;
      const b = local.state.players.get(victim.sessionId)!;
      Object.assign(a, { x: -10, z: 12 });
      Object.assign(b, { x: -10, z: 10.8 });
      const advance = (delta: number) => local["tickPunches"](delta);
      const punch = async (count: number) => {
        attacker.send(MESSAGES.punch, {});
        await expect.poll(() => attacks.filter(({ kind }) => kind === "punch").length).toBe(count);
      };
      await punch(1);
      attacker.send(MESSAGES.punch, {});
      await expect.poll(() => rejected).toEqual(["PUNCH UNAVAILABLE"]);
      advance(PUNCH.windupSeconds / 2);
      expect(b.health).toBe(100);
      advance(PUNCH.windupSeconds / 2);
      expect(b.health).toBe(100 - PUNCH.damage);
      await expect.poll(() => attacks.at(-1)).toMatchObject({ kind: "punch-impact", contact: "actor", target: b.id });
      advance(PUNCH.durationSeconds);
      expect(b.health).toBe(100 - PUNCH.damage);
      b.z = 8;
      await punch(2);
      advance(PUNCH.durationSeconds);
      await expect.poll(() => attacks.at(-1)).toMatchObject({ kind: "punch-impact", contact: "miss" });
      Object.assign(b, { z: 10.8 });
      local["shotBlockers"].push({ minX: -11, maxX: -9, minY: 0, maxY: 2, minZ: 11.4, maxZ: 11.5 });
      await punch(3);
      advance(PUNCH.durationSeconds);
      expect(b.health).toBe(100 - PUNCH.damage);
      await expect.poll(() => attacks.at(-1)).toMatchObject({ kind: "punch-impact", contact: "surface", point: { z: 11.5 } });
      b.z = 8;
      const { sandbox } = local.boxes;
      const index = sandbox.boxBarrels.findIndex((kind) => kind === "explosive");
      const prop = sandbox.bodies[index];
      prop.setTranslation({ x: a.x, y: EYE_HEIGHT, z: 10.8 }, true);
      prop.setLinvel({ x: 0, y: 0, z: 0 }, true);
      sandbox.world.step();
      await punch(4);
      advance(PUNCH.durationSeconds);
      expect(prop.linvel().z).toBeCloseTo(0);
      local["shotBlockers"].pop();
      await punch(5);
      advance(PUNCH.durationSeconds);
      expect(prop.linvel().z).toBeCloseTo(-PUNCH.propImpulse / prop.mass());
      expect(local.boxes.snapshot(index).burning).toBe(false);
      prop.setTranslation({ x: a.x + 3, y: EYE_HEIGHT, z: 10.8 }, true);
      sandbox.world.step();
      a.team = 1;
      Object.assign(b, { team: 1, z: 10.8 });
      await punch(6);
      advance(PUNCH.durationSeconds);
      await expect.poll(() => victimAttacks.at(-1)).toMatchObject({ kind: "punch-impact", contact: "actor", target: b.id });
      expect(b.health).toBe(100 - PUNCH.damage);
      expect(damage).toHaveLength(1);
      Object.assign(a, { crouching: true, pitch: -Math.PI / 4 });
      b.z = a.z - 0.3;
      await punch(7);
      advance(PUNCH.durationSeconds);
      await expect.poll(() => attacks.at(-1)).toMatchObject({
        kind: "punch-impact", contact: "actor", target: b.id,
        origin: { y: CROUCH_EYE_HEIGHT }, reach: expect.any(Number),
      });
      const impact = attacks.at(-1);
      if (impact?.kind !== "punch-impact" || impact.contact !== "actor") throw new Error("Missing close punch impact");
      expect(impact.point).toEqual(impact.origin);
      expect(impact.reach).toBeGreaterThan(0.5);
    } finally {
      await victim.leave();
      await attacker.leave();
    }
  });

  it("allows a glancing punch but not one whose widened contact sits behind cover", async () => {
    const room = await new Client(`http://localhost:${PORT}`).create<GameState>(GAME_ROOM, { scenario: "legacy-targets" });
    const effects: WeaponEffectMessage[] = [];
    room.onMessage("*", () => {});
    room.onMessage(MESSAGES.weaponEffect, (effect) => effects.push(effect));
    try {
      const local = matchMaker.getLocalRoomById(room.roomId);
      if (!(local instanceof GameRoom)) throw new Error("Missing authoritative room");
      local.setSimulationInterval();
      const dummy = local["sim"].targets.find(({ def }) => def.id === "target-practice")!;
      const origin = { x: dummy.x + 0.42, y: 0.6, z: dummy.z + 1 };
      const direction = { x: 0, y: 0, z: -1 };
      const punch = (start = origin) => local["resolveFirearmRay"](start, direction, PUNCH.reach,
        { damage: PUNCH.damage, boxImpulse: 0 }, room.sessionId, undefined, undefined, undefined, true);
      punch({ ...origin, x: dummy.x + 0.6 });
      punch();
      local["shotBlockers"].push({
        minX: dummy.x + 0.2, maxX: dummy.x + 0.40, minY: 0, maxY: 2,
        minZ: dummy.z + 0.3, maxZ: dummy.z + 0.4,
      });
      punch();
      await expect.poll(() => effects).toMatchObject([
        { kind: "punch-impact", contact: "miss" },
        { kind: "punch-impact", contact: "actor", target: dummy.def.id },
        { kind: "punch-impact", contact: "miss" },
      ]);
    } finally { await room.leave(); }
  });

  it("limits sticky bombs to three, rejects free refills and preserves deployed charges for detonation", async () => {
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
      for (let i = 0; i < 3; i += 1) {
        player.send(MESSAGES.explosive, bomb);
        await wait(300);
      }
      await wait(250);
      expect(ammo.at(-1)).toBe(0);
      expect(player.state.explosives.size).toBe(3);
      player.send(MESSAGES.explosive, bomb);
      await wait(150);
      expect(rejected).toContain("OUT OF AMMO — RESUPPLY REQUIRED");

      player.send(MESSAGES.reloadSticky, {});
      await expect.poll(() => rejected).toContain("RESUPPLY REQUIRED");
      expect(ammo.at(-1)).toBe(0);
      expect(player.state.explosives.size).toBe(3);

      player.send(MESSAGES.detonateSticky, {});
      await wait(350);
      expect(explosions).toHaveLength(3);
      expect(player.state.explosives.size).toBe(0);
    } finally {
      await player.leave();
    }
  }, 10_000);
});
