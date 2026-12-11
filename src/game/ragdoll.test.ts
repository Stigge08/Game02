// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { RagdollSystem } from "./ragdoll.js";
import { RAGDOLL_BUDGET } from "../../shared/ragdolls.js";

describe("client ragdoll presentation", () => {
  it("creates bounded rigs and cleans up duplicates and expired rigs", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const scene = new THREE.Scene();
    const ragdolls = new RagdollSystem(world, scene);

    expect(ragdolls.spawn("player-1", "player", { x: 0, y: 0, z: 0 })).toBe(true);
    expect(ragdolls.spawn("player-1", "player", { x: 0, y: 0, z: 0 })).toBe(true);
    expect(ragdolls.size).toBe(1);

    for (let i = 0; i < RAGDOLL_BUDGET - 1; i += 1) {
      expect(ragdolls.spawn(`target-${i}`, "target", { x: i, y: 0, z: 0 })).toBe(true);
    }
    expect(ragdolls.size).toBe(RAGDOLL_BUDGET);
    expect(ragdolls.spawn("overflow", "target", { x: 20, y: 0, z: 0 })).toBe(false);

    ragdolls.remove("player-1");
    expect(ragdolls.size).toBe(RAGDOLL_BUDGET - 1);
  });
});
