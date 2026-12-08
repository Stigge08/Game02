import { Mesh, Raycaster, Vector2, type Camera, type Object3D } from "three";

export type InspectionDetails = {
  objectId: string;
  materialId: string;
  clonedMaterial: boolean;
};

export class WorldInspector {
  private readonly raycaster = new Raycaster();
  private readonly center = new Vector2();
  private readonly objects: Mesh[] = [];
  private readonly details = new Map<Object3D, InspectionDetails>();
  private readonly ids = new Set<string>();
  private held = false;

  register(mesh: Mesh, details: InspectionDetails): void {
    if (this.ids.has(details.objectId)) {
      throw new Error(`Duplicate world object ID: ${details.objectId}`);
    }
    if (this.details.has(mesh)) throw new Error("World object is already registered");
    this.ids.add(details.objectId);
    this.objects.push(mesh);
    this.details.set(mesh, details);
  }

  unregister(mesh: Mesh): void {
    const details = this.details.get(mesh);
    if (!details) return;
    this.ids.delete(details.objectId);
    this.details.delete(mesh);
    this.objects.splice(this.objects.indexOf(mesh), 1);
  }

  setHeld(held: boolean): void {
    this.held = held;
  }

  get isHeld(): boolean {
    return this.held;
  }

  inspect(camera: Camera): InspectionDetails | undefined {
    if (!this.held) return undefined;
    camera.updateWorldMatrix(true, false);
    for (const object of this.objects) object.updateWorldMatrix(true, false);
    this.raycaster.setFromCamera(this.center, camera);
    const hit = this.raycaster.intersectObjects(this.objects, false).find(({ object, face }) => {
      for (let node: Object3D | null = object; node; node = node.parent) {
        if (!node.visible) return false;
      }
      if (!(object instanceof Mesh)) return false;
      const material = Array.isArray(object.material)
        ? object.material[face?.materialIndex ?? 0]
        : object.material;
      return material?.visible === true;
    });
    return hit ? this.details.get(hit.object) : undefined;
  }
}
