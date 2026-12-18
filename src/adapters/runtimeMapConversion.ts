import { ASSET_CATALOG } from "../presentation/assetBrowserCatalog.js";
import { AUTHORED_STRUCTURE_PROFILES } from "../../shared/authoredStructures.js";
import {
  defaultMarkerConfig,
  evaluateMapModeCompatibility,
  resolveMapObjectTeam,
  type CustomMapData,
  type MapObjectData,
} from "../presentation/mapEditorData.js";
import type { RuntimeMapDefinition, RuntimeMapEntity, RuntimeMapMode, RuntimeMapTransform } from "../../shared/runtimeMap.js";
import { validateRuntimeMap } from "../../shared/runtimeMap.js";

/**
 * Converts the editor's versioned authoring document into the stable shared runtime contract.
 * Groups remain organizational parents; editor object transforms are stored in world space.
 */
export function convertCustomMapToRuntime(map: CustomMapData, mode: RuntimeMapMode): RuntimeMapDefinition {
  const compatibility = evaluateMapModeCompatibility(map.objects).find((item) => item.id === mode);
  if (!compatibility?.compatible) {
    throw new Error("Map is not ready for " + mode + ": " +
      (compatibility?.missingRequirements.join(" ") ?? "Unsupported game mode."));
  }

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
          transform: { position: [...attachment.position], rotation: [...attachment.rotation], scale: [...attachment.scale] },
          team: resolveMapObjectTeam(map.objects, object.id),
          parentId: object.parentId,
          attachmentParentId: object.id,
        });
      }
    }
  }

  if (mode === "base-destruction") {
    const structuralTeams = new Set(entities.flatMap((entity) =>
      entity.kind === "structure" && (entity.team === 1 || entity.team === 2) && entity.components.some((component) => component.kind !== "pane") ? [entity.team] : []));
    if (!structuralTeams.has(1) || !structuralTeams.has(2)) {
      throw new Error("Base Destruction runtime maps need structural component data for at least one building owned by each team.");
    }
  }

  const definition: RuntimeMapDefinition = {
    formatVersion: 1,
    id: map.id,
    name: map.name,
    mode,
    bounds: { minX: map.bounds.minX, maxX: map.bounds.maxX, minZ: map.bounds.minZ, maxZ: map.bounds.maxZ },
    entities,
  };
  validateRuntimeMap(definition);
  return definition;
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
    const entry = ASSET_CATALOG.find((asset) => asset.id === object.assetId);
    if (!entry?.url) throw new Error("Map references an unavailable authored GLB asset: " + object.assetId);
    const upright = entry.category === "buildings";
    const profile = AUTHORED_STRUCTURE_PROFILES[object.assetId!];
    const resolvedTeam = resolveMapObjectTeam(objects, object.id);
    // Structure teams drive Base Destruction's team-wide collapse rule only.
    const team = profile && mode !== "base-destruction" ? null : resolvedTeam;
    const transform: RuntimeMapTransform = { position: [...object.position], rotation: [...object.rotation], scale: [...object.scale] };
    const assetEntity: RuntimeMapEntity = {
      id: object.id,
      kind: "asset",
      assetId: object.assetId!,
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      transform,
      parentId: object.parentId,
      team,
      rotationConstraint: upright ? "yaw" : "free",
    };
    if (!profile) return assetEntity;
    const structureEntity: RuntimeMapEntity = {
      id: object.id + ":structure",
      kind: "structure",
      profileId: profile.id,
      ...(object.name?.trim() ? { name: object.name.trim() } : {}),
      transform: {
        position: [...object.position],
        rotation: [0, object.rotation[1], 0],
        scale: [...object.scale],
      },
      parentId: object.parentId,
      team,
      visualEntityId: object.id,
      components: profile.components.map((component) => ({
        ...component,
        position: [...component.position],
        size: [...component.size],
      })),
    };
    return [assetEntity, structureEntity];
  }
  if (object.kind === "structure-group") {
    const group = object.structureGroup;
    if (!group) throw new Error("Map structure group is missing structural data: " + object.id);
    const visualId = object.id + ":visual";
    // Training Range and Checkpoint structures are neutral; only Base Destruction assigns base ownership.
    const team = mode === "base-destruction"
      ? resolveMapObjectTeam(objects, object.id) ?? group.team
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
    const inheritedTeam = object.parentId ? resolveMapObjectTeam(objects, object.parentId) : null;
    return {
      id: object.id,
      kind: "spawn-point",
      parentId: object.parentId,
      spawn: {
        id: object.id,
        position: { x: object.position[0], y: object.position[1], z: object.position[2] },
        assignment: config.assignment === "bot" ? "bot-only" : config.assignment,
        ...(config.assignment === "bot"
          ? { botTeam: config.botTeam, botClassId: config.classId }
          : inheritedTeam === 1 || inheritedTeam === 2 ? { inheritedTeam } : {}),
      },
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
