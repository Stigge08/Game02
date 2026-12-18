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
      "v8-continuous-turf-layered-micrograin",
      "v3-packed-earth-clods-with-fine-grit",
      "v3-weathered-rock-fractures-with-fine-mineral-chips",
      "v3-wind-rippled-sand-with-fine-granular-detail",
      "v3-packed-snow-drifts-with-fine-ice-crystals",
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
