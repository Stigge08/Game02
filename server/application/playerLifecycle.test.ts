// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  BLEEDOUT_DURATION_SECONDS,
  canEarlyRespawnPlayer,
  damagePlayerState,
  downPlayerState,
  finishDownedPlayerState,
  revivePlayerState,
  respawnPlayerState,
  tickDownedPlayerState,
  type PlayerLifecycleState,
} from "./playerLifecycle.js";

function createPlayer(): PlayerLifecycleState {
  return {
    health: 100,
    alive: true,
    deaths: 0,
    x: 0,
    y: 0,
    z: 0,
  };
}

describe("server player lifecycle", () => {
  it("damages an alive player and does not kill it above zero health", () => {
    const player = createPlayer();
    expect(damagePlayerState(player, 25)).toBe(false);
    expect(player).toMatchObject({ health: 75, alive: true, deaths: 0 });
  });

  it("enters downed state on lethal damage without counting a death", () => {
    const player = createPlayer();
    expect(damagePlayerState(player, 100)).toBe(true);
    expect(player).toMatchObject({ health: 0, alive: true, downed: true, deaths: 0 });
    expect(damagePlayerState(player, 100)).toBe(false);
    expect(player.deaths).toBe(0);
  });

  it("enters a 15-second downed state without counting a death", () => {
    const player = createPlayer();
    expect(downPlayerState(player)).toBe(true);
    expect(player).toMatchObject({
      health: 0,
      alive: true,
      downed: true,
      bleedoutRemaining: BLEEDOUT_DURATION_SECONDS,
      deaths: 0,
    });
    expect(downPlayerState(player)).toBe(false);
  });

  it("allows early respawn only after three seconds", () => {
    const player = createPlayer();
    downPlayerState(player);
    expect(canEarlyRespawnPlayer(player)).toBe(false);
    tickDownedPlayerState(player, 2.99);
    expect(canEarlyRespawnPlayer(player)).toBe(false);
    tickDownedPlayerState(player, 0.01);
    expect(canEarlyRespawnPlayer(player)).toBe(true);
  });

  it("expires the bleed-out timer and counts one death", () => {
    const player = createPlayer();
    downPlayerState(player);
    expect(tickDownedPlayerState(player, 14)).toBe(false);
    expect(tickDownedPlayerState(player, 1)).toBe(true);
    expect(finishDownedPlayerState(player)).toBe(true);
    expect(player).toMatchObject({
      alive: false,
      downed: false,
      bleedoutRemaining: 0,
      deaths: 1,
    });
    expect(finishDownedPlayerState(player)).toBe(false);
  });

  it("revives a downed player with 80 HP and clears the bleed-out timer", () => {
    const player = createPlayer();
    downPlayerState(player);
    tickDownedPlayerState(player, 5);
    expect(revivePlayerState(player)).toBe(true);
    expect(player).toMatchObject({
      health: 80,
      alive: true,
      downed: false,
      bleedoutRemaining: 0,
      deaths: 0,
    });
    expect(revivePlayerState(player)).toBe(false);
  });

  it("respawns a dead player at the selected spawn", () => {
    const player = createPlayer();
    damagePlayerState(player, 100);
    finishDownedPlayerState(player);
    expect(respawnPlayerState(player, { x: 7, y: 1, z: -3 }, 100)).toBe(true);
    expect(player).toMatchObject({
      health: 100,
      alive: true,
      downed: false,
      x: 7,
      y: 1,
      z: -3,
    });
  });

  it("does not respawn an alive player", () => {
    const player = createPlayer();
    expect(respawnPlayerState(player, { x: 7, y: 1, z: -3 }, 100)).toBe(false);
  });
});
