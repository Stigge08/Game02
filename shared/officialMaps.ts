import type { RuntimeMapDefinition } from "./runtimeMap.js";

export const OFFICIAL_MAPS_PATH = "/official-maps";
export const OFFICIAL_MAP_ROOM_PREFIX = "official-map/";

export function isOfficialMapRoomKey(key: unknown): key is string {
  return typeof key === "string" && key.startsWith(OFFICIAL_MAP_ROOM_PREFIX) &&
    /^[a-f0-9]{64}$/.test(key.slice(OFFICIAL_MAP_ROOM_PREFIX.length));
}

export type OfficialMapEntry = Readonly<{
  roomKey: string;
  map: RuntimeMapDefinition;
}>;
