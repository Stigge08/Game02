import { isOfficialMapRoomKey, OFFICIAL_MAPS_PATH, type OfficialMapEntry } from "../../shared/officialMaps.js";
import { validateRuntimeMap } from "../../shared/runtimeMap.js";

export async function fetchOfficialMapCatalog(serverUrl: string): Promise<readonly OfficialMapEntry[]> {
  const url = new URL(serverUrl);
  if (url.protocol === "ws:") url.protocol = "http:";
  if (url.protocol === "wss:") url.protocol = "https:";
  url.pathname = url.pathname.replace(/\/$/, "") + OFFICIAL_MAPS_PATH;
  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`Official map catalog returned HTTP ${response.status}.`);
  const entries = await response.json() as OfficialMapEntry[];
  if (!Array.isArray(entries)) throw new Error("The official map catalog is invalid.");
  for (const entry of entries) {
    if (!isOfficialMapRoomKey(entry?.roomKey)) {
      throw new Error("The official map catalog contains an invalid room key.");
    }
    validateRuntimeMap(entry.map);
  }
  return entries;
}
