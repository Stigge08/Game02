import { AMMO_CRATE, type AmmoSupplyMessage } from "../../shared/ammoCrate.js";

export function ammoCrateFeedbackText(message: AmmoSupplyMessage): { title: string; detail: string } {
  const stock = message.source === "station" ? "STATIC SUPPLY STATION" :
    `${Math.ceil(100 * message.remaining / (message.capacity || 1))}% AMMO SUPPLY LEFT`;
  switch (message.result) {
    case "charging": return { title: `RESUPPLYING · ${message.progress ?? 0}%`, detail: `STAY NEAR THE SUPPLY / ${stock}` };
    case "interrupted": return { title: "RESUPPLY INTERRUPTED", detail: "STAY NEAR A VISIBLE SUPPLY SOURCE" };
    case "resupplied": return { title: "AMMUNITION RESUPPLIED", detail: `RESERVES + EXPLOSIVES / ${stock}` };
    case "full": return { title: "AMMUNITION FULL", detail: "NO SUPPLY USED / RELOAD MAGAZINES WITH R" };
    case "out-of-range": return { title: "CRATE OUT OF RANGE", detail: `MOVE WITHIN ${AMMO_CRATE.radius} M TO RESUPPLY` };
    case "blocked": return { title: "CRATE BLOCKED", detail: "A CLEAR LINE OF SIGHT IS REQUIRED" };
    case "depleted": return { title: "CRATE EMPTY", detail: "DEPLOY OR FIND A FRESH CRATE" };
    case "expired": return { title: "AMMO CRATE EXPIRED", detail: "DEPLOY A FRESH CRATE" };
    case "invalid-request": return { title: "RESUPPLY REJECTED", detail: "INVALID CRATE REQUEST" };
    case "unavailable": return { title: "CRATE UNAVAILABLE", detail: "PLACE THE CRATE / REVIVE OR RESPAWN IF DOWNED" };
  }
}
