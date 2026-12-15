import * as THREE from "three";
import type { SoldierClassId } from "../../shared/soldierClasses";
import { getSoldierArmorProfile } from "../../shared/soldierProtection";
import { PHYSICS_GRAVITY } from "../../shared/physicsBoxes";
import { FieldAsset, type FieldAssetId } from "./fieldAssets";

const armorIds = {
  assault: "armor-assault-medium",
  medic: "armor-medic-light",
  support: "armor-support-heavy",
  engineer: "armor-engineer-medium",
  recon: "armor-recon-light",
} as const satisfies { [Class in SoldierClassId]: Extract<FieldAssetId, `armor-${Class}-${ReturnType<typeof getSoldierArmorProfile>["tier"]}`> };

export class SoldierProtectionView {
  private classId?: SoldierClassId;
  private helmet?: FieldAsset;
  private armor?: FieldAsset;
  private equipped = false;

  constructor(private readonly head: THREE.Object3D, private readonly chest: THREE.Object3D) {}

  set(classId: SoldierClassId | undefined, equipped: boolean): void {
    this.equipped = equipped;
    if (classId !== this.classId) {
      this.dispose();
      this.classId = classId;
      if (!classId) return;
      this.helmet = new FieldAsset(`helmet-${classId}`, this.head, (model) => { model.visible = this.equipped; });
      this.armor = new FieldAsset(armorIds[classId], this.chest, () => {});
      this.helmet.load();
      this.armor.load();
    }
    if (this.helmet?.model) this.helmet.model.visible = equipped;
  }

  dispose(): void {
    this.helmet?.dispose();
    this.armor?.dispose();
    this.helmet = this.armor = undefined;
    this.classId = undefined;
  }
}

export function animateDetachedHelmet(scene: THREE.Scene, classId: SoldierClassId,
  point: { x: number; y: number; z: number }, direction: { x: number; z: number },
  surfaceBelow: (origin: THREE.Vector3, distance: number) => number | undefined,
) {
  const root = new THREE.Group();
  root.position.copy(point);
  root.rotation.y = Math.atan2(-direction.z, direction.x);
  scene.add(root);
  const surfaces: THREE.Mesh[] = [];
  const asset = new FieldAsset(`helmet-${classId}`, root, (model, helmet) => {
    model.traverse(node => { if (node instanceof THREE.Mesh) surfaces.push(node); });
    helmet.play("knock_off");
  });
  asset.load();
  const bounds = new THREE.Box3();
  const probe = new THREE.Vector3();
  const spinAxis = new THREE.Vector3();
  let velocity: THREE.Vector3 | undefined;
  let elapsed = 0;
  let previousBase: number | undefined;
  let settled = false;
  let fadeMaterials: Set<THREE.Material> | undefined;
  return {
    step(delta: number) {
      if (!asset.model || settled) return;
      if (velocity) {
        root.position.addScaledVector(velocity, delta);
        root.position.y += 0.5 * PHYSICS_GRAVITY * delta ** 2;
        velocity.y += PHYSICS_GRAVITY * delta;
        root.rotateOnWorldAxis(spinAxis, 11 * delta);
      } else {
        elapsed += delta;
        asset.step(delta);
        // Let the authored kick lift the helmet before adding gravity to the tumble.
        const fallTime = Math.max(0, elapsed - 0.12);
        root.position.y = point.y + 0.5 * PHYSICS_GRAVITY * fallTime ** 2;
      }
      bounds.setFromObject(root, true);
      const bottom = bounds.min.y;
      if (previousBase !== undefined && bottom < previousBase) {
        bounds.getCenter(probe);
        probe.y = previousBase + 0.01;
        const surface = surfaceBelow(probe, probe.y - bottom);
        if (surface !== undefined) {
          root.position.y += surface - bottom;
          settled = true;
        }
      }
      previousBase = bottom;
    },
    shotContact(ray: THREE.Raycaster): THREE.Intersection | undefined {
      if (!asset.model) return;
      root.updateWorldMatrix(true, true);
      const hits: THREE.Intersection[] = [];
      // Only confirmed shot segments query these meshes; they stay out of gameplay raycasts.
      for (const mesh of surfaces) THREE.Mesh.prototype.raycast.call(mesh, ray, hits);
      return hits.reduce<THREE.Intersection | undefined>((nearest, hit) =>
        !nearest || hit.distance < nearest.distance ? hit : nearest, undefined);
    },
    kick(direction: THREE.Vector3) {
      if (!asset.model) return;
      bounds.setFromObject(root, true);
      const center = bounds.getCenter(probe);
      asset.model.position.sub(root.worldToLocal(center.clone()));
      root.position.copy(center);
      previousBase = bounds.min.y;
      velocity = new THREE.Vector3(direction.x * 2.2, 2.1, direction.z * 2.2);
      spinAxis.set(-direction.z, 0, direction.x);
      if (spinAxis.lengthSq() < 1e-6) spinAxis.set(1, 0, 0);
      spinAxis.normalize();
      settled = false;
    },
    fade(opacity: number) {
      if (!asset.model) return;
      if (!fadeMaterials) {
        fadeMaterials = new Set();
        for (const mesh of surfaces) {
          const material = asset.material(mesh);
          if (!material) continue;
          material.transparent = true;
          material.depthWrite = false;
          fadeMaterials.add(material);
        }
      }
      for (const material of fadeMaterials) material.opacity = opacity;
    },
    dispose: () => { asset.dispose(); root.removeFromParent(); },
  };
}
