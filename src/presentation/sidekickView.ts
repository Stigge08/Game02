import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DEFAULT_SOLDIER_COLOR } from "./soldierPalette";
import {
  applyReloadFraming, applyWeaponToonMaterials, buildHeldWeaponTemplate, FirstPersonArm, gloveParts, WeaponViewClips, weaponSocket,
} from "./weaponViewParts";

type Impulse = "fire" | "fire_last" | "empty";
type Clip = Impulse | "aim" | "reload" | "reload_empty";
type Frame = {
  visible: boolean;
  aiming: boolean;
  ammo: number;
  reloadTimer: number;
  reloadDuration: number;
  flash: boolean;
};

const hip = new THREE.Vector3(0.20, -0.22, -0.53);
const aimed = new THREE.Vector3(0, 0, -0.43);
const raisedReload = new THREE.Vector3(0.09, 0.020, -0.58);
const aimYaw = THREE.MathUtils.degToRad(3);
const reloadYaw = THREE.MathUtils.degToRad(24);
const primaryGloveScale = 1.16;
const slideTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.9);

function pistolGlove(glove: THREE.Material, padding: THREE.Material, support: boolean): THREE.Group {
  const { hand, roundedPart, digit } = gloveParts(support ? "support_glove" : "primary_glove", glove);
  const side = support ? -1 : 1;
  roundedPart([side * 0.023, -0.013, 0.025], [0.023, 0.041, 0.029]).name = "palm";
  roundedPart([side * 0.038, -0.009, 0.031], [0.010, 0.033, 0.020], padding);
  if (support) {
    for (const y of [-0.022, -0.007, 0.008, 0.023]) {
      digit([[-0.030, y, 0.014], [-0.025, y, -0.015], [-0.009, y, -0.022], [0.012, y, -0.017]], 0.008);
    }
    digit([[-0.023, 0.028, 0.036], [-0.013, 0.029, 0.054], [0.010, 0.023, 0.062]], 0.010);
    return hand;
  }
  for (const y of [-0.037, -0.019, -0.001]) {
    digit([[side * 0.033, y, 0.012], [side * 0.035, y, -0.022],
      [side * 0.017, y, -0.046], [side * -0.009, y, -0.043]], 0.009);
  }
  digit([[side * 0.032, 0.017, 0.019], [side * 0.037, 0.023, -0.006],
    [side * 0.029, 0.033, -0.038]], 0.009);
  digit([[side * 0.016, 0.006, 0.041], [side * 0.006, 0.025, 0.045],
    [side * -0.014, 0.027, 0.035]], 0.010);
  hand.scale.setScalar(primaryGloveScale);
  const grip = new THREE.Group();
  grip.add(hand);
  return grip;
}

export class SidekickView {
  readonly root = new THREE.Group();
  readonly muzzle: THREE.Object3D;
  readonly heldWeaponTemplate: THREE.Group;
  private readonly clips: WeaponViewClips<Clip>;
  private readonly sight: THREE.Object3D;
  private readonly primaryGrip: THREE.Object3D;
  private readonly supportRest = new THREE.Object3D();
  private readonly magazineGrip: THREE.Object3D;
  private readonly slideGrip: THREE.Object3D;
  private readonly slide: THREE.Object3D;
  private readonly closedSlide: THREE.Vector3;
  private readonly openSlide: THREE.Vector3;
  private readonly flash: THREE.Mesh;
  private readonly right: FirstPersonArm;
  private readonly left: FirstPersonArm;
  private readonly inverseRotation = new THREE.Quaternion();
  private readonly grip = new THREE.Quaternion();
  private readonly transferRotation = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly transferPosition = new THREE.Vector3();
  private readonly readySightOffset = new THREE.Vector3();
  private readonly sightOffset = new THREE.Vector3();
  private aimWeight = 0;
  private impulse?: Impulse;
  private impulseTime = 0;

  constructor(asset: GLTF, gradientMap: THREE.Texture) {
    this.root.name = "First-person Sidekick";
    this.root.visible = false;
    this.root.add(asset.scene);
    this.muzzle = weaponSocket(asset.scene, "muzzle");
    this.sight = weaponSocket(asset.scene, "aim");
    this.primaryGrip = weaponSocket(asset.scene, "primary_hand");
    const supportGrip = weaponSocket(asset.scene, "support_hand");
    this.magazineGrip = weaponSocket(asset.scene, "magazine_hand");
    this.slideGrip = weaponSocket(asset.scene, "slide_hand");
    const slide = asset.scene.getObjectByName("slide");
    if (!slide) throw new Error("Missing Sidekick slide");
    this.slide = slide;
    this.closedSlide = slide.position.clone();

    applyWeaponToonMaterials(asset.scene, gradientMap);
    this.heldWeaponTemplate = buildHeldWeaponTemplate(asset.scene, "Third-person Sidekick", 0.75);
    // Fit against the seated magazine, but keep the rest pose on the frame during reload.
    supportGrip.worldToLocal(this.magazineGrip.getWorldPosition(this.supportRest.position));
    this.supportRest.position.add(new THREE.Vector3(0.010, -0.016, -0.018));
    this.supportRest.rotation.z = Math.PI / 2;
    supportGrip.add(this.supportRest);
    this.root.worldToLocal(this.sight.getWorldPosition(this.readySightOffset));
    this.clips = new WeaponViewClips(asset, ["aim", "fire", "fire_last", "empty", "reload", "reload_empty"]);
    this.clips.sample("fire_last", 1);
    this.openSlide = slide.position.clone();
    this.clips.sample("aim", 0);

    const material = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap });
    const glove = material(0x424845), padding = material(0x282e2b), sleeve = material(DEFAULT_SOLDIER_COLOR);
    this.right = new FirstPersonArm(new THREE.Vector3(0.22, -0.29, 0.29), padding, sleeve,
      pistolGlove(glove, padding, false), new THREE.Vector3(0.039, -0.025, 0.047).multiplyScalar(primaryGloveScale));
    this.left = new FirstPersonArm(new THREE.Vector3(-0.25, -0.29, 0.30), padding, sleeve,
      pistolGlove(glove, padding, true), new THREE.Vector3(-0.041, -0.027, 0.048));
    this.right.root.name = "primary_arm";
    this.left.root.name = "support_arm";
    this.root.add(this.right.root, this.left.root);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe595 }));
    this.flash.position.z = -0.025;
    this.flash.visible = false;
    this.muzzle.add(this.flash);
  }

  playImpulse(clip: Impulse): void {
    this.impulse = clip;
    this.impulseTime = 0;
  }

  update(delta: number, frame: Frame): void {
    this.root.visible = frame.visible;
    if (!frame.visible) {
      this.aimWeight = 0;
      this.impulse = undefined;
      this.flash.visible = false;
      return;
    }

    const reloading = frame.reloadTimer > 0 && frame.reloadDuration > 0;
    const empty = frame.ammo === 0;
    const aimTarget = frame.aiming && !reloading ? 1 : 0;
    this.aimWeight = THREE.MathUtils.lerp(this.aimWeight, aimTarget, Math.min(1, delta * 14));
    if (Math.abs(this.aimWeight - aimTarget) < 0.001) this.aimWeight = aimTarget;
    const reloadProgress = reloading ? THREE.MathUtils.clamp(1 - frame.reloadTimer / frame.reloadDuration, 0, 1) : 0;
    let clip: Clip = "aim";
    let progress = this.aimWeight;
    if (reloading) {
      this.impulse = undefined;
      clip = empty ? "reload_empty" : "reload";
      progress = reloadProgress;
    } else if (this.impulse) {
      clip = this.impulse;
      progress = Math.min(1, this.impulseTime / this.clips.duration(clip));
      this.impulseTime += delta;
      if (progress === 1) this.impulse = undefined;
    }
    this.clips.sample(clip, progress);
    if (clip === "aim") this.slide.position.copy(empty ? this.openSlide : this.closedSlide);

    this.sightOffset.copy(this.readySightOffset);
    if (clip === "aim") this.root.worldToLocal(this.sight.getWorldPosition(this.sightOffset));
    this.root.rotation.y = aimYaw * this.aimWeight;
    this.sightOffset.applyEuler(this.root.rotation);
    this.root.position.lerpVectors(hip, aimed, this.aimWeight);
    this.root.position.x -= this.sightOffset.x * this.aimWeight;
    this.root.position.y -= this.sightOffset.y * this.aimWeight;
    applyReloadFraming(this.root, raisedReload, reloadYaw, reloadProgress, empty ? 0.89 : 0.79);
    this.root.getWorldQuaternion(this.inverseRotation).invert();
    this.readGrip(this.primaryGrip);
    this.right.pose(this.position, this.grip);

    this.readGrip(this.supportRest);
    const magazineWeight = Math.min(
      THREE.MathUtils.smoothstep(reloadProgress, 0.05, 0.16),
      1 - THREE.MathUtils.smoothstep(reloadProgress, empty ? 0.56 : 0.79, empty ? 0.68 : 0.98),
    );
    const slideWeight = clip === "reload_empty" ? Math.min(
      THREE.MathUtils.smoothstep(reloadProgress, 0.59, 0.75),
      1 - THREE.MathUtils.smoothstep(reloadProgress, 0.89, 1),
    ) : 0;
    if (magazineWeight > 0) this.blendGrip(this.magazineGrip, magazineWeight);
    if (slideWeight > 0) this.blendGrip(this.slideGrip, slideWeight, slideTurn);
    this.left.pose(this.position, this.grip);
    this.flash.visible = frame.flash;
  }

  private readGrip(socket: THREE.Object3D): void {
    this.root.worldToLocal(socket.getWorldPosition(this.position));
    socket.getWorldQuaternion(this.grip).premultiply(this.inverseRotation);
  }

  private blendGrip(socket: THREE.Object3D, weight: number, turn?: THREE.Quaternion): void {
    this.root.worldToLocal(socket.getWorldPosition(this.transferPosition));
    socket.getWorldQuaternion(this.transferRotation).premultiply(this.inverseRotation);
    if (turn) this.transferRotation.multiply(turn);
    this.position.lerp(this.transferPosition, weight);
    this.grip.slerp(this.transferRotation, weight);
  }
}
