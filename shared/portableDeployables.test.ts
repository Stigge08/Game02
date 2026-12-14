import { describe, expect, it } from "vitest";
import {
  isPortableDeployableState,
  transitionPortableDeployable,
  type PortableDeployableState,
} from "./portableDeployables.js";

const placedMine: PortableDeployableState = {
  id: "deployable-1",
  kind: "proximity-mine",
  ownerId: "original-owner",
  placementMode: "physical",
  lifecycle: "placed",
};

describe("portable deployable lifecycle", () => {
  it("allows another player to pick up and reposition an item without transferring ownership", () => {
    const held = transitionPortableDeployable(placedMine, { type: "pick-up", actorId: "other-player" });
    expect(held).toMatchObject({
      id: placedMine.id,
      ownerId: "original-owner",
      holderId: "other-player",
      lifecycle: "held",
    });
    const dropped = transitionPortableDeployable(held!, { type: "drop", actorId: "other-player" });
    expect(dropped).toMatchObject({ ownerId: "original-owner", lifecycle: "in-flight" });
    const placed = transitionPortableDeployable(dropped!, { type: "place" });
    expect(placed?.lifecycle).toBe("placed");
    expect(dropped?.holderId).toBeUndefined();
    const detached = transitionPortableDeployable(placed!, { type: "detach" });
    expect(detached).toMatchObject({ lifecycle: "in-flight", ownerId: "original-owner" });
    expect(transitionPortableDeployable(detached!, { type: "pick-up", actorId: "other-player" })).toBeUndefined();
    expect(transitionPortableDeployable(detached!, { type: "place" })?.lifecycle).toBe("placed");
  });

  it("requires an active device to be deactivated before pickup", () => {
    const active = transitionPortableDeployable(placedMine, { type: "activate", actorId: "owner" });
    expect(active?.lifecycle).toBe("active");
    expect(transitionPortableDeployable(active!, { type: "pick-up", actorId: "other" })).toBeUndefined();
    const inactive = transitionPortableDeployable(active!, { type: "deactivate", actorId: "other" });
    expect(transitionPortableDeployable(inactive!, { type: "pick-up", actorId: "other" })?.lifecycle).toBe("held");
  });

  it("does not allow a different player to drop an object they do not hold", () => {
    const held = transitionPortableDeployable(placedMine, { type: "pick-up", actorId: "carrier" });
    expect(transitionPortableDeployable(held!, { type: "drop", actorId: "intruder" })).toBeUndefined();
  });

  it("keeps consumed and destroyed objects terminal", () => {
    const consumed = transitionPortableDeployable(placedMine, { type: "consume", actorId: "player" });
    expect(transitionPortableDeployable(consumed!, { type: "pick-up", actorId: "player" })).toBeUndefined();
    const destroyed = transitionPortableDeployable(placedMine, { type: "destroy" });
    expect(transitionPortableDeployable(destroyed!, { type: "place" })).toBeUndefined();
  });

  it("validates holder/lifecycle consistency", () => {
    expect(isPortableDeployableState(placedMine)).toBe(true);
    expect(isPortableDeployableState({ ...placedMine, lifecycle: "held" })).toBe(false);
    expect(isPortableDeployableState({ ...placedMine, lifecycle: "placed", holderId: "player" })).toBe(false);
  });
});
