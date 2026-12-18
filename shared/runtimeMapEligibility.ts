import { TEAMS, type Team } from "./playSession.js";
import type { RuntimeMapDefinition, RuntimeMapMode } from "./runtimeMap.js";
import { eligibleTrainingRangeSpawnPoints, playerSpawnTeam, type SpawnPoint } from "./spawnPoints.js";

type MapModeContent = Readonly<{
  spawnPoints: readonly SpawnPoint[];
  objectiveCount: number;
  structuralTeams: ReadonlySet<Team>;
}>;

export function missingMapModeRequirements(mode: RuntimeMapMode, content: MapModeContent): string[] {
  if (mode === "training-range") {
    return eligibleTrainingRangeSpawnPoints(content.spawnPoints).length ? [] : ["Add at least one player-usable spawn point."];
  }
  const missing: string[] = [];
  for (const team of TEAMS) {
    if (!content.spawnPoints.some((point) => playerSpawnTeam(point) === team)) {
      missing.push(`Add a Team ${team} spawn point (or place one inside a Team ${team} group).`);
    }
  }
  if (mode === "checkpoint" && content.objectiveCount !== 1) {
    missing.push("Checkpoint requires exactly one capture objective.");
  }
  if (mode === "base-destruction") {
    for (const team of TEAMS) {
      if (!content.structuralTeams.has(team)) {
        missing.push(`Assign at least one Blender-authored structural building to Team ${team}.`);
      }
    }
  }
  return missing;
}

export function validateRuntimeMapEligibility(map: RuntimeMapDefinition): void {
  const spawnPoints: SpawnPoint[] = [];
  const structuralTeams = new Set<Team>();
  let objectiveCount = 0;
  for (const entity of map.entities) {
    if (entity.kind === "spawn-point") spawnPoints.push(entity.spawn);
    if (entity.kind === "objective") objectiveCount++;
    if (entity.kind === "structure" && entity.team != null && entity.components.some(({ kind }) => kind !== "pane")) {
      structuralTeams.add(entity.team);
    }
  }
  const missing = missingMapModeRequirements(map.mode, { spawnPoints, structuralTeams, objectiveCount });
  if (missing.length) throw new Error(`Map is not ready for ${map.mode}: ${missing.join(" ")}`);
}
