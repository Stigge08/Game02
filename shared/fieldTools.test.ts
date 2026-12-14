import { describe, expect, it, vi } from "vitest";
import { FIELD_TOOLS, FieldTools, mineCanTrigger } from "./fieldTools.js";

const ground = { x: 0, y: 0, z: 0 };

describe("class field tools", () => {
  it("arms a mine before triggering once on an eligible hostile, without refunding the deployment", () => {
    const tools = new FieldTools();
    const owner = { id: "owner", team: 1 };
    const actor = { ...ground, id: "enemy", team: 2, alive: true, downed: false };
    const blast = vi.fn();
    expect(mineCanTrigger(owner, { ...actor, id: owner.id, team: 2 }, ground)).toBe(false);
    expect(mineCanTrigger(owner, { ...actor, team: 1 }, ground)).toBe(false);
    expect(mineCanTrigger(owner, { ...actor, downed: true }, ground)).toBe(false);
    expect(mineCanTrigger(owner, { ...actor, x: FIELD_TOOLS.mine.triggerRadius + 0.01 }, ground)).toBe(false);
    expect(tools.deploy(owner.id, "mine", ground)).toBe(true);
    const trigger = () => mineCanTrigger(owner, actor, ground);
    tools.step(FIELD_TOOLS.mine.armSeconds / 2, trigger, blast);
    expect(blast).not.toHaveBeenCalled();
    tools.step(FIELD_TOOLS.mine.armSeconds / 2, trigger, blast);
    expect(blast).toHaveBeenCalledOnce();
    expect(tools.get(owner.id)).toBeUndefined();
    expect(tools.deploy(owner.id, "mine", ground)).toBe(false);
  });

  it("locks a delayed automatic salvo, exits immediately and preserves the last launched shell", () => {
    const tools = new FieldTools();
    const target = { ...ground, z: -8 };
    const blast = vi.fn();
    const launch = vi.fn(() => true);
    const depleted = vi.fn();
    const tick = (seconds: number) => tools.step(seconds, () => false, blast, launch, depleted);
    expect(tools.deploy("support", "artillery", ground)).toBe(true);
    expect(tools.mount("support", "teammate")).toBe(true);
    expect(tools.mount("support", "other")).toBe(false);
    expect(tools.designate("support", target, "other")).toBe(false);
    expect(tools.designate("support", target, "teammate")).toBe(true);
    expect(tools.get("support")?.operator).toBe("");
    expect(tools.get("support")?.rounds).toBe(FIELD_TOOLS.artillery.rounds);
    tick(FIELD_TOOLS.artillery.warningSeconds / 2);
    expect(launch).not.toHaveBeenCalled();
    tick(FIELD_TOOLS.artillery.warningSeconds / 2);
    for (let shot = 0; shot < FIELD_TOOLS.artillery.rounds; shot++) {
      expect(launch).toHaveBeenCalledTimes(shot + 1);
      expect(tools.designate("support", target)).toBe(false);
      tick(FIELD_TOOLS.artillery.cooldown);
    }
    expect(blast).not.toHaveBeenCalled();
    expect(depleted).toHaveBeenCalledOnce();
    expect(tools.get("support")).toBeUndefined();
    expect(tools.deploy("support", "artillery", ground, Math.PI / 2)).toBe(true);
    expect(tools.get("support")).toMatchObject({ baseYaw: Math.PI / 2, aimYaw: Math.PI / 2, rounds: FIELD_TOOLS.artillery.rounds });
    expect(tools.deploy("support", "artillery", { ...ground, x: 4 })).toBe(false);
  });

  it("keeps stock on launch failure and cancels pending fire when repositioned without resetting resources", () => {
    const tools = new FieldTools(), blast = vi.fn(), launch = vi.fn(() => false);
    tools.deploy("owner", "artillery", ground);
    tools.mount("owner", "owner");
    tools.designate("owner", { ...ground, z: -8 }, "owner");
    tools.step(FIELD_TOOLS.artillery.warningSeconds, () => false, blast, launch);
    expect(tools.get("owner")?.rounds).toBe(FIELD_TOOLS.artillery.rounds);
    launch.mockReturnValue(true);
    tools.step(0, () => false, blast, launch);
    expect(launch).toHaveBeenCalledOnce();
    expect(tools.get("owner")?.rounds).toBe(FIELD_TOOLS.artillery.rounds);
    tools.step(0.1, () => false, blast, launch);
    const rounds = FIELD_TOOLS.artillery.rounds - 1;
    expect(tools.get("owner")?.rounds).toBe(rounds);
    tools.damage("owner", 10);
    expect(tools.move("owner", "teammate")).toBe(true);
    expect(tools.move("owner", "other")).toBe(false);
    expect(tools.operatedBy("teammate")).toBeUndefined();
    expect(tools.controlledBy("teammate")).toBe("owner");
    tools.moveHeld("teammate", { ...ground, x: 6 }, 0);
    expect(tools.get("owner")?.x).toBe(6);
    expect(tools.reposition("owner", "teammate", { ...ground, x: 2 })).toBe(true);
    const device = tools.get("owner")!;
    expect(device).toMatchObject({ x: 2, rounds, health: 90, age: FIELD_TOOLS.artillery.warningSeconds + 0.1 });
    expect(tools.warning("owner")).toBeUndefined();
    launch.mockClear();
    tools.step(FIELD_TOOLS.artillery.cooldown, () => false, blast, launch);
    expect(launch).not.toHaveBeenCalled();
    tools.release("teammate");
    expect(tools.mount("owner", "owner")).toBe(true);
    tools.move("owner", "owner");
    tools.moveHeld("owner", { ...ground, x: 8 }, 0);
    tools.release("owner");
    expect(tools.get("owner")).toMatchObject({ x: 2, moving: false, operator: "", armed: false, rounds, health: 90 });
  });
});
