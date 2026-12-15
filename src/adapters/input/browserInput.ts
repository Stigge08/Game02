import { CONTROL_MOUSE_ACTIONS, CONTROL_MOUSE_BUTTONS } from "../../application/controlBindings.js";

export type BrowserInputCallbacks = {
  onRequestPointerLock: () => void;
  onDeploy?: () => void;
  onPointerLockChange?: (locked: boolean) => void;
  onPointerLockError?: () => void;
  onMouseMove?: (movementX: number, movementY: number) => void;
  onMouseDown?: (button: number) => void;
  onMiddleClick?: () => void;
  onMouseUp?: (button: number) => void;
  onWheel?: (deltaY: number) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  onKeyUp?: (event: KeyboardEvent) => void;
  onBlur?: () => void;
  onResize?: () => void;
};

export type BrowserInputTarget = {
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
  ) => void;
  removeEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
  ) => void;
};

export type PointerLockCanvas = BrowserInputTarget & {
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
  ) => void;
  requestPointerLock: () => Promise<void>;
};

export class BrowserInputAdapter {
  readonly keys = new Set<string>();
  pointerLocked = false;

  constructor(
    private readonly canvas: PointerLockCanvas,
    private readonly playButton: BrowserInputTarget,
    private readonly documentTarget: BrowserInputTarget & {
      pointerLockElement?: unknown;
    },
    private readonly windowTarget: BrowserInputTarget,
    private readonly callbacks: BrowserInputCallbacks,
  ) {
    this.bind();
  }

  clearKeys(): void {
    this.keys.clear();
  }

  requestPointerLock(): void {
    try {
      void this.canvas.requestPointerLock().catch(() => {
        this.callbacks.onPointerLockError?.();
      });
    } catch {
      this.callbacks.onPointerLockError?.();
    }
  }

  private bind(): void {
    this.playButton.addEventListener("click", () =>
      (this.callbacks.onDeploy ?? this.callbacks.onRequestPointerLock)(),
    );
    this.canvas.addEventListener("click", () => {
      if (!this.pointerLocked) this.callbacks.onRequestPointerLock();
    });
    this.documentTarget.addEventListener("pointerlockchange", () => {
      this.pointerLocked =
        this.documentTarget.pointerLockElement === this.canvas;
      this.callbacks.onPointerLockChange?.(this.pointerLocked);
    });
    this.documentTarget.addEventListener("pointerlockerror", () => {
      this.callbacks.onPointerLockError?.();
    });
    this.documentTarget.addEventListener(CONTROL_MOUSE_ACTIONS.mouseMoveEvent, (event) => {
      const mouseEvent = event as MouseEvent;
      this.callbacks.onMouseMove?.(
        mouseEvent.movementX,
        mouseEvent.movementY,
      );
    });
    this.documentTarget.addEventListener("mousedown", (event) => {
      const { button } = event as MouseEvent;
      if (button === CONTROL_MOUSE_BUTTONS.switchCamera && this.pointerLocked && this.callbacks.onMiddleClick) {
        event.preventDefault();
        this.callbacks.onMiddleClick();
      } else this.callbacks.onMouseDown?.(button);
    });
    this.documentTarget.addEventListener("auxclick", (event) => {
      if ((event as MouseEvent).button === CONTROL_MOUSE_BUTTONS.switchCamera && this.pointerLocked && this.callbacks.onMiddleClick) event.preventDefault();
    });
    this.documentTarget.addEventListener("mouseup", (event) => {
      this.callbacks.onMouseUp?.((event as MouseEvent).button);
    });
    this.documentTarget.addEventListener(CONTROL_MOUSE_ACTIONS.wheelEvent, (event) => {
      if (!this.pointerLocked) return;
      const wheelEvent = event as WheelEvent;
      wheelEvent.preventDefault();
      this.callbacks.onWheel?.(wheelEvent.deltaY);
    });
    this.documentTarget.addEventListener("contextmenu", (event) => {
      event.preventDefault();
    });
    this.documentTarget.addEventListener("keydown", (event) => {
      const keyboardEvent = event as KeyboardEvent;
      this.keys.add(keyboardEvent.code);
      this.callbacks.onKeyDown?.(keyboardEvent);
    });
    this.documentTarget.addEventListener("keyup", (event) => {
      const keyboardEvent = event as KeyboardEvent;
      this.keys.delete(keyboardEvent.code);
      this.callbacks.onKeyUp?.(keyboardEvent);
    });
    this.windowTarget.addEventListener("blur", () => {
      this.clearKeys();
      this.callbacks.onBlur?.();
    });
    this.windowTarget.addEventListener("resize", () => {
      this.callbacks.onResize?.();
    });
  }
}
