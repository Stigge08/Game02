import { describe, expect, it } from "vitest";
import { ammoCrateFeedbackText } from "./ammoCrateFeedback.js";

describe("ammunition crate feedback", () => {
  it("explains explosive replenishment and distinguishes full inventory from repeat use", () => {
    const format = (result: "resupplied" | "full" | "already-served") =>
      ammoCrateFeedbackText({ result, remaining: 2, capacity: 3 });
    expect(format("resupplied").detail).toContain("RESERVES + EXPLOSIVES");
    expect(format("resupplied").detail).toContain("2/3");
    expect(format("full").detail).toContain("NO CHARGE USED");
    expect(format("already-served").detail).toContain("FRESH CRATE");
  });
});
