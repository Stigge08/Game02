import {
  getSoldierClassDefinition,
  type SoldierClassId,
} from "./soldierClasses.js";
import { getLauncher, getPrimaryWeapon, type LauncherId, type PrimaryWeaponId } from "./weapons.js";
import type { AdhesiveBombKind } from "./explosives.js";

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
  | "proximity-bomb-kit"
  | "binoculars";

export type SoldierToolOption = {
  id: SoldierToolOptionId;
  name: string;
  summary: string;
  capabilities: readonly string[];
};

export type BuiltInSoldierToolOptionId = Extract<
  SoldierToolOptionId,
  | "medical-kit"
  | "medical-kit-upgraded"
  | "ammo-supply-kit"
  | "ammo-supply-kit-upgraded"
  | "binoculars"
>;

export type SoldierToolConfiguration = {
  toolOptions: readonly SoldierToolOption[];
  availableToolOptionIds: readonly SoldierToolOptionId[];
  defaultToolOptionIds: readonly SoldierToolOptionId[];
  builtInToolOptionIds: readonly BuiltInSoldierToolOptionId[];
  maxEquippedToolOptions: number;
};

const TOOL_CONFIGURATIONS = {
  assault: {
    toolOptions: [
      {
        id: "breach-kit",
        name: "Breach Kit",
        summary:
          "Q equips Assault breach charges; right-click switches charge/detonator mode.",
        capabilities: [
          "Throw adhesive breach charges",
          "Owner-only remote detonation",
        ],
      },
    ],
    availableToolOptionIds: ["breach-kit"],
    defaultToolOptionIds: ["breach-kit"],
    builtInToolOptionIds: [],
    maxEquippedToolOptions: 1,
  },
  medic: {
    toolOptions: [
      {
        id: "medical-kit",
        name: "Medical Kit (Standard)",
        summary:
          "Keep teammates alive and bring downed squad members back into the fight.",
        capabilities: [
          "Revive downed teammates",
          "Throw medical packs to restore health",
        ],
      },
      {
        id: "medical-kit-upgraded",
        name: "Medical Kit (Upgraded)",
        summary: "A larger shared HP pool for repeated healing and small top-ups.",
        capabilities: [
          "Revive downed teammates",
          "Throw medical packs to restore health",
        ],
      },
    ],
    availableToolOptionIds: ["medical-kit", "medical-kit-upgraded"],
    defaultToolOptionIds: ["medical-kit"],
    builtInToolOptionIds: ["medical-kit", "medical-kit-upgraded"],
    maxEquippedToolOptions: 1,
  },
  support: {
    toolOptions: [
      {
        id: "ammo-supply-kit",
        name: "Ammo Supply Kit (Standard)",
        summary:
          "Shared ammunition stock; top-ups spend only the rounds restored.",
        capabilities: [
          "Deploy a portable ammunition crate",
          "Stay nearby to resupply repeatedly while stock remains",
        ],
      },
      {
        id: "ammo-supply-kit-upgraded",
        name: "Ammo Supply Kit (Upgraded)",
        summary: "An expanded shared ammunition pool for repeated resupply.",
        capabilities: [
          "Deploy a portable ammunition crate",
          "Stay nearby to resupply repeatedly while stock remains",
        ],
      },
      {
        id: "compact-artillery",
        name: "Compact Artillery",
        summary: "A compact deployable system for controlled indirect fire.",
        capabilities: ["Deploy and operate a compact indirect-fire system"],
      },
      {
        id: "sentry-gun-kit-heavy",
        name: "Sentry Gun Kit (Heavy)",
        summary:
          "Slow impact shells with a longer detection range. Blasts can hurt nearby players.",
        capabilities: [
          "Explosive impact shells",
          "Ground placement",
          "Owner activation",
          "Portable while inactive",
        ],
      },
    ],
    availableToolOptionIds: [
      "ammo-supply-kit",
      "ammo-supply-kit-upgraded",
      "compact-artillery",
      "sentry-gun-kit-heavy",
    ],
    defaultToolOptionIds: ["ammo-supply-kit", "compact-artillery"],
    builtInToolOptionIds: ["ammo-supply-kit", "ammo-supply-kit-upgraded"],
    maxEquippedToolOptions: 1,
  },
  engineer: {
    toolOptions: [
      {
        id: "sentry-gun-kit",
        name: "Sentry Gun Kit (Standard)",
        summary: "A balanced automated training-target turret.",
        capabilities: [
          "Ground placement",
          "Owner activation",
          "Portable while inactive",
        ],
      },
      {
        id: "sentry-gun-kit-light",
        name: "Sentry Gun Kit (Light)",
        summary: "Rapid small-caliber fire with a larger ammunition supply.",
        capabilities: [
          "Ground placement",
          "Owner activation",
          "Portable while inactive",
        ],
      },
    ],
    availableToolOptionIds: ["sentry-gun-kit", "sentry-gun-kit-light"],
    defaultToolOptionIds: ["sentry-gun-kit"],
    builtInToolOptionIds: [],
    maxEquippedToolOptions: 1,
  },
  recon: {
    toolOptions: [
      {
        id: "proximity-bomb-kit",
        name: "Proximity Bomb Kit",
        summary:
          "Q equips throwable adhesive bombs that arm on surfaces and detect enemies.",
        capabilities: ["Throw adhesive proximity bombs", "Automatic enemy proximity detonation"],
      },
      {
        id: "binoculars",
        name: "Binoculars",
        summary: "Observe distant areas and gather target information.",
        capabilities: ["Long-range observation and target information"],
      },
    ],
    availableToolOptionIds: ["proximity-bomb-kit", "binoculars"],
    defaultToolOptionIds: ["proximity-bomb-kit", "binoculars"],
    builtInToolOptionIds: ["binoculars"],
    maxEquippedToolOptions: 1,
  },
} as const satisfies Record<SoldierClassId, SoldierToolConfiguration>;

export function equippedBombKind(classId: string, optionIds: readonly string[]): AdhesiveBombKind | undefined {
  if (hasSoldierToolOption(classId, optionIds, "breach-kit")) return "stickyBomb";
  if (hasSoldierToolOption(classId, optionIds, "proximity-bomb-kit")) return "proximityBomb";
  return undefined;
}

/**
 * Stage 4 default weapon loadout plus the configurable class-tool option pool.
 *
 * Weapon access remains shared: the primary is a starting recommendation, not
 * a class lock. Every role receives the Sidekick. All currently listed tool
 * options are available in the prototype. Built-in equipment is independent
 * of the deployable slots; variant selection uses the same loadout contract.
 *
 */
export type SoldierLoadout = {
  classId: SoldierClassId;
  primaryWeaponId: PrimaryWeaponId;
  sidearmWeaponId: "sidekick";
  launcherId: LauncherId;
  toolOptions: SoldierToolConfiguration["toolOptions"];
  availableToolOptionIds: SoldierToolConfiguration["availableToolOptionIds"];
  defaultToolOptionIds: SoldierToolConfiguration["defaultToolOptionIds"];
  builtInToolOptionIds: SoldierToolConfiguration["builtInToolOptionIds"];
  maxEquippedToolOptions: number;
  weaponAccess: "shared";
};

const DEFAULT_PRIMARIES = {
  assault: "assault-rifle",
  medic: "submachine-gun",
  support: "light-machine-gun",
  engineer: "short-barrel-rifle",
  recon: "bolt-action-rifle",
} as const satisfies Record<SoldierClassId, PrimaryWeaponId>;

export function resolveSoldierWeapons(classId: SoldierClassId, primaryWeaponId?: unknown, launcherId?: unknown) {
  const primary = primaryWeaponId === undefined ? DEFAULT_PRIMARIES[classId] : getPrimaryWeapon(primaryWeaponId)?.id;
  const launcher = launcherId === undefined ? "grenade-launcher" : getLauncher(launcherId)?.id;
  return primary && launcher ? { primaryWeaponId: primary, launcherId: launcher } : undefined;
}

export function getDefaultSoldierLoadout(
  classId: SoldierClassId,
): SoldierLoadout {
  const definition = getSoldierClassDefinition(classId);
  if (!definition) throw new Error(`Unknown soldier class: ${classId}`);

  const tools = TOOL_CONFIGURATIONS[classId];

  return {
    classId,
    primaryWeaponId: DEFAULT_PRIMARIES[classId],
    sidearmWeaponId: "sidekick",
    launcherId: "grenade-launcher",
    toolOptions: tools.toolOptions,
    availableToolOptionIds: tools.availableToolOptionIds,
    defaultToolOptionIds: tools.defaultToolOptionIds,
    builtInToolOptionIds: tools.builtInToolOptionIds,
    maxEquippedToolOptions: tools.maxEquippedToolOptions,
    weaponAccess: "shared",
  };
}

export function getSoldierToolConfiguration(
  classId: SoldierClassId,
): SoldierToolConfiguration {
  return TOOL_CONFIGURATIONS[classId];
}

export function getBuiltInSoldierToolOption(
  classId: string,
  selected: readonly string[],
): BuiltInSoldierToolOptionId | undefined {
  const definition = getSoldierClassDefinition(classId);
  if (!definition) return;
  const configuration: SoldierToolConfiguration =
    TOOL_CONFIGURATIONS[definition.id];
  return (
    configuration.builtInToolOptionIds.find((id) => selected.includes(id)) ??
    configuration.builtInToolOptionIds[0]
  );
}

export function hasSoldierToolOption(
  classId: string,
  selected: readonly string[],
  toolId: string,
): boolean {
  const definition = getSoldierClassDefinition(classId);
  if (!definition) return false;
  const configuration: SoldierToolConfiguration =
    TOOL_CONFIGURATIONS[definition.id];
  return (
    toolId === getBuiltInSoldierToolOption(classId, selected) ||
    (configuration.availableToolOptionIds.some((id) => id === toolId) &&
      selected.includes(toolId) &&
      !configuration.builtInToolOptionIds.some((id) => id === toolId))
  );
}

/** Validates a client-selected tool list against the server-owned class configuration. */
export function isValidSoldierToolSelection(
  classId: unknown,
  toolOptionIds: unknown,
): boolean {
  if (typeof classId !== "string" || !getSoldierClassDefinition(classId))
    return false;
  if (!Array.isArray(toolOptionIds)) return false;

  const configuration: SoldierToolConfiguration =
    TOOL_CONFIGURATIONS[classId as SoldierClassId];
  if (!toolOptionIds.every((id) => typeof id === "string")) return false;
  if (new Set(toolOptionIds).size !== toolOptionIds.length) return false;
  const builtInCount = toolOptionIds.filter((id) =>
    configuration.builtInToolOptionIds.some((builtIn) => builtIn === id),
  ).length;
  if (
    builtInCount > 1 ||
    toolOptionIds.length - builtInCount > configuration.maxEquippedToolOptions
  )
    return false;

  return toolOptionIds.every((id) =>
    configuration.availableToolOptionIds.some(
      (availableId) => availableId === id,
    ),
  );
}
