type WorldLoadStatus = "idle" | "loading" | "ready";

export class SessionWorldLoad {
  private generation = 0;
  private statusValue: WorldLoadStatus = "idle";

  constructor(
    private readonly onChange: () => void,
    private readonly onFailure: (error: unknown) => void,
  ) {}

  get status(): WorldLoadStatus { return this.statusValue; }

  invalidate(): void {
    this.generation++;
    this.statusValue = "idle";
  }

  async load(install: (isCurrent: () => boolean) => Promise<void>): Promise<void> {
    const generation = ++this.generation;
    const isCurrent = () => generation === this.generation;
    this.statusValue = "loading";
    this.onChange();
    try {
      await install(isCurrent);
    } catch (error) {
      if (!isCurrent()) return;
      this.statusValue = "idle";
      this.onFailure(error);
      return;
    }
    if (!isCurrent()) return;
    this.statusValue = "ready";
    this.onChange();
  }
}
