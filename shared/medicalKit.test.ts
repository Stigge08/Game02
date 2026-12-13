import { describe, expect, it } from "vitest";
import { MEDICAL_KIT, MedicalKitHealing, type MedicalKitPlayer } from "./medicalKit.js";
import { PLAYER_MAX_HEALTH } from "./protocol.js";

function player(id: string, health: number, x = 0): MedicalKitPlayer {
  return { id, health, x, y: 0, z: 0, alive: true, downed: false };
}

describe("medical kit healing", () => {
  it("reserves a charge only on actual healing, finishes at maximum and depletes", () => {
    const kit = new MedicalKitHealing("standard");
    const full = player("full", PLAYER_MAX_HEALTH);
    const hurt = player("hurt", PLAYER_MAX_HEALTH - MEDICAL_KIT.healingPerSecond * 2);
    expect(kit.step(1, { x: 0, y: 0, z: 0 }, [full])).toBeUndefined();
    expect(kit.remainingCharges).toBe(MEDICAL_KIT.charges.standard);
    expect(kit.step(1, { x: 0, y: 0, z: 0 }, [hurt])).toBeUndefined();
    expect(hurt.health).toBe(PLAYER_MAX_HEALTH - MEDICAL_KIT.healingPerSecond);
    expect(kit.remainingCharges).toBe(0);
    expect(kit.step(2, { x: 0, y: 0, z: 0 }, [hurt])).toBe("depleted");
    expect(hurt.health).toBe(PLAYER_MAX_HEALTH);
  });

  it("heals three distinct eligible players without double-charging re-entry", () => {
    const kit = new MedicalKitHealing("upgraded");
    const a = player("a", 20);
    const b = player("b", 20);
    const c = player("c", 20);
    const d = player("d", 20);
    kit.step(1, { x: 0, y: 0, z: 0 }, [a]);
    a.x = MEDICAL_KIT.radius + 1;
    kit.step(1, { x: 0, y: 0, z: 0 }, [a, b]);
    a.x = 0;
    kit.step(1, { x: 0, y: 0, z: 0 }, [a, c, d]);
    expect(a.health).toBe(40);
    expect(d.health).toBe(20);
    expect(kit.served.size).toBe(MEDICAL_KIT.charges.upgraded);
    expect(kit.remainingCharges).toBe(0);
  });

  it("waits for interrupted recipients but times out; downed players cannot be healed", () => {
    const kit = new MedicalKitHealing("standard");
    const hurt = player("hurt", 10);
    hurt.downed = true;
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(kit.remainingCharges).toBe(1);
    hurt.downed = false;
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    hurt.x = MEDICAL_KIT.radius + 1;
    expect(kit.step(MEDICAL_KIT.depletedTimeoutSeconds, { x: 0, y: 0, z: 0 }, [hurt])).toBe("depleted");
  });

  it("recognizes a served player healed by another source even outside the radius", () => {
    const kit = new MedicalKitHealing("standard");
    const hurt = player("hurt", 10, MEDICAL_KIT.radius);
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    hurt.x = MEDICAL_KIT.radius + 1;
    hurt.health = PLAYER_MAX_HEALTH;
    expect(kit.step(1, { x: 0, y: 0, z: 0 }, [hurt])).toBe("depleted");
  });

  it("can heal a previously served player again without consuming a second charge", () => {
    const kit = new MedicalKitHealing("upgraded");
    const hurt = player("hurt", PLAYER_MAX_HEALTH - MEDICAL_KIT.healingPerSecond);
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    hurt.health -= MEDICAL_KIT.healingPerSecond;
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(hurt.health).toBe(PLAYER_MAX_HEALTH);
    expect(kit.remainingCharges).toBe(MEDICAL_KIT.charges.upgraded - 1);
  });

  it("reports range and charge blocking without confusing an assigned charge with stopped healing", () => {
    const kit = new MedicalKitHealing("standard");
    const hurt = player("hurt", PLAYER_MAX_HEALTH - MEDICAL_KIT.healingPerSecond * 2);
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(kit.supplyFraction).toBeCloseTo(0.5);
    expect(kit.feedback(hurt, 0)).toMatchObject({ state: "healing", remaining: 0 });
    expect(kit.feedback(hurt, MEDICAL_KIT.radius + 1).state).toBe("out-of-range");
    expect(kit.feedback(player("other", 20), 0).state).toBe("no-charges");
    expect(kit.feedback(player("full", PLAYER_MAX_HEALTH), 0).state).toBe("full");
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(kit.supplyFraction).toBe(0);
  });
});
