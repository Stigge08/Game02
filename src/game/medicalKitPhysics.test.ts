import { describe, expect, it } from "vitest";
import { MEDICAL_KIT } from "../../shared/medicalKit.js";
import type { MedicalKitFeedback } from "../../shared/medicalKit.js";
import { PLAYER_MAX_HEALTH } from "../../shared/protocol.js";
import { SUPPLY_CHARGE_SECONDS } from "../../shared/portablePacks.js";
import { createPhysicsSandbox } from "./physicsSandbox.js";
import { MedicalKitPhysics } from "./medicalKitPhysics.js";

describe("physical medical kits", () => {
  it.each(["standard", "upgraded"] as const)("heals the same player with a fresh %s pack after the first expires or depletes", async (variant) => {
    const sandbox = await createPhysicsSandbox([]);
    const kits = new MedicalKitPhysics(sandbox.world);
    const player = { id: "owner", x: 0, y: 0, z: 0, health: PLAYER_MAX_HEALTH - MEDICAL_KIT.healingPerSecond * 2, alive: true, downed: false };
    const origin = { x: 0, y: 0.2, z: 0 };
    const direction = { x: 0, y: 0, z: -1 };
    let feedback: MedicalKitFeedback | undefined;
    const step = (delta: number) => kits.step(delta, [player], () => {}, (_id, status) => { feedback = status; });
    try {
      expect(kits.deploy(player.id, variant, origin, direction)).toBe(true);
      const firstId = kits.snapshots()[0].id;
      step(SUPPLY_CHARGE_SECONDS);
      step(1);
      expect(feedback?.state).toBe("healing");
      step(1);
      expect(player.health).toBe(PLAYER_MAX_HEALTH);
      expect(kits.snapshots()[0].remaining).toBe(MEDICAL_KIT.capacity[variant] - MEDICAL_KIT.healingPerSecond * 2);
      step(MEDICAL_KIT.lifetimeSeconds);
      expect(kits.snapshots()).toHaveLength(0);
      expect(kits.deploy(player.id, variant, origin, direction)).toBe(true);
      expect(kits.snapshots()[0].id).not.toBe(firstId);
      player.health -= MEDICAL_KIT.healingPerSecond * 2;
      step(SUPPLY_CHARGE_SECONDS);
      step(1);
      expect(player.health).toBe(PLAYER_MAX_HEALTH - MEDICAL_KIT.healingPerSecond);
      expect(feedback?.state).toBe("healing");
      step(1);
      expect(player.health).toBe(PLAYER_MAX_HEALTH);
    } finally {
      kits.clear();
      sandbox.world.free();
    }
  });

  it("allows another player to carry and throw a kit without changing its owner", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const kits = new MedicalKitPhysics(sandbox.world);
    try {
      expect(kits.deploy("owner", "upgraded", { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(true);
      expect(kits.deploy("owner", "standard", { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(false);
      const kit = kits.snapshots()[0];
      expect(kits.grab(kit.id, "mover", { x: 0, y: 1, z: 0 }, () => false)).toBe(false);
      expect(kits.grab(kit.id, "mover", { x: 0, y: 1, z: 0 }, () => true)).toBe(true);
      expect(kits.snapshots()[0]).toMatchObject({ ownerId: "owner", holder: "mover", remaining: MEDICAL_KIT.capacity.upgraded });
      expect(kits.release("owner")).toBe(false);
      expect(kits.release("mover", { x: 1, y: 0, z: 0 })).toBe(true);
      expect(kits.snapshots()[0]).toMatchObject({ ownerId: "owner", holder: "" });
      kits.removeOwned("owner");
      expect(kits.snapshots()).toHaveLength(0);
    } finally {
      kits.clear();
      sandbox.world.free();
    }
  });

  it("removes a depleted kit and emits only a cosmetic depletion callback", async () => {
    const sandbox = await createPhysicsSandbox([]);
    const kits = new MedicalKitPhysics(sandbox.world);
    try {
      kits.deploy("owner", "standard", { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 });
      const player = { id: "other", x: 0, y: 0, z: 0, health: 0, alive: true, downed: false };
      const effects: { x: number; y: number; z: number }[] = [];
      kits.step(SUPPLY_CHARGE_SECONDS + MEDICAL_KIT.capacity.standard / MEDICAL_KIT.healingPerSecond,
        [player], (position) => effects.push(position));
      expect(player.health).toBe(100);
      expect(kits.snapshots()).toHaveLength(0);
      expect(effects).toHaveLength(1);
    } finally {
      kits.clear();
      sandbox.world.free();
    }
  });
});
