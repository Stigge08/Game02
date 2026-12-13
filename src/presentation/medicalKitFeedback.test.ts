import { describe, expect, it } from "vitest";
import { MEDICAL_KIT } from "../../shared/medicalKit.js";
import { medicalKitFeedbackText } from "./medicalKitFeedback.js";

describe("Medical Kit feedback", () => {
  it("explains healing with zero unused charges and gives a concrete range requirement", () => {
    expect(medicalKitFeedbackText({ state: "healing", remaining: 0, capacity: 1, distance: 1 })).toEqual({
      title: `HEALING +${MEDICAL_KIT.healingPerSecond} HP/S`,
      detail: "0/1 UNUSED PLAYER CHARGES",
    });
    expect(medicalKitFeedbackText({ state: "out-of-range", remaining: 1, capacity: 1, distance: 4.2 })).toEqual({
      title: "KIT OUT OF RANGE",
      detail: `5 M AWAY / WITHIN ${MEDICAL_KIT.radius} M TO HEAL`,
    });
  });
});
