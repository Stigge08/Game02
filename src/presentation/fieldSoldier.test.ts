// @vitest-environment node
import { readFile } from "node:fs/promises";
import { Bone, Box3, Quaternion, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { beforeAll, expect, it } from "vitest";
import { RAGDOLL_PARTS } from "../../shared/ragdolls.js";

const meshes = new Map<string, SkinnedMesh>();
const bones = new Map<string, Bone>();
beforeAll(async () => {
  const bytes = await readFile(new URL("../../art/characters/field-soldier/field-soldier.glb", import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
  scene.updateMatrixWorld(true);
  scene.traverse(node => {
    if (node instanceof SkinnedMesh) meshes.set(node.name, node);
    if (node instanceof Bone) bones.set(node.name, node);
  });
});

it("uses one shared skeleton, the existing physics names and complete skin weights", () => {
  expect([...meshes.keys()].sort()).toEqual(["BallisticHelmet","Boots","Face","Fatigues","Gloves","Harness","PlateCarrier"]);
  expect(new Set([...meshes.values()].map(m => m.skeleton)).size).toBe(1);
  for (const part of RAGDOLL_PARTS) expect(bones.has(part.name)).toBe(true);
  for (const mesh of meshes.values()) {
    const { skinIndex, skinWeight, position, color } = mesh.geometry.attributes;
    expect(color.count).toBe(position.count);
    let error = 0;
    for (let i = 0; i < position.count; i++) {
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        const weight = skinWeight.getComponent(i,j);
        const bone = mesh.skeleton.bones[skinIndex.getComponent(i,j)];
        if (weight < 0 || !bone || bone.name.startsWith("socket_") && weight > 0) throw Error(mesh.name);
        sum += weight;
      }
      error = Math.max(error, Math.abs(1 - sum));
    }
    expect(error).toBeLessThan(0.0001);
  }
  const bounds = new Box3();
  for (const mesh of meshes.values()) bounds.expandByObject(mesh, true);
  expect(bounds.min.y).toBeCloseTo(0, 4);
  expect(bounds.max.y).toBeCloseTo(1.771, 3);
});

it("keeps sockets aligned to game axes in bind pose and follows an elbow bend", () => {
  const anchors = {
    helmet: "head", armor: "chest", pack: "chest", sling: "chest", belt: "pelvis",
    "weapon-right": "hand-right", "weapon-left": "hand-left",
    "thigh-left": "upper-leg-left", "thigh-right": "upper-leg-right",
  };
  for (const [name, parent] of Object.entries(anchors)) {
    const socket = bones.get("socket_" + name)!;
    expect(socket.parent?.name).toBe(parent);
    expect(socket.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion())).toBeLessThan(0.001);
  }
  const elbow = bones.get("lower-arm-right")!;
  const hand = bones.get("socket_weapon-right")!;
  const other = bones.get("socket_weapon-left")!;
  const original = elbow.quaternion.clone();
  const grip = hand.getWorldPosition(new Vector3());
  const fixed = other.getWorldPosition(new Vector3());
  const glove = meshes.get("Gloves")!;
  const bounds = new Box3().setFromObject(glove, true);
  try {
    elbow.rotateX(Math.PI / 2);
    elbow.updateMatrixWorld(true);
    expect(hand.getWorldPosition(new Vector3()).distanceTo(grip)).toBeGreaterThan(0.25);
    expect(other.getWorldPosition(new Vector3()).distanceTo(fixed)).toBeLessThan(1e-5);
    expect(new Box3().setFromObject(glove, true).max.y).toBeGreaterThan(bounds.max.y + 0.1);
  } finally {
    elbow.quaternion.copy(original);
    elbow.updateMatrixWorld(true);
  }
});

it("provides three joints per digit for independent grip poses", () => {
  for (const side of ["left","right"]) for (const digit of ["thumb","index","middle","ring","little"]) {
    let parent = "hand-" + side;
    for (let i = 1; i <= 3; i++) {
      const key = digit + "0" + i + "-" + side;
      expect(bones.get(key)?.parent?.name).toBe(parent);
      parent = key;
    }
  }
});
