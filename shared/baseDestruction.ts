import { supplyStationBox, type ArenaBox } from "./arena.js";
import { fractureStructure } from "./fracture.js";
import { TEAMS, type Team } from "./playSession.js";
import type { StructuralComponent } from "./structures.js";

export const BASE_DESTRUCTION_MAP = {
  id: "base-destruction-main",
  name: "Base Destruction Arena",
  description: "A mirrored 2v2 arena with two destructible shelters per team.",
  summary: "2V2 · MIRRORED BASES · STRUCTURAL DESTRUCTION",
  preview: "base-destruction",
} as const;

export const BASE_LOSS_PERCENT = 75;
export const BASE_DRAW = 3;
const sides = [-1, 1] as const;
const direction = (team: Team) => team === 1 ? -1 : 1;
const point = (x: number, z: number) => ({ x, y: 0, z });

const spawns = (team: Team) => sides.map((side) => point(side * 3, direction(team) * 14));
export const BASE_SPAWNS = { 1: spawns(1), 2: spawns(2) };
export const baseSpawnYaw = (team: number) => team === 1 ? Math.PI : 0;

export function baseBotRoute(team: Team, x: number) {
  const lane = x < 0 ? -6 : 6;
  const side = direction(team);
  return [point(lane, side * 13), point(lane, side * 4), point(lane, -side * 4), point(lane, -side * 8)];
}

export const BASE_STATIONS = TEAMS.map((team) => ({ id: `base-ammo-${team}`, x: 0, y: 0.6, z: direction(team) * 15 }));
export const BASE_BOXES: readonly ArenaBox[] = [
  ...sides.flatMap((side): ArenaBox[] => [
    { id: `base-boundary-x-${side}`, position: [side * 16.5, 1.5, 0], size: [1, 3, 34], materialId: "material-boundary" },
    { id: `base-boundary-z-${side}`, position: [0, 1.5, side * 16.5], size: [34, 3, 1], materialId: "material-boundary" },
    { id: `base-cover-${side}`, position: [side * 3, 0.75, 0], size: [2, 1.5, 0.5], materialId: "material-barricade" },
  ]),
  ...BASE_STATIONS.map(supplyStationBox),
];

export const BASE_CENTERS = { 1: { x: 0, y: 1, z: -10 }, 2: { x: 0, y: 1, z: 10 } } as const;

function shelter(team: Team, site: "main" | "flank"): StructuralComponent[] {
  const side = direction(team);
  const { x, z } = site === "main" ? BASE_CENTERS[team] : point(side * 10, side * 6);
  const prefix = site === "main" ? `base-${team}` : `base-${team}-flank`;
  const part = (id: string, kind: StructuralComponent["kind"], position: StructuralComponent["position"],
    size: StructuralComponent["size"]): StructuralComponent => ({
    id: `${prefix}-${id}`, kind, position, size, materialId: `material-base-${team}`, maxIntegrity: 80, anchored: false,
  });
  return [
    part("rear", "wall", [x, 1, z + side], [3, 2, 0.5]),
    ...sides.map((edge) => part(`side-${edge}`, "wall", [x + edge * 1.75, 1, z], [0.5, 2, 2.5])),
    part("roof", "roof", [x, 2.25, z], [4, 0.5, 2.5]),
  ];
}

const main = { 1: shelter(1, "main"), 2: shelter(2, "main") };
const flank = { 1: shelter(1, "flank"), 2: shelter(2, "flank") };
const blueComponents = new Set([...main[1], ...flank[1]].map(({ id }) => id));
export const BASE_BRICKS = fractureStructure([...main[1], ...main[2], ...flank[1], ...flank[2]]);
export const BASE_TEAM_BY_BRICK: readonly Team[] = BASE_BRICKS.map((brick) => blueComponents.has(brick.componentId) ? 1 : 2);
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
