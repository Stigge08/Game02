import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ASSET_CATALOG } from "../../../presentation/assetBrowserCatalog.js";
import {
  generateMapTerrainDecorations,
  type MapTerrainDecorationExclusion,
  type MapTerrainDecorationKind,
} from "../../../../shared/mapTerrainDecoration.js";
import type { MapTerrainData } from "../../../../shared/mapTerrain.js";

type Prototype = Readonly<{ geometry: THREE.BufferGeometry; material: THREE.MeshToonMaterial }>;
const ASSET_ID = "terrain-foliage";
const MESH_NAMES: Readonly<Record<MapTerrainDecorationKind, string>> = {
  grass: "terrain-grass",
  rock: "terrain-rock",
  bush: "terrain-bush",
};
let prototypePromise: Promise<ReadonlyMap<MapTerrainDecorationKind, Prototype> | undefined> | undefined;

async function loadPrototypes(loader: GLTFLoader): Promise<ReadonlyMap<MapTerrainDecorationKind, Prototype> | undefined> {
  const asset = ASSET_CATALOG.find((entry) => entry.id === ASSET_ID);
  if (!asset?.url || typeof loader.loadAsync !== "function") return undefined;
  if (!prototypePromise) {
    prototypePromise = loader.loadAsync(asset.url).then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const prototypes = new Map<MapTerrainDecorationKind, Prototype>();
      for (const [kind, name] of Object.entries(MESH_NAMES) as Array<[MapTerrainDecorationKind, string]>) {
        const source = gltf.scene.getObjectByName(name);
        if (!(source instanceof THREE.Mesh)) throw new Error("Terrain foliage GLB is missing mesh " + name);
        const geometry = source.geometry.clone();
        geometry.applyMatrix4(source.matrixWorld);
        geometry.computeBoundingSphere();
        const sourceMaterial = Array.isArray(source.material) ? source.material[0] : source.material;
        const material = new THREE.MeshToonMaterial({
          color: sourceMaterial instanceof THREE.Material && "color" in sourceMaterial
            ? (sourceMaterial as THREE.MeshStandardMaterial).color.clone()
            : 0xffffff,
          side: THREE.DoubleSide,
          vertexColors: geometry.getAttribute("color") !== undefined,
        });
        prototypes.set(kind, { geometry, material });
      }
      return prototypes;
    }).catch((error: unknown) => {
      prototypePromise = undefined;
      throw error;
    });
  }
  return prototypePromise;
}

const GRASS_GROUND_CLEARANCE = 0.08;

function instanceMatrix(instance: { kind: MapTerrainDecorationKind; x: number; y: number; z: number; yaw: number; scale: number; normalX: number; normalY: number; normalZ: number }): THREE.Matrix4 {
  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3(instance.normalX, instance.normalY, instance.normalZ).normalize();
  const position = new THREE.Vector3(instance.x, instance.y, instance.z);
  // Lift the whole grass tuft slightly along the terrain normal so its lower
  // blades do not disappear into the terrain surface at shallow camera angles.
  if (instance.kind === "grass") position.addScaledVector(normal, GRASS_GROUND_CLEARANCE);
  const alignment = new THREE.Quaternion().setFromUnitVectors(up, normal);
  const yaw = new THREE.Quaternion().setFromAxisAngle(up, instance.yaw);
  const orientation = alignment.multiply(yaw);
  return new THREE.Matrix4().compose(position, orientation, new THREE.Vector3(instance.scale, instance.scale, instance.scale));
}

/**
 * Builds three batched, render-only detail layers. Instances use the same
 * deterministic terrain-derived layout in editor and runtime and never add
 * physics bodies or map-file entities.
 */
export async function createTerrainDecorationGroup(
  terrain: MapTerrainData,
  exclusions: readonly MapTerrainDecorationExclusion[] = [],
  loader: GLTFLoader = new GLTFLoader(),
): Promise<THREE.Group | undefined> {
  const prototypes = await loadPrototypes(loader);
  if (!prototypes) return undefined;
  const placements = generateMapTerrainDecorations(terrain, exclusions);
  const group = new THREE.Group();
  group.name = "terrain-decoration";
  for (const kind of Object.keys(MESH_NAMES) as MapTerrainDecorationKind[]) {
    const instances = placements.filter((item) => item.kind === kind);
    if (!instances.length) continue;
    const prototype = prototypes.get(kind);
    if (!prototype) continue;
    const mesh = new THREE.InstancedMesh(prototype.geometry, prototype.material, instances.length);
    mesh.name = "terrain-decoration-" + kind;
    // Rocks and shrubs cast/receive the scene's existing shadows so they
    // visually sit into the ground and occlude one another. Grass stays
    // shadowless to keep thousands of thin blades inexpensive.
    mesh.castShadow = kind !== "grass";
    mesh.receiveShadow = kind !== "grass";
    mesh.frustumCulled = true;
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    instances.forEach((instance, index) => mesh.setMatrixAt(index, instanceMatrix(instance)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  group.userData.terrainDecorationCount = placements.length;
  return group;
}
