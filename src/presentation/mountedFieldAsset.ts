import * as THREE from "three";
import { FieldAsset, fieldColor, type FieldAssetId } from "./fieldAssets";

type Mount = { root: THREE.Group; traverse: THREE.Group; elevation: THREE.Group; recoil: THREE.Group };
type MountStatus = { moving: boolean; deploying?: boolean; health: number; rounds: number; supply: number; color: number };

export class MountedFieldAsset {
  private readonly asset: FieldAsset;
  private readonly finish = new Set<THREE.MeshStandardMaterial>();
  private ready?: THREE.Material;
  private stock: THREE.Object3D[] = [];
  private joints?: THREE.Object3D[];
  private status?: MountStatus;
  private fold = 1;
  private painted?: number;
  private damaged?: boolean;
  private displayedFold?: number;
  private displayedStatus?: MountStatus;

  constructor(id: FieldAssetId, private readonly mount: Mount, private readonly prefix: string,
    preview: boolean, onReady: () => void) {
    this.asset = new FieldAsset(id, mount.root, (model, asset) => {
      const joints = ["traverse", "elevation", "recoil"].map((name) => model.getObjectByName(`${prefix}_${name}`));
      if (joints.some((node) => !node)) return false;
      this.joints = joints as THREE.Object3D[];
      model.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        if (node.name.startsWith("Cassette_status_tile")) this.stock.push(node);
        if (preview || node.name === "Ready_light") {
          const material = asset.material(node);
          if (preview && material instanceof THREE.MeshStandardMaterial) {
            material.opacity = 0.4;
            material.transparent = true;
            material.depthWrite = false;
            this.finish.add(material);
          }
          if (node.name === "Ready_light") this.ready = material;
        }
      });
      this.refresh();
      onReady();
    });
  }

  load(): void { this.asset.load(); }
  get model(): THREE.Group | undefined { return this.asset.model; }

  sync(status: MountStatus): void {
    if (!this.status && (status.moving || status.deploying)) this.fold = 0;
    this.status = status;
    this.refresh();
  }

  step(delta: number): void {
    if (this.status && delta > 0) {
      const direction = this.status.moving ? -1 : 1;
      this.fold = THREE.MathUtils.clamp(this.fold + direction * delta / 0.7, 0, 1);
    }
    this.refresh();
  }

  private refresh(): void {
    const status = this.status;
    if (!this.joints) return;
    if (this.displayedFold !== this.fold) {
      this.asset.pose("unfold", this.fold, (track) => track.name.startsWith("support_"));
      this.displayedFold = this.fold;
    }
    if (status && this.displayedStatus !== status) {
      const damaged = status.health < 1;
      if (this.damaged !== damaged) this.asset.pose("damage", damaged ? 1 : 0);
      this.damaged = damaged;
      if (status.color !== this.painted) {
        for (const material of this.finish) material.color.setHex(status.color);
        fieldColor(this.ready, status.color);
        this.painted = status.color;
      }
      const illuminated = Math.ceil(this.stock.length * status.rounds / Math.max(1, status.supply));
      this.stock.forEach((light, index) => { light.visible = index < illuminated; });
      this.displayedStatus = status;
    }
    const [traverse, elevation, recoil] = this.joints;
    traverse.rotation.y = this.mount.traverse.rotation.y;
    elevation.rotation.x = this.mount.elevation.rotation.x;
    recoil.position.z = this.mount.recoil.position.z;
  }

  dispose(): void { this.asset.dispose(); }
}
