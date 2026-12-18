import { RUNTIME_MAP_LIMITS, validateRuntimeMap, type RuntimeMapDefinition, type RuntimeMapMode } from "../../shared/runtimeMap.js";
import { validateRuntimeMapEligibility } from "../../shared/runtimeMapEligibility.js";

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
  validateRuntimeMapEligibility(map);
  return map;
}
