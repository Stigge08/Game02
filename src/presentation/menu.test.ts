import { describe, expect, it, vi } from "vitest";
import { GameMenu, type MenuElements } from "./menu";

function createElements(): MenuElements {
  return {
    settingsPanel: {
      hidden: true,
      textContent: "",
    } as unknown as HTMLElement & { hidden: boolean },
    settingsButton: {
      textContent: "",
      focus: vi.fn(),
      addEventListener: vi.fn(),
      setAttribute: vi.fn(),
    } as unknown as HTMLButtonElement,
    classTabButton: {
      addEventListener: vi.fn(),
      setAttribute: vi.fn(),
      focus: vi.fn(),
    } as unknown as HTMLButtonElement,
    developerTabButton: {
      hidden: true,
      addEventListener: vi.fn(),
      setAttribute: vi.fn(),
      focus: vi.fn(),
    } as unknown as HTMLButtonElement,
    classPanel: {
      hidden: false,
    } as unknown as HTMLElement & { hidden: boolean },
    game: {
      classList: { add: vi.fn(), remove: vi.fn() },
    } as unknown as HTMLElement & { classList: DOMTokenList },
    playButton: { setAttribute: vi.fn() } as unknown as HTMLButtonElement,
    playButtonLabel: {
      textContent: "ENTER RANGE",
    } as unknown as HTMLElement,
    resetSceneButton: {
      addEventListener: vi.fn(),
    } as unknown as HTMLButtonElement,
    sensitivityInput: {
      value: "0.0021",
      focus: vi.fn(),
      addEventListener: vi.fn(),
    } as unknown as HTMLInputElement,
    sensitivityOutput: {
      value: "2.1",
    } as unknown as HTMLOutputElement,
    botDifficultyInput: {
      value: "10",
      addEventListener: vi.fn(),
    } as unknown as HTMLInputElement,
    botDifficultyOutput: {
      value: "10%",
    } as unknown as HTMLOutputElement,
    devModeButton: {
      textContent: "",
      addEventListener: vi.fn(),
      setAttribute: vi.fn(),
    } as unknown as HTMLButtonElement,
    devDiagnostics: {
      hidden: true,
    } as unknown as HTMLElement & { hidden: boolean },
    devPerformance: {
      textContent: "",
    } as HTMLElement,
    devPhysics: {
      textContent: "",
    } as HTMLElement,
    devEnemiesInput: { checked: true, addEventListener: vi.fn() } as unknown as HTMLInputElement,
    invincibleInput: {
      checked: false,
      addEventListener: vi.fn(),
    } as unknown as HTMLInputElement,
    weaponSelect: {
      value: "0",
    } as unknown as HTMLSelectElement,
    weaponDamageInput: {
      value: "75",
    } as unknown as HTMLInputElement,
    weaponFireRateInput: {
      value: "8.5",
    } as unknown as HTMLInputElement,
    weaponReloadInput: {
      value: "1.35",
    } as unknown as HTMLInputElement,
    weaponApplyButton: {
      addEventListener: vi.fn(),
    } as unknown as HTMLButtonElement,
    blastWeaponSelect: {
      value: "grenade",
      addEventListener: vi.fn(),
    } as unknown as HTMLSelectElement,
    blastRadiusInput: { value: "4", addEventListener: vi.fn() } as unknown as HTMLInputElement,
    blastImpulseInput: { value: "1", addEventListener: vi.fn() } as unknown as HTMLInputElement,
    blastDamageInput: { value: "1", addEventListener: vi.fn() } as unknown as HTMLInputElement,
    blastApplyButton: { addEventListener: vi.fn() } as unknown as HTMLButtonElement,
    devModeStatus: {
      textContent: "",
    } as HTMLElement,
  } as unknown as MenuElements;
}

describe("GameMenu", () => {
  it("switches between Deploy and Settings in the same menu", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    menu.openSettings();
    expect(elements.settingsPanel.hidden).toBe(false);

    menu.closeSettings();
    expect(elements.settingsPanel.hidden).toBe(true);
    expect(elements.classPanel.hidden).toBe(false);
  });

  it("gates diagnostics updates behind development mode", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    menu.updateDiagnostics("FPS 60", "PHYSICS 1.0 ms");
    expect(elements.devPerformance.textContent).not.toBe("FPS 60");

    menu.setDevDiagnosticsVisible(true);
    menu.updateDiagnostics("FPS 60", "PHYSICS 1.0 ms");
    expect(elements.devModeButton.textContent).toBe("DEV MODE: ON");
    expect(elements.developerTabButton.hidden).toBe(false);
    expect(elements.devDiagnostics.hidden).toBe(true);
    expect(elements.devPerformance.textContent).toBe("FPS 60");
    expect(elements.devPhysics.textContent).toBe("PHYSICS 1.0 ms");
  });

  it("forwards the development enemy toggle", () => {
    const elements = createElements();
    const onEnemies = vi.fn();
    const listeners = new Map<string, EventListener>();
    elements.devEnemiesInput.addEventListener = vi.fn((type, listener) => {
      listeners.set(type, listener as EventListener);
    });
    new GameMenu(elements, vi.fn(), vi.fn(), vi.fn(), vi.fn(), vi.fn(), onEnemies);
    elements.devEnemiesInput.checked = false;
    listeners.get("change")?.({} as Event);
    expect(onEnemies).toHaveBeenCalledWith(false);
  });

  it("opens the single menu on Deploy when gameplay pauses", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.openDeployMenu();
    expect(elements.classPanel.hidden).toBe(false);
    expect(elements.settingsPanel.hidden).toBe(true);
    expect(elements.game.classList.add).toHaveBeenCalledWith("menu-open");
  });

  it("loads and applies the selected explosive blast tuning", () => {
    const elements = createElements();
    const listeners = new Map<string, EventListener>();
    elements.blastWeaponSelect.addEventListener = vi.fn((type, listener) => {
      listeners.set(`select:${type}`, listener as EventListener);
    });
    elements.blastApplyButton.addEventListener = vi.fn((type, listener) => {
      listeners.set(`apply:${type}`, listener as EventListener);
    });
    const onTune = vi.fn();
    const onSelection = vi.fn();
    new GameMenu(elements, vi.fn(), vi.fn(), vi.fn(), vi.fn(), vi.fn(), vi.fn(), onTune, onSelection);

    elements.blastWeaponSelect.value = "impactGrenade";
    listeners.get("select:change")?.({} as Event);
    expect(onSelection).toHaveBeenCalledWith("impactGrenade");

    elements.blastRadiusInput.value = "6.5";
    elements.blastImpulseInput.value = "1.8";
    elements.blastDamageInput.value = "0.75";
    listeners.get("apply:click")?.({} as Event);
    expect(onTune).toHaveBeenCalledWith({
      kind: "impactGrenade",
      blastRadius: 6.5,
      blastImpulse: 1.8,
      blastDamage: 0.75,
    });

    const fieldElements = createElements();
    const menu = new GameMenu(fieldElements, vi.fn());
    menu.setBlastTuningFields({ blastRadius: 5, blastImpulse: 2, blastDamage: 1.5 });
    expect(fieldElements.blastRadiusInput.value).toBe("5");
    expect(fieldElements.blastImpulseInput.value).toBe("2");
    expect(fieldElements.blastDamageInput.value).toBe("1.5");
  });

  it("keeps the top action label in sync with range state", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.setPlayButtonMode(true);
    expect(elements.playButtonLabel.textContent).toBe("RESUME RANGE");
    menu.setPlayButtonMode(false);
    expect(elements.playButtonLabel.textContent).toBe("ENTER RANGE");
  });

  it("updates bot difficulty from 0 to 100 percent", () => {
    const elements = createElements();
    const onDifficulty = vi.fn();
    const listeners = new Map<string, EventListener>();
    elements.botDifficultyInput.addEventListener = vi.fn((type, listener) => {
      listeners.set(type, listener as EventListener);
    });
    new GameMenu(
      elements,
      vi.fn(),
      vi.fn(),
      vi.fn(),
      vi.fn(),
      onDifficulty,
    );

    elements.botDifficultyInput.value = "0";
    listeners.get("input")?.({} as Event);
    expect(elements.botDifficultyOutput.value).toBe("0%");
    expect(onDifficulty).toHaveBeenLastCalledWith(0);

    elements.botDifficultyInput.value = "100";
    listeners.get("input")?.({} as Event);
    expect(elements.botDifficultyOutput.value).toBe("100%");
    expect(onDifficulty).toHaveBeenLastCalledWith(100);
  });
});
