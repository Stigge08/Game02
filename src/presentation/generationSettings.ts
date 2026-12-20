import { parsePaint, type PaintSettings } from "./biomePainting.js";
import type { MapModeId } from "./mapEditorData.js";

export type ProceduralMapSize = "tiny" | "small" | "medium" | "large" | "huge";
export type ProceduralDensity = "none" | "low" | "medium" | "high";
export type ProceduralTeamLayout = "balanced" | "semi-random" | "fully-random";
export type ProceduralTerrainStyle = "flat" | "lake" | "rolling" | "hilly" | "mountainous";

export type ProceduralMapSettings = {
  organic?: boolean;
  paint?: PaintSettings;
  mode: MapModeId;
  plannedPlayers: number;
  size: ProceduralMapSize;
  buildingDensity: ProceduralDensity;
  teamBuildingCount?: number;
  coverDensity: ProceduralDensity;
  teamLayout: ProceduralTeamLayout;
  settlement?: "auto" | "village" | "urban" | "military";
  terrainStyle: ProceduralTerrainStyle;
  includeLake?: boolean;
  river?: boolean;
  islands?: "single" | "pair";
};

export const SIZE_METRES: Record<ProceduralMapSize, number> = {
  tiny: 160, small: 180, medium: 280, large: 420, huge: 600,
};
export const DENSITY_FACTOR: Record<ProceduralDensity, number> = { none: 0, low: 0.65, medium: 1, high: 1.45 };

export function validateSettings(settings: ProceduralMapSettings): void {
  if (settings.organic !== undefined && typeof settings.organic !== "boolean") throw new Error("Invalid geography setting.");
  if (settings.paint !== undefined) parsePaint(settings.paint);
  if (!["training-range", "checkpoint", "base-destruction"].includes(settings.mode)) {
    throw new Error("Choose a supported game mode.");
  }
  if (!Number.isInteger(settings.plannedPlayers) || settings.plannedPlayers < 2 || settings.plannedPlayers > 64) {
    throw new Error("Planned player count must be between 2 and 64.");
  }
  if (settings.teamBuildingCount !== undefined &&
      (!Number.isInteger(settings.teamBuildingCount) || settings.teamBuildingCount < 1 || settings.teamBuildingCount > 5)) {
    throw new Error("Team building count must be between 1 and 5.");
  }
  if (settings.mode !== "base-destruction" && settings.teamBuildingCount !== undefined) {
    throw new Error("Team building count is only available for Base Destruction.");
  }
  if (!Object.keys(SIZE_METRES).includes(settings.size) || !Object.keys(DENSITY_FACTOR).includes(settings.buildingDensity) ||
      !Object.keys(DENSITY_FACTOR).includes(settings.coverDensity) ||
      !["balanced", "semi-random", "fully-random"].includes(settings.teamLayout)) {
    throw new Error("Map generation settings contain an unsupported option.");
  }
  if (settings.settlement !== undefined && !["auto", "village", "urban", "military"].includes(settings.settlement)) {
    throw new Error("Unsupported settlement layout.");
  }
  if (settings.river !== undefined && (typeof settings.river !== "boolean" ||
      (settings.river && (settings.includeLake || settings.islands || settings.terrainStyle === "lake")))) {
    throw new Error("Choose a river without a lake or islands.");
  }
  if (settings.islands !== undefined && ((settings.islands !== "single" && settings.islands !== "pair") ||
      settings.includeLake || settings.terrainStyle === "lake")) {
    throw new Error("Choose either a lake or an island layout.");
  }
  if (!["flat", "lake", "rolling", "hilly", "mountainous"].includes(settings.terrainStyle) ||
      (settings.includeLake !== undefined && typeof settings.includeLake !== "boolean")) {
    throw new Error("Unsupported terrain settings.");
  }
}

export type GenerationRecord = { version: 1; seed: string; settings: ProceduralMapSettings };

export function parseGeneration(value: unknown): GenerationRecord {
  const record = value as GenerationRecord;
  if (!record || record.version !== 1 || typeof record.seed !== "string" ||
      !record.seed.trim() || record.seed.length > 80 || !record.settings) {
    throw new Error("Invalid generation metadata.");
  }
  validateSettings(record.settings);
  const { mode, plannedPlayers, size, buildingDensity, teamBuildingCount, coverDensity, teamLayout, terrainStyle, includeLake, islands, settlement, river } = record.settings;
  return { version: 1, seed: record.seed.trim(), settings: {
    mode, plannedPlayers, size, buildingDensity, coverDensity, teamLayout, terrainStyle,
    ...(record.settings.organic === undefined ? {} : { organic: record.settings.organic }),
    ...(record.settings.paint === undefined ? {} : { paint: parsePaint(record.settings.paint) }),
    ...(teamBuildingCount === undefined ? {} : { teamBuildingCount }),
    ...(settlement === undefined ? {} : { settlement }),
    ...(river === undefined ? {} : { river }),
    ...(islands === undefined ? {} : { islands }),
    ...(includeLake === undefined ? {} : { includeLake }),
  } };
}
