import { getWeaponDefinition } from "../../shared/weapons.js";
import { getDefaultSoldierLoadout } from "../../shared/soldierLoadouts.js";
import { SOLDIER_CLASSES, type SoldierClassId } from "../../shared/soldierClasses.js";

const STORAGE_KEY = "blockout.soldier-class";
const categoryNames: Record<string, string> = {
  "assault-rifle": "Assault rifle",
  carbine: "Carbine",
  "short-barrel-rifle": "Short-barrel rifle",
  "submachine-gun": "SMG",
  "light-machine-gun": "LMG",
  "designated-marksman-rifle": "DMR",
  "bolt-action-rifle": "Bolt-action",
  sidearm: "Sidearm",
  launcher: "Launcher",
};

export type ClassDetailElements = {
  preview: HTMLElement;
  mark: HTMLElement;
  name: HTMLElement;
  role: HTMLElement;
  style: HTMLElement;
  choices: HTMLElement;
};

function readSavedClass(): SoldierClassId {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (SOLDIER_CLASSES.some((definition) => definition.id === saved)) {
      return saved as SoldierClassId;
    }
  } catch {
    // Storage can be disabled; the picker still works for this page session.
  }
  return "assault";
}

/** Pre-match role and default-loadout picker. Weapon access is shared; tool choices are class-specific. */
export class SoldierClassSelection {
  private selectedId = readSavedClass();
  private readonly buttons = new Map<SoldierClassId, HTMLButtonElement>();

  constructor(
    private readonly optionsElement: HTMLElement,
    private readonly noteElement: HTMLElement,
    private readonly onSelectionChange?: (classId: SoldierClassId, toolOptionIds: readonly string[]) => void,
    private readonly details?: ClassDetailElements,
  ) {
    this.render();
    this.updateSelection();
  }

  get selectedClassId(): SoldierClassId {
    return this.selectedId;
  }

  get selectedLoadout() {
    return getDefaultSoldierLoadout(this.selectedId);
  }

  get selectedToolOptionIds(): readonly string[] {
    return this.selectedLoadout.defaultToolOptionIds;
  }

  private render(): void {
    this.optionsElement.replaceChildren();
    for (const definition of SOLDIER_CLASSES) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "class-option";
      button.dataset.classId = definition.id;
      button.setAttribute("aria-pressed", "false");

      const title = document.createElement("strong");
      title.textContent = definition.name.toUpperCase();
      const loadout = getDefaultSoldierLoadout(definition.id);
      const weapons = document.createElement("span");
      const primary = getWeaponDefinition(loadout.primaryWeaponId);
      const sidearm = getWeaponDefinition(loadout.sidearmWeaponId);
      weapons.textContent = `${primary?.name ?? "Primary"} + ${sidearm?.name ?? "Sidearm"}`;
      const tool = document.createElement("span");
      tool.textContent = loadout.defaultToolOptionIds
        .map((id) => loadout.toolOptions.find((option) => option.id === id)?.name ?? id)
        .join(" + ");
      button.append(title, weapons, tool);
      button.addEventListener("click", () => this.select(definition.id));
      this.optionsElement.append(button);
      this.buttons.set(definition.id, button);
    }
  }

  private select(id: SoldierClassId): void {
    this.selectedId = id;
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Keep selection live even when browser storage is unavailable.
    }
    this.updateSelection();
    this.onSelectionChange?.(this.selectedId, this.selectedToolOptionIds);
  }

  private updateSelection(): void {
    const definition = SOLDIER_CLASSES.find((item) => item.id === this.selectedId);
    if (!definition) return;
    for (const [id, button] of this.buttons) {
      button.setAttribute("aria-pressed", String(id === this.selectedId));
    }
    const loadout = getDefaultSoldierLoadout(this.selectedId);
    const alternatives = definition.alternativeWeaponCategories
      .map((category) => categoryNames[category] ?? category)
      .join(", ");
    const defaultTools = loadout.defaultToolOptionIds
      .map((id) => loadout.toolOptions.find((option) => option.id === id))
      .filter((option) => option !== undefined);
    const availableTools = loadout.toolOptions.map((option) => option.name).join(", ");
    if (this.details) {
      this.details.name.textContent = definition.name.toUpperCase();
      this.details.mark.textContent = definition.name.slice(0, 1).toUpperCase();
      this.details.preview.dataset.classId = definition.id;
      this.details.role.textContent = definition.role;
      this.details.style.textContent = definition.intent;
      this.details.choices.replaceChildren();
      const choices = [
        "PRIMARY · " + (getWeaponDefinition(loadout.primaryWeaponId)?.name ?? "UNASSIGNED"),
        "SIDEARM · " + (getWeaponDefinition(loadout.sidearmWeaponId)?.name ?? "UNASSIGNED"),
        ...loadout.toolOptions.map((option) =>
          (loadout.defaultToolOptionIds.includes(option.id) ? "EQUIPPED · " : "AVAILABLE · ") + option.name,
        ),
      ];
      for (const label of choices) {
        const chip = document.createElement("span");
        chip.textContent = label;
        this.details.choices.append(chip);
      }
    }
    this.noteElement.textContent =
      `${definition.role} Default weapons: ${getWeaponDefinition(loadout.primaryWeaponId)?.name} + SIDEKICK. Equipped tools: ${defaultTools.map((option) => option.name).join(", ")}. Available tools: ${availableTools}. Equipment slots: ${loadout.maxEquippedToolOptions}. Weapon categories are preferences, not restrictions. Preferred: ${definition.primaryWeaponCategories.map((category) => categoryNames[category] ?? category).join(", ")}. Alternatives: ${alternatives || "none"}.`;
  }
}
