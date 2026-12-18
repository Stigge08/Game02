import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { OFFICIAL_MAP_ROOM_PREFIX, type OfficialMapEntry } from "../shared/officialMaps.js";
import { RUNTIME_MAP_LIMITS } from "../shared/runtimeMap.js";
import { evaluateMapModeCompatibility, parseCustomMap } from "../src/presentation/mapEditorData.js";
import { convertCustomMapToRuntime } from "../src/adapters/runtimeMapConversion.js";

const directory = new URL("../maps/official/", import.meta.url);
let catalog: readonly OfficialMapEntry[] | undefined;

export function loadOfficialMaps(folder: URL): readonly OfficialMapEntry[] {
  const entries: OfficialMapEntry[] = [];
  const ids = new Set<string>();
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name).sort();
  for (const file of files) {
    try {
      const path = new URL(encodeURIComponent(file), folder);
      if (statSync(path).size > RUNTIME_MAP_LIMITS.maxSerializedBytes) throw new Error("Map file exceeds the configured size limit.");
      const authored = parseCustomMap(JSON.parse(readFileSync(path, "utf8")));
      if (ids.has(authored.id)) throw new Error(`Duplicate map ID: ${authored.id}`);
      const modes = evaluateMapModeCompatibility(authored.objects).filter(({ compatible }) => compatible);
      if (modes.length === 0) throw new Error("Map is not compatible with any supported mode.");
      const versions = modes.map(({ id }) => {
        const map = convertCustomMapToRuntime(authored, id);
        const serialized = JSON.stringify(map);
        const hash = createHash("sha256").update(serialized).digest("hex");
        return { roomKey: `${OFFICIAL_MAP_ROOM_PREFIX}${hash}`, map };
      });
      entries.push(...versions);
      ids.add(authored.id);
    } catch (error) {
      console.warn(`Skipping official map "${file}": ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return entries;
}

export function officialMapCatalog(): readonly OfficialMapEntry[] {
  return catalog ??= loadOfficialMaps(directory);
}
