import { describe, expect, it } from "vitest";
import { ammoCrateFeedbackText } from "./ammoCrateFeedback.js";

describe("ammunition crate feedback", () => {
  it("explains explosive replenishment and displays fractional remaining supply", () => {
    const format = (result: "resupplied" | "full") =>
      ammoCrateFeedbackText({ result, remaining: 2, capacity: 3 });
    expect(format("resupplied").detail).toContain("RESERVES + EXPLOSIVES");
    expect(format("resupplied").detail).toContain("67% AMMO SUPPLY LEFT");
    expect(format("full").detail).toContain("NO SUPPLY USED");
  });
});
