import { parseAtmosphere, type Atmosphere } from "./atmosphere.js";
import { BUILDING_LADDERS, FIELD_BUILDINGS } from "./fieldBuildings.js";
import type { StructuralComponent } from "./structures.js";
import { getSoldierClassDefinition } from "./soldierClasses.js";
import { AUTHORED_ASSET_IDS } from "./authoredAssetIds.js";
import { FIELD_LADDER_ASSET_ID, FIELD_LADDER_COMPONENTS, MAX_FIELD_LADDERS } from "./mapLadders.js";
import type { SpawnPoint } from "./spawnPoints.js";
import { validateMapTerrain, type MapTerrainData } from "./mapTerrain.js";
import { validateMapWaterBodies, type MapWaterBody } from "./mapWater.js";

export const RUNTIME_MAP_FORMAT_VERSION = 1;
export const RUNTIME_MAP_DEFAULTS = Object.freeze({
  trainingBotTeam: 2 as const,
  trainingBotClassId: "assault" as const,
});

export const RUNTIME_MAP_LIMITS = Object.freeze({
  maxSerializedBytes: 1_048_576,
  maxEntities: 4_096,
  maxIdLength: 128,
  maxNameLength: 96,
  maxBoundsExtent: 10_000,
  maxCoordinateMagnitude: 10_000,
  maxScaleMagnitude: 1_000,
  minScaleMagnitude: 1e-4,
  maxStructuralComponents: 8_192,
  maxBots: 16,
  maxBotsPerTeam: 8,
});

export type RuntimeMapMode = "training-range" | "checkpoint" | "base-destruction";
export type RuntimeMapTransform = Readonly<{
  position: readonly [number, number, number];
  rotation: readonly [number, number, number];
  scale: readonly [number, number, number];
}>;

export type RuntimeMapEntity =
  | Readonly<{ id: string; kind: "group"; name?: string; parentId?: string; team?: 1 | 2 | null }>
  | Readonly<{ id: string; kind: "asset"; assetId: string; name?: string; transform: RuntimeMapTransform; parentId?: string; team?: 1 | 2 | null; rotationConstraint: "free" | "yaw" }>
  | Readonly<{ id: string; kind: "structure"; profileId: string; name?: string; transform: RuntimeMapTransform; parentId?: string; team?: 1 | 2 | null; visualEntityId?: string; components: readonly StructuralComponent[] }>
  | Readonly<{ id: string; kind: "spawn-point"; spawn: SpawnPoint; parentId?: string }>
  | Readonly<{ id: string; kind: "supply"; supplyType: "ammo" | "medical"; variant: "standard" | "upgraded"; visualAsset?: "supply-locker"; name?: string; transform: RuntimeMapTransform; team?: 1 | 2 | null; parentId?: string; attachmentParentId?: string }>
  | Readonly<{ id: string; kind: "objective"; name?: string; position: readonly [number, number, number]; radius: number; occupancyHeight: number; parentId?: string }>;

export type RuntimeMapDefinition = Readonly<{
  formatVersion: 1;
  id: string;
  name: string;
  mode: RuntimeMapMode;
  bounds: Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  atmosphere?: Atmosphere;
  terrain?: MapTerrainData;
  waterBodies?: readonly MapWaterBody[];
  entities: readonly RuntimeMapEntity[];
}>;

export function runtimeMapRoomKey(map: RuntimeMapDefinition | undefined): string {
  if (!map) return "official";
  const serialized = JSON.stringify(map);
  let hash = 0x811c9dc5;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${map.id}:${(hash >>> 0).toString(16)}`;
}


function finiteVector(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
}

function sameVector(a: readonly number[], b: readonly number[]): boolean {
  return a.every((value, index) => value === b[index]);
}

/** Validates the shared map contract before either runtime constructs world state. */
export function validateRuntimeMap(map: RuntimeMapDefinition): void {
  if (!map || typeof map !== "object" || Array.isArray(map) ||
      map.formatVersion !== RUNTIME_MAP_FORMAT_VERSION || typeof map.id !== "string" || !map.id.trim() ||
      map.id.length > RUNTIME_MAP_LIMITS.maxIdLength || typeof map.name !== "string" || !map.name.trim() ||
      map.name.length > RUNTIME_MAP_LIMITS.maxNameLength ||
      !["training-range", "checkpoint", "base-destruction"].includes(map.mode) ||
      !Array.isArray(map.entities) || map.entities.length > RUNTIME_MAP_LIMITS.maxEntities ||
      !map.bounds || typeof map.bounds !== "object" || Array.isArray(map.bounds)) {
    throw new Error("Runtime map metadata or format version is invalid.");
  }
  const { minX, maxX, minZ, maxZ } = map.bounds;
  if (![minX, maxX, minZ, maxZ].every(Number.isFinite) || minX >= maxX || minZ >= maxZ ||
      maxX - minX > RUNTIME_MAP_LIMITS.maxBoundsExtent || maxZ - minZ > RUNTIME_MAP_LIMITS.maxBoundsExtent ||
      [minX, maxX, minZ, maxZ].some((value) => Math.abs(value) > RUNTIME_MAP_LIMITS.maxCoordinateMagnitude)) {
    throw new Error(`Runtime map bounds are invalid. Use Playable Bounds to keep the X/Z edges within +/-${RUNTIME_MAP_LIMITS.maxCoordinateMagnitude} m, with a positive width and depth no larger than ${RUNTIME_MAP_LIMITS.maxBoundsExtent} m.`);
  }
  if (map.atmosphere !== undefined) parseAtmosphere(map.atmosphere);
  if (map.terrain !== undefined) {
    const terrain = validateMapTerrain(map.terrain);
    if (terrain.originX > minX || terrain.originX + terrain.width < maxX || terrain.originZ > minZ || terrain.originZ + terrain.depth < maxZ) {
      throw new Error("Runtime terrain must cover the complete playable map bounds.");
    }
  }
  if (map.waterBodies !== undefined) {
    validateMapWaterBodies(map.waterBodies);
    // The editor normalizes directions. A raw room payload must already be canonical,
    // since the definition itself is used for both room identity and GPU uniforms.
    for (const body of map.waterBodies) {
      for (const wave of body.waves) {
        if (Math.abs(Math.hypot(...wave.direction) - 1) > 1e-6) {
          throw new Error("Runtime water waves require unit directions.");
        }
      }
    }
  }
  const botSpawnCount = map.entities.filter((entity) =>
    !!entity && typeof entity === "object" && entity.kind === "spawn-point" &&
    !!entity.spawn && entity.spawn.assignment === "bot-only").length;
  if (botSpawnCount > RUNTIME_MAP_LIMITS.maxBots) throw new Error("Runtime map exceeds the configured bot spawn limit.");
  const byId = new Map<string, RuntimeMapEntity>();
  const ladderVisuals = new Set<string>();
  let embeddedLadders = 0;
  for (const entity of map.entities) {
    if (!entity || typeof entity !== "object" || Array.isArray(entity) ||
        typeof entity.kind !== "string" ||
        !["group", "asset", "structure", "spawn-point", "supply", "objective"].includes(entity.kind)) {
      throw new Error("Runtime map contains an unsupported entity.");
    }
    if (typeof entity.id !== "string" || !entity.id.trim() || entity.id.length > RUNTIME_MAP_LIMITS.maxIdLength || byId.has(entity.id)) {
      throw new Error("Runtime map entity IDs must be non-empty, bounded and unique.");
    }
    byId.set(entity.id, entity);
    if ("name" in entity && entity.name !== undefined &&
        (typeof entity.name !== "string" || !entity.name.trim() || entity.name.length > RUNTIME_MAP_LIMITS.maxNameLength)) {
      throw new Error("Runtime map entity name is invalid.");
    }
    if ("team" in entity && entity.team !== undefined && entity.team !== null && entity.team !== 1 && entity.team !== 2) {
      throw new Error("Runtime map entity has invalid team ownership.");
    }
    if ("transform" in entity) {
      if (!entity.transform || typeof entity.transform !== "object") throw new Error("Runtime map entity transform is invalid.");
      const { position, rotation, scale } = entity.transform;
      if (!finiteVector(position) || !finiteVector(rotation) || !finiteVector(scale) ||
          [...position, ...rotation].some((part) => Math.abs(part) > RUNTIME_MAP_LIMITS.maxCoordinateMagnitude) ||
          scale.some((part) => !Number.isFinite(part) || Math.abs(part) < RUNTIME_MAP_LIMITS.minScaleMagnitude ||
            Math.abs(part) > RUNTIME_MAP_LIMITS.maxScaleMagnitude)) {
        throw new Error("Runtime map entity transform is invalid.");
      }
      if (entity.kind === "structure" && (Math.abs(rotation[0]) > 1e-6 || Math.abs(rotation[2]) > 1e-6)) {
        throw new Error("Runtime structures must remain upright and rotate around Y only.");
      }
      if (entity.kind === "asset" && entity.rotationConstraint === "yaw" &&
          (Math.abs(rotation[0]) > 1e-6 || Math.abs(rotation[2]) > 1e-6)) {
        throw new Error("Upright building assets must rotate around Y only.");
      }
    }
    if ("position" in entity && !finiteVector(entity.position)) {
      throw new Error("Runtime map entity position is invalid.");
    }
    if (entity.kind === "spawn-point" && (!entity.spawn || typeof entity.spawn !== "object" ||
        typeof entity.spawn.id !== "string" || !entity.spawn.id.trim() || entity.spawn.id.length > RUNTIME_MAP_LIMITS.maxIdLength || !entity.spawn.position || typeof entity.spawn.position !== "object" ||
        !finiteVector([entity.spawn.position.x, entity.spawn.position.y, entity.spawn.position.z]) ||
        !["inherit", "team-1", "team-2", "bot-only"].includes(entity.spawn.assignment) ||
        (entity.spawn.inheritedTeam !== undefined && entity.spawn.inheritedTeam !== 1 && entity.spawn.inheritedTeam !== 2) ||
        (entity.spawn.botTeam !== undefined && entity.spawn.botTeam !== 1 && entity.spawn.botTeam !== 2) ||
        (entity.spawn.botClassId !== undefined && !getSoldierClassDefinition(entity.spawn.botClassId)))) {
      throw new Error("Runtime spawn point data is invalid.");
    }
    if (entity.kind === "asset" && (typeof entity.assetId !== "string" || !AUTHORED_ASSET_IDS.has(entity.assetId) ||
        !["free", "yaw"].includes(entity.rotationConstraint))) throw new Error("Runtime asset ID is invalid.");
    if (entity.kind === "supply" && (!["ammo", "medical"].includes(entity.supplyType) || !["standard", "upgraded"].includes(entity.variant) ||
        (entity.visualAsset !== undefined && entity.visualAsset !== "supply-locker"))) throw new Error("Runtime supply variant or visual asset is invalid.");
    if (entity.kind === "structure") {
      if (typeof entity.profileId !== "string" || !entity.profileId.trim() || entity.profileId.length > RUNTIME_MAP_LIMITS.maxIdLength || !Array.isArray(entity.components) ||
          entity.components.length === 0 || entity.components.length > RUNTIME_MAP_LIMITS.maxStructuralComponents) {
        throw new Error("Runtime structures need a profile and a bounded set of structural components.");
      }
      const componentIds = new Set<string>();
      for (const component of entity.components) {
        if (!component || typeof component !== "object" || typeof component.id !== "string" || !component.id.trim() || component.id.length > RUNTIME_MAP_LIMITS.maxIdLength || componentIds.has(component.id) ||
            !["support", "wall", "roof", "pane"].includes(component.kind) || !finiteVector(component.position) ||
            !finiteVector(component.size) || component.size.some((part: number) => part <= 0) ||
            (typeof component.materialId !== "string" || !component.materialId.trim()) || (component.roll !== undefined && !Number.isFinite(component.roll)) ||
            (component.yaw !== undefined && !Number.isFinite(component.yaw)) ||
            !Number.isFinite(component.maxIntegrity) || component.maxIntegrity <= 0) {
          throw new Error("Runtime structure contains invalid structural components.");
        }
        componentIds.add(component.id);
      }
    }
    if (entity.kind === "objective" && (!Number.isFinite(entity.radius) || entity.radius <= 0 ||
        !Number.isFinite(entity.occupancyHeight) || entity.occupancyHeight <= 0)) {
      throw new Error("Runtime objective dimensions are invalid.");
    }
  }
  for (const entity of byId.values()) {
    if (entity.parentId && !byId.has(entity.parentId)) throw new Error("Runtime map entity references a missing parent.");
    if (entity.kind === "structure" && entity.visualEntityId) {
      const visual = byId.get(entity.visualEntityId);
      if (!visual || visual.kind !== "asset") throw new Error("Structural visuals must reference an authored asset entity.");
    }
    if (entity.kind === "structure" && BUILDING_LADDERS.has(entity.profileId)) {
      const visual = entity.visualEntityId ? byId.get(entity.visualEntityId) : undefined;
      const rails = FIELD_BUILDINGS.get(entity.profileId)!.filter(c => c.id === "rail-left" || c.id === "rail-right");
      if (visual?.kind !== "asset" || visual.assetId !== entity.profileId || entity.transform.scale[1] <= 0 ||
          !sameVector(visual.transform.position, entity.transform.position) ||
          !sameVector(visual.transform.rotation, entity.transform.rotation) ||
          !sameVector(visual.transform.scale, entity.transform.scale) ||
          rails.length !== 2 || !rails.every(rail => entity.components.some(c =>
            c.id === rail.id && c.kind === rail.kind && !c.roll && !c.yaw &&
            sameVector(c.position, rail.position) && sameVector(c.size, rail.size) &&
            c.materialId === rail.materialId && c.maxIntegrity === rail.maxIntegrity && c.anchored === rail.anchored))) {
        throw new Error("Building ladder requires the authored rails and matching visual.");
      }
      embeddedLadders++;
      if (embeddedLadders + ladderVisuals.size > MAX_FIELD_LADDERS) throw new Error("Map exceeds the Field Ladder placement limit.");
    }
    if (entity.kind === "structure" && entity.profileId === FIELD_LADDER_ASSET_ID) {
      const visual = entity.visualEntityId ? byId.get(entity.visualEntityId) : undefined;
      if (visual?.kind !== "asset" || visual.assetId !== FIELD_LADDER_ASSET_ID || visual.rotationConstraint !== "yaw" ||
          ladderVisuals.has(visual.id) || entity.team != null || entity.transform.scale.some((scale) => scale <= 0) ||
          !sameVector(visual.transform.position, entity.transform.position) ||
          !sameVector(visual.transform.rotation, entity.transform.rotation) ||
          !sameVector(visual.transform.scale, entity.transform.scale) ||
          entity.components.length !== FIELD_LADDER_COMPONENTS.length ||
          !FIELD_LADDER_COMPONENTS.every((rail) => entity.components.some((component) =>
            component.id === rail.id && component.kind === rail.kind && component.materialId === rail.materialId &&
            component.maxIntegrity === rail.maxIntegrity && component.anchored === rail.anchored &&
            !component.roll && !component.yaw &&
            sameVector(component.position, rail.position) && sameVector(component.size, rail.size)))) {
        throw new Error("Field Ladder placements must use the authored rails and an upright, positively scaled visual.");
      }
      ladderVisuals.add(visual.id);
      if (embeddedLadders + ladderVisuals.size > MAX_FIELD_LADDERS) throw new Error("Map exceeds the Field Ladder placement limit.");
    }
    if (entity.kind === "supply" && entity.attachmentParentId) {
      const parent = byId.get(entity.attachmentParentId);
      if (!parent || parent.kind !== "structure") throw new Error("Attached supplies must reference a structural parent.");
    }
    const visited = new Set<string>([entity.id]);
    let parentId = entity.parentId;
    while (parentId) {
      if (visited.has(parentId)) throw new Error("Runtime map hierarchy contains a cycle.");
      visited.add(parentId);
      parentId = byId.get(parentId)?.parentId;
    }
  }
  if (map.entities.some((entity) =>
    entity.kind === "asset" && entity.assetId === FIELD_LADDER_ASSET_ID && !ladderVisuals.has(entity.id))) {
    throw new Error("Field Ladder visuals must have a matching authored structure.");
  }
}
