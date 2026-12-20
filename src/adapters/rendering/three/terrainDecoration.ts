import type { MapWaterBody } from "../../../../shared/mapWater.js";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ASSET_CATALOG } from "../../../presentation/assetBrowserCatalog.js";
import {
  generateMapTerrainDecorations,
  type MapTerrainDecorationExclusion,
  type MapTerrainDecorationKind,
} from "../../../../shared/mapTerrainDecoration.js";
import type { MapTerrainData } from "../../../../shared/mapTerrain.js";

type PrototypePart = Readonly<{ geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }>;
type Prototype = Readonly<{ parts: readonly PrototypePart[] }>;
const ASSET_ID = "terrain-foliage";
const MESH_NAMES: Readonly<Record<MapTerrainDecorationKind, string>> = {
  grass: "terrain-grass",
  rock: "terrain-rock",
  bush: "terrain-bush",
  pine: "terrain-pine", broadleaf: "terrain-broadleaf",
};
let prototypePromise: Promise<ReadonlyMap<MapTerrainDecorationKind, Prototype> | undefined> | undefined;

/** Converts every mesh below a named glTF node into a world-space instancing part. */
export function createTerrainDecorationPrototypeParts(source: THREE.Object3D): readonly PrototypePart[] {
  const parts: PrototypePart[] = [];
  source.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const geometry = child.geometry.clone();
    geometry.applyMatrix4(child.matrixWorld);
    geometry.computeBoundingSphere();
    const sourceMaterials = Array.isArray(child.material) ? child.material : [child.material];
    const materials = sourceMaterials.map((sourceMaterial) => new THREE.MeshToonMaterial({
      color: sourceMaterial instanceof THREE.Material && "color" in sourceMaterial
        ? (sourceMaterial as THREE.MeshStandardMaterial).color.clone()
        : 0xffffff,
      side: THREE.DoubleSide,
      vertexColors: geometry.getAttribute("color") !== undefined,
    }));
    parts.push({ geometry, material: Array.isArray(child.material) ? materials : materials[0] });
  });
  return parts;
}

async function loadPrototypes(loader: GLTFLoader): Promise<ReadonlyMap<MapTerrainDecorationKind, Prototype> | undefined> {
  const asset = ASSET_CATALOG.find((entry) => entry.id === ASSET_ID);
  if (!asset?.url || typeof loader.loadAsync !== "function") return undefined;
  if (!prototypePromise) {
    prototypePromise = loader.loadAsync(asset.url).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const prototypes = new Map<MapTerrainDecorationKind, Prototype>();
      for (const [kind, name] of Object.entries(MESH_NAMES) as Array<[MapTerrainDecorationKind, string]>) {
        const source = gltf.scene.getObjectByName(name);
        if (!source) throw new Error("Terrain foliage GLB is missing mesh " + name);
        // A named glTF node may contain multiple child meshes/materials.
        const parts = createTerrainDecorationPrototypeParts(source);
        if (!parts.length) throw new Error("Terrain foliage GLB is missing mesh " + name);
        prototypes.set(kind, { parts });
      }
      return prototypes;
    }).catch((error: unknown) => {
      prototypePromise = undefined;
      throw error;
    });
  }
  return prototypePromise;
}

function instanceMatrix(instance: { x: number; y: number; z: number; yaw: number; scale: number; normalX: number; normalY: number; normalZ: number }): THREE.Matrix4 {
  const up = new THREE.Vector3(0, 1, 0);
  const position = new THREE.Vector3(instance.x, instance.y, instance.z);
  const normal = new THREE.Vector3(instance.normalX, instance.normalY, instance.normalZ).normalize();
  const alignment = new THREE.Quaternion().setFromUnitVectors(up, normal);
  const yaw = new THREE.Quaternion().setFromAxisAngle(up, instance.yaw);
  const orientation = alignment.multiply(yaw);
  return new THREE.Matrix4().compose(position, orientation, new THREE.Vector3(instance.scale, instance.scale, instance.scale));
}

/**
 * Builds batched, render-only detail layers. Instances use the same
 * deterministic terrain-derived layout in editor and runtime and never add
 * physics bodies or map-file entities.
 */
export async function createTerrainDecorationGroup(
  terrain: MapTerrainData,
  exclusions: readonly MapTerrainDecorationExclusion[] = [],
  loader: GLTFLoader = new GLTFLoader(),
  water: readonly MapWaterBody[] = [],
): Promise<THREE.Group | undefined> {
  const prototypes = await loadPrototypes(loader);
  if (!prototypes) return undefined;
  const placements = generateMapTerrainDecorations(terrain, exclusions, water);
  const group = new THREE.Group();
  group.name = "terrain-decoration";
  for (const kind of Object.keys(MESH_NAMES) as MapTerrainDecorationKind[]) {
    const instances = placements.filter((item) => item.kind === kind);
    if (!instances.length) continue;
    const prototype = prototypes.get(kind);
    if (!prototype) continue;
    const matrices = instances.map(instanceMatrix);
    prototype.parts.forEach((part, partIndex) => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, instances.length);
      mesh.name = "terrain-decoration-" + kind + (prototype.parts.length > 1 ? "-part-" + partIndex : "");
      // Rocks and shrubs cast/receive the scene's existing shadows so they
      // visually sit into the ground and occlude one another. Grass stays
      // shadowless to keep thousands of thin blades inexpensive.
      mesh.castShadow = kind !== "grass";
      mesh.receiveShadow = kind !== "grass";
      mesh.frustumCulled = true;
      const tree = kind === "pine" || kind === "broadleaf";
      if (!tree) mesh.userData.detail = { matrices, kind };
      mesh.instanceMatrix.setUsage(tree ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    });
  }
  group.userData.terrainDecorationCount = placements.length;
  return group;
}

const ranges = { low: 32, medium: 62, high: 110 };
let quality: keyof typeof ranges = "medium";
export function bindTerrainQuality(field: HTMLSelectElement) {
  const key = "game02.terrainDetail";
  const saved = localStorage.getItem(key);
  if (saved && Object.hasOwn(ranges, saved)) field.value = saved;
  quality = field.value as keyof typeof ranges;
  field.addEventListener("change", () => {
    quality = field.value as keyof typeof ranges;
    localStorage.setItem(key, quality);
  });
}

// Keep all tree silhouettes. Compact smaller detail batches only after moving
// several metres, so stationary frames require no matrix uploads.
export function updateTerrainDetail(group: THREE.Object3D, camera: THREE.Vector3) {
  const previous = group.userData.detailCamera as THREE.Vector3 | undefined;
  if (group.userData.quality === quality && previous && previous.distanceToSquared(camera) < 16) return;
  group.userData.detailCamera = camera.clone();
  group.userData.quality = quality;
  for (const mesh of group.children) {
    if (!(mesh instanceof THREE.InstancedMesh)) continue;
    const detail = mesh.userData.detail;
    mesh.castShadow = quality !== "low" && detail?.kind !== "grass";
    if (!detail) continue;
    const range = ranges[quality] * (detail.kind === "grass" ? 1 : 1.8);
    let count = 0;
    for (const matrix of detail.matrices as THREE.Matrix4[]) {
      const e = matrix.elements;
      if ((e[12] - camera.x) ** 2 + (e[14] - camera.z) ** 2 <= range ** 2) mesh.setMatrixAt(count++, matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

export function releaseTerrainDetail(group: THREE.Group) {
  group.removeFromParent();
  for (const mesh of group.children) if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
}
