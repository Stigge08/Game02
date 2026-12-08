import { describe, expect, it } from "vitest";
import { networkLabel } from "./networkStatus";

describe("networkLabel", () => {
  it("counts the local player", () => {
    expect(networkLabel("online", 0)).toBe("ONLINE: 1 player");
    expect(networkLabel("online", 2)).toBe("ONLINE: 3 players");
  });
  it("reports failures and closed connections", () => {
    expect(networkLabel("error", 0, "boom")).toBe("OFFLINE: server unreachable (boom)");
    expect(networkLabel("offline", 0, "Connection closed")).toBe("OFFLINE: Connection closed");
    expect(networkLabel("connecting", 0)).toBe("ONLINE: connecting...");
  });
});
