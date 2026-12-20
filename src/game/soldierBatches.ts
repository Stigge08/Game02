import * as THREE from "three";

type Batch = THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>;

/** Sources retain their object hierarchy for muzzle sockets, inspection and hit tests. */
export class SoldierBatches {
  private batches = new Map<string, Batch>();
  private transform = new THREE.Matrix4();

  constructor(private readonly scene: THREE.Scene) {}

  begin() {
    for (const batch of this.batches.values()) batch.count = 0;
  }

  add(key: string, source: THREE.Mesh, tint?: THREE.Color) {
    if (Array.isArray(source.material)) return;
    let batch = this.batches.get(key);
    if (!batch) {
      const material = source.material.clone();
      material.visible = true;
      if (tint) (material as THREE.MeshToonMaterial).color.set(0xffffff);
      batch = new THREE.InstancedMesh(source.geometry.clone(), material, 64);
      batch.count = 0;
      batch.frustumCulled = false;
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      batch.raycast = () => {};
      this.scene.add(batch);
      this.batches.set(key, batch);
    }
    const slot = batch.count;
    source.material.visible = slot >= batch.instanceMatrix.count;
    if (source.material.visible) return;
    if (tint) {
      batch.setMatrixAt(slot, this.transform.compose(source.position, source.quaternion, source.scale));
      batch.setColorAt(slot, tint);
    } else batch.setMatrixAt(slot, source.matrixWorld);
    batch.count++;
  }

  finish() {
    for (const [key, batch] of this.batches) {
      if (!batch.count) {
        this.scene.remove(batch);
        batch.geometry.dispose();
        batch.material.dispose();
        batch.dispose();
        this.batches.delete(key);
      } else {
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
      }
    }
  }
}
