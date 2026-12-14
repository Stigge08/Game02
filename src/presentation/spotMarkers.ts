import * as THREE from "three";
import type { BinocularSpot } from "../../shared/binoculars.js";
import { EYE_HEIGHT } from "../../shared/protocol.js";

export class SpotMarkers {
  private readonly markers = new Map<string, { mesh: THREE.Mesh; expiresAt: number }>();
  private readonly geometry = new THREE.OctahedronGeometry(0.14);
  private readonly material = new THREE.MeshBasicMaterial({ color: 0xffb74b });

  constructor(private readonly scene: THREE.Scene) {}

  receive(spot: BinocularSpot, now: number): void {
    if (spot.remainingMs <= 0) return;
    const existing = this.markers.get(spot.targetId);
    const mesh = existing?.mesh ?? new THREE.Mesh(this.geometry, this.material);
    mesh.position.set(spot.position.x, spot.position.y + EYE_HEIGHT, spot.position.z);
    if (!existing) this.scene.add(mesh);
    this.markers.set(spot.targetId, { mesh, expiresAt: now + spot.remainingMs });
  }

  remove(id: string): void {
    const marker = this.markers.get(id);
    if (marker) this.scene.remove(marker.mesh);
    this.markers.delete(id);
  }

  update(now: number): void {
    for (const [id, marker] of this.markers) if (now >= marker.expiresAt) this.remove(id);
  }

  clear(): void {
    for (const id of this.markers.keys()) this.remove(id);
  }
}
