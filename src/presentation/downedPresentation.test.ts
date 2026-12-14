import { describe, expect, it, vi } from "vitest";
import { DownedPresentation } from "./downedPresentation";

function setup() {
  const elements = {
    screen: { hidden: true },
    status: { hidden: true, textContent: "" },
    bleedout: { textContent: "" },
    hint: { textContent: "" },
    button: { disabled: true, textContent: "", focus: vi.fn(), blur: vi.fn(), matches: vi.fn(() => true) },
  };
  const send = vi.fn();
  const view = new DownedPresentation(elements, send);
  const frame = {
    local: { downed: true, bleedoutRemaining: 12 },
    pointerLocked: false, menuOpen: false, respawnTimer: 0, respawnLocked: false,
  };
  return { view, elements, send, frame };
}

describe("shared downed presentation", () => {
  it("waits three seconds, then focuses the prompt and sends only one early-respawn request", () => {
    const { view, elements, send, frame } = setup();
    const tooEarly = { downed: true, bleedoutRemaining: 12.01 };
    view.update({ ...frame, local: tooEarly });
    expect(elements.button).toMatchObject({ disabled: true, textContent: "RESPAWN IN 1" });
    view.requestEarlyRespawn(tooEarly, false);
    expect(send).not.toHaveBeenCalled();

    view.update(frame);
    expect(elements.button).toMatchObject({ disabled: false, textContent: "RESPAWN" });
    expect(elements.button.focus).toHaveBeenCalledOnce();
    view.requestEarlyRespawn(frame.local, false);
    view.requestEarlyRespawn(frame.local, false);
    view.update(frame);
    expect(elements.button).toMatchObject({ disabled: true, textContent: "RESPAWNING..." });
    expect(send).toHaveBeenCalledOnce();
  });

  it("blocks requests while the base lockout is active, even after the timer", () => {
    const { view, elements, send, frame } = setup();
    view.update({ ...frame, respawnLocked: true });
    expect(elements.button).toMatchObject({ disabled: true, textContent: "RESPAWN LOCKED" });
    expect(elements.hint.textContent).toBe("YOUR BASE IS LOST");
    view.requestEarlyRespawn(frame.local, true);
    expect(send).not.toHaveBeenCalled();
  });

  it("clears the prompt and pending request when a downed life ends", () => {
    const { view, elements, send, frame } = setup();
    view.restore(true);
    view.update(frame);
    view.requestEarlyRespawn(frame.local, false);
    expect(view.clearDowned()).toBe(true);
    expect(view.promptVisible).toBe(false);
    expect(view.isDowned()).toBe(false);
    expect(elements.button.blur).toHaveBeenCalledOnce();

    view.update(frame);
    view.requestEarlyRespawn(frame.local, false);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
