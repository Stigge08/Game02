import * as THREE from "three";
import { PHYSICS_ASSET_TUNING } from "../../../../shared/physicsAssetTuning.js";
import { MEDICAL_KIT } from "../../../../shared/medicalKit.js";
import { AMMO_CRATE } from "../../../../shared/ammoCrate.js";
import { FieldAsset, HeldFieldAsset, fieldColor, hideFieldSurface } from "../../../presentation/fieldAssets.js";

export function supplyPackAssetId(capacity: number, kind: "medical" | "ammo") {
  if (kind === "medical") return capacity > MEDICAL_KIT.capacity.standard ? "medical-pack-upgraded" : "medical-pack-standard";
  return capacity > AMMO_CRATE.capacity.standard ? "ammo-crate-upgraded" : "ammo-crate-standard";
}
const PACK_COLORS = {
  medical: { full: 0xffffff, empty: 0x454a4e, frame: 0x87939d, marking: 0xd12f31, light: 0x7dff8d, lightOff: 0x39463d },
  ammo: { full: 0x687343, empty: 0x252b1b, frame: 0x303a3e, marking: 0xe4b65b, light: 0xffc247, lightOff: 0x46381c },
} as const;

export function createSupplyPackModel(capacity: number, kind: "medical" | "ammo", presentation?: "world" | "held"): {
  root: THREE.Group;
  body: THREE.Mesh;
  setRemaining: (remaining: number, supplyFraction: number) => void;
  dispose: () => void;
  held?: HeldFieldAsset;
} {
  const root = new THREE.Group();
  const colors = PACK_COLORS[kind];
  const [x, y, z] = PHYSICS_ASSET_TUNING.portablePack.halfExtents;
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: colors.full, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(x * 2, y * 2, z * 2), bodyMaterial);
  root.add(body);
  const steel = new THREE.MeshStandardMaterial({ color: colors.frame, metalness: 0.8, roughness: 0.3 });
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
  const emptyColor = new THREE.Color(colors.empty);
  const fullColor = new THREE.Color(colors.full);
  const marking = new THREE.MeshBasicMaterial({ color: colors.marking });
  if (kind === "ammo") {
    const lidRim = new THREE.Mesh(new THREE.BoxGeometry(x * 2 + 0.012, 0.025, z * 2 + 0.012), steel);
    lidRim.position.y = y - 0.025;
    root.add(lidRim);
    for (const side of [-1, 1]) for (const offset of [-0.165, 0.165]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.018, y * 1.5, 0.012), steel);
      rib.position.set(offset, -0.015, side * (z + 0.005));
      root.add(rib);
    }
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.018), marking);
    latch.position.set(0, -0.065, z + 0.011);
    root.add(latch);
  }
  const marks = kind === "medical"
    ? [[0, 0.22, 0.055], [0, 0.055, 0.22]]
    : [[-0.075, 0.035, 0.17], [0, 0.035, 0.17], [0.075, 0.035, 0.17]];
  for (const [offset, width, depth] of marks) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(width, 0.005, depth), marking);
    mark.position.set(offset, y + 0.003, 0);
    root.add(mark);
    if (kind === "ammo") {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(width / 2, 0.04, 4), marking);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(offset, y + 0.005, -depth / 2 - 0.02);
      root.add(tip);
    }
  }
  const indicators: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = [];
  const indicatorCount = Math.max(1, Math.ceil(kind === "medical" ? capacity / MEDICAL_KIT.capacity.standard : capacity));
  for (let index = 0; index < indicatorCount; index += 1) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.01), new THREE.MeshBasicMaterial({ color: colors.light }));
    light.position.set((index - (indicatorCount - 1) / 2) * 0.075, 0, z + 0.006);
    root.add(light);
    indicators.push(light);
  }
  const fallback = root.children.filter((child) => child !== body && !indicators.some((indicator) => indicator === child));
  let fraction = 1;
  const stockLights = new Map<string, THREE.Material>();
  const updateLamps = () => {
    [...stockLights].sort(([a], [b]) => a.localeCompare(b)).forEach(([, material], index) => {
      fieldColor(material, index < fraction * stockLights.size ? colors.light : colors.lightOff);
    });
  };
  const configure = (model: THREE.Group) => {
    hideFieldSurface(body);
    for (const child of fallback) child.visible = false;
    for (const light of indicators) light.visible = false;
    model.traverse((node) => {
      if (node instanceof THREE.Mesh && node.name.startsWith("stock_indicator_") && !Array.isArray(node.material)) {
        node.material = node.material.clone();
        stockLights.set(node.name, node.material);
      }
    });
    updateLamps();
  };
  const id = supplyPackAssetId(capacity, kind);
  const held = presentation === "held" ? new HeldFieldAsset(id, root, configure) : undefined;
  const authored = held?.asset ?? (presentation === "world" ? new FieldAsset(id, root, configure) : undefined);
  if (!held) authored?.load();
  return {
    root, body,
    held,
    setRemaining: (_remaining, supplyFraction) => {
      fraction = THREE.MathUtils.clamp(supplyFraction, 0, 1);
      bodyMaterial.color.copy(emptyColor).lerp(fullColor, fraction);
      indicators.forEach((light, index) => {
        light.material.color.setHex(index < supplyFraction * indicatorCount ? colors.light : colors.lightOff);
      });
      if (authored) updateLamps();
    },
    dispose: () => {
      authored?.dispose();
      for (const material of stockLights.values()) material.dispose();
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        if (object === body && authored && object.material !== bodyMaterial) {
          bodyMaterial.dispose();
          return;
        }
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      });
    },
  };
}
