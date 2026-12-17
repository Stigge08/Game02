import { describe, expect, it } from "vitest";
import { createEmptyMap } from "./mapEditorData";
import {
  CUSTOM_MAP_LIBRARY_KEY,
  loadCustomMapLibrary,
  removeCustomMapFromLibrary,
  saveCustomMapToLibrary,
} from "./customMapLibrary";

function memoryStorage(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: (key: string) => key === CUSTOM_MAP_LIBRARY_KEY ? value : null,
    setItem: (key: string, next: string) => { if (key === CUSTOM_MAP_LIBRARY_KEY) value = next; },
    value: () => value,
  };
}

describe("custom map library", () => {
  it("persists imported maps independently of the official map selection", () => {
    const storage = memoryStorage();
    const map = createEmptyMap("Test map");
    const saved = saveCustomMapToLibrary(storage, map);
    expect(saved).toHaveLength(1);
    expect(loadCustomMapLibrary(storage)).toMatchObject([{ id: map.id, name: "Test map" }]);
  });

  it("replaces an imported map with the same id instead of creating duplicates", () => {
    const storage = memoryStorage();
    const map = createEmptyMap("Original");
    saveCustomMapToLibrary(storage, map);
    saveCustomMapToLibrary(storage, { ...map, name: "Updated" });
    expect(loadCustomMapLibrary(storage)).toMatchObject([{ id: map.id, name: "Updated" }]);
  });

  it("removes only the requested imported map and preserves the rest", () => {
    const storage = memoryStorage();
    const first = createEmptyMap("First");
    const second = createEmptyMap("Second");
    saveCustomMapToLibrary(storage, first);
    saveCustomMapToLibrary(storage, second);

    expect(removeCustomMapFromLibrary(storage, first.id)).toMatchObject([
      { id: second.id, name: "Second" },
    ]);
    expect(loadCustomMapLibrary(storage)).toMatchObject([{ id: second.id, name: "Second" }]);
  });

  it("leaves the library unchanged when the requested map does not exist", () => {
    const storage = memoryStorage();
    const map = createEmptyMap("Keep");
    saveCustomMapToLibrary(storage, map);

    expect(removeCustomMapFromLibrary(storage, "missing")).toMatchObject([{ id: map.id }]);
  });

  it("skips invalid entries without losing valid imported maps", () => {
    const valid = createEmptyMap("Valid");
    const storage = memoryStorage(JSON.stringify([valid, { id: "broken" }]));
    expect(loadCustomMapLibrary(storage)).toMatchObject([{ id: valid.id, name: "Valid" }]);
  });

  it("returns an empty library when browser storage is unavailable or malformed", () => {
    expect(loadCustomMapLibrary({ getItem: () => "not-json", setItem: () => {} })).toEqual([]);
    expect(loadCustomMapLibrary({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} })).toEqual([]);
  });
});
