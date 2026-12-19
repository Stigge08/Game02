/// <reference types="vite/client" />
import { getDefaultSoldierLoadout } from "../../shared/soldierLoadouts.js";
import { SOLDIER_CLASSES, type SoldierClassId } from "../../shared/soldierClasses.js";
import { getSoldierArmorProfile } from "../../shared/soldierProtection.js";
import { WEAPON_CATALOGUE, LAUNCHER_CATALOGUE } from "../../shared/weapons.js";

export type AssetCategory = "weapons" | "protection" | "equipment" | "props" | "buildings" | "effects" | "characters" | "other";
export type AssetVariantOption = { id: string; label: string };
export type AssetCatalogEntry = { id: string; name: string; category: AssetCategory; source: string; url?: string; description: string; variants?: readonly AssetVariantOption[]; structureProfileId?: string };

const glbUrls = import.meta.glob("../../art/**/*.glb", { eager: true, import: "default", query: "?url" }) as Record<string, string>;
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
  const id = source.includes("/effects/")
    ? source.split("/").at(-1)!.replace(/\.glb$/i, "")
    : source.split("/").at(-2)!;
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
  {
    id: "test-wall", name: "TEST WALL ASSET", category: "buildings", source: "shared/authoredStructures.ts",
    description: "Procedural destructible wall panel for isolating the shared brick damage and debris pipeline from Blender assets.",
    structureProfileId: "test-wall",
  },
  {
    id: "test-collapse-structure", name: "TEST COLLAPSE ASSET", category: "buildings", source: "shared/authoredStructures.ts",
    description: "Procedural two-wall structure with a connecting roof. Damage both supporting walls to test unsupported roof detachment and physical collapse without Blender assets.",
    structureProfileId: "test-collapse-structure",
  },
  ...authoredEntries,
];

export function getAssetVariantGroup(assetId: string, assets: readonly AssetCatalogEntry[] = ASSET_CATALOG): { name: string; standardId: string; variants: readonly AssetVariantOption[] } | undefined {
  const sentryIds = ["sentry-standard", "sentry-light", "sentry-heavy"];
  if (sentryIds.includes(assetId)) {
    const sentryAssets = sentryIds.map((id) => assets.find((asset) => asset.id === id));
    if (sentryAssets.every((asset): asset is AssetCatalogEntry => Boolean(asset))) {
      return {
        name: "Sentry Gun",
        standardId: "sentry-standard",
        variants: [
          { id: "sentry-standard", label: "Standard" },
          { id: "sentry-light", label: "Light" },
          { id: "sentry-heavy", label: "Heavy" },
        ],
      };
    }
  }
  const protectionPrefix = assetId.startsWith("armor-") ? "armor-" : assetId.startsWith("helmet-") ? "helmet-" : undefined;
  if (protectionPrefix) {
    const family = assets.filter((asset) => asset.id.startsWith(protectionPrefix)).sort((a, b) => a.id.localeCompare(b.id));
    if (family.length > 1) {
      const isArmor = protectionPrefix === "armor-";
      return {
        name: isArmor ? "Armor" : "Helmet",
        standardId: family[0].id,
        variants: family.map((asset) => {
          const parts = asset.id.slice(protectionPrefix.length).split("-");
          const classId = parts.shift() ?? "";
          const className = SOLDIER_CLASSES.find((soldier) => soldier.id === classId)?.name ?? classId;
          const detail = parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
          return { id: asset.id, label: [className, detail].filter(Boolean).join(" · ") };
        }),
      };
    }
  }
  const standardId = assetId.endsWith("-upgraded")
    ? assetId.slice(0, -"upgraded".length) + "standard"
    : assetId.endsWith("-standard") ? assetId : undefined;
  if (!standardId) return undefined;
  const upgradedId = standardId.replace(/-standard$/, "-upgraded");
  const standard = assets.find((asset) => asset.id === standardId);
  const upgraded = assets.find((asset) => asset.id === upgradedId);
  if (!standard || !upgraded) return undefined;
  return {
    name: standard.name.replace(/\s+Standard$/i, ""),
    standardId,
    variants: [{ id: standard.id, label: "Standard" }, { id: upgraded.id, label: "Upgraded" }],
  };
}

/** The Map Editor shows one catalogue entry for each standard/upgraded asset family. */
export function getMapEditorCatalog(assets: readonly AssetCatalogEntry[] = ASSET_CATALOG): AssetCatalogEntry[] {
  return assets.filter((asset) => asset.id !== "terrain-foliage" && Boolean(asset.url || asset.structureProfileId)).flatMap((asset) => {
    const group = getAssetVariantGroup(asset.id, assets);
    if (!group) return [asset];
    if (asset.id !== group.standardId) return [];
    return [{ ...asset, name: group.name, variants: group.variants }];
  });
}

export function searchAssets(query: string, category: AssetCategory | "all" = "all",
  classId: SoldierClassId | "all" = "all", assets: readonly AssetCatalogEntry[] = ASSET_CATALOG): AssetCatalogEntry[] {
  const normalized = query.trim().toLowerCase();
  const classAssetIds = classId === "all" ? undefined : new Set(getDefaultClassAssetIds(classId));
  return assets.filter((asset) => (category === "all" || asset.category === category) &&
    (!classAssetIds || classAssetIds.has(asset.id)) &&
    (!normalized || asset.name.toLowerCase().includes(normalized) || asset.id.toLowerCase().includes(normalized) ||
      asset.source.toLowerCase().includes(normalized) || asset.category.includes(normalized)));
}
