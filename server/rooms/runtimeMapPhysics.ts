import type { Aabb } from "../../shared/arena.js";
import { buildRuntimeMapWorld, type RuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import type { RuntimeMapDefinition } from "../../shared/runtimeMap.js";
import { BoxSim } from "./boxSim.js";

export type RuntimeMapPhysics = Readonly<{
  world: RuntimeMapWorld;
  boxes: BoxSim;
  staticBlockers: readonly Aabb[];
  shotBlockers: readonly Aabb[];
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
): Promise<RuntimeMapPhysics> {
  const world = buildRuntimeMapWorld(definition);
  const shotBlockers = [...staticColliders, ...world.brickColliders];
  const boxes = await BoxSim.create(shotBlockers, staticColliders, world.brickColliders, []);
  return {
    world,
    boxes,
    staticBlockers: staticColliders,
    shotBlockers,
    dispose: () => boxes.dispose(),
  };
}
