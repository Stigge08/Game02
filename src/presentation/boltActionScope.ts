import { PLAYER_VIEW_TUNING } from "./playerViewTuning.js";

const ZOOM_LEVELS = {
  factory: [2, 4, 6],
  "long-range": [6, 10, 14],
} as const;

export class BoltActionScope {
  private index = 0;
  private readonly levels: readonly number[];

  constructor(optic: keyof typeof ZOOM_LEVELS) {
    this.levels = ZOOM_LEVELS[optic];
  }

  get magnification(): number {
    return this.levels[this.index];
  }

  get fieldOfView(): number {
    const halfNormalFov = PLAYER_VIEW_TUNING.normalFov * Math.PI / 360;
    return Math.atan(Math.tan(halfNormalFov) / this.magnification) * 360 / Math.PI;
  }

  scroll(deltaY: number): void {
    this.index = Math.min(this.levels.length - 1, Math.max(0, this.index - Math.sign(deltaY)));
  }
}
