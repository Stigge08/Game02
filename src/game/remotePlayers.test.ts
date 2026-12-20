import { describe, expect, it, vi } from "vitest";
import { soldierTeamColor } from "../presentation/soldierPalette";
import { avatarColor, RemotePlayers } from "./remotePlayers";

const pose = (x: number, yaw = 0, crouching = false, grounded = true, verticalVelocity = 0) => ({ x, y: 0, z: 2, yaw, pitch: 0, crouching, grounded, verticalVelocity });

function create() {
  const rigs = new Map<string, { powered: boolean }>();
  const controller = {
    has: (id: string) => rigs.has(id),
    isPowered: (id: string) => rigs.get(id)?.powered ?? false,
    spawn: vi.fn((id: string) => { rigs.set(id, { powered: true }); return true; }),
    setRootPose: vi.fn(),
    setBodyColor: vi.fn(),
    setMovement: vi.fn(),
    pauseMotion: vi.fn(),
    setHeldWeapon: vi.fn(),
    revive: vi.fn((id: string) => { const rig = rigs.get(id); if (rig) rig.powered = true; }),
    kill: vi.fn((id: string) => { const rig = rigs.get(id); if (rig) rig.powered = false; }),
    remove: vi.fn((id: string) => { rigs.delete(id); }),
  };
  const players = new RemotePlayers(() => controller as never);
  return { rigs, controller, players };
}

describe("remote players", () => {
  it("uses replicated ladder and reload state for remote animation", () => {
    const { controller, players } = create();
    players.add("a", { ...pose(0), climbing: true }, 0);
    players.update(.15);
    expect(controller.setMovement).toHaveBeenLastCalledWith("a", expect.objectContaining({ climbing: true }), 1/60);
    players.pushPose("a", { ...pose(1), reloadDuration: 1.5 }, .25);
    players.update(.4);
    expect(controller.setMovement).toHaveBeenLastCalledWith("a", expect.objectContaining({ reloadDuration: 1.5 }), 1/60);
  });
  it("creates and drives a powered shared rig from smoothed network poses", () => {
    const { rigs, controller, players } = create();
    players.add("a", pose(0), 0);
    players.pushPose("a", pose(1, 0.5), 0.05);
    players.update(1);
    expect(players.count).toBe(1);
    expect(rigs.get("a")?.powered).toBe(true);
    expect(controller.spawn).toHaveBeenCalledOnce();
    expect(controller.setRootPose).toHaveBeenLastCalledWith("a", { x: 1, y: 0, z: 2 }, 0.5);
    expect(controller.setMovement).toHaveBeenCalled();
  });

  it("recolors a remote rig in place and retains the team when rebuilding it", () => {
    const { controller, players } = create();
    players.add("a", pose(0), 0, 1);
    players.setTeam("a", 2);
    expect(controller.setBodyColor).toHaveBeenCalledExactlyOnceWith("a", soldierTeamColor(2));
    expect(controller.spawn).toHaveBeenCalledTimes(1);
    expect(controller.remove).not.toHaveBeenCalled();
    players.removeRagdoll("a");
    players.ensureRig("a");
    expect(controller.spawn).toHaveBeenLastCalledWith("a", "player", expect.anything(), 0, soldierTeamColor(2));
  });

  it("passes derived velocity and replicated crouch stance into locomotion", () => {
    const { controller, players } = create();
    players.add("a", pose(0), 0);
    players.update(0.2, 0.05);
    players.pushPose("a", pose(0.1, 0, true, false, 5), 0.25);
    players.update(0.4, 0.05);
    expect(controller.setMovement).toHaveBeenLastCalledWith(
      "a",
      expect.objectContaining({
        velocity: { x: 2, y: 5, z: 0 },
        grounded: false,
        crouching: true,
      }),
      0.05,
    );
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

  it("removes the shared rig on disconnect", () => {
    const { controller, players } = create();
    players.add("a", pose(0), 0);
    players.remove("a");
    expect(players.count).toBe(0);
    expect(controller.remove).toHaveBeenCalledWith("a");
  });

  it("restores pose-driven equipment after a shot arrives before its weapon pose", () => {
    const { controller, players } = create();
    players.add("a", pose(0), 0);
    players.update(0.1);
    players.setWeapon("a", 1);
    expect(controller.setHeldWeapon).toHaveBeenLastCalledWith("a", 1);
    players.update(0.2);
    expect(controller.setHeldWeapon).toHaveBeenLastCalledWith("a", 0);
  });

  it("gives each id a stable color", () => {
    expect(avatarColor("abc")).toBe(avatarColor("abc"));
  });

  it("keeps sending authoritative downed/revive intent while its living actor is physically limp", () => {
    const { rigs, controller, players } = create();
    players.add("a", pose(0), 0);
    rigs.get("a")!.powered = false;
    players.setDowned("a", true);
    players.update(0.2);
    expect(controller.setMovement).toHaveBeenLastCalledWith("a", expect.objectContaining({ downed: true }), 1 / 60);
    players.setDowned("a", false);
    players.update(0.3);
    expect(controller.setMovement).toHaveBeenLastCalledWith("a", expect.objectContaining({ downed: false }), 1 / 60);
  });

  it("keeps high-rate velocity correct and passes downed, aim and equipment presentation", () => {
    const { controller, players } = create();
    players.add("a", pose(0), 0);
    players.update(0.2, 1 / 240);
    players.pushPose("a", { ...pose(0.1), equippedWeapon: 1, aiming: true, pitch: 0.4 }, 0.25);
    players.setDowned("a", true);
    players.update(0.325, 1 / 240);
    expect(controller.setMovement).toHaveBeenLastCalledWith("a", expect.objectContaining({
      velocity: { x: 12, y: 0, z: 0 }, downed: true, armed: true,
    }), 1 / 240);
    players.update(0.4, 1 / 240);
    expect(controller.setHeldWeapon).toHaveBeenLastCalledWith("a", 1);
    expect(controller.setMovement).toHaveBeenLastCalledWith("a", expect.objectContaining({
      aiming: true, pitch: 0.4,
    }), 1 / 240);
  });
});
