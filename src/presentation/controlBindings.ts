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
  input: string;
  detail?: string;
};

export type ControlGroup = {
  id: ControlGroupId;
  title: string;
  entries: readonly ControlEntry[];
};

/** Canonical player-facing bindings. Gameplay input routing imports these same codes. */
export const CONTROL_GROUPS: readonly ControlGroup[] = [
  {
    id: "movement",
    title: "Movement",
    entries: [
      { action: "Move", input: "W A S D" },
      { action: "Look", input: "Mouse movement" },
      { action: "Sprint", input: "Shift" },
      { action: "Crouch", input: "Ctrl" },
      { action: "Jump", input: "Space" },
    ],
  },
  {
    id: "combat",
    title: "Combat",
    entries: [
      { action: "Fire / use", input: "Left mouse" },
      { action: "Aim / secondary", input: "Right mouse", detail: "Context-sensitive for class equipment and explosives." },
      { action: "Melee punch", input: "V" },
      { action: "Throw hand grenade", input: "G" },
    ],
  },
  {
    id: "weapons",
    title: "Weapons",
    entries: [
      { action: "Reload", input: "R" },
      { action: "Primary / sidearm / launcher", input: "1 / 2 / 3" },
      { action: "Cycle weapon", input: "Mouse wheel" },
      { action: "Scope zoom", input: "Mouse wheel", detail: "While aiming with the magnifying Bolt-Action Rifle scope." },
      { action: "Switch camera", input: "Middle mouse" },
    ],
  },
  {
    id: "interaction",
    title: "Interaction",
    entries: [
      { action: "Interact / pick up / repair", input: "Hold E", detail: "Also activates built-in class equipment; hold to revive a Medic teammate." },
      { action: "Class deployable", input: "Q", detail: "Equips or previews the current class deployable." },
      { action: "Inspect object", input: "Hold I" },
    ],
  },
  {
    id: "equipment",
    title: "Class equipment",
    entries: [
      { action: "Use equipped item", input: "Left mouse" },
      { action: "Aim / secondary action", input: "Right mouse" },
      { action: "Built-in equipment", input: "Hold E", detail: "Behavior depends on the selected class and equipped tool." },
    ],
  },
  {
    id: "interface",
    title: "Interface",
    entries: [
      { action: "Training Range panel", input: "Tab", detail: "Training Range only; currently opens the loadout and host controls panel." },
      { action: "Deploy / Settings", input: "Esc" },
      { action: "Start / cancel benchmark", input: "B" },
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
      key.textContent = entry.input;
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
