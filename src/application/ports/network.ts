import type { ScoreboardPlayer } from "../../../shared/gameState.js";
import type { PoseMessage } from "../../../shared/protocol.js";
import type { SoldierClassId } from "../../../shared/soldierClasses.js";
import type { LauncherId, PrimaryWeaponId } from "../../../shared/weapons.js";
import type { SentryRequest } from "../../../shared/sentry.js";
import type { RepairTarget } from "../../../shared/repairTool.js";
import type { ArtilleryRequest } from "../../../shared/artillery.js";
import type { SeparationNeighbor } from "../../../shared/actorSeparation.js";
import type { TrainingAction } from "../../../shared/trainingRange.js";
import type { RuntimeMapDefinition } from "../../../shared/runtimeMap.js";
import type { SessionSnapshot } from "../../../shared/session.js";
import type {
  ExplosiveMessage,
  ShotMessage,
  ThrowMessage,
} from "../../../shared/protocol.js";

export type { NetworkStatus } from "../../net/networkClient.js";
import type { NetworkStatus } from "../../net/networkClient.js";

export type LocalPlayerSnapshot = {
  health: number;
  alive: boolean;
  downed: boolean;
  bleedoutRemaining: number;
  kills: number;
  deaths: number;
};

export type ScoreboardSource = {
  players: readonly ScoreboardPlayer[];
  trainingTeamsEnabled?: boolean;
  round: {
    number: number;
    active: boolean;
    winner: number;
    blue: number;
    red: number;
    blueBase: number;
    blueBaseTotal: number;
    redBaseTotal: number;
    redBase: number;
    owner: number;
    contested: boolean;
    captureProgress: number;
    capturingTeam: number;
  };
};

export interface NetworkPort {
  readonly status: NetworkStatus;
  readonly localId: string | undefined;
  readonly localState: LocalPlayerSnapshot;
  readonly remotePlayerCount: number;
  readonly simulated: boolean;
  readonly activeMapKey: string | undefined;
  /** Latest server snapshot, when the network adapter exposes session details. */
  readonly snapshot?: SessionSnapshot;
  getScoreboardSnapshot(): ScoreboardSource | undefined;
  setRuntimeMap(map: RuntimeMapDefinition | undefined, officialMapKey?: string): void;
  connect(): Promise<void>;
  connectFresh(): Promise<void>;
  disconnect(): Promise<void>;
  update(delta: number, pose: PoseMessage): void;
  sendShot(shot: ShotMessage): void;
  sendPunch(): void;
  sendExplosive(message: ExplosiveMessage): void;
  sendStickyDetonate(): void;
  sendStickyGrab(stickyId: string): void;
  sendMedicalKitGrab(id: string): string | undefined;
  sendAmmoCrateGrab(id: string): string | undefined;
  sendWeaponReload(weapon: number): void;
  sendWeaponSelection(weapon: number): void;
  sendBotDifficulty(percent: number): void;
  startCheckpoint(): void;
  restartCheckpoint(): void;
  startBaseDestruction(): void;
  restartBaseDestruction(): void;
  requestEarlyRespawn(): void;
  sendReviveIntent(victimId: string | null): void;
  sendClassLoadout(classId: SoldierClassId, toolOptionIds: readonly string[], primaryWeaponId?: PrimaryWeaponId, launcherId?: LauncherId): void;
  lockClassLoadout(): void;
  sendClassToolAction(toolOptionId: string): string | undefined;
  sendSentryAction(request: SentryRequest): void;
  sendTrainingAction(action: TrainingAction): void;
  sendArtilleryAction(request: ArtilleryRequest): void;
  sendRepairIntent(target: RepairTarget | null): void;
  teamOf(id: string): number;
  movementNeighbors(): Iterable<SeparationNeighbor>;
  sendGrab(boxId: string): void;
  sendRelease(): void;
  sendThrow(direction: ThrowMessage["direction"]): void;
}
