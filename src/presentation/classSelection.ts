import { getLauncher, getPrimaryWeapon, LAUNCHER_CATALOGUE, PRIMARY_WEAPONS, type LauncherId, type PrimaryWeaponId } from "../../shared/weapons.js";
import { getDefaultSoldierLoadout } from "../../shared/soldierLoadouts.js";
import { SOLDIER_CLASSES, type SoldierClassId } from "../../shared/soldierClasses.js";
import type { SessionLoadout } from "../../shared/session.js";
import { getSoldierArmorProfile, HELMET_REDUCTION } from "../../shared/soldierProtection.js";
import { readLoadoutPreference, writeLoadoutPreference } from "./loadoutPreferences";
import { defaultRifleOptic, isOpticRifle, isRifleOptic, OPTIC_RIFLES, readRifleOptic, writeRifleOptic, type OpticRifle, type RifleOptic } from "./rifleOptics";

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

const CLASS_PROFILE_NOTES: Record<SoldierClassId, { strengths: string; tradeoffs: string }> = {
  assault: {
    strengths: "Flexible short-to-medium-range combat with dependable general-purpose weapon choices.",
    tradeoffs: "Less specialized team utility than support-focused roles.",
  },
  medic: {
    strengths: "Squad sustain and teammate recovery, supported by mobile close-range weapon preferences.",
    tradeoffs: "The close-range focus gives up some reach compared with precision-oriented roles.",
  },
  support: {
    strengths: "Sustained fire and lane suppression with light-machine-gun access.",
    tradeoffs: "Sustained-fire weapons trade some handling and reload convenience for control.",
  },
  engineer: {
    strengths: "Repairs, vehicle interaction and anti-vehicle responsibilities.",
    tradeoffs: "A specialist utility role with weapon preferences centered on close engagements.",
  },
  recon: {
    strengths: "Observation, target information and precision engagement.",
    tradeoffs: "Positioning-dependent; most effective when using sightlines rather than leading every push.",
  },
};

/** Pre-match role picker; the selected card expands with its full supported class/loadout details. */
export class SoldierClassSelection {
  private selectedId = readSavedClass();
  private readonly buttons = new Map<SoldierClassId, HTMLButtonElement>();
  private readonly toolChoices = new Map<SoldierClassId, string>();
  private readonly builtInChoices = new Map<SoldierClassId, string>();
  private readonly primaryChoices = new Map<SoldierClassId, PrimaryWeaponId>();
  private readonly launcherChoices = new Map<SoldierClassId, LauncherId>();
  private readonly opticChoices = new Map<OpticRifle, RifleOptic>();
  private confirmedLoadout?: SessionLoadout;

  constructor(
    private readonly optionsElement: HTMLElement,
    private readonly previewTemplate: HTMLTemplateElement,
    private readonly onSelectionChange?: (classId: SoldierClassId, toolOptionIds: readonly string[], primaryWeaponId: PrimaryWeaponId, launcherId: LauncherId) => void,
    private readonly onOpticChange?: (rifle: OpticRifle, optic: RifleOptic) => void,
  ) {
    try {
      const storage = window.localStorage;
      for (const { id } of SOLDIER_CLASSES) {
        const saved = readLoadoutPreference(storage, id);
        if (saved) this.applyEquipmentChoices(saved);
      }
      for (const id of OPTIC_RIFLES) this.opticChoices.set(id, readRifleOptic(storage, id));
    } catch (error) {
      console.warn("Could not load Deploy equipment preferences", error);
    }
    this.render();
    this.updateSelection();
  }

  get selectedClassId(): SoldierClassId {
    return this.selectedId;
  }

  rifleOptic(id: OpticRifle): RifleOptic {
    return this.opticChoices.get(id) ?? defaultRifleOptic(id);
  }

  get activeClassId(): SoldierClassId {
    return this.confirmedLoadout?.classId ?? this.selectedId;
  }

  get activeToolOptionIds(): readonly string[] {
    return this.confirmedLoadout?.toolOptionIds ?? this.selectedToolOptionIds;
  }

  get activeLoadout() {
    const defaults = getDefaultSoldierLoadout(this.activeClassId);
    return {
      ...defaults,
      primaryWeaponId: this.confirmedLoadout?.primaryWeaponId ?? this.primaryFor(this.activeClassId),
      launcherId: this.confirmedLoadout?.launcherId ?? this.launcherFor(this.activeClassId),
    };
  }

  setActiveLoadout(loadout: SessionLoadout | undefined): boolean {
    if (this.confirmedLoadout?.classId === loadout?.classId &&
      this.confirmedLoadout?.primaryWeaponId === loadout?.primaryWeaponId &&
      this.confirmedLoadout?.launcherId === loadout?.launcherId &&
      (!loadout || (this.confirmedLoadout?.toolOptionIds.length === loadout.toolOptionIds.length &&
        loadout.toolOptionIds.every((id) => this.confirmedLoadout?.toolOptionIds.includes(id))))) return false;
    const previous = this.activeLoadout, previousTools = this.activeToolOptionIds;
    this.confirmedLoadout = loadout ? { ...loadout, toolOptionIds: [...loadout.toolOptionIds] } : undefined;
    this.updateSelection();
    return previous.classId !== this.activeClassId || previous.primaryWeaponId !== this.activeLoadout.primaryWeaponId ||
      previous.launcherId !== this.activeLoadout.launcherId || previousTools.length !== this.activeToolOptionIds.length ||
      previousTools.some((id) => !this.activeToolOptionIds.includes(id));
  }

  get selectedLoadout() {
    return { ...getDefaultSoldierLoadout(this.selectedId), primaryWeaponId: this.primaryFor(this.selectedId), launcherId: this.launcherFor(this.selectedId) };
  }

  restoreSelection(loadout: SessionLoadout): void {
    this.selectedId = loadout.classId;
    this.applyEquipmentChoices(loadout);
    this.updateSelection();
  }

  private applyEquipmentChoices(loadout: SessionLoadout): void {
    const definition = getDefaultSoldierLoadout(loadout.classId);
    this.builtInChoices.delete(loadout.classId);
    this.toolChoices.delete(loadout.classId);
    this.primaryChoices.delete(loadout.classId);
    this.launcherChoices.delete(loadout.classId);
    for (const id of loadout.toolOptionIds) {
      if (definition.builtInToolOptionIds.some((item) => item === id)) this.builtInChoices.set(loadout.classId, id);
      else this.toolChoices.set(loadout.classId, id);
    }
    if (loadout.primaryWeaponId) this.primaryChoices.set(loadout.classId, loadout.primaryWeaponId);
    if (loadout.launcherId) this.launcherChoices.set(loadout.classId, loadout.launcherId);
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

  private primaryFor(id: SoldierClassId): PrimaryWeaponId {
    return this.primaryChoices.get(id) ?? getDefaultSoldierLoadout(id).primaryWeaponId;
  }

  private launcherFor(id: SoldierClassId): LauncherId {
    return this.launcherChoices.get(id) ?? getDefaultSoldierLoadout(id).launcherId;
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
      const roleSummary = document.createElement("span");
      roleSummary.className = "class-option-role-summary";
      roleSummary.textContent = definition.role;
      const strengthSummary = document.createElement("span");
      strengthSummary.className = "class-option-profile-summary";
      strengthSummary.textContent = `STRENGTH · ${CLASS_PROFILE_NOTES[definition.id].strengths}`;
      const tradeoffSummary = document.createElement("span");
      tradeoffSummary.className = "class-option-profile-summary";
      tradeoffSummary.textContent = `TRADE-OFF · ${CLASS_PROFILE_NOTES[definition.id].tradeoffs}`;
      const thumbnailArt = document.createElement("span");
      thumbnailArt.className = "class-preview class-preview--thumbnail";
      thumbnailArt.dataset.classId = definition.id;
      thumbnailArt.setAttribute("aria-hidden", "true");
      const thumbnailSvg = this.previewTemplate.content.querySelector("svg")?.cloneNode(true);
      const thumbnailMark = document.createElement("span");
      thumbnailMark.className = "class-preview-mark";
      thumbnailMark.textContent = definition.name.slice(0, 1).toUpperCase();
      if (thumbnailSvg) thumbnailArt.append(thumbnailSvg, thumbnailMark);
      const loadout = getDefaultSoldierLoadout(definition.id);
      const weapons = document.createElement("span");
      weapons.className = "class-option-summary";
      weapons.dataset.weaponSummary = "";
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

      const facts = document.createElement("div");
      facts.className = "class-profile-facts";
      for (const [label, value] of [
        ["STRENGTHS", CLASS_PROFILE_NOTES[definition.id].strengths],
        ["WEAKNESSES / TRADE-OFFS", CLASS_PROFILE_NOTES[definition.id].tradeoffs],
      ] as const) {
        const fact = document.createElement("section");
        fact.className = "class-profile-fact";
        const heading = document.createElement("strong");
        heading.textContent = label;
        const description = document.createElement("p");
        description.textContent = value;
        fact.append(heading, description);
        facts.append(fact);
      }

      const choices = document.createElement("div");
      choices.className = "class-config";
      const weaponsGroup = document.createElement("section");
      weaponsGroup.className = "class-config-group";
      const weaponsHeading = document.createElement("h3");
      weaponsHeading.textContent = "Weapons and optics";
      const weaponChoices = document.createElement("div");
      weaponChoices.className = "class-choice-list";
      weaponsGroup.append(weaponsHeading, weaponChoices);

      const equipmentGroup = document.createElement("section");
      equipmentGroup.className = "class-config-group";
      const equipmentHeading = document.createElement("h3");
      equipmentHeading.textContent = "Class equipment";
      const equipmentChoices = document.createElement("div");
      equipmentChoices.className = "class-choice-list";
      equipmentGroup.append(equipmentHeading, equipmentChoices);

      const protectionGroup = document.createElement("section");
      protectionGroup.className = "class-config-group";
      const protectionHeading = document.createElement("h3");
      protectionHeading.textContent = "Protection";
      const protectionChoices = document.createElement("div");
      protectionChoices.className = "class-choice-list";
      protectionGroup.append(protectionHeading, protectionChoices);

      const primaryPicker = document.createElement("select");
      primaryPicker.dataset.primaryPicker = "";
      primaryPicker.setAttribute("aria-label", `${definition.name} primary weapon`);
      const recommended = [...definition.primaryWeaponCategories, ...definition.alternativeWeaponCategories];
      const optionOrder = (weapon: (typeof PRIMARY_WEAPONS)[number]) => {
        if (weapon.id === loadout.primaryWeaponId) return -1;
        const index = recommended.findIndex((category) => category === weapon.category);
        return index === -1 ? recommended.length : index;
      };
      for (const weapon of [...PRIMARY_WEAPONS].sort((a, b) => optionOrder(a) - optionOrder(b))) {
        primaryPicker.add(new Option(weapon.name, weapon.id));
      }
      primaryPicker.addEventListener("change", () => {
        const weapon = getPrimaryWeapon(primaryPicker.value);
        if (!weapon) throw new Error("Missing primary weapon choice");
        this.primaryChoices.set(definition.id, weapon.id);
        this.select(definition.id, true);
      });
      const opticPicker = document.createElement("select");
      opticPicker.dataset.opticPicker = "";
      opticPicker.setAttribute("aria-label", `${definition.name} primary scope`);
      opticPicker.add(new Option("SCOPE · ARC OPTIC", "arc-optic"));
      opticPicker.add(new Option("SCOPE · FACTORY SIGHT", "factory"));
      opticPicker.add(new Option("SCOPE · LONG RANGE 6–14×", "long-range"));
      opticPicker.addEventListener("change", () => {
        const rifle = this.primaryFor(definition.id);
        const optic = opticPicker.value;
        if (!isOpticRifle(rifle) || !isRifleOptic(optic, rifle)) throw new Error("Invalid rifle optic choice");
        this.opticChoices.set(rifle, optic);
        try {
          writeRifleOptic(window.localStorage, rifle, optic);
        } catch (error) {
          console.warn("Could not save rifle optic preference", error);
        }
        this.updateSelection();
        this.onOpticChange?.(rifle, optic);
      });
      const launcherPicker = document.createElement("select");
      launcherPicker.dataset.launcherPicker = "";
      launcherPicker.setAttribute("aria-label", `${definition.name} launcher`);
      for (const launcher of LAUNCHER_CATALOGUE) launcherPicker.add(new Option(launcher.name, launcher.id));
      launcherPicker.addEventListener("change", () => {
        const launcher = getLauncher(launcherPicker.value);
        if (!launcher) throw new Error("Missing launcher choice");
        this.launcherChoices.set(definition.id, launcher.id);
        this.select(definition.id, true);
      });
      const primaryStats = document.createElement("span");
      primaryStats.dataset.primaryStats = "";
      const launcherStats = document.createElement("span");
      launcherStats.dataset.launcherStats = "";
      const protection = document.createElement("span");
      const armor = getSoldierArmorProfile(definition.id);
      protection.textContent = `${armor.tier.toUpperCase()} ARMOR · ${armor.torsoReduction * 100}% TORSO · HELMET ${HELMET_REDUCTION.min * 100}–${HELMET_REDUCTION.max * 100}% ON FIRST HEAD HIT`;
      weaponChoices.append(primaryPicker, opticPicker, primaryStats, launcherPicker, launcherStats);
      protectionChoices.append(protection);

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
            this.select(definition.id, true);
          });
          equipmentChoices.append(choice);
          continue;
        }
        const chip = document.createElement("span");
        const status = builtIn ? "BUILT-IN · HOLD E" : loadout.defaultToolOptionIds.includes(option.id)
          ? "EQUIPPED"
          : loadout.availableToolOptionIds.includes(option.id) ? "AVAILABLE" : "LOCKED";
        const capabilities = option.capabilities.length ? ` · ${option.capabilities.join("; ")}` : "";
        chip.textContent = `${builtIn ? status : `${status} · Q`} · ${option.name} — ${option.summary}${capabilities}`;
        equipmentChoices.append(chip);
      }
      choices.append(weaponsGroup, equipmentGroup, protectionGroup);

      const categories = document.createElement("p");
      categories.className = "class-option-categories";
      const preferred = definition.primaryWeaponCategories.map(categoryLabel).join(", ");
      const alternatives = definition.alternativeWeaponCategories.map(categoryLabel).join(", ") || "none";
      categories.textContent = `PREFERRED · ${preferred}  /  ALTERNATIVES · ${alternatives}  /  DEPLOYABLE SLOTS · ${loadout.maxEquippedToolOptions}`;
      copy.append(name, role, style, facts, choices, categories);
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

      button.append(thumbnailArt, title, roleSummary, strengthSummary, tradeoffSummary, weapons, tools);
      button.addEventListener("click", () => this.select(definition.id));
      card.append(button, details);
      this.optionsElement.append(card);
      this.buttons.set(definition.id, button);
    }
  }

  private select(id: SoldierClassId, equipmentChanged = false): void {
    this.selectedId = id;
    const toolOptionIds = this.selectedToolOptionIds;
    const primaryWeaponId = this.primaryFor(id);
    const launcherId = this.launcherFor(id);
    try {
      const storage = window.localStorage;
      if (equipmentChanged) writeLoadoutPreference(storage, { classId: id, toolOptionIds: [...toolOptionIds], primaryWeaponId, launcherId });
      storage.setItem(STORAGE_KEY, id);
    } catch (error) {
      console.warn("Could not save Deploy preferences", error);
    }
    this.updateSelection();
    this.onSelectionChange?.(id, toolOptionIds, primaryWeaponId, launcherId);
  }

  private updateSelection(): void {
    const definition = SOLDIER_CLASSES.find((item) => item.id === this.selectedId);
    if (!definition) return;
    // Reorder only the other cards so the selected class keeps keyboard focus.
    let next: Element | null = null;
    for (const [id, button] of [...this.buttons].reverse()) {
      if (id === this.selectedId) continue;
      const card = button.parentElement!;
      if (card.nextElementSibling !== next) this.optionsElement.insertBefore(card, next);
      next = card;
    }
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
      const primary = getPrimaryWeapon(this.primaryFor(id));
      const launcher = getLauncher(this.launcherFor(id));
      if (!primary || !launcher) throw new Error("Missing selected loadout definitions");
      button.querySelector<HTMLElement>("[data-weapon-summary]")!.textContent = `${primary.name} + SIDEKICK`;
      if (card) {
        card.querySelector<HTMLSelectElement>("[data-primary-picker]")!.value = primary.id;
        const optics = card.querySelector<HTMLSelectElement>("[data-optic-picker]")!;
        optics.hidden = !isOpticRifle(primary.id);
        if (isOpticRifle(primary.id)) {
          const boltAction = primary.id === "bolt-action-rifle";
          optics.options[1].textContent = boltAction ? "SCOPE · FACTORY 2–6×" : "SCOPE · FACTORY SIGHT";
          optics.options[2].hidden = optics.options[2].disabled = !boltAction;
          optics.value = this.rifleOptic(primary.id);
        }
        card.querySelector<HTMLSelectElement>("[data-launcher-picker]")!.value = launcher.id;
        card.querySelector<HTMLElement>("[data-primary-stats]")!.textContent =
          `${primary.damage} DMG · ${primary.fireRate} RPS · ${primary.magazineSize}+${primary.reserve} · ${primary.reloadTime}s RELOAD · ${primary.effectiveRange}m RANGE`;
        card.querySelector<HTMLElement>("[data-launcher-stats]")!.textContent =
          `${launcher.magazineSize}+${launcher.reserve} · ${launcher.reloadTime}s RELOAD · ${launcher.projectileSpeed}m/s`;
      }
      const status = card?.querySelector<HTMLElement>("[data-loadout-status]");
      if (status) {
        const queued = selected && this.confirmedLoadout !== undefined && (id !== this.activeClassId ||
          primary.id !== this.activeLoadout.primaryWeaponId || launcher.id !== this.activeLoadout.launcherId ||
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
      const preview = card?.querySelector<HTMLElement>(".class-option-details .class-preview");
      if (preview) preview.dataset.classId = id;
      const mark = preview?.querySelector<HTMLElement>(".class-preview-mark");
      if (mark) mark.textContent = optionDefinition?.name.slice(0, 1).toUpperCase() ?? "";
    }
  }
}
