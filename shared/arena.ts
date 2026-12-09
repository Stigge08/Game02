import { TEST_STRUCTURE } from "./structures.js";

export type ArenaBox = {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  materialId: string;
  collidable?: boolean;
  blocksShots?: boolean;
};

// Static arena geometry shared by the client (rendering, collision) and the
// server (line-of-sight checks for shots).
export const ARENA_BOXES: readonly ArenaBox[] = [
  { id: "arena-wall-left", position: [-18.5, 1.5, 0], size: [1, 3, 38], materialId: "material-boundary" },
  { id: "arena-wall-right", position: [18.5, 1.5, 0], size: [1, 3, 38], materialId: "material-boundary" },
  { id: "arena-wall-back", position: [0, 1.5, -18.5], size: [38, 3, 1], materialId: "material-boundary" },
  { id: "arena-wall-front", position: [0, 1.5, 18.5], size: [38, 3, 1], materialId: "material-boundary" },
  { id: "building-left", position: [-12, 1.3, -9], size: [6.5, 2.6, 8], materialId: "material-building-left" },
  { id: "building-left-roof", position: [-12, 2.7, -9], size: [7, 0.22, 8.5], materialId: "material-building-roof" },
  {
    id: "building-left-trim",
    position: [-12, 0.25, -4.85],
    size: [4.1, 0.5, 0.08],
    materialId: "material-building-trim",
    collidable: false,
    blocksShots: false,
  },
  { id: "building-right", position: [12, 1.45, -11.2], size: [6, 2.9, 7.2], materialId: "material-building-right" },
  { id: "building-right-roof", position: [12, 3, -11.2], size: [6.5, 0.2, 7.7], materialId: "material-building-roof" },
  { id: "cover-left", position: [-7.8, 0.88, -3.4], size: [4.5, 1.76, 1.15], materialId: "material-cover-left" },
  { id: "cover-right", position: [7.4, 0.72, -6], size: [3.8, 1.44, 1.05], materialId: "material-cover-right" },
  { id: "cover-rust-left", position: [-3, 0.57, -10.5], size: [1.65, 1.14, 1.65], materialId: "material-cover-rust" },
  { id: "cover-rust-right", position: [3.2, 1.08, -14], size: [2.4, 2.16, 1.4], materialId: "material-cover-rust" },
  { id: "central-barricade", position: [0.3, 0.8, 1.8], size: [5.8, 1.6, 0.8], materialId: "material-barricade" },
  { id: "gate-left-post", position: [-2.4, 1.2, 7.2], size: [0.3, 2.4, 0.45], materialId: "material-gate-post" },
  { id: "gate-right-post", position: [2.4, 1.2, 7.2], size: [0.3, 2.4, 0.45], materialId: "material-gate-post" },
  { id: "gate-beam", position: [0, 1.55, 7.2], size: [4.5, 0.35, 0.45], materialId: "material-gate-beam" },
  ...[-15, -9, 9, 15].map((x): ArenaBox => ({
    id: `arena-marker-${x}`,
    position: [x, 0.55, -1.6],
    size: [1.1, 1.1, 0.7],
    materialId: "material-marker",
  })),
  ...TEST_STRUCTURE.components,
];

export type Aabb = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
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

/** Solid arena geometry, as used by the physics worlds. */
export const ARENA_COLLIDERS: readonly Aabb[] = ARENA_BOXES.filter(
  (box) => box.collidable !== false,
).map(boxBounds);
