import { Client, CloseCode, Room } from "colyseus";
import {
  isPoseMessage,
  isShotMessage,
  MAX_PLAYERS,
  MESSAGES,
  PLAYER_MAX_HEALTH,
  POSE_SEND_RATE,
  RESPAWN_DELAY_SECONDS,
  SPAWN_POINTS,
  WEAPON_RULES,
  type DiedMessage,
  type HitMessage,
  type PoseMessage,
  type RespawnedMessage,
  type ShotMessage,
} from "../../shared/protocol.js";
import { SHOT_BLOCKERS } from "../../shared/arena.js";
import { playerBounds, resolveShot, type ShotTarget } from "./hitscan.js";
import { validatePose } from "./poseValidation.js";
import {
  GameState,
  PlayerState,
  ProjectileNetState,
  TargetNetState,
} from "../../shared/gameState.js";
import { targetBounds } from "../../shared/targets.js";
import { TargetSim } from "./targetSim.js";

export class GameRoom extends Room<{ state: GameState }> {
  maxClients = MAX_PLAYERS;
  patchRate = 1000 / POSE_SEND_RATE;
  state = new GameState();
  /** Server-wide switch for AI target fire; tests turn it off to keep fights deterministic. */
  static targetsFire = true;
  readonly sim = new TargetSim();
  private readonly lastPoseAt = new Map<string, number>();
  private readonly lastShotAt = new Map<string, number>();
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
    },
    [MESSAGES.shot]: (client: Client, message: ShotMessage) => this.handleShot(client, message),
  };

  private handleShot(client: Client, message: ShotMessage) {
    const shooter = this.state.players.get(client.sessionId);
    if (!shooter || !shooter.alive || !isShotMessage(message)) return;
    const rule = WEAPON_RULES[message.weapon];
    const now = Date.now();
    const last = this.lastShotAt.get(client.sessionId);
    if (last !== undefined && now - last < (1000 / rule.shotsPerSecond) * this.fireRateTolerance) return;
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
    const hit = resolveShot(message, shooter, candidates, SHOT_BLOCKERS);
    if (!hit) return;

    const targetResult = this.sim.damage(hit.id, rule.damage);
    if (targetResult) {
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

  /** Applies damage to a player and handles death. Returns true when this damage killed them. */
  private damagePlayer(victim: PlayerState, damage: number, killerId: string): boolean {
    if (!victim.alive) return false;
    victim.health = Math.max(0, victim.health - damage);
    if (victim.health > 0) return false;
    victim.alive = false;
    victim.deaths += 1;
    this.broadcast(MESSAGES.died, { victim: victim.id, killer: killerId } satisfies DiedMessage);
    this.clock.setTimeout(() => this.respawn(victim.id), RESPAWN_DELAY_SECONDS * 1000);
    return true;
  }

  private tick(deltaMs: number) {
    const players = [...this.state.players.values()];
    this.sim.update(deltaMs / 1000, players, (playerId, damage, targetId) => {
      const victim = this.state.players.get(playerId);
      if (victim) this.damagePlayer(victim, damage, targetId);
    });
    for (const target of this.sim.targets) {
      const synced = this.state.targets.get(target.def.id);
      if (!synced) continue;
      synced.x = target.x;
      synced.z = target.z;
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

  onCreate() {
    this.sim.firing = GameRoom.targetsFire;
    for (const target of this.sim.targets) {
      const synced = new TargetNetState();
      synced.id = target.def.id;
      synced.x = target.x;
      synced.z = target.z;
      this.state.targets.set(target.def.id, synced);
    }
    this.setSimulationInterval((deltaMs) => this.tick(deltaMs), 1000 / 30);
  }

  private respawn(id: string) {
    const player = this.state.players.get(id);
    if (!player || player.alive) return;
    const spawn = this.pickSpawn();
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.health = PLAYER_MAX_HEALTH;
    player.alive = true;
    // The next pose is the first one again, so the teleport is not speed-limited.
    this.lastPoseAt.delete(id);
    this.broadcast(MESSAGES.respawned, { id, ...spawn } satisfies RespawnedMessage);
  }

  onJoin(client: Client) {
    const player = new PlayerState();
    player.id = client.sessionId;
    this.state.players.set(client.sessionId, player);
  }

  onLeave(client: Client, _code: CloseCode) {
    this.state.players.delete(client.sessionId);
    this.lastPoseAt.delete(client.sessionId);
    this.lastShotAt.delete(client.sessionId);
  }
}
