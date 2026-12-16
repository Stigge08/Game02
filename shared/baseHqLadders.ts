import { BASE_BRICKS, BASE_BUILDINGS } from "./baseDestruction.js";
import { brickBounds } from "./fracture.js";
import { PLAYER_BODY_RADIUS } from "./protocol.js";
import type { StructuralComponent } from "./structures.js";

export type HqLadder = {
  id: string;
  x: number;
  z: number;
  top: number;
  deckEdge: number;
  exitX: number;
  supports: readonly number[];
};

function hqLadder(id: string, parts: readonly StructuralComponent[]): HqLadder {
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
  return { id, x, z, top, deckEdge, exitX, supports };
}

export const BASE_HQ_LADDERS = BASE_BUILDINGS
  .filter(({ site }) => site.name === "hq")
  .map(({ id, parts }) => hqLadder(id, parts));

export function nearHqLadder(ladder: HqLadder, feet: { x: number; z: number }): boolean {
  return feet.x >= ladder.exitX - 0.12 && feet.x <= ladder.x + 0.5 && Math.abs(feet.z - ladder.z) < 0.30;
}
