import * as THREE from "three";
import { SHOT_RANGE } from "../../shared/protocol.js";
import { isVisibleObject } from "../game/pickupTarget.js";
import { PLAYER_VIEW_TUNING as T } from "./playerViewTuning.js";

export type PlayerViewMode = "first-person" | "third-person";

export function muzzleTracerStart(origin: THREE.Vector3, end: THREE.Vector3, muzzle: THREE.Vector3): THREE.Vector3 {
  const ray = new THREE.Vector3().subVectors(end, origin);
  const length = ray.length();
  if (length < 1e-6) return origin;
  const forwardOffset = muzzle.clone().sub(origin).dot(ray) / length;
  if (forwardOffset <= 0) return origin;
  // Keep the visual muzzle behind a nearby hit surface even if the viewmodel clips into it.
  return origin.clone().lerp(muzzle, Math.min(1, length * 0.75 / forwardOffset));
}

export class PlayerView {
  mode: PlayerViewMode = "first-person";
  readonly eye = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly interaction = new THREE.PerspectiveCamera();
  private boomLength?: number;
  private readonly previousFeet = new THREE.Vector3();
  private hasPreviousFeet = false;

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  setMode(mode: PlayerViewMode): void {
    this.mode = mode;
    this.boomLength = undefined;
  }

  capturePosition(feet: THREE.Vector3): void {
    this.previousFeet.copy(feet);
    this.hasPreviousFeet = true;
  }

  update(
    feet: THREE.Vector3, yaw: number, pitch: number, height: number, aiming: boolean,
    delta: number, blockers: readonly THREE.Object3D[], bob = 0, observationFov?: number, alpha = 1,
  ): void {
    this.eye.copy(feet);
    if (this.hasPreviousFeet) this.eye.lerpVectors(this.previousFeet, feet, THREE.MathUtils.clamp(alpha, 0, 1));
    this.eye.y += height + (this.mode === "first-person" ? bob : 0);
    this.camera.rotation.set(pitch, -yaw, 0, "YXZ");
    this.camera.position.copy(this.eye);
    if (this.mode === "third-person" && observationFov === undefined) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const offset = forward.multiplyScalar(-T.distance)
        .add(new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(T.shoulder));
      offset.y += T.lift;
      const distance = offset.length();
      const direction = offset.normalize();
      this.ray.set(this.eye, direction);
      this.ray.far = distance + T.collisionPadding;
      const hit = this.firstHit(blockers);
      const limit = hit ? Math.max(0, Math.min(distance, hit.distance - T.collisionPadding)) : distance;
      this.boomLength = this.boomLength === undefined ? limit
        : Math.min(limit, this.boomLength + (limit - this.boomLength) * (1 - Math.exp(-delta * T.returnRate)));
      this.camera.position.addScaledVector(direction, this.boomLength);
    }
    this.camera.fov += ((observationFov ?? (aiming ? T.aimFov : T.normalFov)) - this.camera.fov) * Math.min(1, delta * T.fovBlendRate);
    this.camera.updateProjectionMatrix();
    this.camera.updateWorldMatrix(true, false);
  }

  aimDirection(eye: THREE.Vector3, objects: readonly THREE.Object3D[]): THREE.Vector3 {
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    if (this.mode === "first-person") return direction;
    this.ray.set(this.camera.position, direction);
    this.ray.far = SHOT_RANGE;
    const hit = this.firstHit(objects);
    const point = hit?.point ?? this.camera.position.clone().addScaledVector(direction, SHOT_RANGE);
    return point.clone().sub(eye).normalize();
  }

  interactionCamera(eye: THREE.Vector3, objects: readonly THREE.Object3D[]): THREE.PerspectiveCamera {
    if (this.mode === "first-person") return this.camera;
    this.interaction.position.copy(eye);
    this.interaction.lookAt(eye.clone().add(this.aimDirection(eye, objects)));
    this.interaction.updateWorldMatrix(true, false);
    return this.interaction;
  }

  get bodyVisible(): boolean {
    return this.mode === "third-person" && this.camera.position.distanceTo(this.eye) > T.hideBodyDistance;
  }

  private firstHit(objects: readonly THREE.Object3D[]): THREE.Intersection | undefined {
    for (const object of objects) object.updateWorldMatrix(true, false);
    return this.ray.intersectObjects([...objects], false).find(({ object }) => isVisibleObject(object));
  }
}
