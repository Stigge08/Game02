export type WeaponTuning = { damage: number; fireRate: number; reloadTime: number };
export type ExplosiveTuning = { blastRadius: number; blastImpulse: number; blastDamage: number };
export type ExplosiveTuningKind = "grenade" | "impactGrenade";
export type TuningPreset = {
  version: 1;
  name: string;
  mouseSensitivity: number;
  botDifficulty: number;
  weapons: Record<"0" | "1", WeaponTuning>;
  explosives: Record<ExplosiveTuningKind, ExplosiveTuning>;
};

export const DEFAULT_EXPLOSIVE_TUNING: Record<ExplosiveTuningKind, ExplosiveTuning> = {
  grenade: { blastRadius: 4, blastImpulse: 1, blastDamage: 1 },
  impactGrenade: { blastRadius: 4, blastImpulse: 1, blastDamage: 1 },
};

export const DEFAULT_TUNING_PRESET: TuningPreset = {
  version: 1,
  name: "My tuning",
  mouseSensitivity: 0.0021,
  botDifficulty: 10,
  weapons: {
    "0": { damage: 75, fireRate: 8.5, reloadTime: 1.35 },
    "1": { damage: 34, fireRate: 5, reloadTime: 1.1 },
  },
  explosives: structuredClone(DEFAULT_EXPLOSIVE_TUNING),
};

const ACTIVE_PRESET_KEY = "blockout.tuning.active.v1";
const PRESETS_KEY = "blockout.tuning.presets.v1";
const DEFAULTS_KEY = "blockout.tuning.defaults.v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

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
  const explosives = source.explosives && typeof source.explosives === "object"
    ? source.explosives as Partial<Record<ExplosiveTuningKind, Partial<ExplosiveTuning>>>
    : {};
  const normalizeExplosive = (kind: ExplosiveTuningKind): ExplosiveTuning => {
    const value = explosives[kind];
    const fallback = DEFAULT_EXPLOSIVE_TUNING[kind];
    return {
      blastRadius: bounded(value?.blastRadius, fallback.blastRadius, 0.5, 12),
      blastImpulse: bounded(value?.blastImpulse, fallback.blastImpulse, 0, 5),
      blastDamage: bounded(value?.blastDamage, fallback.blastDamage, 0, 5),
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
    explosives: {
      grenade: normalizeExplosive("grenade"),
      impactGrenade: normalizeExplosive("impactGrenade"),
    },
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
