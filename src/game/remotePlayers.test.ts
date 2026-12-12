import { describe, expect, it, vi } from "vitest";
import { avatarColor, RemotePlayers } from "./remotePlayers";

const pose = (x: number, yaw = 0) => ({ x, y: 0, z: 2, yaw, pitch: 0 });

function create() {
  const rigs = new Map<string, { powered: boolean }>();
  const controller = {
    has: (id: string) => rigs.has(id),
    isPowered: (id: string) => rigs.get(id)?.powered ?? false,
    spawn: vi.fn((id: string) => { rigs.set(id, { powered: true }); return true; }),
    setRootPose: vi.fn(),
    revive: vi.fn((id: string) => { const rig = rigs.get(id); if (rig) rig.powered = true; }),
    kill: vi.fn((id: string) => { const rig = rigs.get(id); if (rig) rig.powered = false; }),
    remove: vi.fn((id: string) => { rigs.delete(id); }),
    flash: vi.fn(),
  };
  const players = new RemotePlayers(() => controller as never);
  return { rigs, controller, players };
}

describe("remote players", () => {
  it("creates and drives a powered shared rig from smoothed network poses", () => {
    const { rigs, controller, players } = create();
    players.add("a", pose(0), 0);
    players.pushPose("a", pose(1, 0.5), 0.05);
    players.update(1);
    expect(players.count).toBe(1);
    expect(rigs.get("a")?.powered).toBe(true);
    expect(controller.spawn).toHaveBeenCalledOnce();
    expect(controller.setRootPose).toHaveBeenLastCalledWith("a", { x: 1, y: 0, z: 2 }, 0.5);
  });

  it("uses the same rig for death, cleanup, and respawn", () => {
    const { rigs, controller, players } = create();
    players.add("a", pose(0), 0);
    players.setAlive("a", false);
    expect(rigs.get("a")?.powered).toBe(false);
    players.removeRagdoll("a");
    expect(players.has("a")).toBe(true);
    expect(rigs.has("a")).toBe(false);
    players.snap("a", pose(9), 5);
    expect(rigs.get("a")?.powered).toBe(true);
    expect(controller.spawn).toHaveBeenCalledTimes(2);
    expect(() => players.snap("missing", pose(1), 6)).not.toThrow();
  });

  it("routes muzzle flashes to the shared rig and removes it on disconnect", () => {
    const { controller, players } = create();
    players.add("a", pose(0), 0);
    players.flashWeapon("a", 1);
    expect(controller.flash).toHaveBeenCalledWith("a");
    players.remove("a");
    expect(players.count).toBe(0);
    expect(controller.remove).toHaveBeenCalledWith("a");
    expect(() => players.flashWeapon("missing", 2)).not.toThrow();
  });

  it("gives each id a stable color", () => {
    expect(avatarColor("abc")).toBe(avatarColor("abc"));
  });
});
