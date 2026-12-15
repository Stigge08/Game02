import { describe, expect, it } from "vitest";
import { CONTROL_CODES, CONTROL_GROUPS, CONTROL_MOUSE_ACTIONS, CONTROL_MOUSE_BUTTONS } from "./controlBindings";

describe("canonical control bindings", () => {
  it("uses the gameplay codes for every keyboard legend entry", () => {
    const listed = CONTROL_GROUPS.flatMap(group => group.entries.flatMap(entry => entry.codes ?? []));
    expect(listed).toContain(CONTROL_CODES.moveForward);
    expect(listed).toContain(CONTROL_CODES.moveBackward);
    expect(listed).toContain(CONTROL_CODES.moveLeft);
    expect(listed).toContain(CONTROL_CODES.moveRight);
    expect(listed).toContain(CONTROL_CODES.sprintLeft);
    expect(listed).toContain(CONTROL_CODES.sprintRight);
    expect(listed).toContain(CONTROL_CODES.crouchLeft);
    expect(listed).toContain(CONTROL_CODES.crouchRight);
    expect(listed).toContain(CONTROL_CODES.jump);
    expect(listed).toContain(CONTROL_CODES.confirmRespawn);
    expect(listed).toContain(CONTROL_CODES.confirmRespawnNumpad);
    expect(listed).toContain(CONTROL_CODES.interact);
    expect(listed).toContain(CONTROL_CODES.deployable);
    expect(listed).toContain(CONTROL_CODES.grenade);
    expect(listed).toContain(CONTROL_CODES.reload);
    expect(listed).toContain(CONTROL_CODES.weaponPrimary);
    expect(listed).toContain(CONTROL_CODES.weaponSecondary);
    expect(listed).toContain(CONTROL_CODES.weaponLauncher);
    expect(listed).toContain(CONTROL_CODES.melee);
    expect(listed).toContain(CONTROL_CODES.inspect);
    expect(listed).toContain(CONTROL_CODES.trainingMenu);
    expect(listed).toContain(CONTROL_CODES.scoreboard);
    expect(CONTROL_CODES.trainingMenu).toBe("KeyT");
    expect(CONTROL_CODES.scoreboard).toBe("Tab");
    expect(listed).toContain(CONTROL_CODES.deployMenu);
    expect(listed).toContain(CONTROL_CODES.benchmark);
  });

  it("groups the full reference by gameplay context", () => {
    expect(CONTROL_GROUPS.map(group => group.id)).toEqual([
      "movement", "combat", "weapons", "interaction", "equipment", "interface",
    ]);
  });

  it("uses the canonical mouse button and wheel definitions", () => {
    const mouseButtons = CONTROL_GROUPS.flatMap(group => group.entries.flatMap(entry =>
      entry.mouseButton === undefined ? [] : [entry.mouseButton],
    ));
    expect(mouseButtons).toContain(CONTROL_MOUSE_BUTTONS.fire);
    expect(mouseButtons).toContain(CONTROL_MOUSE_BUTTONS.aim);
    expect(mouseButtons).toContain(CONTROL_MOUSE_BUTTONS.switchCamera);
    expect(CONTROL_MOUSE_ACTIONS.mouseMoveEvent).toBe("mousemove");
    expect(CONTROL_MOUSE_ACTIONS.wheelEvent).toBe("wheel");
  });
});
