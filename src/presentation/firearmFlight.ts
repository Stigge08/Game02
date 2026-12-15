import * as THREE from "three";
import { bulletPosition, FIREARM_BALLISTICS, type BulletLaunch, type BulletVector } from "../../shared/firearmBallistics.js";

type Flight = {
  launch: BulletLaunch;
  mesh: THREE.Mesh;
  offset: THREE.Vector3;
  elapsed: number;
  end?: THREE.Vector3;
  endTime?: number;
  firstFrame: boolean;
  finished: boolean;
};

/** Brief client visuals: the server alone decides when and where a bullet stops. */
export class FirearmFlight {
  private readonly shots = new Map<string, Flight>();
  private readonly forward = new THREE.Vector3();
  private readonly axis = new THREE.Vector3(0, 0, 1);

  constructor(private readonly scene: THREE.Scene, private readonly geometry: THREE.BufferGeometry,
    private readonly material: THREE.Material) {}

  start(id: string, launch: BulletLaunch, muzzle?: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.scale.set(0.022, 0.022, 0.085);
    mesh.position.copy(muzzle ?? launch.origin);
    this.forward.copy(launch.velocity).normalize();
    mesh.quaternion.setFromUnitVectors(this.axis, this.forward);
    this.scene.add(mesh);
    this.shots.set(id, {
      launch, mesh, offset: mesh.position.clone().sub(launch.origin),
      elapsed: -FIREARM_BALLISTICS.maxSweepSeconds, firstFrame: true, finished: false,
    });
  }

  finish(id: string, end: BulletVector, time: number): BulletLaunch | undefined {
    const flight = this.shots.get(id);
    if (!flight) return;
    flight.end = new THREE.Vector3().copy(end);
    flight.endTime = time;
    const forward = this.forward.copy(flight.launch.velocity).normalize();
    if (flight.end.clone().sub(flight.mesh.position).dot(forward) < 0 && flight.elapsed <= 0) flight.finished = true;
    return flight.launch;
  }

  step(delta: number): void {
    for (const [id, flight] of this.shots) {
      if (flight.finished) {
        this.scene.remove(flight.mesh);
        this.shots.delete(id);
        continue;
      }
      const { launch, mesh, offset, endTime, end } = flight;
      if (flight.firstFrame) {
        flight.firstFrame = false;
        continue;
      }
      flight.elapsed += delta;
      if (flight.elapsed <= 0) continue;
      const limit = endTime ?? launch.duration;
      const time = Math.min(flight.elapsed, limit);
      if (time === limit && end) mesh.position.copy(end);
      else mesh.position.copy(bulletPosition(launch, time)).addScaledVector(offset, Math.max(0, 1 - time / Math.min(0.055, limit)));
      mesh.quaternion.setFromUnitVectors(this.axis,
        this.forward.copy(launch.velocity).setY(launch.velocity.y - FIREARM_BALLISTICS.gravity * time).normalize());
      flight.finished = time === limit && (end !== undefined || flight.elapsed > limit + 0.15);
    }
  }

  clear(): void {
    for (const { mesh } of this.shots.values()) this.scene.remove(mesh);
    this.shots.clear();
  }
}
