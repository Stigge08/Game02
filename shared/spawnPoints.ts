import type { Team } from "./playSession.js";
import type { SoldierClassId } from "./soldierClasses.js";

export type SpawnAssignment = "inherit" | "team-1" | "team-2" | "bot-only";
export type SpawnActor = Readonly<{ kind: "player" | "bot"; team?: Team }>;

/** Engine-neutral authored spawn data. A missing inheritedTeam means an open, unowned location. */
export type SpawnPoint = Readonly<{
  id: string;
  position: Readonly<{ x: number; y: number; z: number }>;
  assignment: SpawnAssignment;
  inheritedTeam?: Team;
  botTeam?: Team;
  botClassId?: SoldierClassId;
}>;

export function makeSpawnPoints(
  idPrefix: string,
  assignment: SpawnAssignment,
  positions: readonly Readonly<{ x: number; y: number; z: number }>[],
  options: Readonly<{ inheritedTeam?: Team; botTeam?: Team; botClassId?: SoldierClassId }> = {},
): readonly SpawnPoint[] {
  return positions.map((position, index) => ({
    id: `${idPrefix}-${index + 1}`,
    position,
    assignment,
    ...options,
  }));
}

export function playerSpawnTeam(point: SpawnPoint): Team | undefined {
  return point.assignment === "team-1" ? 1
    : point.assignment === "team-2" ? 2 : point.assignment === "inherit" ? point.inheritedTeam : undefined;
}

/** Resolves inherited ownership and separates player-usable points from Bot-only locations. */
export function eligibleSpawnPoints(points: readonly SpawnPoint[], actor: SpawnActor): readonly SpawnPoint[] {
  return points.filter((point) => {
    if (point.assignment === "bot-only") {
      return actor.kind === "bot" && (point.botTeam === undefined || point.botTeam === actor.team);
    }
    const assignedTeam = playerSpawnTeam(point);
    return assignedTeam === undefined || assignedTeam === actor.team;
  });
}

/** Training Range players may use every authored spawn except locations reserved for bots. */
export function eligibleTrainingRangeSpawnPoints(points: readonly SpawnPoint[]): readonly SpawnPoint[] {
  return points.filter((point) => point.assignment !== "bot-only");
}

/** Server-side selection primitive shared by initial deployment and respawn. */
export function chooseSpawnPoint(
  points: readonly SpawnPoint[],
  random: () => number = Math.random,
): Readonly<{ x: number; y: number; z: number }> {
  if (points.length === 0) throw new Error("No eligible spawn points are available");
  const sample = random();
  const normalized = Number.isFinite(sample) ? Math.min(1 - Number.EPSILON, Math.max(0, sample)) : 0;
  const index = Math.floor(normalized * points.length);
  return points[index].position;
}

/** Canonical live Training Range player locations, represented using the unified inherited assignment. */
export const TRAINING_RANGE_SPAWN_POINTS = makeSpawnPoints("training-player", "inherit", [
  { x: 0, y: 0, z: 11 },
  { x: -12, y: 0, z: 11 },
  { x: 12, y: 0, z: 11 },
  { x: -14, y: 0, z: 0 },
  { x: 14, y: 0, z: 0 },
  { x: 0, y: 0, z: -14 },
]);
