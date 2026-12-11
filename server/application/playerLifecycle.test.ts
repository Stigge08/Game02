// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  damagePlayerState,
  respawnPlayerState,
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

  it("kills once and increments deaths", () => {
    const player = createPlayer();

    expect(damagePlayerState(player, 100)).toBe(true);
    expect(player).toMatchObject({ health: 0, alive: false, deaths: 1 });
    expect(damagePlayerState(player, 100)).toBe(false);
    expect(player.deaths).toBe(1);
  });

  it("respawns a dead player at the selected spawn", () => {
    const player = createPlayer();
    damagePlayerState(player, 100);

    expect(respawnPlayerState(player, { x: 7, y: 1, z: -3 }, 100)).toBe(true);
    expect(player).toMatchObject({
      health: 100,
      alive: true,
      x: 7,
      y: 1,
      z: -3,
    });
  });

  it("does not respawn an alive player", () => {
    const player = createPlayer();
    expect(respawnPlayerState(player, { x: 7, y: 1, z: -3 }, 100)).toBe(
      false,
    );
  });
});
