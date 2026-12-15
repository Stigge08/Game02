import { describe, expect, it, vi } from "vitest";
import { GameMenu, handleRespawnShortcut, type MenuElements } from "./menu";

describe("early respawn shortcut", () => {
  it.each(["Space", "Enter", "NumpadEnter"])("uses %s without relying on button focus or sending repeats", (code) => {
    const request = vi.fn();
    const preventDefault = vi.fn();
    expect(handleRespawnShortcut({ code, repeat: false, preventDefault }, true, request)).toBe(true);
    expect(handleRespawnShortcut({ code, repeat: true, preventDefault }, true, request)).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(2);
  });

  it("leaves Space alone outside the downed prompt and does not bind T", () => {
    const request = vi.fn();
    const preventDefault = vi.fn();
    expect(handleRespawnShortcut({ code: "Space", repeat: false, preventDefault }, false, request)).toBe(false);
    expect(handleRespawnShortcut({ code: "KeyT", repeat: false, preventDefault }, true, request)).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
  });
});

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
    settingsControlsPanel: { hidden: true } as unknown as HTMLElement & { hidden: boolean },
    settingsGameplayPanel: { hidden: false } as unknown as HTMLElement & { hidden: boolean },
    settingsControlsTabButton: { addEventListener: vi.fn(), setAttribute: vi.fn(), focus: vi.fn() } as unknown as HTMLButtonElement,
    settingsGameplayTabButton: { addEventListener: vi.fn(), setAttribute: vi.fn(), focus: vi.fn() } as unknown as HTMLButtonElement,
    settingsToolsTabButton: { addEventListener: vi.fn(), setAttribute: vi.fn(), focus: vi.fn() } as unknown as HTMLButtonElement,
    controlsQuickAccessButton: { addEventListener: vi.fn(), setAttribute: vi.fn(), textContent: "VIEW CONTROLS" } as unknown as HTMLButtonElement,
    controlsDeployPanel: { hidden: true } as unknown as HTMLElement & { hidden: boolean },
    classPanel: {
      hidden: false,
    } as unknown as HTMLElement & { hidden: boolean },
    game: {
      classList: { add: vi.fn(), remove: vi.fn(), contains: vi.fn(() => true) },
    } as unknown as HTMLElement & { classList: DOMTokenList },
    startScreen: {
      addEventListener: vi.fn(),
      setAttribute: vi.fn(),
      removeAttribute: vi.fn(),
      querySelectorAll: vi.fn(() => []),
      ownerDocument: { activeElement: null },
      contains: vi.fn(() => false),
    } as unknown as HTMLElement,
    canvas: { focus: vi.fn() } as unknown as HTMLCanvasElement,
    playButton: { setAttribute: vi.fn(), focus: vi.fn() } as unknown as HTMLButtonElement,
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
    playerViewSelect: {
      value: "first-person",
      addEventListener: vi.fn(),
    } as unknown as HTMLSelectElement,
    devDiagnostics: {
      hidden: true,
    } as unknown as HTMLElement & { hidden: boolean },
    devPerformance: {
      textContent: "",
    } as HTMLElement,
    devPhysics: {
      textContent: "",
    } as HTMLElement,
  } as unknown as MenuElements;
}

describe("GameMenu", () => {
  it.each([true, false])("returns to the game without reopening Deploy after respawn (mouse captured: %s)", (pointerLocked) => {
    const elements = createElements(), menu = new GameMenu(elements, vi.fn());
    menu.openDeployMenu();
    vi.mocked(elements.game.classList.add).mockClear();
    menu.resumeGameplay(pointerLocked);
    expect(elements.game.classList.remove).toHaveBeenCalledWith("menu-open", "is-playing", "is-paused");
    expect(elements.game.classList.add).toHaveBeenCalledWith(pointerLocked ? "is-playing" : "is-paused");
    expect(elements.game.classList.add).not.toHaveBeenCalledWith("menu-open");
  });

  it("changes camera view from normal Settings", () => {
    const elements = createElements();
    const listeners = new Map<string, EventListener>();
    elements.playerViewSelect.addEventListener = vi.fn((type, listener) => listeners.set(type, listener as EventListener));
    const onView = vi.fn();
    const menu = new GameMenu(elements, vi.fn(), vi.fn(), vi.fn(), onView);
    menu.openSettings();
    elements.playerViewSelect.value = "third-person";
    listeners.get("change")!({} as Event);
    expect(onView).toHaveBeenCalledWith("third-person");
    expect(elements.settingsToolsTabButton.setAttribute).toHaveBeenCalledWith("aria-selected", "false");
    elements.playerViewSelect.value = "invalid";
    expect(() => listeners.get("change")!({} as Event)).toThrow(RangeError);
  });
  it("switches between Deploy and Settings in the same menu", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    menu.openSettings();
    expect(elements.settingsPanel.hidden).toBe(false);

    menu.closeSettings();
    expect(elements.settingsPanel.hidden).toBe(true);
    expect(elements.classPanel.hidden).toBe(false);
  });

  it("keeps Tools available and updates diagnostics without a mode toggle", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    expect(elements.settingsToolsTabButton.setAttribute).toHaveBeenCalledWith("aria-selected", "false");
    menu.updateDiagnostics("FPS 60", "PHYSICS 1.0 ms");
    expect(elements.devPerformance.textContent).toBe("FPS 60");
    expect(elements.devPhysics.textContent).toBe("PHYSICS 1.0 ms");

    menu.selectSettingsSubtab("tools");
    expect(elements.settingsGameplayPanel.hidden).toBe(true);
    expect(elements.devDiagnostics.hidden).toBe(false);
  });

  it("opens the single menu on Deploy when gameplay pauses", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.openDeployMenu();
    expect(elements.classPanel.hidden).toBe(false);
    expect(elements.settingsPanel.hidden).toBe(true);
    expect(elements.game.classList.add).toHaveBeenCalledWith("menu-open");
  });

  it("keeps the top action label in sync with the selected mode and session state", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.setPlayButtonMode(true);
    expect(elements.playButtonLabel.textContent).toBe("RESUME RANGE");
    menu.setPlayButtonMode(false);
    expect(elements.playButtonLabel.textContent).toBe("ENTER RANGE");
    menu.setPlayButtonMode(false, "checkpoint");
    expect(elements.playButtonLabel.textContent).toBe("DEPLOY TO CHECKPOINT");
    expect(elements.playButton.setAttribute).toHaveBeenCalledWith("aria-label", "Deploy to checkpoint");
    menu.setPlayButtonMode(true, "base destruction");
    expect(elements.playButtonLabel.textContent).toBe("RESUME BASE DESTRUCTION");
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

describe("categorized settings and controls access", () => {
  it.each([
    ["gameplay", "settingsGameplayTabButton"],
    ["controls", "settingsControlsTabButton"],
    ["tools", "settingsToolsTabButton"],
  ] as const)("focuses the %s tab when opening Settings", (section, button) => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.openSettings(section);
    expect(elements[button].focus).toHaveBeenCalledOnce();
  });

  it("opens Controls from the pause/deploy menu and selects the Controls category", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.openControls();
    expect(elements.settingsPanel.hidden).toBe(false);
    expect(elements.settingsControlsPanel.hidden).toBe(false);
    expect(elements.settingsGameplayPanel.hidden).toBe(true);
    expect(elements.devDiagnostics.hidden).toBe(true);
    expect(elements.settingsControlsTabButton.setAttribute).toHaveBeenCalledWith("aria-selected", "true");
  });


  it("activates the menu as a modal surface and restores hidden state on resume", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.openDeployMenu();
    expect(elements.startScreen.setAttribute).toHaveBeenCalledWith("aria-hidden", "false");
    expect(elements.startScreen.setAttribute).toHaveBeenCalledWith("aria-modal", "true");
    expect(elements.playButton.focus).toHaveBeenCalledOnce();

    menu.resumeGameplay(true);
    expect(elements.startScreen.setAttribute).toHaveBeenCalledWith("aria-hidden", "true");
    expect(elements.startScreen.removeAttribute).toHaveBeenCalledWith("aria-modal");
    expect(elements.canvas.focus).toHaveBeenCalledOnce();
  });

  it("keeps one keyboard tab stop in each menu tab group", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    menu.openSettings("controls");
    expect(elements.classTabButton.tabIndex).toBe(-1);
    expect(elements.settingsButton.tabIndex).toBe(0);
    expect(elements.settingsControlsTabButton.tabIndex).toBe(0);
    expect(elements.settingsGameplayTabButton.tabIndex).toBe(-1);
    expect(elements.settingsToolsTabButton.tabIndex).toBe(-1);

    menu.selectSettingsSubtab("tools");
    expect(elements.settingsControlsTabButton.tabIndex).toBe(-1);
    expect(elements.settingsGameplayTabButton.tabIndex).toBe(-1);
    expect(elements.settingsToolsTabButton.tabIndex).toBe(0);

    menu.closeSettings();
    expect(elements.classTabButton.tabIndex).toBe(0);
    expect(elements.settingsButton.tabIndex).toBe(-1);
  });

  it("keeps the active menu section and Settings category as the only tab stops", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    menu.openSettings("controls");
    expect(elements.classTabButton.tabIndex).toBe(-1);
    expect(elements.settingsButton.tabIndex).toBe(0);
    expect(elements.settingsControlsTabButton.tabIndex).toBe(0);
    expect(elements.settingsGameplayTabButton.tabIndex).toBe(-1);
    expect(elements.settingsToolsTabButton.tabIndex).toBe(-1);

    menu.selectSettingsSubtab("tools");
    expect(elements.settingsControlsTabButton.tabIndex).toBe(-1);
    expect(elements.settingsGameplayTabButton.tabIndex).toBe(-1);
    expect(elements.settingsToolsTabButton.tabIndex).toBe(0);

    menu.closeSettings();
    expect(elements.classTabButton.tabIndex).toBe(0);
    expect(elements.settingsButton.tabIndex).toBe(-1);
  });

  it("wraps keyboard focus at the menu boundaries", () => {
    const elements = createElements();
    const first = { closest: () => null, getAttribute: () => null, focus: vi.fn() };
    const last = { closest: () => null, getAttribute: () => null, focus: vi.fn() };
    elements.startScreen.querySelectorAll = vi.fn(() => [first, last]) as unknown as typeof elements.startScreen.querySelectorAll;
    elements.startScreen.contains = vi.fn(() => false);
    const listeners = new Map<string, EventListener>();
    elements.startScreen.addEventListener = vi.fn((type, listener) => listeners.set(type, listener as EventListener));
    const menu = new GameMenu(elements, vi.fn());
    menu.openDeployMenu();
    const preventDefault = vi.fn();
    listeners.get("keydown")?.({
      key: "Tab", code: "Tab", shiftKey: true, preventDefault, stopPropagation: vi.fn(),
    } as unknown as KeyboardEvent);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(last.focus).toHaveBeenCalledOnce();
  });

  it("uses Escape as back navigation from Settings and keeps Deploy open", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.openSettings("controls");
    menu.handleBack();
    expect(elements.settingsPanel.hidden).toBe(true);
    expect(elements.classPanel.hidden).toBe(false);
    expect(elements.classTabButton.focus).toHaveBeenCalledOnce();

    menu.handleBack();
    expect(elements.playButton.focus).toHaveBeenCalledOnce();
    expect(elements.game.classList.add).toHaveBeenCalledWith("menu-open");
  });

  it("toggles the compact controls reference from Deploy", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());
    menu.toggleDeployControls();
    expect(elements.controlsDeployPanel.hidden).toBe(false);
    expect(elements.controlsQuickAccessButton.setAttribute).toHaveBeenCalledWith("aria-expanded", "true");
    menu.toggleDeployControls();
    expect(elements.controlsDeployPanel.hidden).toBe(true);
  });
});
