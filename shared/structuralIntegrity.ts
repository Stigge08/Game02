import type { StructuralComponent, StructuralConnection } from "./structures.js";

export type StructuralSnapshot = {
  id: string;
  integrity: number;
  supported: boolean;
};

const PROPAGATION_FACTOR = 0.2;

export class StructuralIntegrity {
  private readonly components = new Map<string, StructuralComponent>();
  private readonly neighbors = new Map<string, string[]>();
  private readonly integrity = new Map<string, number>();
  private supported = new Set<string>();

  constructor(definition: {
    components: readonly StructuralComponent[];
    connections: readonly StructuralConnection[];
  }) {
    for (const component of definition.components) {
      if (!component.id || this.components.has(component.id) ||
          !Number.isFinite(component.maxIntegrity) || component.maxIntegrity <= 0) {
        throw new Error(`Invalid structural component: ${component.id}`);
      }
      this.components.set(component.id, component);
      this.neighbors.set(component.id, []);
      this.integrity.set(component.id, component.maxIntegrity);
    }
    for (const { a, b } of definition.connections) {
      const aNeighbors = this.neighbors.get(a);
      const bNeighbors = this.neighbors.get(b);
      if (!aNeighbors || !bNeighbors || a === b || aNeighbors.includes(b)) {
        throw new Error(`Invalid structural connection: ${a} - ${b}`);
      }
      aNeighbors.push(b);
      bNeighbors.push(a);
    }
    for (const neighbors of this.neighbors.values()) neighbors.sort();
    this.recalculateSupport();
  }

  has(id: string): boolean {
    return this.components.has(id);
  }

  snapshot(): StructuralSnapshot[] {
    return [...this.components.keys()].sort().map((id) => ({
      id,
      integrity: this.integrity.get(id)!,
      supported: this.supported.has(id),
    }));
  }

  restore(snapshots: readonly StructuralSnapshot[]): void {
    if (snapshots.length !== this.components.size) throw new Error("Incomplete structure snapshot");
    const integrity = new Map<string, number>();
    for (const snapshot of snapshots) {
      const component = this.components.get(snapshot.id);
      if (!component || integrity.has(snapshot.id) || !Number.isFinite(snapshot.integrity) ||
          snapshot.integrity < 0 || snapshot.integrity > component.maxIntegrity) {
        throw new Error(`Invalid structure snapshot: ${snapshot.id}`);
      }
      integrity.set(snapshot.id, snapshot.integrity);
    }
    const supported = this.calculateSupport(integrity);
    if (snapshots.some((snapshot) => snapshot.supported !== supported.has(snapshot.id))) {
      throw new Error("Inconsistent structural support snapshot");
    }
    for (const [id, value] of integrity) this.integrity.set(id, value);
    this.supported = supported;
  }

  applyDamage(id: string, damage: number): StructuralSnapshot[] {
    return this.applyDamages([{ id, damage }]);
  }

  applyDamages(hits: readonly { id: string; damage: number }[]): StructuralSnapshot[] {
    const totals = new Map<string, number>();
    const seen = new Set<string>();
    for (const { id, damage } of [...hits].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) {
      if (!this.integrity.has(id)) throw new RangeError(`Unknown structural component: ${id}`);
      if (!Number.isFinite(damage) || damage <= 0) throw new RangeError("Invalid structural damage");
      if (seen.has(id)) throw new RangeError(`Duplicate structural hit: ${id}`);
      seen.add(id);
      if (!this.supported.has(id)) continue;
      totals.set(id, (totals.get(id) ?? 0) + damage);
      for (const neighbor of this.neighbors.get(id)!) {
        if (this.supported.has(neighbor)) {
          totals.set(neighbor, (totals.get(neighbor) ?? 0) + damage * PROPAGATION_FACTOR);
        }
      }
    }
    for (const [id, damage] of totals) {
      this.integrity.set(id, Math.max(0, this.integrity.get(id)! - damage));
    }
    this.recalculateSupport();
    return this.snapshot();
  }

  private recalculateSupport(): void {
    this.supported = this.calculateSupport(this.integrity);
  }

  private calculateSupport(integrity: ReadonlyMap<string, number>): Set<string> {
    const supported = new Set<string>();
    const queue: string[] = [];
    for (const [id, component] of this.components) {
      if (component.anchored && integrity.get(id)! > 0) {
        supported.add(id);
        queue.push(id);
      }
    }
    for (let index = 0; index < queue.length; index += 1) {
      for (const neighbor of this.neighbors.get(queue[index])!) {
        if (!supported.has(neighbor) && integrity.get(neighbor)! > 0) {
          supported.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    return supported;
  }
}
