/**
 * Engine-neutral lifecycle rules for portable class deployables.
 *
 * Physics, placement validation and effects belong to the authoritative
 * simulation. This module only defines the shared state transitions.
 */
export type PortableDeployableKind =
  | "sticky-bomb"
  | "medical-pack"
  | "ammo-crate"
  | "proximity-mine"
  | "proximity-bomb"
  | "breach-charge"
  | "sentry-gun"
  | "compact-artillery";

export type PortablePlacementMode =
  | "surface-attached"
  | "physical"
  | "anchored";

export type PortableDeployableLifecycle =
  | "in-flight"
  | "placed"
  | "held"
  | "active"
  | "consumed"
  | "destroyed";

export type PortableDeployableState = {
  readonly id: string;
  readonly kind: PortableDeployableKind;
  /** Original creator; never changes when another player carries the object. */
  readonly ownerId: string;
  /** Current carrier, independent of original ownership. */
  readonly holderId?: string;
  readonly placementMode: PortablePlacementMode;
  readonly lifecycle: PortableDeployableLifecycle;
};

export type PortableDeployableAction =
  | { type: "place" }
  | { type: "detach" }
  | { type: "pick-up"; actorId: string }
  | { type: "drop"; actorId: string }
  | { type: "activate"; actorId: string }
  | { type: "deactivate"; actorId: string }
  | { type: "consume"; actorId: string }
  | { type: "destroy" };

export function isPortableDeployableState(value: unknown): value is PortableDeployableState {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Record<string, unknown>;
  return typeof state.id === "string" && state.id.length > 0 &&
    typeof state.ownerId === "string" && state.ownerId.length > 0 &&
    ["sticky-bomb", "medical-pack", "ammo-crate", "proximity-mine", "proximity-bomb", "breach-charge", "sentry-gun", "compact-artillery"].includes(String(state.kind)) &&
    ["surface-attached", "physical", "anchored"].includes(String(state.placementMode)) &&
    ["in-flight", "placed", "held", "active", "consumed", "destroyed"].includes(String(state.lifecycle)) &&
    (state.holderId === undefined || (typeof state.holderId === "string" && state.holderId.length > 0)) &&
    ((state.lifecycle === "held") === (typeof state.holderId === "string"));
}

/**
 * Apply one legal lifecycle transition. Any player may pick up a placed item;
 * ownerId remains unchanged for credit, cleanup and tool-specific permissions.
 * Active devices must be deactivated before they can be picked up.
 */
export function transitionPortableDeployable(
  state: PortableDeployableState,
  action: PortableDeployableAction,
): PortableDeployableState | undefined {
  if (!isPortableDeployableState(state)) return undefined;

  switch (action.type) {
    case "place":
      if (state.lifecycle !== "in-flight") return undefined;
      return { ...state, lifecycle: "placed" };
    case "detach":
      if (state.lifecycle !== "placed") return undefined;
      return { ...state, lifecycle: "in-flight" };
    case "pick-up":
      if (state.lifecycle !== "placed" || !action.actorId) return undefined;
      return { ...state, lifecycle: "held", holderId: action.actorId };
    case "drop":
      if (state.lifecycle !== "held" || state.holderId !== action.actorId) return undefined;
      return { ...state, lifecycle: "in-flight", holderId: undefined };
    case "activate":
      if (state.lifecycle !== "placed" || !action.actorId) return undefined;
      return { ...state, lifecycle: "active" };
    case "deactivate":
      if (state.lifecycle !== "active" || !action.actorId) return undefined;
      return { ...state, lifecycle: "placed" };
    case "consume":
      if ((state.lifecycle !== "placed" && state.lifecycle !== "active") || !action.actorId) return undefined;
      return { ...state, lifecycle: "consumed", holderId: undefined };
    case "destroy":
      if (state.lifecycle === "consumed" || state.lifecycle === "destroyed") return undefined;
      return { ...state, lifecycle: "destroyed", holderId: undefined };
  }
}
