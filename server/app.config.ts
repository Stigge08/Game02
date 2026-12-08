import { defineRoom, defineServer } from "colyseus";
import { GAME_ROOM } from "../shared/protocol.js";
import { GameRoom } from "./rooms/GameRoom.js";

export const server = defineServer({
  greet: false,
  rooms: {
    [GAME_ROOM]: defineRoom(GameRoom),
  },
});
