// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FieldSoldierLibrary } from "../presentation/fieldSoldierRuntime";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { RagdollSystem } from "./ragdoll.js";
import { RAGDOLL_BUDGET, RAGDOLL_PARTS } from "../../shared/ragdolls.js";
import { CHARACTER_ANIMATION_TUNING as T } from "./characterAnimationTuning.js";
import { PLAYER_MOVEMENT_TUNING as M } from "./playerMovementTuning.js";

describe("client ragdoll presentation", () => {
  it("uses bone hits while alive and allocates Rapier only through downing and death", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({x:0,y:-9.81,z:0});
    const scene = new THREE.Scene();
    const rigs = new RagdollSystem(world,scene);
    const bytes = await readFile(new URL("../../art/characters/field-soldier/field-soldier-motion.glb",import.meta.url));
    const library = new FieldSoldierLibrary(await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,""));
    const position={x:0,y:0,z:0}, start={position,powered:true};
    const motion={velocity:{x:2,y:0,z:0},yaw:0,grounded:true};
    const frame = () => { rigs.prepareStep(1/60); world.step(); rigs.update(1/60); };
    try {
      rigs.spawn("early","player",start);
      await rigs.loadSoldiers(Promise.resolve(library));
      frame();
      rigs.remove("early");
      rigs.spawn("a","player",start);
      rigs.revive("a",position,0);
      expect(world.bodies.len()).toBe(0);
      expect(rigs.isPowered("a")).toBe(true);
      const head = scene.getObjectByName("head")!;
      const before = head.quaternion.clone();
      const center = rigs.meshes("a")[2].position.clone();
      const hit = rigs.hitActorAlong("a",center.clone().add(new THREE.Vector3(0,0,-2)),{x:0,y:0,z:1},center);
      expect(hit?.part).toBe("head");
      for (let i=0;i<4;i++) frame();
      expect(head.quaternion.angleTo(before)).toBeGreaterThan(.1);
      expect(world.bodies.len()).toBe(0);
      for (let i=0;i<24;i++) frame();
      const camera = new THREE.PerspectiveCamera(60,1,.1,100);
      camera.position.z=-8;
      const chestBone = scene.getObjectByName("chest")!;
      const still = chestBone.quaternion.clone();
      rigs.prepareStep(1/60,camera.position,camera);
      rigs.update(1/60);
      expect(chestBone.quaternion.angleTo(still)).toBeLessThan(.001);
      rigs.applyBlast({x:-1,y:1,z:0},4,6);
      for (let i=0;i<4;i++) frame();
      expect(chestBone.quaternion.angleTo(still)).toBeGreaterThan(.1);
      expect(world.bodies.len()).toBe(0);
      rigs.setMovement("a",{...motion,downed:true},1/60);
      frame();
      expect(world.bodies.len()).toBe(15);
      expect(rigs.isPowered("a")).toBe(false);
      rigs.setMovement("a",motion,1/60);
      frame();
      expect(world.bodies.len()).toBe(0);
      rigs.kill("a",{x:1,y:0,z:0});
      expect(world.bodies.len()).toBe(15);
      const chest = rigs.physics.parts("a")![1].body;
      const vx = chest.linvel().x;
      expect(vx).toBeGreaterThan(2);
      rigs.kill("a",{x:1,y:0,z:0});
      expect(chest.linvel().x).toBeCloseTo(vx);
      rigs.revive("a",position,0);
      frame();
      expect(world.bodies.len()).toBe(0);
      expect(world.impulseJoints.len()).toBe(0);
    } finally { rigs.remove("a"); world.free(); }
  });
  it("updates the soldier's body tint without changing skin or losing it after a hit flash", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const rigs = new RagdollSystem(world, new THREE.Scene());
    try {
      rigs.spawn("actor", "player", { position: { x: 0, y: 0, z: 0 }, powered: true });
      const mesh = (name: string) => rigs.meshes("actor")[RAGDOLL_PARTS.findIndex(part => part.name === name)];
      const color = (name: string) => (mesh(name).material as THREE.MeshToonMaterial).color.getHex();
      const skin = color("head");
      rigs.setBodyColor("actor", 0xe15d59);
      expect(color("chest")).toBe(0xe15d59);
      expect(color("head")).toBe(skin);
      rigs.flash("actor");
      rigs.setBodyColor("actor", 0x4aa3df);
      rigs.update(0.13);
      expect(color("chest")).toBe(0x4aa3df);
      expect(color("head")).toBe(skin);
    } finally {
      rigs.remove("actor");
      world.free();
    }
  });

  it("exposes the currently held fallback weapon's muzzle for effects", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const scene = new THREE.Scene();
    const rigs = new RagdollSystem(world, scene);
    try {
      rigs.spawn("actor", "player", { position: { x: 1, y: 0, z: 0 }, powered: true }, 0);
      expect(rigs.weaponMuzzleSocket("actor", 0)?.name).toBe("socket_muzzle");
      expect(rigs.weaponMuzzleSocket("actor", 1)).toBeUndefined();
      rigs.setHeldWeapon("actor", 2);
      expect(rigs.weaponMuzzleSocket("actor", 0)).toBeUndefined();
      expect(rigs.weaponMuzzleSocket("actor", 2)?.name).toBe("socket_muzzle");
      expect(rigs.weaponMuzzle("actor", 2)).toBeDefined();
    } finally {
      rigs.remove("actor");
      world.free();
    }
  });

  it("renders a lowered sprint rifle and restores muzzle alignment when aiming", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, -0.1, 0));
    const scene = new THREE.Scene();
    const rigs = new RagdollSystem(world, scene);
    rigs.spawn("actor", "player", { position: { x: 0, y: 0, z: 0 }, powered: true }, 0);
    try {
      let step = 0;
      let loweredHandHeight = 0;
      const yaw = 0.4, pitch = 0.2;
      for (const aiming of [false, true]) {
        for (let i = 0; i < 90; i++) {
          rigs.setRootPose("actor", { x: 0, y: 0, z: -step++ * M.sprintSpeed / 60 }, yaw);
          rigs.setMovement("actor", { velocity: { x: 0, y: 0, z: -M.sprintSpeed }, yaw, pitch,
            grounded: true, armed: true, aiming }, 1 / 60);
          rigs.prepareStep(1 / 60);
          world.step();
          rigs.update(1 / 60, 1);
        }
        scene.updateMatrixWorld(true);
        const weapon = rigs.meshes("actor").find(mesh => mesh.children.length > 0)!.children[0];
        const muzzle = weapon.getWorldDirection(new THREE.Vector3()).negate();
        const angle = pitch - (aiming ? 0 : T.sprintWeaponLowerAngle);
        const expected = new THREE.Vector3(Math.sin(yaw) * Math.cos(angle), Math.sin(angle), -Math.cos(yaw) * Math.cos(angle));
        expect(muzzle.angleTo(expected)).toBeLessThan(0.001);
        const handHeight = rigs.physics.animationFrame("actor")!.transforms["hand-right"].position.y;
        if (!aiming) loweredHandHeight = handHeight;
        else expect(handHeight).toBeGreaterThan(loweredHandHeight + 0.1);
      }
    } finally {
      rigs.remove("actor");
      world.free();
    }
  });

  it("exposes ragdoll kind, lifetime and persistence for diagnostics", async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const rigs = new RagdollSystem(world, new THREE.Scene());
    try {
      rigs.spawn("dead-player", "player", { position: { x: 0, y: 0, z: 0 }, remaining: 7 });
      rigs.spawn("practice-target", "target", { position: { x: 2, y: 0, z: 0 }, powered: true });
      expect(rigs.kind("dead-player")).toBe("player");
      expect(rigs.remaining("dead-player")).toBe(7);
      expect(rigs.isPersistent("dead-player")).toBe(false);
      expect(rigs.kind("practice-target")).toBe("target");
      expect(rigs.remaining("practice-target")).toBe(Number.POSITIVE_INFINITY);
      expect(rigs.isPersistent("practice-target")).toBe(true);
    } finally {
      rigs.remove("dead-player");
      rigs.remove("practice-target");
      world.free();
    }
  });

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
    let revision = 0;
    const ragdolls = new RagdollSystem(world, scene, (slot) => {
      const weapon = new THREE.Group();
      weapon.name = `player-weapon-${slot}-${revision}`;
      weapon.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
      return weapon;
    });

    ragdolls.spawn("target", "target", { position: { x: 0, y: 0, z: 0 }, powered: true }, 0);
    const bodyCount = world.bodies.len();

    revision = 1;
    ragdolls.refreshHeldWeapons(2);
    expect(scene.getObjectByName("player-weapon-0-0")).toBeDefined();
    ragdolls.refreshHeldWeapons(0);
    expect(scene.getObjectByName("player-weapon-0-0")).toBeUndefined();
    expect(scene.getObjectByName("player-weapon-0-1")).toBeDefined();
    ragdolls.setHeldWeapon("target", 2);

    expect(world.bodies.len()).toBe(bodyCount);
    expect(ragdolls.meshes("target").some((mesh) =>
      mesh.children.some((child) => child.name === "player-weapon-2-1"))).toBe(true);
    expect(ragdolls.meshes("target").every((mesh) =>
      mesh.children.every((child) => child.name !== "player-weapon-0-1"))).toBe(true);
  });

  it.each(["death", "downed"])("keeps the muzzle aligned while aiming and transfers the interpolated visible pose on %s", async (handoff) => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.1, 30).setTranslation(0, -0.1, 0));
    const scene = new THREE.Scene();
    const rigs = new RagdollSystem(world, scene);
    rigs.spawn("actor", "player", { position: { x: 0, y: 0, z: 0 }, powered: true }, 0);
    const yaw = 0.4, pitch = 0.3;
    for (let i = 0; i < 60; i++) {
      rigs.setRootPose("actor", { x: i / 60, y: 0, z: 0 }, yaw);
      rigs.setMovement("actor", { velocity: { x: 1, y: 0, z: 0 }, yaw, pitch, grounded: true, armed: true, aiming: true }, 1 / 60);
      rigs.prepareStep(1 / 60);
      world.step();
      rigs.update(1 / 60, 0.4);
    }
    const meshes = rigs.meshes("actor");
    const weapon = meshes.find(mesh => mesh.children.length > 0)!.children[0];
    scene.updateMatrixWorld(true);
    const muzzle = weapon.getWorldDirection(new THREE.Vector3()).negate();
    const expected = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    expect(muzzle.angleTo(expected)).toBeLessThan(0.001);
    const visible = meshes.map(mesh => ({ p: mesh.position.clone(), q: mesh.quaternion.clone() }));
    if (handoff === "death") rigs.kill("actor", { x: 0, y: 2, z: 3 });
    else {
      rigs.setMovement("actor", { velocity: { x: 1, y: 0, z: 0 }, yaw, pitch, grounded: true, armed: true, downed: true }, 0);
      rigs.prepareStep(1 / 60);
      expect(rigs.isPowered("actor")).toBe(false);
    }
    rigs.physics.parts("actor")!.forEach((part, i) => {
      const p = part.body.translation(), q = part.body.rotation();
      expect(visible[i].p.distanceTo(new THREE.Vector3(p.x, p.y, p.z))).toBeLessThan(T.acceptance.handoffPosition);
      expect(visible[i].q.angleTo(new THREE.Quaternion(q.x, q.y, q.z, q.w))).toBeLessThan(T.acceptance.handoffAngle);
    });
    rigs.remove("actor");
    expect(scene.children).toHaveLength(0);
    world.free();
  });
});

it("batches live remote bodies, preserves local rendering and bypasses distant throttling on death", async () => {
  await RAPIER.init();
  const scene = new THREE.Scene();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const rigs = new RagdollSystem(world, scene);
  const viewer = { x: 0, y: 0, z: 0 };
  try {
    for (const [i, id] of ["local", "far", "near"].entries()) {
      rigs.spawn(id, "player", { position: { x: i === 1 ? 80 : i, y: 0, z: 0 }, powered: true });
    }
    rigs.prepareStep(1/60, viewer);
    const far = rigs.physics.animationFrame("far"), near = rigs.physics.animationFrame("near");
    world.step();
    rigs.prepareStep(1/60, viewer);
    expect(rigs.physics.animationFrame("far")).toBe(far);
    expect(rigs.physics.animationFrame("near")).not.toBe(near);
    rigs.batchSoldiers("local");
    const groups = scene.children.filter(o => o instanceof THREE.InstancedMesh);
    expect(groups).toHaveLength(RAGDOLL_PARTS.length);
    expect(groups.every(g => g.count === 2)).toBe(true);
    expect((rigs.meshes("local")[0].material as THREE.Material).visible).toBe(true);
    rigs.kill("far");
    expect(rigs.isPowered("far")).toBe(false);
    for (const id of ["far", "near", "local"]) rigs.remove(id);
    expect(scene.children).toHaveLength(0);
  } finally { world.free(); }
});
