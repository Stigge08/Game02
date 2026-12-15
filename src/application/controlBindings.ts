/** Input codes shared by gameplay routing and player-facing controls references. */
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
  confirmRespawn: "Enter",
  confirmRespawnNumpad: "NumpadEnter",
  reload: "KeyR",
  weaponPrimary: "Digit1",
  weaponSecondary: "Digit2",
  weaponLauncher: "Digit3",
  interact: "KeyE",
  deployable: "KeyQ",
  grenade: "KeyG",
  melee: "KeyV",
  inspect: "KeyI",
  trainingMenu: "KeyT",
  scoreboard: "Tab",
  benchmark: "KeyB",
  deployMenu: "Escape",
} as const;

export const CONTROL_MOUSE_ACTIONS = {
  mouseMoveEvent: "mousemove",
  wheelEvent: "wheel",
  wheelLabel: "Mouse wheel",
  lookLabel: "Mouse movement",
} as const;

export const CONTROL_MOUSE_BUTTONS = {
  fire: 0,
  aim: 2,
  switchCamera: 1,
} as const;
