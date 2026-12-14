import { describe, expect, it } from "vitest";
import {
  DEFAULT_TUNING_PRESET,
  exportLegacyTuningPresets,
  hasTuningPreset,
  loadTuningPreset,
  loadPersonalSettings,
  normalizeTuningPreset,
  promoteTuningPreset,
  resetTuningPreset,
  saveTuningPreset,
  savePersonalSettings,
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

  it("exports original legacy presets without normalizing away custom gameplay values", () => {
    const store = storage();
    const raw = '{"weapons":{"1":{"damage":34,"fireRate":5,"reloadTime":1.1}}}';
    store.setItem("blockout.tuning.active.v1", raw);
    expect(JSON.parse(exportLegacyTuningPresets(store))["blockout.tuning.active.v1"]).toBe(raw);
    expect(store.getItem("blockout.tuning.active.v1")).toBe(raw);
  });

  it("migrates only personal preferences and never rewrites or applies legacy weapon tuning", () => {
    const store = storage();
    const legacy = JSON.stringify({ mouseSensitivity: 0.003, botDifficulty: 35,
      weapons: { "1": { damage: 34, fireRate: 5, reloadTime: 1.1 } } });
    store.setItem("blockout.tuning.active.v1", legacy);
    expect(loadPersonalSettings(store)).toEqual({ mouseSensitivity: 0.003, botDifficulty: 35 });
    expect(savePersonalSettings(store, { mouseSensitivity: 0.004, botDifficulty: 80 })).toBe(true);
    expect(loadPersonalSettings(store)).toEqual({ mouseSensitivity: 0.004, botDifficulty: 80 });
    expect(store.getItem("blockout.tuning.active.v1")).toBe(legacy);
  });
});
