import { getDefaultSoldierLoadout } from "../../shared/soldierLoadouts.js";
import { SOLDIER_CLASSES, type SoldierClassId } from "../../shared/soldierClasses.js";
import { getSoldierArmorProfile } from "../../shared/soldierProtection.js";
import { WEAPON_CATALOGUE, LAUNCHER_CATALOGUE } from "../../shared/weapons.js";

export type AssetCategory = "weapons" | "protection" | "equipment" | "props" | "buildings" | "effects" | "characters" | "other";
export type AssetCatalogEntry = { id: string; name: string; category: AssetCategory; source: string; url?: string; description: string };

const glbUrls = import.meta.glob<string>("../../art/**/*.glb", { eager: true, import: "default", query: "?url" });
const weaponIds = new Set<string>([...WEAPON_CATALOGUE, ...LAUNCHER_CATALOGUE].map((weapon) => weapon.id));
const toolAssetIds: Record<string, readonly string[]> = {
  "breach-kit": ["breach-charge", "breach-detonator"],
  "medical-kit": ["medical-pack-standard"], "medical-kit-upgraded": ["medical-pack-upgraded"],
  "ammo-supply-kit": ["ammo-crate-standard"], "ammo-supply-kit-upgraded": ["ammo-crate-upgraded"],
  "compact-artillery": ["compact-artillery"], "sentry-gun-kit": ["sentry-standard"],
  "sentry-gun-kit-light": ["sentry-light"], "sentry-gun-kit-heavy": ["sentry-heavy"],
  "proximity-bomb-kit": ["proximity-charge"], binoculars: ["binoculars"],
};

export function getAssetCategory(id: string, source = ""): AssetCategory {
  const folder = source.toLowerCase();
  if (folder.includes("/environment/")) return "buildings";
  if (folder.includes("/effects/") || id.startsWith("runtime-") || /(^|-)effects?($|-)/.test(id)) return "effects";
  if (id.startsWith("helmet-") || id.startsWith("armor-")) return "protection";
  if (weaponIds.has(id)) return "weapons";
  if (id.startsWith("barrel-") || id === "supply-locker") return "props";
  if (id === "procedural-soldier-rig" || folder.includes("/characters/") || folder.includes("/soldiers/")) return "characters";
  if (folder.includes("/equipment/") || Object.values(toolAssetIds).some((ids) => ids.includes(id))) return "equipment";
  return "other";
}

const armorIds: Record<SoldierClassId, string> = Object.fromEntries(
  SOLDIER_CLASSES.map(({ id }) => [id, `armor-${id}-${getSoldierArmorProfile(id).tier}`]),
) as Record<SoldierClassId, string>;

export function getDefaultClassAssetIds(classId: SoldierClassId): string[] {
  const loadout = getDefaultSoldierLoadout(classId);
  const ids = new Set<string>([loadout.primaryWeaponId, loadout.sidearmWeaponId, loadout.launcherId,
    `helmet-${classId}`, armorIds[classId], "procedural-soldier-rig"]);
  for (const optionId of loadout.defaultToolOptionIds) for (const assetId of toolAssetIds[optionId] ?? []) ids.add(assetId);
  return [...ids];
}

export function getAssetClassIds(assetId: string): SoldierClassId[] {
  return SOLDIER_CLASSES.filter(({ id }) => getDefaultClassAssetIds(id).includes(assetId)).map(({ id }) => id);
}

const authoredEntries: AssetCatalogEntry[] = Object.entries(glbUrls).map(([source, url]) => {
  const id = source.split("/").at(-2) ?? source.split("/").at(-1)!.replace(/\.glb$/i, "");
  const cleanSource = source.replace(/^\.\.\//, "");
  return { id, name: id.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" "),
    category: getAssetCategory(id, source), source: cleanSource, url, description: `Authored GLB asset · ${cleanSource}` };
}).sort((a, b) => a.name.localeCompare(b.name));

export const ASSET_CATALOG: readonly AssetCatalogEntry[] = [
  { id: "procedural-soldier-rig", name: "Procedural Soldier Rig", category: "characters",
    source: "src/game/ragdoll.ts + animation showcase",
    description: "The soldier body is procedural rather than a standalone GLB. The retained rig showcase covers locomotion, transitions, downed and death states." },
  { id: "runtime-explosion-standard", name: "Standard Explosion", category: "effects", source: "src/adapters/rendering/three/explosionEffects.ts", description: "Isolated preview of the same layered standard explosion renderer used by gameplay." },
  { id: "runtime-launcher-burst", name: "Launcher Burst", category: "effects", source: "src/adapters/rendering/three/explosionEffects.ts", description: "Layered launcher visual preset from the live presentation effect system." },
  { id: "runtime-barrel-burst", name: "Barrel Follow-up Explosion", category: "effects", source: "src/adapters/rendering/three/explosionEffects.ts", description: "Large two-stage barrel burst and smoke follow-up from the gameplay effect renderer." },
  { id: "runtime-fire", name: "Fire & Embers", category: "effects", source: "src/adapters/rendering/three/fireEffect.ts", description: "Procedural flame, heat shimmer and ember preview from the live fire visual." },
  ...authoredEntries,
];

export function searchAssets(query: string, category: AssetCategory | "all" = "all",
  classId: SoldierClassId | "all" = "all", assets: readonly AssetCatalogEntry[] = ASSET_CATALOG): AssetCatalogEntry[] {
  const normalized = query.trim().toLowerCase();
  const classAssetIds = classId === "all" ? undefined : new Set(getDefaultClassAssetIds(classId));
  return assets.filter((asset) => (category === "all" || asset.category === category) &&
    (!classAssetIds || classAssetIds.has(asset.id)) &&
    (!normalized || asset.name.toLowerCase().includes(normalized) || asset.id.toLowerCase().includes(normalized) ||
      asset.source.toLowerCase().includes(normalized) || asset.category.includes(normalized)));
}
