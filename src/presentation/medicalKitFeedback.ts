import { MEDICAL_KIT, type MedicalKitFeedback } from "../../shared/medicalKit.js";

export function medicalKitFeedbackText(feedback: MedicalKitFeedback): { title: string; detail: string } {
  const stock = `${Math.ceil(feedback.remaining)}/${feedback.capacity} HP SUPPLY LEFT`;
  switch (feedback.state) {
    case "charging":
      return { title: "HEALING STARTING", detail: stock };
    case "healing":
      return { title: `HEALING +${MEDICAL_KIT.healingPerSecond} HP/S`, detail: stock };
    case "full":
      return { title: "HEALTH FULL", detail: "NO HEALING NEEDED" };
    case "out-of-range":
      return { title: "KIT OUT OF RANGE", detail: `${Math.ceil(feedback.distance)} M AWAY / WITHIN ${MEDICAL_KIT.radius} M TO HEAL` };
    case "no-charges":
      return { title: "KIT EMPTY", detail: "NO HEALING SUPPLY REMAINS" };
    case "unavailable":
      return { title: "CANNOT HEAL WHILE DOWNED", detail: "A REVIVE IS REQUIRED" };
    case "depleted":
      return { title: "KIT DEPLETED", detail: "NO HEALING REMAINS" };
    case "expired":
      return { title: "KIT EXPIRED", detail: "DEPLOY A FRESH KIT" };
  }
}
