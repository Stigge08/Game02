import type { NetworkStatus } from "./networkClient";

/** One-line HUD text for the online connection; the game stays playable in every state. */
export function networkLabel(
  status: NetworkStatus,
  remotePlayers: number,
  detail?: string,
  score?: { kills: number; deaths: number },
): string {
  switch (status) {
    case "connecting":
      return "ONLINE: connecting...";
    case "online": {
      const total = remotePlayers + 1;
      const players = `ONLINE: ${total} player${total === 1 ? "" : "s"}`;
      return score ? `${players} · K ${score.kills} / D ${score.deaths}` : players;
    }
    case "error":
      return `OFFLINE: server unreachable${detail ? ` (${detail})` : ""}`;
    default:
      return `OFFLINE${detail ? `: ${detail}` : ""}`;
  }
}
