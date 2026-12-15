import type { PlayerViewMode } from "./playerView.js";
import { CONTROL_CODES } from "../application/controlBindings.js";

export function handleRespawnShortcut(
  event: Pick<KeyboardEvent, "code" | "repeat" | "preventDefault">,
  promptVisible: boolean,
  requestRespawn: () => void,
): boolean {
  if (!promptVisible || (event.code !== CONTROL_CODES.jump && event.code !== CONTROL_CODES.confirmRespawn && event.code !== CONTROL_CODES.confirmRespawnNumpad)) return false;
  event.preventDefault();
  if (!event.repeat) requestRespawn();
  return true;
}

export type MenuElements = {
  settingsPanel: HTMLElement & { hidden: boolean };
  settingsButton: HTMLButtonElement;
  classTabButton: HTMLButtonElement;
  classPanel: HTMLElement & { hidden: boolean };
  settingsControlsPanel: HTMLElement & { hidden: boolean };
  settingsGameplayPanel: HTMLElement & { hidden: boolean };
  settingsControlsTabButton: HTMLButtonElement;
  settingsGameplayTabButton: HTMLButtonElement;
  settingsToolsTabButton: HTMLButtonElement;
  controlsQuickAccessButton: HTMLButtonElement;
  controlsDeployPanel: HTMLElement & { hidden: boolean };
  game: HTMLElement & { classList: DOMTokenList };
  playButton: HTMLButtonElement;
  playButtonLabel: HTMLElement;
  resetSceneButton: HTMLButtonElement;
  sensitivityInput: HTMLInputElement;
  sensitivityOutput: HTMLOutputElement;
  botDifficultyInput: HTMLInputElement;
  botDifficultyOutput: HTMLOutputElement;
  playerViewSelect: HTMLSelectElement;
  devDiagnostics: HTMLElement & { hidden: boolean };
  devPerformance: HTMLElement;
  devPhysics: HTMLElement;
};

type SettingsSection = "controls" | "gameplay" | "tools";

export class GameMenu {
  constructor(
    private readonly elements: MenuElements,
    private readonly onSensitivityChange: (value: number) => void,
    private readonly onResetScene: () => void = () => {},
    private readonly onBotDifficultyChange: (percent: number) => void = () => {},
    private readonly onPlayerViewChange: (mode: PlayerViewMode) => void = () => {},
  ) {
    this.bind();
    this.selectSettingsSubtab("gameplay");
  }

  openSettings(section: SettingsSection = "gameplay"): void {
    this.elements.game.classList.add("menu-open");
    this.selectTab("settings");
    this.selectSettingsSubtab(section);
  }

  openControls(): void { this.openSettings("controls"); }

  closeSettings(): void {
    this.selectTab("class");
    this.elements.classTabButton.focus();
  }

  openDeployMenu(): void {
    this.elements.game.classList.add("menu-open");
    this.selectTab("class");
  }

  resumeGameplay(pointerLocked: boolean): void {
    this.elements.game.classList.remove("menu-open", "is-playing", "is-paused");
    this.elements.game.classList.add(pointerLocked ? "is-playing" : "is-paused");
  }

  setPlayButtonMode(resume: boolean, objective?: "checkpoint" | "base destruction"): void {
    const label = objective ? `${resume ? "Resume" : "Deploy to"} ${objective}` : (resume ? "Resume range" : "Enter range");
    this.elements.playButtonLabel.textContent = label.toUpperCase();
    this.elements.playButton.setAttribute("aria-label", label);
  }

  selectSettingsSubtab(tab: SettingsSection): void {
    this.elements.settingsControlsPanel.hidden = tab !== "controls";
    this.elements.settingsGameplayPanel.hidden = tab !== "gameplay";
    this.elements.devDiagnostics.hidden = tab !== "tools";
    this.elements.settingsControlsTabButton.setAttribute("aria-selected", String(tab === "controls"));
    this.elements.settingsGameplayTabButton.setAttribute("aria-selected", String(tab === "gameplay"));
    this.elements.settingsToolsTabButton.setAttribute("aria-selected", String(tab === "tools"));
  }

  toggleDeployControls(): void {
    const open = this.elements.controlsDeployPanel.hidden;
    this.elements.controlsDeployPanel.hidden = !open;
    this.elements.controlsQuickAccessButton.setAttribute("aria-expanded", String(open));
    this.elements.controlsQuickAccessButton.textContent = open ? "HIDE CONTROLS" : "VIEW CONTROLS";
  }

  updateDiagnostics(performanceText: string, physicsText: string): void {
    this.elements.devPerformance.textContent = performanceText;
    this.elements.devPhysics.textContent = physicsText;
  }

  private bind(): void {
    this.elements.classTabButton.addEventListener("click", () => this.selectTab("class"));
    this.elements.settingsButton.addEventListener("click", () => this.openSettings());
    this.elements.settingsControlsTabButton.addEventListener("click", () => this.selectSettingsSubtab("controls"));
    this.elements.settingsGameplayTabButton.addEventListener("click", () => this.selectSettingsSubtab("gameplay"));
    this.elements.settingsToolsTabButton.addEventListener("click", () => this.selectSettingsSubtab("tools"));
    this.elements.controlsQuickAccessButton.addEventListener("click", () => this.toggleDeployControls());
    this.elements.resetSceneButton.addEventListener("click", () => this.onResetScene());

    const menuTabs = [
      { id: "class" as const, button: this.elements.classTabButton },
      { id: "settings" as const, button: this.elements.settingsButton },
    ];
    for (const { button, id } of menuTabs) {
      button.addEventListener("keydown", (event) => {
        const key = (event as KeyboardEvent).key;
        if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
        event.preventDefault();
        const current = menuTabs.findIndex((entry) => entry.id === id);
        const next = key === "Home" ? 0 : key === "End" ? menuTabs.length - 1
          : (current + (key === "ArrowRight" ? 1 : menuTabs.length - 1)) % menuTabs.length;
        menuTabs[next].button.focus();
        this.selectTab(menuTabs[next].id);
      });
    }
    const settingsTabs = [
      { id: "controls" as const, button: this.elements.settingsControlsTabButton },
      { id: "gameplay" as const, button: this.elements.settingsGameplayTabButton },
      { id: "tools" as const, button: this.elements.settingsToolsTabButton },
    ];
    for (const { button, id } of settingsTabs) {
      button.addEventListener("keydown", (event) => {
        const key = (event as KeyboardEvent).key;
        if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
        event.preventDefault();
        const current = settingsTabs.findIndex((entry) => entry.id === id);
        const next = key === "Home" ? 0 : key === "End" ? settingsTabs.length - 1
          : (current + (key === "ArrowRight" ? 1 : settingsTabs.length - 1)) % settingsTabs.length;
        settingsTabs[next].button.focus();
        this.selectSettingsSubtab(settingsTabs[next].id);
      });
    }
    this.elements.sensitivityInput.addEventListener("input", () => {
      const value = Number(this.elements.sensitivityInput.value);
      this.elements.sensitivityOutput.value = (value * 1000).toFixed(1);
      this.onSensitivityChange(value);
    });
    this.elements.botDifficultyInput.addEventListener("input", () => {
      const value = Number(this.elements.botDifficultyInput.value);
      if (!Number.isInteger(value) || value < 0 || value > 100) return;
      this.elements.botDifficultyOutput.value = `${value}%`;
      this.onBotDifficultyChange(value);
    });
    this.elements.playerViewSelect.addEventListener("change", () => {
      const mode = this.elements.playerViewSelect.value;
      if (mode !== "first-person" && mode !== "third-person") throw new RangeError(`Unsupported player view: ${mode}`);
      this.onPlayerViewChange(mode);
    });
  }

  private selectTab(tab: "class" | "settings"): void {
    this.elements.classPanel.hidden = tab !== "class";
    this.elements.settingsPanel.hidden = tab !== "settings";
    this.elements.classTabButton.setAttribute("aria-selected", String(tab === "class"));
    this.elements.settingsButton.setAttribute("aria-selected", String(tab === "settings"));
    this.elements.game.classList.add("menu-open");
  }
}
