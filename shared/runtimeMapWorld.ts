import type { Aabb } from "./arena.js";
import { brickAdjacency, brickColliderBounds, BrickIntegrity, fractureMapStructures, type Brick } from "./fracture.js";
import { validateRuntimeMap, type RuntimeMapDefinition, type RuntimeMapEntity } from "./runtimeMap.js";
import type { SpawnPoint } from "./spawnPoints.js";
import type { StructuralComponent } from "./structures.js";
import { BARREL_HEIGHT, BARREL_RADIUS } from "./barrels.js";

export type RuntimeMapWorld = Readonly<{
  map: RuntimeMapDefinition;
  bricks: readonly Brick[];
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
  barrels: readonly Readonly<{ id: string; kind: "wooden" | "explosive"; position: readonly [number, number, number]; radius: number; height: number }>[];
}>;

function transformStructureComponents(
  components: readonly StructuralComponent[],
  transform: Extract<RuntimeMapEntity, { kind: "structure" }>["transform"],
): StructuralComponent[] {
  const [tx, ty, tz] = transform.position;
  const [sx, sy, sz] = transform.scale;
  const yaw = transform.rotation[1];
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  return components.map((component) => {
    const localX = component.position[0] * sx;
    const localY = component.position[1] * sy;
    const localZ = component.position[2] * sz;
    return {
      ...component,
      position: [
        tx + localX * cos + localZ * sin,
        ty + localY,
        tz - localX * sin + localZ * cos,
      ] as StructuralComponent["position"],
      size: [
        component.size[0] * Math.abs(sx),
        component.size[1] * Math.abs(sy),
        component.size[2] * Math.abs(sz),
      ] as StructuralComponent["size"],
      yaw: yaw + (component.yaw ?? 0),
    };
  });
}

/** Builds isolated, server-owned structural state and collision geometry for one room. */
export function buildRuntimeMapWorld(map: RuntimeMapDefinition): RuntimeMapWorld {
  validateRuntimeMap(map);
  const bricks: Brick[] = [];
  const teamByBrick: (1 | 2 | undefined)[] = [];
  const componentBrickIds = new Map<string, ReadonlyMap<string, readonly number[]>>();
  for (const entity of map.entities) {
    if (entity.kind !== "structure") continue;
    const components = transformStructureComponents(entity.components, entity.transform);
    const structureBricks = fractureMapStructures(components, bricks.length);
    const componentIds = new Map<string, readonly number[]>();
    for (const component of components) {
      componentIds.set(component.id, structureBricks.filter((brick) => brick.componentId === component.id).map(({ index }) => index));
    }
    componentBrickIds.set(entity.id, componentIds);
    bricks.push(...structureBricks);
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
    bricks,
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
