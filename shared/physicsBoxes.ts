// Physics constants and box definitions shared by the client sandbox and the server simulation.
import { BARRELS, type BarrelKind } from "./barrels.js";
import { PHYSICS_ASSET_TUNING as ASSET } from "./physicsAssetTuning.js";

export const PHYSICS_TIMESTEP = 1 / 60;
export const PHYSICS_GRAVITY = -21;
export const GROUND_HALF_EXTENT = 19;

export const SANDBOX_BOX_SIZE = ASSET.standardBox.size;
export const MAX_STRESS_BOXES = 500;
export const STRESS_BOX_SIZE = ASSET.stressBox.size;
export const STRESS_BOX_MASS = ASSET.stressBox.mass;
export const DEFAULT_BOX_MATERIAL = ASSET.standardBox.materialId;
export const DEFAULT_BOX_FRICTION = ASSET.standardBox.friction;
export const DEFAULT_BOX_RESTITUTION = ASSET.standardBox.restitution;
export type BoxDef = {
  id: string;
  position: { x: number; y: number; z: number };
  mass: number;
  size: number;
  friction?: number;
  restitution?: number;
  materialId?: string;
  /** Barrels use an upright cylinder collider; `size` is then the barrel height. */
  barrel?: BarrelKind;
  /** Optional per-instance cylinder radius for scaled authored barrels. */
  barrelRadius?: number;
  /** Explosive lifecycle without changing the cuboid collider or its ordinary blast impulse. */
  explosive?: boolean;
  initiallyDisabled?: boolean;
};
export const BOXES: readonly BoxDef[] = [
  {
    id: "physics-stack-bottom",
    position: { x: -4.5, y: 1, z: 4.5 },
    mass: ASSET.stackedBox.mass,
    size: ASSET.stackedBox.size,
    friction: ASSET.stackedBox.friction,
    restitution: ASSET.stackedBox.restitution,
  },
  {
    id: "physics-stack-middle",
    position: { x: -4.5, y: 2.2, z: 4.5 },
    mass: ASSET.stackedBox.mass,
    size: ASSET.stackedBox.size,
    friction: ASSET.stackedBox.friction,
    restitution: ASSET.stackedBox.restitution,
  },
  {
    id: "physics-stack-top",
    position: { x: -4.5, y: 3.4, z: 4.5 },
    mass: ASSET.stackedBox.mass,
    size: ASSET.stackedBox.size,
    friction: ASSET.stackedBox.friction,
    restitution: ASSET.stackedBox.restitution,
  },
  {
    id: "physics-target-box",
    position: { x: 0, y: 2.1, z: 1.6 },
    mass: ASSET.targetBox.mass,
    size: ASSET.targetBox.size,
  },
  {
    id: "physics-roof-left",
    position: { x: -13.2, y: 3.1, z: -9 },
    mass: ASSET.lightProp.mass,
    size: ASSET.lightProp.size,
    friction: ASSET.lightProp.friction,
    restitution: ASSET.lightProp.restitution,
  },
  {
    id: "physics-roof-middle",
    position: { x: -12, y: 3.1, z: -9 },
    mass: ASSET.lightProp.mass,
    size: ASSET.lightProp.size,
    friction: ASSET.lightProp.friction,
    restitution: ASSET.lightProp.restitution,
  },
  {
    id: "physics-roof-right",
    position: { x: -10.8, y: 3.1, z: -9 },
    mass: ASSET.lightProp.mass,
    size: ASSET.lightProp.size,
    friction: ASSET.lightProp.friction,
    restitution: ASSET.lightProp.restitution,
  },
  ...[-1.8, -0.6, 0.6, 1.8].map((x, index) => ({
    id: `physics-gate-box-${index + 1}`,
    position: { x, y: 2.05, z: 7.2 },
    mass: ASSET.lightProp.mass,
    size: ASSET.lightProp.size,
    friction: ASSET.lightProp.friction,
    restitution: ASSET.lightProp.restitution,
  })),
  {
    id: "physics-heavy-box",
    position: { x: -9.2, y: 3.2, z: -12.4 },
    mass: ASSET.heavyBox.mass,
    size: ASSET.heavyBox.size,
    friction: ASSET.heavyBox.friction,
    restitution: ASSET.heavyBox.restitution,
    materialId: ASSET.heavyBox.materialId,
  },
  ...BARRELS,
];
