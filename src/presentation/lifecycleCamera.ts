import * as THREE from "three";
import { isVisibleObject } from "../game/pickupTarget.js";
import { PLAYER_VIEW_TUNING as T } from "./playerViewTuning.js";

const TRANSFER_SECONDS = 0.4;
const ORBIT_RATE = THREE.MathUtils.degToRad(12);
type Point = { x: number; y: number; z: number };

export class LifecycleCamera {
  active = false;
  private attacker?: string;
  private playerSelected = false;
  private autoOrbit = true;
  private yaw = 0;
  private pitch = 0.28;
  private elapsed = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly start = new THREE.Vector3();
  private readonly startRotation = new THREE.Quaternion();
  private readonly rotation = new THREE.Quaternion();
  private readonly lookMatrix = new THREE.Matrix4();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  begin(yaw: number, attacker?: string): void {
    if (!this.active) {
      this.active = true;
      this.yaw = yaw;
      this.pitch = 0.28;
      this.autoOrbit = true;
      this.playerSelected = false;
      this.transfer();
    }
    if (attacker && !this.attacker && !this.playerSelected) {
      this.attacker = attacker;
      this.transfer();
    }
  }

  end(): void {
    this.active = false;
    this.attacker = undefined;
  }

  returnToPlayer(): void {
    if (!this.active) return;
    this.playerSelected = true;
    if (!this.attacker) return;
    this.attacker = undefined;
    this.transfer();
  }

  turn(x: number, y: number, sensitivity: number): void {
    if (!this.active || (x === 0 && y === 0)) return;
    this.autoOrbit = false;
    this.yaw += x * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch + y * sensitivity, -0.2, 1.15);
  }

  update(delta: number, victim: Point, actorPosition: (id: string) => Point | undefined,
    blockers: readonly THREE.Object3D[]): void {
    if (!this.active) return;
    const attacker = this.attacker ? actorPosition(this.attacker) : undefined;
    if (this.attacker && !attacker) this.returnToPlayer();
    const point = attacker ?? victim;
    const focus = new THREE.Vector3(point.x, point.y + (attacker ? 1.1 : 0.6), point.z);
    if (this.autoOrbit) this.yaw += ORBIT_RATE * delta;
    const horizontal = T.distance * Math.cos(this.pitch);
    const goal = focus.clone().add(new THREE.Vector3(
      -Math.sin(this.yaw) * horizontal, T.distance * Math.sin(this.pitch), Math.cos(this.yaw) * horizontal,
    ));
    this.clip(focus, goal, blockers);
    this.elapsed = Math.min(TRANSFER_SECONDS, this.elapsed + delta);
    const t = this.elapsed / TRANSFER_SECONDS;
    const blend = t * t * (3 - 2 * t);
    const position = this.start.clone().lerp(goal, blend);
    if (t < 1) this.clip(this.camera.position, position, blockers);
    this.camera.position.copy(position);
    this.lookMatrix.lookAt(goal, focus, this.up);
    this.rotation.setFromRotationMatrix(this.lookMatrix);
    this.camera.quaternion.slerpQuaternions(this.startRotation, this.rotation, blend);
    this.camera.fov += (T.normalFov - this.camera.fov) * Math.min(1, delta * T.fovBlendRate);
    this.camera.updateProjectionMatrix();
    this.camera.updateWorldMatrix(true, false);
  }

  private transfer(): void {
    this.start.copy(this.camera.position);
    this.startRotation.copy(this.camera.quaternion);
    this.elapsed = 0;
  }

  private clip(origin: THREE.Vector3, destination: THREE.Vector3, blockers: readonly THREE.Object3D[]): void {
    const direction = destination.clone().sub(origin);
    const distance = direction.length();
    if (distance < 1e-6) return;
    direction.divideScalar(distance);
    this.ray.set(origin, direction);
    this.ray.far = distance + T.collisionPadding;
    for (const object of blockers) object.updateWorldMatrix(true, false);
    const hit = this.ray.intersectObjects([...blockers], false).find(({ object }) => isVisibleObject(object));
    if (hit) destination.copy(origin).addScaledVector(direction, Math.max(0, hit.distance - T.collisionPadding));
  }
}
