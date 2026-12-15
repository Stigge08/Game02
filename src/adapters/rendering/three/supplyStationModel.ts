import * as THREE from "three";
import { AMMO_CRATE, SUPPLY_STATION_SIZE } from "../../../../shared/ammoCrate.js";
import { PHYSICS_ASSET_TUNING } from "../../../../shared/physicsAssetTuning.js";
import { createSupplyPackModel } from "./supplyPackModel.js";
import { FieldAsset, hideFieldSurface } from "../../../presentation/fieldAssets.js";

export function createSupplyStationDetails(surface: THREE.Mesh): THREE.Group {
  const root = new THREE.Group();
  const [width, height, depth] = SUPPLY_STATION_SIZE;
  const steel = new THREE.MeshStandardMaterial({ color: 0x303a3e, roughness: 0.65, metalness: 0.4 });
  const amber = new THREE.MeshBasicMaterial({ color: 0xffc247 });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    root.add(mesh);
  };
  for (const face of [-1, 1]) {
    const surface = face * depth / 2;
    box(width - 0.12, height - 0.20, 0.018, 0, -0.018, surface + face * 0.008, steel);
    for (const x of [-0.31, 0.31]) box(0.023, 0.34, 0.022, x, 0.02, surface + face * 0.028, amber);
    for (const x of [-0.115, 0, 0.115]) {
      box(0.047, 0.14, 0.022, x, 0.02, surface + face * 0.028, amber);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 4), amber);
      tip.rotation.y = Math.PI / 4;
      tip.position.set(x, 0.12, surface + face * 0.028);
      root.add(tip);
    }
  }
  const pack = createSupplyPackModel(AMMO_CRATE.capacity.standard, "ammo");
  pack.root.position.y = height / 2 + PHYSICS_ASSET_TUNING.portablePack.halfExtents[1] + 0.008;
  root.add(pack.root);
  const ring = new THREE.Mesh(new THREE.RingGeometry(AMMO_CRATE.radius - 0.035, AMMO_CRATE.radius, 48),
    new THREE.MeshBasicMaterial({ color: 0xffc247, transparent: true, opacity: 0.44, depthWrite: false }));
  ring.position.y = -height / 2 + 0.025;
  ring.rotation.x = -Math.PI / 2;
  root.add(ring);
  const fallback = root.children.filter((child) => child !== ring);
  const surfaceDetails = [...surface.children];
  const asset = new FieldAsset("supply-locker", root, (model) => {
    model.position.y = -height / 2;
    for (const child of fallback) child.visible = false;
    for (const child of surfaceDetails) child.visible = false;
    hideFieldSurface(surface);
  });
  asset.load();
  return root;
}
