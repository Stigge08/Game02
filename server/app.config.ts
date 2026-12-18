import "./bootstrap.js";
import { createEndpoint, createRouter, defineRoom, defineServer } from "colyseus";
import { GAME_ROOM } from "../shared/protocol.js";
import { BaseDestructionRoom, CheckpointRoom, GameRoom } from "./rooms/GameRoom.js";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../shared/playSession.js";
import { OFFICIAL_MAPS_PATH } from "../shared/officialMaps.js";
import { officialMapCatalog } from "./officialMaps.js";

export const server = defineServer({
  greet: false,
  routes: createRouter({
    officialMaps: createEndpoint(OFFICIAL_MAPS_PATH, { method: "GET" }, async () =>
      Response.json(officialMapCatalog(), { headers: { "Cache-Control": "no-store" } })),
  }),
  rooms: {
    [GAME_ROOM]: defineRoom(GameRoom).filterBy(["scenario", "runtimeMapId"]),
    [CHECKPOINT_ROOM]: defineRoom(CheckpointRoom).filterBy(["runtimeMapId"]),
    [BASE_DESTRUCTION_ROOM]: defineRoom(BaseDestructionRoom).filterBy(["runtimeMapId"]),
  },
});
