import type { NetworkStatus } from "./networkClient";

/** Gameplay is available only after authoritative synchronization. */
export function networkLabel(
  status: NetworkStatus,
  remotePlayers: number,
  detail?: string,
  score?: { kills: number; deaths: number },
): string {
  switch (status) {
    case "connecting":
      return "CONNECTING...";
    case "synchronizing":
      return "SYNCHRONIZING...";
    case "reconnecting":
      return "RECONNECTING: gameplay paused";
    case "ended":
      return `SESSION ENDED${detail ? `: ${detail}` : ""}`;
    case "online": {
      const total = remotePlayers + 1;
      const players = `ONLINE: ${total} player${total === 1 ? "" : "s"}`;
      return score ? `${players} · K ${score.kills} / D ${score.deaths}` : players;
    }
    case "error":
      return `CONNECTION ERROR${detail ? `: ${detail}` : ""}`;
    case "disconnected":
      return `DISCONNECTED${detail ? `: ${detail}` : ""}`;
  }
}
