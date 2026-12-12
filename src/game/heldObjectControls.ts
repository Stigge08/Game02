export type PrimaryClickAction = "fire-weapon" | "throw-held-object";

/** Primary click throws any held physics object instead of firing a weapon. */
export function primaryClickAction(isHoldingObject: boolean): PrimaryClickAction {
  return isHoldingObject ? "throw-held-object" : "fire-weapon";
}
