import { describe, expect, it, vi } from "vitest";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM, PRACTICE_ROOM } from "../../shared/playSession";
import { RoundTransitions } from "./roundTransitions";

function setup(mode: string | undefined) {
  const menu = { openDeployMenu: vi.fn(), setPlayButtonMode: vi.fn() };
  const network = {
    startBaseDestruction: vi.fn(), restartBaseDestruction: vi.fn(),
    startCheckpoint: vi.fn(), restartCheckpoint: vi.fn(), lockClassLoadout: vi.fn(),
  };
  const resume = vi.fn();
  return { transitions: new RoundTransitions(mode, network, menu, resume), menu, network, resume };
}

describe("client round transitions", () => {
  it.each([
    [BASE_DESTRUCTION_ROOM, "base destruction", "startBaseDestruction", "restartBaseDestruction"],
    [CHECKPOINT_ROOM, "checkpoint", "startCheckpoint", "restartCheckpoint"],
  ] as const)("returns to Deploy and redeploys after a server reset in %s", (mode, label, start, restart) => {
    const { transitions, menu, network, resume } = setup(mode);
    transitions.onDeploy();
    expect(network[start]).toHaveBeenCalledOnce();
    transitions.returnToDeploy();
    expect(menu.openDeployMenu).toHaveBeenCalledOnce();
    expect(network[restart]).not.toHaveBeenCalled();

    transitions.requestRestart();
    expect(network[restart]).toHaveBeenCalledOnce();
    expect(menu.openDeployMenu).toHaveBeenCalledOnce();
    transitions.onRoundReset();
    transitions.onLocalRespawn();
    expect(menu.openDeployMenu).toHaveBeenCalledTimes(2);
    expect(menu.setPlayButtonMode).toHaveBeenLastCalledWith(false, label);
    expect(resume).not.toHaveBeenCalled();

    transitions.onDeploy();
    transitions.onLocalRespawn();
    expect(network[start]).toHaveBeenCalledTimes(2);
    expect(network.lockClassLoadout).toHaveBeenCalledTimes(2);
    expect(resume).toHaveBeenCalledOnce();
  });

  it("does not open Deploy when pointer lock ends during results or while downed", () => {
    const { transitions, menu } = setup(BASE_DESTRUCTION_ROOM);
    transitions.onDeploy();
    transitions.onPointerUnlock(false, true);
    transitions.onPointerUnlock(true, false);
    expect(menu.openDeployMenu).not.toHaveBeenCalled();
    transitions.onPointerUnlock(false, false);
    expect(menu.openDeployMenu).toHaveBeenCalledOnce();
    expect(menu.setPlayButtonMode).toHaveBeenLastCalledWith(true, "base destruction");
  });

  it("resumes a range respawn without requesting an objective round", () => {
    const { transitions, network, resume } = setup(PRACTICE_ROOM);
    transitions.onLocalRespawn();
    expect(resume).toHaveBeenCalledOnce();
    transitions.onDeploy();
    expect(network.lockClassLoadout).toHaveBeenCalledOnce();
    expect(network.startCheckpoint).not.toHaveBeenCalled();
    expect(network.startBaseDestruction).not.toHaveBeenCalled();
  });
});
