import { beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { buildRuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import mapFixtureJson from "../../tests/fixtures/maps/destruction-test-map.json?raw";
import { parseCustomMap } from "../presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "../adapters/runtimeMapConversion.js";
import { FractureDebris } from "./fractureDebris.js";
import { FracturePieceRenderer } from "../adapters/rendering/three/fractureRenderer.js";
import { buildRuntimeMapScene, collectOfficialMapObjects } from "../adapters/rendering/three/runtimeMapScene.js";
import { ARENA_BRICKS, BrickIntegrity, fractureComponent, MAX_FRACTURE_PIECES, type BrickChange } from "../../shared/fracture.js";
import { mapStructure, WINDOW_GLASS_MATERIAL_ID } from "../../shared/structures.js";
import { applyRuntimeMapFractureUpdate, RuntimeMapFracturePending, runtimeMapFractureTransitions, spawnRuntimeMapFracture } from "./runtimeMapFracture.js";
import { RuntimeMapFractureClient } from "./runtimeMapFractureClient.js";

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

  it("restores presentation from imported-map integrity and discards queued debris on reset", () => {
    const world = buildRuntimeMapWorld(convertCustomMapToRuntime(parseCustomMap(JSON.parse(mapFixtureJson)), "training-range"));
    const [destroyed, detached, damaged] = world.bricks;
    const debris = { spawnDestroyed: vi.fn(), spawnIsland: vi.fn() };
    const onBrickChange = vi.fn<(change: BrickChange) => void>();
    const onChangesApplied = vi.fn();
    const client = new RuntimeMapFractureClient(world, debris, world.bricks.map(({ index }) => index), {
      onBrickChange, onChangesApplied,
    });
    const updates = [
      { index: destroyed.index, value: 0 },
      { index: detached.index, value: -1 },
      { index: damaged.index, value: damaged.maxIntegrity - 1 },
    ];
    client.onBricks(updates, 100);
    expect(world.integrity.snapshot()).toEqual(updates);
    onBrickChange.mockClear();
    onChangesApplied.mockClear();

    client.reset();
    client.flushExpired(1000, 100);

    expect(world.integrity.snapshot()).toEqual([]);
    expect(onBrickChange.mock.calls.map(([change]) => change)).toEqual(updates.map(({ index, value }) =>
      ({ index, previous: value, value: world.bricks[index].maxIntegrity })));
    expect(onChangesApplied).toHaveBeenCalledOnce();
    expect(debris.spawnDestroyed).not.toHaveBeenCalled();
    expect(debris.spawnIsland).not.toHaveBeenCalled();
  });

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

  it("waits for the matching impact when the state patch arrives first", () => {
    const { bricks, integrity, debrisIndexes, index } = fixture();
    const applied = applyRuntimeMapFractureUpdate(integrity, [{ index, value: 0 }],
      integrity.adjacency, debrisIndexes, new Set());
    const pending = new RuntimeMapFracturePending();
    pending.defer(applied.changes, applied.transitions, 100);

    expect(pending.flushExpired(200, 150)).toEqual([]);
    const messageChanges: BrickChange[] = [
      { index, previous: bricks[index].maxIntegrity, value: 0 },
    ];
    const resolved = pending.resolve(messageChanges, 220);
    expect(resolved).toEqual(applied.transitions);

    const spawnDestroyed = vi.fn();
    const spawnIsland = vi.fn();
    const impact = { origin: { x: 1, y: 2, z: 3 }, strength: 4 };
    spawnRuntimeMapFracture({ spawnDestroyed, spawnIsland }, resolved!, impact);
    expect(spawnDestroyed).toHaveBeenCalledWith([debrisIndexes[index]], impact);
    expect(spawnIsland).not.toHaveBeenCalled();
    expect(pending.flushExpired(500, 150)).toEqual([]);
  });

  it("flushes state-first debris if no matching fracture message arrives", () => {
    const { integrity, debrisIndexes, index } = fixture();
    const applied = applyRuntimeMapFractureUpdate(integrity, [{ index, value: 0 }],
      integrity.adjacency, debrisIndexes, new Set());
    const pending = new RuntimeMapFracturePending();
    pending.defer(applied.changes, applied.transitions, 100);

    expect(pending.flushExpired(249, 150)).toEqual([]);
    expect(pending.flushExpired(250, 150)).toEqual([applied.transitions]);
    expect(pending.resolve(applied.changes, 300)).toBeUndefined();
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


describe("runtime map glass fracture", () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it("turns a destroyed custom-map pane into eight rendered glass shards", () => {
    const pane = fractureComponent(mapStructure(
      "custom-window-pane", [0, 2, 0], [1.8, 1.2, 0.08], WINDOW_GLASS_MATERIAL_ID, "pane", 1,
    ));
    const authoritativeIntegrity = new BrickIntegrity(pane);
    const clientIntegrity = new BrickIntegrity(pane);
    const changes = authoritativeIntegrity.applyDamages([{ index: pane[0].index, damage: 1 }]);
    expect(changes).toEqual([{ index: pane[0].index, previous: 1, value: 0 }]);

    const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const debris = new FractureDebris(physics, ARENA_BRICKS);
    const registered = debris.registerBricks(pane);
    const update = applyRuntimeMapFractureUpdate(
      clientIntegrity,
      changes.map(({ index, value }) => ({ index, value })),
      clientIntegrity.adjacency,
      registered.map(({ index }) => index),
      new Set(),
    );
    const renderer = new FracturePieceRenderer(
      new THREE.Scene(),
      () => 0xddeeff,
      new THREE.MeshBasicMaterial(),
      new THREE.MeshBasicMaterial(),
      ARENA_BRICKS.length + MAX_FRACTURE_PIECES * 4,
      MAX_FRACTURE_PIECES * 4,
    );

    try {
      expect(update.transitions.destroyedDebrisIndexes).toEqual([registered[0].index]);
      spawnRuntimeMapFracture(debris, update.transitions);
      const shards = [...debris.values()];
      expect(shards).toHaveLength(8);
      expect(shards.every((piece) => piece.parts.length === 1 && piece.parts[0].shape.kind === "shard")).toBe(true);
      renderer.update(debris.values());
      expect(renderer.drawnCount).toBe(8);
    } finally {
      debris.clear();
      renderer.dispose();
      physics.free();
    }
  });
});

describe("runtime map fracture debris integration", () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it("keeps live fracture instances visible across official and imported map switches", async () => {
    // Load the exact JSON exported from the in-game Map Editor. Do not rebuild
    // the authored objects in this test: this exercises the editor file contract.
    const mapJson = JSON.parse(mapFixtureJson);
    const authoredMap = parseCustomMap(mapJson);
    const definition = convertCustomMapToRuntime(authoredMap, "training-range");
    expect(authoredMap.objects.some((object) => object.kind === "asset" && object.assetId === "test-wall")).toBe(true);
    expect(authoredMap.objects.some((object) => object.kind === "marker" && object.markerType === "spawn-point")).toBe(true);

    const serverWorld = buildRuntimeMapWorld(definition);
    const clientWorld = buildRuntimeMapWorld(definition);
    const hitBrick = [...serverWorld.bricks].sort((a, b) => b.position[1] - a.position[1])[0];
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

      const scene = new THREE.Scene();
      const existingChildren = new Set(scene.children);
      const officialGround = new THREE.Group();
      scene.add(officialGround);
      const renderer = new FracturePieceRenderer(
        scene,
        () => 0xc3b295,
        new THREE.MeshBasicMaterial(),
        new THREE.MeshBasicMaterial(),
        ARENA_BRICKS.length + MAX_FRACTURE_PIECES * 4,
        MAX_FRACTURE_PIECES * 4,
      );
      const officialObjects = collectOfficialMapObjects(scene, existingChildren, renderer.sceneObjects);
      const visiblePieces = () => {
        let count = 0;
        const fractureMeshes = new Set<THREE.Object3D>(renderer.sceneObjects);
        scene.traverseVisible((object) => {
          if (object instanceof THREE.InstancedMesh && fractureMeshes.has(object)) count += object.count;
        });
        return count;
      };
      try {
        renderer.update(debris.values());
        expect(visiblePieces()).toBe(expectedPieces);

        const imported = await buildRuntimeMapScene(definition, scene);
        try {
          for (const object of officialObjects) object.visible = false;
          expect(officialGround.visible).toBe(false);
          expect(visiblePieces()).toBe(expectedPieces);
        } finally {
          imported.dispose();
        }

        for (const object of officialObjects) object.visible = true;
        expect(officialGround.visible).toBe(true);
        expect(visiblePieces()).toBe(expectedPieces);
        physics.step();
        expect(debris.size).toBe(4);
      } finally {
        debris.clear();
        renderer.dispose();
      }
    } finally {
      physics.free();
    }
  });
});
