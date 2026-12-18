import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAP_TERRAIN_MATERIALS } from "../../../../shared/mapTerrain.js";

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

const manifest = JSON.parse(
  readFileSync(new URL("../../../../art/environment/terrain-materials/manifest.json", import.meta.url), "utf8"),
) as TerrainMaterialManifest;

describe("terrain material asset manifest", () => {
  it("covers the canonical terrain channels in their shared order", () => {
    expect(manifest.version).toBe(1);
    expect(manifest.materials.map((material) => material.id)).toEqual([...MAP_TERRAIN_MATERIALS]);
    expect(manifest.materials.every((material) => typeof material.detailProfile === "string" && material.detailProfile.length > 0)).toBe(true);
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
