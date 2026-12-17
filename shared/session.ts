import type { PoseMessage } from "./protocol.js";
import type { SoldierClassId } from "./soldierClasses.js";
import type { BinocularSpot } from "./binoculars.js";
import type { CheckpointResult } from "./checkpoint.js";
import type { LauncherId, PrimaryWeaponId } from "./weapons.js";
import type { RuntimeMapDefinition } from "./runtimeMap.js";

export const SESSION_VERSION = 3;
export const RECONNECT_SECONDS = 30;
export const SESSION_MESSAGES = {
  synchronize: "session-synchronize",
  snapshot: "session-snapshot",
  inventory: "session-inventory",
} as const;

export type WeaponInventorySnapshot = {
  ammo: number;
  reserveAmmo: number;
  fireCooldown: number;
  reloadTimer: number;
};

export type InventorySnapshot = {
  weapons: WeaponInventorySnapshot[];
  stickyAmmo: number;
  grenades: number;
  selectedWeapon: number;
};

export type SessionLoadout = {
  classId: SoldierClassId;
  toolOptionIds: string[];
  primaryWeaponId?: PrimaryWeaponId;
  launcherId?: LauncherId;
};

export type SessionSnapshot = {
  version: typeof SESSION_VERSION;
  pose: PoseMessage;
  health: number;
  alive: boolean;
  downed: boolean;
  bleedoutRemaining: number;
  attacker?: string;
  kills: number;
  deaths: number;
  loadout: SessionLoadout;
  pendingLoadout?: SessionLoadout;
  inventory: InventorySnapshot;
  botDifficulty: number;
  bricks: { index: number; value: number }[];
  scenario: string;
  spots: BinocularSpot[];
  result?: CheckpointResult;
  runtimeMap?: RuntimeMapDefinition;
};
