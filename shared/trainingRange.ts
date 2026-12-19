import { getSoldierClassDefinition, type SoldierClassId } from "./soldierClasses.js";
import { BOXES, type BoxDef } from "./physicsBoxes.js";
import { BARREL_HEIGHT, BARREL_RADIUS } from "./barrels.js";
import type { Team } from "./playSession.js";
import { PLAYER_BODY_HEIGHT, PLAYER_BODY_RADIUS } from "./protocol.js";

export const TRAINING_SPAWNS = ["teammate", "enemy", "standing-enemy", "mirror", "wooden-barrel", "explosive-barrel"] as const;
export type TrainingSpawn = typeof TRAINING_SPAWNS[number];
export type TrainingPoint = { x: number; y: number; z: number };
export type TrainingAction =
  | { kind: "clear" }
  | { kind: "switch-team"; team: Team }
  | { kind: "freeze"; frozen: boolean }
  | { kind: "spawn"; item: TrainingSpawn; classId?: SoldierClassId; point?: TrainingPoint };

export const TRAINING_LIMITS = { soldiers: 8, barrelsPerKind: 6 } as const;
export const TRAINING_SPAWN_CLEARANCE = 0.9;
export const TRAINING_STARTER: readonly TrainingSpawn[] = [
  "teammate", "enemy", "enemy", "wooden-barrel", "explosive-barrel", "wooden-barrel",
];

export function trainingHalfExtents(item: TrainingSpawn): TrainingPoint {
  const barrel = item === "wooden-barrel" || item === "explosive-barrel";
  const radius = barrel ? BARREL_RADIUS : PLAYER_BODY_RADIUS;
  return { x: radius, y: (barrel ? BARREL_HEIGHT : PLAYER_BODY_HEIGHT) / 2, z: radius };
}

export const TRAINING_BARRELS: readonly BoxDef[] = (["wooden", "explosive"] as const).flatMap(kind => {
  const template = BOXES.find(box => box.barrel === kind);
  if (!template) throw new Error(`Missing ${kind} barrel configuration`);
  return Array.from({ length: TRAINING_LIMITS.barrelsPerKind }, (_, index) => ({
    ...template, id: `training-barrel-${kind}-${index}`, position: { x: 0, y: -3, z: 0 }, initiallyDisabled: true,
  }));
});

export function isTrainingAction(input: unknown): input is TrainingAction {
  if (!input || typeof input !== "object" || !("kind" in input)) return false;
  if (input.kind === "clear") return true;
  if (input.kind === "switch-team") return "team" in input && (input.team === 1 || input.team === 2);
  if (input.kind === "freeze") return "frozen" in input && typeof input.frozen === "boolean";
  if (input.kind !== "spawn" || !("item" in input) || !TRAINING_SPAWNS.some(item => item === input.item)) return false;
  if ("classId" in input && input.classId !== undefined &&
    (typeof input.classId !== "string" || !getSoldierClassDefinition(input.classId))) return false;
  if (!("point" in input) || input.point === undefined) return true;
  const { point } = input;
  return point !== null && typeof point === "object" && ["x", "y", "z"].every(key =>
    Number.isFinite((point as Record<string, unknown>)[key]));
}
