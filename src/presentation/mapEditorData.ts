import type { SoldierClassId } from "../../shared/soldierClasses.js";
import { ASSET_CATALOG } from "./assetBrowserCatalog.js";
import type { PackVariant } from "../../shared/portablePacks.js";
import { CHECKPOINT_POINT, CHECKPOINT_RULES } from "../../shared/checkpoint.js";
import { components as radarHqComponents } from "../../art/environment/radar-hq/radar-hq.structure.js";
import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import type { StructuralComponent } from "../../shared/structures.js";

export const MAP_FILE_FORMAT_VERSION = 6;

export type GameplayMarkerType = "spawn-point" | "ammo-crate" | "medical-crate" | "objective";
export type MapMarkerConfig =
  | { kind: "spawn-point"; assignment: "inherit" | "team-1" | "team-2" }
  | { kind: "spawn-point"; assignment: "bot"; botTeam: 1 | 2; classId: SoldierClassId }
  | { kind: "ammo-crate"; variant: PackVariant }
  | { kind: "medical-crate"; variant: PackVariant }
  | { kind: "objective"; radius: number; occupancyHeight: number };
export type StructureAttachment = {
  id: string;
  kind: "ammo" | "medical";
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
};
export type StructureGroupData = {
  team: 1 | 2;
  profileId: "radar-hq";
  components: StructuralComponent[];
  attachments: StructureAttachment[];
};
export type MapTeamOwner = 1 | 2 | null;

export type MapObjectData = {
  id: string;
  kind: "asset" | "marker" | "structure-group" | "group";
  name?: string;
  parentId?: string;
  /** undefined inherits from the parent, null explicitly means unassigned. */
  teamOwner?: MapTeamOwner;
  assetId?: string;
  markerType?: GameplayMarkerType;
  markerConfig?: MapMarkerConfig;
  structureGroup?: StructureGroupData;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
};
export type MapBoundsData = { mode: "auto" | "manual"; minX: number; maxX: number; minZ: number; maxZ: number; padding: number };

export type CustomMapData = {
  formatVersion: number;
  id: string;
  name: string;
  objects: MapObjectData[];
  bounds: MapBoundsData;
};

export type MapModeId = "training-range" | "checkpoint" | "base-destruction";
export type MapModeCompatibility = {
  id: MapModeId;
  label: string;
  compatible: boolean;
  missingRequirements: string[];
};

export function createStructureGroupData(team: 1 | 2): StructureGroupData {
  return {
    team,
    profileId: "radar-hq",
    components: radarHqComponents.map((component) => ({
      ...component,
      position: [...component.position] as StructuralComponent["position"],
      size: [...component.size] as StructuralComponent["size"],
    })),
    attachments: [],
  };
}

export function requiresYawOnlyRotation(objects: readonly MapObjectData[], objectId: string): boolean {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const requires = (object: MapObjectData, visited: Set<string>): boolean => {
    if (visited.has(object.id)) return false;
    visited.add(object.id);
    if (object.kind === "structure-group") return true;
    if (object.kind === "asset") {
      return ASSET_CATALOG.some((asset) => asset.id === object.assetId && asset.category === "buildings");
    }
    if (object.kind !== "group") return false;
    return objects.some((child) => child.parentId === object.id && requires(child, visited));
  };
  const object = byId.get(objectId);
  return object ? requires(object, new Set()) : false;
}

export function resolveMapObjectTeam(objects: readonly MapObjectData[], objectId: string): 1 | 2 | null {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const resolve = (object: MapObjectData, visited: Set<string>): 1 | 2 | null => {
    if (visited.has(object.id)) return null;
    visited.add(object.id);
    if (object.teamOwner !== undefined) return object.teamOwner;
    if (object.parentId) {
      const parent = byId.get(object.parentId);
      if (parent) return resolve(parent, visited);
    }
    return object.kind === "structure-group" ? object.structureGroup?.team ?? null : null;
  };
  const object = byId.get(objectId);
  return object ? resolve(object, new Set()) : null;
}

const classIds: readonly SoldierClassId[] = ["assault", "medic", "support", "engineer", "recon"];

export function defaultMarkerConfig(type: GameplayMarkerType): MapMarkerConfig | undefined {
  switch (type) {
    case "spawn-point": return { kind: "spawn-point", assignment: "inherit" };
    case "ammo-crate": return { kind: "ammo-crate", variant: "standard" };
    case "medical-crate": return { kind: "medical-crate", variant: "standard" };
    case "objective": return { kind: "objective", radius: CHECKPOINT_POINT.radius, occupancyHeight: CHECKPOINT_RULES.occupancyHeight };
    default: return undefined;
  }
}

function parseMarkerConfig(type: GameplayMarkerType, value: unknown, index: number): MapMarkerConfig | undefined {
  const fallback = defaultMarkerConfig(type);
  if (value === undefined) return fallback;
  if (!value || typeof value !== "object" || !fallback) {
    throw new Error("Map object " + index + " has an unsupported marker configuration.");
  }
  const config = value as Record<string, unknown>;
  if (config.kind !== type) throw new Error("Map object " + index + " has a mismatched marker configuration.");
  if (type === "spawn-point") {
    if (!["inherit", "team-1", "team-2", "bot"].includes(String(config.assignment))) {
      throw new Error("Map object " + index + " has invalid spawn point settings.");
    }
    if (config.assignment === "bot") {
      if ((config.botTeam !== 1 && config.botTeam !== 2) || !classIds.includes(config.classId as SoldierClassId)) {
        throw new Error("Map object " + index + " has invalid bot-only spawn settings.");
      }
      return { kind: "spawn-point", assignment: "bot", botTeam: config.botTeam, classId: config.classId as SoldierClassId };
    }
    return { kind: "spawn-point", assignment: config.assignment as "inherit" | "team-1" | "team-2" };
  }
  if (type === "ammo-crate" || type === "medical-crate") {
    if (config.variant !== "standard" && config.variant !== "upgraded") {
      throw new Error("Map object " + index + " has an invalid supply variant.");
    }
    return { kind: type, variant: config.variant };
  }
  if (type === "objective") {
    const radius = config.radius;
    const occupancyHeight = config.occupancyHeight;
    if (typeof radius !== "number" || !Number.isFinite(radius) || radius < 0.5 || radius > 50 ||
        typeof occupancyHeight !== "number" || !Number.isFinite(occupancyHeight) || occupancyHeight < 0.5 || occupancyHeight > 10) {
      throw new Error("Map object " + index + " has invalid objective zone dimensions.");
    }
    return { kind: "objective", radius, occupancyHeight };
  }
  return undefined;
}

/**
 * Content validation only. A compatible result means the map contains the
 * authoring data required by that mode; it does not mean the server can load
 * custom maps yet.
 */
export function evaluateMapModeCompatibility(objects: readonly MapObjectData[]): MapModeCompatibility[] {
  const spawnPoints = objects.filter((object) => object.kind === "marker" && object.markerType === "spawn-point");
  const hasTeamSpawn = (team: 1 | 2) => spawnPoints.some((object) => {
    const config = object.markerConfig ?? defaultMarkerConfig("spawn-point");
    if (config?.kind !== "spawn-point" || config.assignment === "bot") return false;
    if (config.assignment === "team-1") return team === 1;
    if (config.assignment === "team-2") return team === 2;
    return object.parentId ? resolveMapObjectTeam(objects, object.parentId) === team : false;
  });
  const markerCount = (type: GameplayMarkerType) =>
    objects.filter((object) => object.kind === "marker" && object.markerType === type).length;
  const requirements = (checks: Array<{ valid: boolean; description: string }>) =>
    checks.filter((check) => !check.valid).map((check) => check.description);

  const hasPlayerSpawn = spawnPoints.some((object) => {
    const config = object.markerConfig ?? defaultMarkerConfig("spawn-point");
    return config?.kind === "spawn-point" && config.assignment !== "bot";
  });
  const trainingMissing = requirements([
    { valid: hasPlayerSpawn, description: "Add at least one player-usable spawn point." },
  ]);
  const checkpointMissing = requirements([
    { valid: hasTeamSpawn(1), description: "Add a Team 1 spawn point (or place one inside a Team 1 group)." },
    { valid: hasTeamSpawn(2), description: "Add a Team 2 spawn point (or place one inside a Team 2 group)." },
    { valid: markerCount("objective") > 0, description: "Add an objective point." },
  ]);
  const buildingObjects = objects.filter((object) =>
    (object.kind === "asset" && AUTHORED_STRUCTURE_PROFILES[object.assetId ?? ""]?.components.some((component) => component.kind !== "pane")) ||
    (object.kind === "structure-group" && (object.structureGroup?.components.some((component) => component.kind !== "pane") ?? false)));
  const baseMissing = requirements([
    { valid: hasTeamSpawn(1), description: "Add a Team 1 spawn point (or place one inside a Team 1 group)." },
    { valid: hasTeamSpawn(2), description: "Add a Team 2 spawn point (or place one inside a Team 2 group)." },
    { valid: buildingObjects.some((object) => resolveMapObjectTeam(objects, object.id) === 1), description: "Assign at least one Blender-authored structural building to Team 1." },
    { valid: buildingObjects.some((object) => resolveMapObjectTeam(objects, object.id) === 2), description: "Assign at least one Blender-authored structural building to Team 2." },
  ]);

  return [
    { id: "training-range", label: "Training Range", compatible: trainingMissing.length === 0, missingRequirements: trainingMissing },
    { id: "checkpoint", label: "Checkpoint", compatible: checkpointMissing.length === 0, missingRequirements: checkpointMissing },
    { id: "base-destruction", label: "Base Destruction", compatible: baseMissing.length === 0, missingRequirements: baseMissing },
  ];
}

export function createEmptyMap(name = "Untitled Map"): CustomMapData {
  return {
    formatVersion: MAP_FILE_FORMAT_VERSION,
    id: crypto.randomUUID(),
    name,
    objects: [],
    bounds: { mode: "auto", minX: -25, maxX: 25, minZ: -25, maxZ: 25, padding: 20 },
  };
}

function isVector3(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 &&
    value.every((part) => typeof part === "number" && Number.isFinite(part));
}

export function parseCustomMap(value: unknown): CustomMapData {
  if (!value || typeof value !== "object") throw new Error("Map file must contain a JSON object.");
  const candidate = value as Record<string, unknown>;
  if (candidate.formatVersion !== 1 && candidate.formatVersion !== 2 && candidate.formatVersion !== 3 && candidate.formatVersion !== 4 && candidate.formatVersion !== 5 && candidate.formatVersion !== MAP_FILE_FORMAT_VERSION) {
    throw new Error("Unsupported map file version. Expected version 1, 2, 3, 4, 5 or " + MAP_FILE_FORMAT_VERSION + ".");
  }
  if (typeof candidate.id !== "string" || !candidate.id.trim() ||
      typeof candidate.name !== "string" || !candidate.name.trim() ||
      !Array.isArray(candidate.objects)) {
    throw new Error("Map metadata or object list is invalid.");
  }
  const rawBounds = candidate.bounds;
  let bounds: MapBoundsData = { mode: "auto", minX: -25, maxX: 25, minZ: -25, maxZ: 25, padding: 20 };
  if (rawBounds !== undefined) {
    if (!rawBounds || typeof rawBounds !== "object") throw new Error("Map bounds are invalid.");
    const value = rawBounds as Record<string, unknown>;
    const numbers = [value.minX, value.maxX, value.minZ, value.maxZ, value.padding];
    if ((value.mode !== "auto" && value.mode !== "manual") ||
        numbers.some((part) => typeof part !== "number" || !Number.isFinite(part)) ||
        (value.minX as number) >= (value.maxX as number) ||
        (value.minZ as number) >= (value.maxZ as number) ||
        (value.padding as number) < 0 || (value.padding as number) > 500 ||
        (value.maxX as number) - (value.minX as number) > 10000 ||
        (value.maxZ as number) - (value.minZ as number) > 10000) {
      throw new Error("Map bounds contain invalid dimensions or padding.");
    }
    bounds = { mode: value.mode, minX: value.minX as number, maxX: value.maxX as number,
      minZ: value.minZ as number, maxZ: value.maxZ as number, padding: value.padding as number };
  }
  const objects = candidate.objects.map((item, index): MapObjectData => {
    if (!item || typeof item !== "object") throw new Error("Map object " + index + " is invalid.");
    const object = item as Record<string, unknown>;
    if (typeof object.id !== "string" || !object.id ||
        (object.kind !== "asset" && object.kind !== "marker" && object.kind !== "structure-group" && object.kind !== "group") ||
        !isVector3(object.position) || !isVector3(object.rotation) || !isVector3(object.scale)) {
      throw new Error("Map object " + index + " has invalid identity or transforms.");
    }
    if (object.kind === "asset" && (typeof object.assetId !== "string" || !object.assetId)) {
      throw new Error("Map object " + index + " is missing its asset identifier.");
    }
    if (object.kind === "group" && (typeof object.name !== "string" || !object.name.trim())) {
      throw new Error("Map object " + index + " has an invalid group name.");
    }
    if (object.parentId !== undefined && (typeof object.parentId !== "string" || !object.parentId.trim())) {
      throw new Error("Map object " + index + " has an invalid parent group identifier.");
    }
    if (object.teamOwner !== undefined && object.teamOwner !== null && object.teamOwner !== 1 && object.teamOwner !== 2) {
      throw new Error("Map object " + index + " has invalid team ownership.");
    }
    const legacySpawnType = object.kind === "marker" ? object.markerType : undefined;
    const legacySpawnConfig = object.markerConfig && typeof object.markerConfig === "object"
      ? object.markerConfig as Record<string, unknown> : undefined;
    const markerType = object.kind !== "marker" ? undefined :
      legacySpawnType === "player-spawn" || legacySpawnType === "team-1-spawn" ||
      legacySpawnType === "team-2-spawn" || legacySpawnType === "bot-spawn" ? "spawn-point" :
      object.markerType as GameplayMarkerType;
    const markerTypes: GameplayMarkerType[] = ["spawn-point", "ammo-crate", "medical-crate", "objective"];
    if (object.kind === "marker" && !markerTypes.includes(markerType as GameplayMarkerType)) {
      throw new Error("Map object " + index + " has an unsupported gameplay marker type.");
    }
    let rawMarkerConfig: unknown = object.markerConfig;
    if (legacySpawnType === "player-spawn") rawMarkerConfig = { kind: "spawn-point", assignment: "inherit" };
    if (legacySpawnType === "team-1-spawn") rawMarkerConfig = { kind: "spawn-point", assignment: "team-1" };
    if (legacySpawnType === "team-2-spawn") rawMarkerConfig = { kind: "spawn-point", assignment: "team-2" };
    if (legacySpawnType === "bot-spawn") rawMarkerConfig = {
      kind: "spawn-point", assignment: "bot",
      botTeam: legacySpawnConfig?.team === 2 ? 2 : 1,
      classId: classIds.includes(legacySpawnConfig?.classId as SoldierClassId) ? legacySpawnConfig?.classId : "assault",
    };
    const markerConfig = markerType ? parseMarkerConfig(markerType, rawMarkerConfig, index) : undefined;
    let structureGroup: StructureGroupData | undefined;
    if (object.kind === "structure-group") {
      if (object.assetId !== "radar-hq") throw new Error("Map object " + index + " has an unsupported HQ visual asset.");
      const group = object.structureGroup as Record<string, unknown> | undefined;
      if (!group || (group.team !== 1 && group.team !== 2) || group.profileId !== "radar-hq" ||
          !Array.isArray(group.components) || group.components.length === 0 || !Array.isArray(group.attachments)) {
        throw new Error("Map object " + index + " has invalid HQ structure group data.");
      }
      const components = group.components as StructuralComponent[];
      const componentIds = new Set<string>();
      for (const component of components) {
        if (!component || typeof component.id !== "string" || !component.id.trim() || componentIds.has(component.id) ||
            !["wall", "roof", "support", "pane"].includes(component.kind) ||
            !Array.isArray(component.position) || !isVector3(component.position) ||
            !Array.isArray(component.size) || !isVector3(component.size) || component.size.some((part) => part <= 0) ||
            typeof component.materialId !== "string" || !component.materialId.trim() ||
            typeof component.maxIntegrity !== "number" || !Number.isFinite(component.maxIntegrity) || component.maxIntegrity <= 0 ||
            typeof component.anchored !== "boolean" ||
            (component.roll !== undefined && (typeof component.roll !== "number" || !Number.isFinite(component.roll)))) {
          throw new Error("Map object " + index + " has invalid HQ structural component data.");
        }
        componentIds.add(component.id);
      }
      const attachments = group.attachments.map((attachment, attachmentIndex): StructureAttachment => {
        if (!attachment || typeof attachment !== "object") throw new Error("Map object " + index + " has an invalid HQ attachment.");
        const item = attachment as Record<string, unknown>;
        if (typeof item.id !== "string" || !item.id.trim() ||
            (item.kind !== "ammo" && item.kind !== "medical") ||
            !isVector3(item.position) || !isVector3(item.rotation) || !isVector3(item.scale) ||
            item.scale.some((part) => part === 0)) {
          throw new Error("Map object " + index + " has invalid HQ attachment " + attachmentIndex + ".");
        }
        return { id: item.id, kind: item.kind, position: [...item.position] as [number, number, number],
          rotation: [...item.rotation] as [number, number, number], scale: [...item.scale] as [number, number, number] };
      });
      if (new Set(attachments.map((item) => item.id)).size !== attachments.length) {
        throw new Error("Map object " + index + " has duplicate HQ attachment ids.");
      }
      structureGroup = { team: group.team, profileId: "radar-hq", components: components.map((part) => ({
        ...part, position: [...part.position] as StructuralComponent["position"], size: [...part.size] as StructuralComponent["size"],
      })), attachments };
    }
    const teamOwner = object.teamOwner !== undefined ? object.teamOwner as MapTeamOwner :
      object.kind === "structure-group" && !object.parentId ? structureGroup?.team : undefined;
    return {
      id: object.id,
      kind: object.kind as MapObjectData["kind"],
      ...(typeof object.name === "string" ? { name: object.name } : {}),
      ...(typeof object.parentId === "string" ? { parentId: object.parentId } : {}),
      ...(teamOwner !== undefined ? { teamOwner } : {}),
      ...(object.kind === "asset" ? { assetId: object.assetId as string } :
        object.kind === "marker" ? { markerType, ...(markerConfig ? { markerConfig } : {}) } :
          object.kind === "structure-group" ? { assetId: object.assetId as string, structureGroup } : {}),
      position: [...object.position] as [number, number, number],
      rotation: [...object.rotation] as [number, number, number],
      scale: [...object.scale] as [number, number, number],
    };
  });
  const byId = new Map<string, MapObjectData>();
  for (const object of objects) {
    if (byId.has(object.id)) throw new Error("Map contains duplicate object identifiers.");
    byId.set(object.id, object);
  }
  for (const object of objects) {
    if (!object.parentId) continue;
    const parent = byId.get(object.parentId);
    if (!parent || parent.kind !== "group" || parent.id === object.id) {
      throw new Error("Map object " + object.id + " references an invalid parent group.");
    }
    const visited = new Set<string>([object.id]);
    let cursor: MapObjectData | undefined = parent;
    while (cursor) {
      if (visited.has(cursor.id)) throw new Error("Map group hierarchy contains a cycle.");
      visited.add(cursor.id);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
  }
  // Buildings and groups containing buildings stay upright; older files may contain tilt.
  for (const object of objects) {
    if (!requiresYawOnlyRotation(objects, object.id)) continue;
    object.rotation[0] = 0;
    object.rotation[2] = 0;
  }
  return { formatVersion: MAP_FILE_FORMAT_VERSION, id: candidate.id, name: candidate.name, objects, bounds };
}
