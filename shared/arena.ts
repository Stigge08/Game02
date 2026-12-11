import { ARENA_STRUCTURE } from "./structures.js";
import { wallPanelDefinitions } from "./wallPanels.js";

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
  ...ARENA_STRUCTURE.components.flatMap((component): ArenaBox[] => {
    if (component.kind !== "wall") return [{ ...component, collidable: true, blocksShots: true }];
    if (component.id !== "test-wall-north") return [{ ...component, collidable: true, blocksShots: true }];
    return wallPanelDefinitions(component).map((panel): ArenaBox => {
      const [cx, cy, cz] = component.position;
      const [sx, sy, sz] = component.size;
      const panelWidth = sx / 3;
      const panelHeight = sy / 2;
      return {
        id: panel.id,
        position: [
          cx + (panel.column - 1) * panelWidth,
          cy + (0.5 - panel.row) * panelHeight,
          cz,
        ],
        size: [panelWidth, panelHeight, sz],
        materialId: component.materialId,
        collidable: true,
        blocksShots: true,
      };
    });
  }),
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
