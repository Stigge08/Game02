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

  it("adds validated hand-grenade and launcher blast tuning while migrating older presets", () => {
    const oldPreset = normalizeTuningPreset({ version: 1, weapons: { "0": { damage: 75 }, "1": { damage: 34 } } });
    expect(oldPreset.explosives.grenade).toEqual({ blastRadius: 4, blastImpulse: 1, blastDamage: 1 });
    expect(oldPreset.explosives.impactGrenade).toEqual({ blastRadius: 4, blastImpulse: 1, blastDamage: 1 });

    const tuned = normalizeTuningPreset({
      explosives: {
        grenade: { blastRadius: 30, blastImpulse: -2, blastDamage: 2.5 },
        impactGrenade: { blastRadius: 6.5, blastImpulse: 1.8, blastDamage: 0.75 },
      },
    });
    expect(tuned.explosives.grenade).toEqual({ blastRadius: 12, blastImpulse: 0, blastDamage: 2.5 });
    expect(tuned.explosives.impactGrenade).toEqual({ blastRadius: 6.5, blastImpulse: 1.8, blastDamage: 0.75 });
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
