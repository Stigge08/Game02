import type { PlayerViewMode } from "./playerView.js";

export function handleRespawnShortcut(
  event: Pick<KeyboardEvent, "code" | "repeat" | "preventDefault">,
  promptVisible: boolean,
  requestRespawn: () => void,
): boolean {
  if (!promptVisible || (event.code !== "Space" && event.code !== "Enter" && event.code !== "NumpadEnter")) return false;
  event.preventDefault();
  if (!event.repeat) requestRespawn();
  return true;
}

export type MenuElements = {
  settingsPanel: HTMLElement & { hidden: boolean };
  settingsButton: HTMLButtonElement;
  classTabButton: HTMLButtonElement;
  classPanel: HTMLElement & { hidden: boolean };
  settingsPlayerPanel: HTMLElement & { hidden: boolean };
  settingsPlayerTabButton: HTMLButtonElement;
  settingsToolsTabButton: HTMLButtonElement;
  devDiagnostics: HTMLElement & { hidden: boolean };
  game: HTMLElement & { classList: DOMTokenList };
  playButton: HTMLButtonElement;
  playButtonLabel: HTMLElement;
  resetSceneButton: HTMLButtonElement;
  sensitivityInput: HTMLInputElement;
  sensitivityOutput: HTMLOutputElement;
  botDifficultyInput: HTMLInputElement;
  botDifficultyOutput: HTMLOutputElement;
  playerViewSelect: HTMLSelectElement;
  devModeButton: HTMLButtonElement;
  devPerformance: HTMLElement;
  devPhysics: HTMLElement;
};

export class GameMenu {
  private devMode = false;
  private activeTab: "class" | "settings" = "class";
  private activeSettingsTab: "player" | "tools" = "player";

  constructor(
    private readonly elements: MenuElements,
    private readonly onSensitivityChange: (value: number) => void,
    private readonly onResetScene: () => void = () => {},
    private readonly onBotDifficultyChange: (percent: number) => void = () => {},
    private readonly onPlayerViewChange: (mode: PlayerViewMode) => void = () => {},
  ) {
    this.bind();
    this.selectSettingsSubtab("player");
  }

  openSettings(): void {
    this.elements.game.classList.add("menu-open");
    this.selectTab("settings");
  }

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

  setDevDiagnosticsVisible(visible: boolean): void {
    this.devMode = visible;
    this.elements.devModeButton.textContent = `DEV MODE: ${visible ? "ON" : "OFF"}`;
    this.elements.devModeButton.setAttribute("aria-pressed", String(visible));
    this.elements.settingsToolsTabButton.hidden = !visible;
    if (!visible) this.selectSettingsSubtab("player");
  }

  selectSettingsSubtab(tab: "player" | "tools"): void {
    if (tab === "tools" && !this.devMode) return;
    this.activeSettingsTab = tab;
    this.elements.settingsPlayerPanel.hidden = tab !== "player";
    this.elements.devDiagnostics.hidden = tab !== "tools";
    this.elements.settingsPlayerTabButton.setAttribute("aria-selected", String(tab === "player"));
    this.elements.settingsToolsTabButton.setAttribute("aria-selected", String(tab === "tools"));
  }

  updateDiagnostics(performanceText: string, physicsText: string): void {
    if (!this.devMode) return;
    this.elements.devPerformance.textContent = performanceText;
    this.elements.devPhysics.textContent = physicsText;
  }

  private bind(): void {
    this.elements.classTabButton.addEventListener("click", () => this.selectTab("class"));
    this.elements.settingsButton.addEventListener("click", () => this.openSettings());
    this.elements.settingsPlayerTabButton.addEventListener("click", () => this.selectSettingsSubtab("player"));
    this.elements.settingsToolsTabButton.addEventListener("click", () => this.selectSettingsSubtab("tools"));
    this.elements.resetSceneButton.addEventListener("click", () => this.onResetScene());
    for (const [button, tab] of [
      [this.elements.classTabButton, "class"],
      [this.elements.settingsButton, "settings"],
    ] as const) {
      button.addEventListener("keydown", (event) => {
        const key = (event as KeyboardEvent).key;
        if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
        event.preventDefault();
        const available = [
          { id: "class" as const, button: this.elements.classTabButton },
          { id: "settings" as const, button: this.elements.settingsButton },
        ];
        const current = available.findIndex((entry) => entry.id === tab);
        const next = key === "Home" ? 0 : key === "End" ? available.length - 1
          : (current + (key === "ArrowRight" ? 1 : available.length - 1)) % available.length;
        available[next].button.focus();
        this.selectTab(available[next].id);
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
    this.elements.devModeButton.addEventListener("click", () => this.setDevDiagnosticsVisible(!this.devMode));
  }

  private selectTab(tab: "class" | "settings"): void {
    this.activeTab = tab;
    this.elements.classPanel.hidden = tab !== "class";
    this.elements.settingsPanel.hidden = tab !== "settings";
    this.elements.classTabButton.setAttribute("aria-selected", String(tab === "class"));
    this.elements.settingsButton.setAttribute("aria-selected", String(tab === "settings"));
    this.elements.game.classList.add("menu-open");
  }
}
