import type { ScoreboardPlayer } from "./gameState.js";
import { supplyStationBox, type ArenaBox } from "./arena.js";
import { fractureComponent, fractureMapStructures, type Brick } from "./fracture.js";
import { mapStructure } from "./structures.js";

export type CheckpointTeam = 1 | 2;
export type CheckpointResult = {
  round: number;
  winner: CheckpointTeam;
  blue: number;
  red: number;
  players: ScoreboardPlayer[];
};
type ControlTeam = 0 | CheckpointTeam;
type Waypoint = Readonly<{ x: number; y: number; z: number }>;

export const CHECKPOINT_MAP = {
  id: "checkpoint-main",
  name: "Checkpoint Arena (Legacy)",
  description: "A compact 36 × 36 m arena built around one central capture point.",
  summary: "2V2 · 36 × 36 M · CENTRAL OBJECTIVE",
  preview: "checkpoint",
} as const;

export const CHECKPOINT_SIZE = 36;
export const CHECKPOINT_POINT = { x: 0, z: 0, radius: 3 } as const;
export const CHECKPOINT_RULES = {
  scoreLimit: 60,
  captureSeconds: 2,
  scoreIntervalSeconds: 1,
  scoreBonusPerExtraTeammate: 0.5,
  maxScoreMultiplier: 2,
  occupancyHeight: 2,
  botApproachOffset: 0.75,
} as const;

const teams = [1, 2] as const;
const sides = [-1, 1] as const;
const halfSize = CHECKPOINT_SIZE / 2;
const spawnDepth = 15;
const flankX = 5.5;
const flankExitDepth = 3.5;
const spawnSide = (team: CheckpointTeam) => team === 1 ? -1 : 1;
export const CHECKPOINT_RESUPPLY_STATIONS = teams.map((team) =>
  ({ id: `checkpoint-supply-${team}`, x: 0, y: 0.6, z: spawnSide(team) * 16.8 }));
const waypoint = (x: number, z: number): Waypoint => ({ x, y: 0, z });
const box = (id: string, position: ArenaBox["position"], size: ArenaBox["size"], material: string) =>
  mapStructure(`checkpoint-${id}`, position, size, `material-${material}`,
    material.endsWith("roof") ? "roof" : "wall", material === "boundary" ? 220 : 120);

export const CHECKPOINT_SPAWNS: Readonly<Record<CheckpointTeam, readonly Waypoint[]>> = {
  1: sides.map((side) => waypoint(side * 2, spawnSide(1) * spawnDepth)),
  2: sides.map((side) => waypoint(side * 2, spawnSide(2) * spawnDepth)),
};

function routes(team: CheckpointTeam): readonly (readonly Waypoint[])[] {
  const direction = spawnSide(team);
  return sides.map((side, index) => [
    CHECKPOINT_SPAWNS[team][index],
    waypoint(side * flankX, direction * spawnDepth),
    waypoint(side * flankX, direction * flankExitDepth),
    waypoint(side * 2, direction * flankExitDepth),
    waypoint(CHECKPOINT_POINT.x, CHECKPOINT_POINT.z),
  ]);
}

/** Per-team approaches, in the same order as that team's spawn positions. */
export const CHECKPOINT_ROUTES: Readonly<Record<CheckpointTeam, readonly (readonly Waypoint[])[]>> = {
  1: routes(1),
  2: routes(2),
};

export const CHECKPOINT_STRUCTURES = [
  ...sides.flatMap((side) => [
    box(`boundary-x-${side}`, [side * (halfSize + 0.5), 1.5, 0], [1, 3, CHECKPOINT_SIZE + 2], "boundary"),
    box(`boundary-z-${side}`, [0, 1.5, side * (halfSize + 0.5)], [CHECKPOINT_SIZE + 2, 3, 1], "boundary"),
  ]),
  ...teams.flatMap((team) => {
    const direction = spawnSide(team);
    return [
      box(`spawn-screen-${team}`, [0, 1.35, direction * 12.5], [8, 2.7, 0.6], "barricade"),
      box(`spawn-roof-${team}`, [0, 2.85, direction * 15.4], [8, 0.3, 5.2], "structure-roof"),
      ...sides.flatMap((side) => [
        box(`flank-inner-${team}-${side}`, [side * 3, 1.35, direction * 8], [0.6, 2.7, 7], "barricade"),
        box(`flank-outer-${team}-${side}`, [side * 8, 1.35, direction * 8], [0.6, 2.7, 7], "barricade"),
        box(`flank-roof-${team}-${side}`, [side * flankX, 2.85, direction * 8], [5.6, 0.3, 7], "structure-roof"),
      ]),
    ];
  }),
  // The east divider's middle section is brick-only; either team can open it.
  box("west-divider", [-7.25, 1.25, 0], [7.5, 2.5, 0.5], "cover-left"),
  box("east-divider-inner", [4.25, 1.25, 0], [1.5, 2.5, 0.5], "cover-left"),
  box("east-divider-outer", [9.25, 1.25, 0], [3.5, 2.5, 0.5], "cover-left"),
];
export const CHECKPOINT_BOXES: readonly ArenaBox[] = CHECKPOINT_RESUPPLY_STATIONS.map(supplyStationBox);

const shortcut = fractureComponent({
  id: "checkpoint-shortcut",
  kind: "wall",
  position: [6.25, 1.25, 0],
  size: [2.5, 2.5, 0.5],
  materialId: "material-structure-wall",
  maxIntegrity: 80,
  anchored: false,
});
export const CHECKPOINT_BRICKS: readonly Brick[] = [...shortcut, ...fractureMapStructures(CHECKPOINT_STRUCTURES, shortcut.length)];

export type CheckpointActor = {
  team: number;
  x: number;
  y: number;
  z: number;
  health: number;
  downed: boolean;
};

export type CheckpointSnapshot = {
  name: "Checkpoint";
  phase: "active" | "ended";
  owner: ControlTeam;
  contested: boolean;
  scores: Readonly<Record<CheckpointTeam, number>>;
  winner: ControlTeam;
  capturingTeam: ControlTeam;
  captureProgress: number;
};

// Account for rounding when the server accumulates fractional tick durations.
const CLOCK_EPSILON = 1e-9;

export type CheckpointObjective = Readonly<{ x: number; y: number; z: number; radius: number; occupancyHeight: number }>;

export class CheckpointRound {
  constructor(private readonly objective: CheckpointObjective = {
    ...CHECKPOINT_POINT, y: 0, occupancyHeight: CHECKPOINT_RULES.occupancyHeight,
  }) {}

  private owner: ControlTeam = 0;
  private winner: ControlTeam = 0;
  private contested = false;
  private scores = { 1: 0, 2: 0 };
  private capturingTeam: ControlTeam = 0;
  private captureTime = 0;
  private scoreTime = 0;

  snapshot(): CheckpointSnapshot {
    return {
      name: "Checkpoint",
      phase: this.winner === 0 ? "active" : "ended",
      owner: this.owner,
      contested: this.contested,
      scores: { ...this.scores },
      winner: this.winner,
      capturingTeam: this.capturingTeam,
      captureProgress: this.captureTime / CHECKPOINT_RULES.captureSeconds,
    };
  }

  reset(): CheckpointSnapshot {
    this.owner = this.winner = this.capturingTeam = 0;
    this.contested = false;
    this.scores = { 1: 0, 2: 0 };
    this.captureTime = this.scoreTime = 0;
    return this.snapshot();
  }

  restart(): CheckpointSnapshot {
    return this.reset();
  }

  occupiesPoint(actor: CheckpointActor): boolean {
    return !actor.downed && Number.isFinite(actor.health) && actor.health > 0 &&
      Math.abs(actor.y - this.objective.y) <= this.objective.occupancyHeight &&
      Math.hypot(actor.x - this.objective.x, actor.z - this.objective.z) <= this.objective.radius;
  }

  /** Stepping uses the server's accepted actor poses, not client-reported control state. */
  step(deltaSeconds: number, actors: Iterable<CheckpointActor>): CheckpointSnapshot {
    if (this.winner !== 0 || !Number.isFinite(deltaSeconds) || deltaSeconds < 0) return this.snapshot();

    let team1Count = 0;
    let team2Count = 0;
    for (const actor of actors) {
      if (!this.occupiesPoint(actor)) continue;
      if (actor.team === 1) team1Count++;
      if (actor.team === 2) team2Count++;
      if (team1Count > 0 && team2Count > 0) break;
    }

    this.contested = team1Count > 0 && team2Count > 0;
    const present = this.contested ? 0 : team1Count > 0 ? 1 : team2Count > 0 ? 2 : 0;
    const attacker = present !== this.owner ? present : 0;
    if (attacker === 0 || attacker !== this.capturingTeam) this.captureTime = 0;
    this.capturingTeam = attacker;

    // Contest or absence interrupts a capture; an ownership change discards partial score time.
    if (this.contested) return this.snapshot();
    if (attacker !== 0) {
      this.captureTime += deltaSeconds;
      if (this.captureTime + CLOCK_EPSILON < CHECKPOINT_RULES.captureSeconds) return this.snapshot();
      deltaSeconds = Math.max(0, this.captureTime - CHECKPOINT_RULES.captureSeconds);
      this.owner = attacker;
      this.capturingTeam = 0;
      this.captureTime = this.scoreTime = 0;
    }

    if (this.owner !== 0 && this.owner === present) {
      const count = this.owner === 1 ? team1Count : team2Count;
      const multiplier = Math.min(CHECKPOINT_RULES.maxScoreMultiplier, 1 + (count - 1) * CHECKPOINT_RULES.scoreBonusPerExtraTeammate);
      this.scoreTime += deltaSeconds * multiplier;
      const earned = Math.floor((this.scoreTime + CLOCK_EPSILON) / CHECKPOINT_RULES.scoreIntervalSeconds);
      this.scoreTime = Math.max(0, this.scoreTime - earned * CHECKPOINT_RULES.scoreIntervalSeconds);
      this.scores[this.owner] = Math.min(CHECKPOINT_RULES.scoreLimit, this.scores[this.owner] + earned);
      if (this.scores[this.owner] === CHECKPOINT_RULES.scoreLimit) this.winner = this.owner;
    }
    return this.snapshot();
  }
}
