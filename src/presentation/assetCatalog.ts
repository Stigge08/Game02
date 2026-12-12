export type AssetCategory = "physics" | "characters" | "structures" | "props" | "testing";
export type DeveloperAsset = {
  id: string;
  name: string;
  category: AssetCategory;
  description: string;
  thumbnail: string;
  kind: "box" | "barrel" | "ragdoll" | "house" | "cover" | "stress";
};

export const DEVELOPER_ASSETS: readonly DeveloperAsset[] = [
  { id: "box", name: "Physics Box", category: "physics", description: "A one metre dynamic box for push, grab, and throw testing.", thumbnail: "asset-thumb-box", kind: "box" },
  { id: "barrel", name: "Practice Barrel", category: "props", description: "A wooden, rolling cylinder with a live physics body for movement and impact tests.", thumbnail: "asset-thumb-barrel", kind: "barrel" },
  { id: "ragdoll", name: "Player Ragdoll", category: "characters", description: "A powered player rig that can be inspected and pushed by physics.", thumbnail: "asset-thumb-ragdoll", kind: "ragdoll" },
  { id: "house", name: "House Section", category: "structures", description: "A collidable five-piece wall and roof blockout for traversal and line-of-sight tests.", thumbnail: "asset-thumb-house", kind: "house" },
  { id: "cover", name: "Cover Prop", category: "props", description: "A collidable waist-high cover block that also stops weapon shots.", thumbnail: "asset-thumb-cover", kind: "cover" },
  { id: "stress", name: "Stress Test Box", category: "testing", description: "A small dynamic box counted against the existing 500-object stress limit.", thumbnail: "asset-thumb-stress", kind: "stress" },
];

export function searchDeveloperAssets(
  query: string,
  category: AssetCategory | "all" = "all",
  assets: readonly DeveloperAsset[] = DEVELOPER_ASSETS,
): DeveloperAsset[] {
  const normalized = query.trim().toLowerCase();
  return assets.filter((asset) =>
    (category === "all" || asset.category === category) &&
    (!normalized || asset.name.toLowerCase().includes(normalized) ||
      asset.description.toLowerCase().includes(normalized) || asset.category.includes(normalized)),
  );
}
