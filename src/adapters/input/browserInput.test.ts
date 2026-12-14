import { describe, expect, it, vi } from "vitest";
import { BrowserInputAdapter, type BrowserInputTarget } from "./browserInput";

function createTarget() {
  const listeners = new Map<string, EventListener>();
  const target: BrowserInputTarget & { pointerLockElement?: unknown } = {
    addEventListener(type, listener) {
      listeners.set(type, listener as EventListener);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  return { target, listeners };
}

describe("BrowserInputAdapter", () => {
  it("uses the wheel press once while captured and suppresses browser middle-click actions", () => {
    const canvas = { ...createTarget().target, requestPointerLock: vi.fn(async () => {}) };
    const input = createTarget();
    const onMiddleClick = vi.fn(), onMouseDown = vi.fn(), preventDefault = vi.fn();
    new BrowserInputAdapter(canvas, createTarget().target, input.target, createTarget().target,
      { onRequestPointerLock: vi.fn(), onMiddleClick, onMouseDown });
    const middle = { button: 1, preventDefault } as unknown as MouseEvent;
    input.listeners.get("mousedown")?.(middle);
    expect(onMiddleClick).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
    onMouseDown.mockClear();
    input.target.pointerLockElement = canvas;
    input.listeners.get("pointerlockchange")?.({} as Event);
    input.listeners.get("mousedown")?.(middle);
    input.listeners.get("auxclick")?.(middle);
    expect(onMiddleClick).toHaveBeenCalledOnce();
    expect(preventDefault).toHaveBeenCalledTimes(2);
    expect(onMouseDown).not.toHaveBeenCalled();
  });

  it("tracks pointer lock and key state", () => {
    const canvasInput = createTarget();
    const canvas = {
      ...canvasInput.target,
      requestPointerLock: vi.fn(async () => {}),
    };
    const playButton = createTarget().target;
    const documentInput = createTarget();
    const windowInput = createTarget();
    const onPointerLockChange = vi.fn();

    const adapter = new BrowserInputAdapter(
      canvas,
      playButton,
      documentInput.target,
      windowInput.target,
      {
        onRequestPointerLock: vi.fn(),
        onPointerLockChange,
      },
    );

    documentInput.target.pointerLockElement = canvas;
    documentInput.listeners.get("pointerlockchange")?.({} as Event);
    expect(adapter.pointerLocked).toBe(true);
    expect(onPointerLockChange).toHaveBeenCalledWith(true);

    documentInput.listeners.get("keydown")?.({
      code: "KeyW",
    } as KeyboardEvent);
    expect(adapter.keys.has("KeyW")).toBe(true);

    documentInput.listeners.get("keyup")?.({
      code: "KeyW",
    } as KeyboardEvent);
    expect(adapter.keys.has("KeyW")).toBe(false);
  });

  it("clears held keys on blur", () => {
    const canvasInput = createTarget();
    const canvas = {
      ...canvasInput.target,
      requestPointerLock: vi.fn(async () => {}),
    };
    const playButton = createTarget().target;
    const documentInput = createTarget();
    const windowInput = createTarget();
    const onBlur = vi.fn();
    const adapter = new BrowserInputAdapter(
      canvas,
      playButton,
      documentInput.target,
      windowInput.target,
      {
        onRequestPointerLock: vi.fn(),
        onBlur,
      },
    );

    adapter.keys.add("KeyW");
    windowInput.listeners.get("blur")?.({} as Event);

    expect(adapter.keys.size).toBe(0);
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it("forwards wheel direction only while pointer locked and prevents page scrolling", () => {
    const canvasInput = createTarget();
    const canvas = {
      ...canvasInput.target,
      requestPointerLock: vi.fn(async () => {}),
    };
    const documentInput = createTarget();
    const onWheel = vi.fn();
    const adapter = new BrowserInputAdapter(
      canvas,
      createTarget().target,
      documentInput.target,
      createTarget().target,
      { onRequestPointerLock: vi.fn(), onWheel },
    );
    const preventDefault = vi.fn();

    documentInput.listeners.get("wheel")?.({ deltaY: 120, preventDefault } as unknown as WheelEvent);
    expect(onWheel).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();

    documentInput.target.pointerLockElement = canvas;
    documentInput.listeners.get("pointerlockchange")?.({} as Event);
    documentInput.listeners.get("wheel")?.({ deltaY: -120, preventDefault } as unknown as WheelEvent);
    expect(adapter.pointerLocked).toBe(true);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onWheel).toHaveBeenCalledWith(-120);
  });
});
