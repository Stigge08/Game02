export type MenuElements = {
  settingsPanel: HTMLElement & { hidden: boolean };
  settingsButton: HTMLButtonElement;
  settingsCloseButton: HTMLButtonElement;
  pauseMenu: HTMLElement & { hidden: boolean };
  resumeButton: HTMLButtonElement;
  pauseSettingsButton: HTMLButtonElement;
  resetSceneButton: HTMLButtonElement;
  sensitivityInput: HTMLInputElement;
  sensitivityOutput: HTMLOutputElement;
  botDifficultyInput: HTMLInputElement;
  botDifficultyOutput: HTMLOutputElement;
  devModeButton: HTMLButtonElement;
  devDiagnostics: HTMLElement & { hidden: boolean };
  devPerformance: HTMLElement;
  devPhysics: HTMLElement;
  invincibleInput: HTMLInputElement;
  devEnemiesInput: HTMLInputElement;
  weaponSelect: HTMLSelectElement;
  weaponDamageInput: HTMLInputElement;
  weaponFireRateInput: HTMLInputElement;
  weaponReloadInput: HTMLInputElement;
  weaponApplyButton: HTMLButtonElement;
  devModeStatus: HTMLElement;
};

export type WeaponTune = {
  weaponIndex: number;
  damage: number;
  fireRate: number;
  reloadTime: number;
};

export class GameMenu {
  private devMode = false;

  constructor(
    private readonly elements: MenuElements,
    private readonly onSensitivityChange: (value: number) => void,
    private readonly onResume: () => void = () => {},
    private readonly onResetScene: () => void = () => {},
    private readonly onInvincibleChange: (enabled: boolean) => void = () => {},
    private readonly onWeaponTune: (tune: WeaponTune) => void = () => {},
    private readonly onBotDifficultyChange: (percent: number) => void = () => {},
    private readonly onDevEnemiesChange: (enabled: boolean) => void = () => {},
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

  openPauseMenu(): void {
    this.elements.pauseMenu.hidden = false;
  }

  closePauseMenu(): void {
    this.elements.pauseMenu.hidden = true;
  }

  openSettingsFromPauseMenu(): void {
    this.closePauseMenu();
    this.openSettings();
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
    this.elements.pauseSettingsButton.addEventListener("click", () =>
      this.openSettingsFromPauseMenu(),
    );
    this.elements.resumeButton.addEventListener("click", () => {
      this.closePauseMenu();
      this.onResume();
    });
    this.elements.resetSceneButton.addEventListener("click", () =>
      this.onResetScene(),
    );
    this.elements.settingsCloseButton.addEventListener("click", () =>
      this.closeSettings(),
    );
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
    this.elements.devModeButton.addEventListener("click", () => {
      this.setDevDiagnosticsVisible(!this.devMode);
    });
    this.elements.devEnemiesInput.addEventListener("change", () => {
      this.onDevEnemiesChange(this.elements.devEnemiesInput.checked);
    });
    this.elements.invincibleInput.addEventListener("change", () => {
      this.onInvincibleChange(this.elements.invincibleInput.checked);
    });
    this.elements.weaponApplyButton.addEventListener("click", () => {
      const tune: WeaponTune = {
        weaponIndex: Number(this.elements.weaponSelect.value),
        damage: Number(this.elements.weaponDamageInput.value),
        fireRate: Number(this.elements.weaponFireRateInput.value),
        reloadTime: Number(this.elements.weaponReloadInput.value),
      };
      this.onWeaponTune(tune);
    });
  }
}
