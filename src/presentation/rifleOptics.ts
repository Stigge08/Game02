import * as THREE from "three";
import { weaponSocket } from "./weaponViewParts";

export const OPTIC_RIFLES = ["assault-rifle", "short-barrel-rifle", "designated-marksman-rifle", "bolt-action-rifle"] as const;
export type OpticRifle = (typeof OPTIC_RIFLES)[number];
export type RifleOptic = "arc-optic" | "factory" | "long-range";

export function isOpticRifle(id: string): id is OpticRifle {
  return OPTIC_RIFLES.some((rifle) => rifle === id);
}

export function isRifleOptic(value: string, rifle: OpticRifle): value is RifleOptic {
  return value === "arc-optic" || value === "factory" || (value === "long-range" && rifle === "bolt-action-rifle");
}

const key = (rifle: OpticRifle) => `blockout.rifle-optic.${rifle}`;

export function defaultRifleOptic(rifle: OpticRifle): RifleOptic {
  return rifle === "bolt-action-rifle" ? "factory" : "arc-optic";
}

export function readRifleOptic(storage: Pick<Storage, "getItem">, rifle: OpticRifle): RifleOptic {
  const saved = storage.getItem(key(rifle));
  if (saved !== null && isRifleOptic(saved, rifle)) return saved;
  if (saved !== null) console.warn(`Invalid saved optic for ${rifle}; using its default optic`);
  return defaultRifleOptic(rifle);
}

export function writeRifleOptic(storage: Pick<Storage, "setItem">, rifle: OpticRifle, optic: RifleOptic): void {
  if (!isRifleOptic(optic, rifle)) throw new Error(`Invalid optic ${optic} for ${rifle}`);
  storage.setItem(key(rifle), optic);
}

export function createArcOptic(carbine: THREE.Group): THREE.Group {
  const aim = weaponSocket(carbine, "aim");
  const rig = aim.parent;
  const mount = rig?.children.find((part) => part.userData.name === "Optic mount");
  if (!rig || !(mount instanceof THREE.Mesh)) throw new Error("Missing Arc Carbine optic mount");
  mount.geometry.computeBoundingBox();
  const bounds = mount.geometry.boundingBox;
  if (!bounds) throw new Error("Missing Arc Carbine optic mounting surface");
  const seat = mount.position.clone();
  seat.y += bounds.min.y * mount.scale.y;

  const optic = new THREE.Group();
  optic.name = "arc_optic";
  for (const part of rig.children) {
    if (!(part instanceof THREE.Mesh) || !/^(?:Optic |Lens edge )/.test(part.userData.name ?? "")) continue;
    const mesh = part.clone(false);
    mesh.position.sub(seat);
    optic.add(mesh);
  }
  if (optic.children.length !== 8) throw new Error("Incomplete Arc Carbine optic geometry");
  const opticAim = aim.clone(false);
  opticAim.name = "arc_optic_aim";
  opticAim.position.sub(seat);
  optic.add(opticAim);
  return optic;
}

export function mountArcOptic(rifle: THREE.Group, template: THREE.Group): THREE.Object3D {
  if (!rifle.getObjectByName("factory_sight")) throw new Error(`Missing ${rifle.name} factory sight`);
  const optic = template.clone(true);
  weaponSocket(rifle, "optic_mount").add(optic);
  const aim = optic.getObjectByName("arc_optic_aim");
  if (!aim) throw new Error("Missing Arc Optic aim socket");
  showRifleOptic(rifle, "arc-optic");
  return aim;
}

export function showRifleOptic(rifle: THREE.Group, selected: RifleOptic): void {
  const arc = rifle.getObjectByName("arc_optic");
  if (!arc) return;
  arc.visible = selected === "arc-optic";
  const factory = rifle.getObjectByName("factory_sight");
  if (factory) factory.visible = !arc.visible;
}
