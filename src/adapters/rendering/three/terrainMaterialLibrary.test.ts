import manifestSource from "../../../../art/environment/terrain-materials/manifest.json?raw";
import { describe, expect, it } from "vitest";
import { MAP_TERRAIN_MATERIALS } from "../../../../shared/mapTerrain.js";
import { TERRAIN_ALBEDO_TILE_SIZE_METERS } from "./terrainMaterialLibrary.js";

type TerrainMaterialManifest = {
  version: number;
  textureResolution: number;
  uvTiling: string;
  materials: Array<{
    id: string;
    tileSizeMeters: number;
    baseColor: string;
    normal: string;
    roughness: string;
    baseColorSpace: string;
    dataMapColorSpace: string;
    detailProfile: string;
  }>;
};

const manifest = JSON.parse(manifestSource) as TerrainMaterialManifest;

describe("terrain material asset manifest", () => {
  it("covers the canonical terrain channels in their shared order", () => {
    expect(manifest.version).toBe(1);
    expect(manifest.materials.map((material) => material.id)).toEqual([...MAP_TERRAIN_MATERIALS]);
    expect(manifest.materials.map((material) => material.detailProfile)).toEqual([
      "v3-field-grass-separated-turf-crowns-exposed-thatch-and-blade-clusters",
      "v2-larger-earth-clods-pebbles-and-compacted-seams",
      "v2-larger-broken-rock-plates-strata-fractures-and-chipped-mineral-faces",
      "v2-wind-shaped-sand-ridges-secondary-ripples-and-visible-grains",
      "v2-wind-sculpted-snow-drifts-compression-ridges-and-ice-crystals",
    ]);
  });

  it("uses manifest tile sizes as the renderer source of truth", () => {
    for (const material of manifest.materials) {
      expect(TERRAIN_ALBEDO_TILE_SIZE_METERS[material.id as keyof typeof TERRAIN_ALBEDO_TILE_SIZE_METERS]).toBe(material.tileSizeMeters);
    }
  });

  it("declares complete, repeatable PBR texture sets with correct colour spaces", () => {
    expect(manifest.textureResolution).toBe(1024);
    expect(manifest.uvTiling).toBe("repeat");
    for (const material of manifest.materials) {
      expect(material.tileSizeMeters).toBeGreaterThan(0);
      expect(material.baseColor).toMatch(new RegExp(`^textures/${material.id}_albedo\\.png$`));
      expect(material.normal).toMatch(new RegExp(`^textures/${material.id}_normal\\.png$`));
      expect(material.roughness).toMatch(new RegExp(`^textures/${material.id}_roughness\\.png$`));
      expect(material.baseColorSpace).toBe("srgb");
      expect(material.dataMapColorSpace).toBe("linear");
    }
  });
});
