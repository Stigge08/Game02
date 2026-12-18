import { colors as outpostColors, components as outpost } from "../art/environment/field-outpost/field-outpost.structure.js";
import { colors as hqColors, components as hq } from "../art/environment/radar-hq/radar-hq.structure.js";
import { colors as ladderColors, ladderAnchors } from "../art/environment/field-ladder/field-ladder.structure.js";
import { supplyStationBox } from "./arena.js";
import { SUPPLY_STATION_SIZE } from "./ammoCrate.js";
import { barrel } from "./barrels.js";
import { brickAdjacency, fractureMapStructures } from "./fracture.js";
import { FIELD_LADDER_COMPONENTS } from "./mapLadders.js";
import { TEAMS, type Team } from "./playSession.js";
import type { RuntimeMapTransform } from "./runtimeMap.js";
import { transformStructureComponents } from "./structureTransforms.js";
import type { StructuralComponent } from "./structures.js";

export const BASE_DESTRUCTION_MAP = {
  id: "base-destruction-main",
  name: "Base Destruction Arena (Legacy)",
  description: "Fight through six destructible buildings on each side, from supply outposts to rooftop positions.",
  summary: "2V2 · MIRRORED BASES · STRUCTURAL DESTRUCTION",
  preview: "base-destruction",
} as const;

export const BASE_LOSS_PERCENT = 75;
export const BASE_DRAW = 3;
export const BASE_AUTHORED_COLORS = { ...outpostColors, ...hqColors, ...ladderColors };
const sides = [-1, 1] as const;
const direction = (team: Team) => team === 1 ? -1 : 1;
const point = (x: number, z: number) => ({ x, y: 0, z });

const spawns = (team: Team) => sides.map((side) => point(side * 5, direction(team) * 16));
export const BASE_SPAWNS = { 1: spawns(1), 2: spawns(2) };
export const baseSpawnYaw = (team: number) => team === 1 ? Math.PI : 0;

export function baseBotRoute(team: Team, x: number) {
  const lane = x < 0 ? -7 : 7;
  const side = direction(team);
  return [point(lane, side * 13), point(lane, side * 4), point(lane, -side * 4), point(lane, -side * 8)];
}

const storyHeight = 2.5;
const thickness = 0.25;
const HQ_BAY_Z = -1.9;
const HQ_LOCKER = { x: -2.35, z: -1.37 };
const sites = [
  { name: "hq", x: 0, z: 13, stories: 2 },
  { name: "tower-west", x: -11, z: 12, stories: 2 },
  { name: "tower-east", x: 11, z: 12, stories: 2 },
  { name: "ammo", x: -11, z: 5, stories: 1 },
  { name: "health", x: 11, z: 5, stories: 1 },
  { name: "outpost", x: 0, z: 5, stories: 1 },
] as const;
export const BASE_CENTERS = { 1: { x: 0, y: 1, z: -13 }, 2: { x: 0, y: 1, z: 13 } } as const;

const component = (id: string, kind: StructuralComponent["kind"], position: StructuralComponent["position"],
  size: StructuralComponent["size"], materialId: string, maxIntegrity: number): StructuralComponent =>
  ({ id, kind, position, size, materialId, maxIntegrity, anchored: false });

function building(team: Team, site: typeof sites[number]) {
  const side = direction(team);
  const x = site.x;
  const z = side * site.z;
  const id = `base-${team}-${site.name}`;
  const width = 4;
  const depth = site.stories > 1 ? 4.5 : 4;
  const roofId = `${id}-${site.name === "outpost" ? "main-roof" : "roof"}`;
  const material = `material-base-${team}`;
  const authored = site.name === "hq" ? hq : site.name === "outpost" ? outpost : undefined;
  const parts: StructuralComponent[] = authored?.map(({ id: name, position: [px, y, pz], ...part }) => ({
    ...part, id: `${id}-${name}`, position: [x + px, y, z + side * pz],
  })) ?? [];
  const add = (name: string, kind: StructuralComponent["kind"], px: number, y: number, pz: number,
      w: number, h: number, d: number, integrity = 80, finish = material) =>
    parts.push(component(`${id}-${name}`, kind, [px, y, pz], [w, h, d], finish, integrity));
  const usesKit = !authored;
  if (usesKit) for (let floor = 0; floor < site.stories; floor++) {
    const bottom = floor * storyHeight;
    const top = bottom + storyHeight;
    const floorWidth = width;
    const floorX = x;
    const rear = z + side * (depth - thickness) / 2;
    const front = z - side * (depth - thickness) / 2;
    const pier = (floorWidth - 1.5) / 2;
    for (const edge of sides) {
      add(`${floor}-rear-${edge}`, "wall", floorX + edge * (floorWidth - pier) / 2, bottom + storyHeight / 2, rear,
        pier, storyHeight, thickness, 120);
      add(`${floor}-front-${edge}`, "wall", floorX + edge * (floorWidth - pier) / 2, bottom + storyHeight / 2, front,
        pier, storyHeight, thickness, 120);
    }
    add(`${floor}-sill`, "wall", floorX, bottom + 0.45, rear, 1.5, 0.9, thickness);
    for (const [face, faceZ] of [["rear", rear], ["front", front]] as const) {
      add(`${floor}-${face}-header`, "wall", floorX, top - 0.25, faceZ, 1.5, 0.5, thickness);
    }
    const stairSide = floor % 2 === 0 ? 1 : -1;
    const sideLength = depth - 2 * thickness - (floor === 0 ? 0 : 1);
    add(`${floor}-side`, "wall", floorX - stairSide * (floorWidth - thickness) / 2, bottom + 0.45,
      z + (floor === 0 ? 0 : side * 0.5), thickness, 0.9, sideLength);
    const final = floor === site.stories - 1;
    add(final ? "roof" : `deck-${floor}`, "roof", floorX, top - thickness / 2, z, floorWidth, thickness, depth, 100);
  }
  if (usesKit) add("parapet", "wall", x, storyHeight * site.stories + 0.45, z + side * (depth - thickness) / 2,
    width, 0.9, thickness);
  if (site.name === "health") {
    add("supply", "support", x, 0.35, z + side * 0.75, 0.85, 0.7, 0.65, 120, "material-base-health");
  }
  return { id, team, site, roofId, parts, station: { x, y: 0.7, z: z + side * 0.75 } };
}

export const BASE_BUILDINGS = TEAMS.flatMap((team) => sites.map((site) => building(team, site)));
export const BASE_FIELD_LADDER_PLACEMENTS = BASE_BUILDINGS.filter(({ site }) => site.name === "ammo").map(({ id, roofId, parts }) => {
  const roof = parts.find((part) => part.id === roofId);
  if (!roof) throw new Error(`Missing Field Ladder landing: ${roofId}`);
  const [x, y, z] = roof.position;
  const deckEdgeX = x + roof.size[0] / 2;
  const top = y + roof.size[1] / 2;
  const [, ladderTop, deckEdgeZ] = ladderAnchors["deck-edge"];
  const transform: RuntimeMapTransform = {
    position: [deckEdgeX - deckEdgeZ, 0, z],
    rotation: [0, Math.PI / 2, 0],
    scale: [1, top / ladderTop, 1],
  };
  const ladderId = `${id}-field-ladder`;
  const components = transformStructureComponents(FIELD_LADDER_COMPONENTS, transform)
    .map((part) => ({ ...part, id: `${ladderId}-${part.id}` }));
  return { id: ladderId, roofId, transform, components };
});

export const BASE_MAX_FEET_Y = 9;
const neutral = sides.flatMap((side) => [
  component(`base-boundary-x-${side}`, "wall", [side * 18, 0.75, 0], [0.5, 1.5, 36], "material-boundary", 220),
  component(`base-boundary-z-${side}`, "wall", [0, 0.75, side * 18], [36, 1.5, 0.5], "material-boundary", 220),
  component(`base-cover-${side}`, "wall", [side * 3, 0.75, 0], [2, 1.5, 0.5], "material-barricade", 120),
]);
export const BASE_BARRELS = TEAMS.flatMap((team) => [
  ...[-11, 11].flatMap((x) => [-1, 1].map((edge) =>
    barrel(`base-barrel-${team}-${x}-${edge}`, "explosive", x + edge * 1.1, direction(team) * 4.3))),
  barrel(`base-barrel-mid-${team}`, "explosive", direction(team) * 8, direction(team) * 1.5),
]);

export const BASE_TEAM_BY_BRICK: (Team | undefined)[] = [];
export const BASE_BRICKS = [
  ...BASE_BUILDINGS.map(({ parts, team }) => ({ parts, team })),
  { parts: [...neutral, ...BASE_FIELD_LADDER_PLACEMENTS.flatMap(({ components }) => components)], team: undefined },
].flatMap(({ parts, team }) => {
  const bricks = fractureMapStructures(parts, BASE_TEAM_BY_BRICK.length);
  for (const _ of bricks) BASE_TEAM_BY_BRICK.push(team);
  return bricks;
});
let adjacency: number[][] | undefined;
export const getBaseBrickAdjacency = () => adjacency ??= brickAdjacency(BASE_BRICKS);
export const BASE_STATIONS = BASE_BUILDINGS.flatMap(({ id, team, site, station, roofId }) => {
  if (site.name !== "hq" && site.name !== "ammo" && site.name !== "health") return [];
  const kind = site.name === "health" ? "health" : "ammo";
  const position = site.name === "hq"
    ? { x: site.x + HQ_LOCKER.x, z: direction(team) * (site.z + HQ_BAY_Z + HQ_LOCKER.z) }
    : station;
  return [{
    id: `${id}-supply`, team, kind, x: position.x, z: position.z,
    y: kind === "ammo" ? SUPPLY_STATION_SIZE[1] / 2 : station.y,
    roof: BASE_BRICKS.filter(({ componentId }) =>
      componentId === roofId || (site.name === "hq" && componentId === `${roofId}-short`)).map(({ index }) => index),
    fixture: BASE_BRICKS.filter((brick) => brick.componentId === `${id}-supply`).map(({ index }) => index),
  }];
});
export const BASE_AMMO_STATIONS = BASE_STATIONS.filter(({ kind }) => kind === "ammo");
export const BASE_BOXES = BASE_AMMO_STATIONS.map(supplyStationBox);

export function baseStationStanding(station: typeof BASE_STATIONS[number], isIntact: (index: number) => boolean): boolean {
  return station.roof.some(isIntact) && (station.kind === "ammo" || station.fixture.some(isIntact));
}
export const BASE_BRICK_IDS = {
  1: BASE_BRICKS.filter(({ index, kind }) => kind !== "pane" && BASE_TEAM_BY_BRICK[index] === 1).map(({ index }) => index),
  2: BASE_BRICKS.filter(({ index, kind }) => kind !== "pane" && BASE_TEAM_BY_BRICK[index] === 2).map(({ index }) => index),
};

export function baseShouldCollapse(remaining: number, total: number): boolean {
  return total > 0 && remaining * 100 <= total * (100 - BASE_LOSS_PERCENT);
}

export function baseStandingPercent(remaining: number, total: number): number {
  return Math.ceil(remaining * 100 / total);
}

export function baseRoundWinner(blueEliminated: boolean, redEliminated: boolean): 0 | Team | typeof BASE_DRAW {
  if (blueEliminated && redEliminated) return BASE_DRAW;
  return blueEliminated ? 2 : redEliminated ? 1 : 0;
}
