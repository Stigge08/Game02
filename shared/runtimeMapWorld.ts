import { BUILDING_LADDERS } from "./fieldBuildings.js";
import type { Aabb } from "./arena.js";
import { brickAdjacency, brickColliderBounds, BrickIntegrity, fractureMapStructures, type FractureRegion, type Brick } from "./fracture.js";
import { validateRuntimeMap, type RuntimeMapDefinition, type RuntimeMapEntity } from "./runtimeMap.js";
import type { SpawnPoint } from "./spawnPoints.js";
import { BARREL_HEIGHT, BARREL_RADIUS } from "./barrels.js";
import { FIELD_LADDER_ASSET_ID, resolveFieldLadder, type MapLadder } from "./mapLadders.js";
import { transformStructureComponents } from "./structureTransforms.js";

export type RuntimeMapWorld = Readonly<{
  map: RuntimeMapDefinition;
  bricks: readonly Brick[];
  regions: readonly FractureRegion[];
  brickColliders: readonly Aabb[];
  integrity: BrickIntegrity;
  teamByBrick: readonly (1 | 2 | undefined)[];
  teamBrickIds: Readonly<{ 1: readonly number[]; 2: readonly number[] }>;
  teamAllBrickIds: Readonly<{ 1: readonly number[]; 2: readonly number[] }>;
  componentBrickIds: ReadonlyMap<string, ReadonlyMap<string, readonly number[]>>;
  spawnPoints: readonly SpawnPoint[];
  objectives: readonly Extract<RuntimeMapEntity, { kind: "objective" }>[];
  supplies: readonly Extract<RuntimeMapEntity, { kind: "supply" }>[];
  assets: readonly Extract<RuntimeMapEntity, { kind: "asset" }>[];
  ladders: readonly MapLadder[];
  barrels: readonly Readonly<{ id: string; kind: "wooden" | "explosive"; position: readonly [number, number, number]; radius: number; height: number }>[];
}>;

/** Builds isolated, server-owned structural state and collision geometry for one room. */
export function buildRuntimeMapWorld(map: RuntimeMapDefinition): RuntimeMapWorld {
  validateRuntimeMap(map);
  const bricks: Brick[] = [];
  const regions: FractureRegion[] = [];
  const teamByBrick: (1 | 2 | undefined)[] = [];
  const componentBrickIds = new Map<string, ReadonlyMap<string, readonly number[]>>();
  const landingBricks: Brick[] = [];
  for (const entity of map.entities) {
    if (entity.kind !== "structure") continue;
    const components = transformStructureComponents(entity.components, entity.transform);
    const structureBricks = fractureMapStructures(components, bricks.length, regions);
    const componentIds = new Map<string, readonly number[]>();
    for (const component of components) {
      componentIds.set(component.id, structureBricks.filter((brick) => brick.componentId === component.id).map(({ index }) => index));
    }
    componentBrickIds.set(entity.id, componentIds);
    bricks.push(...structureBricks);
    if (entity.profileId !== FIELD_LADDER_ASSET_ID) {
      const embedded = BUILDING_LADDERS.has(entity.profileId);
      for (const brick of structureBricks) {
        if (!embedded || (brick.componentId !== "rail-left" && brick.componentId !== "rail-right")) landingBricks.push(brick);
      }
    }
    for (const brick of structureBricks) teamByBrick.push(entity.team === 1 || entity.team === 2 ? entity.team : undefined);
  }
  const teamAllBrickIds = {
    1: bricks.filter((brick) => teamByBrick[brick.index] === 1).map(({ index }) => index),
    2: bricks.filter((brick) => teamByBrick[brick.index] === 2).map(({ index }) => index),
  };
  const teamBrickIds = {
    1: teamAllBrickIds[1].filter((index) => bricks[index].kind !== "pane"),
    2: teamAllBrickIds[2].filter((index) => bricks[index].kind !== "pane"),
  };
  return {
    map,
    bricks, regions,
    brickColliders: bricks.map(brickColliderBounds),
    integrity: new BrickIntegrity(bricks, brickAdjacency(bricks)),
    teamByBrick,
    teamBrickIds,
    teamAllBrickIds,
    componentBrickIds,
    spawnPoints: map.entities.flatMap((entity) => entity.kind === "spawn-point" ? [entity.spawn] : []),
    objectives: map.entities.filter((entity): entity is Extract<RuntimeMapEntity, { kind: "objective" }> => entity.kind === "objective"),
    supplies: map.entities.filter((entity): entity is Extract<RuntimeMapEntity, { kind: "supply" }> => entity.kind === "supply"),
    assets: map.entities.filter((entity): entity is Extract<RuntimeMapEntity, { kind: "asset" }> => entity.kind === "asset"),
    ladders: map.entities.flatMap((entity) => {
      if (entity.kind !== "structure") return [];
      const anchors = BUILDING_LADDERS.get(entity.profileId);
      if (!anchors && entity.profileId !== FIELD_LADDER_ASSET_ID) return [];
      const parts = componentBrickIds.get(entity.id)!;
      const rails = [...(parts.get("rail-left") ?? []), ...(parts.get("rail-right") ?? [])];
      const ladder = resolveFieldLadder(entity.id, entity.transform, rails, landingBricks, map.bounds, anchors);
      return ladder ? [ladder] : [];
    }),
    barrels: map.entities.flatMap((entity) => {
      if (entity.kind !== "asset" || (entity.assetId !== "barrel-wooden" && entity.assetId !== "barrel-explosive")) return [];
      const [sx, sy, sz] = entity.transform.scale.map(Math.abs);
      const height = BARREL_HEIGHT * sy;
      return [{
        id: entity.id,
        kind: entity.assetId === "barrel-explosive" ? "explosive" as const : "wooden" as const,
        position: [entity.transform.position[0], entity.transform.position[1] + height / 2, entity.transform.position[2]] as const,
        radius: BARREL_RADIUS * Math.max(sx, sz),
        height,
      }];
    }),
  };
}
