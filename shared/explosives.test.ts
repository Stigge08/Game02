import { describe, expect, it } from "vitest";
import { PROXIMITY_BOMB, proximityBombCanTrigger } from "./explosives.js";

describe("proximity bomb hostility", () => {
  it("triggers only living, standing enemies within its three-dimensional detection radius", () => {
    const owner = { id: "owner", team: 1 }, bomb = { x: 0, y: 1, z: 0 };
    const enemy = { id: "enemy", team: 2, alive: true, downed: false, ...bomb };
    expect(proximityBombCanTrigger(owner, enemy, bomb)).toBe(true);
    for (const actor of [
      { ...enemy, id: owner.id },
      { ...enemy, team: owner.team },
      { ...enemy, alive: false },
      { ...enemy, downed: true },
      { ...enemy, x: PROXIMITY_BOMB.triggerRadius + 0.01 },
      { ...enemy, y: bomb.y + PROXIMITY_BOMB.triggerRadius + 0.01 },
    ]) expect(proximityBombCanTrigger(owner, actor, bomb)).toBe(false);
    expect(proximityBombCanTrigger({ ...owner, team: 0 }, { ...enemy, team: 0 }, bomb)).toBe(true);
  });
});
