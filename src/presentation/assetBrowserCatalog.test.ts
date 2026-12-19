import { describe, expect, it } from "vitest";
import { ASSET_CATALOG, getAssetCategory, getAssetClassIds, getAssetVariantGroup, getDefaultClassAssetIds, getMapEditorCatalog, searchAssets } from "./assetBrowserCatalog";

describe("unified asset browser catalog", () => {
  it("discovers authored GLB files and includes the procedural soldier rig", () => {
    expect(ASSET_CATALOG.some((asset) => asset.id === "assault-rifle" && asset.url)).toBe(true);
    expect(ASSET_CATALOG.some((asset) => asset.id === "helmet-recon" && asset.url)).toBe(true);
    expect(ASSET_CATALOG.some((asset) => asset.id === "procedural-soldier-rig" && !asset.url)).toBe(true);
    expect(new Set(ASSET_CATALOG.map((asset) => asset.id)).size).toBe(ASSET_CATALOG.length);
  });
  it("exposes the official HQ and outpost models as placeable Map Editor assets", () => {
    const mapAssets = getMapEditorCatalog();
    for (const id of ["radar-hq", "field-outpost"]) {
      expect(ASSET_CATALOG.find((asset) => asset.id === id)).toMatchObject({ category: "buildings" });
      expect(mapAssets.find((asset) => asset.id === id)?.url).toBeTruthy();
    }
  });
  it("exposes procedural destruction fixtures as placeable Map Editor building assets", () => {
    const mapAssets = getMapEditorCatalog();
    expect(mapAssets.find((asset) => asset.id === "test-wall")).toMatchObject({
      name: "TEST WALL ASSET", category: "buildings", structureProfileId: "test-wall",
    });
    expect(mapAssets.find((asset) => asset.id === "test-collapse-structure")).toMatchObject({
      name: "TEST COLLAPSE ASSET", category: "buildings", structureProfileId: "test-collapse-structure",
    });
    expect(mapAssets.find((asset) => asset.id === "test-wall")?.url).toBeUndefined();
  });
  it("groups standard/upgraded equipment models into one Map Editor asset with selectable variants", () => {
    const mapAssets = getMapEditorCatalog();
    for (const baseId of ["ammo-crate-standard", "medical-pack-standard"]) {
      const base = mapAssets.find((asset) => asset.id === baseId);
      expect(base).toBeTruthy();
      expect(base?.variants).toEqual([
        { id: baseId, label: "Standard" },
        { id: baseId.replace(/-standard$/, "-upgraded"), label: "Upgraded" },
      ]);
      expect(mapAssets.some((asset) => asset.id === baseId.replace(/-standard$/, "-upgraded"))).toBe(false);
      expect(getAssetVariantGroup(baseId.replace(/-standard$/, "-upgraded"))?.standardId).toBe(baseId);
    }
    const sentry = mapAssets.find((asset) => asset.id === "sentry-standard");
    expect(sentry?.name).toBe("Sentry Gun");
    expect(sentry?.variants).toEqual([
      { id: "sentry-standard", label: "Standard" },
      { id: "sentry-light", label: "Light" },
      { id: "sentry-heavy", label: "Heavy" },
    ]);
    expect(mapAssets.some((asset) => asset.id === "sentry-light" || asset.id === "sentry-heavy")).toBe(false);

    const armor = mapAssets.find((asset) => asset.name === "Armor");
    const helmets = mapAssets.find((asset) => asset.name === "Helmet");
    expect(armor?.variants?.length).toBeGreaterThan(1);
    expect(helmets?.variants?.length).toBeGreaterThan(1);
    expect(armor?.id).toBe(armor?.variants?.[0]?.id);
    expect(helmets?.id).toBe(helmets?.variants?.[0]?.id);
    expect(mapAssets.filter((asset) => asset.id.startsWith("armor-"))).toHaveLength(1);
    expect(mapAssets.filter((asset) => asset.id.startsWith("helmet-"))).toHaveLength(1);
  });
  it("classifies authored model families from canonical ids and paths", () => {
    expect(getAssetCategory("assault-rifle")).toBe("weapons");
    expect(getAssetCategory("grenade-launcher")).toBe("weapons");
    expect(ASSET_CATALOG.filter((asset) => asset.category === "effects").map((asset) => asset.id)).toEqual([
      "runtime-explosion-standard", "runtime-launcher-burst", "runtime-barrel-burst", "runtime-fire", "ground-impact", "impact",
    ]);
    expect(getAssetCategory("helmet-assault")).toBe("protection");
    expect(getAssetCategory("barrel-explosive")).toBe("props");
    expect(getAssetCategory("field-outpost", "../../art/environment/field-outpost/field-outpost.glb")).toBe("buildings");
    expect(getAssetCategory("radar-hq", "../../art/environment/radar-hq/radar-hq.glb")).toBe("buildings");
    expect(ASSET_CATALOG.some((asset) => asset.id === "base-hq-facade")).toBe(false);
    expect(getAssetCategory("compact-artillery", "../../art/equipment/compact-artillery/compact-artillery.glb")).toBe("equipment");
    expect(getAssetCategory("impact-effect", "../../art/effects/impact-effect.glb")).toBe("effects");
  });
  it("resolves class filtering from canonical default loadouts and fixed protection profiles", () => {
    expect(getDefaultClassAssetIds("assault")).toEqual(expect.arrayContaining([
      "assault-rifle", "sidekick", "grenade-launcher", "helmet-assault", "armor-assault-medium",
      "breach-charge", "breach-detonator", "procedural-soldier-rig",
    ]));
    expect(getDefaultClassAssetIds("support")).toEqual(expect.arrayContaining([
      "light-machine-gun", "helmet-support", "armor-support-heavy", "ammo-crate-standard", "compact-artillery",
    ]));
    expect(getAssetClassIds("armor-recon-light")).toContain("recon");
    expect(getAssetClassIds("rocket-launcher")).toEqual([]);
  });
  it("searches ids, names and sources and respects category/class filters", () => {
    expect(searchAssets("armor-recon", "protection").map((asset) => asset.id)).toContain("armor-recon-light");
    expect(searchAssets("", "all", "medic").every((asset) => getDefaultClassAssetIds("medic").includes(asset.id))).toBe(true);
    expect(searchAssets("not-a-real-asset")).toHaveLength(0);
  });
});
