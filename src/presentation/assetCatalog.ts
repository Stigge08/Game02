export type AssetCategory = "physics" | "characters" | "structures" | "props" | "testing";
export type DeveloperAsset = {
  id: string;
  name: string;
  category: AssetCategory;
  description: string;
  thumbnail: string;
  kind: "box" | "explosive-box" | "barrel" | "explosive-barrel" | "ragdoll" | "house" | "cover" | "stress";
};

const developerAssets: DeveloperAsset[] = [
  { id: "box", name: "Physics Box", category: "physics", description: "A small dynamic box for push, grab, throw and blast-response testing.", thumbnail: "asset-thumb-box", kind: "box" },
  { id: "explosive-box", name: "Explosive Physics Box", category: "physics", description: "The same small cuboid body, mass and material as a physics box, with explosive health, burning and detonation. Compare its blast response directly with the cylindrical barrel.", thumbnail: "asset-thumb-explosive-box", kind: "explosive-box" },
  { id: "barrel", name: "Practice Barrel", category: "props", description: "A wooden, rolling cylinder with a live physics body for movement and impact tests.", thumbnail: "asset-thumb-barrel", kind: "barrel" },
  { id: "explosive-barrel", name: "Explosive Barrel", category: "props", description: "A rolling explosive drum that burns when hit and detonates after sustained damage or a second hit.", thumbnail: "asset-thumb-explosive-barrel", kind: "explosive-barrel" },
  { id: "ragdoll", name: "Player Ragdoll", category: "characters", description: "A powered player rig that can be inspected and pushed by physics.", thumbnail: "asset-thumb-ragdoll", kind: "ragdoll" },
  { id: "house", name: "House Placeholder", category: "structures", description: "A reusable brick-grid building blockout: walls, supports, and roof take damage and collapse.", thumbnail: "asset-thumb-house", kind: "house" },
  { id: "cover", name: "Cover Prop", category: "props", description: "A collidable waist-high cover block that also stops weapon shots.", thumbnail: "asset-thumb-cover", kind: "cover" },
  { id: "stress", name: "Stress Test Box", category: "testing", description: "A small dynamic box counted against the existing 500-object stress limit.", thumbnail: "asset-thumb-stress", kind: "stress" },
];

/** Modules that add a spawnable asset register its presentation data here; the editor reads this registry. */
export function registerDeveloperAsset(asset: DeveloperAsset): void {
  if (developerAssets.some((registered) => registered.id === asset.id)) {
    throw new Error(`Developer asset already registered: ${asset.id}`);
  }
  developerAssets.push(asset);
  for (const listener of registryListeners) listener();
}

export function getDeveloperAssets(): readonly DeveloperAsset[] {
  return developerAssets;
}

const registryListeners = new Set<() => void>();

export function subscribeDeveloperAssets(listener: () => void): () => void {
  registryListeners.add(listener);
  return () => registryListeners.delete(listener);
}

export const DEVELOPER_ASSETS: readonly DeveloperAsset[] = developerAssets;

export function searchDeveloperAssets(
  query: string,
  category: AssetCategory | "all" = "all",
  assets: readonly DeveloperAsset[] = getDeveloperAssets(),
): DeveloperAsset[] {
  const normalized = query.trim().toLowerCase();
  return assets.filter((asset) =>
    (category === "all" || asset.category === category) &&
    (!normalized || asset.name.toLowerCase().includes(normalized) ||
      asset.description.toLowerCase().includes(normalized) || asset.category.includes(normalized)),
  );
}
