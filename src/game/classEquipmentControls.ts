import type { BuiltInSoldierToolOptionId } from "../../shared/soldierLoadouts";

/** Temporary hand equipment never changes the selected weapon or carried world object. */
export class ClassEquipmentControls {
  private equipped?: BuiltInSoldierToolOptionId;
  private zoomed = false;

  get tool(): BuiltInSoldierToolOptionId | undefined { return this.equipped; }
  get aiming(): boolean { return this.zoomed; }

  begin(tool: BuiltInSoldierToolOptionId | undefined, interactionAvailable: boolean, available = true): boolean {
    if (!tool || interactionAvailable || !available || this.equipped) return false;
    this.equipped = tool;
    this.zoomed = false;
    return true;
  }

  release(): void {
    this.equipped = undefined;
    this.zoomed = false;
  }

  aim(held: boolean): void {
    this.zoomed = this.equipped === "binoculars" && held;
  }

  primaryAction(): "throw-pack" | "spot" | undefined {
    if (!this.equipped) return;
    return this.equipped === "binoculars" ? "spot" : "throw-pack";
  }
}
