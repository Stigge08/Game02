import { describe, expect, it } from "vitest";
import { MEDICAL_KIT, MedicalKitHealing, type MedicalKitPlayer } from "./medicalKit.js";
import { PLAYER_MAX_HEALTH } from "./protocol.js";
import { SUPPLY_CHARGE_SECONDS } from "./portablePacks.js";

function player(id: string, health: number, x = 0): MedicalKitPlayer {
  return { id, health, x, y: 0, z: 0, alive: true, downed: false };
}

describe("medical kit healing", () => {
  it.each(["standard", "upgraded"] as const)("spends only delivered HP from a %s kit and allows repeat top-ups", (variant) => {
    const kit = new MedicalKitHealing(variant);
    const full = player("full", PLAYER_MAX_HEALTH);
    const hurt = player("hurt", 95);
    expect(kit.step(1, { x: 0, y: 0, z: 0 }, [full])).toBeUndefined();
    expect(kit.remainingCharges).toBe(kit.capacity);
    expect(kit.step(1, { x: 0, y: 0, z: 0 }, [hurt])).toBeUndefined();
    expect(hurt.health).toBe(PLAYER_MAX_HEALTH);
    expect(kit.remainingCharges).toBe(MEDICAL_KIT.capacity[variant] - 5);
    hurt.health = 98;
    expect(kit.step(1, { x: 0, y: 0, z: 0 }, [hurt])).toBeUndefined();
    expect(hurt.health).toBe(PLAYER_MAX_HEALTH);
    expect(kit.remainingCharges).toBe(kit.capacity - 7);
    expect(kit.supplyFraction).toBeCloseTo((kit.capacity - 7) / kit.capacity);
  });

  it("shares a finite pool across players without granting more health than its remaining stock", () => {
    const kit = new MedicalKitHealing("standard");
    const a = player("a", 10), b = player("b", 10);
    expect(kit.step(10 + SUPPLY_CHARGE_SECONDS, { x: 0, y: 0, z: 0 }, [a, b])).toBe("depleted");
    expect(a.health).toBe(PLAYER_MAX_HEALTH);
    expect(b.health).toBe(20);
    expect(kit.remainingCharges).toBe(0);
    expect(kit.supplyFraction).toBe(0);
    expect(kit.feedback(b, 0).state).toBe("no-charges");
  });

  it("preserves supply outside range and for dead/downed players, and expires with unused stock", () => {
    const kit = new MedicalKitHealing("standard");
    const hurt = player("hurt", 10);
    hurt.downed = true;
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(kit.remainingCharges).toBe(kit.capacity);
    hurt.downed = false;
    hurt.alive = false;
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    hurt.alive = true;
    hurt.x = MEDICAL_KIT.radius + 1;
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(kit.remainingCharges).toBe(kit.capacity);
    expect(kit.step(MEDICAL_KIT.lifetimeSeconds, { x: 0, y: 0, z: 0 }, [hurt])).toBe("expired");
    expect(() => kit.step(NaN, { x: 0, y: 0, z: 0 }, [])).toThrow(RangeError);
  });

  it("reports remaining HP and eligibility without reserving supply for one player", () => {
    const kit = new MedicalKitHealing("standard");
    const hurt = player("hurt", PLAYER_MAX_HEALTH - MEDICAL_KIT.healingPerSecond * 2);
    kit.step(1 + SUPPLY_CHARGE_SECONDS, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(kit.supplyFraction).toBeCloseTo((kit.capacity - MEDICAL_KIT.healingPerSecond) / kit.capacity);
    expect(kit.feedback(hurt, 0)).toMatchObject({ state: "healing", remaining: kit.capacity - MEDICAL_KIT.healingPerSecond });
    expect(kit.feedback(hurt, MEDICAL_KIT.radius + 1).state).toBe("out-of-range");
    expect(kit.feedback(player("other", 20), 0).state).toBe("charging");
    expect(kit.feedback(player("full", PLAYER_MAX_HEALTH), 0).state).toBe("full");
    kit.step(1, { x: 0, y: 0, z: 0 }, [hurt]);
    expect(kit.remainingCharges).toBe(kit.capacity - MEDICAL_KIT.healingPerSecond * 2);
  });

  it("waits half a second before healing and resets charge after leaving range", () => {
    const kit = new MedicalKitHealing("standard");
    const hurt = player("hurt", 50);
    const origin = { x: 0, y: 0, z: 0 };
    kit.step(0.375, origin, [hurt]);
    expect(hurt.health).toBe(50);
    hurt.x = MEDICAL_KIT.radius + 1;
    kit.step(0.125, origin, [hurt]);
    hurt.x = 0;
    kit.step(0.5, origin, [hurt]);
    expect(hurt.health).toBe(50);
    kit.step(0.25, origin, [hurt]);
    expect(hurt.health).toBe(50 + MEDICAL_KIT.healingPerSecond * 0.25);
  });
});
