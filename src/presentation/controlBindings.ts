export const CONTROL_CODES = {
  moveForward: "KeyW",
  moveBackward: "KeyS",
  moveRight: "KeyD",
  moveLeft: "KeyA",
  sprintLeft: "ShiftLeft",
  sprintRight: "ShiftRight",
  crouchLeft: "ControlLeft",
  crouchRight: "ControlRight",
  jump: "Space",
  reload: "KeyR",
  weaponPrimary: "Digit1",
  weaponSecondary: "Digit2",
  weaponLauncher: "Digit3",
  interact: "KeyE",
  deployable: "KeyQ",
  grenade: "KeyG",
  melee: "KeyV",
  inspect: "KeyI",
  trainingMenu: "Tab",
  benchmark: "KeyB",
  deployMenu: "Escape",
} as const;

export const CONTROL_MOUSE_BUTTONS = {
  fire: 0,
  aim: 2,
  switchCamera: 1,
} as const;

export type ControlGroupId = "movement" | "combat" | "weapons" | "interaction" | "equipment" | "interface";

export type ControlEntry = {
  action: string;
  input?: string;
  detail?: string;
  codes?: readonly string[];
  mouseButton?: number;
};

export type ControlGroup = {
  id: ControlGroupId;
  title: string;
  entries: readonly ControlEntry[];
};

function formatControlCode(code: string): string {
  if (code === "Space") return "Space";
  if (code === "Tab") return "Tab";
  if (code === "Escape") return "Esc";
  if (code.startsWith("Shift")) return "Shift";
  if (code.startsWith("Control")) return "Ctrl";
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Key")) return code.slice(3);
  return code;
}

/** Canonical player-facing bindings. Gameplay input routing imports these same codes. */
export const CONTROL_GROUPS: readonly ControlGroup[] = [
  {
    id: "movement",
    title: "Movement",
    entries: [
      { action: "Move", codes: [CONTROL_CODES.moveForward, CONTROL_CODES.moveLeft, CONTROL_CODES.moveBackward, CONTROL_CODES.moveRight] },
      { action: "Look", input: "Mouse movement" },
      { action: "Sprint", codes: [CONTROL_CODES.sprintLeft, CONTROL_CODES.sprintRight] },
      { action: "Crouch", codes: [CONTROL_CODES.crouchLeft, CONTROL_CODES.crouchRight] },
      { action: "Jump", codes: [CONTROL_CODES.jump] },
    ],
  },
  {
    id: "combat",
    title: "Combat",
    entries: [
      { action: "Fire / use", mouseButton: CONTROL_MOUSE_BUTTONS.fire },
      { action: "Aim / secondary", mouseButton: CONTROL_MOUSE_BUTTONS.aim, detail: "Context-sensitive for class equipment and explosives." },
      { action: "Melee punch", codes: [CONTROL_CODES.melee] },
      { action: "Throw hand grenade", codes: [CONTROL_CODES.grenade] },
    ],
  },
  {
    id: "weapons",
    title: "Weapons",
    entries: [
      { action: "Reload", codes: [CONTROL_CODES.reload] },
      { action: "Primary / sidearm / launcher", codes: [CONTROL_CODES.weaponPrimary, CONTROL_CODES.weaponSecondary, CONTROL_CODES.weaponLauncher] },
      { action: "Cycle weapon", input: "Mouse wheel" },
      { action: "Scope zoom", input: "Mouse wheel", detail: "While aiming with the magnifying Bolt-Action Rifle scope." },
      { action: "Switch camera", mouseButton: CONTROL_MOUSE_BUTTONS.switchCamera },
    ],
  },
  {
    id: "interaction",
    title: "Interaction",
    entries: [
      { action: "Interact / pick up / repair", codes: [CONTROL_CODES.interact], detail: "Also activates built-in class equipment; hold to revive a Medic teammate." },
      { action: "Class deployable", codes: [CONTROL_CODES.deployable], detail: "Equips or previews the current class deployable." },
      { action: "Inspect object", codes: [CONTROL_CODES.inspect] },
    ],
  },
  {
    id: "equipment",
    title: "Class equipment",
    entries: [
      { action: "Use equipped item", mouseButton: CONTROL_MOUSE_BUTTONS.fire },
      { action: "Aim / secondary action", mouseButton: CONTROL_MOUSE_BUTTONS.aim },
      { action: "Built-in equipment", codes: [CONTROL_CODES.interact], detail: "Behavior depends on the selected class and equipped tool." },
    ],
  },
  {
    id: "interface",
    title: "Interface",
    entries: [
      { action: "Training Range panel", codes: [CONTROL_CODES.trainingMenu], detail: "Training Range only; currently opens the loadout and host controls panel." },
      { action: "Deploy / Settings", codes: [CONTROL_CODES.deployMenu] },
      { action: "Start / cancel benchmark", codes: [CONTROL_CODES.benchmark] },
    ],
  },
] as const;

export function renderControlsLegend(host: HTMLElement): void {
  const fragment = document.createDocumentFragment();
  for (const group of CONTROL_GROUPS) {
    const section = document.createElement("section");
    section.className = "controls-group";
    const heading = document.createElement("h3");
    heading.textContent = group.title;
    const list = document.createElement("dl");
    list.className = "controls-list";
    for (const entry of group.entries) {
      const row = document.createElement("div");
      row.className = "controls-row";
      const action = document.createElement("dt");
      action.textContent = entry.action;
      const value = document.createElement("dd");
      const key = document.createElement("kbd");
      key.textContent = entry.mouseButton !== undefined
        ? ["Left mouse", "Middle mouse", "Right mouse"][entry.mouseButton]
        : entry.codes?.map(formatControlCode).filter((value, index, values) => values.indexOf(value) === index).join(" / ") ?? entry.input ?? "";
      value.append(key);
      if (entry.detail) {
        const detail = document.createElement("small");
        detail.textContent = entry.detail;
        value.append(detail);
      }
      row.append(action, value);
      list.append(row);
    }
    section.append(heading, list);
    fragment.append(section);
  }
  host.replaceChildren(fragment);
}
