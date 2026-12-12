// Physics constants and box definitions shared by the client sandbox and the server simulation.
import { BARRELS, type BarrelKind } from "./barrels.js";

export const PHYSICS_TIMESTEP = 1 / 60;
export const PHYSICS_GRAVITY = -21;
export const GROUND_HALF_EXTENT = 19;

export const SANDBOX_BOX_SIZE = 1;
export const MAX_STRESS_BOXES = 500;
export const STRESS_BOX_SIZE = 0.5;
export const STRESS_BOX_MASS = 0.5;
export const DEFAULT_BOX_MATERIAL = "material-physics-box";
export const DEFAULT_BOX_FRICTION = 0.7;
export const DEFAULT_BOX_RESTITUTION = 0.05;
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
};
export const BOXES: readonly BoxDef[] = [
  {
    id: "physics-stack-bottom",
    position: { x: -4.5, y: 1, z: 4.5 },
    mass: 1,
    size: SANDBOX_BOX_SIZE,
    friction: 0.9,
    restitution: 0.02,
  },
  {
    id: "physics-stack-middle",
    position: { x: -4.5, y: 2.2, z: 4.5 },
    mass: 1,
    size: SANDBOX_BOX_SIZE,
    friction: 0.9,
    restitution: 0.02,
  },
  {
    id: "physics-stack-top",
    position: { x: -4.5, y: 3.4, z: 4.5 },
    mass: 1,
    size: SANDBOX_BOX_SIZE,
    friction: 0.9,
    restitution: 0.02,
  },
  {
    id: "physics-target-box",
    position: { x: 0, y: 2.1, z: 1.6 },
    mass: 0.1,
    size: SANDBOX_BOX_SIZE,
  },
  {
    id: "physics-roof-left",
    position: { x: -13.2, y: 3.1, z: -9 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  },
  {
    id: "physics-roof-middle",
    position: { x: -12, y: 3.1, z: -9 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  },
  {
    id: "physics-roof-right",
    position: { x: -10.8, y: 3.1, z: -9 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  },
  ...[-1.8, -0.6, 0.6, 1.8].map((x, index) => ({
    id: `physics-gate-box-${index + 1}`,
    position: { x, y: 2.05, z: 7.2 },
    mass: 0.1,
    size: 0.5,
    friction: 0.4,
    restitution: 0.3,
  })),
  {
    id: "physics-heavy-box",
    position: { x: -9.2, y: 3.2, z: -12.4 },
    mass: 8,
    size: 0.6,
    friction: 0.8,
    restitution: 0,
    materialId: "material-physics-heavy",
  },
  ...BARRELS,
];
