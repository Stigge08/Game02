import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ASSET_CATALOG } from "../../../presentation/assetBrowserCatalog.js";
import { RUNTIME_MAP_VISUALS as VISUALS } from "../../../presentation/runtimeMapVisuals.js";
import { validateRuntimeMap, type RuntimeMapDefinition, type RuntimeMapEntity } from "../../../../shared/runtimeMap.js";
import { brickQuaternion } from "../../../../shared/fracture.js";
import { type MapTerrainData } from "../../../../shared/mapTerrain.js";
import { createTerrainSplatMaterial, disposeTerrainSplatMaterial } from "./terrainMaterial.js";
import { createTerrainDecorationGroup } from "./terrainDecoration.js";
import { createWaterSurfaceMesh } from "./waterSurface.js";
import type { MapTerrainDecorationExclusion } from "../../../../shared/mapTerrainDecoration.js";

export type RuntimeMapScene = Readonly<{
  terrainDetail?: THREE.Object3D;
  recordWake(id: string, x: number, y: number, z: number, seconds: number): void;
  updateWater(seconds: number, feet: THREE.Vector3, strength: number): void;
  roots: ReadonlyMap<string, THREE.Object3D>;
  structuralComponents: ReadonlyMap<string, ReadonlyMap<string, THREE.Object3D>>;
  setEntityVisible(entityId: string, visible: boolean): void;
  setStructuralComponentVisible(entityId: string, componentId: string, visible: boolean): void;
  dispose(): void;
}>;

/** Collects official-map visuals without capturing scene-wide objects created alongside them. */
export function collectOfficialMapObjects(
  scene: THREE.Scene,
  existingChildren: ReadonlySet<THREE.Object3D>,
  sharedObjects: readonly THREE.Object3D[],
): THREE.Object3D[] {
  return scene.children.filter((object) => !existingChildren.has(object) && !sharedObjects.includes(object));
}

function applyTransform(root: THREE.Object3D, transform: {
  position: readonly [number, number, number];
  rotation: readonly [number, number, number];
  scale: readonly [number, number, number];
}): void {
  root.position.set(...transform.position);
  root.rotation.set(...transform.rotation);
  root.scale.set(...transform.scale);
}

function createStructureVisual(entity: Extract<RuntimeMapEntity, { kind: "structure" }>): {
  root: THREE.Group;
  components: Map<string, THREE.Mesh>;
} {
  const root = new THREE.Group();
  root.name = "runtime-structure-" + entity.id;
  root.userData.runtimeEntityId = entity.id;
  root.userData.runtimeEntityKind = "structure";
  applyTransform(root, entity.transform);
  const components = new Map<string, THREE.Mesh>();
  for (const component of entity.components) {
    const geometry = new THREE.BoxGeometry(...component.size);
    const teamColor = entity.team === 1 || entity.team === 2 ? VISUALS.teamColors[entity.team] : VISUALS.neutralStructureColor;
    const color = component.kind === "pane" ? VISUALS.componentColors.pane : teamColor;
    const material = new THREE.MeshToonMaterial({
      color: component.kind === "pane" ? color : new THREE.Color(color).lerp(new THREE.Color(VISUALS.componentColors[component.kind]), VISUALS.componentTintMix),
      transparent: component.kind === "pane",
      opacity: component.kind === "pane" ? VISUALS.paneOpacity : 1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = component.id;
    mesh.position.set(...component.position);
    const rotation = brickQuaternion({ yaw: component.yaw ?? 0, roll: component.roll ?? 0 });
    mesh.quaternion.set(rotation.qx, rotation.qy, rotation.qz, rotation.qw);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { runtimeEntityId: entity.id, structuralComponentId: component.id, materialId: component.materialId };
    root.add(mesh);
    components.set(component.id, mesh);
  }
  return { root, components };
}

function createObjectiveVisual(entity: Extract<RuntimeMapEntity, { kind: "objective" }>): THREE.Group {
  const root = new THREE.Group();
  root.name = "runtime-objective-" + entity.id;
  root.userData.runtimeEntityId = entity.id;
  root.userData.runtimeEntityKind = "objective";
  applyTransform(root, { position: entity.position, rotation: [0, 0, 0], scale: [1, 1, 1] });
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(entity.radius, VISUALS.objective.ringWidth, VISUALS.objective.ringTubeSegments, VISUALS.objective.ringSegments),
    new THREE.MeshToonMaterial({ color: VISUALS.objective.color }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = VISUALS.objective.floorOffset;
  const volume = new THREE.Mesh(
    new THREE.CylinderGeometry(entity.radius, entity.radius, entity.occupancyHeight, VISUALS.objective.ringSegments, 1, true),
    new THREE.MeshBasicMaterial({ color: VISUALS.objective.color, transparent: true, opacity: VISUALS.objective.volumeOpacity, wireframe: true, depthWrite: false }),
  );
  volume.position.y = entity.occupancyHeight / 2;
  root.add(ring, volume);
  return root;
}

function createSupplyPlaceholder(entity: Extract<RuntimeMapEntity, { kind: "supply" }>): THREE.Group {
  const root = new THREE.Group();
  root.name = "runtime-supply-" + entity.id;
  root.userData.runtimeEntityId = entity.id;
  root.userData.runtimeEntityKind = "supply";
  applyTransform(root, entity.transform);
  const color = entity.supplyType === "ammo" ? VISUALS.supply.ammoColor : VISUALS.supply.medicalColor;
  const body = new THREE.Mesh(new THREE.BoxGeometry(VISUALS.supply.width, VISUALS.supply.height, VISUALS.supply.depth),
    new THREE.MeshToonMaterial({ color }));
  body.position.y = VISUALS.supply.baseOffset;
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);
  return root;
}

async function createSupplyVisual(
  entity: Extract<RuntimeMapEntity, { kind: "supply" }>,
  loader: GLTFLoader,
): Promise<THREE.Group> {
  const assetId = entity.visualAsset ?? (entity.supplyType === "ammo" ? `ammo-crate-${entity.variant}` : `medical-pack-${entity.variant}`);
  const asset = ASSET_CATALOG.find((item) => item.id === assetId);
  if (!asset?.url) return createSupplyPlaceholder(entity);
  const gltf = await loader.loadAsync(asset.url);
  const root = new THREE.Group();
  root.name = "runtime-supply-" + entity.id;
  root.userData.runtimeEntityId = entity.id;
  root.userData.runtimeEntityKind = "supply";
  applyTransform(root, entity.transform);
  root.add(gltf.scene.clone(true));
  return root;
}

const TERRAIN_MATERIAL_COLORS: Readonly<Record<MapTerrainData["materialId"], number>> = {
  grass: 0x788b55, dirt: 0x806447, rock: 0x777a78, sand: 0xb9a477, snow: 0xd7e0e5,
};

/** Creates a bounded indexed terrain mesh using the shared Z-major height sample layout. */
export function createRuntimeTerrainMesh(terrain: MapTerrainData): THREE.Mesh {
  const { originX, originZ, width, depth, resolutionX, resolutionZ, heights } = terrain;
  const positions = new Float32Array(resolutionX * resolutionZ * 3);
  const uvs = new Float32Array(resolutionX * resolutionZ * 2);
  for (let z = 0; z < resolutionZ; z += 1) {
    for (let x = 0; x < resolutionX; x += 1) {
      const sample = z * resolutionX + x;
      positions[sample * 3] = originX + width * x / (resolutionX - 1);
      positions[sample * 3 + 1] = heights[sample];
      positions[sample * 3 + 2] = originZ + depth * z / (resolutionZ - 1);
       uvs[sample * 2] = x / (resolutionX - 1);
      uvs[sample * 2 + 1] = z / (resolutionZ - 1);
    }
  }
  const indices: number[] = [];
  for (let z = 0; z < resolutionZ - 1; z += 1) {
    for (let x = 0; x < resolutionX - 1; x += 1) {
      const a = z * resolutionX + x, b = a + 1, c = a + resolutionX, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
   geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = createTerrainSplatMaterial(terrain, "toon");
  material.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "runtime-map-terrain";
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.runtimeTerrain = true;
  return mesh;
}

function runtimeTerrainDecorationExclusions(map: RuntimeMapDefinition): MapTerrainDecorationExclusion[] {
  return map.entities.flatMap((entity) => {
    if (entity.kind === "group") return [];
    if (entity.kind === "spawn-point") return [{ x: entity.spawn.position.x, z: entity.spawn.position.z, radius: 2.2 }];
    if (entity.kind === "objective") return [{ x: entity.position[0], z: entity.position[2], radius: entity.radius + 1 }];
    const [x, , z] = entity.transform.position;
    const radius = entity.kind === "structure" ? 5.5 : entity.kind === "supply" ? 1.8 : 2.4;
    return [{ x, z, radius }];
  });
}

/** Builds the client presentation from the validated shared runtime map definition. */
export async function buildRuntimeMapScene(
  map: RuntimeMapDefinition,
  scene: THREE.Object3D,
  loader: GLTFLoader = new GLTFLoader(),
): Promise<RuntimeMapScene> {
  validateRuntimeMap(map);
  const roots = new Map<string, THREE.Object3D>();
  const structuralComponents = new Map<string, ReadonlyMap<string, THREE.Object3D>>();
  const ownedResources: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }> = [];
  const added: THREE.Object3D[] = [];
  let terrainDetail: THREE.Object3D | undefined;
  const waters: THREE.ShaderMaterial[] = [];
  // A fixed uniform budget keeps the cost independent of the room population.
  const wakes = Array.from({ length: 4 }, () => ({
    id: "", time: -1, point: new THREE.Vector4(0, 0, 0, 0),
  }));

  const cleanup = () => {
    for (const root of added) {
      root.traverse(child => { if (child instanceof THREE.InstancedMesh) child.dispose(); });
      scene.remove(root);
    }
    for (const resource of ownedResources) {
      resource.geometry.dispose();
      for (const material of Array.isArray(resource.material) ? resource.material : [resource.material]) {
        if (material.userData.terrainSplatTextures) disposeTerrainSplatMaterial(material);
        else material.dispose();
      }
    }
  };

  try {
    if (map.terrain) {
      const terrain = createRuntimeTerrainMesh(map.terrain);
      scene.add(terrain);
      added.push(terrain);
      ownedResources.push({ geometry: terrain.geometry, material: terrain.material });
      const decoration = await createTerrainDecorationGroup(map.terrain, runtimeTerrainDecorationExclusions(map), loader, map.waterBodies);
      if (decoration) {
        terrainDetail = decoration;
        decoration.name = "runtime-map-terrain-decoration";
        scene.add(decoration);
        added.push(decoration);
      }
    } else {
      const groundGeometry = new THREE.PlaneGeometry(map.bounds.maxX - map.bounds.minX, map.bounds.maxZ - map.bounds.minZ);
      const groundMaterial = new THREE.MeshToonMaterial({ color: 0x78816f, side: THREE.DoubleSide });
      const ground = new THREE.Mesh(groundGeometry, groundMaterial);
      ground.name = "runtime-map-ground";
      ground.rotation.x = -Math.PI / 2;
      ground.position.set((map.bounds.minX + map.bounds.maxX) / 2, -0.005, (map.bounds.minZ + map.bounds.maxZ) / 2);
      ground.receiveShadow = true;
      scene.add(ground);
      added.push(ground);
      ownedResources.push({ geometry: groundGeometry, material: groundMaterial });
    }

    for (const waterBody of map.waterBodies ?? []) {
      const water = createWaterSurfaceMesh(waterBody, map.terrain, true);
      water.material.uniforms.uRemote.value = wakes.map(wake => wake.point);
      waters.push(water.material);
      scene.add(water);
      added.push(water);
      ownedResources.push({ geometry: water.geometry, material: water.material });
    }

    // Load authored GLB visuals first so structural profiles can bind to their named Blender meshes.
    const assetScenes = new Map<string, THREE.Group>();
    for (const entity of map.entities) {
      if (entity.kind !== "asset") continue;
      const asset = ASSET_CATALOG.find((item) => item.id === entity.assetId);
      if (!asset?.url) throw new Error("Runtime map asset is unavailable: " + entity.assetId);
      let assetScene = assetScenes.get(asset.url);
      if (!assetScene) {
        assetScene = (await loader.loadAsync(asset.url)).scene;
        assetScenes.set(asset.url, assetScene);
      }
      const root = assetScene.clone(true);
      root.name = "runtime-asset-" + entity.id;
      root.userData.runtimeEntityId = entity.id;
      root.userData.runtimeEntityKind = "asset";
      applyTransform(root, entity.transform);
      if (entity.rotationConstraint === "yaw") {
        root.rotation.x = 0;
        root.rotation.z = 0;
      }
      roots.set(entity.id, root);
      scene.add(root);
      added.push(root);
    }

    for (const entity of map.entities) {
      if (entity.kind === "group" || entity.kind === "spawn-point" || entity.kind === "asset") continue;
      let root: THREE.Object3D;
      if (entity.kind === "structure") {
        const visual = entity.visualEntityId ? roots.get(entity.visualEntityId) : undefined;
        if (visual) {
          const components = new Map<string, THREE.Object3D>();
          const nodes = new Map<string, THREE.Object3D>();
          visual.traverse((node) => {
            if (node.name) nodes.set(node.name, node);
            const componentId = node.userData.structuralComponentId;
            if (typeof componentId === "string") nodes.set(componentId, node);
          });
          const fallback = createStructureVisual(entity);
          let hasFallbackComponents = false;
          for (const component of entity.components) {
            const node = nodes.get(component.id);
            const fallbackMesh = fallback.components.get(component.id);
            if (node) {
              components.set(component.id, node);
              if (fallbackMesh) {
                fallbackMesh.parent?.remove(fallbackMesh);
                fallbackMesh.geometry.dispose();
                const materials = Array.isArray(fallbackMesh.material) ? fallbackMesh.material : [fallbackMesh.material];
                for (const material of materials) material.dispose();
              }
            } else if (fallbackMesh) {
              hasFallbackComponents = true;
              components.set(component.id, fallbackMesh);
            }
          }
          if (components.size === entity.components.length) {
            if (hasFallbackComponents) {
              fallback.root.position.set(0, 0, 0);
              fallback.root.rotation.set(0, 0, 0);
              fallback.root.scale.set(1, 1, 1);
              visual.add(fallback.root);
              fallback.root.traverse((node) => {
                if (node instanceof THREE.Mesh) ownedResources.push({ geometry: node.geometry, material: node.material });
              });
            }
            structuralComponents.set(entity.id, components);
            roots.set(entity.id, visual);
            continue;
          }
        }
        const visualFallback = createStructureVisual(entity);
        root = visualFallback.root;
        structuralComponents.set(entity.id, visualFallback.components);
        root.traverse((node) => {
          if (node instanceof THREE.Mesh) ownedResources.push({ geometry: node.geometry, material: node.material });
        });
      } else if (entity.kind === "objective") {
        root = createObjectiveVisual(entity);
        root.traverse((node) => {
          if (node instanceof THREE.Mesh) ownedResources.push({ geometry: node.geometry, material: node.material });
        });
      } else {
        root = await createSupplyVisual(entity, loader);
        root.traverse((node) => {
          if (node instanceof THREE.Mesh) ownedResources.push({ geometry: node.geometry, material: node.material });
        });
      }
      roots.set(entity.id, root);
      scene.add(root);
      added.push(root);
    }

  } catch (error) {
    cleanup();
    throw error;
  }

  return {
    terrainDetail, roots,
    structuralComponents,
    recordWake(id, x, y, z, seconds) {
      let slot = wakes[0];
      for (const wake of wakes) {
        if (wake.id === id) { slot = wake; break; }
        if (wake.time < slot.time) slot = wake;
      }
      slot.id = id;
      slot.time = seconds;
      slot.point.set(x, z, 1, y);
    },
    updateWater(seconds, feet, strength) {
      for (const wake of wakes) wake.point.z = Math.max(0, Math.min(1, 1 - (seconds - wake.time) * 2.5));
      for (const material of waters) {
        material.uniforms.uTime.value = seconds;
        material.uniforms.uWake.value.set(feet.x, feet.z, strength, feet.y);
      }
    },
    setEntityVisible(entityId, visible) {
      const root = roots.get(entityId);
      if (root) root.visible = visible;
    },
    setStructuralComponentVisible(entityId, componentId, visible) {
      const component = structuralComponents.get(entityId)?.get(componentId);
      if (component) component.visible = visible;
    },
    dispose: cleanup,
  };
}
