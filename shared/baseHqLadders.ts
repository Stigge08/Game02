import { BASE_BRICKS, BASE_BUILDINGS, BASE_FIELD_LADDER_PLACEMENTS } from "./baseDestruction.js";
import { brickBounds } from "./fracture.js";
import { resolveFieldLadder, type MapLadder } from "./mapLadders.js";
import { PLAYER_BODY_RADIUS } from "./protocol.js";
import type { StructuralComponent } from "./structures.js";

function hqLadder(id: string, parts: readonly StructuralComponent[]): MapLadder {
  const part = (name: string) => {
    const component = parts.find((value) => value.id === `${id}-${name}`);
    if (!component) throw new Error(`Missing ${id} ladder geometry: ${name}`);
    return component;
  };
  const north = part("office-ladder-north-rail");
  const south = part("office-ladder-south-rail");
  const roof = part("office-roof");
  const { maxX: deckEdge, maxY: top } = brickBounds(roof);
  const z = (north.position[2] + south.position[2]) / 2;
  const x = brickBounds(north).maxX + PLAYER_BODY_RADIUS + 0.04;
  const exitX = deckEdge - PLAYER_BODY_RADIUS - 0.04;
  const supports = BASE_BRICKS.filter((brick) => {
    if (brick.componentId === north.id || brick.componentId === south.id) return true;
    if (brick.componentId !== roof.id) return false;
    const { minX, maxX, minZ, maxZ } = brickBounds(brick);
    return exitX + PLAYER_BODY_RADIUS > minX && exitX - PLAYER_BODY_RADIUS < maxX &&
      z + PLAYER_BODY_RADIUS > minZ && z - PLAYER_BODY_RADIUS < maxZ;
  }).map(({ index }) => index);
  return { id, mount: { x, y: 0, z }, exit: { x: exitX, y: top, z },
    outward: { x: 1, z: 0 }, edgeDistance: deckEdge - x, supports };
}

export const BASE_HQ_LADDERS = BASE_BUILDINGS
  .filter(({ site }) => site.name === "hq")
  .map(({ id, parts }) => hqLadder(id, parts));

export const BASE_DESTRUCTION_LADDERS = [...BASE_HQ_LADDERS, ...BASE_FIELD_LADDER_PLACEMENTS.map(({ id, roofId, transform, components }) => {
  const componentIds = new Set(components.map((component) => component.id));
  const rails = BASE_BRICKS.filter((brick) => componentIds.has(brick.componentId)).map(({ index }) => index);
  const ladder = resolveFieldLadder(id, transform, rails, BASE_BRICKS.filter((brick) => brick.componentId === roofId));
  if (!ladder?.landingSupports?.length) throw new Error(`Missing Field Ladder landing: ${id}`);
  return ladder;
})];
