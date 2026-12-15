import * as THREE from "three";
import type { BuiltInSoldierToolOptionId } from "../../shared/soldierLoadouts";
import { MEDICAL_KIT } from "../../shared/medicalKit";
import { AMMO_CRATE } from "../../shared/ammoCrate";
import { createSupplyPackModel } from "../adapters/rendering/three/supplyPackModel";
import { HeldFieldAsset } from "./fieldAssets";

export class ClassEquipmentView {
  private readonly root = new THREE.Group();
  private readonly models = new Map<BuiltInSoldierToolOptionId, THREE.Group>();
  private readonly authored = new Map<BuiltInSoldierToolOptionId, HeldFieldAsset>();

  constructor(camera: THREE.Camera) {
    this.root.name = "held-class-equipment";
    this.root.visible = false;
    for (const [tool, kind, capacity] of [
      ["medical-kit", "medical", MEDICAL_KIT.capacity.standard],
      ["medical-kit-upgraded", "medical", MEDICAL_KIT.capacity.upgraded],
      ["ammo-supply-kit", "ammo", AMMO_CRATE.capacity.standard],
      ["ammo-supply-kit-upgraded", "ammo", AMMO_CRATE.capacity.upgraded],
    ] as const) {
      const { root, held } = createSupplyPackModel(capacity, kind, "held");
      if (held) this.authored.set(tool, held);
      root.rotation.x = 0.3;
      this.models.set(tool, root);
      this.root.add(root);
    }
    const binoculars = new THREE.Group();
    const body = new THREE.MeshToonMaterial({ color: 0x39463d });
    const lens = new THREE.MeshBasicMaterial({ color: 0x68a6b0 });
    for (const x of [-0.105, 0.105]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.25, 12), body);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.x = x;
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), lens);
      glass.position.set(x, 0, 0.13);
      binoculars.add(barrel, glass);
    }
    binoculars.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.08), body));
    this.models.set("binoculars", binoculars);
    const fallback = [...binoculars.children];
    this.authored.set("binoculars", new HeldFieldAsset("binoculars", binoculars, () => {
      for (const child of fallback) child.visible = false;
    }));
    this.root.add(binoculars);
    camera.add(this.root);
  }

  update(tool: BuiltInSoldierToolOptionId | undefined, aiming: boolean, visible: boolean, delta: number): void {
    this.root.visible = !!tool && visible && !aiming;
    for (const [id, model] of this.models) model.visible = id === tool;
    for (const [id, asset] of this.authored) asset.update(this.root.visible && id === tool, delta);
    this.root.position.set(0.25, -0.3, -0.65);
    this.root.rotation.set(0, -0.18, -0.08);
  }

  deploy(tool: BuiltInSoldierToolOptionId): void {
    if (tool !== "binoculars") this.authored.get(tool)?.play("deploy");
  }
}
