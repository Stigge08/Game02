export const MAP_FILE_FORMAT_VERSION = 1;

export type GameplayMarkerType = "player-spawn" | "team-1-spawn" | "team-2-spawn" | "bot-spawn" | "ammo-crate" | "medical-crate" | "objective";
export type MapObjectData = {
  id: string;
  kind: "asset" | "marker";
  assetId?: string;
  markerType?: GameplayMarkerType;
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
  if (candidate.formatVersion !== MAP_FILE_FORMAT_VERSION) {
    throw new Error("Unsupported map file version. Expected version " + MAP_FILE_FORMAT_VERSION + ".");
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
    return {
      id: object.id,
      kind: object.kind,
      ...(object.kind === "asset" ? { assetId: object.assetId as string } : { markerType: object.markerType as GameplayMarkerType }),
      position: [...object.position] as [number, number, number],
      rotation: [...object.rotation] as [number, number, number],
      scale: [...object.scale] as [number, number, number],
    };
  });
  return { formatVersion: MAP_FILE_FORMAT_VERSION, id: candidate.id, name: candidate.name, objects };
}
