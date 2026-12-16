import {
  brickAdjacency,
  brickBounds,
  connectedGroups,
  fractureMapStructures,
  type Brick,
} from "./fracture.js";
import {
  WINDOW_GLASS_MATERIAL_ID,
  WINDOW_PANE_INTEGRITY,
  type StructuralComponent,
} from "./structures.js";

/** Reusable source-data checks for every authored or kit-built destructible building. */
export function validateBuildingGeometry(
  label: string,
  components: readonly StructuralComponent[],
): string[] {
  const issues: string[] = [];
  const ids = new Set<string>();

  for (const component of components) {
    if (!component.id.trim()) issues.push(`${label}: component has an empty id`);
    if (ids.has(component.id)) issues.push(`${label}: duplicate component id ${component.id}`);
    ids.add(component.id);

    if (![...component.position, ...component.size, component.maxIntegrity,
      ...(component.roll === undefined ? [] : [component.roll])].every(Number.isFinite)) {
      issues.push(`${label}: ${component.id} contains a non-finite value`);
    }
    if (component.size.some((extent) => extent <= 0)) {
      issues.push(`${label}: ${component.id} has a non-positive dimension`);
    }
    if (!component.materialId.trim()) issues.push(`${label}: ${component.id} has no material`);
    if (component.maxIntegrity <= 0) issues.push(`${label}: ${component.id} has no integrity`);
    if (component.kind === "pane" &&
      (component.materialId !== WINDOW_GLASS_MATERIAL_ID || component.maxIntegrity !== WINDOW_PANE_INTEGRITY)) {
      issues.push(`${label}: ${component.id} does not use canonical pane material/integrity`);
    }
  }

  if (components.length === 0) return [...issues, `${label}: building has no structural components`];

  const bricks = fractureMapStructures(components);
  const adjacency = brickAdjacency(bricks);
  const groups = connectedGroups(bricks.map(({ index }) => index), adjacency);
  const groupByBrick = new Map<number, number[]>();
  for (const group of groups) for (const index of group) groupByBrick.set(index, group);

  for (const roof of bricks.filter(({ kind }) => kind === "roof")) {
    const assembly = groupByBrick.get(roof.index);
    if (!assembly?.some((index) => bricks[index].grounded)) {
      issues.push(`${label}: roof component ${roof.componentId} is not connected to a grounded assembly`);
      break;
    }
  }

  return issues;
}

/** Reusable data-integrity checks applied to every playable map's exported brick set. */
export function validateMapBricks(label: string, bricks: readonly Brick[]): string[] {
  const issues: string[] = [];
  if (bricks.length === 0) return [`${label}: map has no destructible geometry`];

  const indexes = new Set<number>();
  const keys = new Set<string>();
  for (const brick of bricks) {
    if (indexes.has(brick.index)) issues.push(`${label}: duplicate brick index ${brick.index}`);
    indexes.add(brick.index);
    if (keys.has(brick.key)) issues.push(`${label}: duplicate brick key ${brick.key}`);
    keys.add(brick.key);
    if (![...brick.position, ...brick.size, brick.maxIntegrity].every(Number.isFinite)) {
      issues.push(`${label}: brick ${brick.key} contains a non-finite value`);
    }
    if (brick.size.some((extent) => extent <= 0) || brick.maxIntegrity <= 0) {
      issues.push(`${label}: brick ${brick.key} has invalid dimensions or integrity`);
    }
    if (!brick.componentId.trim() || !brick.materialId.trim()) {
      issues.push(`${label}: brick ${brick.key} is missing component or material identity`);
    }
  }
  return issues;
}

/** Checks player-sized spawn clearance against the actual map geometry. */
export function validateSpawnClearance(
  label: string,
  bricks: readonly Brick[],
  spawns: readonly { x: number; y: number; z: number }[],
  radius = 0.4,
  height = 1.8,
): string[] {
  const issues: string[] = [];
  const bounds = bricks.map((brick) => ({ brick, bounds: brickBounds(brick) }));
  for (const [spawnIndex, spawn] of spawns.entries()) {
    for (const { brick, bounds: box } of bounds) {
      const overlaps = spawn.x + radius > box.minX && spawn.x - radius < box.maxX &&
        spawn.z + radius > box.minZ && spawn.z - radius < box.maxZ &&
        spawn.y + height > box.minY && spawn.y < box.maxY;
      if (overlaps) {
        issues.push(`${label}: spawn ${spawnIndex} overlaps structural brick ${brick.key}`);
        break;
      }
    }
  }
  return issues;
}
