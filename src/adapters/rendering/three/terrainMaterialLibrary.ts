import * as THREE from "three";
import { MAP_TERRAIN_MATERIALS, type MapTerrainData } from "../../../../shared/mapTerrain.js";

const albedoUrls = import.meta.glob("../../../../art/environment/terrain-materials/textures/*_albedo.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const textureCache = new Map<string, Promise<THREE.Texture>>();

/**
 * Loads the five shared terrain albedo maps once per browser session.
 * The returned textures are shared GPU resources and must not be disposed by individual map scenes.
 */
export function loadTerrainAlbedoTextures(): Promise<readonly THREE.Texture[]> {
  return Promise.all(MAP_TERRAIN_MATERIALS.map((id) => {
    const path = `../../../../art/environment/terrain-materials/textures/${id}_albedo.png`;
    const url = albedoUrls[path];
    if (!url) return Promise.reject(new Error("Missing terrain albedo asset: " + path));
    let pending = textureCache.get(id);
    if (!pending) {
      pending = new THREE.TextureLoader().loadAsync(url).then((texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        return texture;
      }).catch((error: unknown) => {
        textureCache.delete(id);
        throw error;
      });
      textureCache.set(id, pending);
    }
    return pending;
  }));
}

/** Manifest tile sizes are world-space metres, kept outside map-file data. */
export const TERRAIN_ALBEDO_TILE_SIZE_METERS: Readonly<Record<MapTerrainData["materialId"], number>> = {
  grass: 8,
  dirt: 6,
  rock: 5,
  sand: 7,
  snow: 9,
};
