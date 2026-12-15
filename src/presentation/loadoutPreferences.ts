import type { SessionLoadout } from "../../shared/session.js";
import type { SoldierClassId } from "../../shared/soldierClasses.js";
import { isValidSoldierToolSelection } from "../../shared/soldierLoadouts.js";
import { getLauncher, getPrimaryWeapon } from "../../shared/weapons.js";

const key = (classId: SoldierClassId) => `blockout.soldier-loadout.${classId}`;

export function readLoadoutPreference(storage: Pick<Storage, "getItem">, classId: SoldierClassId): SessionLoadout | undefined {
  const raw = storage.getItem(key(classId));
  if (raw === null) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.warn(`Could not read saved loadout for ${classId}`, error);
    return;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    console.warn(`Invalid saved loadout for ${classId}`);
    return;
  }
  const saved: Partial<Record<keyof SessionLoadout, unknown>> = parsed;
  const { toolOptionIds } = saved;
  const validTools = Array.isArray(toolOptionIds) && toolOptionIds.every((id): id is string => typeof id === "string")
    && isValidSoldierToolSelection(classId, toolOptionIds);
  const primaryWeaponId = getPrimaryWeapon(saved.primaryWeaponId)?.id;
  const launcherId = getLauncher(saved.launcherId)?.id;
  if (!validTools || !primaryWeaponId || !launcherId) {
    console.warn(`Unavailable equipment in saved loadout for ${classId}; using defaults for invalid choices`);
  }
  return { classId, toolOptionIds: validTools ? toolOptionIds : [], primaryWeaponId, launcherId };
}

export function writeLoadoutPreference(storage: Pick<Storage, "setItem">, loadout: SessionLoadout): void {
  const { classId, toolOptionIds, primaryWeaponId, launcherId } = loadout;
  storage.setItem(key(classId), JSON.stringify({ toolOptionIds, primaryWeaponId, launcherId }));
}
