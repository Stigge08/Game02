import * as THREE from "three";
import { PHYSICS_ASSET_TUNING } from "../../../../shared/physicsAssetTuning.js";

export function createMedicalKitModel(capacity: number): {
  root: THREE.Group;
  body: THREE.Mesh;
  setRemaining: (remaining: number, supplyFraction: number) => void;
  dispose: () => void;
} {
  const root = new THREE.Group();
  const [x, y, z] = PHYSICS_ASSET_TUNING.medicalKit.halfExtents;
  const body = new THREE.Mesh(new THREE.BoxGeometry(x * 2, y * 2, z * 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
  root.add(body);
  const steel = new THREE.MeshStandardMaterial({ color: 0x87939d, metalness: 0.8, roughness: 0.3 });
  const thickness = 0.014;
  for (const axis of [0, 1, 2]) {
    const half = [x, y, z];
    const other = [0, 1, 2].filter((value) => value !== axis);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const size = [thickness, thickness, thickness];
      size[axis] = half[axis] * 2 + thickness;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(...size), steel);
      const position = [0, 0, 0];
      position[other[0]] = a * half[other[0]];
      position[other[1]] = b * half[other[1]];
      rail.position.set(position[0], position[1], position[2]);
      root.add(rail);
    }
  }
  const emptyColor = new THREE.Color(0x454a4e);
  const fullColor = new THREE.Color(0xffffff);
  const red = new THREE.MeshBasicMaterial({ color: 0xd12f31 });
  for (const [width, depth] of [[0.22, 0.055], [0.055, 0.22]]) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(width, 0.005, depth), red);
    mark.position.y = y + 0.003;
    root.add(mark);
  }
  const indicators: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = [];
  for (let index = 0; index < capacity; index += 1) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.01), new THREE.MeshBasicMaterial({ color: 0x7dff8d }));
    light.position.set((index - (capacity - 1) / 2) * 0.075, 0, z + 0.006);
    root.add(light);
    indicators.push(light);
  }
  return {
    root, body,
    setRemaining: (remaining, supplyFraction) => {
      body.material.color.copy(emptyColor).lerp(fullColor, THREE.MathUtils.clamp(supplyFraction, 0, 1));
      indicators.forEach((light, index) => {
        light.material.color.setHex(index < remaining ? 0x7dff8d : 0x39463d);
      });
    },
    dispose: () => {
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      });
    },
  };
}
