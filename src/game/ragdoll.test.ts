// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { RagdollSystem } from "./ragdoll.js";
import { RAGDOLL_BUDGET, RAGDOLL_PARTS } from "../../shared/ragdolls.js";

describe("client ragdoll presentation", () => {
  it("creates one mesh per rig part, follows the bodies and disposes evicted rigs", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const scene = new THREE.Scene();
    const ragdolls = new RagdollSystem(world, scene);

    expect(ragdolls.spawn("player-1", "player", { position: { x: 0, y: 0, z: 0 } })).toBe(true);
    expect(ragdolls.spawn("player-1", "player", { position: { x: 0, y: 0, z: 0 } })).toBe(true);
    expect(scene.children).toHaveLength(RAGDOLL_PARTS.length);

    for (let i = 1; i < RAGDOLL_BUDGET; i += 1) ragdolls.spawn(`target-${i}`, "target", { position: { x: i * 2, y: 0, z: 0 } }, 2);
    ragdolls.spawn("overflow", "target", { position: { x: 30, y: 0, z: 0 } });
    expect(ragdolls.size).toBe(RAGDOLL_BUDGET);
    expect(ragdolls.has("player-1")).toBe(false);
    expect(scene.children).toHaveLength(RAGDOLL_BUDGET * RAGDOLL_PARTS.length);

    for (let i = 0; i < 30; i += 1) world.step();
    ragdolls.update(1 / 60);
    const head = ragdolls.physics.parts("overflow")!.find((part) => part.name === "head")!.body.translation();
    expect(scene.children.some((child) => child.position.distanceTo(new THREE.Vector3(head.x, head.y, head.z)) < 1e-6)).toBe(true);

    for (const id of ragdolls.physics.ids()) ragdolls.remove(id);
    expect(scene.children).toHaveLength(0);
    expect(world.bodies.len()).toBe(0);
  });

  it("uses the supplied player-weapon factory for armed targets and leaves other rigs unarmed", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const scene = new THREE.Scene();
    const requestedSlots: number[] = [];
    const ragdolls = new RagdollSystem(world, scene, (slot) => {
      requestedSlots.push(slot);
      const weapon = new THREE.Group();
      weapon.name = `player-weapon-${slot}`;
      return weapon;
    });

    ragdolls.spawn("armed", "target", { position: { x: 0, y: 0, z: 0 } }, 2);
    ragdolls.spawn("unarmed", "target", { position: { x: 3, y: 0, z: 0 } }, -1);

    expect(ragdolls.meshes("armed").some((mesh) =>
      mesh.children.some((child) => child.name === "player-weapon-2"))).toBe(true);
    expect(ragdolls.meshes("unarmed").every((mesh) => mesh.children.length === 0)).toBe(true);
    expect(requestedSlots).toEqual([2, -1]);
  });

  it("replaces a powered target's held weapon without rebuilding its body", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const scene = new THREE.Scene();
    const ragdolls = new RagdollSystem(world, scene, (slot) => {
      const weapon = new THREE.Group();
      weapon.name = `player-weapon-${slot}`;
      weapon.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
      return weapon;
    });
    ragdolls.spawn("target", "target", { position: { x: 0, y: 0, z: 0 }, powered: true }, 0);
    const bodyCount = world.bodies.len();

    ragdolls.setHeldWeapon("target", 2);

    expect(world.bodies.len()).toBe(bodyCount);
    expect(ragdolls.meshes("target").some((mesh) =>
      mesh.children.some((child) => child.name === "player-weapon-2"))).toBe(true);
    expect(ragdolls.meshes("target").every((mesh) =>
      mesh.children.every((child) => child.name !== "player-weapon-0"))).toBe(true);
  });
});
