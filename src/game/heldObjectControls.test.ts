import { describe, expect, it } from "vitest";
import { primaryClickAction } from "./heldObjectControls";

describe("primary click while carrying physics objects", () => {
  it("throws a held box rather than firing", () => {
    expect(primaryClickAction(true)).toBe("throw-held-object");
  });

  it("throws a held sticky bomb rather than firing", () => {
    expect(primaryClickAction(true)).toBe("throw-held-object");
  });

  it("fires normally when no object is held", () => {
    expect(primaryClickAction(false)).toBe("fire-weapon");
  });
});
