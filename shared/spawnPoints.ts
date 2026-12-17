import type { Team } from "./playSession.js";

/** A mode-authored spawn location. Assignment is either open to all actors or restricted to one team. */
export type SpawnPoint = Readonly<{
  id: string;
  position: Readonly<{ x: number; y: number; z: number }>;
  assignment: "open" | Team;
}>;

export function makeSpawnPoints(
  idPrefix: string,
  assignment: "open" | Team,
  positions: readonly Readonly<{ x: number; y: number; z: number }>[],
): readonly SpawnPoint[] {
  return positions.map((position, index) => ({
    id: `${idPrefix}-${index + 1}`,
    position,
    assignment,
  }));
}

/** Open points are valid in unteamed modes; assigned points require the matching team. */
export function eligibleSpawnPoints(points: readonly SpawnPoint[], team?: Team): readonly SpawnPoint[] {
  return points.filter((point) => point.assignment === "open" || point.assignment === team);
}

/** Server-side selection primitive shared by initial deployment and respawn. */
export function chooseSpawnPoint(
  points: readonly SpawnPoint[],
  random: () => number = Math.random,
): Readonly<{ x: number; y: number; z: number }> {
  if (points.length === 0) throw new Error("No eligible spawn points are available");
  const sample = random();
  const index = Math.min(points.length - 1, Math.max(0, Math.floor(sample * points.length)));
  return points[index].position;
}
