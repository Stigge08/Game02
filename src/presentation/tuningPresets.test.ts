import { describe, expect, it } from "vitest";
import {
  DEFAULT_TUNING_PRESET,
  hasTuningPreset,
  loadTuningPreset,
  normalizeTuningPreset,
  promoteTuningPreset,
  resetTuningPreset,
  saveTuningPreset,
} from "./tuningPresets";

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

describe("tuning presets", () => {
  it("uses safe defaults for missing or malformed values", () => {
    expect(loadTuningPreset(storage())).toEqual(DEFAULT_TUNING_PRESET);
    expect(normalizeTuningPreset({ version: 99, mouseSensitivity: Infinity })).toEqual(DEFAULT_TUNING_PRESET);
  });

  it("clamps imported values to the supported ranges", () => {
    const preset = normalizeTuningPreset({
      mouseSensitivity: 50,
      botDifficulty: -1,
      weapons: { "0": { damage: -5, fireRate: 900, reloadTime: -1 } },
    });
    expect(preset.mouseSensitivity).toBe(0.006);
    expect(preset.botDifficulty).toBe(0);
    expect(preset.weapons["0"]).toEqual({ damage: 0, fireRate: 50, reloadTime: 0 });
  });

  it("saves, promotes, and resets persistent defaults", () => {
    const store = storage();
    const custom = normalizeTuningPreset({ name: "aim lab", botDifficulty: 35, mouseSensitivity: 0.003 });
    expect(saveTuningPreset(store, custom)).toBe(true);
    expect(loadTuningPreset(store).botDifficulty).toBe(35);
    expect(hasTuningPreset(store, "aim lab")).toBe(true);
    expect(loadTuningPreset(store, "aim lab")).toEqual(custom);
    expect(hasTuningPreset(store, "missing")).toBe(false);
    expect(promoteTuningPreset(store, custom)).toBe(true);
    expect(resetTuningPreset(store).botDifficulty).toBe(35);
  });
});
