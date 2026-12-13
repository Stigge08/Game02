const DISPLAY_MS = 850;

export class DamageIndicator {
  private bearing = 0;
  private expiresAt = 0;

  constructor(private readonly element: HTMLElement) {}

  show(bearing: number, now: number): void {
    this.bearing = bearing;
    this.expiresAt = now + DISPLAY_MS;
  }

  update(yaw: number, now: number): void {
    if (now >= this.expiresAt) {
      this.clear();
      return;
    }
    this.element.hidden = false;
    this.element.style.transform = `rotate(${this.bearing - yaw}rad)`;
    this.element.style.opacity = String(Math.min(1, (this.expiresAt - now) / (DISPLAY_MS * 0.6)));
  }

  clear(): void {
    this.expiresAt = 0;
    this.element.hidden = true;
  }
}
