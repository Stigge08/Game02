import type { ArenaBox } from "./arena.js";
import { barrel } from "./barrels.js";
import { brickAdjacency, fractureMapStructures } from "./fracture.js";
import { TEAMS, type Team } from "./playSession.js";
import type { StructuralComponent } from "./structures.js";

export const BASE_DESTRUCTION_MAP = {
  id: "base-destruction-main",
  name: "Base Destruction Arena",
  description: "Fight through six destructible buildings on each side, from supply outposts to rooftop positions.",
  summary: "2V2 · MIRRORED BASES · STRUCTURAL DESTRUCTION",
  preview: "base-destruction",
} as const;

export const BASE_LOSS_PERCENT = 75;
export const BASE_DRAW = 3;
const sides = [-1, 1] as const;
const direction = (team: Team) => team === 1 ? -1 : 1;
const point = (x: number, z: number) => ({ x, y: 0, z });

const spawns = (team: Team) => sides.map((side) => point(side * 5, direction(team) * 16));
export const BASE_SPAWNS = { 1: spawns(1), 2: spawns(2) };
export const baseSpawnYaw = (team: number) => team === 1 ? Math.PI : 0;

export function baseBotRoute(team: Team, x: number, useHqStairs = false) {
  const lane = x < 0 ? -5 : 5;
  const side = direction(team);
  const ground = [point(lane, side * 13), point(lane, side * 4), point(lane, -side * 4), point(lane, -side * 8)];
  if (!useHqStairs || x < 0) return ground;
  const { foot, landing } = BASE_HQ_STAIRS[team];
  return [point(lane, foot.z), foot, landing, foot, point(lane, foot.z), ...ground];
}

const storyHeight = 2.5;
const thickness = 0.25;
const sites = [
  { name: "hq", x: 0, z: 13, stories: 3 },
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
  const width = site.stories === 3 ? 5 : 4;
  const depth = site.stories > 1 ? 4.5 : 4;
  const roofId = `${id}-roof`;
  const material = site.name === "hq" ? "material-base-hq" : `material-base-${team}`;
  const parts: StructuralComponent[] = [];
  const add = (name: string, kind: StructuralComponent["kind"], px: number, y: number, pz: number,
      w: number, h: number, d: number, integrity = 80, finish = material) =>
    parts.push(component(`${id}-${name}`, kind, [px, y, pz], [w, h, d], finish, integrity));
  for (let floor = 0; floor < site.stories; floor++) {
    const bottom = floor * storyHeight;
    const top = bottom + storyHeight;
    const rear = z + side * (depth - thickness) / 2;
    const front = z - side * (depth - thickness) / 2;
    const pier = (width - 1.5) / 2;
    for (const edge of sides) {
      add(`${floor}-rear-${edge}`, "wall", x + edge * (width - pier) / 2, bottom + storyHeight / 2, rear,
        pier, storyHeight, thickness, 120);
      add(`${floor}-front-${edge}`, "wall", x + edge * (width - pier) / 2, bottom + storyHeight / 2, front,
        pier, storyHeight, thickness, 120);
    }
    add(`${floor}-sill`, "wall", x, bottom + 0.45, rear, 1.5, 0.9, thickness);
    for (const [face, faceZ] of [["rear", rear], ["front", front]] as const) {
      add(`${floor}-${face}-header`, "wall", x, top - 0.25, faceZ, 1.5, 0.5, thickness);
    }
    const stairSide = floor % 2 === 0 ? 1 : -1;
    const sideLength = depth - 2 * thickness - (floor === 0 ? 0 : 1);
    add(`${floor}-side`, "wall", x - stairSide * (width - thickness) / 2, bottom + 0.45,
      z + (floor === 0 ? 0 : side * 0.5), thickness, 0.9, sideLength);
    const final = floor === site.stories - 1;
    add(final ? "roof" : `deck-${floor}`, "roof", x, top - thickness / 2, z, width, thickness, depth, 100);
    if (site.stories === 1) continue;
    // Alternate sides so the landing on each level leads across the floor to the next flight.
    const stairX = x + stairSide * (width / 2 + 0.65);
    if (bottom > 0) {
      add(`${floor}-stair-deck`, "roof", stairX, bottom - thickness / 2, z,
        1.3, thickness, depth, 120);
    }
    const pilot = site.name === "hq" && floor === 0;
    const stepCount = pilot ? 10 : 5;
    let distance = 0;
    for (let step = 0; step < stepCount; step++) {
      const height = site.name === "hq" && floor > 0 && step === 0 ? 0.4 : (step + 1) * storyHeight / stepCount;
      const run = pilot ? step === 0 ? 0.45 : step === stepCount - 1 ? 0.75 : 0.4 : step === 0 ? 1 : 0.85;
      const offset = distance + run / 2;
      add(`${floor}-stairs-${step}`, "support", stairX, bottom + height / 2, z + side * (depth / 2 - offset),
        1.3, height, run, 120);
      distance += run;
    }
  }
  add("parapet", "wall", x, storyHeight * site.stories + 0.45, z + side * (depth - thickness) / 2,
    width, 0.9, thickness);
  if (site.name === "ammo" || site.name === "health") {
    add("supply", "support", x, 0.35, z + side * 0.75, 0.85, 0.7, 0.65, 120,
      site.name === "ammo" ? "material-base-ammo" : "material-base-health");
  }
  if (site.name === "hq") {
    add("banner-pole", "support", x - 1.5, site.stories * storyHeight + 1, z + side * 1.75,
      0.15, 2, 0.15, 100);
    add("banner", "wall", x - 0.825, site.stories * storyHeight + 1.5, z + side * 1.75,
      1.2, 0.75, 0.15, 80, `material-base-${team}`);
  }
  return { id, team, site, roofId, parts, station: { x, y: 0.7, z: z + side * 0.75 } };
}

export const BASE_BUILDINGS = TEAMS.flatMap((team) => sites.map((site) => building(team, site)));
export const BASE_MAX_FEET_Y = Math.max(...sites.map(({ stories }) => stories)) * storyHeight + 3;
const neutral = sides.flatMap((side) => [
  component(`base-boundary-x-${side}`, "wall", [side * 18, 0.75, 0], [0.5, 1.5, 36], "material-boundary", 220),
  component(`base-boundary-z-${side}`, "wall", [0, 0.75, side * 18], [36, 1.5, 0.5], "material-boundary", 220),
  component(`base-cover-${side}`, "wall", [side * 3, 0.75, 0], [2, 1.5, 0.5], "material-barricade", 120),
]);
export const BASE_BOXES: readonly ArenaBox[] = [];
export const BASE_BARRELS = TEAMS.flatMap((team) => [
  ...[-11, 11].flatMap((x) => [-1, 1].map((edge) =>
    barrel(`base-barrel-${team}-${x}-${edge}`, "explosive", x + edge * 1.1, direction(team) * 4.3))),
  barrel(`base-barrel-mid-${team}`, "explosive", direction(team) * 8, direction(team) * 1.5),
]);

export const BASE_TEAM_BY_BRICK: (Team | undefined)[] = [];
export const BASE_BRICKS = [
  ...BASE_BUILDINGS.map(({ parts, team }) => ({ parts, team })),
  { parts: neutral, team: undefined },
].flatMap(({ parts, team }) => {
  const bricks = fractureMapStructures(parts, BASE_TEAM_BY_BRICK.length);
  for (const _ of bricks) BASE_TEAM_BY_BRICK.push(team);
  return bricks;
});
let adjacency: number[][] | undefined;
export const getBaseBrickAdjacency = () => adjacency ??= brickAdjacency(BASE_BRICKS);
export const BASE_STATIONS = BASE_BUILDINGS.flatMap(({ id, team, site, station, roofId }) =>
  site.name === "ammo" || site.name === "health" ? [{
    id: `${id}-supply`, team, kind: site.name, ...station,
    roof: BASE_BRICKS.filter((brick) => brick.componentId === roofId).map(({ index }) => index),
    fixture: BASE_BRICKS.filter((brick) => brick.componentId === `${id}-supply`).map(({ index }) => index),
  }] : []);

function hqStairs(team: Team) {
  const center = BASE_CENTERS[team];
  const side = direction(team);
  const landing = { x: center.x + 3.15, y: storyHeight, z: center.z - side * 1.6 };
  const brickIds = BASE_BRICKS.filter(({ componentId }) => componentId.startsWith(`base-${team}-hq-0-stairs-`))
    .map(({ index }) => index);
  const landingBrickIds = BASE_BRICKS.filter(({ componentId, position: [x, , z], size: [width, , depth] }) =>
    componentId === `base-${team}-hq-deck-0` && x + width / 2 >= 2.5 - 0.001 &&
    Math.abs(z - landing.z) < depth / 2 + 0.35).map(({ index }) => index);
  return {
    foot: point(center.x + 3.15, center.z + side * 2.8),
    landing,
    brickIds,
    landingBrickIds,
  };
}
export const BASE_HQ_STAIRS = { 1: hqStairs(1), 2: hqStairs(2) };
export const HQ_STAIR_ASSIST = { height: 0.31, minWidth: 0.1 } as const;
export function hqStairsStanding(team: Team, isIntact: (index: number) => boolean): boolean {
  const { brickIds, landingBrickIds } = BASE_HQ_STAIRS[team];
  return brickIds.every(isIntact) && landingBrickIds.every(isIntact);
}
export function useHqStairAssist(feet: { x: number; y: number; z: number }, isIntact: (index: number) => boolean): boolean {
  const team = feet.z < 0 ? 1 : 2;
  const { foot, landing } = BASE_HQ_STAIRS[team];
  return Math.abs(feet.x - foot.x) < 0.72 && feet.y < storyHeight + 0.3 &&
    Math.abs(feet.z - (foot.z + landing.z) / 2) < Math.abs(foot.z - landing.z) / 2 + 0.4 &&
    hqStairsStanding(team, isIntact);
}
export function baseStationStanding(station: typeof BASE_STATIONS[number], isIntact: (index: number) => boolean): boolean {
  return station.roof.some(isIntact) && station.fixture.some(isIntact);
}
export const BASE_BRICK_IDS = {
  1: BASE_BRICKS.filter((brick) => BASE_TEAM_BY_BRICK[brick.index] === 1).map(({ index }) => index),
  2: BASE_BRICKS.filter((brick) => BASE_TEAM_BY_BRICK[brick.index] === 2).map(({ index }) => index),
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
