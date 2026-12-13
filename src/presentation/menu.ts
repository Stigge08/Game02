export type MenuElements = {
  settingsPanel: HTMLElement & { hidden: boolean };
  settingsButton: HTMLButtonElement;
  classTabButton: HTMLButtonElement;
  developerTabButton: HTMLButtonElement;
  classPanel: HTMLElement & { hidden: boolean };
  game: HTMLElement & { classList: DOMTokenList };
  playButton: HTMLButtonElement;
  playButtonLabel: HTMLElement;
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
  blastWeaponSelect: HTMLSelectElement;
  blastRadiusInput: HTMLInputElement;
  blastImpulseInput: HTMLInputElement;
  blastDamageInput: HTMLInputElement;
  blastApplyButton: HTMLButtonElement;
  devModeStatus: HTMLElement;
};

export type BlastTune = { kind: "grenade" | "impactGrenade"; blastRadius: number; blastImpulse: number; blastDamage: number };

export type WeaponTune = {
  weaponIndex: number;
  damage: number;
  fireRate: number;
  reloadTime: number;
};

export class GameMenu {
  private devMode = false;
  private activeTab: "class" | "settings" | "developer" = "class";

  constructor(
    private readonly elements: MenuElements,
    private readonly onSensitivityChange: (value: number) => void,
    private readonly onResetScene: () => void = () => {},
    private readonly onInvincibleChange: (enabled: boolean) => void = () => {},
    private readonly onWeaponTune: (tune: WeaponTune) => void = () => {},
    private readonly onBotDifficultyChange: (percent: number) => void = () => {},
    private readonly onDevEnemiesChange: (enabled: boolean) => void = () => {},
    private readonly onBlastTune: (tune: BlastTune) => void = () => {},
    private readonly onBlastSelection: (kind: "grenade" | "impactGrenade") => void = () => {},
  ) {
    this.bind();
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

  setPlayButtonMode(resume: boolean): void {
    this.elements.playButtonLabel.textContent = resume ? "RESUME RANGE" : "ENTER RANGE";
    this.elements.playButton.setAttribute("aria-label", resume ? "Resume range" : "Enter range");
  }

  setDevDiagnosticsVisible(visible: boolean): void {
    this.devMode = visible;
    this.elements.devModeButton.textContent =
      `DEV MODE: ${visible ? "ON" : "OFF"}`;
    this.elements.devModeButton.setAttribute(
      "aria-pressed",
      String(visible),
    );
    this.elements.developerTabButton.hidden = !visible;
    if (!visible && this.activeTab === "developer") this.selectTab("settings");
  }

  setBlastTuningFields(tuning: { blastRadius: number; blastImpulse: number; blastDamage: number }): void {
    this.elements.blastRadiusInput.value = String(tuning.blastRadius);
    this.elements.blastImpulseInput.value = String(tuning.blastImpulse);
    this.elements.blastDamageInput.value = String(tuning.blastDamage);
  }

  updateDiagnostics(performanceText: string, physicsText: string): void {
    if (!this.devMode) return;
    this.elements.devPerformance.textContent = performanceText;
    this.elements.devPhysics.textContent = physicsText;
  }

  private bind(): void {
    this.elements.classTabButton.addEventListener("click", () => this.selectTab("class"));
    this.elements.settingsButton.addEventListener("click", () => this.openSettings());
    this.elements.developerTabButton.addEventListener("click", () => {
      if (this.devMode) this.selectTab("developer");
    });
    this.elements.resetSceneButton.addEventListener("click", () =>
      this.onResetScene(),
    );
    for (const [button, tab] of [
      [this.elements.classTabButton, "class"],
      [this.elements.settingsButton, "settings"],
      [this.elements.developerTabButton, "developer"],
    ] as const) {
      button.addEventListener("keydown", (event) => {
        const key = (event as KeyboardEvent).key;
        if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
        event.preventDefault();
        const available = [
          { id: "class" as const, button: this.elements.classTabButton },
          { id: "settings" as const, button: this.elements.settingsButton },
          ...(this.devMode ? [{ id: "developer" as const, button: this.elements.developerTabButton }] : []),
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
    this.elements.devModeButton.addEventListener("click", () => {
      this.setDevDiagnosticsVisible(!this.devMode);
    });
    this.elements.devEnemiesInput.addEventListener("change", () => {
      this.onDevEnemiesChange(this.elements.devEnemiesInput.checked);
    });
    this.elements.invincibleInput.addEventListener("change", () => {
      this.onInvincibleChange(this.elements.invincibleInput.checked);
    });
    this.elements.blastWeaponSelect.addEventListener("change", () => {
      this.onBlastSelection(this.elements.blastWeaponSelect.value as "grenade" | "impactGrenade");
    });
    this.elements.blastApplyButton.addEventListener("click", () => {
      this.onBlastTune({
        kind: this.elements.blastWeaponSelect.value as "grenade" | "impactGrenade",
        blastRadius: Number(this.elements.blastRadiusInput.value),
        blastImpulse: Number(this.elements.blastImpulseInput.value),
        blastDamage: Number(this.elements.blastDamageInput.value),
      });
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

  private selectTab(tab: "class" | "settings" | "developer"): void {
    if (tab === "developer" && !this.devMode) return;
    this.activeTab = tab;
    this.elements.classPanel.hidden = tab !== "class";
    this.elements.settingsPanel.hidden = tab !== "settings";
    this.elements.devDiagnostics.hidden = tab !== "developer";
    this.elements.classTabButton.setAttribute("aria-selected", String(tab === "class"));
    this.elements.settingsButton.setAttribute("aria-selected", String(tab === "settings"));
    this.elements.developerTabButton.setAttribute("aria-selected", String(tab === "developer"));
    this.elements.game.classList.add("menu-open");
  }
}
