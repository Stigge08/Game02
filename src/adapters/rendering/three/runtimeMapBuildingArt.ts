import * as THREE from "three";
import { FIELD_BUILDINGS } from "../../../../shared/fieldBuildings.js";
import type { Brick } from "../../../../shared/fracture.js";
import type { RuntimeMapDefinition, RuntimeMapEntity } from "../../../../shared/runtimeMap.js";
import type { RuntimeMapWorld } from "../../../../shared/runtimeMapWorld.js";
import type { RuntimeMapScene } from "./runtimeMapScene.js";

type ToonMaterialFactory = (color: THREE.ColorRepresentation, extra?: THREE.MeshToonMaterialParameters) => THREE.Material;
const TEAM_TRIM: Readonly<Record<1 | 2, number>> = { 1: 0x4c83a8, 2: 0xb66056 };

/**
 * Restores the detailed Blender-authored children that sit on top of structural
 * meshes. The structural bricks remain the source of truth for damage/collapse;
 * these cloned details are hidden with the brick they belong to.
 */
export class RuntimeMapBuildingArt {
  private readonly levels: { bounds: THREE.Box3; roots: THREE.Object3D[]; visible: boolean }[] = [];
  private readonly broken = new Set<THREE.Object3D>();
  private readonly culled = new Set<THREE.Object3D>();
  private readonly details = new Map<number, THREE.Object3D[]>();
  private readonly instances = new Map<number, Array<{ batch: THREE.InstancedMesh; slot: number; matrix: THREE.Matrix4 }>>();
  private readonly hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly roots: THREE.Object3D[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(
    scene: THREE.Scene,
    map: RuntimeMapDefinition,
    world: RuntimeMapWorld,
    runtimeScene: RuntimeMapScene,
    material: ToonMaterialFactory,
    isIntact: (index: number) => boolean,
  ) {
    const center = new THREE.Vector3();
    const anchor = new THREE.Vector3();
    const structures = map.entities.filter((entity): entity is Extract<RuntimeMapEntity, { kind: "structure" }> =>
      entity.kind === "structure" && Boolean(entity.visualEntityId));

    for (const structure of structures) {
      const visual = runtimeScene.roots.get(structure.visualEntityId!);
      const components = runtimeScene.structuralComponents.get(structure.id);
      const brickIds = world.componentBrickIds.get(structure.id);
      if (!visual || !components || !brickIds) continue;
      const start = this.roots.length;
      visual.updateMatrixWorld(true);

      const batches = new Map<string, Array<{ source: THREE.Mesh; surface: THREE.Material; brick: number }>>();
      const batchDetails = FIELD_BUILDINGS.has(structure.profileId);
      const surfaces = new Map<THREE.Material, THREE.Material>();
      const toon = (source: THREE.Material): THREE.Material => {
        const cached = surfaces.get(source);
        if (cached) return cached;
        if (!(source instanceof THREE.MeshStandardMaterial)) {
          const copy = source.clone();
          surfaces.set(source, copy);
          this.materials.push(copy);
          return copy;
        }
        const color = source.name === "TeamTrim" && (structure.team === 1 || structure.team === 2)
          ? TEAM_TRIM[structure.team] : source.color;
        // The global factory caches by serialized parameters. Keep map-specific
        // textures off that cache and dispose only our local clones.
        const replacement = material(color, {
          emissive: source.emissive,
          emissiveIntensity: source.emissiveIntensity,
        }).clone();
        if (replacement instanceof THREE.MeshToonMaterial) replacement.map = source.map;
        surfaces.set(source, replacement);
        this.materials.push(replacement);
        return replacement;
      };

      for (const component of structure.components) {
        const source = components.get(component.id);
        const indexes = brickIds.get(component.id) ?? [];
        if (!source || indexes.length === 0 || source.children.length === 0) continue;
        for (const child of source.children) {
          child.getWorldPosition(anchor);
          let nearest = indexes[0];
          let nearestDistance = Infinity;
          for (const index of indexes) {
            const brick = world.bricks[index] as Brick;
            const distance = center.set(...brick.position).distanceToSquared(anchor);
            if (distance < nearestDistance) {
              nearestDistance = distance;
              nearest = index;
            }
          }
          // Blender shares the same geometry for repeated tiles, trim and fittings.
          // Keep mirrored transforms on the regular mesh path (negative determinants).
          if (batchDetails && child instanceof THREE.Mesh && !child.children.length &&
              !Array.isArray(child.material) && child.matrixWorld.determinant() > 0) {
            const key = child.geometry.uuid + ":" + child.material.uuid;
            const group = batches.get(key) ?? [];
            group.push({ source: child, surface: child.material, brick: nearest });
            batches.set(key, group);
            continue;
          }
          const detail = child.clone(true);
          detail.name = `runtime-map-detail:${structure.id}:${component.id}:${child.name}`;
          detail.matrix.copy(child.matrixWorld);
          detail.matrixAutoUpdate = false;
          detail.visible = isIntact(nearest);
          if (!detail.visible) this.broken.add(detail);
          detail.traverse((node) => {
            if (!(node instanceof THREE.Mesh)) return;
            node.material = Array.isArray(node.material) ? node.material.map(toon) : toon(node.material);
            node.castShadow = true;
            node.receiveShadow = true;
          });
          scene.add(detail);
          this.roots.push(detail);
          const attached = this.details.get(nearest);
          if (attached) attached.push(detail);
          else this.details.set(nearest, [detail]);
        }
      }
      for (const group of batches.values()) {
        const first = group[0].source;
        const batch = new THREE.InstancedMesh(first.geometry, toon(group[0].surface), group.length);
        batch.name = "runtime-map-fittings:" + structure.id;
        batch.castShadow = batch.receiveShadow = true;
        group.forEach(({ source, brick }, slot) => {
          const matrix = source.matrixWorld.clone();
          batch.setMatrixAt(slot, matrix);
          const slots = this.instances.get(brick) ?? [];
          slots.push({ batch, slot, matrix });
          this.instances.set(brick, slots);
        });
        // Use the full undamaged envelope even when joining mid-match.
        batch.computeBoundingSphere();
        group.forEach(({ brick }, slot) => {
          if (!isIntact(brick)) batch.setMatrixAt(slot, this.hidden);
        });
        scene.add(batch);
        this.roots.push(batch);
      }
      if (this.roots.length > start) {
        this.levels.push({ bounds: new THREE.Box3().setFromObject(visual), roots: this.roots.slice(start), visible: true });
      }
    }
  }

  /** Cull cosmetic fittings only. Keep walls, openings and gameplay cover at every range. */
  updateDetail(eye: THREE.Vector3, zoom = 1) {
    for (const level of this.levels) {
      const visible = level.bounds.distanceToPoint(eye) <= (level.visible ? 76 : 68) * Math.max(1, zoom);
      if (visible === level.visible) continue;
      level.visible = visible;
      for (const root of level.roots) {
        if (visible) this.culled.delete(root);
        else this.culled.add(root);
        root.visible = visible && !this.broken.has(root);
      }
    }
  }

  setBrick(index: number, intact: boolean): void {
    for (const { batch, slot, matrix } of this.instances.get(index) ?? []) {
      batch.setMatrixAt(slot, intact ? matrix : this.hidden);
      batch.instanceMatrix.needsUpdate = true;
    }
    for (const detail of this.details.get(index) ?? []) {
      if (intact) this.broken.delete(detail);
      else this.broken.add(detail);
      detail.visible = intact && !this.culled.has(detail);
    }
  }

  dispose(): void {
    for (const root of this.roots) {
      root.removeFromParent();
      if (root instanceof THREE.InstancedMesh) root.dispose();
    }
    this.levels.length = 0;
    this.culled.clear();
    this.broken.clear();
    this.instances.clear();
    for (const material of this.materials) material.dispose();
    this.roots.length = 0;
    this.materials.length = 0;
    this.details.clear();
  }

  get detailCount(): number {
    return this.roots.reduce((sum, root) => sum + (root instanceof THREE.InstancedMesh ? root.count : 1), 0);
  }
}
