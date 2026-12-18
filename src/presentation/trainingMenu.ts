import type { GameState } from "../../shared/gameState";
import { getSoldierClassDefinition, SOLDIER_CLASSES } from "../../shared/soldierClasses";
import { TRAINING_SPAWNS, type TrainingAction, type TrainingSpawn } from "../../shared/trainingRange";

type TrainingPlacement = Pick<Extract<TrainingAction, { kind: "spawn" }>, "item" | "classId">;
const labels: Record<TrainingSpawn, string> = {
  teammate: "Teammate", enemy: "Enemy", "standing-enemy": "Enemy standing still", mirror: "Mirror Player",
  "wooden-barrel": "Wooden barrel", "explosive-barrel": "Explosive barrel",
};

export class TrainingMenu {
  private readonly panel = document.createElement("section");
  private readonly controls = document.createElement("fieldset");
  private readonly status = document.createElement("output");
  private readonly freeze: HTMLButtonElement;
  private readonly loadout = document.createElement("section");
  private readonly loadoutHome: { parent: ParentNode; next: ChildNode | null };

  constructor(
    parent: HTMLElement,
    private readonly classPicker: HTMLElement,
    send: (action: TrainingAction) => void,
    place: (placement: TrainingPlacement) => void,
    close: () => void,
  ) {
    if (!classPicker.parentNode) throw new Error("Missing Deploy loadout panel");
    this.loadoutHome = { parent: classPicker.parentNode, next: classPicker.nextSibling };
    this.panel.className = "training-menu";
    this.panel.hidden = true;
    this.panel.setAttribute("aria-label", "Training Range controls");
    const heading = document.createElement("h2");
    heading.textContent = "Training Range";
    const header = document.createElement("header");
    header.append(heading, this.button("Close", close));
    this.status.setAttribute("role", "status");
    const classes = SOLDIER_CLASSES.map(({ name, id }) => [name, id] as const);
    const item = this.select("Spawn", TRAINING_SPAWNS.map(id => [labels[id], id]));
    const botClass = this.select("Bot class", [["Random", ""], ...classes]);
    item.onchange = () => { botClass.disabled = !["teammate", "enemy", "standing-enemy"].includes(item.value); };
    const chosen = (): TrainingPlacement => {
      const spawn = TRAINING_SPAWNS.find(value => value === item.value);
      if (!spawn) throw new RangeError("Unknown training spawn");
      return { item: spawn, classId: botClass.disabled ? undefined : getSoldierClassDefinition(botClass.value)?.id };
    };
    this.freeze = this.button("Freeze bots", () => send({ kind: "freeze", frozen: this.freeze.getAttribute("aria-pressed") !== "true" }));
    this.controls.append(
      item, botClass, this.button("Spawn ahead", () => {
        this.notice("");
        send({ kind: "spawn", ...chosen() });
      }),
      this.button("Place in world", () => {
        this.notice("");
        place(chosen());
      }), this.freeze,
      this.button("No enemies / Clear", () => send({ kind: "clear" })),
    );
    const loadoutHeading = document.createElement("h3");
    loadoutHeading.textContent = "Your loadout · changes apply now with full ammo";
    this.loadout.append(loadoutHeading);
    this.panel.append(header, this.controls, this.status, this.loadout);
    parent.append(this.panel);
  }

  get open(): boolean { return !this.panel.hidden; }

  setOpen(open: boolean): void {
    if (this.open === open) return;
    if (open) this.loadout.append(this.classPicker);
    else this.loadoutHome.parent.insertBefore(this.classPicker, this.loadoutHome.next);
    this.panel.hidden = !open;
    if (open) this.panel.scrollTop = 0;
  }

  update(state: GameState["training"] | undefined, localId: string | undefined): void {
    const canControl = !!localId && state?.host === localId;
    if (this.controls.disabled !== !canControl) {
      this.controls.disabled = !canControl;
      this.notice(canControl ? "" : "Only the host can add, clear or freeze range items.");
    }
    const frozen = state?.frozen ?? false;
    if (this.freeze.getAttribute("aria-pressed") !== String(frozen)) {
      this.freeze.setAttribute("aria-pressed", String(frozen));
      this.freeze.textContent = frozen ? "Unfreeze bots" : "Freeze bots";
    }
  }

  notice(message: string): void { this.status.textContent = message; }

  private select(label: string, choices: readonly (readonly [string, string])[]): HTMLSelectElement {
    const select = document.createElement("select");
    select.setAttribute("aria-label", label);
    for (const [name, id] of choices) select.add(new Option(name, id));
    return select;
  }

  private button(label: string, action: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.onclick = action;
    return button;
  }
}
