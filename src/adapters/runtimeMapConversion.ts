import { AUTHORED_ASSET_IDS } from "../../shared/authoredAssetIds.js";
import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import { FIELD_LADDER_ASSET_ID } from "../../shared/mapLadders.js";
import {
  defaultMarkerConfig,
  evaluateMapModeCompatibility,
  mapAssetRequiresYaw,
  parseCustomMap,
  resolveMapObjectTeam,
  resolveMapSpawnPoint,
  type CustomMapData,
  type MapObjectData,
  type MapModeCompatibility,
} from "../presentation/mapEditorData.js";
import type { RuntimeMapDefinition, RuntimeMapEntity, RuntimeMapMode, RuntimeMapTransform } from "../../shared/runtimeMap.js";
import { RUNTIME_MAP_LIMITS, validateRuntimeMap } from "../../shared/runtimeMap.js";
import { sampleMapTerrainHeight, type MapTerrainData } from "../../shared/mapTerrain.js";
import { validateRuntimeMapEligibility } from "../../shared/runtimeMapEligibility.js";

const encoder = new TextEncoder();

export function evaluateMapPlayability(map: CustomMapData): MapModeCompatibility[] {
  let exported: CustomMapData;
  try {
    const json = JSON.stringify(map, null, 2);
    if (encoder.encode(json).byteLength > RUNTIME_MAP_LIMITS.maxSerializedBytes) {
      throw new Error("Map file exceeds the configured size limit. Remove objects or shorten labels before testing it in Deploy.");
    }
    exported = parseCustomMap(JSON.parse(json));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return evaluateMapModeCompatibility([]).map((mode) => ({ ...mode, missingRequirements: [message] }));
  }
  return evaluateMapModeCompatibility(exported.objects).map((mode) => {
    if (!mode.compatible) return mode;
    try {
      convertCustomMapToRuntime(exported, mode.id);
      return mode;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ...mode, compatible: false, missingRequirements: [message] };
    }
  });
}

/**
 * Converts the editor's versioned authoring document into the stable shared runtime contract.
 * Groups remain organizational parents; editor object transforms are stored in world space.
 */
export function convertCustomMapToRuntime(map: CustomMapData, mode: RuntimeMapMode): RuntimeMapDefinition {
  const entities: RuntimeMapEntity[] = [];
  for (const object of map.objects) {
    const converted = convertObject(object, map.objects, mode);
    if (Array.isArray(converted)) entities.push(...converted);
    else if (converted) entities.push(converted);
    if (object.kind === "structure-group" && object.structureGroup) {
      for (const attachment of object.structureGroup.attachments) {
        entities.push({
          id: object.id + ":" + attachment.id,
          kind: "supply",
          supplyType: attachment.kind,
          variant: "standard",
          visualAsset: "supply-locker",
          transform: { position: [...attachment.position], rotation: [...attachment.rotation], scale: [...attachment.scale] },
          team: resolveMapObjectTeam(map.objects, object.id),
          parentId: object.parentId,
          attachmentParentId: object.id,
        });
      }
    }
  }

  if (map.terrain) {
    for (let index = 0; index < entities.length; index += 1) entities[index] = applyTerrainElevation(entities[index], map.terrain);
  }

  const definition: RuntimeMapDefinition = {
    formatVersion: 1,
    id: map.id,
    name: map.name,
    mode,
    bounds: { minX: map.bounds.minX, maxX: map.bounds.maxX, minZ: map.bounds.minZ, maxZ: map.bounds.maxZ },
    ...(map.terrain ? { terrain: map.terrain } : {}),
    entities,
  };
  validateRuntimeMap(definition);
  validateRuntimeMapEligibility(definition);
  if (encoder.encode(JSON.stringify(definition)).byteLength > RUNTIME_MAP_LIMITS.maxSerializedBytes) {
    throw new Error("Converted map exceeds the configured size limit. Remove objects or shorten labels before testing it in Deploy.");
  }
  return definition;
}

/** Adds sampled ground elevation to each world-space entity anchor before runtime use. */
function applyTerrainElevation(entity: RuntimeMapEntity, terrain: MapTerrainData): RuntimeMapEntity {
  const heightAt = (x: number, z: number): number => {
    const height = sampleMapTerrainHeight(terrain, x, z);
    if (height === undefined) throw new Error(`Map entity "${entity.id}" is outside the authored terrain footprint and has no ground height.`);
    return height;
  };
  const elevate = (position: readonly [number, number, number]): readonly [number, number, number] =>
    [position[0], position[1] + heightAt(position[0], position[2]), position[2]];
  if ("transform" in entity) return { ...entity, transform: { ...entity.transform, position: elevate(entity.transform.position) } };
  if (entity.kind === "spawn-point") return { ...entity, spawn: { ...entity.spawn, position: {
    x: entity.spawn.position.x, y: entity.spawn.position.y + heightAt(entity.spawn.position.x, entity.spawn.position.z),
    z: entity.spawn.position.z,
  } } };
  if (entity.kind === "objective") return { ...entity, position: elevate(entity.position) };
  return entity;
}

function resolveStructuralParentId(objects: readonly MapObjectData[], parentId?: string): string | undefined {
  let currentId = parentId;
  while (currentId) {
    const parent = objects.find((object) => object.id === currentId);
    if (!parent) return undefined;
    if (parent.kind === "structure-group") return parent.id;
    if (parent.kind === "asset" && AUTHORED_STRUCTURE_PROFILES[parent.assetId ?? ""]) return parent.id + ":structure";
    currentId = parent.parentId;
  }
  return undefined;
}

function convertObject(
  object: MapObjectData,
  objects: readonly MapObjectData[],
  mode: RuntimeMapMode,
): RuntimeMapEntity | RuntimeMapEntity[] | undefined {
  if (object.kind === "group") {
    return {
      id: object.id, kind: "group",
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      parentId: object.parentId, team: resolveMapObjectTeam(objects, object.id),
    };
  }
  if (object.kind === "asset") {
    const assetId = object.assetId ?? "";
    const hasArt = AUTHORED_ASSET_IDS.has(assetId);
    const profile = Object.hasOwn(AUTHORED_STRUCTURE_PROFILES, assetId) ? AUTHORED_STRUCTURE_PROFILES[assetId] : undefined;
    if (!hasArt && !profile) throw new Error("Map references an unavailable authored asset: " + object.assetId);
    const resolvedTeam = resolveMapObjectTeam(objects, object.id);
    const team = profile && (mode !== "base-destruction" || profile.id === FIELD_LADDER_ASSET_ID) ? null : resolvedTeam;
    const transform: RuntimeMapTransform = { position: [...object.position], rotation: [...object.rotation], scale: [...object.scale] };
    if (assetId === "supply-locker") return {
      id: object.id, kind: "supply", supplyType: "ammo", variant: "standard", visualAsset: assetId,
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      transform, parentId: object.parentId, team,
    };
    const assetEntity: RuntimeMapEntity = {
      id: object.id, kind: "asset", assetId,
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      transform, parentId: object.parentId, team, rotationConstraint: mapAssetRequiresYaw(assetId) ? "yaw" : "free",
    };
    if (!profile) return assetEntity;
    const structureEntity: RuntimeMapEntity = {
      id: object.id + ":structure", kind: "structure", profileId: profile.id,
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      transform: { position: [...object.position], rotation: [0, object.rotation[1], 0], scale: [...object.scale] },
      parentId: object.parentId, team,
      ...(hasArt ? { visualEntityId: object.id } : {}),
      components: profile.components.map((component) => ({
        ...component, position: [...component.position], size: [...component.size],
      })),
    };
    return hasArt ? [assetEntity, structureEntity] : structureEntity;
  }
  if (object.kind === "structure-group") {
    const group = object.structureGroup;
    if (!group) throw new Error("Map structure group is missing structural data: " + object.id);
    const visualId = object.id + ":visual";
    // Training Range and Checkpoint structures are neutral; only Base Destruction assigns base ownership.
    const team = mode === "base-destruction"
      ? resolveMapObjectTeam(objects, object.id)
      : null;
    const transform: RuntimeMapTransform = {
      position: [...object.position], rotation: [0, object.rotation[1], 0], scale: [...object.scale],
    };
    const visual: RuntimeMapEntity = {
      id: visualId, kind: "asset", assetId: group.profileId,
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      transform, parentId: object.parentId, team, rotationConstraint: "yaw",
    };
    const structure: RuntimeMapEntity = {
      id: object.id,
      kind: "structure",
      profileId: group.profileId,
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      transform,
      parentId: object.parentId,
      team,
      visualEntityId: visualId,
      components: group.components.map((component) => ({
        ...component,
        position: [...component.position],
        size: [...component.size],
      })),
    };
    return [visual, structure];
  }
  const type = object.markerType ?? "spawn-point";
  const config = object.markerConfig ?? defaultMarkerConfig(type);
  if (!config) throw new Error("Map marker is missing configuration: " + object.id);
  if (type === "spawn-point" && config.kind === "spawn-point") {
    return {
      id: object.id,
      kind: "spawn-point",
      parentId: object.parentId,
      spawn: resolveMapSpawnPoint(object, config, objects),
    };
  }
  if ((type === "ammo-crate" || type === "medical-crate") &&
      (config.kind === "ammo-crate" || config.kind === "medical-crate")) {
    return {
      id: object.id,
      kind: "supply",
      supplyType: type === "ammo-crate" ? "ammo" : "medical",
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      variant: config.variant,
      transform: { position: [...object.position], rotation: [...object.rotation], scale: [...object.scale] },
      team: resolveMapObjectTeam(objects, object.id),
      parentId: object.parentId,
      attachmentParentId: resolveStructuralParentId(objects, object.parentId),
    };
  }
  if (type === "objective" && config.kind === "objective") {
    return {
      id: object.id,
      kind: "objective",
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      position: [...object.position],
      radius: config.radius,
      occupancyHeight: config.occupancyHeight,
      parentId: object.parentId,
    };
  }
  throw new Error("Unsupported marker configuration on map object: " + object.id);
}
