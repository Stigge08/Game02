import { eligibleSpawnPoints } from "../../shared/spawnPoints.js";
import { RUNTIME_MAP_LIMITS, validateRuntimeMap, type RuntimeMapDefinition, type RuntimeMapMode } from "../../shared/runtimeMap.js";

const encoder = new TextEncoder();

/** Validates the untrusted room-creation payload before any server world is allocated. */
export function parseRuntimeMapOption(value: unknown, expectedMode: RuntimeMapMode): RuntimeMapDefinition | undefined {
  if (value === undefined) return undefined;
  let candidate: unknown = value;
  if (typeof value === "string") {
    if (encoder.encode(value).byteLength > RUNTIME_MAP_LIMITS.maxSerializedBytes) {
      throw new Error("Runtime map payload exceeds the configured size limit.");
    }
    try { candidate = JSON.parse(value); }
    catch { throw new Error("Runtime map payload is not valid JSON."); }
  }
  let serialized: string;
  try { serialized = JSON.stringify(candidate); }
  catch { throw new Error("Runtime map payload cannot be serialized."); }
  if (typeof serialized !== "string") throw new Error("Runtime map payload cannot be serialized.");
  if (encoder.encode(serialized).byteLength > RUNTIME_MAP_LIMITS.maxSerializedBytes) {
    throw new Error("Runtime map payload exceeds the configured size limit.");
  }
  validateRuntimeMap(candidate as RuntimeMapDefinition);
  const map = candidate as RuntimeMapDefinition;
  if (map.mode !== expectedMode) throw new Error("Runtime map mode does not match the requested room.");
  const spawns = map.entities.flatMap((entity) => entity.kind === "spawn-point" ? [entity.spawn] : []);
  if (map.mode === "training-range") {
    if (!eligibleSpawnPoints(spawns, { kind: "player", team: 1 }).length) {
      throw new Error("Training Range runtime maps need at least one player-usable spawn point.");
    }
  } else {
    for (const team of [1, 2] as const) {
      if (!eligibleSpawnPoints(spawns, { kind: "player", team }).length) {
        throw new Error(`Runtime maps need at least one player spawn for Team ${team}.`);
      }
    }
    if (map.mode === "checkpoint" && map.entities.filter((entity) => entity.kind === "objective").length !== 1) {
      throw new Error("Checkpoint runtime maps require exactly one capture objective.");
    }
    if (map.mode === "base-destruction") {
      const teams = new Set(map.entities.flatMap((entity) => entity.kind === "structure" && entity.components.some((component) => component.kind !== "pane") ? [entity.team] : []));
      if (!teams.has(1) || !teams.has(2)) {
        throw new Error("Base Destruction runtime maps need structural buildings assigned to both teams.");
      }
    }
  }
  return map;
}
