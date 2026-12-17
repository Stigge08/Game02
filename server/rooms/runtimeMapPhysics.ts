import type { Aabb } from "../../shared/arena.js";
import { buildRuntimeMapWorld, type RuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import type { RuntimeMapDefinition } from "../../shared/runtimeMap.js";
import type { BrickChange, BrickHit } from "../../shared/fracture.js";
import type { Team } from "../../shared/playSession.js";
import { BoxSim } from "./boxSim.js";
import { runtimeMapGroundColliders } from "../../shared/runtimeMapGround.js";
import { TRAINING_BARRELS } from "../../shared/trainingRange.js";

export type RuntimeMapPhysics = Readonly<{
  world: RuntimeMapWorld;
  boxes: BoxSim;
  staticBlockers: readonly Aabb[];
  shotBlockers: readonly Aabb[];
  teamRemaining(team: Team): number;
  teamTotal(team: Team): number;
  reset(): BrickChange[];
  applyDamage(hits: readonly BrickHit[]): BrickChange[];
  detachTeam(team: Team): BrickChange[];
  dispose(): void;
}>;

/**
 * Creates the server-owned Rapier world for a validated runtime map.
 * Authored structures are installed as oriented static brick colliders;
 * the returned BoxSim owns their enable/disable lifecycle.
 */
export async function createRuntimeMapPhysics(
  definition: RuntimeMapDefinition,
  staticColliders: readonly Aabb[] = [],
  includeTrainingProps = false,
): Promise<RuntimeMapPhysics> {
  const world = buildRuntimeMapWorld(definition);
  const barrelColliders = world.barrels.map(({ position, radius, height }) => ({
    minX: position[0] - radius, maxX: position[0] + radius,
    minY: position[1] - height / 2, maxY: position[1] + height / 2,
    minZ: position[2] - radius, maxZ: position[2] + radius,
  }));
  const shotBlockers = [...staticColliders, ...barrelColliders, ...world.brickColliders];
  const groundColliders = runtimeMapGroundColliders(definition.bounds);
  const physicsArena = [...staticColliders, ...barrelColliders, ...groundColliders];
  const boxes = await BoxSim.create(shotBlockers, physicsArena, world.brickColliders,
    includeTrainingProps && definition.mode === "training-range" ? TRAINING_BARRELS : []);
  const teamTotal = { 1: world.teamBrickIds[1].length, 2: world.teamBrickIds[2].length };
  const teamRemaining = { ...teamTotal };
  const publishChanges = (changes: readonly BrickChange[]) => {
    for (const change of changes) {
      const brick = world.bricks[change.index];
      if (change.previous > 0 && change.value <= 0 && brick.kind !== "pane") {
        const team = world.teamByBrick[change.index];
        if (team === 1 || team === 2) teamRemaining[team] = Math.max(0, teamRemaining[team] - 1);
      }
      boxes.setBrickIntact(change.index, change.value > 0);
    }
    return [...changes];
  };
  return {
    world,
    boxes,
    staticBlockers: [...staticColliders, ...barrelColliders],
    shotBlockers,
    teamRemaining: (team) => teamRemaining[team],
    teamTotal: (team) => teamTotal[team],
    reset: () => {
      const changes = world.integrity.restore([]);
      for (const change of changes) boxes.setBrickIntact(change.index, true);
      teamRemaining[1] = teamTotal[1];
      teamRemaining[2] = teamTotal[2];
      return changes;
    },
    applyDamage: (hits) => publishChanges(world.integrity.applyDamages(hits)),
    detachTeam: (team) => publishChanges(world.integrity.detach(world.teamAllBrickIds[team])),
    dispose: () => boxes.dispose(),
  };
}
