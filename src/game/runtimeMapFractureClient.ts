import type { BrickChange } from "../../shared/fracture.js";
import type { RuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import type { FractureMessage } from "../../shared/protocol.js";
import type { FractureDebris } from "./fractureDebris.js";
import { applyRuntimeMapFractureUpdate, RuntimeMapFracturePending, runtimeMapFractureTransitions, spawnRuntimeMapFracture } from "./runtimeMapFracture.js";

export type RuntimeMapFractureClientHooks = Readonly<{
  settledSources?: () => ReadonlySet<number>;
  onBrickChange?: (change: BrickChange) => void;
  onChangesApplied?: () => void;
}>;

/**
 * Production bridge between NetworkClient's replicated brick/fracture events and
 * the client-local Rapier/rendering debris pipeline. Keeping this bridge separate
 * lets integration tests exercise the exact event handlers used by main.ts.
 */
export class RuntimeMapFractureClient {
  private readonly pending = new RuntimeMapFracturePending();

  constructor(
    private readonly world: RuntimeMapWorld,
    private readonly debris: Pick<FractureDebris, "spawnDestroyed" | "spawnIsland"> | undefined,
    private readonly debrisIndexes: readonly number[],
    private readonly hooks: RuntimeMapFractureClientHooks = {},
  ) {}

  onBricks(updates: readonly { index: number; value: number }[], now = performance.now()): void {
    const applied = applyRuntimeMapFractureUpdate(
      this.world.integrity,
      updates,
      this.world.integrity.adjacency,
      this.debrisIndexes,
      this.hooks.settledSources?.() ?? new Set(),
    );
    for (const change of applied.changes) this.hooks.onBrickChange?.(change);
    this.pending.defer(applied.changes, applied.transitions, now);
    if (applied.changes.length) this.hooks.onChangesApplied?.();
  }

  onFracture(impact: FractureMessage, now = performance.now()): boolean {
    if (!impact.changes?.length) return false;
    const applied = applyRuntimeMapFractureUpdate(
      this.world.integrity,
      impact.changes,
      this.world.integrity.adjacency,
      this.debrisIndexes,
      this.hooks.settledSources?.() ?? new Set(),
      impact.collapses ?? [],
    );
    for (const change of applied.changes) this.hooks.onBrickChange?.(change);
    const pending = applied.changes.length ? undefined : this.pending.resolve(impact.changes, now);
    const transitions = applied.changes.length
      ? applied.transitions
      : pending
        ? runtimeMapFractureTransitions(
          impact.changes,
          this.world.integrity.adjacency,
          this.debrisIndexes,
          this.hooks.settledSources?.() ?? new Set(),
          impact.collapses ?? [],
        )
        : undefined;
    if (transitions) {
      spawnRuntimeMapFracture(this.debris, transitions, {
        origin: { x: impact.x, y: impact.y, z: impact.z },
        strength: impact.strength,
      });
    }
    if (applied.changes.length) this.hooks.onChangesApplied?.();
    return true;
  }

  flushExpired(now: number, waitMs: number): void {
    for (const transitions of this.pending.flushExpired(now, waitMs)) {
      spawnRuntimeMapFracture(this.debris, transitions);
    }
  }

  reset(): void {
    this.clear();
    const changes = this.world.integrity.restore([]);
    for (const change of changes) this.hooks.onBrickChange?.(change);
    if (changes.length) this.hooks.onChangesApplied?.();
  }

  clear(): void {
    this.pending.clear();
  }
}
