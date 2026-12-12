import { describe, expect, it } from "vitest";
import { DEVELOPER_ASSETS, searchDeveloperAssets } from "./assetCatalog";

describe("developer asset catalog", () => {
  it("searches descriptions and names within an optional category", () => {
    expect(searchDeveloperAssets("ragdoll").map((asset) => asset.id)).toEqual(["ragdoll"]);
    expect(searchDeveloperAssets("", "props").map((asset) => asset.id)).toEqual(["barrel", "cover"]);
    expect(searchDeveloperAssets("push, grab")).toHaveLength(1);
  });

  it("has unique asset ids and thumbnail classes", () => {
    expect(new Set(DEVELOPER_ASSETS.map((asset) => asset.id)).size).toBe(DEVELOPER_ASSETS.length);
    expect(DEVELOPER_ASSETS.every((asset) => asset.thumbnail.startsWith("asset-thumb-"))).toBe(true);
  });
});
