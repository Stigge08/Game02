import { describe, expect, it } from "vitest";
import { GameHud, type HudElements } from "./hud";

function createHudElements(): HudElements {
  return {
    game: {
      classList: {
        toggle: () => {},
      },
    },
    weaponName: { textContent: "" },
    weaponType: { textContent: "" },
    ammoCurrent: { textContent: "" },
    ammoReserve: { textContent: "" },
    reloadStatus: { textContent: "" },
    playerHealth: { textContent: "" },
    playerHealthBar: { style: { width: "" } },
    toast: {
      textContent: "",
      classList: {
        add: () => {},
        remove: () => {},
      },
    },
    toastDetail: { textContent: "" },
  };
}

describe("GameHud", () => {
  it("formats weapon and health state", () => {
    const elements = createHudElements();
    const gameHud = new GameHud(elements);

    gameHud.update({
      weapon: {
        name: "ARC CARBINE",
        type: "FULL AUTO / ENERGY",
        ammo: 7,
        reserveAmmo: 72,
        reloadTimer: 0.5,
      },
      health: 99.8,
      maxHealth: 100,
      aimHeld: true,
      pointerLocked: true,
      dead: false,
    });

    expect(elements.weaponName.textContent).toBe("ARC CARBINE");
    expect(elements.weaponType.textContent).toBe("FULL AUTO / ENERGY");
    expect(elements.ammoCurrent.textContent).toBe("07");
    expect(elements.ammoReserve.textContent).toBe("72");
    expect(elements.reloadStatus.textContent).toBe("RELOADING");
    expect(elements.playerHealth.textContent).toBe("099");
    expect(elements.playerHealthBar.style.width).toBe("99.8%");
  });

  it("shows a launcher with an empty chamber and one reserve round", () => {
    const elements = createHudElements();
    const gameHud = new GameHud(elements);

    gameHud.update({
      weapon: {
        name: "GRENADE LAUNCHER",
        type: "SEMI AUTO / EXPLOSIVE",
        ammo: 0,
        reserveAmmo: 1,
        reloadTimer: 0,
      },
      health: 100,
      maxHealth: 100,
      aimHeld: false,
      pointerLocked: false,
      dead: false,
    });

    expect(elements.ammoCurrent.textContent).toBe("00");
    expect(elements.ammoReserve.textContent).toBe("01");
  });

  it("shows and expires toast messages", () => {
    const elements = createHudElements();
    const added: string[] = [];
    const removed: string[] = [];
    elements.toast.classList.add = (token) => added.push(token);
    elements.toast.classList.remove = (token) => removed.push(token);
    const gameHud = new GameHud(elements);

    gameHud.showToast("BOX HELD", 1, "E DROP");
    expect(elements.toast.textContent).toBe("BOX HELD");
    expect(elements.toastDetail.textContent).toBe("E DROP");
    expect(added).toContain("is-visible");

    gameHud.updateTransientEffects(0.4);
    expect(removed).not.toContain("is-visible");
    gameHud.updateTransientEffects(0.6);
    expect(removed).toContain("is-visible");
  });
});
