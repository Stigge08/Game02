export type PrimaryClickAction = "fire-weapon" | "throw-held-object";

/** Primary mouse click is contextual: carrying a physics object throws it instead of firing. */
export function primaryClickAction(isHoldingObject: boolean): PrimaryClickAction {
  return isHoldingObject ? "throw-held-object" : "fire-weapon";
}
