import type { StructuralComponent } from "./structures.js";

export type WallPanelSnapshot = {
  id: string;
  componentId: string;
  integrity: number;
  maxIntegrity: number;
  supported: boolean;
};

export type WallPanelDefinition = {
  id: string;
  componentId: string;
  column: number;
  row: number;
  maxIntegrity: number;
};

export function wallPanelDefinitions(
  component: StructuralComponent,
  columns = 3,
  rows = 2,
): WallPanelDefinition[] {
  if (columns < 1 || rows < 1) throw new RangeError("Panel grid must be positive");
  const maxIntegrity = Math.max(1, component.maxIntegrity / (columns * rows));
  return Array.from({ length: columns * rows }, (_, index) => ({
    id: `${component.id}-panel-${index}`,
    componentId: component.id,
    column: index % columns,
    row: Math.floor(index / columns),
    maxIntegrity,
  }));
}

export class WallPanelIntegrity {
  private readonly definitions = new Map<string, WallPanelDefinition>();
  private readonly integrity = new Map<string, number>();
  private readonly components = new Map<string, StructuralComponent>();

  constructor(
    components: readonly StructuralComponent[],
    private readonly columns = 3,
    private readonly rows = 2,
  ) {
    for (const component of components) {
      if (component.kind !== "wall") continue;
      this.components.set(component.id, component);
      for (const panel of wallPanelDefinitions(component, columns, rows)) {
        if (this.definitions.has(panel.id)) throw new Error(`Duplicate wall panel: ${panel.id}`);
        this.definitions.set(panel.id, panel);
        this.integrity.set(panel.id, panel.maxIntegrity);
      }
    }
  }

  snapshot(): WallPanelSnapshot[] {
    return [...this.definitions.values()].map((panel) => ({
      id: panel.id,
      componentId: panel.componentId,
      integrity: this.integrity.get(panel.id)!,
      maxIntegrity: panel.maxIntegrity,
      supported: this.integrity.get(panel.id)! > 0,
    })).sort((a, b) => a.id.localeCompare(b.id));
  }

  restore(snapshots: readonly WallPanelSnapshot[]): void {
    if (snapshots.length !== this.definitions.size) throw new Error("Incomplete wall panel snapshot");
    for (const snapshot of snapshots) {
      const definition = this.definitions.get(snapshot.id);
      if (!definition || snapshot.componentId !== definition.componentId ||
          !Number.isFinite(snapshot.integrity) ||
          snapshot.integrity < 0 ||
          snapshot.integrity > snapshot.maxIntegrity ||
          snapshot.maxIntegrity !== definition.maxIntegrity) {
        throw new Error(`Invalid wall panel snapshot: ${snapshot.id}`);
      }
      this.integrity.set(snapshot.id, snapshot.integrity);
    }
  }

  applyDamage(panelId: string, damage: number): WallPanelSnapshot[] {
    if (!this.definitions.has(panelId)) throw new RangeError(`Unknown wall panel: ${panelId}`);
    if (!Number.isFinite(damage) || damage <= 0) throw new RangeError("Invalid wall panel damage");
    const current = this.integrity.get(panelId)!;
    this.integrity.set(panelId, Math.max(0, current - damage));
    return this.snapshot();
  }

  applyBlast(componentId: string, point: { x: number; y: number; z: number }, damage: number): WallPanelSnapshot[] {
    const component = this.components.get(componentId);
    if (!component) return this.snapshot();
    const panelId = this.panelAtPoint(component, point);
    if (!panelId) return this.snapshot();
    return this.applyDamage(panelId, damage);
  }

  panelAtPoint(component: StructuralComponent, point: { x: number; y: number; z: number }): string | undefined {
    const [x, y] = [component.position[0], component.position[1]];
    const [sx, sy] = [component.size[0], component.size[1]];
    if (point.x < x - sx / 2 || point.x > x + sx / 2 ||
        point.y < y - sy / 2 || point.y > y + sy / 2) return undefined;
    const column = Math.min(this.columns - 1, Math.max(0,
      Math.floor(((point.x - (x - sx / 2)) / sx) * this.columns)));
    const row = Math.min(this.rows - 1, Math.max(0,
      Math.floor(((point.y - (y - sy / 2)) / sy) * this.rows)));
    return `${component.id}-panel-${row * this.columns + column}`;
  }
}
