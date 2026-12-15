import { describe, expect, it, vi } from "vitest";
import { ConfirmationDialog } from "./confirmationDialog";

function setup() {
  const dialogListeners = new Map<string, EventListener>();
  const dialog = {
    open: false,
    returnValue: "",
    addEventListener: vi.fn((type: string, listener: EventListener) => dialogListeners.set(type, listener)),
    showModal: vi.fn(function (this: { open: boolean }) { this.open = true; }),
    close: vi.fn(function (this: { open: boolean; returnValue: string }, value = "") {
      this.returnValue = value;
      this.open = false;
      dialogListeners.get("close")?.({} as Event);
    }),
  } as unknown as HTMLDialogElement;
  const title = { textContent: "" } as HTMLElement;
  const message = { textContent: "" } as HTMLElement;
  const confirmListeners = new Map<string, EventListener>();
  const cancelListeners = new Map<string, EventListener>();
  const confirmButton = {
    textContent: "",
    addEventListener: vi.fn((type: string, listener: EventListener) => confirmListeners.set(type, listener)),
  } as unknown as HTMLButtonElement;
  const cancelButton = {
    addEventListener: vi.fn((type: string, listener: EventListener) => cancelListeners.set(type, listener)),
  } as unknown as HTMLButtonElement;
  const controller = new ConfirmationDialog(dialog, title, message, confirmButton, cancelButton);
  return { controller, dialog, title, message, confirmButton, confirmListeners, cancelListeners };
}

describe("ConfirmationDialog", () => {
  it("shows the requested copy and resolves true only after explicit confirmation", async () => {
    const { controller, dialog, title, message, confirmButton, confirmListeners } = setup();
    const pending = controller.confirm({
      title: "Leave current session?",
      message: "Your current room will be disconnected.",
      confirmLabel: "Leave and switch",
    });
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(title.textContent).toBe("Leave current session?");
    expect(message.textContent).toBe("Your current room will be disconnected.");
    expect(confirmButton.textContent).toBe("Leave and switch");
    expect(controller.isOpen).toBe(true);
    confirmListeners.get("click")?.({} as Event);
    await expect(pending).resolves.toBe(true);
    expect(controller.isOpen).toBe(false);
  });

  it("resolves false when cancelled with the button or Escape", async () => {
    const buttonCase = setup();
    const buttonPending = buttonCase.controller.confirm({
      title: "Confirm", message: "Continue?", confirmLabel: "Continue",
    });
    buttonCase.cancelListeners.get("click")?.({} as Event);
    await expect(buttonPending).resolves.toBe(false);

    const escapeCase = setup();
    const escapePending = escapeCase.controller.confirm({
      title: "Confirm", message: "Continue?", confirmLabel: "Continue",
    });
    escapeCase.dialog.close("");
    await expect(escapePending).resolves.toBe(false);
  });

  it("does not stack concurrent confirmations", async () => {
    const { controller, confirmListeners } = setup();
    const first = controller.confirm({ title: "First", message: "One", confirmLabel: "Yes" });
    await expect(controller.confirm({ title: "Second", message: "Two", confirmLabel: "Yes" })).resolves.toBe(false);
    confirmListeners.get("click")?.({} as Event);
    await expect(first).resolves.toBe(true);
  });
});
