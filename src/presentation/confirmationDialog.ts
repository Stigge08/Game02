export type ConfirmationDialogOptions = {
  title: string;
  message: string;
  confirmLabel: string;
};

export class ConfirmationDialog {
  private pending?: (confirmed: boolean) => void;

  constructor(
    private readonly dialog: HTMLDialogElement,
    private readonly title: HTMLElement,
    private readonly message: HTMLElement,
    private readonly confirmButton: HTMLButtonElement,
    private readonly cancelButton: HTMLButtonElement,
  ) {
    this.confirmButton.addEventListener("click", () => this.dialog.close("confirm"));
    this.cancelButton.addEventListener("click", () => this.dialog.close("cancel"));
    this.dialog.addEventListener("close", () => {
      const resolve = this.pending;
      this.pending = undefined;
      resolve?.(this.dialog.returnValue === "confirm");
    });
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  confirm(options: ConfirmationDialogOptions): Promise<boolean> {
    if (this.dialog.open || this.pending) return Promise.resolve(false);
    this.title.textContent = options.title;
    this.message.textContent = options.message;
    this.confirmButton.textContent = options.confirmLabel;
    this.dialog.returnValue = "";
    return new Promise((resolve) => {
      this.pending = resolve;
      try {
        this.dialog.showModal();
      } catch {
        this.pending = undefined;
        resolve(false);
      }
    });
  }
}
