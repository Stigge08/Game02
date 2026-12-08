import { Client, CloseCode, Room } from "colyseus";
import {
  isPoseMessage,
  MAX_PLAYERS,
  MESSAGES,
  POSE_SEND_RATE,
  type PoseMessage,
} from "../../shared/protocol.js";
import { validatePose } from "./poseValidation.js";
import { GameState, PlayerState } from "../../shared/gameState.js";

export class GameRoom extends Room<{ state: GameState }> {
  maxClients = MAX_PLAYERS;
  patchRate = 1000 / POSE_SEND_RATE;
  state = new GameState();
  private readonly lastPoseAt = new Map<string, number>();

  messages = {
    [MESSAGES.pose]: (client: Client, message: PoseMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !isPoseMessage(message)) return;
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
  };

  onJoin(client: Client) {
    const player = new PlayerState();
    player.id = client.sessionId;
    this.state.players.set(client.sessionId, player);
  }

  onLeave(client: Client, _code: CloseCode) {
    this.state.players.delete(client.sessionId);
    this.lastPoseAt.delete(client.sessionId);
  }
}
