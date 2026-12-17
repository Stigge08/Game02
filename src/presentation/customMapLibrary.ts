import { parseCustomMap, type CustomMapData } from "./mapEditorData.js";

export type CustomMapLibraryStorage = Pick<Storage, "getItem" | "setItem">;

export const CUSTOM_MAP_LIBRARY_KEY = "blockout.custom-map-library.v1";
export const CUSTOM_MAP_LIBRARY_LIMITS = Object.freeze({
  maxMaps: 16,
  maxSerializedCharacters: 2_000_000,
});

export function loadCustomMapLibrary(storage: CustomMapLibraryStorage): CustomMapData[] {
  try {
    const serialized = storage.getItem(CUSTOM_MAP_LIBRARY_KEY);
    if (!serialized || serialized.length > CUSTOM_MAP_LIBRARY_LIMITS.maxSerializedCharacters) return [];
    const values: unknown = JSON.parse(serialized);
    if (!Array.isArray(values)) return [];
    const maps: CustomMapData[] = [];
    const ids = new Set<string>();
    for (const value of values) {
      if (maps.length >= CUSTOM_MAP_LIBRARY_LIMITS.maxMaps) break;
      try {
        const map = parseCustomMap(value);
        if (ids.has(map.id)) continue;
        ids.add(map.id);
        maps.push(map);
      } catch {
        // Ignore one damaged entry without hiding the rest of the local library.
      }
    }
    return maps;
  } catch {
    return [];
  }
}

export function removeCustomMapFromLibrary(
  storage: CustomMapLibraryStorage,
  mapId: string,
): CustomMapData[] {
  const next = loadCustomMapLibrary(storage).filter((map) => map.id !== mapId);
  storage.setItem(CUSTOM_MAP_LIBRARY_KEY, JSON.stringify(next));
  return next;
}

export function saveCustomMapToLibrary(
  storage: CustomMapLibraryStorage,
  value: unknown,
): CustomMapData[] {
  const map = parseCustomMap(value);
  const existing = loadCustomMapLibrary(storage);
  const next = [map, ...existing.filter((item) => item.id !== map.id)]
    .slice(0, CUSTOM_MAP_LIBRARY_LIMITS.maxMaps);
  const serialized = JSON.stringify(next);
  if (serialized.length > CUSTOM_MAP_LIBRARY_LIMITS.maxSerializedCharacters) {
    throw new Error("The imported map library is full. Remove older maps before importing another.");
  }
  storage.setItem(CUSTOM_MAP_LIBRARY_KEY, serialized);
  return next;
}
