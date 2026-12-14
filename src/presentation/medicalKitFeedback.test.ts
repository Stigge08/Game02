import { describe, expect, it } from "vitest";
import { MEDICAL_KIT } from "../../shared/medicalKit.js";
import { medicalKitFeedbackText } from "./medicalKitFeedback.js";

describe("Medical Kit feedback", () => {
  it("shows remaining HP supply and gives a concrete range requirement", () => {
    expect(medicalKitFeedbackText({ state: "healing", remaining: 95, capacity: MEDICAL_KIT.capacity.standard, distance: 1 })).toEqual({
      title: `HEALING +${MEDICAL_KIT.healingPerSecond} HP/S`,
      detail: `95/${MEDICAL_KIT.capacity.standard} HP SUPPLY LEFT`,
    });
    expect(medicalKitFeedbackText({ state: "out-of-range", remaining: 1, capacity: 1, distance: 4.2 })).toEqual({
      title: "KIT OUT OF RANGE",
      detail: `5 M AWAY / WITHIN ${MEDICAL_KIT.radius} M TO HEAL`,
    });
  });
});
