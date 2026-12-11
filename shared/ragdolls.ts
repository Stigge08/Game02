export type RagdollKind = "player" | "target";

export type RagdollSnapshot = {
  id: string;
  kind: RagdollKind;
  weaponSlot: 0 | 1 | 2;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  remaining: number;
};

export const RAGDOLL_BUDGET = 8;
export const RAGDOLL_LIFETIME_SECONDS = 12;
