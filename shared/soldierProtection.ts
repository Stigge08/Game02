import { ARMOR_PROFILES, ARMOR_BY_CLASS } from "./playerCombatTuning.js";
export { HELMET_REDUCTION } from "./playerCombatTuning.js";
import type { SoldierClassId } from "./soldierClasses.js";

export function getSoldierArmorProfile(classId: SoldierClassId) {
  return ARMOR_PROFILES[ARMOR_BY_CLASS[classId]];
}

