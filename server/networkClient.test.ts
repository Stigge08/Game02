import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listen } from "colyseus";
import { NetworkClient, onlineSettings, type NetworkStatus } from "../src/net/networkClient.js";
import { server } from "./app.config.js";

const PORT = 2598;
const URL = `http://localhost:${PORT}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

describe("online settings", () => {
  it("is opt-in and builds the default or overridden server URL", () => {
    const base = { protocol: "http:", hostname: "127.0.0.1" };
    expect(onlineSettings({ ...base, search: "" }).enabled).toBe(false);
    expect(onlineSettings({ ...base, search: "?physics=1" }).enabled).toBe(false);
    expect(onlineSettings({ ...base, search: "?online=1" })).toEqual({
      enabled: true,
      url: "http://127.0.0.1:2567",
    });
    expect(onlineSettings({ ...base, search: "?online=1&server=http://x:1" }).url).toBe("http://x:1");
    expect(onlineSettings({ protocol: "https:", hostname: "g.example", search: "?online=1" }).url).toBe(
      "https://g.example:2567",
    );
  });
});

describe("network client", () => {
  beforeAll(async () => {
    await listen(server, PORT);
  });
  afterAll(async () => {
    await server.gracefullyShutdown(false);
  });

  it("reports remote joins, throttled pose updates and leaves", async () => {
    const log: string[] = [];
    const poses: { id: string; x: number }[] = [];
    const statuses: NetworkStatus[] = [];
    const first = new NetworkClient(URL, {
      onStatus: (status) => statuses.push(status),
      onRemoteJoin: (id) => log.push(`join:${id}`),
      onRemoteLeave: (id) => log.push(`leave:${id}`),
      onRemotePose: (id, remote) => poses.push({ id, x: remote.x }),
    });
    const second = new NetworkClient(URL);
    await first.connect();
    await second.connect();
    expect(statuses).toEqual(["connecting", "online"]);
    await wait(200);
    expect(log).toEqual([`join:${second.localId}`]);
    expect(first.remotePlayerCount).toBe(1);

    // Frames inside the send interval do not send; unchanged poses are not resent.
    second.update(0.01, { ...pose, x: 1 });
    second.update(0.06, { ...pose, x: 1 });
    second.update(0.06, { ...pose, x: 1 });
    await wait(200);
    expect(poses.at(-1)).toEqual({ id: second.localId, x: 1 });
    expect(poses.filter((entry) => entry.x === 1)).toHaveLength(1);

    await second.disconnect();
    await wait(200);
    expect(log.at(-1)).toMatch(/^leave:/);
    expect(first.remotePlayerCount).toBe(0);
    await first.disconnect();
    expect(first.status).toBe("offline");
  });

  it("reports an error when the server is unreachable", async () => {
    const statuses: NetworkStatus[] = [];
    const client = new NetworkClient("http://localhost:1", {
      onStatus: (status) => statuses.push(status),
    });
    await client.connect();
    expect(statuses).toEqual(["connecting", "error"]);
    client.update(1, pose);
  });
});
