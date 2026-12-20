import { scoreboardPlayer } from "../../shared/gameState.js";
import { Callbacks, Client, type Room } from "@colyseus/sdk";
import type { ExplosiveNetState, GameState, PlayerState, ProjectileNetState, RagdollNetState } from "../../shared/gameState.js";
import type { RubbleChunk } from "../../shared/rubble.js";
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
  type HqLadderPose,
  type PoseMessage,
  type RespawnedMessage,
  type ShotMessage,
  type WeaponEffectMessage,
} from "../../shared/protocol.js";
import { NetSimulator } from "./netConditions.js";
import type { NetworkPort, ScoreboardSource } from "../application/ports/network.js";
import type { SoldierClassId } from "../../shared/soldierClasses.js";
import type { RagdollSnapshot } from "../../shared/ragdolls.js";
import type { RagdollWeaponSlot } from "../../shared/ragdolls.js";
import type { MedicalKitSnapshot } from "../game/medicalKitPhysics.js";
import type { MedicalKitFeedback } from "../../shared/medicalKit.js";
import type { SeparationNeighbor } from "../../shared/actorSeparation.js";
import type { PortablePackSnapshot } from "../game/portablePackPhysics.js";
import { STICKY_BOMB_CAPACITY, type AmmoSupplyMessage } from "../../shared/ammoCrate.js";
import type { BinocularSpot } from "../../shared/binoculars.js";
import type { RepairTarget, RepairStatus } from "../../shared/repairTool.js";
import type { FieldToolView } from "../../shared/fieldTools.js";
import type { ArtilleryRequest, ArtilleryFeedback } from "../../shared/artillery.js";
import { isSentryVariant, type SentryFeedback, type SentryRequest, type SentrySnapshot } from "../../shared/sentry.js";
import { RECONNECT_SECONDS, SESSION_MESSAGES, SESSION_VERSION, type InventorySnapshot, type SessionLoadout, type SessionSnapshot } from "../../shared/session.js";
import { getLauncher, getPrimaryWeapon, type LauncherId, type PrimaryWeaponId } from "../../shared/weapons.js";
import type { TrainingAction } from "../../shared/trainingRange.js";
import { runtimeMapRoomKey, type RuntimeMapDefinition } from "../../shared/runtimeMap.js";
import { JOIN_TIMEOUT_MS, waitForJoin } from "./joinTimeout.js";

export type BrickUpdate = { index: number; value: number };

export type NetworkStatus = "disconnected" | "connecting" | "synchronizing" | "online" | "reconnecting" | "error" | "ended";
export type SessionStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type NetworkOptions = { storage?: SessionStorage; scenario?: string };
const SESSION_KEY = "blockout.session";

export function clearStoredSession(storage: SessionStorage): void {
  try { storage.removeItem(SESSION_KEY); } catch { /* Storage may be disabled by browser policy. */ }
}

export type LocalPlayerState = { health: number; alive: boolean; downed: boolean; bleedoutRemaining: number; kills: number; deaths: number };
export type PlayerClassLoadoutSnapshot = SessionLoadout;

function classLoadoutOf(player: PlayerState): PlayerClassLoadoutSnapshot {
  return {
    classId: player.classId as SoldierClassId,
    toolOptionIds: [...player.toolOptionIds],
    primaryWeaponId: getPrimaryWeapon(player.primaryWeaponId)?.id,
    launcherId: getLauncher(player.launcherId)?.id,
  };
}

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
  burnFuseTenths: number;
};

export type NetworkEvents = {
  onSession?: (snapshot: SessionSnapshot, resumed: boolean) => void;
  onInventory?: (inventory: InventorySnapshot) => void;
  /** Clear all world presentation mirrors, including ragdolls. No removal events are emitted;
   * current entities are replayed once, then onSession applies exact bricks/private state. */
  onWorldReset?: () => void;
  onArtilleryFeedback?: (feedback: ArtilleryFeedback) => void;
  onDeployableDepleted?: (point: { x: number; y: number; z: number }) => void;
  onRepairStatus?: (status: RepairStatus | null) => void;
  onBinocularSpot?: (spot: BinocularSpot) => void;
  onPunchRejected?: (reason: string) => void;
  onCheckpointResult?: (result: import("../../shared/checkpoint.js").CheckpointResult) => void;
  onFieldTools?: (devices: ReadonlyMap<string, FieldToolView>) => void;
  onDamageBearing?: (bearing: number) => void;
  onRound?: (round: GameState["round"]) => void;
  onTraining?: (training: GameState["training"]) => void;
  onCheckpointReset?: () => void;
  onSparringNotice?: (message: string) => void;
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
  onExplosive?: (id: string, explosive: ExplosiveMessage["origin"] & { kind: ExplosiveMessage["kind"]; launcherId: string; holder: string; ownerId: string; lifecycle: string; placementMode: string; armed: boolean; qx: number; qy: number; qz: number; qw: number }, replaying: boolean) => void;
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
  onRubble?: (id: string, chunk: RubbleChunk) => void;
  onRubbleRemove?: (id: string) => void;
  onWeaponEffect?: (effect: WeaponEffectMessage) => void;
  onTarget?: (id: string, target: TargetSnapshot) => void;
  onProjectile?: (id: string, position: Pick<ProjectileNetState, "x" | "y" | "z" | "qx" | "qy" | "qz" | "qw" | "sourceId"> & { kind: "bullet" | "impactGrenade" | "launcher-round" }, replaying: boolean) => void;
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
  onWaterState?: (seconds: number, y: number, swimming: boolean) => void;
  onHqLadderPose?: (pose: HqLadderPose) => void;
  /** Current helmet visibility for local and remote soldiers, replayed on world sync. */
  onPlayerHelmet?: (id: string, equipped: boolean) => void;
  onPlayerTeam?: (id: string, team: number) => void;
  onRemoteAlive?: (id: string, alive: boolean) => void;
  onRemoteDowned?: (id: string, downed: boolean) => void;
  onStatus?: (status: NetworkStatus, detail?: string) => void;
  onOnlineCount?: (count: number) => void;
  onRemoteJoin?: (id: string, pose: PoseMessage, actor?: { team: number; bot: boolean }) => void;
  onRemoteLeave?: (id: string) => void;
  onRemotePose?: (id: string, pose: PoseMessage, swimming?: boolean) => void;
};

const POSE_EPSILON = 1e-3;

export function resolveServerUrl(
  location: { search: string; protocol: string; hostname: string },
  options: { development: boolean; serverUrl?: string },
): string {
  const params = new URLSearchParams(location.search);
  const configured = params.has("server") ? params.get("server")! : options.serverUrl;
  if (!configured && (params.has("server") || !options.development)) {
    throw new Error("A game server URL is required (VITE_SERVER_URL or ?server=).");
  }
  const hostname = location.hostname.includes(":") && !location.hostname.startsWith("[")
    ? `[${location.hostname}]` : location.hostname;
  const value = configured ?? `${location.protocol === "https:" ? "https" : "http"}://${hostname}:${DEFAULT_SERVER_PORT}`;
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("Invalid game server URL."); }
  if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol) || !url.hostname ||
      url.username || url.password || url.hash || url.search) throw new Error("Invalid game server URL.");
  if (location.protocol === "https:" && (url.protocol === "http:" || url.protocol === "ws:")) {
    throw new Error("HTTPS pages require a secure game server URL.");
  }
  return url.href.replace(/\/$/, "");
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
    ...(source.swimInput === undefined ? {} : { swimInput: source.swimInput }),
    ...(source.hqLadder === undefined ? {} : { hqLadder: source.hqLadder }),
    ...(source.climbing ? { climbing: true } : {}),
    ...(source.reloadDuration ? { reloadDuration: source.reloadDuration } : {}),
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
    a.hqLadder === b.hqLadder &&
    Math.abs((a.verticalVelocity ?? 0) - (b.verticalVelocity ?? 0)) < POSE_EPSILON &&
    (a.aiming ?? false) === (b.aiming ?? false) &&
    (a.equippedWeapon ?? 0) === (b.equippedWeapon ?? 0)
  );
}

export class NetworkClient implements NetworkPort {
  private room?: Room<GameState>;
  private statusValue: NetworkStatus = "disconnected";
  private generation = 0;
  private epoch = 0;
  private snapshotValue?: SessionSnapshot;
  private resumedValue = false;
  private ready?: () => void;
  private rehydrate?: () => void;
  private replaying = false;
  private readonly events: NetworkEvents;
  private nextMap: { runtimeMapId: string; runtimeMap?: RuntimeMapDefinition } = { runtimeMapId: runtimeMapRoomKey(undefined) };
  private activeRuntimeMapKey?: string;
  private mapChange: Promise<void> = Promise.resolve();
  private recoveryDeadline?: ReturnType<typeof setTimeout>;
  private readonly incarnation = globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  private sinceSend = 0;
  private lastSent?: PoseMessage;
  private readonly remoteIds = new Set<string>();
  private readonly remoteAlive = new Map<string, boolean>();
  private readonly remoteDowned = new Map<string, boolean>();
  private nextToolRequestId = 0;
  private local: LocalPlayerState = { health: 100, alive: true, downed: false, bleedoutRemaining: 0, kills: 0, deaths: 0 };

  constructor(
    private readonly url: string,
    private readonly listeners: NetworkEvents = {},
    private readonly simulator = new NetSimulator({ latencyMs: 0, jitterMs: 0, loss: 0 }),
    private readonly roomName = GAME_ROOM,
    private readonly options: NetworkOptions = {},
  ) {
    this.events = new Proxy(listeners, {
      get: (target, key: keyof NetworkEvents) => {
        const callback = target[key];
        if (!callback) return;
        return (...args: unknown[]) => {
          if (this.statusValue === "online" || this.replaying || key === "onOnlineCount") (callback as (...values: unknown[]) => void)(...args);
        };
      },
    });
  }

  setRuntimeMap(map: RuntimeMapDefinition | undefined, officialMapKey?: string): void {
    // Selecting a map only changes the next deployment target. Keep the current room
    // alive until the player explicitly deploys and connectFresh() starts the new room.
    this.mapChange = this.mapChange.then(() => {
      this.nextMap = officialMapKey ? { runtimeMapId: officialMapKey } : { runtimeMapId: runtimeMapRoomKey(map), runtimeMap: map };
    }).catch((error: unknown) => {
      this.setStatus("error", error instanceof Error ? error.message : String(error));
    });
  }

  get snapshot(): SessionSnapshot | undefined { return this.snapshotValue; }
  get resumed(): boolean { return this.resumedValue; }
  get activeMapKey(): string | undefined { return this.activeRuntimeMapKey; }

  get simulated(): boolean {
    return this.simulator.active;
  }

  get status(): NetworkStatus {
    return this.statusValue;
  }

  get localId(): string | undefined {
    return this.room?.sessionId;
  }

  /** Read-only presentation snapshot; all player and round values remain server-owned. */
  getScoreboardSnapshot(): ScoreboardSource | undefined {
    const room = this.room;
    if (!room || this.statusValue !== "online") return undefined;
    const round = room.state.round;
    return {
      players: Array.from(round.winner ? room.state.finalScoreboard.values() : room.state.players.values(), scoreboardPlayer),
      trainingTeamsEnabled: Boolean(room.state.training.host),
      round: {
        number: round.number,
        active: round.active,
        winner: round.winner,
        blue: round.blue,
        red: round.red,
        blueBase: round.blueBase,
        blueBaseTotal: round.blueBaseTotal,
        redBaseTotal: round.redBaseTotal,
        redBase: round.redBase,
        owner: round.owner,
        contested: round.contested,
        captureProgress: round.captureProgress,
        capturingTeam: round.capturingTeam,
      },
    };
  }

  teamOf(id: string): number {
    return this.room?.state.players.get(id)?.team ?? 0;
  }

  *movementNeighbors(): Iterable<SeparationNeighbor> {
    if (!this.room || this.status !== "online") return;
    yield* this.room.state.players.values();
    for (const [id, target] of this.room.state.targets) {
      yield { id, x: target.x, y: 0, z: target.z, team: 0, alive: target.alive };
    }
  }

  sendRepairIntent(target: RepairTarget | null): void {
    this.sendReliable(MESSAGES.repairIntent, target);
  }

  get localState(): LocalPlayerState {
    return this.local;
  }

  /** Reports a shot; the server decides the target and the damage. */
  sendPunch(): void { this.sendReliable(MESSAGES.punch, {}); }

  sendShot(shot: ShotMessage): void {
    this.sendReliable(MESSAGES.shot, shot);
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
  sendSentryAction(request: SentryRequest): void { this.sendReliable(MESSAGES.sentryAction, request); }
  sendTrainingAction(action: TrainingAction): void { this.sendReliable(MESSAGES.trainingAction, action); }
  sendArtilleryAction(request: ArtilleryRequest): void { this.sendReliable(MESSAGES.artilleryAction, request); }

  requestEarlyRespawn(): void { this.sendReliable(MESSAGES.earlyRespawn, {}); }
  sendReviveIntent(victimId: string | null): void { this.sendReliable(MESSAGES.reviveIntent, { victimId }); }

  sendClassLoadout(classId: SoldierClassId, toolOptionIds: readonly string[], primaryWeaponId?: PrimaryWeaponId, launcherId?: LauncherId): void {
    this.sendReliable(MESSAGES.setClassLoadout, { classId, toolOptionIds: [...toolOptionIds], primaryWeaponId, launcherId });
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
    if (this.statusValue === "online" && this.room) return `${this.incarnation}-${++this.nextToolRequestId}`;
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
    this.delayed(() => {
      if (this.statusValue === "online" && room?.connection.isOpen) room.send(type, message);
    });
  }

  startCheckpoint(): void { this.sendReliable(MESSAGES.startCheckpoint, {}); }
  restartCheckpoint(): void { this.sendReliable(MESSAGES.restartCheckpoint, {}); }
  startBaseDestruction(): void { this.sendReliable(MESSAGES.startBaseDestruction, {}); }
  restartBaseDestruction(): void { this.sendReliable(MESSAGES.restartBaseDestruction, {}); }

  get remotePlayerCount(): number {
    return this.remoteIds.size;
  }

  private isConnectionBlocked(): boolean {
    return this.statusValue === "connecting" || this.statusValue === "ended";
  }

  async connect(): Promise<void> {
    if (this.room || this.isConnectionBlocked()) return;
    // Capture the lifecycle generation before the first await so an immediate
    // disconnect can cancel a join that is still waiting for map changes.
    const generation = ++this.generation;
    await this.mapChange;
    if (generation !== this.generation) return;
    if (this.room || this.isConnectionBlocked()) return;
    this.snapshotValue = undefined;
    this.setStatus("connecting");
    const joiningMap = this.nextMap;
    const stored = this.readSession();
    const ready = new Promise<void>((resolve) => { this.ready = resolve; });
    try {
      const client = new Client(this.url);
      const joinRequest = stored
        ? client.reconnect<GameState>(stored.token)
        : client.joinOrCreate<GameState>(this.roomName, {
          scenario: this.options.scenario ?? "standard",
          ...joiningMap,
        });
      const room = await waitForJoin(
        joinRequest,
        JOIN_TIMEOUT_MS,
        () => generation === this.generation,
        (lateRoom) => { void lateRoom.leave().catch(() => {}); },
        "Joining the game server timed out. Check the server connection and try again.",
      );
      if (!room) return;
      this.room = room;
      this.activeRuntimeMapKey = joiningMap.runtimeMapId;
      this.resumedValue = !!stored;
      Object.assign(room.reconnection, {
        maxEnqueuedMessages: 0, minUptime: 0, minDelay: 1000, maxDelay: 1000,
        delay: 1000, maxRetries: RECONNECT_SECONDS, backoff: () => 1000,
      });
      this.setStatus("synchronizing");
      this.armDeadline(room, generation);
      this.bind(room);
      await ready;
    } catch (error) {
      if (generation !== this.generation) return;
      // Invalidate a join request that may still resolve after its timeout.
      this.generation++;
      this.ready?.();
      this.ready = undefined;
      if (stored) this.clearSession();
      this.setStatus(stored ? "ended" : "error", error instanceof Error ? error.message : String(error));
    }
  }

  async connectFresh(): Promise<void> {
    await this.disconnect();
    await this.connect();
  }

  private sessionScope(): string {
    return JSON.stringify([SESSION_VERSION, new URL(this.url).href.replace(/\/$/, ""), this.roomName, this.options.scenario ?? "standard", this.activeRuntimeMapKey ?? this.nextMap.runtimeMapId]);
  }

  private readSession(): { token: string } | undefined {
    try {
      const value = this.options.storage?.getItem(SESSION_KEY);
      if (!value) return;
      const stored = JSON.parse(value);
      if (stored.scope === this.sessionScope() && typeof stored.token === "string" && stored.token) return stored;
      this.clearSession();
    } catch { this.clearSession(); }
  }

  private clearSession(): void {
    if (this.options.storage) clearStoredSession(this.options.storage);
  }

  private persistSession(room: Room<GameState>): void {
    try {
      this.options.storage?.setItem(SESSION_KEY, JSON.stringify({ scope: this.sessionScope(), token: room.reconnectionToken }));
    } catch { /* Recovery remains available in memory when storage is disabled. */ }
  }

  private armDeadline(room: Room<GameState>, generation: number): void {
    clearTimeout(this.recoveryDeadline);
    this.recoveryDeadline = setTimeout(() => {
      if (this.room !== room || generation !== this.generation || this.statusValue === "online") return;
      this.endSession("Session recovery timed out.");
      void room.leave();
    }, RECONNECT_SECONDS * 1000);
  }

  private endSession(detail: string): void {
    clearTimeout(this.recoveryDeadline);
    this.recoveryDeadline = undefined;
    this.epoch++;
    this.room = undefined;
    this.activeRuntimeMapKey = undefined;
    this.remoteIds.clear();
    this.remoteAlive.clear();
    this.remoteDowned.clear();
    this.clearSession();
    this.ready?.();
    this.ready = undefined;
    this.setStatus("ended", detail);
  }

  private delayed(work: () => void, droppable = false): void {
    const generation = this.generation, epoch = this.epoch;
    this.simulator.run(() => {
      if (generation === this.generation && epoch === this.epoch) work();
    }, droppable);
  }

  /** Call every frame; sends the local pose at the network rate and only when it changed. */
  update(delta: number, pose: PoseMessage): void {
    if (this.statusValue !== "online" || !this.room) return;
    this.sinceSend += delta;
    if (this.sinceSend < 1 / POSE_SEND_RATE) return;
    this.sinceSend = 0;
    if (pose.swimInput === undefined && this.lastSent?.swimInput === undefined && pose.hqLadder === undefined && this.lastSent && samePose(this.lastSent, pose)) return;
    const sent = poseOf(pose);
    this.lastSent = sent;
    const room = this.room;
    this.delayed(() => {
      if (this.statusValue === "online" && room.connection.isOpen) room.send(MESSAGES.pose, sent);
    }, true);
  }

  async disconnect(): Promise<void> {
    this.generation++;
    this.epoch++;
    clearTimeout(this.recoveryDeadline);
    this.recoveryDeadline = undefined;
    const room = this.room;
    this.room = undefined;
    this.activeRuntimeMapKey = undefined;
    this.remoteIds.clear();
    this.remoteAlive.clear();
    this.remoteDowned.clear();
    this.lastSent = undefined;
    this.sinceSend = 0;
    this.snapshotValue = undefined;
    this.clearSession();
    this.ready?.();
    this.ready = undefined;
    // Publish the cancelled state before waiting for the transport to close. This
    // keeps the menu usable even when Colyseus leave() itself is slow to settle.
    this.setStatus("disconnected");
    if (room) await room.leave();
  }

  private bind(room: Room<GameState>): void {
    const generation = this.generation;
    let awaitingState = true;
    let awaitingSnapshot = false;
    let fractureRevision = 0;
    const pendingBricks = new Map<number, number>();
    const delayBrickEvent = (work: () => void) => {
      if (this.room !== room || generation !== this.generation) return;
      const revision = fractureRevision;
      this.delayed(() => {
        if (revision === fractureRevision) work();
      });
    };
    room.onStateChange(() => {
      if (this.room !== room || generation !== this.generation || !awaitingState) return;
      awaitingState = false;
      awaitingSnapshot = true;
      room.send(SESSION_MESSAGES.synchronize, {});
    });
    room.onMessage<SessionSnapshot>(SESSION_MESSAGES.snapshot, (snapshot) => {
      if (this.room !== room || generation !== this.generation || !awaitingSnapshot) return;
      if (snapshot.version !== SESSION_VERSION) {
        this.endSession("Incompatible session version.");
        void room.leave();
        return;
      }
      awaitingSnapshot = false;
      this.epoch++;
      this.snapshotValue = snapshot;
      this.lastSent = undefined;
      this.sinceSend = 0;
      this.replaying = true;
      try {
        this.events.onWorldReset?.();
        this.rehydrate?.();
        this.local = { health: snapshot.health, alive: snapshot.alive, downed: snapshot.downed,
          bleedoutRemaining: snapshot.bleedoutRemaining, kills: snapshot.kills, deaths: snapshot.deaths };
        this.events.onLocalState?.(this.local);
        this.events.onSession?.(snapshot, this.resumedValue);
        this.events.onInventory?.(snapshot.inventory);
      } finally { this.replaying = false; }
      if (this.room !== room || generation !== this.generation) return;
      this.persistSession(room);
      clearTimeout(this.recoveryDeadline);
      this.recoveryDeadline = undefined;
      this.setStatus("online");
      this.ready?.();
      this.ready = undefined;
    });
    room.onMessage<InventorySnapshot>(SESSION_MESSAGES.inventory, (inventory) => {
      if (this.room !== room || generation !== this.generation || this.statusValue !== "online") return;
      if (this.snapshotValue) this.snapshotValue = { ...this.snapshotValue, inventory };
      this.events.onInventory?.(inventory);
    });
    room.onDrop(() => {
      if (this.room !== room || generation !== this.generation) return;
      this.epoch++;
      awaitingSnapshot = false;
      awaitingState = true;
      this.lastSent = undefined;
      this.resumedValue = true;
      this.setStatus("reconnecting");
      if (!this.recoveryDeadline) this.armDeadline(room, generation);
    });
    room.onReconnect(() => {
      if (this.room !== room || generation !== this.generation) return;
      awaitingState = true;
      this.setStatus("synchronizing");
    });
    room.onMessage<{ count: number }>(MESSAGES.onlineCount, (message) => {
      if (this.room !== room || generation !== this.generation || !Number.isInteger(message?.count) || message.count < 0) return;
      this.events.onOnlineCount?.(message.count);
    });
    const callbacks = Callbacks.get(room);
    room.onMessage(MESSAGES.artilleryFeedback, (feedback: ArtilleryFeedback) => this.events.onArtilleryFeedback?.(feedback));
    room.onStateChange((state) => {
      if (!state.waterTimeMs || this.room !== room || generation !== this.generation) return;
      const local = state.players.get(room.sessionId);
      if (local) this.events.onWaterState?.(state.waterTimeMs / 1000, local.y, local.swimming);
    });
    room.onMessage(MESSAGES.hqLadderPose, (pose: HqLadderPose) => this.events.onHqLadderPose?.(pose));
    room.onMessage(MESSAGES.deployableDepleted, (point: { x: number; y: number; z: number }) => this.events.onDeployableDepleted?.(point));
    room.onMessage(MESSAGES.damageBearing, (bearing: unknown) => {
      if (typeof bearing === "number" && Number.isFinite(bearing)) this.events.onDamageBearing?.(bearing);
    });
    if (this.events.onRound) room.onStateChange((state) => this.events.onRound?.(state.round));
    if (this.events.onTraining) room.onStateChange((state) => this.events.onTraining?.(state.training));
    const emitFieldTools = (state: GameState) => {
      const devices = new Map<string, FieldToolView>();
      for (const [owner, device] of state.fieldTools) {
        if (device.kind !== "mine" && device.kind !== "artillery") continue;
        const { kind, x, y, z, rounds, armed, warning, strikeX, strikeY, strikeZ, operator, baseYaw, aimYaw, aimPitch, moving, health } = device;
        devices.set(owner, { kind, x, y, z, rounds, armed, operator, baseYaw, aimYaw, aimPitch, moving, health,
          warning: warning ? { x: strikeX, y: strikeY, z: strikeZ } : undefined });
      }
      this.events.onFieldTools?.(devices);
    };
    if (this.events.onFieldTools) room.onStateChange(emitFieldTools);
    room.onMessage(MESSAGES.resetCheckpointWorld, () => {
      if (this.room !== room || generation !== this.generation) return;
      fractureRevision++;
      pendingBricks.clear();
      this.lastSent = undefined;
      this.events.onCheckpointReset?.();
    });
    room.onMessage(MESSAGES.sparringNotice, (message: string) => this.events.onSparringNotice?.(message));
    room.onMessage(MESSAGES.binocularSpot, (spot: BinocularSpot) => this.events.onBinocularSpot?.(spot));
    room.onMessage(MESSAGES.checkpointResult, (result: import("../../shared/checkpoint.js").CheckpointResult) =>
      this.events.onCheckpointResult?.(result));
    room.onMessage(MESSAGES.repairStatus, (status: RepairStatus | null) => this.events.onRepairStatus?.(status));
    callbacks.onAdd("players", (player, id) => {
      const emitClassLoadout = () => {
        const snapshot = classLoadoutOf(player);
        if (id === room.sessionId) this.events.onLocalClassLoadout?.(snapshot);
        else this.events.onRemoteClassLoadout?.(id, snapshot);
      };
      emitClassLoadout();
      const emitHelmet = (equipped: boolean) => this.events.onPlayerHelmet?.(id, equipped);
      callbacks.listen(player, "helmetEquipped", emitHelmet, false);
      callbacks.listen(player, "team", (team) => this.events.onPlayerTeam?.(id, team), false);
      if (id === room.sessionId) {
        emitHelmet(player.helmetEquipped);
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
      emitHelmet(player.helmetEquipped);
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
        const swimming = player.swimming && player.alive && !player.downed;
        this.delayed(() => {
          if (this.remoteIds.has(id)) this.events.onRemotePose?.(id, pose, swimming);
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
    // Collect every changed key during a patch, then emit exactly one batch after it is applied.
    callbacks.onChange("bricks", (key, value) => {
      if (this.room !== room || generation !== this.generation) return;
      const index = Number(key);
      if (!Number.isInteger(index) || typeof value !== "number") return;
      pendingBricks.set(index, value);
    });
    room.onStateChange(() => {
      if (this.room !== room || generation !== this.generation || pendingBricks.size === 0) {
        pendingBricks.clear();
        return;
      }
      const batch = [...pendingBricks].map(([brick, value]) => ({ index: brick, value }));
      pendingBricks.clear();
      delayBrickEvent(() => this.events.onBricks?.(batch));
    });
    room.onMessage(MESSAGES.fracture, (impact: FractureMessage) =>
      delayBrickEvent(() => this.events.onFracture?.(impact)));
    const emitRagdoll = (ragdoll: RagdollNetState, id: string) => {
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
    };
    callbacks.onAdd("ragdolls", emitRagdoll);
    callbacks.onRemove("ragdolls", (_ragdoll, id) => {
      this.events.onRagdollRemove?.(id);
    });
    room.onMessage(MESSAGES.weaponEffect, (effect: WeaponEffectMessage) => this.events.onWeaponEffect?.(effect));
    room.onMessage(MESSAGES.punchRejected, (reason: string) => this.events.onPunchRejected?.(reason));
    const emitProjectile = (id: string, projectile: ProjectileNetState) => {
      const { kind, sourceId, x, y, z, qx, qy, qz, qw } = projectile;
      if (kind !== "bullet" && kind !== "impactGrenade" && kind !== "launcher-round") {
        console.error(`Unknown server projectile kind: ${kind}`);
        return;
      }
      this.events.onProjectile?.(id, {
        kind, sourceId, x, y, z, qx, qy, qz, qw,
      }, this.replaying);
    };
    callbacks.onAdd("projectiles", (projectile, id) => {
      emitProjectile(id, projectile);
      callbacks.onChange(projectile, () => emitProjectile(id, projectile));
    });
    callbacks.onRemove("projectiles", (_projectile, id) => this.events.onProjectileRemove?.(id));
    const emitExplosive = (id: string, explosive: ExplosiveNetState) => {
      if (explosive.kind !== "grenade" && explosive.kind !== "impactGrenade" && explosive.kind !== "stickyBomb" && explosive.kind !== "proximityBomb") {
        console.error(`Unknown server explosive kind: ${explosive.kind}`);
        return;
      }
      this.events.onExplosive?.(id, {
        kind: explosive.kind, launcherId: explosive.launcherId, x: explosive.x, y: explosive.y, z: explosive.z, holder: explosive.holder ?? "",
        ownerId: explosive.ownerId ?? "", lifecycle: explosive.lifecycle ?? "in-flight", placementMode: explosive.placementMode ?? "physical",
        armed: explosive.armed,
        qx: explosive.qx, qy: explosive.qy, qz: explosive.qz, qw: explosive.qw,
      }, this.replaying);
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
        classId: message.classId,
        toolOptionIds: [...message.toolOptionIds],
        primaryWeaponId: message.primaryWeaponId,
        launcherId: message.launcherId,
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
        burnFuseTenths: box.burnFuseTenths,
      });
    callbacks.onAdd("boxes", (box, id) => {
      emitBox(id, box);
      callbacks.onChange(box, () => emitBox(id, box));
    });
    const emitRubble = (chunk: RubbleChunk, id: string) => {
      if (this.room === room && generation === this.generation) this.events.onRubble?.(id, chunk);
    };
    callbacks.onAdd("rubble", emitRubble);
    callbacks.onRemove("rubble", (_chunk, id) => {
      if (this.room === room && generation === this.generation) this.events.onRubbleRemove?.(id);
    });
    this.rehydrate = () => {
      this.remoteIds.clear();
      this.remoteAlive.clear();
      this.remoteDowned.clear();
      for (const [id, player] of room.state.players) {
        const loadout = classLoadoutOf(player);
        if (id === room.sessionId) {
          this.events.onLocalClassLoadout?.(loadout);
          this.events.onPlayerTeam?.(id, player.team);
          this.events.onPlayerHelmet?.(id, player.helmetEquipped);
          continue;
        }
        this.remoteIds.add(id);
        this.remoteAlive.set(id, player.alive);
        this.remoteDowned.set(id, player.downed);
        this.events.onRemoteJoin?.(id, poseOf(player), { team: player.team, bot: player.bot });
        this.events.onRemoteClassLoadout?.(id, loadout);
        this.events.onPlayerHelmet?.(id, player.helmetEquipped);
        this.events.onRemoteAlive?.(id, player.alive);
        this.events.onRemoteDowned?.(id, player.downed);
      }
      for (const [id, target] of room.state.targets) emitTarget(id, target);
      for (const [id, box] of room.state.boxes) emitBox(id, box);
      for (const [id, chunk] of room.state.rubble) emitRubble(chunk, id);
      for (const [id, projectile] of room.state.projectiles) emitProjectile(id, projectile);
      for (const [id, explosive] of room.state.explosives) emitExplosive(id, explosive);
      for (const kit of room.state.medicalKits.values()) emitMedicalKit(kit);
      for (const crate of room.state.ammoCrates.values()) emitAmmoCrate(crate);
      for (const sentry of room.state.sentries.values()) emitSentry(sentry);
      for (const [id, ragdoll] of room.state.ragdolls) emitRagdoll(ragdoll, id);
      const bricks = [...room.state.bricks].map(([index, value]) => ({ index: Number(index), value }));
      if (bricks.length && this.room === room && generation === this.generation) {
        this.delayed(() => {
          if (this.room === room && generation === this.generation) this.events.onBricks?.(bricks);
        });
      }
      emitFieldTools(room.state);
      this.events.onRound?.(room.state.round);
      this.events.onTraining?.(room.state.training);
    };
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
      this.remoteIds.clear();
      this.remoteAlive.clear();
      this.remoteDowned.clear();
      this.endSession("Session ended. Join a fresh session to continue.");
    });
    room.onError((_code, message) => {
      if (this.room !== room || generation !== this.generation) return;
      if (this.statusValue === "reconnecting" || this.statusValue === "synchronizing") return;
      this.setStatus("error", message);
    });
  }

  private setStatus(status: NetworkStatus, detail?: string): void {
    this.statusValue = status;
    this.listeners.onStatus?.(status, detail);
  }
}
