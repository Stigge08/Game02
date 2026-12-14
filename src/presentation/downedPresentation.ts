import { BLEEDOUT_DURATION_SECONDS, EARLY_RESPAWN_DELAY_SECONDS } from "../../shared/protocol";

type DownedState = { downed?: boolean; bleedoutRemaining?: number };
type Text = Pick<HTMLElement, "textContent">;
type Panel = Pick<HTMLElement, "hidden">;
type Elements = {
  screen: Panel;
  status: Panel & Text;
  bleedout: Text;
  hint: Text;
  button: Pick<HTMLButtonElement, "disabled" | "textContent" | "focus" | "blur"> & {
    matches(selector: string): boolean;
  };
};
type Frame = {
  local?: DownedState;
  pointerLocked: boolean;
  menuOpen: boolean;
  respawnTimer: number;
  respawnLocked: boolean;
};

const readyAt = BLEEDOUT_DURATION_SECONDS - EARLY_RESPAWN_DELAY_SECONDS;

export class DownedPresentation {
  private announced = false;
  private pending = false;

  constructor(private readonly elements: Elements, private readonly sendEarlyRespawn: () => void) {}

  get promptVisible(): boolean { return !this.elements.screen.hidden; }

  isDowned(local?: DownedState): boolean { return this.announced || !!local?.downed; }

  restore(downed: boolean): void {
    this.announced = downed;
    this.pending = false;
  }

  clearDowned(): boolean {
    const announced = this.announced;
    this.restore(false);
    this.hidePrompt();
    if (this.elements.button.matches(":focus")) this.elements.button.blur();
    return announced;
  }

  hidePrompt(): void { this.elements.screen.hidden = true; }
  hideStatus(): void { this.elements.status.hidden = true; }

  requestEarlyRespawn(local: DownedState | undefined, locked: boolean): void {
    if (this.pending || locked || !local?.downed || (local.bleedoutRemaining ?? BLEEDOUT_DURATION_SECONDS) > readyAt) return;
    this.pending = true;
    this.showPending();
    this.sendEarlyRespawn();
  }

  update(frame: Frame | undefined): void {
    if (!frame) {
      this.hidePrompt();
      this.hideStatus();
      return;
    }
    const downed = this.isDowned(frame.local);
    if (!frame.pointerLocked && !downed) return;
    const { button, screen, status, bleedout } = this.elements;
    const remaining = Math.max(0, frame.local?.bleedoutRemaining ?? BLEEDOUT_DURATION_SECONDS);
    const seconds = Math.ceil(downed ? remaining : frame.respawnTimer);
    screen.hidden = !downed || frame.menuOpen;
    if (downed) {
      bleedout.textContent = `BLEED-OUT: ${seconds}S`;
      if (frame.respawnLocked) {
        this.pending = false;
        this.setButton(true, "RESPAWN LOCKED", "YOUR BASE IS LOST");
      } else if (this.pending) {
        this.showPending();
      } else if (remaining <= readyAt) {
        const shouldFocus = button.disabled;
        this.setButton(false, "RESPAWN", "PRESS ENTER OR SPACE");
        if (shouldFocus && !screen.hidden) button.focus({ preventScroll: true });
      } else {
        this.setButton(true, `RESPAWN IN ${Math.max(1, Math.ceil(remaining - readyAt))}`,
          `AVAILABLE AFTER ${EARLY_RESPAWN_DELAY_SECONDS} SECONDS`);
      }
    } else {
      this.pending = false;
    }
    status.textContent = downed ? `DOWNED — BLEED-OUT ${seconds}S`
      : frame.respawnLocked ? "BASE LOST — RESPAWNS LOCKED" : "WAITING FOR SERVER RESPAWN";
    status.hidden = false;
  }

  private showPending(): void {
    this.setButton(true, "RESPAWNING...", "REQUEST SENT — WAITING FOR SERVER");
  }

  private setButton(disabled: boolean, text: string, hint: string): void {
    this.elements.button.disabled = disabled;
    this.elements.button.textContent = text;
    this.elements.hint.textContent = hint;
  }
}
