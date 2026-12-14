import { WEAPON_CATALOGUE } from "../../shared/weapons.js";

export type WeaponTuning = { damage: number; fireRate: number; reloadTime: number };
export type TuningPreset = {
  version: 1;
  name: string;
  mouseSensitivity: number;
  botDifficulty: number;
  weapons: Record<"0" | "1", WeaponTuning>;
};
export type PersonalSettings = Pick<TuningPreset, "mouseSensitivity" | "botDifficulty">;
export const DEFAULT_PERSONAL_SETTINGS: PersonalSettings = {
  mouseSensitivity: 0.0021,
  botDifficulty: 10,
};

export const DEFAULT_TUNING_PRESET: TuningPreset = {
  version: 1,
  name: "My tuning",
  ...DEFAULT_PERSONAL_SETTINGS,
  weapons: {
    "0": { damage: WEAPON_CATALOGUE[0].damage, fireRate: WEAPON_CATALOGUE[0].fireRate, reloadTime: WEAPON_CATALOGUE[0].reloadTime },
    "1": { damage: WEAPON_CATALOGUE[1].damage, fireRate: WEAPON_CATALOGUE[1].fireRate, reloadTime: WEAPON_CATALOGUE[1].reloadTime },
  },
};

const ACTIVE_PRESET_KEY = "blockout.tuning.active.v1";
const PRESETS_KEY = "blockout.tuning.presets.v1";
const DEFAULTS_KEY = "blockout.tuning.defaults.v1";
const PERSONAL_SETTINGS_KEY = "blockout.personal-settings.v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function exportLegacyTuningPresets(storage: StorageLike): string {
  return JSON.stringify(Object.fromEntries(
    [ACTIVE_PRESET_KEY, PRESETS_KEY, DEFAULTS_KEY].map((key) => [key, storage.getItem(key)]),
  ), null, 2);
}

export function loadPersonalSettings(storage: StorageLike): PersonalSettings {
  try {
    const saved = storage.getItem(PERSONAL_SETTINGS_KEY);
    const { mouseSensitivity, botDifficulty } = saved
      ? normalizeTuningPreset(JSON.parse(saved))
      : loadTuningPreset(storage);
    return { mouseSensitivity, botDifficulty };
  } catch (error: unknown) {
    console.warn("Could not load personal settings", error);
    return { ...DEFAULT_PERSONAL_SETTINGS };
  }
}

export function savePersonalSettings(storage: StorageLike, settings: PersonalSettings): boolean {
  try {
    const { mouseSensitivity, botDifficulty } = normalizeTuningPreset(settings);
    storage.setItem(PERSONAL_SETTINGS_KEY, JSON.stringify({ mouseSensitivity, botDifficulty }));
    return true;
  } catch (error: unknown) {
    console.warn("Could not save personal settings", error);
    return false;
  }
}

function bounded(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

export function normalizeTuningPreset(value: unknown): TuningPreset {
  const source = value && typeof value === "object" ? value as Partial<TuningPreset> : {};
  const weapons: Partial<Record<"0" | "1", Partial<WeaponTuning>>> =
    source.weapons && typeof source.weapons === "object"
      ? source.weapons as Partial<Record<"0" | "1", Partial<WeaponTuning>>>
      : {};
  const normalizeWeapon = (key: "0" | "1") => {
    const weapon = weapons[key] as Partial<WeaponTuning> | undefined;
    const fallback = DEFAULT_TUNING_PRESET.weapons[key];
    return {
      damage: bounded(weapon?.damage, fallback.damage, 0, 1000),
      fireRate: bounded(weapon?.fireRate, fallback.fireRate, 0.1, 50),
      reloadTime: bounded(weapon?.reloadTime, fallback.reloadTime, 0, 20),
    };
  };
  return {
    version: 1,
    name: typeof source.name === "string" && source.name.trim()
      ? source.name.trim().slice(0, 32)
      : DEFAULT_TUNING_PRESET.name,
    mouseSensitivity: bounded(source.mouseSensitivity, DEFAULT_TUNING_PRESET.mouseSensitivity, 0.001, 0.006),
    botDifficulty: Math.round(bounded(source.botDifficulty, DEFAULT_TUNING_PRESET.botDifficulty, 0, 100)),
    weapons: { "0": normalizeWeapon("0"), "1": normalizeWeapon("1") },
  };
}

function read(storage: StorageLike, key: string, fallback: TuningPreset): TuningPreset {
  try {
    const value = storage.getItem(key);
    return value ? normalizeTuningPreset(JSON.parse(value)) : structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function readNamedPresets(storage: StorageLike): Record<string, TuningPreset> {
  try {
    const saved = storage.getItem(PRESETS_KEY);
    if (!saved) return {};
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).map(([name, value]) => [
      name.slice(0, 32), normalizeTuningPreset({ ...(value as object), name }),
    ]));
  } catch {
    return {};
  }
}

export function loadTuningPreset(storage: StorageLike, name?: string): TuningPreset {
  const defaults = read(storage, DEFAULTS_KEY, DEFAULT_TUNING_PRESET);
  if (name?.trim()) return readNamedPresets(storage)[name.trim().slice(0, 32)] ?? defaults;
  return read(storage, ACTIVE_PRESET_KEY, defaults);
}

export function hasTuningPreset(storage: StorageLike, name: string): boolean {
  return Boolean(name.trim() && readNamedPresets(storage)[name.trim().slice(0, 32)]);
}

export function saveTuningPreset(storage: StorageLike, preset: TuningPreset): boolean {
  try {
    const normalized = normalizeTuningPreset(preset);
    const presets = readNamedPresets(storage);
    presets[normalized.name] = normalized;
    storage.setItem(PRESETS_KEY, JSON.stringify(presets));
    storage.setItem(ACTIVE_PRESET_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function promoteTuningPreset(storage: StorageLike, preset: TuningPreset): boolean {
  try {
    const normalized = normalizeTuningPreset(preset);
    const presets = readNamedPresets(storage);
    presets[normalized.name] = normalized;
    storage.setItem(PRESETS_KEY, JSON.stringify(presets));
    storage.setItem(DEFAULTS_KEY, JSON.stringify(normalized));
    storage.setItem(ACTIVE_PRESET_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function resetTuningPreset(storage: StorageLike): TuningPreset {
  const defaults = read(storage, DEFAULTS_KEY, DEFAULT_TUNING_PRESET);
  saveTuningPreset(storage, defaults);
  return defaults;
}
