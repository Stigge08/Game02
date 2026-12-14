import { Callbacks, Client, type Room } from "@colyseus/sdk";
import type { GameState } from "../../shared/gameState.js";
import {
  DEFAULT_SERVER_PORT,
  GAME_ROOM,
  MESSAGES,
  POSE_SEND_RATE,
  type BoxHitMessage,
  type ClassLoadoutConfirmedMessage,
  type ClassLoadoutRejectedMessage,
  type ClassToolActionValidatedMessage,
  type PackPickupFeedback,
  type ClassToolActionRejectedMessage,
  type BotDifficultyMessage,
  type DiedMessage,
  type DownedMessage,
  type RevivedMessage,
  type ReviveStatusMessage,
  type ExplosiveMessage,
  type ExplosionMessage,
  type FractureMessage,
  type HitMessage,
  type PoseMessage,
  type RespawnedMessage,
  type ShotMessage,
  type WeaponEffectMessage,
} from "../../shared/protocol.js";
import { NetSimulator } from "./netConditions.js";
import type { NetworkPort } from "../application/ports/network.js";
import type { SoldierClassId } from "../../shared/soldierClasses.js";
import type { RagdollSnapshot } from "../../shared/ragdolls.js";
import type { RagdollWeaponSlot } from "../../shared/ragdolls.js";
import type { MedicalKitSnapshot } from "../game/medicalKitPhysics.js";
import type { MedicalKitFeedback } from "../../shared/medicalKit.js";
import type { PortablePackSnapshot } from "../game/portablePackPhysics.js";
import { STICKY_BOMB_CAPACITY, type AmmoSupplyMessage } from "../../shared/ammoCrate.js";
import type { BotTeamChoice } from "../../shared/playSession.js";
import type { BinocularSpot } from "../../shared/binoculars.js";
import type { RepairTarget, RepairStatus } from "../../shared/repairTool.js";
import type { FieldToolView } from "../../shared/fieldTools.js";
import type { ArtilleryRequest, ArtilleryFeedback } from "../../shared/artillery.js";
import { isSentryVariant, type SentryFeedback, type SentryRequest, type SentrySnapshot } from "../../shared/sentry.js";

export type BrickUpdate = { index: number; value: number };

export type NetworkStatus = "offline" | "connecting" | "online" | "error";

export type LocalPlayerState = { health: number; alive: boolean; downed: boolean; bleedoutRemaining: number; kills: number; deaths: number };
export type PlayerClassLoadoutSnapshot = { classId: SoldierClassId; toolOptionIds: string[] };

export type TargetSnapshot = { x: number; z: number; health: number; alive: boolean; weaponSlot: RagdollWeaponSlot; yaw: number; pitch: number; aiming: boolean };

export type BoxSnapshot = {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  holder: string;
  /** False once an explosive barrel has detonated. */
  active: boolean;
  burning: boolean;
};

export type NetworkEvents = {
  onArtilleryFeedback?: (feedback: ArtilleryFeedback) => void;
  onDeployableDepleted?: (point: { x: number; y: number; z: number }) => void;
  onRepairStatus?: (status: RepairStatus | null) => void;
  onBinocularSpot?: (spot: BinocularSpot) => void;
  onFieldTools?: (devices: ReadonlyMap<string, FieldToolView>) => void;
  onDamageBearing?: (bearing: number) => void;
  onRound?: (round: GameState["round"]) => void;
  onCheckpointReset?: () => void;
  onSparringNotice?: (message: string) => void;
  onSparringDebug?: (message: { id: string; state: string; visible: boolean; goal?: { x: number; z: number } }) => void;
  onSentry?: (snapshot: SentrySnapshot) => void;
  onSentryRemove?: (id: string) => void;
  onSentryFeedback?: (feedback: SentryFeedback) => void;
  onAmmoCrate?: (snapshot: PortablePackSnapshot) => void;
  onAmmoCrateRemove?: (id: string) => void;
  onAmmoCrateDepleted?: (position: { x: number; y: number; z: number }) => void;
  onAmmoSupply?: (message: AmmoSupplyMessage) => void;
  onMedicalKit?: (snapshot: MedicalKitSnapshot) => void;
  onMedicalKitRemove?: (id: string) => void;
  onMedicalKitDepleted?: (position: { x: number; y: number; z: number }) => void;
  onMedicalKitFeedback?: (feedback: MedicalKitFeedback | undefined) => void;
  onExplosive?: (id: string, explosive: ExplosiveMessage["origin"] & { kind: ExplosiveMessage["kind"]; holder: string; ownerId: string; lifecycle: string; placementMode: string; armed: boolean; qx: number; qy: number; qz: number; qw: number }) => void;
  onExplosiveRemove?: (id: string) => void;
  onExplosion?: (position: ExplosionMessage) => void;
  onExplosiveRejected?: (reason: string) => void;
  onStickyAmmo?: (ammo: number) => void;
  onClassLoadoutConfirmed?: (loadout: PlayerClassLoadoutSnapshot) => void;
  onClassLoadoutQueued?: (loadout: PlayerClassLoadoutSnapshot) => void;
  onClassLoadoutRejected?: (reason: ClassLoadoutRejectedMessage["reason"]) => void;
  onClassToolValidated?: (result: ClassToolActionValidatedMessage) => void;
  onPackPickupFeedback?: (feedback: PackPickupFeedback) => void;
  onClassToolRejected?: (result: ClassToolActionRejectedMessage) => void;
  onLocalClassLoadout?: (loadout: PlayerClassLoadoutSnapshot) => void;
  onRemoteClassLoadout?: (id: string, loadout: PlayerClassLoadoutSnapshot) => void;
  onBox?: (id: string, box: BoxSnapshot) => void;
  onBoxHit?: (hit: BoxHitMessage) => void;
  /** Authoritative brick values changed in one state patch (encoding in shared/fracture.ts). */
  onBricks?: (updates: BrickUpdate[]) => void;
  onFracture?: (impact: FractureMessage) => void;
  onWeaponEffect?: (effect: WeaponEffectMessage) => void;
  onTarget?: (id: string, target: TargetSnapshot) => void;
  onProjectile?: (id: string, position: { kind: "bullet" | "impactGrenade"; x: number; y: number; z: number }) => void;
  onProjectileRemove?: (id: string) => void;
  onHit?: (hit: HitMessage) => void;
  onDied?: (died: DiedMessage) => void;
  onDowned?: (message: DownedMessage) => void;
  onRevived?: (message: RevivedMessage) => void;
  onReviveStatus?: (message: ReviveStatusMessage) => void;
  onRagdoll?: (snapshot: RagdollSnapshot) => void;
  onRagdollRemove?: (id: string) => void;
  onRespawned?: (respawned: RespawnedMessage) => void;
  onLocalState?: (state: LocalPlayerState) => void;
  onRemoteAlive?: (id: string, alive: boolean) => void;
  onRemoteDowned?: (id: string, downed: boolean) => void;
  onStatus?: (status: NetworkStatus, detail?: string) => void;
  onRemoteJoin?: (id: string, pose: PoseMessage, actor?: { team: number; bot: boolean }) => void;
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

function poseOf(source: Omit<PoseMessage, "equippedWeapon"> & { equippedWeapon?: number }): PoseMessage {
  return {
    x: source.x,
    y: source.y,
    z: source.z,
    yaw: source.yaw,
    pitch: source.pitch,
    crouching: source.crouching ?? false,
    ...(source.grounded === undefined ? {} : { grounded: source.grounded }),
    ...(source.verticalVelocity === undefined ? {} : { verticalVelocity: source.verticalVelocity }),
    aiming: source.aiming ?? false,
    equippedWeapon: source.equippedWeapon === -1 || source.equippedWeapon === 1 || source.equippedWeapon === 2
      ? source.equippedWeapon : 0,
  };
}

function samePose(a: PoseMessage, b: PoseMessage): boolean {
  return (
    Math.abs(a.x - b.x) < POSE_EPSILON &&
    Math.abs(a.y - b.y) < POSE_EPSILON &&
    Math.abs(a.z - b.z) < POSE_EPSILON &&
    Math.abs(a.yaw - b.yaw) < POSE_EPSILON &&
    Math.abs(a.pitch - b.pitch) < POSE_EPSILON &&
    (a.crouching ?? false) === (b.crouching ?? false) &&
    (a.grounded ?? null) === (b.grounded ?? null) &&
    Math.abs((a.verticalVelocity ?? 0) - (b.verticalVelocity ?? 0)) < POSE_EPSILON &&
    (a.aiming ?? false) === (b.aiming ?? false) &&
    (a.equippedWeapon ?? 0) === (b.equippedWeapon ?? 0)
  );
}

export class NetworkClient implements NetworkPort {
  private room?: Room<GameState>;
  private statusValue: NetworkStatus = "offline";
  private sinceSend = 0;
  private lastSent?: PoseMessage;
  private readonly remoteIds = new Set<string>();
  private readonly remoteAlive = new Map<string, boolean>();
  private readonly remoteDowned = new Map<string, boolean>();
  private nextToolRequestId = 0;
  private local: LocalPlayerState = { health: 100, alive: true, downed: false, bleedoutRemaining: 0, kills: 0, deaths: 0 };

  constructor(
    private readonly url: string,
    private readonly events: NetworkEvents = {},
    private readonly simulator = new NetSimulator({ latencyMs: 0, jitterMs: 0, loss: 0 }),
    private readonly roomName = GAME_ROOM,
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

  teamOf(id: string): number {
    return this.room?.state.players.get(id)?.team ?? 0;
  }

  sendRepairIntent(target: RepairTarget | null): void {
    this.sendReliable(MESSAGES.repairIntent, target);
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

  sendStickyDetonate(): void { this.sendReliable(MESSAGES.detonateSticky, {}); }
  sendStickyGrab(stickyId: string): void { this.sendReliable(MESSAGES.grabSticky, { stickyId }); }
  sendMedicalKitGrab(id: string): string | undefined { return this.sendPackGrab(MESSAGES.grabMedicalKit, id); }
  sendAmmoCrateGrab(id: string): string | undefined { return this.sendPackGrab(MESSAGES.grabAmmoCrate, id); }
  sendWeaponReload(weapon: number): void { this.sendReliable(MESSAGES.reloadWeapon, { weapon }); }
  sendWeaponSelection(weapon: number): void { this.sendReliable(MESSAGES.selectWeapon, { weapon }); }
  sendStickyReload(): void { this.sendReliable(MESSAGES.reloadSticky, {}); }
  sendSentryAction(request: SentryRequest): void { this.sendReliable(MESSAGES.sentryAction, request); }
  sendArtilleryAction(request: ArtilleryRequest): void { this.sendReliable(MESSAGES.artilleryAction, request); }

  requestEarlyRespawn(): void { this.sendReliable(MESSAGES.earlyRespawn, {}); }

  sendClassLoadout(classId: SoldierClassId, toolOptionIds: readonly string[]): void {
    this.sendReliable(MESSAGES.setClassLoadout, { classId, toolOptionIds: [...toolOptionIds] });
  }

  lockClassLoadout(): void {
    this.sendReliable(MESSAGES.lockClassLoadout, {});
  }

  sendClassToolAction(toolOptionId: string): string | undefined {
    const requestId = this.toolRequestId();
    if (!requestId) return;
    this.sendReliable(MESSAGES.useClassTool, { requestId, toolOptionId });
    return requestId;
  }

  private sendPackGrab(type: typeof MESSAGES.grabMedicalKit | typeof MESSAGES.grabAmmoCrate, id: string): string | undefined {
    const requestId = this.toolRequestId();
    if (!requestId) return;
    this.sendReliable(type, { id, requestId });
    return requestId;
  }

  private toolRequestId(): string | undefined {
    if (this.statusValue === "online" && this.room) return `${this.room.sessionId}-tool-${++this.nextToolRequestId}`;
  }

  sendBotDifficulty(percent: number): void {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      throw new RangeError("Bot difficulty must be an integer from 0 to 100");
    }
    this.sendReliable(MESSAGES.botDifficulty, { percent } satisfies BotDifficultyMessage);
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

  spawnSparringBot(choice: BotTeamChoice): void { this.sendReliable(MESSAGES.spawnSparringBot, choice); }
  removeSparringBot(id: string): void { this.sendReliable(MESSAGES.removeSparringBot, id); }
  setSparringDebug(enabled: boolean): void { this.sendReliable(MESSAGES.sparringDebug, enabled); }
  startCheckpoint(): void { this.sendReliable(MESSAGES.startCheckpoint, {}); }
  restartCheckpoint(): void { this.sendReliable(MESSAGES.restartCheckpoint, {}); }

  get remotePlayerCount(): number {
    return this.remoteIds.size;
  }

  async connect(): Promise<void> {
    if (this.room || this.statusValue === "connecting") return;
    this.setStatus("connecting");
    try {
      const room = await new Client(this.url).joinOrCreate<GameState>(this.roomName);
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
    this.remoteDowned.clear();
    this.lastSent = undefined;
    if (room) await room.leave();
    this.setStatus("offline");
  }

  private bind(room: Room<GameState>): void {
    const callbacks = Callbacks.get(room);
    room.onMessage(MESSAGES.artilleryFeedback, (feedback: ArtilleryFeedback) => this.events.onArtilleryFeedback?.(feedback));
    room.onMessage(MESSAGES.deployableDepleted, (point: { x: number; y: number; z: number }) => this.events.onDeployableDepleted?.(point));
    room.onMessage(MESSAGES.damageBearing, (bearing: unknown) => {
      if (typeof bearing === "number" && Number.isFinite(bearing)) this.events.onDamageBearing?.(bearing);
    });
    if (this.events.onRound) room.onStateChange((state) => this.events.onRound?.(state.round));
    if (this.events.onFieldTools) room.onStateChange((state) => {
      const devices = new Map<string, FieldToolView>();
      for (const [owner, device] of state.fieldTools) {
        if (device.kind !== "mine" && device.kind !== "artillery") continue;
        const { kind, x, y, z, rounds, armed, warning, strikeX, strikeY, strikeZ, operator, baseYaw, aimYaw, aimPitch, moving, health } = device;
        devices.set(owner, { kind, x, y, z, rounds, armed, operator, baseYaw, aimYaw, aimPitch, moving, health,
          warning: warning ? { x: strikeX, y: strikeY, z: strikeZ } : undefined });
      }
      this.events.onFieldTools?.(devices);
    });
    room.onMessage(MESSAGES.resetCheckpointWorld, () => {
      this.lastSent = undefined;
      this.events.onCheckpointReset?.();
    });
    room.onMessage(MESSAGES.sparringNotice, (message: string) => this.events.onSparringNotice?.(message));
    room.onMessage(MESSAGES.binocularSpot, (spot: BinocularSpot) => this.events.onBinocularSpot?.(spot));
    room.onMessage(MESSAGES.repairStatus, (status: RepairStatus | null) => this.events.onRepairStatus?.(status));
    room.onMessage(MESSAGES.sparringDebug, (message) => this.events.onSparringDebug?.(message));
    callbacks.onAdd("players", (player, id) => {
      const emitClassLoadout = () => {
        const snapshot: PlayerClassLoadoutSnapshot = {
          classId: player.classId as SoldierClassId,
          toolOptionIds: [...player.toolOptionIds],
        };
        if (id === room.sessionId) this.events.onLocalClassLoadout?.(snapshot);
        else this.events.onRemoteClassLoadout?.(id, snapshot);
      };
      emitClassLoadout();
      if (id === room.sessionId) {
        callbacks.onChange(player, () => {
          this.local = {
            health: player.health,
            alive: player.alive,
            downed: player.downed,
            bleedoutRemaining: player.bleedoutRemaining,
            kills: player.kills,
            deaths: player.deaths,
          };
          this.events.onLocalState?.(this.local);
          emitClassLoadout();
        });
        return;
      }
      this.remoteIds.add(id);
      this.remoteAlive.set(id, player.alive);
      this.remoteDowned.set(id, player.downed);
      this.events.onRemoteJoin?.(id, poseOf(player), { team: player.team, bot: player.bot });
      this.events.onRemoteDowned?.(id, player.downed);
      if (!player.alive) this.events.onRemoteAlive?.(id, false);
      callbacks.onChange(player, () => {
        emitClassLoadout();
        if (this.remoteAlive.get(id) !== player.alive) {
          this.remoteAlive.set(id, player.alive);
          this.events.onRemoteAlive?.(id, player.alive);
        }
        if (this.remoteDowned.get(id) !== player.downed) {
          this.remoteDowned.set(id, player.downed);
          this.events.onRemoteDowned?.(id, player.downed);
        }
        const pose = poseOf(player);
        this.simulator.run(() => {
          if (this.remoteIds.has(id)) this.events.onRemotePose?.(id, pose);
        }, true);
      });
    });
    callbacks.onRemove("players", (_player, id) => {
      this.remoteAlive.delete(id);
      this.remoteDowned.delete(id);
      if (this.remoteIds.delete(id)) this.events.onRemoteLeave?.(id);
    });
    const emitTarget = (id: string, target: { x: number; z: number; health: number; alive: boolean; weaponSlot: number; yaw: number; pitch: number; aiming: boolean }) =>
      this.events.onTarget?.(id, {
        x: target.x,
        z: target.z,
        health: target.health,
        alive: target.alive,
        weaponSlot: target.weaponSlot === -1 ? -1 : target.weaponSlot === 1 ? 1 : target.weaponSlot === 2 ? 2 : 0,
        yaw: target.yaw,
        pitch: target.pitch,
        aiming: target.aiming,
      });
    callbacks.onAdd("targets", (target, id) => {
      emitTarget(id, target);
      callbacks.onChange(target, () => emitTarget(id, target));
    });
    // Brick changes are batched per patch so the client can group detached bricks into islands.
    const pendingBricks = new Map<number, number>();
    let bricksFlushScheduled = false;
    callbacks.onChange("bricks", (key, value) => {
      const index = Number(key);
      if (!Number.isInteger(index) || typeof value !== "number") return;
      pendingBricks.set(index, value);
      if (bricksFlushScheduled) return;
      bricksFlushScheduled = true;
      queueMicrotask(() => {
        bricksFlushScheduled = false;
        const batch = [...pendingBricks].map(([brick, brickValue]) => ({ index: brick, value: brickValue }));
        pendingBricks.clear();
        this.simulator.run(() => {
          if (this.room === room) this.events.onBricks?.(batch);
        });
      });
    });
    room.onMessage(MESSAGES.fracture, (impact: FractureMessage) => this.simulator.run(() => {
      if (this.room === room) this.events.onFracture?.(impact);
    }));
    callbacks.onAdd("ragdolls", (ragdoll, id) => {
      this.events.onRagdoll?.({
        id,
        kind: ragdoll.kind === "target" ? "target" : "player",
        weaponSlot: ragdoll.weaponSlot === -1 ? -1 : ragdoll.weaponSlot === 1 ? 1 : ragdoll.weaponSlot === 2 ? 2 : 0,
        x: ragdoll.x,
        y: ragdoll.y,
        z: ragdoll.z,
        yaw: ragdoll.yaw,
        vx: ragdoll.vx,
        vy: ragdoll.vy,
        vz: ragdoll.vz,
        ix: ragdoll.ix,
        iy: ragdoll.iy,
        iz: ragdoll.iz,
        remaining: ragdoll.remaining,
      });
    });
    callbacks.onRemove("ragdolls", (_ragdoll, id) => {
      this.events.onRagdollRemove?.(id);
    });
    room.onMessage(MESSAGES.weaponEffect, (effect: WeaponEffectMessage) => this.events.onWeaponEffect?.(effect));
    const emitProjectile = (id: string, projectile: { kind: string; x: number; y: number; z: number }) => {
      this.events.onProjectile?.(id, {
        kind: projectile.kind === "impactGrenade" ? "impactGrenade" : "bullet",
        x: projectile.x,
        y: projectile.y,
        z: projectile.z,
      });
    };
    callbacks.onAdd("projectiles", (projectile, id) => {
      emitProjectile(id, projectile);
      callbacks.onChange(projectile, () => emitProjectile(id, projectile));
    });
    callbacks.onRemove("projectiles", (_projectile, id) => this.events.onProjectileRemove?.(id));
    const emitExplosive = (id: string, explosive: { kind: string; x: number; y: number; z: number; holder: string; ownerId: string; lifecycle: string; placementMode: string; armed: boolean; qx: number; qy: number; qz: number; qw: number }) => {
      if (explosive.kind !== "grenade" && explosive.kind !== "impactGrenade" && explosive.kind !== "stickyBomb" && explosive.kind !== "proximityBomb") {
        console.error(`Unknown server explosive kind: ${explosive.kind}`);
        return;
      }
      this.events.onExplosive?.(id, {
        kind: explosive.kind, x: explosive.x, y: explosive.y, z: explosive.z, holder: explosive.holder ?? "",
        ownerId: explosive.ownerId ?? "", lifecycle: explosive.lifecycle ?? "in-flight", placementMode: explosive.placementMode ?? "physical",
        armed: explosive.armed,
        qx: explosive.qx, qy: explosive.qy, qz: explosive.qz, qw: explosive.qw,
      });
    };
    callbacks.onAdd("explosives", (explosive, id) => {
      emitExplosive(id, explosive);
      callbacks.onChange(explosive, () => emitExplosive(id, explosive));
    });
    callbacks.onRemove("explosives", (_explosive, id) => this.events.onExplosiveRemove?.(id));
    const emitMedicalKit = (kit: MedicalKitSnapshot) => this.events.onMedicalKit?.({
      id: kit.id, ownerId: kit.ownerId, holder: kit.holder, x: kit.x, y: kit.y, z: kit.z,
      qx: kit.qx, qy: kit.qy, qz: kit.qz, qw: kit.qw, remaining: kit.remaining, capacity: kit.capacity,
      supplyFraction: kit.supplyFraction,
    });
    callbacks.onAdd("medicalKits", (kit) => {
      emitMedicalKit(kit);
      callbacks.onChange(kit, () => emitMedicalKit(kit));
    });
    callbacks.onRemove("medicalKits", (_kit, id) => this.events.onMedicalKitRemove?.(id));
    const emitAmmoCrate = (crate: PortablePackSnapshot) => this.events.onAmmoCrate?.({
      id: crate.id, ownerId: crate.ownerId, holder: crate.holder, x: crate.x, y: crate.y, z: crate.z,
      qx: crate.qx, qy: crate.qy, qz: crate.qz, qw: crate.qw,
      remaining: crate.remaining, capacity: crate.capacity, supplyFraction: crate.supplyFraction,
    });
    callbacks.onAdd("ammoCrates", (crate) => {
      emitAmmoCrate(crate);
      callbacks.onChange(crate, () => emitAmmoCrate(crate));
    });
    callbacks.onRemove("ammoCrates", (_crate, id) => this.events.onAmmoCrateRemove?.(id));
    const emitSentry = (sentry: { id: string; variant: string; ownerId: string; holder: string;
      x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number;
      aimYaw: number; aimPitch: number; health: number; rounds: number; age: number; state: string }) => {
      if (!isSentryVariant(sentry.variant)) {
        console.error(`[online] Invalid sentry variant: ${sentry.variant}`);
        return;
      }
      this.events.onSentry?.({ ...sentry, variant: sentry.variant });
    };
    callbacks.onAdd("sentries", (sentry) => {
      emitSentry(sentry);
      callbacks.onChange(sentry, () => emitSentry(sentry));
    });
    callbacks.onRemove("sentries", (_sentry, id) => this.events.onSentryRemove?.(id));
    room.onMessage(MESSAGES.sentryFeedback, (feedback: SentryFeedback) => this.events.onSentryFeedback?.(feedback));
    room.onMessage(MESSAGES.ammoCrateDepleted, (position: { x: number; y: number; z: number }) =>
      this.events.onAmmoCrateDepleted?.(position));
    room.onMessage(MESSAGES.ammoSupply, (message: AmmoSupplyMessage) => this.events.onAmmoSupply?.(message));
    room.onMessage(MESSAGES.medicalKitDepleted, (position: { x: number; y: number; z: number }) =>
      this.events.onMedicalKitDepleted?.(position));
    room.onMessage(MESSAGES.medicalKitFeedback, (feedback: MedicalKitFeedback | null) =>
      this.events.onMedicalKitFeedback?.(feedback ?? undefined));
    room.onMessage(MESSAGES.explosion, (message: ExplosionMessage) => this.events.onExplosion?.(message));
    room.onMessage(MESSAGES.explosiveRejected, (reason: string) => this.events.onExplosiveRejected?.(reason));
    room.onMessage(MESSAGES.stickyAmmo, (message: { ammo: number }) => {
      if (Number.isInteger(message?.ammo) && message.ammo >= 0 && message.ammo <= STICKY_BOMB_CAPACITY) this.events.onStickyAmmo?.(message.ammo);
    });
    room.onMessage(MESSAGES.classLoadoutConfirmed, (message: ClassLoadoutConfirmedMessage) => {
      const loadout = {
        classId: message.classId as SoldierClassId,
        toolOptionIds: [...message.toolOptionIds],
      };
      if (message.pendingRespawn) this.events.onClassLoadoutQueued?.(loadout);
      else this.events.onClassLoadoutConfirmed?.(loadout);
    });
    room.onMessage(MESSAGES.classLoadoutRejected, (message: ClassLoadoutRejectedMessage) =>
      this.events.onClassLoadoutRejected?.(message.reason),
    );
    room.onMessage(MESSAGES.classToolValidated, (message: ClassToolActionValidatedMessage) =>
      this.events.onClassToolValidated?.(message),
    );
    room.onMessage(MESSAGES.packPickupFeedback, (message: PackPickupFeedback) => this.events.onPackPickupFeedback?.(message));
    room.onMessage(MESSAGES.classToolRejected, (message: ClassToolActionRejectedMessage) =>
      this.events.onClassToolRejected?.(message),
    );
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
        active: box.active,
        burning: box.burning,
      });
    callbacks.onAdd("boxes", (box, id) => {
      emitBox(id, box);
      callbacks.onChange(box, () => emitBox(id, box));
    });
    room.onMessage(MESSAGES.boxHit, (message: BoxHitMessage) => this.events.onBoxHit?.(message));
    room.onMessage(MESSAGES.hit, (message: HitMessage) => this.events.onHit?.(message));
    room.onMessage(MESSAGES.died, (message: DiedMessage) => this.events.onDied?.(message));
    room.onMessage(MESSAGES.downed, (message: DownedMessage) => this.events.onDowned?.(message));
    room.onMessage(MESSAGES.revived, (message: RevivedMessage) => this.events.onRevived?.(message));
    room.onMessage(MESSAGES.reviveStatus, (message: ReviveStatusMessage) => this.events.onReviveStatus?.(message));
    room.onMessage(MESSAGES.respawned, (message: RespawnedMessage) =>
      this.events.onRespawned?.(message),
    );
    room.onLeave(() => {
      if (this.room !== room) return;
      for (const id of this.remoteIds) this.events.onRemoteLeave?.(id);
      this.remoteIds.clear();
      this.remoteAlive.clear();
      this.remoteDowned.clear();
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
