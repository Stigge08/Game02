export type MenuElements = {
  settingsPanel: HTMLElement & { hidden: boolean };
  settingsButton: HTMLButtonElement;
  settingsCloseButton: HTMLButtonElement;
  sensitivityInput: HTMLInputElement;
  sensitivityOutput: HTMLOutputElement;
  devModeButton: HTMLButtonElement;
  devDiagnostics: HTMLElement & { hidden: boolean };
  devPerformance: HTMLElement;
  devPhysics: HTMLElement;
};

export class GameMenu {
  private devMode = false;

  constructor(
    private readonly elements: MenuElements,
    private readonly onSensitivityChange: (value: number) => void,
  ) {
    this.bind();
  }

  openSettings(): void {
    this.elements.settingsPanel.hidden = false;
    this.elements.sensitivityInput.focus();
  }

  closeSettings(): void {
    this.elements.settingsPanel.hidden = true;
    this.elements.settingsButton.focus();
  }

  setDevDiagnosticsVisible(visible: boolean): void {
    this.devMode = visible;
    this.elements.devModeButton.textContent =
      `DEV MODE: ${visible ? "ON" : "OFF"}`;
    this.elements.devModeButton.setAttribute(
      "aria-pressed",
      String(visible),
    );
    this.elements.devDiagnostics.hidden = !visible;
  }

  updateDiagnostics(performanceText: string, physicsText: string): void {
    if (!this.devMode) return;
    this.elements.devPerformance.textContent = performanceText;
    this.elements.devPhysics.textContent = physicsText;
  }

  private bind(): void {
    this.elements.settingsButton.addEventListener("click", () =>
      this.openSettings(),
    );
    this.elements.settingsCloseButton.addEventListener("click", () =>
      this.closeSettings(),
    );
    this.elements.sensitivityInput.addEventListener("input", () => {
      const value = Number(this.elements.sensitivityInput.value);
      this.elements.sensitivityOutput.value = (value * 1000).toFixed(1);
      this.onSensitivityChange(value);
    });
    this.elements.devModeButton.addEventListener("click", () => {
      this.setDevDiagnosticsVisible(!this.devMode);
    });
  }
}
