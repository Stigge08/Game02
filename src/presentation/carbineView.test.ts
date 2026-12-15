import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import carbineAsset from "../../art/equipment/arc-carbine/arc-carbine.glb?url&inline";
import { PLAYER_MOVEMENT_TUNING } from "../game/playerMovementTuning";
import { RagdollAnimationController } from "../game/ragdollAnimation";
import { CarbineView } from "./carbineView";

const ready = {
  visible: true, aiming: false, firing: false, reloadTimer: 0, reloadDuration: 1.35, flash: false,
  grounded: true, crouching: false, yaw: 0, velocity: { x: 0, z: 0 },
};

async function setup() {
  const file = await fetch(carbineAsset);
  const asset = await new GLTFLoader().parseAsync(await file.arrayBuffer(), "");
  const view = new CarbineView(asset, new THREE.Texture());
  const camera = new THREE.PerspectiveCamera(76, 16 / 9, 0.1, 90);
  camera.position.set(1, 2, 3);
  camera.rotation.set(-0.11, 0.67, 0);
  camera.add(view.root);
  camera.updateMatrixWorld();
  const objects = (name: string, parent: THREE.Object3D = view.root) => {
    const object = parent.getObjectByName(name);
    if (!object) throw new Error(`Missing test object: ${name}`);
    return object;
  };
  return { view, camera, objects };
}

describe("Arc Carbine presentation", () => {
  it("fits the same mesh to the third-person grip and keeps the off hand at the handguard", async () => {
    const { view, objects } = await setup();
    const held = view.heldWeaponTemplate;
    const mount = objects("socket_primary_hand", held);
    const support = objects("weapon_support_grip", held).position;
    const receiver = objects("weapon_pose", held).getWorldPosition(new THREE.Vector3());
    expect(mount.getWorldPosition(new THREE.Vector3()).length()).toBeLessThan(0.0001);
    expect(held.getObjectByName("support_arm")).toBeUndefined();
    expect(held.getObjectByName("primary_arm")).toBeUndefined();
    for (const [aiming, pitch, speed, crouching] of [
      [false, 0, 0, false], [true, 0, 0, false], [true, 0.3, 0, false],
      [false, 0, 0, true], [false, 0, PLAYER_MOVEMENT_TUNING.sprintSpeed, false],
    ] as const) {
      const controller = new RagdollAnimationController();
      const yaw = Math.PI / 3;
      const input = {
        velocity: { x: Math.sin(yaw) * speed, y: 0, z: -Math.cos(yaw) * speed },
        grounded: true, armed: true, yaw, aiming, pitch, supportGrip: support, crouching,
      };
      for (let i = 0; i < 30; i++) controller.update(input, 1 / 60);
      let maxGap = 0, maxOffCenter = 0;
      for (let i = 0; i < 60; i++) {
        const { transforms, weaponRotation } = controller.update(input, 1 / 60);
        if (!weaponRotation) throw new Error("Missing third-person weapon rotation");
        const rotation = new THREE.Quaternion().copy(weaponRotation);
        const primary = new THREE.Vector3().copy(transforms["hand-right"].position);
        const expected = support.clone().applyQuaternion(rotation).add(primary);
        maxGap = Math.max(maxGap, expected.distanceTo(new THREE.Vector3().copy(transforms["hand-left"].position)));
        const relative = receiver.clone().applyQuaternion(rotation).add(primary).sub(transforms.chest.position)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        maxOffCenter = Math.max(maxOffCenter, Math.abs(relative.x));
      }
      expect(maxGap, `aim=${aiming} pitch=${pitch} speed=${speed} crouch=${crouching}`).toBeLessThan(0.055);
      expect(maxOffCenter, `receiver offset: aim=${aiming} pitch=${pitch} speed=${speed} crouch=${crouching}`).toBeLessThan(0.13);
    }
  });

  it("keeps the third-person rifle low with a bent elbow until the player aims", async () => {
    const { view, objects } = await setup();
    const held = view.heldWeaponTemplate;
    const supportGrip = objects("weapon_support_grip", held).position;
    const optic = objects("socket_aim", held).getWorldPosition(new THREE.Vector3());
    const controller = new RagdollAnimationController();
    const sidekick = new RagdollAnimationController();
    const settle = (aiming: boolean, pitch: number, carbine = true) => {
      const input = { ...ready, aiming, pitch, armed: true, supportGrip: carbine ? supportGrip : undefined, velocity: { x: 0, y: 0, z: 0 } };
      const rig = carbine ? controller : sidekick;
      for (let i = 0; i < 45; i++) rig.update(input, 1 / 60);
      return rig.update(input, 1 / 60);
    };
    const low = settle(false, 0);
    const lookingUp = settle(false, 0.4);
    const sighted = settle(true, 0);
    const handHeight = (frame: typeof low) => frame.transforms["hand-left"].position.y - frame.transforms.chest.position.y;
    if (!sighted.weaponRotation) throw new Error("Missing third-person weapon rotation");
    const aimedOptic = optic.applyQuaternion(new THREE.Quaternion().copy(sighted.weaponRotation))
      .add(new THREE.Vector3().copy(sighted.transforms["hand-right"].position));
    expect(sighted.transforms.head.position.z - aimedOptic.z).toBeGreaterThan(0.345);
    expect(low.transforms["hand-right"].position.y - low.transforms.chest.position.y).toBeLessThan(0.065);
    expect(low.pose["lower-arm-left"]?.x).toBeGreaterThan(Math.PI / 2 - 0.28);
    expect(low.pose["lower-arm-left"]?.x).toBeLessThan(Math.PI / 2 + 0.28);
    expect(handHeight(lookingUp)).toBeCloseTo(handHeight(low), 2);
    expect(handHeight(sighted) - handHeight(low)).toBeGreaterThan(0.13);
    expect(handHeight(settle(false, 0))).toBeCloseTo(handHeight(low), 2);
    const rightElbow = (frame: typeof low) => frame.pose["lower-arm-right"]!.x;
    expect(Math.abs(rightElbow(low) - rightElbow(settle(false, 0, false)))).toBeLessThan(0.50);
    expect(Math.abs(rightElbow(sighted) - rightElbow(settle(true, 0, false)))).toBeLessThan(0.32);
  });

  it("centers the optic on the camera ray without moving the camera", async () => {
    const { view, camera, objects } = await setup();
    const sight = objects("socket_aim");
    const aimPoint = () => sight.getWorldPosition(new THREE.Vector3()).project(camera);
    const before = camera.matrixWorld.clone();
    view.update(0, ready);
    expect(aimPoint().x).toBeGreaterThan(0.1);
    view.update(0.1, { ...ready, aiming: true, velocity: { x: 5.2, z: 0 } });
    const aimed = aimPoint();
    expect(aimed.x).toBeCloseTo(0, 5);
    expect(aimed.y).toBeCloseTo(0, 5);
    expect(aimed.z).toBeGreaterThan(-1);
    expect(camera.matrixWorld.equals(before)).toBe(true);
    view.update(0.1, ready);
    expect(aimPoint().x).toBeGreaterThan(0.1);
  });

  it("breathes at idle and sways with movement relative to the player's facing", async () => {
    const { view } = await setup();
    const delta = 1 / 60;
    const initialPose = () => {
      view.update(0, { ...ready, visible: false });
      view.update(0, ready);
      return view.root.position.clone();
    };
    const start = initialPose();
    const sample = (vx: number, vz: number, grounded = true) => {
      initialPose();
      for (let i = 0; i < 30; i++) {
        view.update(delta, { ...ready, yaw: Math.PI / 2, velocity: { x: vx, z: vz }, grounded });
      }
      return view.root.position.clone().sub(start);
    };
    const idle = sample(0, 0);
    expect(idle.y).toBeGreaterThan(0.002);
    expect(sample(5.2, 0, false).distanceTo(idle)).toBeLessThan(0.0001);
    expect(sample(0, 5.2).x).toBeLessThan(-0.01);
    expect(sample(0, -5.2).x).toBeGreaterThan(0.01);
    expect(sample(5.2, 0).z).toBeGreaterThan(0.01);
    expect(sample(-5.2, 0).z).toBeLessThan(-0.01);
    for (let i = 0; i < 40; i++) view.update(delta, ready);
    expect(Math.abs(view.root.position.z - start.z)).toBeLessThan(0.005);
  });

  it("pulls the weapon across the chest at sprint pace and gives aim, fire and reload priority", async () => {
    const { view, camera, objects } = await setup();
    const primary = objects("socket_primary_hand");
    const sight = objects("socket_aim");
    const inCamera = (object: THREE.Object3D) => camera.worldToLocal(object.getWorldPosition(new THREE.Vector3()));
    const direction = () => inCamera(view.muzzle).sub(inCamera(primary)).normalize();
    const run = { ...ready, velocity: { x: 0, z: -PLAYER_MOVEMENT_TUNING.sprintSpeed } };
    const advance = (frame: typeof ready, steps = 30) => {
      for (let i = 0; i < steps; i++) view.update(1 / 60, frame);
    };
    advance({ ...ready, velocity: { x: 0, z: -PLAYER_MOVEMENT_TUNING.walkSpeed } });
    const walkingGrip = inCamera(primary);
    expect(Math.abs(direction().x)).toBeLessThan(0.15);
    advance(run, 1);
    expect(Math.abs(direction().x)).toBeLessThan(0.30);
    advance(run);
    const runningGrip = inCamera(primary);
    expect(direction().x).toBeLessThan(-0.7);
    expect(runningGrip.z - walkingGrip.z).toBeGreaterThan(0.06);
    expect(runningGrip.x).toBeLessThan(walkingGrip.x);

    advance({ ...run, firing: true });
    expect(Math.abs(direction().x)).toBeLessThan(0.15);
    advance(run);
    advance({ ...run, reloadTimer: 0.87 });
    expect(direction().x).toBeLessThan(-0.50);
    expect(direction().x).toBeGreaterThan(-0.63);
    const reloadGrip = inCamera(primary);
    const reloadLift = reloadGrip.y - walkingGrip.y;
    expect(reloadLift).toBeGreaterThan(0.10);
    expect(reloadLift).toBeLessThan(0.17);
    expect(reloadGrip.z).toBeGreaterThan(-0.61);
    const magazine = objects("socket_magazine_hand").getWorldPosition(new THREE.Vector3()).project(camera);
    expect(Math.abs(magazine.x)).toBeLessThan(0.9);
    expect(Math.abs(magazine.y)).toBeLessThan(1);
    advance(run);
    advance({ ...run, aiming: true });
    const aimed = sight.getWorldPosition(new THREE.Vector3()).project(camera);
    expect(aimed.x).toBeCloseTo(0, 5);
    expect(aimed.y).toBeCloseTo(0, 5);
    advance(ready);
    expect(Math.abs(direction().x)).toBeLessThan(0.15);
  });

  it("brings a crouched weapon slightly closer without the sprint tilt or disrupting aim", async () => {
    const { view, camera, objects } = await setup();
    const grip = objects("socket_primary_hand");
    const sight = objects("socket_aim");
    const inCamera = (object: THREE.Object3D) => camera.worldToLocal(object.getWorldPosition(new THREE.Vector3()));
    const sample = (frame: typeof ready) => {
      view.update(0, { ...ready, visible: false });
      for (let i = 0; i < 30; i++) view.update(1 / 60, frame);
      return inCamera(grip);
    };
    const standing = sample(ready);
    const crouched = sample({ ...ready, crouching: true });
    expect(crouched.z - standing.z).toBeGreaterThan(0.04);
    expect(crouched.z - standing.z).toBeLessThan(0.08);
    expect(crouched.x).toBeCloseTo(standing.x, 5);
    expect(inCamera(view.muzzle).sub(crouched).normalize().x).toBeCloseTo(0, 5);
    for (let i = 0; i < 30; i++) view.update(1 / 60, { ...ready, crouching: true, aiming: true });
    const aimed = sight.getWorldPosition(new THREE.Vector3()).project(camera);
    expect(aimed.x).toBeCloseTo(0, 5);
    expect(aimed.y).toBeCloseTo(0, 5);
  });

  it("wraps the glove outside both sides of the handguard at hip and full aim", async () => {
    const { view, objects } = await setup();
    const glove = objects("support_glove");
    const grip = objects("socket_support_hand");
    // The solid core of the shipped handguard, measured relative to its socket.
    const core = new THREE.Box3(new THREE.Vector3(-0.047, 0.014, -0.060), new THREE.Vector3(0.047, 0.090, 0.105));
    const vertex = new THREE.Vector3();
    for (const aiming of [false, true]) {
      view.update(0.1, { ...ready, aiming });
      let left = false;
      let right = false;
      glove.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const positions = part.geometry.getAttribute("position");
        for (let i = 0; i < positions.count; i++) {
          grip.worldToLocal(part.localToWorld(vertex.fromBufferAttribute(positions, i)));
          if (core.containsPoint(vertex)) throw new Error("Support glove penetrates the handguard core");
          if (vertex.y > 0.025 && vertex.x < -0.051) left = true;
          if (vertex.y > 0.025 && vertex.x > 0.051) right = true;
        }
      });
      expect(left && right).toBe(true);
    }
  });

  it("wraps the primary glove in front of and around the grip without passing through its core", async () => {
    const { view, objects } = await setup();
    const glove = objects("primary_glove");
    const grip = objects("socket_primary_hand");
    view.update(0, ready);
    const vertex = new THREE.Vector3();
    const contact = new Set<string>();
    glove.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const positions = part.geometry.getAttribute("position");
      for (let i = 0; i < positions.count; i++) {
        grip.worldToLocal(part.localToWorld(vertex.fromBufferAttribute(positions, i)));
        if (vertex.y < -0.035 || vertex.y > 0.016) continue;
        const depth = vertex.z + 0.37 * vertex.y;
        if (Math.abs(vertex.x) < 0.019 && depth > -0.005 && depth < 0.032) {
          throw new Error("Primary glove penetrates the pistol grip core");
        }
        if (depth < -0.017 && Math.abs(vertex.x) < 0.02) contact.add("front");
        if (depth > -0.007 && vertex.x < -0.027) contact.add("left");
        if (depth > -0.007 && vertex.x > 0.027) contact.add("right");
      }
    });
    expect(contact).toEqual(new Set(["front", "left", "right"]));
  });

  it("keeps the support elbow connected with a bend at hip and full aim", async () => {
    const { view, objects } = await setup();
    const arm = objects("support_arm");
    const upper = objects("upper_arm", arm);
    const forearm = objects("forearm", arm);
    for (const aiming of [false, true]) {
      view.update(0.1, { ...ready, aiming });
      const elbow = upper.localToWorld(new THREE.Vector3(0, 0.5, 0));
      const forearmStart = forearm.localToWorld(new THREE.Vector3(0, -0.5, 0));
      const upperDirection = elbow.clone().sub(upper.localToWorld(new THREE.Vector3(0, -0.5, 0)));
      const lowerDirection = forearm.localToWorld(new THREE.Vector3(0, 0.5, 0)).sub(forearmStart);
      expect(elbow.distanceTo(forearmStart)).toBeLessThan(0.0001);
      expect(upperDirection.angleTo(lowerDirection)).toBeGreaterThan(0.10);
      expect(upperDirection.angleTo(lowerDirection)).toBeLessThan(0.85);
    }
  });

  it("tracks the gameplay reload fraction and returns the support hand after interruption", async () => {
    const { view, objects } = await setup();
    const magazine = objects("magazine");
    const arm = objects("support_arm");
    const hand = objects("hand", arm);
    const upper = objects("upper_arm", arm);
    const forearm = objects("forearm", arm);
    const glove = objects("support_glove", hand);
    const supportGrip = objects("socket_support_hand");
    const magazineGrip = objects("socket_magazine_hand");
    const point = (object: THREE.Object3D) => object.getWorldPosition(new THREE.Vector3());
    const gripDirection = (target: THREE.Object3D) => target.worldToLocal(glove.localToWorld(new THREE.Vector3(0, 1, 0)))
      .sub(target.worldToLocal(point(glove))).normalize();
    const seated = magazine.position.y;
    view.update(0, ready);
    const shoulder = upper.localToWorld(new THREE.Vector3(0, -0.5, 0));

    view.update(0, { ...ready, reloadTimer: 0.87 });
    expect(upper.localToWorld(new THREE.Vector3(0, -0.5, 0)).distanceTo(shoulder)).toBeLessThan(0.0001);
    const elbow = upper.localToWorld(new THREE.Vector3(0, 0.5, 0));
    expect(forearm.localToWorld(new THREE.Vector3(0, -0.5, 0)).distanceTo(elbow)).toBeLessThan(0.0001);
    expect(magazine.position.y).toBeLessThan(-0.25);
    expect(point(hand).distanceTo(point(magazineGrip))).toBeLessThan(0.0001);
    expect(gripDirection(magazineGrip).z).toBeCloseTo(1);
    view.update(0, { ...ready, reloadTimer: 0.2 });
    expect(magazine.position.y).toBeCloseTo(seated, 4);
    view.update(0, { ...ready, reloadTimer: 0.87 });
    view.update(0, ready);
    expect(magazine.position.y).toBeCloseTo(seated, 4);
    expect(point(hand).distanceTo(point(supportGrip))).toBeLessThan(0.0001);
    expect(gripDirection(supportGrip).y).toBeCloseTo(1);
  });

  it("plays the shot and empty cues without changing the model after it is hidden", async () => {
    const { view, objects } = await setup();
    const rig = objects("weapon_pose");
    const panel = objects("action_panel");
    view.playImpulse("fire");
    view.update(2 / 60, ready);
    view.update(0, ready);
    expect(rig.position.z).toBeGreaterThan(0.015);
    view.playImpulse("empty");
    view.update(4 / 60, ready);
    view.update(0, ready);
    expect(panel.position.z).toBeGreaterThan(0.04);
    view.update(0, { ...ready, visible: false });
    expect(view.root.visible).toBe(false);
    view.update(0, ready);
    expect(panel.position.length()).toBeCloseTo(0);
    expect(rig.position.length()).toBeCloseTo(0);
  });
});
