import { getSoldierClassDefinition, SOLDIER_CLASSES, type SoldierClassId } from "./soldierClasses.js";
import { getWeaponDefinition, type WeaponId } from "./weapons.js";

/**
 * Stage 4 default role loadouts.
 *
 * Weapon access remains shared: the primary is a starting recommendation, not
 * a class lock. Every role receives the Sidekick. A class's special tool and
 * its role-defining capabilities are fixed to that class.
 *
 * The current catalogue only contains the Arc Carbine and Sidekick, so the
 * Arc Carbine is the temporary primary fallback until role-fitting primaries
 * (SMGs, LMGs and precision rifles) are added to the catalogue.
 */
export type SoldierSpecialToolId =
  | "breach-kit"
  | "medical-kit"
  | "ammo-supply-kit"
  | "repair-and-resupply-tool"
  | "proximity-mine-kit";

export type SoldierSpecialTool = {
  id: SoldierSpecialToolId;
  name: string;
  summary: string;
  capabilities: readonly string[];
};

export type SoldierLoadout = {
  classId: SoldierClassId;
  primaryWeaponId: WeaponId;
  sidearmWeaponId: "sidekick";
  specialTool: SoldierSpecialTool;
  weaponAccess: "shared";
};

const SPECIAL_TOOLS: Record<SoldierClassId, SoldierSpecialTool> = {
  assault: {
    id: "breach-kit",
    name: "Breach Kit",
    summary: "A frontline utility kit for opening and pressuring enemy positions.",
    capabilities: ["Breach and entry utility"],
  },
  medic: {
    id: "medical-kit",
    name: "Medical Kit",
    summary: "Keep teammates alive and bring downed squad members back into the fight.",
    capabilities: ["Revive downed teammates", "Throw medical packs to restore health"],
  },
  support: {
    id: "ammo-supply-kit",
    name: "Ammo Supply Kit",
    summary: "Keep the squad supplied during sustained engagements.",
    capabilities: ["Deploy an ammunition resupply point"],
  },
  engineer: {
    id: "repair-and-resupply-tool",
    name: "Repair & Resupply Tool",
    summary: "Maintain friendly equipment and keep nearby teammates equipped.",
    capabilities: ["Repair friendly equipment and structures", "Provide ammunition"],
  },
  recon: {
    id: "proximity-mine-kit",
    name: "Proximity Mine Kit",
    summary: "Control approaches and protect flanks with proximity-triggered mines.",
    capabilities: ["Place proximity mines", "Observe and report enemy positions"],
  },
};

export function getDefaultSoldierLoadout(classId: SoldierClassId): SoldierLoadout {
  const definition = getSoldierClassDefinition(classId);
  if (!definition) throw new Error(`Unknown soldier class: ${classId}`);

  // The catalogue is intentionally small at this stage. Prefer the first
  // available role category when one exists; otherwise use the documented
  // universal prototype primary until the arsenal contains that category.
  const primary = definition.primaryWeaponCategories
    .map((category) => {
      const match = SOLDIER_CLASSES.length > 0
        ? (["arc-carbine"] as const).find((id) => getWeaponDefinition(id)?.category === category)
        : undefined;
      return match;
    })
    .find((id): id is WeaponId => id !== undefined) ?? "arc-carbine";

  return {
    classId,
    primaryWeaponId: primary,
    sidearmWeaponId: "sidekick",
    specialTool: SPECIAL_TOOLS[classId],
    weaponAccess: "shared",
  };
}

export function getSoldierSpecialTool(classId: SoldierClassId): SoldierSpecialTool {
  return SPECIAL_TOOLS[classId];
}
