import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { DEFAULT_SOLDIER_COLOR } from "./soldierPalette";
import { defaultRifleOptic, isOpticRifle, mountArcOptic, showRifleOptic, type RifleOptic } from "./rifleOptics";
import {
  applyReloadFraming, applyWeaponToonMaterials, buildHeldWeaponTemplate, buildPrimaryGlove, buildSupportGlove,
  FirstPersonArm, WeaponViewLocomotion, weaponSocket,
} from "./weaponViewParts";

type Profile = {
  hip: THREE.Vector3Tuple;
  scale: number;
  carry: number;
  supportDrop: number;
  launcher?: true;
  eyeRelief?: number;
  factoryEyeRelief?: number;
  supportThumbCurl?: number;
  hipAimPitch?: number;
};

const profiles = {
  "assault-rifle": { hip: [0.23, -0.22, -0.59], scale: 0.92, carry: 0.94, supportDrop: 0.027 },
  "short-barrel-rifle": { hip: [0.22, -0.21, -0.56], scale: 0.96, carry: 0.98, supportDrop: 0.027 },
  "submachine-gun": { hip: [0.21, -0.20, -0.52], scale: 1, carry: 1, supportDrop: 0.031 },
  "light-machine-gun": { hip: [0.25, -0.24, -0.60], scale: 0.90, carry: 0.76, supportDrop: 0.030 },
  "bolt-action-rifle": { hip: [0.24, -0.23, -0.61], scale: 0.90, carry: 0.82, supportDrop: 0.025,
    factoryEyeRelief: 0.16, supportThumbCurl: 0.026 },
  "designated-marksman-rifle": { hip: [0.23, -0.23, -0.59], scale: 0.92, carry: 0.87, supportDrop: 0.025 },
  "grenade-launcher": { hip: [0.24, -0.23, -0.57], scale: 0.93, carry: 0.85, supportDrop: 0.018, launcher: true,
    hipAimPitch: THREE.MathUtils.degToRad(8) },
  "rocket-launcher": { hip: [0.26, -0.25, -0.62], scale: 0.88, carry: 0.70, supportDrop: 0.040, launcher: true, eyeRelief: 0.25 },
} satisfies Record<string, Profile>;

export type AuthoredWeaponSlug = keyof typeof profiles;
export type AuthoredWeaponFrame = {
  visible: boolean;
  aiming: boolean;
  firing: boolean;
  ammo: number;
  reloadTimer: number;
  reloadDuration: number;
  flash: boolean;
  grounded: boolean;
  crouching: boolean;
  yaw: number;
  velocity: { x: number; z: number };
};
type Impulse = "fire" | "fire_last" | "empty";
type Reload = "reload" | "reload_empty";
type Clip = "ready" | "aim" | "recoil" | "cycle" | Reload;

const reloadOffset = new THREE.Vector3(-0.035, 0.10, -0.045);
const reloadYaw = THREE.MathUtils.degToRad(16);
const supportPalm = new THREE.Vector3(-0.038, -0.027, 0.050);
// Match the Blender reload clip's pickup, insertion and return keyframes.
const launcherReload = { reach: 8 / 57, pickup: 19 / 57, inserted: 44 / 57, rest: 55 / 57 };

function contactWeight(progress: number, reach: number, grip: number, release: number, rest: number): number {
  return Math.min(THREE.MathUtils.smoothstep(progress, reach, grip), 1 - THREE.MathUtils.smoothstep(progress, release, rest));
}

class AuthoredWeaponClips {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<Clip, THREE.AnimationAction>();

  constructor(asset: GLTF) {
    this.mixer = new THREE.AnimationMixer(asset.scene);
    for (const name of ["ready", "aim", "recoil", "reload", "reload_empty", "cycle"] as const) {
      const clip = THREE.AnimationClip.findByName(asset.animations, name);
      if (!clip || clip.duration <= 0) {
        if (name === "cycle" || name === "reload_empty") continue;
        throw new Error(`Missing ${asset.scene.name} weapon clip: ${name}`);
      }
      // Recoil and bolt motion layer over the aimed/ready pose, not the bind pose.
      const animated = name === "recoil" || name === "cycle" ? THREE.AnimationUtils.makeClipAdditive(clip.clone()) : clip;
      const action = this.mixer.clipAction(animated).setLoop(THREE.LoopOnce, 1).play();
      action.paused = true;
      this.actions.set(name, action);
    }
  }

  duration(name: Clip): number {
    return this.actions.get(name)?.getClip().duration ?? 0;
  }

  sample(aim: number, readyTime: number, reload?: Reload, progress = 0, recoil = 1, cycle = 1): void {
    for (const [name, action] of this.actions) {
      let weight = 0, fraction = 0;
      if (reload) {
        if (name === reload) {
          weight = 1;
          fraction = progress;
        }
      } else if (name === "ready") {
        weight = 1 - aim;
        fraction = readyTime / action.getClip().duration;
      } else if (name === "aim") {
        weight = aim;
        fraction = aim;
      } else if (name === "recoil" || name === "cycle") {
        fraction = name === "recoil" ? recoil : cycle;
        weight = fraction < 1 ? 1 : 0;
      }
      action.setEffectiveWeight(weight);
      action.time = fraction * action.getClip().duration;
    }
    this.mixer.update(0);
  }
}

export class AuthoredWeaponView {
  readonly root = new THREE.Group();
  readonly muzzle: THREE.Object3D;
  readonly heldWeaponTemplate: THREE.Group;
  private readonly mount = new THREE.Group();
  private readonly locomotion = new WeaponViewLocomotion();
  private readonly clips: AuthoredWeaponClips;
  private readonly hip: THREE.Vector3;
  private readonly factoryAimed: THREE.Vector3;
  private readonly arcAimed?: THREE.Vector3;
  private aimed: THREE.Vector3;
  private readonly profile: Profile;
  private readonly primaryGrip: THREE.Object3D;
  private readonly supportGrip: THREE.Object3D;
  private readonly reloadGrip: THREE.Object3D;
  private readonly reloadRound?: THREE.Object3D;
  private readonly actionGrip?: THREE.Object3D;
  private readonly flash: THREE.Mesh;
  private readonly right: FirstPersonArm;
  private readonly left: FirstPersonArm;
  private readonly inverseRoot = new THREE.Matrix4();
  private readonly inverseRotation = new THREE.Quaternion();
  private readonly handPosition = new THREE.Vector3();
  private readonly transferPosition = new THREE.Vector3();
  private readonly handRotation = new THREE.Quaternion();
  private readonly transferRotation = new THREE.Quaternion();
  private aimWeight = 0;
  private readyTime = 0;
  private impulse?: Impulse;
  private impulseTime = 0;
  private reload?: Reload;

  constructor(asset: GLTF, gradientMap: THREE.Texture, slug: AuthoredWeaponSlug, arcOptic?: THREE.Group, sharedRound?: THREE.Object3D) {
    this.profile = profiles[slug];
    this.root.name = `First-person ${slug}`;
    this.root.visible = false;
    this.hip = new THREE.Vector3(...this.profile.hip);
    this.mount.scale.setScalar(this.profile.scale);
    this.mount.add(asset.scene);
    this.root.add(this.mount);

    this.muzzle = weaponSocket(asset.scene, "muzzle");
    const sight = weaponSocket(asset.scene, "aim");
    this.primaryGrip = weaponSocket(asset.scene, "primary_hand");
    this.supportGrip = weaponSocket(asset.scene, "support_hand");
    this.reloadGrip = weaponSocket(asset.scene, this.profile.launcher ? "reload_hand" : "magazine_hand");
    this.actionGrip = asset.scene.getObjectByName("socket_action_hand");
    applyWeaponToonMaterials(asset.scene, gradientMap);
    const arcSight = arcOptic && mountArcOptic(asset.scene, arcOptic);
    const defaultOptic = isOpticRifle(slug) ? defaultRifleOptic(slug) : "arc-optic";
    showRifleOptic(asset.scene, defaultOptic);
    if (slug === "rocket-launcher") {
      this.reloadRound = asset.scene.getObjectByName("rocket_round");
      if (!this.reloadRound) throw new Error("Missing authored rocket round");
    } else if (slug === "grenade-launcher" && sharedRound) {
      const carrier = asset.scene.getObjectByName("rocket_reload_carrier");
      if (!carrier) throw new Error("Missing authored launcher reload carrier");
      this.reloadRound = sharedRound.clone(true);
      this.reloadRound.scale.multiplyScalar(1 / this.profile.scale);
      carrier.add(this.reloadRound);
    }
    if (this.reloadRound) this.reloadRound.visible = false;

    const heldScale = 0.75;
    this.heldWeaponTemplate = buildHeldWeaponTemplate(asset.scene, `Third-person ${slug}`, heldScale);
    const marker = new THREE.Object3D();
    marker.name = "weapon_support_grip";
    marker.position.copy(weaponSocket(this.heldWeaponTemplate, "support_hand").getWorldPosition(new THREE.Vector3()));
    marker.position.addScaledVector(supportPalm, heldScale);
    marker.position.y -= this.profile.supportDrop * heldScale;
    this.heldWeaponTemplate.add(marker);

    const material = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap });
    const glove = material(0x424845), padding = material(0x282e2b), sleeve = material(DEFAULT_SOLDIER_COLOR);
    this.right = new FirstPersonArm(new THREE.Vector3(0.18, -0.26, 0.34), padding, sleeve,
      buildPrimaryGlove(glove, padding), new THREE.Vector3(0.052, -0.021, 0.047));
    const supportGlove = buildSupportGlove(glove, padding, this.profile.supportThumbCurl);
    supportGlove.position.y -= this.profile.supportDrop * this.profile.scale;
    const supportFit = new THREE.Group();
    supportFit.add(supportGlove);
    this.left = new FirstPersonArm(new THREE.Vector3(-0.23, -0.23, 0.06), padding, sleeve, supportFit,
      new THREE.Vector3(-0.060, -0.038 + supportGlove.position.y, 0.062), new THREE.Vector3(-0.22, -0.21, 0.31));
    this.right.root.name = "primary_arm";
    this.left.root.name = "support_arm";
    this.root.add(this.right.root, this.left.root);
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe595 }));
    this.flash.name = "muzzle_flash";
    this.flash.visible = false;
    this.flash.position.z = -0.032;
    this.muzzle.add(this.flash);

    this.clips = new AuthoredWeaponClips(asset);
    this.clips.sample(1, 0);
    const align = (socket: THREE.Object3D, eyeRelief = this.profile.eyeRelief) => {
      const offset = this.root.worldToLocal(socket.getWorldPosition(new THREE.Vector3()));
      const depth = eyeRelief === undefined ? this.hip.z + 0.025 : -offset.z - eyeRelief;
      return new THREE.Vector3(-offset.x, -offset.y, depth);
    };
    this.factoryAimed = this.profile.hipAimPitch === undefined ? align(sight, this.profile.factoryEyeRelief) : this.hip;
    this.arcAimed = arcSight && align(arcSight);
    this.aimed = defaultOptic === "arc-optic" ? this.arcAimed ?? this.factoryAimed : this.factoryAimed;
    this.clips.sample(0, 0);
  }

  setOptic(optic: RifleOptic): void {
    showRifleOptic(this.mount, optic);
    this.aimed = optic === "arc-optic" ? this.arcAimed ?? this.factoryAimed : this.factoryAimed;
  }

  get sightRaised(): boolean {
    return this.aimWeight >= 0.9;
  }

  playImpulse(impulse: Impulse): void {
    this.impulse = impulse;
    this.impulseTime = 0;
  }

  cloneProjectile(): THREE.Object3D | undefined {
    const round = this.reloadRound?.clone(true);
    if (round) {
      round.visible = true;
      round.scale.multiplyScalar(this.profile.scale);
    }
    return round;
  }

  update(delta: number, frame: AuthoredWeaponFrame): void {
    this.root.visible = frame.visible;
    this.flash.visible = frame.visible && frame.flash;
    if (!frame.visible) {
      this.aimWeight = 0;
      this.readyTime = 0;
      this.impulse = undefined;
      this.reload = undefined;
      this.locomotion.reset();
      return;
    }

    const reloading = frame.reloadTimer > 0 && frame.reloadDuration > 0;
    const aimTarget = frame.aiming && !reloading ? 1 : 0;
    this.aimWeight = THREE.MathUtils.lerp(this.aimWeight, aimTarget, Math.min(1, delta * 14));
    if (Math.abs(this.aimWeight - aimTarget) < 0.001) this.aimWeight = aimTarget;
    const progress = reloading ? THREE.MathUtils.clamp(1 - frame.reloadTimer / frame.reloadDuration, 0, 1) : 0;
    let recoil = 1, cycle = 1, dryFire = 0;
    if (reloading) {
      this.reload ??= frame.ammo === 0 && this.clips.duration("reload_empty") > 0 ? "reload_empty" : "reload";
      this.impulse = undefined;
    } else {
      this.reload = undefined;
      if (this.impulse === "empty") {
        const click = this.impulseTime / 0.13;
        if (click >= 1) this.impulse = undefined;
        else dryFire = Math.sin(Math.PI * click);
      } else if (this.impulse) {
        const recoilDuration = this.clips.duration("recoil") * 0.55;
        const cycleDuration = this.clips.duration("cycle") * 0.45;
        recoil = Math.min(1, this.impulseTime / recoilDuration);
        if (recoil === 1 && cycleDuration > 0) cycle = Math.min(1, (this.impulseTime - recoilDuration) / cycleDuration);
        if (recoil === 1 && cycle === 1) this.impulse = undefined;
      }
    }
    this.impulseTime += delta;
    this.readyTime = (this.readyTime + delta) % this.clips.duration("ready");
    this.clips.sample(this.aimWeight, this.readyTime, this.reload, progress, recoil, cycle);
    if (this.reloadRound) this.reloadRound.visible = progress >= launcherReload.pickup && progress < launcherReload.inserted;

    this.root.position.lerpVectors(this.hip, this.aimed, this.aimWeight);
    this.locomotion.apply(this.root, this.mount, delta, frame, this.aimWeight,
      !reloading && !this.impulse && !frame.aiming && !frame.firing, this.profile.carry);
    this.mount.position.set(0, 0, 0.003 * dryFire);
    this.mount.rotation.x += (this.profile.hipAimPitch ?? 0) * this.aimWeight - 0.012 * dryFire;
    applyReloadFraming(this.mount, reloadOffset, reloadYaw, progress, 0.75);

    this.root.updateWorldMatrix(true, false);
    this.inverseRoot.copy(this.root.matrixWorld).invert();
    this.root.getWorldQuaternion(this.inverseRotation).invert();
    const actionWeight = this.reload === "reload_empty" ? contactWeight(progress, 0.60, 0.71, 0.85, 0.96)
      : contactWeight(cycle, 0, 0.19, 0.68, 0.98);
    this.poseArm(this.right, this.primaryGrip, this.actionGrip, actionWeight, 0.045);
    const supportWeight = !reloading ? 0 : this.profile.launcher
      ? contactWeight(progress, launcherReload.reach, launcherReload.pickup, launcherReload.inserted, launcherReload.rest)
      : this.reload === "reload_empty" ? contactWeight(progress, 0.06, 0.20, 0.57, 0.68)
        : contactWeight(progress, 0.08, 0.24, 0.77, 0.94);
    this.poseArm(this.left, this.supportGrip, this.reloadGrip, supportWeight, -0.055, !this.profile.launcher);
  }

  private poseArm(arm: FirstPersonArm, grip: THREE.Object3D, transfer: THREE.Object3D | undefined,
    weight: number, arc: number, rotateGlove = false): void {
    grip.getWorldPosition(this.handPosition).applyMatrix4(this.inverseRoot);
    grip.getWorldQuaternion(this.handRotation).premultiply(this.inverseRotation);
    if (transfer && weight > 0) {
      transfer.getWorldPosition(this.transferPosition).applyMatrix4(this.inverseRoot);
      transfer.getWorldQuaternion(this.transferRotation).premultiply(this.inverseRotation);
      this.handPosition.lerp(this.transferPosition, weight);
      this.handPosition.y += arc * (4 * weight * (1 - weight));
      this.handRotation.slerp(this.transferRotation, weight);
    }
    arm.pose(this.handPosition, this.handRotation, rotateGlove ? weight : 0);
  }
}
