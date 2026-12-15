export type DeploySelectionStep = "map" | "class";

/** Presentation-only selection state. A class cannot be configured before a compatible map is chosen. */
export class DeploySelectionState {
  private selectedMap?: string;

  constructor(private readonly availableMapIds: readonly string[]) {}

  get selectedMapId(): string | undefined { return this.selectedMap; }
  get step(): DeploySelectionStep { return this.selectedMap ? "class" : "map"; }

  selectMap(mapId: string): boolean {
    if (!this.availableMapIds.includes(mapId)) return false;
    this.selectedMap = mapId;
    return true;
  }

  changeMap(): void {
    this.selectedMap = undefined;
  }
}
