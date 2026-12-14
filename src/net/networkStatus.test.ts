import { describe, expect, it } from "vitest";
import { networkLabel } from "./networkStatus";

describe("networkLabel", () => {
  it("counts the local player", () => {
    expect(networkLabel("online", 0)).toBe("ONLINE: 1 player");
    expect(networkLabel("online", 2)).toBe("ONLINE: 3 players");
  });
  it("appends the local score when known", () => {
    expect(networkLabel("online", 1, undefined, { kills: 2, deaths: 1 })).toBe(
      "ONLINE: 2 players · K 2 / D 1",
    );
  });
  it("reports failures and closed connections", () => {
    expect(networkLabel("error", 0, "boom")).toBe("CONNECTION ERROR: boom");
    expect(networkLabel("disconnected", 0, "Connection closed")).toBe("DISCONNECTED: Connection closed");
    expect(networkLabel("connecting", 0)).toBe("CONNECTING...");
    expect(networkLabel("synchronizing", 0)).toBe("SYNCHRONIZING...");
    expect(networkLabel("reconnecting", 0)).toBe("RECONNECTING: gameplay paused");
    expect(networkLabel("ended", 0)).toBe("SESSION ENDED");
  });
});
