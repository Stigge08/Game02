import { Client, CloseCode, Room } from "colyseus";
import {
  isGrabMessage,
  isExplosiveMessage,
  isPoseMessage,
  isShotMessage,
  isThrowMessage,
  MAX_PLAYERS,
  MESSAGES,
  PLAYER_MAX_HEALTH,
  POSE_SEND_RATE,
  RESPAWN_DELAY_SECONDS,
  SHOT_RANGE,
  SPAWN_POINTS,
  WEAPON_RULES,
  type BoxHitMessage,
  type DiedMessage,
  type ExplosiveMessage,
  type ExplosionMessage,
  type HitMessage,
  type PoseMessage,
  type RespawnedMessage,
  type ShotMessage,
  type ThrowMessage,
  type GrabMessage,
  type WeaponEffectMessage,
} from "../../shared/protocol.js";
import { ARENA_BOXES, boxBounds, type Aabb } from "../../shared/arena.js";
import { EXPLOSIVE_RULES } from "../../shared/explosives.js";
import { StructuralIntegrity } from "../../shared/structuralIntegrity.js";
import { structuralBlastHits } from "../../shared/structuralBlast.js";
import type { StructuralSnapshot } from "../../shared/structuralIntegrity.js";
import { ARENA_STRUCTURE } from "../../shared/structures.js";
import { nearestBlocker, playerBounds, prepareShot, resolveShot, type ShotTarget } from "./hitscan.js";
import { BoxSim } from "./boxSim.js";
import { validatePose } from "./poseValidation.js";
import {
  BoxNetState,
  DebrisNetState,
  ExplosiveNetState,
  GameState,
  PlayerState,
  ProjectileNetState,
  StructuralNetState,
  TargetNetState,
  RagdollNetState,
  WallPanelNetState,
} from "../../shared/gameState.js";
import { targetBounds } from "../../shared/targets.js";
import { TargetSim } from "./targetSim.js";
import {
  damagePlayerState,
  respawnPlayerState,
} from "../application/playerLifecycle.js";
import {
  acceptExplosiveRequest,
  acceptFireRequest,
} from "../application/combatRules.js";
import { WallPanelIntegrity, type WallPanelSnapshot } from "../../shared/wallPanels.js";

const STRUCTURE_TARGETS: readonly ShotTarget[] = ARENA_STRUCTURE.components.map((component) => ({
  id: component.id,
  bounds: boxBounds(component),
}));
const STRUCTURE_IDS = new Set(ARENA_STRUCTURE.components.map((component) => component.id));
const OTHER_BLOCKERS = ARENA_BOXES.filter((box) =>
  !STRUCTURE_IDS.has(box.id) &&
  !box.id.startsWith("test-wall-north-panel-") &&
  (box.blocksShots ?? box.collidable ?? true),
).map(boxBounds);

export class GameRoom extends Room<{ state: GameState }> {
  maxClients = MAX_PLAYERS;
  patchRate = 1000 / POSE_SEND_RATE;
  state = new GameState();
  /** Server-wide switch for AI target fire; tests turn it off to keep fights deterministic. */
  static targetsFire = true;
  readonly sim = new TargetSim();
  private readonly structure = new StructuralIntegrity(ARENA_STRUCTURE);
  private readonly wallPanels = new WallPanelIntegrity(ARENA_STRUCTURE.components);
  private readonly shotBlockers: Aabb[] = [...OTHER_BLOCKERS, ...STRUCTURE_TARGETS.map((target) => target.bounds)];
  private structureTargets = [...STRUCTURE_TARGETS];
  boxes?: BoxSim;
  private readonly lastPoseAt = new Map<string, number>();
  private readonly lastShotAt = new Map<string, number>();
  private readonly lastExplosiveAt = new Map<string, Partial<Record<ExplosiveMessage["kind"], number>>>();
  // Shots closer together than this share of the weapon's interval are dropped.
  private readonly fireRateTolerance = 0.8;
  /** Replaceable so tests can choose the respawn point. */
  pickSpawn = () => SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];

  messages = {
    [MESSAGES.pose]: (client: Client, message: PoseMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || !isPoseMessage(message)) return;
      const now = Date.now();
      const lastAt = this.lastPoseAt.get(client.sessionId);
      this.lastPoseAt.set(client.sessionId, now);
      const pose = validatePose(
        lastAt === undefined ? undefined : player,
        message,
        lastAt === undefined ? 0 : (now - lastAt) / 1000,
      );
      player.x = pose.x;
      player.y = pose.y;
      player.z = pose.z;
      player.yaw = pose.yaw;
      player.pitch = pose.pitch;
      this.boxes?.setPose(client.sessionId, pose);
    },
    [MESSAGES.grab]: (client: Client, message: GrabMessage) => {
      if (isGrabMessage(message)) this.boxes?.grab(client.sessionId, message.boxId);
    },
    [MESSAGES.release]: (client: Client) => {
      this.boxes?.release(client.sessionId);
    },
    [MESSAGES.throw]: (client: Client, message: ThrowMessage) => {
      if (isThrowMessage(message)) this.boxes?.throwHeld(client.sessionId, message.direction);
    },
    [MESSAGES.shot]: (client: Client, message: ShotMessage) => this.handleShot(client, message),
    [MESSAGES.explosive]: (client: Client, message: ExplosiveMessage) => this.handleExplosive(client, message),
  };

  private handleExplosive(client: Client, message: ExplosiveMessage) {
    const shooter = this.state.players.get(client.sessionId);
    if (!shooter || !shooter.alive || !isExplosiveMessage(message) || !this.boxes) {
      client.send(MESSAGES.explosiveRejected, "EXPLOSIVE REQUEST REJECTED");
      return;
    }
    const ray = prepareShot({ weapon: 0, origin: message.origin, direction: message.direction }, shooter);
    const now = Date.now();
    const last = this.lastExplosiveAt.get(client.sessionId);
    if (!ray || !acceptExplosiveRequest(
      last?.[message.kind],
      now,
      EXPLOSIVE_RULES[message.kind].cooldown,
      this.fireRateTolerance,
    )) {
      client.send(MESSAGES.explosiveRejected, "EXPLOSIVE REQUEST REJECTED");
      return;
    }
    if (!this.boxes.launchExplosive(client.sessionId, message.kind, ray.origin, ray.direction)) {
      client.send(MESSAGES.explosiveRejected, "PROJECTILE LIMIT REACHED");
      return;
    }
    this.lastExplosiveAt.set(client.sessionId, { ...last, [message.kind]: now });
    if (message.kind === "impactGrenade") {
      this.broadcast(MESSAGES.weaponEffect, {
        kind: "launcher", shooterId: client.sessionId,
      } satisfies WeaponEffectMessage, { except: client });
    }
  }

  private handleShot(client: Client, message: ShotMessage) {
    const shooter = this.state.players.get(client.sessionId);
    if (!shooter || !shooter.alive || !isShotMessage(message)) return;
    const rule = WEAPON_RULES[message.weapon];
    const now = Date.now();
    const last = this.lastShotAt.get(client.sessionId);
    if (!acceptFireRequest(last, now, rule.shotsPerSecond, this.fireRateTolerance)) return;
    this.lastShotAt.set(client.sessionId, now);

    const candidates: ShotTarget[] = [];
    for (const other of this.state.players.values()) {
      if (other.id !== shooter.id && other.alive) {
        candidates.push({ id: other.id, bounds: playerBounds(other) });
      }
    }
    for (const target of this.sim.targets) {
      if (target.alive) candidates.push({ id: target.def.id, bounds: targetBounds(target.x, target.z) });
    }
    const ray = prepareShot(message, shooter);
    if (!ray) return;
    const hit = resolveShot(message, shooter, candidates, this.shotBlockers);
    const reach = Math.min(hit?.distance ?? SHOT_RANGE, nearestBlocker(ray.origin, ray.direction, this.shotBlockers));
    const boxHit = this.boxes?.castBox(ray.origin, ray.direction, reach);
    const debrisHit = this.boxes?.castDebris(ray.origin, ray.direction, reach);
    const distance = Math.min(reach, boxHit?.distance ?? reach, debrisHit?.distance ?? reach);
    this.broadcast(MESSAGES.weaponEffect, {
      kind: "firearm",
      shooterId: client.sessionId,
      origin: ray.origin,
      end: {
        x: ray.origin.x + ray.direction.x * distance,
        y: ray.origin.y + ray.direction.y * distance,
        z: ray.origin.z + ray.direction.z * distance,
      },
    } satisfies WeaponEffectMessage, { except: client });
    if (this.boxes) {
      if (debrisHit && (!boxHit || debrisHit.distance < boxHit.distance)) {
        this.boxes.hitDebris(debrisHit.id, ray.direction, rule.boxImpulse);
        return;
      }
      if (boxHit) {
        const result = this.boxes.applyShotImpulse(boxHit.index, ray.direction, rule.boxImpulse, client.sessionId);
        client.send(MESSAGES.boxHit, {
          id: this.boxes.boxId(boxHit.index),
          ...result,
        } satisfies BoxHitMessage);
        return;
      }
    }
    if (!hit) return;

    const targetResult = this.sim.damage(hit.id, rule.damage);
    if (targetResult) {
      if (targetResult.killed) {
        const target = this.sim.targets.find((candidate) => candidate.def.id === hit.id);
        if (target) this.boxes?.spawnRagdoll(
          hit.id,
          "target",
          { x: target.x, y: 0, z: target.z },
          { x: 0, y: 0, z: 0 },
          target.def.weaponSlot,
        );
      }
      client.send(MESSAGES.hit, {
        victim: hit.id,
        damage: rule.damage,
        health: targetResult.health,
        killed: targetResult.killed,
      } satisfies HitMessage);
      return;
    }
    const victim = this.state.players.get(hit.id);
    if (!victim) return;
    const killed = this.damagePlayer(victim, rule.damage, shooter.id);
    if (killed) shooter.kills += 1;
    client.send(MESSAGES.hit, {
      victim: victim.id,
      damage: rule.damage,
      health: victim.health,
      killed,
    } satisfies HitMessage);
  }

  private syncWallPanels(): void {
    for (const snapshot of this.wallPanels.snapshot()) {
      const component = this.state.structure.get(snapshot.componentId);
      this.boxes?.setWallPanelAttached(
        snapshot.id,
        snapshot.supported && (component?.supported ?? true),
      );
      let synced = this.state.wallPanels.get(snapshot.id);
      if (!synced) {
        synced = new WallPanelNetState();
        synced.id = snapshot.id;
        this.state.wallPanels.set(snapshot.id, synced);
      }
      Object.assign(synced, snapshot);
    }
  }

  private syncStructure(snapshots: readonly StructuralSnapshot[]): void {
    for (const snapshot of snapshots) {
      const synced = this.state.structure.get(snapshot.id);
      if (!synced) throw new Error(`Missing structure state: ${snapshot.id}`);
      if (synced.supported !== snapshot.supported && this.boxes &&
          !this.boxes.setStructureAttached(snapshot.id, snapshot.supported)) {
        this.broadcast(MESSAGES.cosmeticDebris, { id: snapshot.id });
      }
      synced.integrity = snapshot.integrity;
      synced.supported = snapshot.supported;
    }
    const attached = new Set(snapshots.filter((snapshot) => snapshot.supported).map((snapshot) => snapshot.id));
    this.structureTargets = STRUCTURE_TARGETS.filter((target) => attached.has(target.id));
    this.shotBlockers.splice(0, this.shotBlockers.length, ...OTHER_BLOCKERS, ...this.structureTargets.map((target) => target.bounds));
  }

  /** Applies damage to a player and handles death. Returns true when this damage killed them. */
  private damagePlayer(victim: PlayerState, damage: number, killerId: string): boolean {
    const killed = damagePlayerState(victim, damage);
    if (!killed) return false;
    this.boxes?.setAlive(victim.id, false);
    this.boxes?.spawnRagdoll(
      victim.id,
      "player",
      { x: victim.x, y: victim.y, z: victim.z },
      { x: 0, y: 0, z: 0 },
    );
    this.broadcast(MESSAGES.died, { victim: victim.id, killer: killerId } satisfies DiedMessage);
    this.clock.setTimeout(() => this.respawn(victim.id), RESPAWN_DELAY_SECONDS * 1000);
    return true;
  }

  private tick(deltaMs: number) {
    const players = [...this.state.players.values()];
    const boxes = this.boxes;
    this.sim.update<number | string>(
      deltaMs / 1000,
      players,
      (playerId, damage, targetId) => {
        const victim = this.state.players.get(playerId);
        if (victim) this.damagePlayer(victim, damage, targetId);
      },
      boxes && {
        cast: (origin, direction, distance, radius) => {
          const box = boxes.castProjectileBox(origin, direction, distance, radius);
          const debris = boxes.castDebris(origin, direction, distance, radius);
          return debris && (!box || debris.distance < box.distance)
            ? { index: debris.id, distance: debris.distance } : box;
        },
        impact: (index, direction) => {
          const impulse = 0.015 * 10;
          if (typeof index === "string") {
            boxes.hitDebris(index, direction, impulse);
            return;
          }
          boxes.sandbox.bodies[index].applyImpulse({
            x: direction.x * impulse,
            y: direction.y * impulse,
            z: direction.z * impulse,
          }, true);
        },
      },
      this.shotBlockers,
    );
    this.tickBoxes(deltaMs / 1000);
    for (const target of this.sim.targets) {
      const synced = this.state.targets.get(target.def.id);
      if (!synced) continue;
      if (target.alive) this.boxes?.removeRagdoll(target.def.id);
      synced.x = target.x;
      synced.z = target.z;
      synced.weaponSlot = target.def.weaponSlot;
      synced.health = target.health;
      synced.alive = target.alive;
    }
    const live = new Set<string>();
    for (const projectile of this.sim.projectiles) {
      live.add(projectile.id);
      let synced = this.state.projectiles.get(projectile.id);
      if (!synced) {
        synced = new ProjectileNetState();
        synced.id = projectile.id;
        this.state.projectiles.set(projectile.id, synced);
      }
      synced.x = projectile.x;
      synced.y = projectile.y;
      synced.z = projectile.z;
    }
    for (const id of [...this.state.projectiles.keys()]) {
      if (!live.has(id)) this.state.projectiles.delete(id);
    }
  }

  private tickBoxes(delta: number) {
    const boxes = this.boxes;
    if (!boxes) return;
    for (const target of this.sim.targets) boxes.setTarget(target.def.id, target.x, target.z, target.alive);
    boxes.step(delta, ({ targetId, damage, credit }) => {
      const result = this.sim.damage(targetId, damage);
      if (result?.killed) {
        const target = this.sim.targets.find((candidate) => candidate.def.id === targetId);
        if (target) this.boxes?.spawnRagdoll(
          targetId,
          "target",
          { x: target.x, y: 0, z: target.z },
          { x: 0, y: 0, z: 0 },
          target.def.weaponSlot,
        );
      }
      const client = credit ? this.clients.find((candidate) => candidate.sessionId === credit) : undefined;
      if (result && client) {
        client.send(MESSAGES.hit, {
          victim: targetId,
          damage,
          health: result.health,
          killed: result.killed,
        } satisfies HitMessage);
      }
    }, ({ position, owner }) => {
      this.broadcast(MESSAGES.explosion, position satisfies ExplosionMessage);
      const structuralHits = structuralBlastHits(position, ARENA_STRUCTURE.components, this.structure.snapshot(),
        (id, point) => boxes.structureBlastExposed(position, id, point));
      const shooter = this.state.players.get(owner);
      const client = this.clients.find((candidate) => candidate.sessionId === owner);
      for (const target of this.sim.targets) {
        if (!target.alive) continue;
        const strength = boxes.blastStrength(position, { x: target.x, y: 1.2, z: target.z });
        if (strength <= 0) continue;
        const damage = Math.max(1, Math.round(100 * strength));
        const result = this.sim.damage(target.def.id, damage);
        if (result?.killed) this.boxes?.spawnRagdoll(
          target.def.id,
          "target",
          { x: target.x, y: 0, z: target.z },
          { x: 0, y: 0, z: 0 },
          target.def.weaponSlot,
        );
        if (result && client) client.send(MESSAGES.hit, { victim: target.def.id, damage, ...result } satisfies HitMessage);
      }
      for (const player of this.state.players.values()) {
        if (!player.alive) continue;
        const strength = boxes.blastStrength(position, { x: player.x, y: player.y + 0.86, z: player.z });
        if (strength <= 0) continue;
        const damage = Math.max(1, Math.round(100 * strength));
        const killed = this.damagePlayer(player, damage, owner);
        if (killed && shooter && shooter.id !== player.id) shooter.kills += 1;
        if (client && player.id !== owner) {
          client.send(MESSAGES.hit, { victim: player.id, damage, health: player.health, killed } satisfies HitMessage);
        }
      }
      if (structuralHits.length) {
        this.syncStructure(this.structure.applyDamages(structuralHits));
        for (const hit of structuralHits) {
          const component = ARENA_STRUCTURE.components.find((candidate) => candidate.id === hit.id);
          if (!component) continue;
          const [x, y, z] = component.position;
          const [sx, sy, sz] = component.size;
          const point = {
            x: Math.max(x - sx / 2, Math.min(position.x, x + sx / 2)),
            y: Math.max(y - sy / 2, Math.min(position.y, y + sy / 2)),
            z: Math.max(z - sz / 2, Math.min(position.z, z + sz / 2)),
          };
          this.wallPanels.applyBlast(hit.id, point, hit.damage);
        }
        this.syncWallPanels();
      }
    });
    const liveExplosives = new Set<string>();
    for (const snapshot of boxes.explosiveSnapshots()) {
      liveExplosives.add(snapshot.id);
      let synced = this.state.explosives.get(snapshot.id);
      if (!synced) {
        synced = new ExplosiveNetState();
        synced.id = snapshot.id;
        this.state.explosives.set(snapshot.id, synced);
      }
      Object.assign(synced, snapshot);
    }
    for (const id of this.state.explosives.keys()) {
      if (!liveExplosives.has(id)) this.state.explosives.delete(id);
    }
    const liveDebris = new Set<string>();
    for (const snapshot of boxes.debris.snapshots()) {
      liveDebris.add(snapshot.id);
      let synced = this.state.debris.get(snapshot.id);
      if (!synced) {
        synced = new DebrisNetState();
        synced.id = snapshot.id;
        this.state.debris.set(snapshot.id, synced);
      }
      Object.assign(synced, { ...snapshot, remaining: Math.ceil(snapshot.remaining) });
    }
    for (const id of this.state.debris.keys()) {
      if (!liveDebris.has(id)) this.state.debris.delete(id);
    }
    const liveRagdolls = new Set<string>();
    for (const snapshot of boxes.ragdollSnapshots()) {
      liveRagdolls.add(snapshot.id);
      let synced = this.state.ragdolls.get(snapshot.id);
      if (!synced) {
        synced = new RagdollNetState();
        synced.id = snapshot.id;
        this.state.ragdolls.set(snapshot.id, synced);
      }
      Object.assign(synced, {
        ...snapshot,
        remaining: Math.ceil(snapshot.remaining),
      });
    }
    for (const id of this.state.ragdolls.keys()) {
      if (!liveRagdolls.has(id)) this.state.ragdolls.delete(id);
    }
    for (let index = 0; index < boxes.boxCount; index += 1) {
      const snapshot = boxes.snapshot(index);
      const synced = this.state.boxes.get(snapshot.id);
      if (synced) Object.assign(synced, snapshot);
    }
  }

  async onCreate() {
    this.boxes = await BoxSim.create(this.shotBlockers);
    this.syncWallPanels();
    for (const snapshot of this.structure.snapshot()) {
      const synced = new StructuralNetState();
      Object.assign(synced, snapshot);
      this.state.structure.set(snapshot.id, synced);
    }
    for (let index = 0; index < this.boxes.boxCount; index += 1) {
      const synced = new BoxNetState();
      Object.assign(synced, this.boxes.snapshot(index));
      this.state.boxes.set(synced.id, synced);
    }
    this.sim.firing = GameRoom.targetsFire;
    for (const target of this.sim.targets) {
      const synced = new TargetNetState();
      synced.id = target.def.id;
      synced.weaponSlot = target.def.weaponSlot;
      synced.x = target.x;
      synced.z = target.z;
      this.state.targets.set(target.def.id, synced);
    }
    this.setSimulationInterval((deltaMs) => this.tick(deltaMs), 1000 / 30);
  }

  private respawn(id: string) {
    const player = this.state.players.get(id);
    if (!player) return;
    const spawn = this.pickSpawn();
    if (!respawnPlayerState(player, spawn, PLAYER_MAX_HEALTH)) return;
    this.boxes?.removeRagdoll(id);
    this.boxes?.setAlive(id, true, spawn);
    // The next pose is the first one again, so the teleport is not speed-limited.
    this.lastPoseAt.delete(id);
    this.broadcast(MESSAGES.respawned, { id, ...spawn } satisfies RespawnedMessage);
  }

  onJoin(client: Client) {
    const player = new PlayerState();
    player.id = client.sessionId;
    this.state.players.set(client.sessionId, player);
    this.boxes?.addPlayer(client.sessionId, player);
  }

  onDispose() {
    this.boxes?.dispose();
  }

  onLeave(client: Client, _code: CloseCode) {
    this.state.players.delete(client.sessionId);
    this.boxes?.removePlayer(client.sessionId);
    this.boxes?.removeRagdoll(client.sessionId);
    this.lastPoseAt.delete(client.sessionId);
    this.lastShotAt.delete(client.sessionId);
    this.lastExplosiveAt.delete(client.sessionId);
  }
}
