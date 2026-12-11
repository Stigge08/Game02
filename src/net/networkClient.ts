import { Callbacks, Client, type Room } from "@colyseus/sdk";
import type { GameState } from "../../shared/gameState.js";
import {
  DEFAULT_SERVER_PORT,
  GAME_ROOM,
  MESSAGES,
  POSE_SEND_RATE,
  type BoxHitMessage,
  type DiedMessage,
  type ExplosiveMessage,
  type ExplosionMessage,
  type HitMessage,
  type PoseMessage,
  type RespawnedMessage,
  type ShotMessage,
  type WeaponEffectMessage,
} from "../../shared/protocol.js";
import type { StructuralSnapshot } from "../../shared/structuralIntegrity.js";
import type { DebrisSnapshot } from "../game/physicsDebris.js";
import { NetSimulator } from "./netConditions.js";
import type { NetworkPort } from "../application/ports/network.js";
import type { RagdollSnapshot } from "../../shared/ragdolls.js";
import type { WallPanelSnapshot } from "../../shared/wallPanels.js";

export type NetworkStatus = "offline" | "connecting" | "online" | "error";

export type LocalPlayerState = { health: number; alive: boolean; kills: number; deaths: number };

export type TargetSnapshot = { x: number; z: number; health: number; alive: boolean; weaponSlot: 0 | 1 | 2 };

export type BoxSnapshot = {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  holder: string;
};

export type NetworkEvents = {
  onExplosive?: (id: string, explosive: ExplosiveMessage["origin"] & { kind: ExplosiveMessage["kind"] }) => void;
  onExplosiveRemove?: (id: string) => void;
  onExplosion?: (position: ExplosionMessage) => void;
  onExplosiveRejected?: (reason: string) => void;
  onBox?: (id: string, box: BoxSnapshot) => void;
  onBoxHit?: (hit: BoxHitMessage) => void;
  onStructure?: (id: string, snapshot: StructuralSnapshot) => void;
  onDebris?: (snapshot: DebrisSnapshot) => void;
  onDebrisRemove?: (id: string) => void;
  onCosmeticDebris?: (id: string) => void;
  onWeaponEffect?: (effect: WeaponEffectMessage) => void;
  onTarget?: (id: string, target: TargetSnapshot) => void;
  onProjectile?: (id: string, position: { x: number; y: number; z: number }) => void;
  onProjectileRemove?: (id: string) => void;
  onHit?: (hit: HitMessage) => void;
  onDied?: (died: DiedMessage) => void;
  onRagdoll?: (snapshot: RagdollSnapshot) => void;
  onRagdollRemove?: (id: string) => void;
  onWallPanel?: (snapshot: WallPanelSnapshot) => void;
  onRespawned?: (respawned: RespawnedMessage) => void;
  onLocalState?: (state: LocalPlayerState) => void;
  onRemoteAlive?: (id: string, alive: boolean) => void;
  onStatus?: (status: NetworkStatus, detail?: string) => void;
  onRemoteJoin?: (id: string, pose: PoseMessage) => void;
  onRemoteLeave?: (id: string) => void;
  onRemotePose?: (id: string, pose: PoseMessage) => void;
};

const POSE_EPSILON = 1e-3;

/** Online mode is opt-in with `?online=1`; `?server=` overrides the server URL. */
export function onlineSettings(
  location: { search: string; protocol: string; hostname: string },
): { enabled: boolean; url: string } {
  const params = new URLSearchParams(location.search);
  const scheme = location.protocol === "https:" ? "https" : "http";
  return {
    enabled: params.get("online") === "1",
    url: params.get("server") ?? `${scheme}://${location.hostname}:${DEFAULT_SERVER_PORT}`,
  };
}

function poseOf(source: PoseMessage): PoseMessage {
  return { x: source.x, y: source.y, z: source.z, yaw: source.yaw, pitch: source.pitch };
}

function samePose(a: PoseMessage, b: PoseMessage): boolean {
  return (
    Math.abs(a.x - b.x) < POSE_EPSILON &&
    Math.abs(a.y - b.y) < POSE_EPSILON &&
    Math.abs(a.z - b.z) < POSE_EPSILON &&
    Math.abs(a.yaw - b.yaw) < POSE_EPSILON &&
    Math.abs(a.pitch - b.pitch) < POSE_EPSILON
  );
}

export class NetworkClient implements NetworkPort {
  private room?: Room<GameState>;
  private statusValue: NetworkStatus = "offline";
  private sinceSend = 0;
  private lastSent?: PoseMessage;
  private readonly remoteIds = new Set<string>();
  private readonly remoteAlive = new Map<string, boolean>();
  private local: LocalPlayerState = { health: 100, alive: true, kills: 0, deaths: 0 };

  constructor(
    private readonly url: string,
    private readonly events: NetworkEvents = {},
    private readonly simulator = new NetSimulator({ latencyMs: 0, jitterMs: 0, loss: 0 }),
  ) {}

  get simulated(): boolean {
    return this.simulator.active;
  }

  get status(): NetworkStatus {
    return this.statusValue;
  }

  get localId(): string | undefined {
    return this.room?.sessionId;
  }

  get localState(): LocalPlayerState {
    return this.local;
  }

  /** Reports a shot; the server decides the target and the damage. */
  sendShot(shot: ShotMessage): void {
    if (this.statusValue !== "online") return;
    const room = this.room;
    this.simulator.run(() => room?.send(MESSAGES.shot, shot));
  }

  sendExplosive(message: ExplosiveMessage): void {
    this.sendReliable(MESSAGES.explosive, {
      kind: message.kind,
      origin: { ...message.origin },
      direction: { ...message.direction },
    } satisfies ExplosiveMessage);
  }

  sendGrab(boxId: string): void {
    this.sendReliable(MESSAGES.grab, { boxId });
  }

  sendRelease(): void {
    this.sendReliable(MESSAGES.release, {});
  }

  sendThrow(direction: { x: number; y: number; z: number }): void {
    this.sendReliable(MESSAGES.throw, { direction });
  }

  private sendReliable(type: string, message: unknown): void {
    if (this.statusValue !== "online") return;
    const room = this.room;
    this.simulator.run(() => room?.send(type, message));
  }

  get remotePlayerCount(): number {
    return this.remoteIds.size;
  }

  async connect(): Promise<void> {
    if (this.room || this.statusValue === "connecting") return;
    this.setStatus("connecting");
    try {
      const room = await new Client(this.url).joinOrCreate<GameState>(GAME_ROOM);
      this.room = room;
      this.bind(room);
      this.setStatus("online");
    } catch (error) {
      this.setStatus("error", error instanceof Error ? error.message : String(error));
    }
  }

  /** Call every frame; sends the local pose at the network rate and only when it changed. */
  update(delta: number, pose: PoseMessage): void {
    if (this.statusValue !== "online" || !this.room) return;
    this.sinceSend += delta;
    if (this.sinceSend < 1 / POSE_SEND_RATE) return;
    this.sinceSend = 0;
    if (this.lastSent && samePose(this.lastSent, pose)) return;
    const sent = poseOf(pose);
    this.lastSent = sent;
    const room = this.room;
    this.simulator.run(() => room.send(MESSAGES.pose, sent), true);
  }

  async disconnect(): Promise<void> {
    const room = this.room;
    this.room = undefined;
    this.remoteIds.clear();
    this.remoteAlive.clear();
    this.lastSent = undefined;
    if (room) await room.leave();
    this.setStatus("offline");
  }

  private bind(room: Room<GameState>): void {
    const callbacks = Callbacks.get(room);
    callbacks.onAdd("players", (player, id) => {
      if (id === room.sessionId) {
        callbacks.onChange(player, () => {
          this.local = {
            health: player.health,
            alive: player.alive,
            kills: player.kills,
            deaths: player.deaths,
          };
          this.events.onLocalState?.(this.local);
        });
        return;
      }
      this.remoteIds.add(id);
      this.remoteAlive.set(id, player.alive);
      this.events.onRemoteJoin?.(id, poseOf(player));
      if (!player.alive) this.events.onRemoteAlive?.(id, false);
      callbacks.onChange(player, () => {
        if (this.remoteAlive.get(id) !== player.alive) {
          this.remoteAlive.set(id, player.alive);
          this.events.onRemoteAlive?.(id, player.alive);
        }
        const pose = poseOf(player);
        this.simulator.run(() => {
          if (this.remoteIds.has(id)) this.events.onRemotePose?.(id, pose);
        }, true);
      });
    });
    callbacks.onRemove("players", (_player, id) => {
      this.remoteAlive.delete(id);
      if (this.remoteIds.delete(id)) this.events.onRemoteLeave?.(id);
    });
    const emitTarget = (id: string, target: { x: number; z: number; health: number; alive: boolean; weaponSlot: number }) =>
      this.events.onTarget?.(id, { x: target.x, z: target.z, health: target.health, alive: target.alive, weaponSlot: target.weaponSlot === 1 ? 1 : target.weaponSlot === 2 ? 2 : 0 });
    callbacks.onAdd("targets", (target, id) => {
      emitTarget(id, target);
      callbacks.onChange(target, () => emitTarget(id, target));
    });
    const pendingStructure = new Map<string, StructuralSnapshot>();
    let structureFlushScheduled = false;
    const emitStructure = (id: string, state: StructuralSnapshot) => {
      const snapshot = { id, integrity: state.integrity, supported: state.supported };
      if (!this.simulator.active) {
        this.events.onStructure?.(id, snapshot);
        return;
      }
      pendingStructure.set(id, snapshot);
      if (structureFlushScheduled) return;
      structureFlushScheduled = true;
      queueMicrotask(() => {
        structureFlushScheduled = false;
        const batch = [...pendingStructure];
        pendingStructure.clear();
        this.simulator.run(() => {
          if (this.room !== room) return;
          for (const [componentId, component] of batch) this.events.onStructure?.(componentId, component);
        });
      });
    };
    callbacks.onAdd("structure", (component, id) => {
      emitStructure(id, component);
      callbacks.onChange(component, () => emitStructure(id, component));
    });
    const emitDebris = (id: string, debris: DebrisSnapshot) => {
      const snapshot = {
        id, x: debris.x, y: debris.y, z: debris.z,
        qx: debris.qx, qy: debris.qy, qz: debris.qz, qw: debris.qw, remaining: debris.remaining,
      };
      this.simulator.run(() => {
        if (this.room === room) this.events.onDebris?.(snapshot);
      });
    };
    callbacks.onAdd("debris", (debris, id) => {
      emitDebris(id, debris);
      callbacks.onChange(debris, () => emitDebris(id, debris));
    });
    callbacks.onRemove("debris", (_debris, id) => this.simulator.run(() => {
      if (this.room === room) this.events.onDebrisRemove?.(id);
    }));
    callbacks.onAdd("ragdolls", (ragdoll, id) => {
      const snapshot: RagdollSnapshot = {
        id,
        kind: ragdoll.kind === "target" ? "target" : "player",
        weaponSlot: ragdoll.weaponSlot === 1 ? 1 : ragdoll.weaponSlot === 2 ? 2 : 0,
        x: ragdoll.x,
        y: ragdoll.y,
        z: ragdoll.z,
        qx: ragdoll.qx,
        qy: ragdoll.qy,
        qz: ragdoll.qz,
        qw: ragdoll.qw,
        remaining: ragdoll.remaining,
      };
      this.events.onRagdoll?.(snapshot);
      callbacks.onChange(ragdoll, () => this.events.onRagdoll?.({
        ...snapshot,
        x: ragdoll.x,
        y: ragdoll.y,
        z: ragdoll.z,
        qx: ragdoll.qx,
        qy: ragdoll.qy,
        qz: ragdoll.qz,
        qw: ragdoll.qw,
        remaining: ragdoll.remaining,
      }));
    });
    callbacks.onRemove("ragdolls", (_ragdoll, id) => {
      this.events.onRagdollRemove?.(id);
    });
    callbacks.onAdd("wallPanels", (panel, id) => {
      const snapshot: WallPanelSnapshot = {
        id,
        componentId: panel.componentId,
        integrity: panel.integrity,
        maxIntegrity: panel.maxIntegrity,
        supported: panel.supported,
      };
      this.events.onWallPanel?.(snapshot);
      callbacks.onChange(panel, () => this.events.onWallPanel?.({
        ...snapshot,
        integrity: panel.integrity,
        maxIntegrity: panel.maxIntegrity,
        supported: panel.supported,
      }));
    });
    room.onMessage(MESSAGES.cosmeticDebris, (message: { id: string }) => this.events.onCosmeticDebris?.(message.id));
    room.onMessage(MESSAGES.weaponEffect, (effect: WeaponEffectMessage) => this.events.onWeaponEffect?.(effect));
    callbacks.onAdd("projectiles", (projectile, id) => {
      this.events.onProjectile?.(id, projectile);
      callbacks.onChange(projectile, () => this.events.onProjectile?.(id, projectile));
    });
    callbacks.onRemove("projectiles", (_projectile, id) => this.events.onProjectileRemove?.(id));
    const emitExplosive = (id: string, explosive: { kind: string; x: number; y: number; z: number }) => {
      if (explosive.kind !== "grenade" && explosive.kind !== "impactGrenade") {
        console.error(`Unknown server explosive kind: ${explosive.kind}`);
        return;
      }
      this.events.onExplosive?.(id, {
        kind: explosive.kind, x: explosive.x, y: explosive.y, z: explosive.z,
      });
    };
    callbacks.onAdd("explosives", (explosive, id) => {
      emitExplosive(id, explosive);
      callbacks.onChange(explosive, () => emitExplosive(id, explosive));
    });
    callbacks.onRemove("explosives", (_explosive, id) => this.events.onExplosiveRemove?.(id));
    room.onMessage(MESSAGES.explosion, (message: ExplosionMessage) => this.events.onExplosion?.(message));
    room.onMessage(MESSAGES.explosiveRejected, (reason: string) => this.events.onExplosiveRejected?.(reason));
    const emitBox = (id: string, box: BoxSnapshot) =>
      this.events.onBox?.(id, {
        x: box.x,
        y: box.y,
        z: box.z,
        qx: box.qx,
        qy: box.qy,
        qz: box.qz,
        qw: box.qw,
        holder: box.holder,
      });
    callbacks.onAdd("boxes", (box, id) => {
      emitBox(id, box);
      callbacks.onChange(box, () => emitBox(id, box));
    });
    room.onMessage(MESSAGES.boxHit, (message: BoxHitMessage) => this.events.onBoxHit?.(message));
    room.onMessage(MESSAGES.hit, (message: HitMessage) => this.events.onHit?.(message));
    room.onMessage(MESSAGES.died, (message: DiedMessage) => this.events.onDied?.(message));
    room.onMessage(MESSAGES.respawned, (message: RespawnedMessage) =>
      this.events.onRespawned?.(message),
    );
    room.onLeave(() => {
      if (this.room !== room) return;
      for (const id of this.remoteIds) this.events.onRemoteLeave?.(id);
      this.remoteIds.clear();
      this.room = undefined;
      this.setStatus("offline", "Connection closed");
    });
    room.onError((_code, message) => this.setStatus("error", message));
  }

  private setStatus(status: NetworkStatus, detail?: string): void {
    this.statusValue = status;
    this.events.onStatus?.(status, detail);
  }
}
