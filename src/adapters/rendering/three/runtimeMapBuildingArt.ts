import * as THREE from "three";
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
  private readonly details = new Map<number, THREE.Object3D[]>();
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
      visual.updateMatrixWorld(true);

      const toon = (source: THREE.Material): THREE.Material => {
        if (!(source instanceof THREE.MeshStandardMaterial)) return source.clone();
        const color = source.name === "TeamTrim" && (structure.team === 1 || structure.team === 2)
          ? TEAM_TRIM[structure.team] : source.color;
        const replacement = material(color, source.emissive.getHex() === 0 ? undefined : {
          emissive: source.emissive,
          emissiveIntensity: source.emissiveIntensity,
        });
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
          const detail = child.clone(true);
          detail.name = `runtime-map-detail:${structure.id}:${component.id}:${child.name}`;
          detail.matrix.copy(child.matrixWorld);
          detail.matrixAutoUpdate = false;
          detail.visible = isIntact(nearest);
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
    }
  }

  setBrick(index: number, intact: boolean): void {
    for (const detail of this.details.get(index) ?? []) detail.visible = intact;
  }

  dispose(): void {
    for (const root of this.roots) root.removeFromParent();
    for (const material of this.materials) material.dispose();
    this.roots.length = 0;
    this.materials.length = 0;
    this.details.clear();
  }

  get detailCount(): number {
    return this.roots.length;
  }
}
