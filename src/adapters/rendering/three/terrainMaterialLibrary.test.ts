import manifestSource from "../../../../art/environment/terrain-materials/manifest.json?raw";
import { describe, expect, it } from "vitest";
import { MAP_TERRAIN_MATERIALS } from "../../../../shared/mapTerrain.js";
import { TERRAIN_ALBEDO_TILE_SIZE_METERS } from "./terrainMaterialLibrary.js";

type TerrainMaterialManifest = {
  version: number;
  textureResolution: number;
  uvTiling: string;
  source: string;
  license: string;
  materials: Array<{
    id: string;
    tileSizeMeters: number;
    baseColor: string;
    normal: string;
    roughness: string;
    baseColorSpace: string;
    dataMapColorSpace: string;
    sourceAsset: string;
    sourceUrl: string;
    creator: string;
    license: string;
  }>;
};

const manifest = JSON.parse(manifestSource) as TerrainMaterialManifest;

describe("terrain material asset manifest", () => {
  it("covers the canonical terrain channels in their shared order", () => {
    expect(manifest.version).toBe(2);
    expect(manifest.materials.map((material) => material.id)).toEqual([...MAP_TERRAIN_MATERIALS]);
  });

  it("uses manifest tile sizes as the renderer source of truth", () => {
    for (const material of manifest.materials) {
      expect(TERRAIN_ALBEDO_TILE_SIZE_METERS[material.id as keyof typeof TERRAIN_ALBEDO_TILE_SIZE_METERS]).toBe(material.tileSizeMeters);
    }
  });

  it("declares complete repeatable 2K PBR sets with correct colour spaces", () => {
    expect(manifest.textureResolution).toBe(2048);
    expect(manifest.uvTiling).toBe("repeat");
    expect(manifest.source).toBe("Poly Haven");
    expect(manifest.license).toBe("CC0 1.0");
    for (const material of manifest.materials) {
      expect(material.tileSizeMeters).toBeGreaterThan(0);
      expect(material.baseColor).toMatch(new RegExp(`^textures/${material.id}_albedo\\.png$`));
      expect(material.normal).toMatch(new RegExp(`^textures/${material.id}_normal\\.png$`));
      expect(material.roughness).toMatch(new RegExp(`^textures/${material.id}_roughness\\.png$`));
      expect(material.baseColorSpace).toBe("srgb");
      expect(material.dataMapColorSpace).toBe("linear");
      expect(material.sourceAsset).toBeTruthy();
      expect(material.sourceUrl).toMatch(/^https:\/\/polyhaven\.com\/a\//);
      expect(material.creator).toBeTruthy();
      expect(material.license).toBe("CC0 1.0");
    }
  });
});
