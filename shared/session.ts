import type { PoseMessage } from "./protocol.js";
import type { SoldierClassId } from "./soldierClasses.js";

export const SESSION_VERSION = 1;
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
  stickyReloadRemaining: number;
  selectedWeapon: number;
};

export type SessionLoadout = {
  classId: SoldierClassId;
  toolOptionIds: string[];
};

export type SessionSnapshot = {
  version: typeof SESSION_VERSION;
  pose: PoseMessage;
  health: number;
  alive: boolean;
  downed: boolean;
  bleedoutRemaining: number;
  kills: number;
  deaths: number;
  loadout: SessionLoadout;
  pendingLoadout?: SessionLoadout;
  inventory: InventorySnapshot;
  botDifficulty: number;
  bricks: { index: number; value: number }[];
  scenario: string;
};
