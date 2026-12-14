import "./bootstrap.js";
import { defineRoom, defineServer } from "colyseus";
import { GAME_ROOM } from "../shared/protocol.js";
import { CheckpointRoom, GameRoom, PracticeRoom } from "./rooms/GameRoom.js";
import { CHECKPOINT_ROOM, PRACTICE_ROOM } from "../shared/playSession.js";

export const server = defineServer({
  greet: false,
  rooms: {
    [GAME_ROOM]: defineRoom(GameRoom).filterBy(["scenario"]),
    [PRACTICE_ROOM]: defineRoom(PracticeRoom),
    [CHECKPOINT_ROOM]: defineRoom(CheckpointRoom),
  },
});
