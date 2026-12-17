import "./bootstrap.js";
import { defineRoom, defineServer } from "colyseus";
import { GAME_ROOM } from "../shared/protocol.js";
import { BaseDestructionRoom, CheckpointRoom, GameRoom } from "./rooms/GameRoom.js";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../shared/playSession.js";

export const server = defineServer({
  greet: false,
  rooms: {
    [GAME_ROOM]: defineRoom(GameRoom).filterBy(["scenario", "runtimeMapId"]),
    [CHECKPOINT_ROOM]: defineRoom(CheckpointRoom).filterBy(["runtimeMapId"]),
    [BASE_DESTRUCTION_ROOM]: defineRoom(BaseDestructionRoom).filterBy(["runtimeMapId"]),
  },
});
