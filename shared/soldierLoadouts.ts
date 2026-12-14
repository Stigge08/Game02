import { getSoldierClassDefinition, type SoldierClassId } from "./soldierClasses.js";
import { WEAPON_CATALOGUE, type WeaponId } from "./weapons.js";

export type SoldierToolOptionId =
  | "breach-kit"
  | "medical-kit"
  | "medical-kit-upgraded"
  | "ammo-supply-kit"
  | "ammo-supply-kit-upgraded"
  | "compact-artillery"
  | "sentry-gun-kit"
  | "sentry-gun-kit-light"
  | "sentry-gun-kit-heavy"
  | "repair-tool"
  | "proximity-mine-kit"
  | "binoculars";

export type SoldierToolOption = {
  id: SoldierToolOptionId;
  name: string;
  summary: string;
  capabilities: readonly string[];
};

export type SoldierToolConfiguration = {
  toolOptions: readonly SoldierToolOption[];
  availableToolOptionIds: readonly SoldierToolOptionId[];
  defaultToolOptionIds: readonly SoldierToolOptionId[];
  maxEquippedToolOptions: number;
};

const TOOL_CONFIGURATIONS = {
  assault: {
    toolOptions: [
      {
        id: "breach-kit",
        name: "Breach Kit",
        summary: "A frontline utility kit for opening and pressuring enemy positions.",
        capabilities: ["Breach and entry utility"],
      },
    ],
    availableToolOptionIds: ["breach-kit"],
    defaultToolOptionIds: ["breach-kit"],
    maxEquippedToolOptions: 1,
  },
  medic: {
    toolOptions: [
      {
        id: "medical-kit",
        name: "Medical Kit (Standard)",
        summary: "Keep teammates alive and bring downed squad members back into the fight.",
        capabilities: ["Revive downed teammates", "Throw medical packs to restore health"],
      },
      {
        id: "medical-kit-upgraded",
        name: "Medical Kit (Upgraded)",
        summary: "A medical kit with three unique-player healing charges.",
        capabilities: ["Revive downed teammates", "Throw medical packs to restore health"],
      },
    ],
    availableToolOptionIds: ["medical-kit", "medical-kit-upgraded"],
    defaultToolOptionIds: ["medical-kit"],
    maxEquippedToolOptions: 1,
  },
  support: {
    toolOptions: [
      {
        id: "ammo-supply-kit",
        name: "Ammo Supply Kit (Standard)",
        summary: "One player can refill firearm reserves and explosive ammunition.",
        capabilities: ["Deploy a portable ammunition crate", "Interact to resupply"],
      },
      {
        id: "ammo-supply-kit-upgraded",
        name: "Ammo Supply Kit (Upgraded)",
        summary: "Three different players can refill ammunition once each.",
        capabilities: ["Deploy a portable ammunition crate", "Interact to resupply"],
      },
      {
        id: "compact-artillery",
        name: "Compact Artillery",
        summary: "A compact deployable system for controlled indirect fire.",
        capabilities: ["Deploy and operate a compact indirect-fire system"],
      },
    ],
    availableToolOptionIds: ["ammo-supply-kit", "ammo-supply-kit-upgraded", "compact-artillery"],
    defaultToolOptionIds: ["ammo-supply-kit"],
    maxEquippedToolOptions: 1,
  },
  engineer: {
    toolOptions: [
      {
        id: "sentry-gun-kit",
        name: "Sentry Gun Kit (Standard)",
        summary: "A balanced automated training-target turret.",
        capabilities: ["Ground placement", "Owner activation", "Portable while inactive"],
      },
      {
        id: "sentry-gun-kit-light",
        name: "Sentry Gun Kit (Light)",
        summary: "Rapid small-caliber fire with a larger ammunition supply.",
        capabilities: ["Ground placement", "Owner activation", "Portable while inactive"],
      },
      {
        id: "sentry-gun-kit-heavy",
        name: "Sentry Gun Kit (Heavy)",
        summary: "Slow impact shells with a longer detection range. Blasts can hurt nearby players.",
        capabilities: ["Explosive impact shells", "Ground placement", "Owner activation", "Portable while inactive"],
      },
      {
        id: "repair-tool",
        name: "Repair Tool",
        summary: "Restore eligible friendly structures, equipment and deployables.",
        capabilities: ["Repair friendly structures, equipment and deployables"],
      },
    ],
    availableToolOptionIds: ["sentry-gun-kit", "sentry-gun-kit-light", "sentry-gun-kit-heavy", "repair-tool"],
    defaultToolOptionIds: ["sentry-gun-kit"],
    maxEquippedToolOptions: 1,
  },
  recon: {
    toolOptions: [
      {
        id: "proximity-mine-kit",
        name: "Proximity Mine Kit",
        summary: "Control approaches and protect flanks with proximity-triggered mines.",
        capabilities: ["Place proximity mines"],
      },
      {
        id: "binoculars",
        name: "Binoculars",
        summary: "Observe distant areas and gather target information.",
        capabilities: ["Long-range observation and target information"],
      },
    ],
    availableToolOptionIds: ["proximity-mine-kit", "binoculars"],
    defaultToolOptionIds: ["proximity-mine-kit"],
    maxEquippedToolOptions: 1,
  },
} as const satisfies Record<SoldierClassId, SoldierToolConfiguration>;

/**
 * Stage 4 default weapon loadout plus the configurable class-tool option pool.
 *
 * Weapon access remains shared: the primary is a starting recommendation, not
 * a class lock. Every role receives the Sidekick. All currently listed tool
 * options are available in the prototype; each class starts with its first
 * option and currently has one equipped slot. The configuration supports
 * multi-option loadouts without changing the player selection contract.
 *
 * The current weapon catalogue only contains the Arc Carbine and Sidekick, so
 * the Arc Carbine is the temporary primary fallback until role-fitting
 * primaries (SMGs, LMGs and precision rifles) are added.
 */
export type SoldierLoadout = {
  classId: SoldierClassId;
  primaryWeaponId: WeaponId;
  sidearmWeaponId: "sidekick";
  toolOptions: SoldierToolConfiguration["toolOptions"];
  availableToolOptionIds: SoldierToolConfiguration["availableToolOptionIds"];
  defaultToolOptionIds: SoldierToolConfiguration["defaultToolOptionIds"];
  maxEquippedToolOptions: number;
  weaponAccess: "shared";
};

export function getDefaultSoldierLoadout(classId: SoldierClassId): SoldierLoadout {
  const definition = getSoldierClassDefinition(classId);
  if (!definition) throw new Error(`Unknown soldier class: ${classId}`);

  const primary = WEAPON_CATALOGUE.find((weapon) =>
    definition.primaryWeaponCategories.includes(weapon.category),
  )?.id ?? "arc-carbine";
  const tools = TOOL_CONFIGURATIONS[classId];

  return {
    classId,
    primaryWeaponId: primary,
    sidearmWeaponId: "sidekick",
    toolOptions: tools.toolOptions,
    availableToolOptionIds: tools.availableToolOptionIds,
    defaultToolOptionIds: tools.defaultToolOptionIds,
    maxEquippedToolOptions: tools.maxEquippedToolOptions,
    weaponAccess: "shared",
  };
}

export function getSoldierToolConfiguration(classId: SoldierClassId): SoldierToolConfiguration {
  return TOOL_CONFIGURATIONS[classId];
}

/** Validates a client-selected tool list against the server-owned class configuration. */
export function isValidSoldierToolSelection(classId: unknown, toolOptionIds: unknown): boolean {
  if (typeof classId !== "string" || !getSoldierClassDefinition(classId)) return false;
  if (!Array.isArray(toolOptionIds)) return false;

  const configuration = TOOL_CONFIGURATIONS[classId as SoldierClassId];
  if (toolOptionIds.length > configuration.maxEquippedToolOptions) return false;
  if (!toolOptionIds.every((id) => typeof id === "string")) return false;
  if (new Set(toolOptionIds).size !== toolOptionIds.length) return false;

  return toolOptionIds.every((id) =>
    configuration.availableToolOptionIds.some((availableId) => availableId === id),
  );
}
