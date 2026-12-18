import * as THREE from "three";
import { brickQuaternion } from "../../shared/fracture.js";
import type { RuntimeMapEntity } from "../../shared/runtimeMap.js";

type RuntimeStructure = Extract<RuntimeMapEntity, { kind: "structure" }>;

/**
 * Invisible raycast geometry for the inspector. Runtime structural GLB meshes are
 * intentionally hidden behind the shared brick renderer, so the inspector needs
 * a proxy that follows the same authored component transforms.
 */
export function createRuntimeMapStructureInspectionProxy(structure: RuntimeStructure): THREE.Group {
  const root = new THREE.Group();
  root.name = `runtime-map-inspection:${structure.id}`;
  root.userData.runtimeMapInspectionProxy = true;
  root.position.fromArray(structure.transform.position);
  root.rotation.set(...structure.transform.rotation);
  root.scale.fromArray(structure.transform.scale);

  const material = new THREE.MeshBasicMaterial({ visible: false });
  for (const component of structure.components) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...component.size), material);
    mesh.name = `runtime-map-inspection-component:${component.id}`;
    mesh.position.fromArray(component.position);
    const rotation = brickQuaternion(component);
    mesh.quaternion.set(rotation.qx, rotation.qy, rotation.qz, rotation.qw);
    root.add(mesh);
  }
  root.updateMatrixWorld(true);
  return root;
}

/** Removes and releases the private proxy geometry created above. */
export function disposeRuntimeMapStructureInspectionProxy(root: THREE.Group): void {
  const materials = new Set<THREE.Material>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
  });
  for (const material of materials) material.dispose();
  root.removeFromParent();
}
