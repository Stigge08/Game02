export type HudTextElement = {
  textContent: string | null;
};

export type HudBarElement = {
  style: {
    width: string;
  };
};

export type HudClassListElement = {
  classList: {
    toggle: (token: string, force?: boolean) => void;
  };
};

export type HudToastElement = HudTextElement & {
  classList: {
    add: (token: string) => void;
    remove: (token: string) => void;
  };
};

export type HudElements = {
  game: HudClassListElement;
  weaponName: HudTextElement;
  weaponType: HudTextElement;
  ammoCurrent: HudTextElement;
  ammoReserve: HudTextElement;
  reloadStatus: HudTextElement;
  playerHealth: HudTextElement;
  playerHealthBar: HudBarElement;
  toast: HudToastElement;
  toastDetail: HudTextElement;
};

export type HudWeaponState = {
  name: string;
  type: string;
  ammo: number;
  reserveAmmo: number;
  reloadTimer: number;
  unlimitedAmmo?: boolean;
};

export type HudState = {
  weapon: HudWeaponState;
  health: number;
  maxHealth: number;
  aimHeld: boolean;
  pointerLocked: boolean;
  dead: boolean;
};

export class GameHud {
  private toastTimer = 0;

  constructor(private readonly elements: HudElements) {}

  update(state: HudState): void {
    const { weapon } = state;
    this.elements.weaponName.textContent = weapon.name;
    this.elements.weaponType.textContent = weapon.type;
    this.elements.ammoCurrent.textContent = weapon.unlimitedAmmo
      ? "INF"
      : String(weapon.ammo).padStart(2, "0");
    this.elements.ammoReserve.textContent = weapon.unlimitedAmmo
      ? "--"
      : String(weapon.reserveAmmo).padStart(2, "0");
    this.elements.reloadStatus.textContent =
      weapon.reloadTimer > 0 ? "RELOADING" : "";

    this.elements.playerHealth.textContent = String(Math.floor(state.health)).padStart(3, "0");
    const healthPercent =
      state.maxHealth > 0 ? (state.health / state.maxHealth) * 100 : 0;
    this.elements.playerHealthBar.style.width = `${healthPercent}%`;

    this.elements.game.classList.toggle(
      "is-aiming",
      state.aimHeld && state.pointerLocked,
    );
    this.elements.game.classList.toggle("is-dead", state.dead);
  }

  showToast(message: string, duration = 1.3, detail = ""): void {
    this.elements.toast.textContent = message;
    this.elements.toastDetail.textContent = detail;
    this.elements.toast.classList.add("is-visible");
    this.toastTimer = duration;
  }

  updateTransientEffects(delta: number): void {
    if (this.toastTimer <= 0) return;
    this.toastTimer -= delta;
    if (this.toastTimer <= 0) {
      this.elements.toast.classList.remove("is-visible");
    }
  }
}
