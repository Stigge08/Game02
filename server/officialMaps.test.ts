import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it, vi } from "vitest";
import { isOfficialMapRoomKey } from "../shared/officialMaps.js";
import { convertCustomMapToRuntime } from "../src/adapters/runtimeMapConversion.js";
import { getMapEditorCatalog } from "../src/presentation/assetBrowserCatalog.js";
import { parseCustomMap } from "../src/presentation/mapEditorData.js";
import { DEFAULT_PROCEDURAL_MAP_SETTINGS, generateProceduralMap } from "../src/presentation/proceduralMapGenerator.js";
import { loadOfficialMaps } from "./officialMaps.js";

it("loads compatible modes, skips bad or duplicate files, and versions maps by converted content", () => {
  const folder = pathToFileURL(mkdtempSync(join(tmpdir(), "game02-official-maps-")) + "/");
  const authored = {
    formatVersion: 6, id: "folder-test", name: "Folder test",
    objects: [{
      id: "spawn", kind: "marker", markerType: "spawn-point",
      position: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    }],
  };
  const files = {
    "01-valid.json": JSON.stringify(authored),
    "02-duplicate.json": JSON.stringify({ ...authored, name: "Duplicate" }),
    "03-broken.json": "{",
    "notes.txt": "ignored",
  };
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    for (const [file, text] of Object.entries(files)) writeFileSync(new URL(file, folder), text);
    const [entry, ...others] = loadOfficialMaps(folder);
    expect(others).toEqual([]);
    expect(entry.map).toEqual(convertCustomMapToRuntime(parseCustomMap(authored), "training-range"));
    expect(isOfficialMapRoomKey(entry.roomKey)).toBe(true);
    expect(warn.mock.calls.map(([message]) => message)).toEqual([
      expect.stringContaining('Skipping official map "02-duplicate.json": Duplicate map ID'),
      expect.stringContaining('Skipping official map "03-broken.json"'),
    ]);

    const file = new URL("01-valid.json", folder);
    writeFileSync(file, JSON.stringify(authored, null, 2));
    expect(loadOfficialMaps(folder)[0].roomKey).toBe(entry.roomKey);
    const wet = { ...authored, waterBodies: [{ id: "lake", kind: "lake", surfaceY: 3, waves: [],
      polygon: [[-5, -5], [5, -5], [5, 5], [-5, 5]] }] };
    writeFileSync(file, JSON.stringify(wet));
    const [waterEntry] = loadOfficialMaps(folder);
    expect(waterEntry.map.waterBodies).toEqual(wet.waterBodies);
    expect(waterEntry.map).toEqual(convertCustomMapToRuntime(parseCustomMap(wet), "training-range"));
    expect(waterEntry.roomKey).not.toBe(entry.roomKey);
    const crossing = { ...wet, objects: [...wet.objects, {
      id: "bridge", kind: "asset", assetId: "field-bridge",
      position: [0, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    }] };
    writeFileSync(file, JSON.stringify(crossing));
    const [bridgeEntry] = loadOfficialMaps(folder);
    expect(bridgeEntry.map).toEqual(convertCustomMapToRuntime(parseCustomMap(crossing), "training-range"));
    expect(bridgeEntry.map.entities.some(e => e.kind === "structure" && e.profileId === "field-bridge")).toBe(true);
    for (const assetId of ["signal-hq", "relay-outpost", "orchard-farmhouse", "garrison-barracks", "courtyard-house"]) {
      const site = { ...authored, objects: [...authored.objects, {
        id: "site", kind: "asset", assetId, position: [10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
      }] };
      writeFileSync(file, JSON.stringify(site));
      const [official] = loadOfficialMaps(folder);
      expect(official.map).toEqual(convertCustomMapToRuntime(parseCustomMap(site), "training-range"));
      expect(official.map.entities.some(e => e.kind === "structure" && e.profileId === assetId)).toBe(true);
    }
    writeFileSync(file, JSON.stringify({ ...authored, name: "New revision" }));
    expect(loadOfficialMaps(folder)[0].roomKey).not.toBe(entry.roomKey);

    const { map } = generateProceduralMap({ ...DEFAULT_PROCEDURAL_MAP_SETTINGS, terrainStyle: "hilly", includeLake: true, paint: { biome: "tropical", beach: "white" } }, "official-field-buildings", getMapEditorCatalog());
    const exported = JSON.stringify(map);
    writeFileSync(file, exported);
    const [generated] = loadOfficialMaps(folder);
    expect(generated.map.terrain?.appearance?.biome).toBe("tropical");
    expect(generated.map).toEqual(convertCustomMapToRuntime(parseCustomMap(JSON.parse(exported)), "training-range"));
    expect(generated.roomKey).not.toBe(entry.roomKey);
  } finally {
    warn.mockRestore();
    for (const file of Object.keys(files)) unlinkSync(new URL(file, folder));
    rmdirSync(folder);
  }
});
