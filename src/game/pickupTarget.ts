import { Raycaster, Vector2, type Camera, type Object3D } from "three";

export function isVisibleObject(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

export function findPickupTarget(
  camera: Camera,
  blockers: readonly Object3D[],
  pickables: readonly Object3D[],
  range: number,
): number | undefined {
  camera.updateWorldMatrix(true, false);
  for (const object of blockers) object.updateWorldMatrix(true, false);
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(), camera);
  raycaster.far = range;
  const hit = raycaster.intersectObjects([...blockers], false).find(({ object }) => isVisibleObject(object));
  if (!hit) return undefined;
  const index = pickables.indexOf(hit.object);
  return index < 0 ? undefined : index;
}
