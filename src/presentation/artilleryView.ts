import * as THREE from "three";
import { ARTILLERY } from "../../shared/artillery";
import type { FieldToolView } from "../../shared/fieldTools";

export class ArtilleryView {
  owner?: string;
  yaw = 0;
  pitch: number = ARTILLERY.initialPitch;
  moving = false;
  private dismissed?: { owner: string; moving: boolean };

  observe(devices: ReadonlyMap<string, FieldToolView>, actor: string): void {
    const owner = [...devices].find(([, device]) => device.operator === actor)?.[0];
    if (owner === undefined) {
      this.dismissed = undefined; this.owner = undefined; this.moving = false;
    } else {
      const device = devices.get(owner)!;
      if ((owner !== this.owner || this.moving !== device.moving) &&
        !(this.dismissed?.owner === owner && this.dismissed.moving === device.moving)) this.enter(owner, device);
    }
  }
  enter(owner: string, device: FieldToolView): void {
    this.dismissed = undefined;
    this.owner = owner; this.yaw = device.aimYaw; this.pitch = device.aimPitch; this.moving = device.moving;
  }
  exit(): void {
    this.dismissed = this.owner === undefined ? undefined : { owner: this.owner, moving: this.moving };
    this.owner = undefined; this.moving = false;
  }
  turn(x: number, y: number, sensitivity: number): void {
    this.yaw = Math.atan2(Math.sin(this.yaw + x * sensitivity), Math.cos(this.yaw + x * sensitivity));
    this.pitch = THREE.MathUtils.clamp(this.pitch - y * sensitivity, ARTILLERY.minimumPitch, ARTILLERY.maximumPitch);
  }
  get aiming(): boolean { return this.owner !== undefined && !this.moving; }

  update(camera: THREE.PerspectiveCamera, device: FieldToolView, blockers: readonly THREE.Object3D[]): void {
    const pivot = new THREE.Vector3(device.x, device.y + ARTILLERY.muzzleHeight, device.z);
    const offset = new THREE.Vector3(-Math.sin(device.baseYaw) * ARTILLERY.camera.distance, ARTILLERY.camera.lift,
      Math.cos(device.baseYaw) * ARTILLERY.camera.distance);
    const ray = new THREE.Raycaster(pivot, offset.clone().normalize(), 0, offset.length());
    const hit = ray.intersectObjects([...blockers], true).find(({ object }) => object.visible);
    camera.position.copy(pivot).addScaledVector(offset.normalize(),
      hit ? Math.max(0, hit.distance - ARTILLERY.camera.padding) : Math.hypot(ARTILLERY.camera.distance, ARTILLERY.camera.lift));
    camera.lookAt(pivot);
    camera.fov = ARTILLERY.camera.fov; camera.updateProjectionMatrix(); camera.updateWorldMatrix(true, false);
  }
}
