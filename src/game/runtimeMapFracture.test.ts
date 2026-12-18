import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { buildRuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import type { RuntimeMapDefinition } from "../../shared/runtimeMap.js";
import { FractureDebris } from "./fractureDebris.js";
import { FracturePieceRenderer } from "../adapters/rendering/three/fractureRenderer.js";
import { ARENA_BRICKS, BrickIntegrity, fractureComponent, MAX_FRACTURE_PIECES, type BrickChange } from "../../shared/fracture.js";
import { applyRuntimeMapFractureUpdate, runtimeMapFractureTransitions, spawnRuntimeMapFracture } from "./runtimeMapFracture.js";

describe("runtime map fracture transitions", () => {
  it("maps destroyed bricks and detached connected islands into the shared debris pool", () => {
    const changes: BrickChange[] = [
      { index: 2, previous: 80, value: 0 },
      { index: 4, previous: 80, value: -1, collapse: { brick: 4, x: 1.5, z: -0.5 } },
      { index: 5, previous: 80, value: -1 },
      { index: 8, previous: 80, value: -1 },
    ];
    const result = runtimeMapFractureTransitions(
      changes,
      [[], [], [], [], [5], [4], [], [], []],
      [20, 21, 22, 23, 24, 25, 26, 27, 28],
      new Set([8]),
      [{ brick: 4, x: 1.5, z: -0.5 }],
    );
    expect(result.destroyedDebrisIndexes).toEqual([22]);
    expect(result.islands).toEqual([
      { source: 4, debrisIndexes: [24, 25], fall: { x: 1.5, z: -0.5 } },
    ]);
  });

  it("does not create debris for unchanged, repaired or already-settled bricks", () => {
    const changes: BrickChange[] = [
      { index: 1, previous: 0, value: 80 },
      { index: 2, previous: 80, value: 80 },
      { index: 7, previous: 80, value: -1 },
    ];
    expect(runtimeMapFractureTransitions(changes, Array.from({ length: 8 }, () => []),
      [0, 1, 2, 3, 4, 5, 6, 7], new Set([7])))
      .toEqual({ destroyedDebrisIndexes: [], islands: [] });
  });
});

describe("runtime map fracture event ordering", () => {
  function fixture() {
    const bricks = fractureComponent({
      id: "event-order-wall", kind: "wall", position: [0, 1, 0], size: [0.9, 0.45, 0.45],
      materialId: "material-structure-wall", maxIntegrity: 80, anchored: false,
    });
    const integrity = new BrickIntegrity(bricks);
    const debrisIndexes = bricks.map((_, index) => 100 + index);
    const index = bricks[0].index;
    return { bricks, integrity, debrisIndexes, index };
  }

  it("recovers destroyed chips when the state patch arrives before the fracture message", () => {
    const { bricks, integrity, debrisIndexes, index } = fixture();
    const args = [integrity, [{ index, value: 0 }], integrity.adjacency, debrisIndexes, new Set<number>()] as const;
    const stateFirst = applyRuntimeMapFractureUpdate(...args);
    const messageSecond = applyRuntimeMapFractureUpdate(integrity, [{ index, value: 0 }],
      integrity.adjacency, debrisIndexes, new Set());
    expect(stateFirst.changes).toEqual([{ index, previous: bricks[index].maxIntegrity, value: 0 }]);
    expect(stateFirst.transitions.destroyedDebrisIndexes).toEqual([debrisIndexes[index]]);
    expect(messageSecond.changes).toEqual([]);
    expect(messageSecond.transitions.destroyedDebrisIndexes).toEqual([]);
  });

  it("spawns destroyed chips only once when the fracture message arrives first", () => {
    const { integrity, debrisIndexes, index } = fixture();
    const messageFirst = applyRuntimeMapFractureUpdate(integrity,
      [{ index, value: 0 }],
      integrity.adjacency, debrisIndexes, new Set());
    const stateSecond = applyRuntimeMapFractureUpdate(integrity, [{ index, value: 0 }],
      integrity.adjacency, debrisIndexes, new Set());
    expect(messageFirst.transitions.destroyedDebrisIndexes).toEqual([debrisIndexes[index]]);
    expect(stateSecond.changes).toEqual([]);
    expect(stateSecond.transitions.destroyedDebrisIndexes).toEqual([]);
  });
});


describe("runtime map fracture debris integration", () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it("turns an authoritative custom-wall hit into Rapier bodies and rendered instances", () => {
    const definition: RuntimeMapDefinition = {
      formatVersion: 1,
      id: "runtime-fracture-pipeline",
      name: "Runtime fracture pipeline",
      mode: "training-range",
      bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
      entities: [{
        id: "test-wall",
        kind: "structure",
        profileId: "test-wall",
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        components: [{
          id: "test-wall-panel",
          kind: "wall",
          position: [0, 0.225, 0],
          size: [0.9, 0.45, 0.45],
          materialId: "material-structure-wall",
          maxIntegrity: 80,
          anchored: false,
        }],
      }],
    };
    const serverWorld = buildRuntimeMapWorld(definition);
    const clientWorld = buildRuntimeMapWorld(definition);
    const hitBrick = serverWorld.bricks[0];
    const authoritativeChanges = serverWorld.integrity.applyDamages([
      { index: hitBrick.index, damage: hitBrick.maxIntegrity },
    ]);
    expect(authoritativeChanges.some(({ index, value }) => index === hitBrick.index && value === 0)).toBe(true);

    const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try {
      const debris = new FractureDebris(physics, ARENA_BRICKS);
      const registeredBricks = debris.registerBricks(clientWorld.bricks);
      const applied = applyRuntimeMapFractureUpdate(
        clientWorld.integrity,
        authoritativeChanges.map(({ index, value }) => ({ index, value })),
        clientWorld.integrity.adjacency,
        registeredBricks.map(({ index }) => index),
        new Set(),
      );

      spawnRuntimeMapFracture(debris, applied.transitions, {
        origin: { x: 0, y: 0.225, z: -1 },
        strength: 3,
      });

      expect(applied.transitions.destroyedDebrisIndexes.length).toBeGreaterThan(0);
      const expectedPieces = applied.transitions.destroyedDebrisIndexes.length * 4;
      expect(debris.size).toBe(expectedPieces);
      expect([...debris.values()].every(({ body }) => body.isDynamic() && body.numColliders() === 1)).toBe(true);

      const renderer = new FracturePieceRenderer(
        new THREE.Scene(),
        () => 0xc3b295,
        new THREE.MeshBasicMaterial(),
        new THREE.MeshBasicMaterial(),
        ARENA_BRICKS.length + MAX_FRACTURE_PIECES * 4,
        MAX_FRACTURE_PIECES * 4,
      );
      renderer.update(debris.values());
      expect(renderer.drawnCount).toBe(expectedPieces);
      physics.step();
      expect(debris.size).toBe(4);
      debris.clear();
      renderer.dispose();
    } finally {
      physics.free();
    }
  });
});
