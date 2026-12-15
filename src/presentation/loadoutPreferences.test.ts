import { describe, expect, it, vi } from "vitest";
import type { SessionLoadout } from "../../shared/session.js";
import { readLoadoutPreference, writeLoadoutPreference } from "./loadoutPreferences";
import { readRifleOptic, writeRifleOptic } from "./rifleOptics";

function createStorage() {
  const data = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  });
  return storage;
}

describe("Deploy equipment preferences", () => {
  it("restores both weapon slots and both kit types separately for each class", () => {
    const storage = createStorage();
    const support: SessionLoadout = {
      classId: "support", primaryWeaponId: "designated-marksman-rifle", launcherId: "rocket-launcher",
      toolOptionIds: ["sentry-gun-kit-heavy", "ammo-supply-kit-upgraded"],
    };
    const medic: SessionLoadout = {
      classId: "medic", primaryWeaponId: "arc-carbine", launcherId: "grenade-launcher",
      toolOptionIds: ["medical-kit-upgraded"],
    };
    writeLoadoutPreference(storage(), support);
    writeLoadoutPreference(storage(), medic);
    expect(readLoadoutPreference(storage(), "support")).toEqual(support);
    expect(readLoadoutPreference(storage(), "medic")).toEqual(medic);
    expect(readLoadoutPreference(storage(), "engineer")).toBeUndefined();
  });

  it("discards stale or incompatible equipment without discarding still-valid selections", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const read = { getItem: () => JSON.stringify({
        primaryWeaponId: "sidekick", launcherId: "rocket-launcher", toolOptionIds: ["breach-kit"],
      }) };
      expect(readLoadoutPreference(read, "support")).toEqual({
        classId: "support", primaryWeaponId: undefined, launcherId: "rocket-launcher", toolOptionIds: [],
      });
      expect(readLoadoutPreference({ getItem: () => "{" }, "support")).toBeUndefined();
    } finally {
      warn.mockRestore();
    }
  });

  it("remembers a factory sight on one rifle without changing the others", () => {
    const storage = createStorage();
    writeRifleOptic(storage(), "assault-rifle", "factory");
    expect(readRifleOptic(storage(), "assault-rifle")).toBe("factory");
    expect(readRifleOptic(storage(), "short-barrel-rifle")).toBe("arc-optic");
    writeRifleOptic(storage(), "assault-rifle", "arc-optic");
    expect(readRifleOptic(storage(), "assault-rifle")).toBe("arc-optic");
  });

  it("defaults the bolt-action to its factory scope but honors a stored Arc Optic choice", () => {
    const storage = createStorage();
    expect(readRifleOptic(storage(), "bolt-action-rifle")).toBe("factory");
    writeRifleOptic(storage(), "bolt-action-rifle", "arc-optic");
    expect(readRifleOptic(storage(), "bolt-action-rifle")).toBe("arc-optic");
  });

  it("remembers the long-range scope only on the bolt-action rifle", () => {
    const storage = createStorage();
    writeRifleOptic(storage(), "bolt-action-rifle", "long-range");
    expect(readRifleOptic(storage(), "bolt-action-rifle")).toBe("long-range");
    expect(() => writeRifleOptic(storage(), "designated-marksman-rifle", "long-range")).toThrow("Invalid optic");
    expect(readRifleOptic(storage(), "designated-marksman-rifle")).toBe("arc-optic");
  });
});
