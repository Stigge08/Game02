import { ARENA_BOXES, ARENA_COLLIDERS, boxBounds, type Aabb, type ArenaBox } from "./arena.js";
import { ARENA_BRICKS, type Brick } from "./fracture.js";
import { BOXES, DEFAULT_BOX_FRICTION, DEFAULT_BOX_RESTITUTION, DEFAULT_BOX_MATERIAL, type BoxDef } from "./physicsBoxes.js";
import { PHYSICS_ASSET_TUNING as ASSET } from "./physicsAssetTuning.js";
import { TARGET_DEFS, type TargetDef } from "./targets.js";

export type DevelopmentScenario = {
  id: string;
  label: string;
  arenaBoxes: readonly ArenaBox[];
  boxes: readonly BoxDef[];
  bricks: readonly Brick[];
  colliders: readonly Aabb[];
  targets: readonly TargetDef[];
  invincible: boolean;
  targetFiring: boolean;
};

export const DEFAULT_DEVELOPMENT_SCENARIO = "standard";

const standard: DevelopmentScenario = {
  id: DEFAULT_DEVELOPMENT_SCENARIO, label: "Standard range",
  arenaBoxes: ARENA_BOXES,
  boxes: BOXES, bricks: ARENA_BRICKS, colliders: ARENA_COLLIDERS, targets: [],
  invincible: false, targetFiring: false,
};

const stressBoxes = (count: number): BoxDef[] => Array.from({ length: count }, (_, index) => ({
  id: `scenario-stress-${index + 1}`,
  position: {
    x: -5.4 + (index % 10) * 1.2,
    y: ASSET.stressBox.size / 2 + Math.floor(index / 100) * (ASSET.stressBox.size + 0.05),
    z: -5.4 + (Math.floor(index / 10) % 10) * 1.2,
  },
  mass: ASSET.stressBox.mass, size: ASSET.stressBox.size,
  friction: DEFAULT_BOX_FRICTION, restitution: DEFAULT_BOX_RESTITUTION,
  materialId: DEFAULT_BOX_MATERIAL,
}));
const stressArenaBoxes = ARENA_BOXES.filter((box, index) => index < 4 || box.supplyStation);

/** Startup fixtures use the ordinary room simulation, never a separate gameplay engine. */
export const DEVELOPMENT_SCENARIOS: readonly DevelopmentScenario[] = [
  standard,
  { ...standard, id: "quiet", label: "Quiet range", targetFiring: false },
  { ...standard, id: "legacy-targets", label: "Legacy target test fixture", targets: TARGET_DEFS, targetFiring: true },
  { ...standard, id: "invincible", label: "Invincible range", invincible: true },
  {
    ...standard, id: "physics", label: "Physics comparison", targetFiring: false,
    targets: TARGET_DEFS.filter((target) => !target.fires),
    boxes: [...BOXES, {
      id: "physics-explosive-cuboid", position: { x: -10, y: ASSET.stressBox.size / 2, z: 13.5 },
      mass: ASSET.stressBox.mass, size: ASSET.stressBox.size, explosive: true,
      friction: DEFAULT_BOX_FRICTION, restitution: DEFAULT_BOX_RESTITUTION,
      materialId: ASSET.barrels.materialId.explosive,
    }],
  },
  ...[100, 500].map((count): DevelopmentScenario => ({
    ...standard, id: `stress-${count}`, label: `${count} physics boxes`, targetFiring: false,
    boxes: stressBoxes(count), bricks: [], targets: [],
    arenaBoxes: stressArenaBoxes,
    colliders: stressArenaBoxes.map(boxBounds),
  })),
];

export function getDevelopmentScenario(id: string): DevelopmentScenario | undefined {
  return DEVELOPMENT_SCENARIOS.find((scenario) => scenario.id === id);
}
