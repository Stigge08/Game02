import type { PoseMessage } from "../../../shared/protocol.js";
import type {
  ExplosiveMessage,
  ShotMessage,
  ThrowMessage,
} from "../../../shared/protocol.js";

export type NetworkStatus = "offline" | "connecting" | "online" | "error";

export type LocalPlayerSnapshot = {
  health: number;
  alive: boolean;
  kills: number;
  deaths: number;
};

export interface NetworkPort {
  readonly status: NetworkStatus;
  readonly localId: string | undefined;
  readonly localState: LocalPlayerSnapshot;
  readonly remotePlayerCount: number;
  readonly simulated: boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  update(delta: number, pose: PoseMessage): void;
  sendShot(shot: ShotMessage): void;
  sendExplosive(message: ExplosiveMessage): void;
  sendStickyDetonate(): void;
  sendStickyGrab(stickyId: string): void;
  sendStickyReload(): void;
  sendBotDifficulty(percent: number): void;
  sendGrab(boxId: string): void;
  sendRelease(): void;
  sendThrow(direction: ThrowMessage["direction"]): void;
}
