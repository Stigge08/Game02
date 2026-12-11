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
    settingsCloseButton: {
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
  } as unknown as MenuElements;
}

describe("GameMenu", () => {
  it("opens and closes the settings dialog", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    menu.openSettings();
    expect(elements.settingsPanel.hidden).toBe(false);

    menu.closeSettings();
    expect(elements.settingsPanel.hidden).toBe(true);
  });

  it("gates diagnostics updates behind development mode", () => {
    const elements = createElements();
    const menu = new GameMenu(elements, vi.fn());

    menu.updateDiagnostics("FPS 60", "PHYSICS 1.0 ms");
    expect(elements.devPerformance.textContent).not.toBe("FPS 60");

    menu.setDevDiagnosticsVisible(true);
    menu.updateDiagnostics("FPS 60", "PHYSICS 1.0 ms");
    expect(elements.devModeButton.textContent).toBe("DEV MODE: ON");
    expect(elements.devDiagnostics.hidden).toBe(false);
    expect(elements.devPerformance.textContent).toBe("FPS 60");
    expect(elements.devPhysics.textContent).toBe("PHYSICS 1.0 ms");
  });
});
