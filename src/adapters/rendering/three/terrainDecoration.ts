import { bindVegetationWind, updateVegetationWind } from "./vegetationWind.js";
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
type Prototype = Readonly<{ parts: readonly PrototypePart[]; far?: THREE.BufferGeometry }>;
const ASSET_ID = "terrain-foliage";
const MESH_NAMES: Readonly<Record<MapTerrainDecorationKind, string>> = {
  grass: "terrain-grass", flower: "terrain-flower", reed: "terrain-reed",
  palm: "terrain-palm", tall: "terrain-tall",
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
        for (const { material } of parts) {
          for (const item of Array.isArray(material) ? material : [material]) bindVegetationWind(item, kind);
        }
        const far = kind === "tall"
          ? createTerrainDecorationPrototypeParts(gltf.scene.getObjectByName("terrain-tall-far")!)[0].geometry
          : undefined;
        prototypes.set(kind, { parts, far });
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
    const ground = kind === "grass" || kind === "flower" || kind === "reed" || kind === "tall";
    const biome = terrain.appearance?.biome;
    const tint = biome === "savanna" || biome === "desert" || biome === "volcanic"
      ? new THREE.Color(1.95, 1.04, .72)
      : biome === "jungle" || biome === "tropical" ? new THREE.Color(.73, 1.08, .95)
      : biome === "alpine" ? new THREE.Color(.84, .93, 1.27) : new THREE.Color(1, 1, 1);
    if (kind === "bush" || kind === "flower") tint.multiplyScalar(.53);
    if (biome === "jungle" || biome === "tropical") tint.multiply(new THREE.Color(.79,.83,1.08));
    if (prototype.far) {
      // Cull cover by cell, never by quality. Only blade complexity changes.
      const tiles = new Map<string, typeof instances>();
      for (const item of instances) {
        const key = Math.floor(item.x/18) + "," + Math.floor(item.z/18);
        const tile = tiles.get(key) ?? [];
        tile.push(item);
        tiles.set(key, tile);
      }
      for (const tile of tiles.values()) {
        const { geometry, material } = prototype.parts[0];
        const mesh = new THREE.InstancedMesh(geometry, material, tile.length);
        mesh.name = "terrain-decoration-tall";
        tile.forEach((item, index) => {
          mesh.setMatrixAt(index, instanceMatrix(item));
          mesh.setColorAt(index, tint.clone().multiplyScalar(.96 + .09*Math.sin(item.x*.7+item.z*.4)));
        });
        mesh.computeBoundingSphere();
        mesh.boundingSphere!.radius += 1.6;
        mesh.userData.cover = { near: geometry, far: prototype.far };
        group.add(mesh);
      }
      continue;
    }
    const matrices = instances.map(instanceMatrix);
    const colors = kind !== "rock" ? instances.map(({ x, z, yaw }) =>
      tint.clone().multiplyScalar(.96 + .16 * Math.sin(x * .26 + Math.cos(z * .31)) + .07 * Math.cos(yaw))) : undefined;
    prototype.parts.forEach((part, partIndex) => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, instances.length);
      mesh.name = "terrain-decoration-" + kind + (prototype.parts.length > 1 ? "-part-" + partIndex : "");
      // Rocks and shrubs cast/receive the scene's existing shadows so they
      // visually sit into the ground and occlude one another. Grass stays
      // shadowless to keep thousands of thin blades inexpensive.
      mesh.castShadow = !ground;
      mesh.receiveShadow = !ground;
      mesh.frustumCulled = true;
      const tree = kind === "pine" || kind === "broadleaf" || kind === "palm";
      const persistent = tree || kind === "tall";
      if (!persistent) mesh.userData.detail = { matrices, kind, ground, colors };
      mesh.instanceMatrix.setUsage(persistent ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      colors?.forEach((color, index) => mesh.setColorAt(index, color));
      mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      if (mesh.boundingSphere) mesh.boundingSphere.radius += .6;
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
  updateVegetationWind(performance.now() * .001, ranges[quality]);
  const previous = group.userData.detailCamera as THREE.Vector3 | undefined;
  if (group.userData.quality === quality && previous && previous.distanceToSquared(camera) < 16) return;
  group.userData.detailCamera = camera.clone();
  group.userData.quality = quality;
  for (const mesh of group.children) {
    if (!(mesh instanceof THREE.InstancedMesh)) continue;
    const cover = mesh.userData.cover;
    if (cover) {
      const distance = mesh.boundingSphere!.distanceToPoint(camera);
      mesh.geometry = distance < ranges[quality] * .38 ? cover.near : cover.far;
      continue;
    }
    const detail = mesh.userData.detail;
    mesh.castShadow = quality !== "low" && mesh.receiveShadow;
    if (!detail) continue;
    const range = ranges[quality] * (detail.ground || detail.kind === "grass" ? 1 : 1.8);
    // Preserve sparse patches on small maps and heavily painted terrain.
    const thin = detail.kind === "grass" && detail.matrices.length > 256;
    const stride = thin ? { low: 4, medium: 2, high: 1 }[quality] : 1;
    let count = 0;
    for (let i = 0; i < detail.matrices.length; i += stride) {
      const matrix = detail.matrices[i] as THREE.Matrix4;
      const e = matrix.elements;
      if ((e[12] - camera.x) ** 2 + (e[14] - camera.z) ** 2 > (range + 4) ** 2) continue;
      if (detail.colors) mesh.setColorAt(count, detail.colors[i]);
      mesh.setMatrixAt(count++, matrix);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

export function releaseTerrainDetail(group: THREE.Group) {
  group.removeFromParent();
  for (const mesh of group.children) if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
}
