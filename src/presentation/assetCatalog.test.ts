import { describe, expect, it, vi } from "vitest";
import { DEVELOPER_ASSETS, getDeveloperAssets, registerDeveloperAsset, searchDeveloperAssets, subscribeDeveloperAssets } from "./assetCatalog";

describe("developer asset catalog", () => {
  it("searches descriptions and names within an optional category", () => {
    expect(searchDeveloperAssets("ragdoll").map((asset) => asset.id)).toEqual(["ragdoll"]);
    expect(searchDeveloperAssets("", "props").map((asset) => asset.id)).toEqual(["barrel", "explosive-barrel", "cover"]);
    expect(searchDeveloperAssets("explosive", "physics").map((asset) => asset.id)).toEqual(["explosive-box"]);
    expect(searchDeveloperAssets("push, grab")).toHaveLength(1);
  });

  it("has unique asset ids and thumbnail classes", () => {
    expect(new Set(DEVELOPER_ASSETS.map((asset) => asset.id)).size).toBe(DEVELOPER_ASSETS.length);
    expect(DEVELOPER_ASSETS.find((asset) => asset.id === "explosive-box")?.kind).toBe("explosive-box");
    expect(DEVELOPER_ASSETS.every((asset) => asset.thumbnail.startsWith("asset-thumb-"))).toBe(true);
  });

  it("notifies the editor registry when a new asset is registered", () => {
    const changed = vi.fn();
    const unsubscribe = subscribeDeveloperAssets(changed);
    const asset = { id: "test-prop", name: "Test Prop", category: "props" as const, description: "Registry test asset.", thumbnail: "asset-thumb-box", kind: "box" as const };
    registerDeveloperAsset(asset);
    unsubscribe();
    expect(changed).toHaveBeenCalledOnce();
    expect(getDeveloperAssets()).toContainEqual(asset);
    expect(searchDeveloperAssets("test prop").map((entry) => entry.id)).toContain("test-prop");
  });
});
