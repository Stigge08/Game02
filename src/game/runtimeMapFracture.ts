import { connectedGroups, type BrickChange, type BrickIntegrity } from "../../shared/fracture.js";
import type { CollapseMotion } from "../../shared/structuralSupport.js";
import type { FractureDebris, FractureImpact } from "./fractureDebris.js";

export type RuntimeMapFractureIsland = Readonly<{
  source: number;
  debrisIndexes: readonly number[];
  fall?: Readonly<{ x: number; z: number }>;
}>;

export type RuntimeMapFractureTransitions = Readonly<{
  destroyedDebrisIndexes: readonly number[];
  islands: readonly RuntimeMapFractureIsland[];
}>;

/** Translate authoritative runtime-map brick transitions into client debris-pool indexes. */
export function runtimeMapFractureTransitions(
  changes: readonly BrickChange[],
  adjacency: readonly number[][],
  debrisIndexes: readonly number[],
  settledSources: ReadonlySet<number>,
  collapses: readonly CollapseMotion[] = [],
): RuntimeMapFractureTransitions {
  const debrisIndex = (index: number) => debrisIndexes[index];
  const destroyedDebrisIndexes = changes
    .filter(({ previous, value }) => previous > 0 && value === 0)
    .map(({ index }) => debrisIndex(index))
    .filter((index): index is number => index !== undefined);
  const detached = changes.filter(({ previous, value }) => previous > 0 && value < 0).map(({ index }) => index);
  const fallByBrick = new Map(collapses.map((fall) => [fall.brick, fall]));
  const islands = connectedGroups(detached, adjacency)
    .filter((group) => !settledSources.has(group[0]))
    .map((group) => {
      const witness = group.find((index) => fallByBrick.has(index));
      const fall = witness === undefined ? undefined : fallByBrick.get(witness);
      return {
        source: group[0],
        debrisIndexes: group.map(debrisIndex).filter((index): index is number => index !== undefined),
        ...(fall ? { fall: { x: fall.x, z: fall.z } } : {}),
      };
    })
    .filter(({ debrisIndexes: indexes }) => indexes.length > 0);
  return { destroyedDebrisIndexes, islands };
}

/**
 * Applies either a state-patch update or a fracture-message payload exactly once.
 * BrickIntegrity.assign returns only real transitions, so the second independently
 * delivered network event cannot spawn duplicate debris.
 */
export function applyRuntimeMapFractureUpdate(
  integrity: Pick<BrickIntegrity, "assign">,
  updates: readonly { index: number; value: number }[],
  adjacency: readonly number[][],
  debrisIndexes: readonly number[],
  settledSources: ReadonlySet<number>,
  collapses: readonly CollapseMotion[] = [],
): { changes: BrickChange[]; transitions: RuntimeMapFractureTransitions } {
  const changes = integrity.assign(updates);
  return {
    changes,
    transitions: runtimeMapFractureTransitions(changes, adjacency, debrisIndexes, settledSources, collapses),
  };
}


/** Creates real client-local Rapier pieces from the accepted runtime-map transitions. */
export function spawnRuntimeMapFracture(
  debris: Pick<FractureDebris, "spawnDestroyed" | "spawnIsland"> | undefined,
  transitions: RuntimeMapFractureTransitions,
  impact?: FractureImpact,
): void {
  if (!debris) return;
  if (transitions.destroyedDebrisIndexes.length) {
    debris.spawnDestroyed(transitions.destroyedDebrisIndexes, impact);
  }
  for (const island of transitions.islands) {
    debris.spawnIsland(island.debrisIndexes, impact, island.fall);
  }
}


/**
 * Holds state-first transitions briefly so their matching fracture message can supply
 * the impact impulse. If no message arrives, expired transitions still spawn as chips.
 */
export class RuntimeMapFracturePending {
  private readonly pending = new Map<string, { transitions: RuntimeMapFractureTransitions; queuedAt: number }>();
  private readonly completed = new Map<string, number>();

  defer(changes: readonly BrickChange[], transitions: RuntimeMapFractureTransitions, now: number): void {
    if (!hasRuntimeMapFracture(transitions)) return;
    this.prune(now);
    const key = fractureChangeKey(changes);
    if (!key || this.completed.has(key)) return;
    this.pending.set(key, { transitions, queuedAt: now });
  }

  resolve(changes: readonly BrickChange[], now: number): RuntimeMapFractureTransitions | undefined {
    this.prune(now);
    const key = fractureChangeKey(changes);
    if (!key) return undefined;
    const entry = this.pending.get(key);
    if (!entry) return undefined;
    this.pending.delete(key);
    this.completed.set(key, now);
    return entry.transitions;
  }

  flushExpired(now: number, waitMs: number): RuntimeMapFractureTransitions[] {
    this.prune(now);
    const expired: RuntimeMapFractureTransitions[] = [];
    for (const [key, entry] of this.pending) {
      if (now - entry.queuedAt < waitMs) continue;
      this.pending.delete(key);
      this.completed.set(key, now);
      expired.push(entry.transitions);
    }
    return expired;
  }

  clear(): void {
    this.pending.clear();
    this.completed.clear();
  }

  private prune(now: number): void {
    for (const [key, at] of this.completed) if (now - at > 5_000) this.completed.delete(key);
    while (this.completed.size > 128) {
      const oldest = this.completed.keys().next().value;
      if (oldest === undefined) break;
      this.completed.delete(oldest);
    }
  }
}

function fractureChangeKey(changes: readonly BrickChange[]): string {
  if (!changes.length) return "";
  return changes
    .map(({ index, previous, value }) => `${index}:${previous}:${value}`)
    .sort()
    .join("|");
}

function hasRuntimeMapFracture(transitions: RuntimeMapFractureTransitions): boolean {
  return transitions.destroyedDebrisIndexes.length > 0 || transitions.islands.length > 0;
}
