import type { SoldierClassId } from "./soldierClasses.js";

const ARMOR_PROFILES = {
  light: { tier: "light", torsoReduction: 0.1 },
  medium: { tier: "medium", torsoReduction: 0.2 },
  heavy: { tier: "heavy", torsoReduction: 0.3 },
} as const;

const ARMOR_BY_CLASS = {
  assault: "medium",
  medic: "light",
  support: "heavy",
  engineer: "medium",
  recon: "light",
} as const satisfies Record<SoldierClassId, keyof typeof ARMOR_PROFILES>;

export function getSoldierArmorProfile(classId: SoldierClassId) {
  return ARMOR_PROFILES[ARMOR_BY_CLASS[classId]];
}

export const HELMET_REDUCTION = { min: 0.65, max: 0.85 } as const;
