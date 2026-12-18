import { ARENA_BRICKS, brickColliderBounds } from "./fracture.js";
import { SUPPLY_STATION_SIZE, type ResupplyStation } from "./ammoCrate.js";
import type { OrientedBox } from "./rubble.js";

export type ArenaBox = {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  materialId: string;
  collidable?: boolean;
  blocksShots?: boolean;
  supplyStation?: true;
};

export const TRAINING_RANGE_MAP = {
  id: "training-range-main",
  name: "Training Range (Legacy)",
  description: "An open sandbox for movement, weapons, physics objects and structural destruction.",
  summary: "SANDBOX · UP TO 8 PLAYERS",
  preview: "training-range",
} as const;

export const RANGE_RESUPPLY_STATIONS = [{ id: "range-supply", x: -15, y: 0.6, z: 13 }] as const;

export function supplyStationBox(station: ResupplyStation): ArenaBox {
  return {
    id: station.id,
    position: [station.x, SUPPLY_STATION_SIZE[1] / 2, station.z],
    size: [...SUPPLY_STATION_SIZE],
    materialId: "material-supply-station",
    supplyStation: true,
  };
}

export const ARENA_BOXES: readonly ArenaBox[] = [
  ...RANGE_RESUPPLY_STATIONS.map(supplyStationBox),
];

export type Aabb = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  oriented?: OrientedBox;
  blocksBlast?: boolean;
};

export function boxBounds(box: Pick<ArenaBox, "position" | "size">): Aabb {
  const [px, py, pz] = box.position;
  const [sx, sy, sz] = box.size;
  return {
    minX: px - sx / 2,
    maxX: px + sx / 2,
    minY: py - sy / 2,
    maxY: py + sy / 2,
    minZ: pz - sz / 2,
    maxZ: pz + sz / 2,
  };
}

export const SHOT_BLOCKERS: readonly Aabb[] = ARENA_BOXES.filter(
  (box) => box.blocksShots ?? box.collidable ?? true,
).map(boxBounds);

/** Solid indestructible arena geometry, as used by the physics worlds. */
export const ARENA_COLLIDERS: readonly Aabb[] = ARENA_BOXES.filter(
  (box) => box.collidable !== false,
).map(boxBounds);

/** One static collider per structural brick, indexed like ARENA_BRICKS. */
export const BRICK_COLLIDERS: readonly Aabb[] = ARENA_BRICKS.map(brickColliderBounds);

/** Shot blockers with every structure intact; rooms replace bricks as they break. */
export const PRISTINE_SHOT_BLOCKERS: readonly Aabb[] = [...SHOT_BLOCKERS, ...BRICK_COLLIDERS];
