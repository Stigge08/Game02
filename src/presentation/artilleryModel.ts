import * as THREE from "three";
import { ARTILLERY } from "../../shared/artillery";
import { FIELD_TOOLS } from "../../shared/fieldTools";
import { MountedFieldAsset } from "./mountedFieldAsset";

export function createArtilleryModel(preview = false) {
  const root = new THREE.Group(), traverse = new THREE.Group(), elevation = new THREE.Group(), recoil = new THREE.Group();
  traverse.name = "artillery-traverse"; elevation.name = "artillery-elevation"; recoil.name = "artillery-recoil";
  const paint = (color: number, metalness = 0.25) => new THREE.MeshStandardMaterial({
    color, metalness, roughness: 0.55, transparent: preview, opacity: preview ? 0.4 : 1, depthWrite: !preview,
  });
  const armor = paint(0x646f48), dark = paint(0x222a30), steel = paint(0x7a8590, 0.4), trim = paint(0xecc66d);
  const box = (parent: THREE.Object3D, size: [number, number, number], pos: [number, number, number], material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material); mesh.position.set(...pos); parent.add(mesh); return mesh;
  };
  for (const x of [-0.29, 0.29]) {
    box(root, [0.2, 0.12, 0.8], [x, 0.06, 0], dark);
    box(root, [0.12, 0.36, 0.25], [x * 0.7, 0.26, 0], armor).rotation.z = -Math.sign(x) * 0.25;
    box(root, [0.12, 0.025, 0.15], [x, 0.13, -0.25], trim);
  }
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.27, 0.25, 10), armor);
  pedestal.position.y = 0.42; root.add(pedestal, traverse);
  traverse.position.y = ARTILLERY.muzzleHeight;
  for (const x of [-0.27, 0.27]) box(traverse, [0.09, 0.29, 0.28], [x, -0.1, 0], steel);
  traverse.add(elevation); elevation.add(recoil);
  elevation.rotation.x = ARTILLERY.initialPitch;
  box(recoil, [0.44, 0.27, 0.4], [0, 0, 0.06], armor);
  box(recoil, [0.34, 0.035, 0.22], [0, 0.16, 0.06], trim);
  const barrel = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.085, -ARTILLERY.barrelLength),
    new THREE.Vector2(0.12, -ARTILLERY.barrelLength),
    new THREE.Vector2(0.12, -0.12), new THREE.Vector2(0.085, -0.12),
    new THREE.Vector2(0.085, -ARTILLERY.barrelLength),
  ], 12), steel);
  barrel.rotation.x = Math.PI / 2; recoil.add(barrel);
  box(traverse, [0.18, 0.29, 0.28], [-0.39, -0.15, 0.1], dark);
  const lights = Array.from({ length: FIELD_TOOLS.artillery.rounds }, (_, index) =>
    box(traverse, [0.03, 0.045, 0.055], [-0.49, -0.06 - index * 0.07, 0.1], paint(0xecc66d)));
  const authored = new MountedFieldAsset("compact-artillery", { root, traverse, elevation, recoil }, "artillery", preview, () => {
    root.traverse((node) => {
      if (node instanceof THREE.Mesh && !Array.isArray(node.material)) node.material.visible = false;
    });
  });
  if (!preview) authored.load();
  return { root, traverse, elevation, recoil, lights, authored };
}

export function disposeArtilleryModel(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
  });
  materials.forEach((material) => material.dispose());
}
