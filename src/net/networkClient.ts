import { Callbacks, Client, type Room } from "@colyseus/sdk";
import type { GameState } from "../../shared/gameState.js";
import {
  DEFAULT_SERVER_PORT,
  GAME_ROOM,
  MESSAGES,
  POSE_SEND_RATE,
  type PoseMessage,
} from "../../shared/protocol.js";

export type NetworkStatus = "offline" | "connecting" | "online" | "error";

export type NetworkEvents = {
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

export class NetworkClient {
  private room?: Room<GameState>;
  private statusValue: NetworkStatus = "offline";
  private sinceSend = 0;
  private lastSent?: PoseMessage;
  private readonly remoteIds = new Set<string>();

  constructor(
    private readonly url: string,
    private readonly events: NetworkEvents = {},
  ) {}

  get status(): NetworkStatus {
    return this.statusValue;
  }

  get localId(): string | undefined {
    return this.room?.sessionId;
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
    this.lastSent = poseOf(pose);
    this.room.send(MESSAGES.pose, this.lastSent);
  }

  async disconnect(): Promise<void> {
    const room = this.room;
    this.room = undefined;
    this.remoteIds.clear();
    this.lastSent = undefined;
    if (room) await room.leave();
    this.setStatus("offline");
  }

  private bind(room: Room<GameState>): void {
    const callbacks = Callbacks.get(room);
    callbacks.onAdd("players", (player, id) => {
      if (id === room.sessionId) return;
      this.remoteIds.add(id);
      this.events.onRemoteJoin?.(id, poseOf(player));
      callbacks.onChange(player, () => this.events.onRemotePose?.(id, poseOf(player)));
    });
    callbacks.onRemove("players", (_player, id) => {
      if (this.remoteIds.delete(id)) this.events.onRemoteLeave?.(id);
    });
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
