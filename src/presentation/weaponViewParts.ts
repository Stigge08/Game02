import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { PLAYER_MOVEMENT_TUNING } from "../game/playerMovementTuning";

const up = new THREE.Vector3(0, 1, 0);

export function applyReloadFraming(root: THREE.Object3D, position: THREE.Vector3, yaw: number, progress: number, lowerAt: number): void {
  const weight = Math.min(
    THREE.MathUtils.smoothstep(progress, 0, 0.14),
    1 - THREE.MathUtils.smoothstep(progress, lowerAt, 1),
  );
  root.position.lerp(position, weight);
  root.rotation.y = THREE.MathUtils.lerp(root.rotation.y, yaw, weight);
}

export function weaponSocket(root: THREE.Object3D, name: string): THREE.Object3D {
  const found = root.getObjectByName(`socket_${name}`);
  if (!found) throw new Error(`Missing ${root.name} weapon socket: ${name}`);
  return found;
}

export function applyWeaponToonMaterials(scene: THREE.Group, gradientMap: THREE.Texture): void {
  const toon = new Map<THREE.MeshStandardMaterial, THREE.MeshToonMaterial>();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = object.material;
    if (!(source instanceof THREE.MeshStandardMaterial) || source.map) {
      throw new Error(`Unexpected material on ${scene.name} mesh: ${object.name}`);
    }
    let material = toon.get(source);
    if (!material) {
      material = new THREE.MeshToonMaterial({ color: source.color, gradientMap });
      toon.set(source, material);
    }
    object.material = material;
    object.frustumCulled = false;
  });
  for (const material of toon.keys()) material.dispose();
}

export function buildHeldWeaponTemplate(scene: THREE.Group, name: string, scale: number): THREE.Group {
  const held = new THREE.Group();
  held.name = name;
  const model = scene.clone(true);
  held.add(model);
  model.scale.multiplyScalar(scale);
  model.position.sub(weaponSocket(model, "primary_hand").getWorldPosition(new THREE.Vector3()));
  return held;
}

export class WeaponViewClips<Name extends string> {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<Name, THREE.AnimationAction>();
  private current?: Name;

  constructor(asset: GLTF, names: readonly Name[]) {
    this.mixer = new THREE.AnimationMixer(asset.scene);
    for (const name of names) {
      const clip = THREE.AnimationClip.findByName(asset.animations, name);
      if (!clip || clip.duration <= 0) throw new Error(`Missing ${asset.scene.name} weapon clip: ${name}`);
      this.actions.set(name, this.mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1));
    }
  }

  private action(name: Name): THREE.AnimationAction {
    const action = this.actions.get(name);
    if (!action) throw new Error(`Weapon clip not configured: ${name}`);
    return action;
  }

  duration(name: Name): number {
    return this.action(name).getClip().duration;
  }

  sample(name: Name, progress: number): void {
    const action = this.action(name);
    if (name !== this.current) {
      if (this.current) this.action(this.current).stop();
      action.reset().play();
      action.paused = true;
      this.current = name;
    }
    action.time = action.getClip().duration * progress;
    this.mixer.update(0);
  }
}

export function gloveParts(name: string, glove: THREE.Material) {
  const hand = new THREE.Group();
  hand.name = name;
  const ball = new THREE.SphereGeometry(1, 10, 8);
  const roundedPart = (center: THREE.Vector3Tuple, radius: THREE.Vector3Tuple, material = glove) => {
    const mesh = new THREE.Mesh(ball, material);
    mesh.position.fromArray(center);
    mesh.scale.fromArray(radius);
    hand.add(mesh);
    return mesh;
  };
  const digit = (joints: THREE.Vector3Tuple[], radius: number) => {
    const curve = new THREE.CatmullRomCurve3(joints.map((joint) => new THREE.Vector3(...joint)));
    hand.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, radius, 6), glove));
    return roundedPart(joints[joints.length - 1], [radius, radius, radius]);
  };
  return { hand, roundedPart, digit };
}

export function buildSupportGlove(glove: THREE.Material, padding: THREE.Material, thumbCurl = 0): THREE.Group {
  const { hand, roundedPart, digit } = gloveParts("support_glove", glove);
  roundedPart([-0.036, -0.029, 0.023], [0.045, 0.028, 0.054]);
  roundedPart([-0.038, -0.053, 0.019], [0.035, 0.011, 0.042], padding);
  // The palm goes below the handguard; the fingers and thumb curl up opposite sides.
  for (const [z, tipHeight] of [[0.052, 0.022], [0.030, 0.036], [0.008, 0.041], [-0.014, 0.033]]) {
    digit([[-0.027, -0.030, z], [0.020, -0.016, z], [0.053, -0.014, z],
      [0.064, 0.004, z], [0.063, tipHeight, z - 0.003]], 0.011);
  }
  const thumbTip = digit([[-0.045, -0.030, 0.048], [-0.071, -0.010, 0.022], [-0.069 + thumbCurl * 0.6, 0.014, 0.001],
    [-0.067 + thumbCurl, 0.043, -0.018]], 0.013);
  thumbTip.name = "support_thumb_tip";
  return hand;
}

export function buildPrimaryGlove(glove: THREE.Material, padding: THREE.Material): THREE.Group {
  const { hand, roundedPart, digit } = gloveParts("primary_glove", glove);
  roundedPart([0.039, -0.005, 0.029], [0.016, 0.044, 0.028]).rotation.x = -0.35;
  roundedPart([0.050, -0.003, 0.024], [0.010, 0.035, 0.022], padding).rotation.x = -0.35;
  for (const y of [-0.032, -0.014, 0.004]) {
    const z = -0.37 * y;
    digit([[0.041, y, z + 0.024], [0.034, y, z - 0.009], [0.019, y, z - 0.026],
      [-0.011, y, z - 0.027], [-0.032, y, z - 0.014], [-0.033, y, z + 0.003]], 0.009);
  }
  digit([[0.041, 0.014, 0.031], [0.040, 0.034, 0.003], [0.033, 0.039, -0.030],
    [0.033, 0.042, -0.055]], 0.009);
  digit([[0.034, 0.007, 0.044], [0.013, 0.020, 0.046], [-0.022, 0.023, 0.043],
    [-0.035, 0.021, 0.020]], 0.011);
  return hand;
}

type LocomotionFrame = {
  grounded: boolean;
  crouching: boolean;
  yaw: number;
  velocity: { x: number; z: number };
};

export class WeaponViewLocomotion {
  private idlePhase = 0;
  private stepPhase = 0;
  private strideRight = 0;
  private strideForward = 0;
  private carryWeight = 0;
  private crouchWeight = 0;

  reset(): void {
    this.idlePhase = 0;
    this.stepPhase = 0;
    this.strideRight = 0;
    this.strideForward = 0;
    this.carryWeight = 0;
    this.crouchWeight = 0;
  }

  apply(root: THREE.Object3D, mount: THREE.Object3D, delta: number, { grounded, crouching, yaw, velocity }: LocomotionFrame,
    aimWeight: number, canCarry: boolean, carryScale = 1): void {
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const { walkSpeed, sprintSpeed } = PLAYER_MOVEMENT_TUNING;
    const speed = Math.hypot(velocity.x, velocity.z);
    const carryTarget = canCarry && grounded && !crouching ? THREE.MathUtils.smoothstep(speed, walkSpeed, sprintSpeed) : 0;
    this.carryWeight = THREE.MathUtils.damp(this.carryWeight, carryTarget, carryTarget > this.carryWeight ? 9 : 18, delta);
    this.crouchWeight = THREE.MathUtils.damp(this.crouchWeight, canCarry && crouching ? 1 : 0, 14, delta);
    const pace = grounded ? Math.min(speed, sprintSpeed) / walkSpeed : 0;
    const right = pace > 0 ? (velocity.x * cosYaw + velocity.z * sinYaw) * pace / speed : 0;
    const forward = pace > 0 ? (velocity.x * sinYaw - velocity.z * cosYaw) * pace / speed : 0;
    this.strideRight = THREE.MathUtils.damp(this.strideRight, right, 10, delta);
    this.strideForward = THREE.MathUtils.damp(this.strideForward, forward, 10, delta);
    const stride = Math.hypot(this.strideRight, this.strideForward);
    const cycle = Math.PI * 2;
    this.idlePhase = (this.idlePhase + delta * cycle * 0.28) % cycle;
    this.stepPhase = (this.stepPhase + delta * cycle * stride) % cycle;
    const breath = Math.sin(this.idlePhase) * (1 - Math.min(1, stride));
    const step = Math.sin(this.stepPhase) * stride;
    const lift = Math.sin(this.stepPhase * 2) * stride;
    const hipWeight = 1 - aimWeight;
    root.position.x += hipWeight * (0.008 * step - 0.020 * this.strideRight);
    root.position.y += hipWeight * (0.005 * breath + 0.011 * lift);
    root.position.z += hipWeight * (0.004 * breath + 0.015 * this.strideForward);
    root.rotation.set(
      hipWeight * (0.008 * breath + 0.018 * lift + 0.020 * this.strideForward),
      hipWeight * (0.009 * step + 0.027 * this.strideRight),
      hipWeight * (0.015 * step - 0.045 * this.strideRight),
    );
    const carry = this.carryWeight * hipWeight * carryScale;
    root.position.x -= 0.14 * carry;
    root.position.y -= 0.065 * carry;
    root.position.z += 0.12 * carry + 0.055 * this.crouchWeight * (hipWeight - carry);
    mount.rotation.set(0.06 * carry, 1.05 * carry, -0.22 * carry, "ZYX");
  }
}

export class FirstPersonArm {
  readonly root = new THREE.Group();
  private readonly hand = new THREE.Group();
  private readonly forearm: THREE.Mesh;
  private readonly cuff: THREE.Mesh;
  private readonly wrist = new THREE.Vector3();
  private readonly segment = new THREE.Vector3();

  constructor(private readonly elbow: THREE.Vector3, glove: THREE.Material, sleeve: THREE.Material,
    private readonly gripGlove: THREE.Group, private readonly wristAnchor: THREE.Vector3, shoulder?: THREE.Vector3) {
    this.hand.name = "hand";
    this.hand.add(gripGlove);
    const wristRadius = 0.030;
    this.forearm = new THREE.Mesh(new THREE.CylinderGeometry(wristRadius, 0.057, 1, 8), sleeve);
    this.forearm.name = "forearm";
    this.cuff = new THREE.Mesh(new THREE.CylinderGeometry(wristRadius + 0.005, wristRadius + 0.005, 0.03, 8), glove);
    this.root.add(this.forearm, this.cuff, this.hand);
    if (shoulder) {
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.063, 1, 8), sleeve);
      upperArm.name = "upper_arm";
      this.fitSegment(upperArm, shoulder, elbow);
      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), sleeve);
      elbowJoint.position.copy(elbow);
      this.root.add(upperArm, elbowJoint);
    }
  }

  pose(position: THREE.Vector3, grip: THREE.Quaternion, magazineWeight = 0): void {
    this.hand.position.copy(position);
    this.hand.quaternion.copy(grip);
    this.gripGlove.rotation.x = Math.PI / 2 * magazineWeight;
    this.gripGlove.scale.x = THREE.MathUtils.lerp(1, 0.72, magazineWeight);
    this.gripGlove.position.z = -0.036 * magazineWeight;
    this.wrist.copy(this.wristAnchor).multiply(this.gripGlove.scale)
      .applyQuaternion(this.gripGlove.quaternion).add(this.gripGlove.position)
      .applyQuaternion(grip).add(position);
    this.fitSegment(this.forearm, this.elbow, this.wrist);
    this.cuff.position.copy(this.wrist);
    this.cuff.quaternion.copy(this.forearm.quaternion);
  }

  private fitSegment(mesh: THREE.Mesh, start: THREE.Vector3, end: THREE.Vector3): void {
    this.segment.subVectors(end, start);
    mesh.scale.y = this.segment.length();
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.quaternion.setFromUnitVectors(up, this.segment.normalize());
  }
}
