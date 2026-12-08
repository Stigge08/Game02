// @vitest-environment node
import { Client } from "@colyseus/sdk";
import { listen } from "colyseus";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GAME_ROOM, MAX_PLAYERS, MESSAGES } from "../../shared/protocol.js";
import { server } from "../app.config.js";

const PORT = 2599;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

describe("game room", () => {
  beforeAll(async () => {
    await listen(server, PORT);
  });
  afterAll(async () => {
    await server.gracefullyShutdown(false);
  });

  it("syncs players joining and leaving and limits teleporting", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const a = await client.joinOrCreate(GAME_ROOM);
    const b = await client.joinOrCreate(GAME_ROOM);
    await wait(200);
    expect(b.state.players.size).toBe(2);

    a.send(MESSAGES.pose, { ...pose, x: 1, z: 2, yaw: 0.5 });
    await wait(200);
    const seen = b.state.players.get(a.sessionId);
    expect(seen).toMatchObject({ id: a.sessionId, x: 1, z: 2, yaw: 0.5 });

    a.send(MESSAGES.pose, { ...pose, x: 17, z: 2 });
    a.send(MESSAGES.pose, { ...pose, x: "bad" });
    await wait(200);
    expect(b.state.players.get(a.sessionId)!.x).toBeLessThan(5);

    await a.leave();
    await wait(200);
    expect(b.state.players.size).toBe(1);
    await b.leave();
  });

  it("rejects joins beyond the player cap", async () => {
    const client = new Client(`http://localhost:${PORT}`);
    const rooms = [];
    for (let i = 0; i < MAX_PLAYERS; i += 1) rooms.push(await client.create(GAME_ROOM));
    const roomId = rooms[0].roomId;
    for (let i = 1; i < MAX_PLAYERS; i += 1) rooms.push(await client.joinById(roomId));
    await expect(client.joinById(roomId)).rejects.toThrow();
    await Promise.all(rooms.map((room) => room.leave()));
  });
});
