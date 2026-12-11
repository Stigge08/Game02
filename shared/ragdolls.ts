export type RagdollKind = "player" | "target";
/** -1 represents an unarmed ragdoll; 0..2 mirror the player's available loadout. */
export type RagdollWeaponSlot = -1 | 0 | 1 | 2;
type Vector = { x: number; y: number; z: number };
type Tuple = [number, number, number];

/** Server-authored trigger data; each client simulates the ragdoll locally from it. */
export type RagdollSnapshot = {
  id: string;
  kind: RagdollKind;
  weaponSlot: RagdollWeaponSlot;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Velocity of the body at the moment of death (m/s). */
  vx: number;
  vy: number;
  vz: number;
  /** Hit impulse applied to the chest when the ragdoll starts (N·s). */
  ix: number;
  iy: number;
  iz: number;
  remaining: number;
};

export type RagdollSpawn = Omit<RagdollSnapshot, "id" | "kind" | "remaining">;

export const RAGDOLL_BUDGET = 8;
export const RAGDOLL_LIFETIME_SECONDS = 12;
/** Late joiners see ragdolls older than this settle in place instead of replaying the hit impulse. */
export const RAGDOLL_REPLAY_WINDOW_SECONDS = 1;
export const MAX_RAGDOLL_IMPULSE = 60;

export type RagdollPartName =
  | "pelvis" | "chest" | "head"
  | "upper-arm-left" | "lower-arm-left" | "hand-left"
  | "upper-arm-right" | "lower-arm-right" | "hand-right"
  | "upper-leg-left" | "lower-leg-left" | "foot-left"
  | "upper-leg-right" | "lower-leg-right" | "foot-right";

export type RagdollShape =
  | { kind: "box"; half: Tuple }
  | { kind: "capsule"; halfHeight: number; radius: number }
  | { kind: "ball"; radius: number };

export type RagdollPartDef = { name: RagdollPartName; center: Tuple; shape: RagdollShape; mass: number };

/** Angular limits in radians about the parent-local X (pitch), Y (twist) and Z (roll) axes. */
export type RagdollJointDef =
  | { kind: "spherical"; parent: RagdollPartName; child: RagdollPartName; point: Tuple; limits: { x: [number, number]; y: [number, number]; z: [number, number] } }
  | { kind: "revolute"; parent: RagdollPartName; child: RagdollPartName; point: Tuple; axis: Tuple; limits: [number, number] };

// Rest pose: feet on y = 0, facing -Z. Parts are separated by small gaps so nothing starts interpenetrating.
const side = (name: "left" | "right") => (name === "left" ? -1 : 1);
const arm = (s: "left" | "right"): RagdollPartDef[] => [
  { name: `upper-arm-${s}`, center: [0.25 * side(s), 1.31, 0], shape: { kind: "capsule", halfHeight: 0.1, radius: 0.05 }, mass: 2 },
  { name: `lower-arm-${s}`, center: [0.25 * side(s), 1.005, 0], shape: { kind: "capsule", halfHeight: 0.09, radius: 0.045 }, mass: 1.5 },
  { name: `hand-${s}`, center: [0.25 * side(s), 0.8, 0], shape: { kind: "box", half: [0.035, 0.055, 0.03] }, mass: 0.5 },
];
const leg = (s: "left" | "right"): RagdollPartDef[] => [
  { name: `upper-leg-${s}`, center: [0.095 * side(s), 0.63, 0], shape: { kind: "capsule", halfHeight: 0.13, radius: 0.065 }, mass: 6 },
  { name: `lower-leg-${s}`, center: [0.095 * side(s), 0.245, 0], shape: { kind: "capsule", halfHeight: 0.12, radius: 0.055 }, mass: 3.5 },
  { name: `foot-${s}`, center: [0.095 * side(s), 0.03, -0.04], shape: { kind: "box", half: [0.05, 0.03, 0.1] }, mass: 1 },
];

export const RAGDOLL_PARTS: readonly RagdollPartDef[] = [
  { name: "pelvis", center: [0, 0.95, 0], shape: { kind: "box", half: [0.16, 0.1, 0.1] }, mass: 10 },
  { name: "chest", center: [0, 1.27, 0], shape: { kind: "box", half: [0.19, 0.2, 0.11] }, mass: 14 },
  { name: "head", center: [0, 1.61, 0], shape: { kind: "ball", radius: 0.11 }, mass: 4 },
  ...arm("left"), ...arm("right"), ...leg("left"), ...leg("right"),
];

const armJoints = (s: "left" | "right"): RagdollJointDef[] => [
  { kind: "spherical", parent: "chest", child: `upper-arm-${s}`, point: [0.25 * side(s), 1.44, 0],
    limits: { x: [-1.6, 1.6], y: [-0.8, 0.8], z: s === "left" ? [-1.4, 0.3] : [-0.3, 1.4] } },
  // Elbows only bend forward: positive rotation about +X swings the forearm toward -Z.
  { kind: "revolute", parent: `upper-arm-${s}`, child: `lower-arm-${s}`, point: [0.25 * side(s), 1.15, 0], axis: [1, 0, 0], limits: [0, 2.4] },
  { kind: "spherical", parent: `lower-arm-${s}`, child: `hand-${s}`, point: [0.25 * side(s), 0.862, 0],
    limits: { x: [-0.6, 0.6], y: [-0.4, 0.4], z: [-0.4, 0.4] } },
];
const legJoints = (s: "left" | "right"): RagdollJointDef[] => [
  { kind: "spherical", parent: "pelvis", child: `upper-leg-${s}`, point: [0.095 * side(s), 0.84, 0],
    limits: { x: [-0.5, 1.6], y: [-0.5, 0.5], z: s === "left" ? [-0.8, 0.2] : [-0.2, 0.8] } },
  // Knees only bend backward: negative rotation about +X swings the shin toward +Z.
  { kind: "revolute", parent: `upper-leg-${s}`, child: `lower-leg-${s}`, point: [0.095 * side(s), 0.43, 0], axis: [1, 0, 0], limits: [-2.3, 0] },
  { kind: "spherical", parent: `lower-leg-${s}`, child: `foot-${s}`, point: [0.095 * side(s), 0.065, 0],
    limits: { x: [-0.5, 0.5], y: [-0.2, 0.2], z: [-0.3, 0.3] } },
];

export const RAGDOLL_JOINTS: readonly RagdollJointDef[] = [
  { kind: "spherical", parent: "pelvis", child: "chest", point: [0, 1.06, 0], limits: { x: [-0.4, 0.7], y: [-0.4, 0.4], z: [-0.35, 0.35] } },
  { kind: "spherical", parent: "chest", child: "head", point: [0, 1.485, 0], limits: { x: [-0.6, 0.7], y: [-0.8, 0.8], z: [-0.4, 0.4] } },
  ...armJoints("left"), ...armJoints("right"), ...legJoints("left"), ...legJoints("right"),
];

export function ragdollPart(name: RagdollPartName): RagdollPartDef {
  const part = RAGDOLL_PARTS.find((candidate) => candidate.name === name);
  if (!part) throw new Error(`Unknown ragdoll part: ${name}`);
  return part;
}

/** Body-local anchors of a joint; both resolve to the same rest-pose point by construction. */
export function ragdollJointAnchors(joint: RagdollJointDef): { parent: Vector; child: Vector } {
  const parent = ragdollPart(joint.parent).center;
  const child = ragdollPart(joint.child).center;
  const [x, y, z] = joint.point;
  return {
    parent: { x: x - parent[0], y: y - parent[1], z: z - parent[2] },
    child: { x: x - child[0], y: y - child[1], z: z - child[2] },
  };
}

export function clampRagdollImpulse(impulse: Vector): Vector {
  const length = Math.hypot(impulse.x, impulse.y, impulse.z);
  if (!Number.isFinite(length) || length === 0) return { x: 0, y: 0, z: 0 };
  const scale = Math.min(1, MAX_RAGDOLL_IMPULSE / length);
  return { x: impulse.x * scale, y: impulse.y * scale, z: impulse.z * scale };
}

/** Server-side bookkeeping: who is ragdolled, with what trigger, for how long. No physics runs here. */
export class RagdollRegistry {
  private readonly entries = new Map<string, RagdollSnapshot>();

  get size(): number {
    return this.entries.size;
  }

  spawn(id: string, kind: RagdollKind, spawn: RagdollSpawn): boolean {
    if (this.entries.has(id)) return true;
    if (this.entries.size >= RAGDOLL_BUDGET) {
      const oldest = [...this.entries.values()].sort((a, b) => a.remaining - b.remaining)[0];
      this.entries.delete(oldest.id);
    }
    const impulse = clampRagdollImpulse({ x: spawn.ix, y: spawn.iy, z: spawn.iz });
    this.entries.set(id, { ...spawn, id, kind, ix: impulse.x, iy: impulse.y, iz: impulse.z, remaining: RAGDOLL_LIFETIME_SECONDS });
    return true;
  }

  remove(id: string): void {
    this.entries.delete(id);
  }

  snapshots(): RagdollSnapshot[] {
    return [...this.entries.values()].map((entry) => ({ ...entry }));
  }

  step(delta: number): string[] {
    const removed: string[] = [];
    for (const [id, entry] of this.entries) {
      entry.remaining -= delta;
      if (entry.remaining > 0) continue;
      this.entries.delete(id);
      removed.push(id);
    }
    return removed;
  }
}
