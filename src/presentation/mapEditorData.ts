import type { SoldierClassId } from "../../shared/soldierClasses.js";
import type { PackVariant } from "../../shared/portablePacks.js";
import { CHECKPOINT_POINT, CHECKPOINT_RULES } from "../../shared/checkpoint.js";

export const MAP_FILE_FORMAT_VERSION = 2;

export type GameplayMarkerType = "player-spawn" | "team-1-spawn" | "team-2-spawn" | "bot-spawn" | "ammo-crate" | "medical-crate" | "objective";
export type MapMarkerConfig =
  | { kind: "bot-spawn"; team: 1 | 2; classId: SoldierClassId }
  | { kind: "ammo-crate"; variant: PackVariant }
  | { kind: "medical-crate"; variant: PackVariant }
  | { kind: "objective"; radius: number; occupancyHeight: number };
export type MapObjectData = {
  id: string;
  kind: "asset" | "marker";
  assetId?: string;
  markerType?: GameplayMarkerType;
  markerConfig?: MapMarkerConfig;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
};
export type CustomMapData = {
  formatVersion: number;
  id: string;
  name: string;
  objects: MapObjectData[];
};

export type MapModeId = "training-range" | "checkpoint" | "base-destruction";
export type MapModeCompatibility = {
  id: MapModeId;
  label: string;
  compatible: boolean;
  missingRequirements: string[];
};

const classIds: readonly SoldierClassId[] = ["assault", "medic", "support", "engineer", "recon"];

export function defaultMarkerConfig(type: GameplayMarkerType): MapMarkerConfig | undefined {
  switch (type) {
    case "bot-spawn": return { kind: "bot-spawn", team: 1, classId: "assault" };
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
  if (type === "bot-spawn") {
    if ((config.team !== 1 && config.team !== 2) || !classIds.includes(config.classId as SoldierClassId)) {
      throw new Error("Map object " + index + " has invalid bot spawn settings.");
    }
    return { kind: "bot-spawn", team: config.team, classId: config.classId as SoldierClassId };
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
  const markerCount = (type: GameplayMarkerType) =>
    objects.filter((object) => object.kind === "marker" && object.markerType === type).length;
  const requirements = (checks: Array<{ valid: boolean; description: string }>) =>
    checks.filter((check) => !check.valid).map((check) => check.description);

  const trainingMissing = requirements([
    { valid: markerCount("player-spawn") > 0, description: "Add at least one Player spawn." },
  ]);
  const checkpointMissing = requirements([
    { valid: markerCount("team-1-spawn") > 0, description: "Add a Team 1 spawn." },
    { valid: markerCount("team-2-spawn") > 0, description: "Add a Team 2 spawn." },
    { valid: markerCount("objective") > 0, description: "Add an objective point." },
  ]);
  const baseMissing = requirements([
    { valid: markerCount("team-1-spawn") > 0, description: "Add a Team 1 spawn." },
    { valid: markerCount("team-2-spawn") > 0, description: "Add a Team 2 spawn." },
    { valid: false, description: "Team-owned destructible HQ structures are not supported by the current map format yet." },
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
  };
}

function isVector3(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 &&
    value.every((part) => typeof part === "number" && Number.isFinite(part));
}

export function parseCustomMap(value: unknown): CustomMapData {
  if (!value || typeof value !== "object") throw new Error("Map file must contain a JSON object.");
  const candidate = value as Record<string, unknown>;
  if (candidate.formatVersion !== 1 && candidate.formatVersion !== MAP_FILE_FORMAT_VERSION) {
    throw new Error("Unsupported map file version. Expected version 1 or " + MAP_FILE_FORMAT_VERSION + ".");
  }
  if (typeof candidate.id !== "string" || !candidate.id.trim() ||
      typeof candidate.name !== "string" || !candidate.name.trim() ||
      !Array.isArray(candidate.objects)) {
    throw new Error("Map metadata or object list is invalid.");
  }
  const objects = candidate.objects.map((item, index): MapObjectData => {
    if (!item || typeof item !== "object") throw new Error("Map object " + index + " is invalid.");
    const object = item as Record<string, unknown>;
    if (typeof object.id !== "string" || !object.id ||
        (object.kind !== "asset" && object.kind !== "marker") ||
        !isVector3(object.position) || !isVector3(object.rotation) || !isVector3(object.scale)) {
      throw new Error("Map object " + index + " has invalid identity or transforms.");
    }
    if (object.kind === "asset" && (typeof object.assetId !== "string" || !object.assetId)) {
      throw new Error("Map object " + index + " is missing its asset identifier.");
    }
    const markerTypes: GameplayMarkerType[] = ["player-spawn", "team-1-spawn", "team-2-spawn", "bot-spawn", "ammo-crate", "medical-crate", "objective"];
    if (object.kind === "marker" && !markerTypes.includes(object.markerType as GameplayMarkerType)) {
      throw new Error("Map object " + index + " has an unsupported gameplay marker type.");
    }
    const markerType = object.kind === "marker" ? object.markerType as GameplayMarkerType : undefined;
    const markerConfig = markerType ? parseMarkerConfig(markerType, object.markerConfig, index) : undefined;
    return {
      id: object.id,
      kind: object.kind,
      ...(object.kind === "asset" ? { assetId: object.assetId as string } : { markerType, ...(markerConfig ? { markerConfig } : {}) }),
      position: [...object.position] as [number, number, number],
      rotation: [...object.rotation] as [number, number, number],
      scale: [...object.scale] as [number, number, number],
    };
  });
  return { formatVersion: MAP_FILE_FORMAT_VERSION, id: candidate.id, name: candidate.name, objects };
}
