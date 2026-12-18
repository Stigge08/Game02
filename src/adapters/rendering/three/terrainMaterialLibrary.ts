import * as THREE from "three";
import { MAP_TERRAIN_MATERIALS, type MapTerrainData } from "../../../../shared/mapTerrain.js";
import manifestSource from "../../../../art/environment/terrain-materials/manifest.json?raw";

type TerrainMaterialManifestEntry = {
  id: MapTerrainData["materialId"];
  tileSizeMeters: number;
  baseColor: string;
  normal: string;
  roughness: string;
};
type TerrainMaterialManifest = { version: number; materials: TerrainMaterialManifestEntry[] };

const manifest = JSON.parse(manifestSource) as TerrainMaterialManifest;
const manifestById = new Map(manifest.materials.map((entry) => [entry.id, entry]));
if (manifest.version !== 2 || MAP_TERRAIN_MATERIALS.some((id) => !manifestById.has(id))) {
  throw new Error("Terrain material manifest does not match the canonical terrain material catalog.");
}

const textureUrls = import.meta.glob("../../../../art/environment/terrain-materials/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const textureCache = new Map<string, Promise<THREE.Texture>>();

export type TerrainMaterialTextures = {
  albedo: THREE.Texture | null;
  normal: THREE.Texture | null;
  roughness: THREE.Texture | null;
};

function loadTexture(path: string, colorSpace: THREE.ColorSpace): Promise<THREE.Texture> {
  const url = textureUrls[path];
  if (!url) return Promise.reject(new Error("Missing terrain texture asset: " + path));
  let pending = textureCache.get(path);
  if (!pending) {
    pending = new THREE.TextureLoader().loadAsync(url).then((texture) => {
      texture.colorSpace = colorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      return texture;
    }).catch((error: unknown) => {
      textureCache.delete(path);
      throw error;
    });
    textureCache.set(path, pending);
  }
  return pending;
}

function loadOptionalTexture(path: string, colorSpace: THREE.ColorSpace, materialId: string): Promise<THREE.Texture | null> {
  return loadTexture("../../../../art/environment/terrain-materials/" + path, colorSpace).catch((error: unknown) => {
    console.warn("Terrain " + materialId + " texture unavailable: " + path, error);
    return null;
  });
}

/**
 * Loads manifest-declared PBR maps once per browser session. Shared textures are GPU resources
 * and must not be disposed by individual map scenes or terrain material instances.
 */
export function loadTerrainMaterialTextures(): Promise<readonly TerrainMaterialTextures[]> {
  return Promise.all(MAP_TERRAIN_MATERIALS.map(async (id) => {
    const entry = manifestById.get(id)!;
    const [albedo, normal, roughness] = await Promise.all([
      loadOptionalTexture(entry.baseColor, THREE.SRGBColorSpace, id),
      loadOptionalTexture(entry.normal, THREE.NoColorSpace, id),
      loadOptionalTexture(entry.roughness, THREE.NoColorSpace, id),
    ]);
    return { albedo, normal, roughness };
  }));
}

/** World-space tile sizes come directly from the versioned terrain material manifest. */
export const TERRAIN_ALBEDO_TILE_SIZE_METERS: Readonly<Record<MapTerrainData["materialId"], number>> =
  Object.fromEntries(MAP_TERRAIN_MATERIALS.map((id) => [id, manifestById.get(id)!.tileSizeMeters])) as
    Readonly<Record<MapTerrainData["materialId"], number>>;
