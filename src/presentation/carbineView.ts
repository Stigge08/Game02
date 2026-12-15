import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DEFAULT_SOLDIER_COLOR } from "./soldierPalette";
import {
  applyReloadFraming, applyWeaponToonMaterials, buildHeldWeaponTemplate, buildPrimaryGlove, buildSupportGlove,
  FirstPersonArm, WeaponViewClips, WeaponViewLocomotion, weaponSocket as socket,
} from "./weaponViewParts";

type Clip = "aim" | "fire" | "empty" | "reload";
type Frame = {
  visible: boolean;
  aiming: boolean;
  firing: boolean;
  reloadTimer: number;
  reloadDuration: number;
  flash: boolean;
  grounded: boolean;
  crouching: boolean;
  yaw: number;
  velocity: { x: number; z: number };
};

const hip = new THREE.Vector3(0.23, -0.22, -0.58);
const aimed = new THREE.Vector3(0, 0, -0.57);
const reloadOffset = new THREE.Vector3(-0.08, 0.15, -0.095);
const reloadYaw = THREE.MathUtils.degToRad(34);
function buildHeldCarbine(scene: THREE.Group): THREE.Group {
  const held = buildHeldWeaponTemplate(scene, "Third-person Arc Carbine", 0.75);
  const supportGrip = new THREE.Object3D();
  supportGrip.name = "weapon_support_grip";
  supportGrip.position.copy(socket(held, "support_hand").getWorldPosition(new THREE.Vector3()));
  supportGrip.position.add(new THREE.Vector3(-0.04, -0.04, 0.06));
  held.add(supportGrip);
  return held;
}

export class CarbineView {
  readonly root = new THREE.Group();
  readonly muzzle: THREE.Object3D;
  readonly heldWeaponTemplate: THREE.Group;
  private readonly weaponMount = new THREE.Group();
  private readonly clips: WeaponViewClips<Clip>;
  private readonly sight: THREE.Object3D;
  private readonly primaryGrip: THREE.Object3D;
  private readonly supportGrip: THREE.Object3D;
  private readonly magazineGrip: THREE.Object3D;
  private readonly flash: THREE.Mesh;
  private readonly right: FirstPersonArm;
  private readonly left: FirstPersonArm;
  private readonly sightOffset = new THREE.Vector3();
  private readonly readySightOffset = new THREE.Vector3();
  private readonly handPosition = new THREE.Vector3();
  private readonly magazinePosition = new THREE.Vector3();
  private readonly grip = new THREE.Quaternion();
  private readonly inverseRoot = new THREE.Matrix4();
  private readonly inverseRotation = new THREE.Quaternion();
  private readonly magazineRotation = new THREE.Quaternion();
  private readonly locomotion = new WeaponViewLocomotion();
  private impulse?: "fire" | "empty";
  private impulseTime = 0;
  private aimWeight = 0;

  constructor(asset: GLTF, gradientMap: THREE.Texture) {
    this.root.name = "First-person Arc Carbine";
    this.root.visible = false;
    this.weaponMount.add(asset.scene);
    this.root.add(this.weaponMount);
    this.muzzle = socket(asset.scene, "muzzle");
    this.sight = socket(asset.scene, "aim");
    this.primaryGrip = socket(asset.scene, "primary_hand");
    this.supportGrip = socket(asset.scene, "support_hand");
    this.magazineGrip = socket(asset.scene, "magazine_hand");

    applyWeaponToonMaterials(asset.scene, gradientMap);
    this.heldWeaponTemplate = buildHeldCarbine(asset.scene);

    const armMaterial = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap });
    const glove = armMaterial(0x424845);
    const padding = armMaterial(0x282e2b);
    const sleeve = armMaterial(DEFAULT_SOLDIER_COLOR);
    this.right = new FirstPersonArm(new THREE.Vector3(0.18, -0.26, 0.34), padding, sleeve,
      buildPrimaryGlove(glove, padding), new THREE.Vector3(0.052, -0.021, 0.047));
    this.left = new FirstPersonArm(new THREE.Vector3(-0.23, -0.23, 0.06), padding, sleeve,
      buildSupportGlove(glove, padding), new THREE.Vector3(-0.060, -0.038, 0.062),
      new THREE.Vector3(-0.22, -0.21, 0.31));
    this.right.root.name = "primary_arm";
    this.left.root.name = "support_arm";
    this.root.add(this.right.root, this.left.root);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe595 }));
    this.flash.visible = false;
    this.flash.position.z = -0.032;
    this.muzzle.add(this.flash);

    this.clips = new WeaponViewClips(asset, ["aim", "fire", "empty", "reload"]);
    this.weaponMount.worldToLocal(this.sight.getWorldPosition(this.readySightOffset));
  }

  playImpulse(clip: "fire" | "empty"): void {
    this.impulse = clip;
    this.impulseTime = 0;
  }

  update(delta: number, frame: Frame): void {
    this.root.visible = frame.visible;
    if (!frame.visible) {
      this.aimWeight = 0;
      this.impulse = undefined;
      this.locomotion.reset();
      return;
    }

    const reload = frame.reloadTimer > 0 && frame.reloadDuration > 0;
    const aimTarget = frame.aiming && !reload ? 1 : 0;
    this.aimWeight = THREE.MathUtils.lerp(this.aimWeight, aimTarget, Math.min(1, delta * 14));
    if (Math.abs(this.aimWeight - aimTarget) < 0.001) this.aimWeight = aimTarget;
    const reloadProgress = reload ? THREE.MathUtils.clamp(1 - frame.reloadTimer / frame.reloadDuration, 0, 1) : 0;
    let clip: Clip = "aim";
    let progress = this.aimWeight;
    if (reload) {
      this.impulse = undefined;
      clip = "reload";
      progress = reloadProgress;
    } else if (this.impulse) {
      const duration = this.clips.duration(this.impulse);
      clip = this.impulse;
      progress = Math.min(1, this.impulseTime / duration);
      this.impulseTime += delta;
      if (progress === 1) this.impulse = undefined;
    }
    this.clips.sample(clip, progress);

    this.sightOffset.copy(this.readySightOffset);
    if (clip === "aim") this.weaponMount.worldToLocal(this.sight.getWorldPosition(this.sightOffset));
    this.root.position.lerpVectors(hip, aimed, this.aimWeight);
    this.root.position.x -= this.sightOffset.x * this.aimWeight;
    this.root.position.y -= this.sightOffset.y * this.aimWeight;
    this.locomotion.apply(this.root, this.weaponMount, delta, frame, this.aimWeight, clip === "aim" && !frame.aiming && !frame.firing);
    this.weaponMount.position.set(0, 0, 0);
    applyReloadFraming(this.weaponMount, reloadOffset, reloadYaw, reloadProgress, 0.79);

    this.root.updateWorldMatrix(true, false);
    this.inverseRoot.copy(this.root.matrixWorld).invert();
    this.root.getWorldQuaternion(this.inverseRotation).invert();
    this.poseArm(this.right, this.primaryGrip);
    const magazineWeight = Math.min(
      THREE.MathUtils.smoothstep(reloadProgress, 0.10, 0.21),
      1 - THREE.MathUtils.smoothstep(reloadProgress, 0.69, 0.85),
    );
    this.poseArm(this.left, this.supportGrip, magazineWeight);
    this.flash.visible = frame.flash;
  }

  private poseArm(arm: FirstPersonArm, target: THREE.Object3D, magazineWeight = 0): void {
    target.getWorldPosition(this.handPosition).applyMatrix4(this.inverseRoot);
    target.getWorldQuaternion(this.grip).premultiply(this.inverseRotation);
    if (magazineWeight > 0) {
      this.magazineGrip.getWorldPosition(this.magazinePosition).applyMatrix4(this.inverseRoot);
      this.magazineGrip.getWorldQuaternion(this.magazineRotation).premultiply(this.inverseRotation);
      this.handPosition.lerp(this.magazinePosition, magazineWeight);
      this.handPosition.y -= 0.065 * (4 * magazineWeight * (1 - magazineWeight));
      this.grip.slerp(this.magazineRotation, magazineWeight);
    }
    arm.pose(this.handPosition, this.grip, magazineWeight);
  }
}
