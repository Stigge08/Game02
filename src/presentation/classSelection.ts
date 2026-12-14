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

function categoryLabel(category: string): string {
  return categoryNames[category] ?? category;
}

/** Pre-match role picker; the selected card expands with its full supported class/loadout details. */
export class SoldierClassSelection {
  private selectedId = readSavedClass();
  private readonly buttons = new Map<SoldierClassId, HTMLButtonElement>();
  private readonly toolChoices = new Map<SoldierClassId, string>();
  private readonly builtInChoices = new Map<SoldierClassId, string>();
  private confirmedLoadout?: { classId: SoldierClassId; toolOptionIds: readonly string[] };

  constructor(
    private readonly optionsElement: HTMLElement,
    private readonly previewTemplate: HTMLTemplateElement,
    private readonly onSelectionChange?: (classId: SoldierClassId, toolOptionIds: readonly string[]) => void,
  ) {
    this.render();
    this.updateSelection();
  }

  get selectedClassId(): SoldierClassId {
    return this.selectedId;
  }

  get activeClassId(): SoldierClassId {
    return this.confirmedLoadout?.classId ?? this.selectedId;
  }

  get activeToolOptionIds(): readonly string[] {
    return this.confirmedLoadout?.toolOptionIds ?? this.selectedToolOptionIds;
  }

  get activeLoadout() {
    return getDefaultSoldierLoadout(this.activeClassId);
  }

  setActiveLoadout(loadout: { classId: SoldierClassId; toolOptionIds: readonly string[] } | undefined): boolean {
    if (this.confirmedLoadout?.classId === loadout?.classId &&
      (!loadout || (this.confirmedLoadout?.toolOptionIds.length === loadout.toolOptionIds.length &&
        loadout.toolOptionIds.every((id) => this.confirmedLoadout?.toolOptionIds.includes(id))))) return false;
    const previousClass = this.activeClassId, previousTools = this.activeToolOptionIds;
    this.confirmedLoadout = loadout ? { classId: loadout.classId, toolOptionIds: [...loadout.toolOptionIds] } : undefined;
    this.updateSelection();
    return previousClass !== this.activeClassId || previousTools.length !== this.activeToolOptionIds.length ||
      previousTools.some((id) => !this.activeToolOptionIds.includes(id));
  }

  get selectedLoadout() {
    return getDefaultSoldierLoadout(this.selectedId);
  }

  restoreSelection(loadout: { classId: SoldierClassId; toolOptionIds: readonly string[] }): void {
    this.selectedId = loadout.classId;
    const definition = getDefaultSoldierLoadout(loadout.classId);
    for (const id of loadout.toolOptionIds) {
      if (definition.builtInToolOptionIds.some((item) => item === id)) this.builtInChoices.set(loadout.classId, id);
      else this.toolChoices.set(loadout.classId, id);
    }
    this.updateSelection();
  }

  get selectedToolOptionIds(): readonly string[] {
    return this.toolOptionIdsFor(this.selectedId);
  }

  private toolOptionIdsFor(id: SoldierClassId): readonly string[] {
    const loadout = getDefaultSoldierLoadout(id);
    const choice = this.toolChoices.get(id);
    const builtIn = this.builtInChoices.get(id) ?? loadout.builtInToolOptionIds[0];
    const deployables = choice === undefined
      ? loadout.defaultToolOptionIds.filter((tool) => !loadout.builtInToolOptionIds.some((item) => item === tool))
      : [choice];
    return builtIn ? [...deployables, builtIn] : deployables;
  }

  private render(): void {
    this.optionsElement.replaceChildren();
    for (const definition of SOLDIER_CLASSES) {
      const card = document.createElement("article");
      card.className = "class-option";
      card.dataset.classId = definition.id;
      card.dataset.selected = "false";

      const button = document.createElement("button");
      button.type = "button";
      button.className = "class-option-toggle";
      button.dataset.classId = definition.id;
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", `class-details-${definition.id}`);

      const title = document.createElement("strong");
      title.textContent = definition.name.toUpperCase();
      const loadout = getDefaultSoldierLoadout(definition.id);
      const primary = getWeaponDefinition(loadout.primaryWeaponId);
      const sidearm = getWeaponDefinition(loadout.sidearmWeaponId);
      const weapons = document.createElement("span");
      weapons.className = "class-option-summary";
      weapons.textContent = `${primary?.name ?? "Primary"} + ${sidearm?.name ?? "Sidearm"}`;
      const tools = document.createElement("span");
      tools.className = "class-option-summary";
      tools.dataset.toolSummary = definition.id;
      tools.textContent = loadout.defaultToolOptionIds
        .map((id) => loadout.toolOptions.find((option) => option.id === id)?.name ?? id)
        .join(" + ");

      const details = document.createElement("div");
      details.className = "class-option-details";
      details.id = `class-details-${definition.id}`;
      details.hidden = true;
      details.append(this.previewTemplate.content.cloneNode(true));

      const copy = document.createElement("div");
      copy.className = "class-option-copy";
      const name = document.createElement("h2");
      name.className = "class-option-name";
      name.textContent = definition.name.toUpperCase();
      const role = document.createElement("p");
      role.className = "class-option-role";
      role.textContent = definition.role;
      const style = document.createElement("p");
      style.className = "class-option-style";
      style.textContent = definition.intent;

      const choices = document.createElement("div");
      choices.className = "class-choice-list";
      const choiceLabels = [
        `PRIMARY · ${primary?.name ?? "UNASSIGNED"}`,
        `SIDEARM · ${sidearm?.name ?? "UNASSIGNED"}`,
      ];
      for (const label of choiceLabels) {
        const chip = document.createElement("span");
        chip.textContent = label;
        choices.append(chip);
      }
      for (const option of loadout.toolOptions) {
        const builtIn = loadout.builtInToolOptionIds.some((id) => id === option.id);
        const choicesInGroup = builtIn ? loadout.builtInToolOptionIds.length
          : loadout.availableToolOptionIds.filter((id) => !loadout.builtInToolOptionIds.some((item) => item === id)).length;
        if (choicesInGroup > 1 && loadout.availableToolOptionIds.includes(option.id)) {
          const choice = document.createElement("button");
          choice.type = "button";
          choice.className = "class-tool-choice";
          choice.dataset.toolOptionId = option.id;
          choice.textContent = `${builtIn ? "HOLD E" : "Q"} · ${option.name} — ${option.summary}`;
          choice.addEventListener("click", () => {
            (builtIn ? this.builtInChoices : this.toolChoices).set(definition.id, option.id);
            this.select(definition.id);
          });
          choices.append(choice);
          continue;
        }
        const chip = document.createElement("span");
        const status = builtIn ? "BUILT-IN · HOLD E" : loadout.defaultToolOptionIds.includes(option.id)
          ? "EQUIPPED"
          : loadout.availableToolOptionIds.includes(option.id) ? "AVAILABLE" : "LOCKED";
        const capabilities = option.capabilities.length ? ` · ${option.capabilities.join("; ")}` : "";
        chip.textContent = `${builtIn ? status : `${status} · Q`} · ${option.name} — ${option.summary}${capabilities}`;
        choices.append(chip);
      }

      const categories = document.createElement("p");
      categories.className = "class-option-categories";
      const preferred = definition.primaryWeaponCategories.map(categoryLabel).join(", ");
      const alternatives = definition.alternativeWeaponCategories.map(categoryLabel).join(", ") || "none";
      categories.textContent = `PREFERRED · ${preferred}  /  ALTERNATIVES · ${alternatives}  /  DEPLOYABLE SLOTS · ${loadout.maxEquippedToolOptions}`;
      copy.append(name, role, style, choices, categories);
      const status = document.createElement("p");
      status.className = "class-option-categories";
      status.dataset.loadoutStatus = "";
      status.setAttribute("role", "status");
      copy.append(status);
      if (definition.id === "engineer") {
        const repair = document.createElement("p");
        repair.className = "class-option-categories";
        repair.textContent = "BUILT-IN REPAIR · HOLD E ON DAMAGED COVER OR A FRIENDLY SENTRY";
        copy.append(repair);
      }
      details.append(copy);

      button.append(title, weapons, tools);
      button.addEventListener("click", () => this.select(definition.id));
      card.append(button, details);
      this.optionsElement.append(card);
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
      const optionDefinition = SOLDIER_CLASSES.find((item) => item.id === id);
      const selected = id === this.selectedId;
      button.setAttribute("aria-pressed", String(selected));
      button.setAttribute("aria-expanded", String(selected));
      const summary = button.querySelector<HTMLElement>("[data-tool-summary]");
      const selectedTools = this.toolOptionIdsFor(id);
      if (summary) {
        const { toolOptions } = getDefaultSoldierLoadout(id);
        summary.textContent = selectedTools.map((tool) => toolOptions.find((option) => option.id === tool)?.name ?? tool).join(" + ");
      }
      const card = button.closest<HTMLElement>(".class-option");
      if (card) card.dataset.selected = String(selected);
      const status = card?.querySelector<HTMLElement>("[data-loadout-status]");
      if (status) {
        const queued = selected && this.confirmedLoadout !== undefined && (id !== this.activeClassId ||
          selectedTools.length !== this.activeToolOptionIds.length ||
          selectedTools.some((tool) => !this.activeToolOptionIds.includes(tool)));
        status.hidden = !queued;
        status.textContent = queued ? `NEXT RESPAWN / ACTIVE CLASS: ${this.activeClassId.toUpperCase()}` : "";
      }
      const details = card?.querySelector<HTMLElement>(".class-option-details");
      if (details) details.hidden = !selected;
      card?.querySelectorAll<HTMLButtonElement>(".class-tool-choice").forEach((choice) => {
        choice.setAttribute("aria-pressed", String(selectedTools.some((tool) => tool === choice.dataset.toolOptionId)));
      });
      const preview = button.querySelector<HTMLElement>(".class-preview");
      if (preview) preview.dataset.classId = id;
      const mark = button.querySelector<HTMLElement>(".class-preview-mark");
      if (mark) mark.textContent = optionDefinition?.name.slice(0, 1).toUpperCase() ?? "";
    }
  }
}
