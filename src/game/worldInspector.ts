import { Mesh, Raycaster, Vector2, type Camera, type Object3D } from "three";

export type InspectionDetails = {
  objectId: string;
  displayName?: string;
  materialId: string;
  clonedMaterial: boolean;
  /** Read-only runtime diagnostics, evaluated when the player inspects the object. */
  diagnostics?: () => readonly string[];
  /** Allows an intentionally invisible registered proxy surface to remain inspectable. */
  allowInvisibleProxy?: boolean;
  team?: string;
  parentId?: string;
  groupId?: string;
  childObjects?: readonly string[];
  attachedProps?: readonly string[];
};

export class WorldInspector {
  private readonly raycaster = new Raycaster();
  private readonly center = new Vector2();
  private readonly objects: Object3D[] = [];
  private readonly details = new Map<Object3D, InspectionDetails>();
  private readonly visualRoots = new Map<Object3D, Object3D>();
  private readonly ids = new Set<string>();
  private held = false;

  register(mesh: Object3D, details: InspectionDetails): void {
    if (this.ids.has(details.objectId)) {
      throw new Error(`Duplicate world object ID: ${details.objectId}`);
    }
    if (this.details.has(mesh)) throw new Error("World object is already registered");
    this.ids.add(details.objectId);
    this.objects.push(mesh);
    this.details.set(mesh, details);
  }

  unregister(mesh: Object3D): void {
    const details = this.details.get(mesh);
    if (!details) return;
    this.ids.delete(details.objectId);
    this.details.delete(mesh);
    this.visualRoots.delete(mesh);
    this.objects.splice(this.objects.indexOf(mesh), 1);
  }

  setVisualRoot(mesh: Object3D, root: Object3D): void {
    if (!this.details.has(mesh)) throw new Error("World object is not registered");
    this.visualRoots.set(mesh, root);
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
    const visualOwners = new Map<Object3D, Object3D>();
    for (const [mesh, root] of this.visualRoots) {
      root.updateWorldMatrix(true, true);
      visualOwners.set(root, mesh);
    }
    const hits = [
      ...this.raycaster.intersectObjects(this.objects, true),
      ...this.raycaster.intersectObjects([...visualOwners.keys()], true),
    ].sort((a, b) => a.distance - b.distance);
    const registeredDetailsFor = (object: Object3D): InspectionDetails | undefined => {
      for (let node: Object3D | null = object; node; node = node.parent) {
        const details = this.details.get(visualOwners.get(node) ?? node);
        if (details) return details;
      }
      return undefined;
    };
    const hit = hits.find(({ object, face }) => {
      for (let node: Object3D | null = object; node; node = node.parent) {
        if (!node.visible) return false;
      }
      if (!(object instanceof Mesh)) return false;
      const material = Array.isArray(object.material)
        ? object.material[face?.materialIndex ?? 0]
        : object.material;
      return material?.visible === true || registeredDetailsFor(object)?.allowInvisibleProxy === true;
    });
    for (let node = hit?.object; node; node = node.parent ?? undefined) {
      const details = this.details.get(visualOwners.get(node) ?? node);
      if (details) return details;
    }
    return undefined;
  }
}
