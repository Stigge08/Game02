import * as THREE from "three";
import "./style.css";
import {
  canOccupy,
  moveHorizontally,
  resolveVerticalMovement,
  type BoxCollider,
} from "./game/collision";
import { PerformanceMonitor } from "./performanceMonitor";

const TUNING = {
  player: {
    walkSpeed: 5.2,
    sprintSpeed: 8.2,
    crouchSpeed: 2.8,
    acceleration: 13,
    jumpStrength: 7.3,
    gravity: 21,
    standingHeight: 1.72,
    crouchHeight: 1.08,
    radius: 0.34,
    mouseSensitivity: 0.0021,
    maxPitch: Math.PI * 0.48,
  },
  weapons: [
    {
      name: "ARC CARBINE",
      type: "FULL AUTO / ENERGY",
      magazineSize: 24,
      reserve: 72,
      fireRate: 8.5,
      reloadTime: 1.35,
      damage: 75,
    },
    {
      name: "SIDEKICK",
      type: "SEMI AUTO / KINETIC",
      magazineSize: 12,
      reserve: 60,
      fireRate: 4.2,
      reloadTime: 0.5,
      damage: 100,
    },
  ],
};

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

const game = getElement<HTMLElement>("#game");
const canvas = getElement<HTMLCanvasElement>("#game-canvas");
const playButton = getElement<HTMLButtonElement>("#play-button");
const pauseBanner = getElement<HTMLElement>("#pause-banner");
const hitMarker = getElement<HTMLElement>("#hit-marker");
const weaponName = getElement<HTMLElement>("#weapon-name");
const weaponType = getElement<HTMLElement>("#weapon-type");
const ammoCurrent = getElement<HTMLElement>("#ammo-current");
const ammoReserve = getElement<HTMLElement>("#ammo-reserve");
const reloadStatus = getElement<HTMLElement>("#reload-status");
const playerHealthDisplay = getElement<HTMLElement>("#player-health");
const playerHealthBar = getElement<HTMLElement>("#player-health-bar");
const toast = getElement<HTMLElement>("#toast");
const performanceReadout = getElement<HTMLElement>("#performance-readout");
const benchmarkStatus = getElement<HTMLElement>("#benchmark-status";
const performanceMonitor = new PerformanceMonitor(
  performanceReadout,
  benchmarkStatus,
);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9eafa2);
scene.fog = new THREE.Fog(0x9eafa2, 27, 62);

const camera = new THREE.PerspectiveCamera(76, 1, 0.1, 90);
camera.rotation.order = "YXZ";

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const sun = new THREE.DirectionalLight(0xfff0cc, 2.25);
sun.position.set(-7, 15, 8);
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xe4f6ed, 0x485a50, 1.7));

const gradientMap = new THREE.DataTexture(
  new Uint8Array([70, 77, 68, 255, 154, 164, 139, 255, 239, 230, 194, 255]),
  3,
  1,
);
gradientMap.magFilter = THREE.NearestFilter;
gradientMap.minFilter = THREE.NearestFilter;
gradientMap.colorSpace = THREE.SRGBColorSpace;
gradientMap.needsUpdate = true;

type TargetPart = THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
type TargetState = {
  root: THREE.Group;
  baseX: number;
  baseZ: number;
  motionAxis: "x" | "z";
  motionRange: number;
  motionSpeed: number;
  motionPhase: number;
  health: number;
  respawnTimer: number;
  flashTimer: number;
  fireCooldown: number;
  parts: TargetPart[];
};
type WeaponState = (typeof TUNING.weapons)[number] & {
  ammo: number;
  reserveAmmo: number;
  fireCooldown: number;
  reloadTimer: number;
};
type VectorTuple = [number, number, number];

const materials = new Map<string, THREE.MeshToonMaterial>();
const colliders: BoxCollider[] = [];
const shotBlockers: THREE.Object3D[] = [];
const targets: TargetState[] = [];
const tracers: {
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  timer: number;
}[] = [];
const raycaster = new THREE.Raycaster();
const centerScreen = new THREE.Vector2(0, 0);

const player = {
  position: new THREE.Vector3(0, 0, 11),
  velocity: new THREE.Vector3(),
  verticalVelocity: 0,
  yaw: 0,
  pitch: -0.025,
  grounded: true,
  isCrouching: false,
  health: 100,
  maxHealth: 100,
  dead: false,
  respawnTimer: 0,
  spawnPoint: new THREE.Vector3(0, 0, 11),
};

const keys = new Set();
const weaponStates: WeaponState[] = TUNING.weapons.map((weapon) => ({
  ...weapon,
  ammo: weapon.magazineSize,
  reserveAmmo: weapon.reserve,
  fireCooldown: 0,
  reloadTimer: 0,
}));

let activeWeaponIndex = 0;
let pointerLocked = false;
let aimHeld = false;
let fireHeld = false;
let flashWeaponIndex = 0;
let recoil = 0;
let flashTimer = 0;
let hitMarkerTimer = 0;
let toastTimer = 0;
let targetMotionTime = 0;
let playerDamageFlashTimer = 0;

function toonMaterial(
  color: THREE.ColorRepresentation,
  extra: THREE.MeshToonMaterialParameters = {},
) {
  const key = `${color}:${JSON.stringify(extra)}`;
  if (!materials.has(key)) {
    materials.set(
      key,
      new THREE.MeshToonMaterial({
        color,
        gradientMap,
        ...extra,
      }),
    );
  }
  const material = materials.get(key);
  if (!material) throw new Error(`Failed to create material for ${color}`);
  return material;
}

function addOutline(
  mesh: THREE.Mesh,
  color: THREE.ColorRepresentation = 0x25312e,
  threshold = 26,
) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const outline = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }),
  );
  mesh.add(outline);
}

function createBox(
  position: VectorTuple,
  size: VectorTuple,
  color: THREE.ColorRepresentation,
  {
    collidable = true,
    blocksShots = collidable,
    outline = true,
  }: { collidable?: boolean; blocksShots?: boolean; outline?: boolean } = {},
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    toonMaterial(color),
  );
  mesh.position.set(...position);
  scene.add(mesh);

  if (outline) addOutline(mesh);

  if (collidable) {
    colliders.push({
      minX: position[0] - size[0] / 2,
      maxX: position[0] + size[0] / 2,
      minY: position[1] - size[1] / 2,
      maxY: position[1] + size[1] / 2,
      minZ: position[2] - size[2] / 2,
      maxZ: position[2] + size[2] / 2,
    });
  }
  if (blocksShots) shotBlockers.push(mesh);
  return mesh;
}

function createCylinder(
  position: VectorTuple,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: THREE.ColorRepresentation,
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 8),
    toonMaterial(color),
  );
  mesh.position.set(...position);
  scene.add(mesh);
  addOutline(mesh);
  return mesh;
}

function buildArena() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38),
    toonMaterial(0x80977f),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  const trimMaterial = toonMaterial(0x4c6157);
  for (let i = -16; i <= 16; i += 4) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.015, 32),
      trimMaterial,
    );
    stripe.position.set(i, 0.005, -1);
    scene.add(stripe);
  }
  for (let i = -15; i <= 15; i += 4) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(32, 0.015, 0.045),
      trimMaterial,
    );
    stripe.position.set(0, 0.005, i);
    scene.add(stripe);
  }

  createBox([-18.5, 1.5, 0], [1, 3, 38], 0x62766a);
  createBox([18.5, 1.5, 0], [1, 3, 38], 0x62766a);
  createBox([0, 1.5, -18.5], [38, 3, 1], 0x62766a);
  createBox([0, 1.5, 18.5], [38, 3, 1], 0x62766a);

  createBox([-12, 1.3, -9], [6.5, 2.6, 8], 0xc2b59b);
  createBox([-12, 2.7, -9], [7, 0.22, 8.5], 0x39463d);
  createBox([-12, 0.25, -4.85], [4.1, 0.5, 0.08], 0x586253, {
    collidable: false,
    blocksShots: false,
  });
  createBox([12, 1.45, -11.2], [6, 2.9, 7.2], 0x9f907c);
  createBox([12, 3, -11.2], [6.5, 0.2, 7.7], 0x39463d);

  createBox([-7.8, 0.88, -3.4], [4.5, 1.76, 1.15], 0x79968c);
  createBox([7.4, 0.72, -6], [3.8, 1.44, 1.05], 0xd2c391);
  createBox([-3, 0.57, -10.5], [1.65, 1.14, 1.65], 0xb47c55);
  createBox([3.2, 1.08, -14], [2.4, 2.16, 1.4], 0xb47c55);
  createBox([0.3, 0.8, 1.8], [5.8, 1.6, 0.8], 0x7d9589);

  createBox([-2.4, 1.2, 7.2], [0.3, 2.4, 0.45], 0x586b61);
  createBox([2.4, 1.2, 7.2], [0.3, 2.4, 0.45], 0x586b61);
  createBox([0, 1.55, 7.2], [5.1, 0.35, 0.45], 0xcbbf96);

  for (const x of [-15, -9, 9, 15]) {
    createBox([x, 0.55, -1.6], [1.1, 1.1, 0.7], 0xd1bb83);
  }

  createTarget(-7.3, -13.1, 0xcf7955);
  createTarget(0, -15.7, 0xd6ac60);
  createTarget(7.5, -13.4, 0xcf7955);
  createTarget(0, 0, 0xcf7955);
}

function createTarget(x: number, z: number, color: THREE.ColorRepresentation) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const targetIndex = targets.length;
  const target: TargetState = {
    root,
    baseX: x,
    baseZ: z,
    motionAxis: targetIndex === 3 ? "z" : "x",
    motionRange: targetIndex === 3 ? 1.15 : 1.8,
    motionSpeed: 0.9 + (targetIndex % 3) * 0.16,
    motionPhase: targetIndex * 1.7,
    health: 100,
    respawnTimer: 0,
    flashTimer: 0,
    fireCooldown: 0,
    parts: [],
  };
  targets.push(target);

  const addTargetPart = (
    geometry: THREE.BufferGeometry,
    y: number,
    partColor: THREE.ColorRepresentation,
    scale: [number, number, number] = [1, 1, 1],
  ): TargetPart => {
    const mesh = new THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshToonMaterial
    >(geometry, toonMaterial(partColor).clone());
    mesh.position.y = y;
    mesh.scale.set(...scale);
    mesh.userData.target = target;
    mesh.userData.originalColor = mesh.material.color.clone();
    root.add(mesh);
    addOutline(mesh, 0x28322f, 35);
    shotBlockers.push(mesh);
    target.parts.push(mesh);
    return mesh;
  };

  createCylinder([x, 0.25, z], 0.32, 0.42, 0.5, 0x49584d);
  addTargetPart(
    new THREE.CylinderGeometry(0.29, 0.36, 0.78, 8),
    1.2,
    color,
    [1, 1, 0.55],
  );
  addTargetPart(
    new THREE.SphereGeometry(0.28, 8, 6),
    1.85,
    0xe4c695,
    [1, 1.12, 0.72],
  );
  addTargetPart(new THREE.BoxGeometry(0.85, 0.12, 0.12), 1.17, 0x28322f);
  createCylinder([x, 0.78, z], 0.055, 0.08, 0.6, 0x49584d);
}

const weaponHolder = new THREE.Group();
camera.add(weaponHolder);
scene.add(camera);

function makeGunPart(
  parent: THREE.Group,
  size: VectorTuple,
  position: VectorTuple,
  color: THREE.ColorRepresentation,
  rotation: VectorTuple = [0, 0, 0],
) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    toonMaterial(color),
  );
  mesh.position.set(...position);
  mesh.frustumCulled = false;
  mesh.rotation.set(...rotation);
  parent.add(mesh);
  addOutline(mesh, 0x1e2926, 20);
  return mesh;
}

function buildWeaponModels() {
  const carbine = new THREE.Group();
  makeGunPart(carbine, [0.2, 0.17, 0.67], [0, 0, 0], 0x394842);
  makeGunPart(carbine, [0.24, 0.14, 0.27], [0, 0.105, -0.09], 0x75876d);
  makeGunPart(carbine, [0.11, 0.12, 0.34], [0, 0.01, -0.48], 0x28332f);
  makeGunPart(
    carbine,
    [0.1, 0.16, 0.16],
    [0, -0.13, 0.2],
    0x8a674e,
    [-0.24, 0, 0],
  );
  makeGunPart(carbine, [0.12, 0.06, 0.1], [0, 0.145, -0.07], 0xcaf17b);
  carbine.scale.setScalar(0.82);
  carbine.position.set(0.42, -0.24, -0.82);
  weaponHolder.add(carbine);

  const sidekick = new THREE.Group();
  makeGunPart(sidekick, [0.17, 0.13, 0.42], [0, 0.04, -0.02], 0x424a48);
  makeGunPart(sidekick, [0.1, 0.09, 0.32], [0, 0.05, -0.33], 0x28332f);
  makeGunPart(
    sidekick,
    [0.12, 0.2, 0.14],
    [0, -0.12, 0.12],
    0x927057,
    [-0.18, 0, 0],
  );
  makeGunPart(sidekick, [0.11, 0.045, 0.08], [0, 0.11, -0.02], 0xe7a16d);
  sidekick.scale.setScalar(0.95);
  sidekick.position.set(0.42, -0.25, -0.78);
  sidekick.visible = false;
  weaponHolder.add(sidekick);

  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe595 }),
  );
  flash.position.set(0, 0, -0.72);
  flash.visible = false;
  carbine.add(flash);

  const sidekickFlash = flash.clone();
  sidekickFlash.position.z = -0.56;
  sidekick.add(sidekickFlash);

  return { models: [carbine, sidekick], flashes: [flash, sidekickFlash] };
}

const { models: weaponModels, flashes } = buildWeaponModels();

function updateHud() {
  const weapon = weaponStates[activeWeaponIndex];
  weaponName.textContent = weapon.name;
  weaponType.textContent = weapon.type;
  ammoCurrent.textContent = String(weapon.ammo).padStart(2, "0");
  ammoReserve.textContent = String(weapon.reserveAmmo).padStart(2, "0");
  reloadStatus.textContent = weapon.reloadTimer > 0 ? "RELOADING" : "";
  
  playerHealthDisplay.textContent = String(player.health).padStart(3, "0");
  const healthPercent = Math.max(0, (player.health / player.maxHealth) * 100);
  playerHealthBar.style.width = `${healthPercent}%`;
  
  game.classList.toggle("is-aiming", aimHeld && pointerLocked);
  game.classList.toggle("is-dead", player.dead);
}

function setToast(message: string, duration = 1.3) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  toastTimer = duration;
}

function startReload() {
  const weapon = weaponStates[activeWeaponIndex];
  if (
    weapon.reloadTimer > 0 ||
    weapon.ammo === weapon.magazineSize ||
    weapon.reserveAmmo === 0
  ) {
    return;
  }
  weapon.reloadTimer = weapon.reloadTime;
  fireHeld = false;
  updateHud();
}

function finishReload(weapon: WeaponState) {
  const missingAmmo = weapon.magazineSize - weapon.ammo;
  const reloadedAmmo = Math.min(missingAmmo, weapon.reserveAmmo);
  weapon.ammo += reloadedAmmo;
  weapon.reserveAmmo -= reloadedAmmo;
  weapon.reloadTimer = 0;
  updateHud();
}

function setWeapon(index: number) {
  if (index < 0 || index >= weaponStates.length) return;
  activeWeaponIndex = index;
  weaponModels.forEach((model, modelIndex) => {
    model.visible = modelIndex === activeWeaponIndex;
  });
  fireHeld = false;
  aimHeld = false;
  updateHud();
}

function createTracer(start: THREE.Vector3, end: THREE.Vector3) {
  const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
  const line = new THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0xfff0b4,
      transparent: true,
      opacity: 0.95,
    }),
  );
  scene.add(line);
  tracers.push({ line, timer: 0.075 });
}

function fireWeapon() {
  const weapon = weaponStates[activeWeaponIndex];
  if (!pointerLocked || weapon.reloadTimer > 0 || weapon.fireCooldown > 0)
    return;
  if (weapon.ammo <= 0) {
    if (weapon.reserveAmmo > 0) startReload();
    else setToast("OUT OF AMMO");
    return;
  }

  weapon.ammo -= 1;
  weapon.fireCooldown = 1 / weapon.fireRate;
  recoil = 1;
  flashTimer = 0.055;
  flashWeaponIndex = activeWeaponIndex;
  flashes[activeWeaponIndex].visible = true;

  raycaster.setFromCamera(centerScreen, camera);
  raycaster.far = 80;
  const hits = raycaster.intersectObjects(shotBlockers, false);
  const hit = hits.find((intersection) => {
    const target = intersection.object.userData.target as
      | TargetState
      | undefined;
    return !target || target.respawnTimer <= 0;
  });
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  const end = hit
    ? hit.point.clone()
    : camera.position.clone().addScaledVector(direction, 80);
  createTracer(camera.position.clone(), end);

  if (hit) {
    const target = hit.object.userData.target as TargetState | undefined;
    if (target && target.respawnTimer <= 0) {
      damageTarget(target, weapon.damage);
    }
  }

  updateHud();
}

function damageTarget(target: TargetState, damage: number) {
  target.health -= damage;
  target.flashTimer = 0.12;
  target.parts.forEach((part) => {
    part.material.color.setHex(0xf3e596);
  });

  hitMarker.classList.add("is-visible");
  hitMarkerTimer = 0.16;
  setToast(target.health <= 0 ? "TARGET DOWN" : "CONFIRMED HIT");

  if (target.health <= 0) {
    target.health = 100;
    target.respawnTimer = 0.95;
    target.root.visible = false;
  }
}

function damagePlayer(damage: number) {
  if (player.dead) return;
  player.health -= damage;
  playerDamageFlashTimer = 0.15;
  setToast(`DAMAGE TAKEN — ${damage} HP`);
  if (player.health <= 0) {
    killPlayer();
  }
  updateHud();
}

function killPlayer() {
  player.dead = true;
  player.respawnTimer = 2.5;
  setToast("PLAYER DOWN");
}

function respawnPlayer() {
  player.health = player.maxHealth;
  player.dead = false;
  player.position.copy(player.spawnPoint);
  player.velocity.set(0, 0, 0);
  player.verticalVelocity = 0;
  player.grounded = true;
  setToast("RESPAWNED");
  updateHud();
}

function restoreTargetColors(target: TargetState) {
  target.parts.forEach((part) => {
    const original = part.userData.originalColor;
    if (original) part.material.color.copy(original);
  });
}

function updatePlayer(delta: number) {
  const forwardInput = Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
  const sideInput = Number(keys.has("KeyD")) - Number(keys.has("KeyA"));
  const inputLength = Math.hypot(forwardInput, sideInput) || 1;
  const forward = forwardInput / inputLength;
  const side = sideInput / inputLength;

  const moving = forwardInput !== 0 || sideInput !== 0;
  const crouchRequested =
    keys.has("ControlLeft") || keys.has("ControlRight");
  player.isCrouching =
    crouchRequested ||
    !canOccupy(
      {
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        radius: TUNING.player.radius,
        height: TUNING.player.standingHeight,
      },
      colliders,
    );
  const playerHeight = player.isCrouching
    ? TUNING.player.crouchHeight
    : TUNING.player.standingHeight;
  const speed = player.isCrouching
    ? TUNING.player.crouchSpeed
    : keys.has("ShiftLeft") || keys.has("ShiftRight")
      ? TUNING.player.sprintSpeed
      : TUNING.player.walkSpeed;

  const desiredX =
    (Math.sin(player.yaw) * forward + Math.cos(player.yaw) * side) *
    (moving ? speed : 0);
  const desiredZ =
    (-Math.cos(player.yaw) * forward + Math.sin(player.yaw) * side) *
    (moving ? speed : 0);
  const response = Math.min(1, delta * TUNING.player.acceleration);
  player.velocity.x += (desiredX - player.velocity.x) * response;
  player.velocity.z += (desiredZ - player.velocity.z) * response;
  const horizontalPosition = moveHorizontally(
    {
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
      radius: TUNING.player.radius,
      height: playerHeight,
    },
    player.velocity.x * delta,
    player.velocity.z * delta,
    colliders,
  );
  player.position.x = horizontalPosition.x;
  player.position.z = horizontalPosition.z;

  player.verticalVelocity -= TUNING.player.gravity * delta;
  const verticalState = resolveVerticalMovement(
    {
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
      radius: TUNING.player.radius,
      height: playerHeight,
    },
    {
      y: player.position.y,
      verticalVelocity: player.verticalVelocity,
      grounded: player.grounded,
    },
    player.verticalVelocity * delta,
    colliders,
  );
  player.position.y = verticalState.y;
  player.verticalVelocity = verticalState.verticalVelocity;
  player.grounded = verticalState.grounded;

  const targetHeight = playerHeight;
  const bob =
    moving && player.grounded ? Math.sin(performance.now() * 0.009) * 0.018 : 0;
  camera.position.set(
    player.position.x,
    player.position.y + targetHeight + bob,
    player.position.z,
  );
  camera.rotation.set(player.pitch, -player.yaw, 0, "YXZ");
  camera.fov += ((aimHeld ? 57 : 76) - camera.fov) * Math.min(1, delta * 11);
  camera.updateProjectionMatrix();

  recoil += (0 - recoil) * Math.min(1, delta * 13);
  weaponHolder.position.y = recoil * -0.025;
  weaponHolder.rotation.x = recoil * -0.04;
}

function updateTargets(delta: number) {
  targetMotionTime += delta;
  for (const target of targets) {
    const offset =
      Math.sin(targetMotionTime * target.motionSpeed + target.motionPhase) *
      target.motionRange;
    if (target.motionAxis === "x") {
      target.root.position.x = target.baseX + offset;
      target.root.position.z = target.baseZ;
    } else {
      target.root.position.x = target.baseX;
      target.root.position.z = target.baseZ + offset;
    }

    if (target.respawnTimer > 0) {
      target.respawnTimer -= delta;
      if (target.respawnTimer <= 0) {
        target.root.visible = true;
        restoreTargetColors(target);
        target.fireCooldown = 0.5;
      }
    } else if (target.flashTimer > 0) {
      target.flashTimer -= delta;
      if (target.flashTimer <= 0) restoreTargetColors(target);
    }

    if (target.root.visible && !player.dead) {
      target.fireCooldown -= delta;
      if (target.fireCooldown <= 0) {
        fireAtPlayer(target);
        target.fireCooldown = 2.5 + Math.random() * 1.5;
      }
    }
  }
}

function updateTransientEffects(delta: number) {
  if (flashTimer > 0) {
    flashTimer -= delta;
    if (flashTimer <= 0) flashes[flashWeaponIndex].visible = false;
  }
  if (hitMarkerTimer > 0) {
    hitMarkerTimer -= delta;
    if (hitMarkerTimer <= 0) hitMarker.classList.remove("is-visible");
  }
  if (toastTimer > 0) {
    toastTimer -= delta;
    if (toastTimer <= 0) toast.classList.remove("is-visible");
  }

  for (let i = tracers.length - 1; i >= 0; i -= 1) {
    const tracer = tracers[i];
    tracer.timer -= delta;
    tracer.line.material.opacity = Math.max(0, tracer.timer / 0.075);
    if (tracer.timer <= 0) {
      scene.remove(tracer.line);
      tracer.line.geometry.dispose();
      tracer.line.material.dispose();
      tracers.splice(i, 1);
    }
  }
}

function updateWeapon(delta: number) {
  const weapon = weaponStates[activeWeaponIndex];
  weapon.fireCooldown = Math.max(0, weapon.fireCooldown - delta);
  if (weapon.reloadTimer > 0) {
    weapon.reloadTimer -= delta;
    if (weapon.reloadTimer <= 0) finishReload(weapon);
  }
  if (fireHeld && activeWeaponIndex === 0) fireWeapon();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

function requestPointerLock() {
  try {
    void canvas
      .requestPointerLock()
      .catch(() => setToast("MOUSE CAPTURE UNAVAILABLE"));
  } catch {
    setToast("MOUSE CAPTURE UNAVAILABLE");
  }
}

playButton.addEventListener("click", requestPointerLock);
canvas.addEventListener("click", () => {
  if (!pointerLocked) requestPointerLock();
});

document.addEventListener("pointerlockchange", () => {
  pointerLocked = document.pointerLockElement === canvas;
  game.classList.toggle("is-playing", pointerLocked);
  game.classList.toggle("is-paused", !pointerLocked);
  pauseBanner.setAttribute("aria-hidden", String(pointerLocked));
  if (!pointerLocked) {
    fireHeld = false;
    aimHeld = false;
    keys.clear();
    performanceMonitor.cancelBenchmark();
  }
  updateHud();
});

document.addEventListener("pointerlockerror", () => {
  setToast("MOUSE CAPTURE UNAVAILABLE");
});

document.addEventListener("mousemove", (event) => {
  if (!pointerLocked || performanceMonitor.isBenchmarking) return;
  player.yaw += event.movementX * TUNING.player.mouseSensitivity;
  player.pitch -= event.movementY * TUNING.player.mouseSensitivity;
  player.pitch = THREE.MathUtils.clamp(
    player.pitch,
    -TUNING.player.maxPitch,
    TUNING.player.maxPitch,
  );
});

document.addEventListener("mousedown", (event) => {
  if (!pointerLocked || performanceMonitor.isBenchmarking) return;
  if (event.button === 0) {
    fireHeld = true;
    fireWeapon();
  }
  if (event.button === 2) {
    aimHeld = true;
    updateHud();
  }
});

document.addEventListener("mouseup", (event) => {
  if (event.button === 0) fireHeld = false;
  if (event.button === 2) {
    aimHeld = false;
    updateHud();
  }
});

document.addEventListener("contextmenu", (event) => event.preventDefault());

document.addEventListener("keydown", (event) => {
  if (!pointerLocked) return;
  if (event.code === "KeyB" && !event.repeat) {
    if (performanceMonitor.isBenchmarking) {
      performanceMonitor.cancelBenchmark();
    } else {
      keys.clear();
      fireHeld = false;
      aimHeld = false;
      updateHud();
      performanceMonitor.startBenchmark(performance.now());
    }
    return;
  }
  if (performanceMonitor.isBenchmarking) return;
  if (["Space", "ControlLeft", "ControlRight"].includes(event.code)) {
    event.preventDefault();
  }

  keys.add(event.code);
  if (event.repeat) return;

  if (event.code === "Space" && player.grounded) {
    player.verticalVelocity = TUNING.player.jumpStrength;
    player.grounded = false;
  } else if (event.code === "KeyR") {
    startReload();
  } else if (event.code === "Digit1") {
    setWeapon(0);
  } else if (event.code === "Digit2") {
    setWeapon(1);
  }
});

document.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

window.addEventListener("blur", () => {
  fireHeld = false;
  aimHeld = false;
  keys.clear();
  performanceMonitor.cancelBenchmark();
  updateHud();
});

window.addEventListener("resize", resize);

buildArena();
resize();
updateHud();
updatePlayer(0);

let previousTime = performance.now();
function animate(now: number) {
  requestAnimationFrame(animate);
  performanceMonitor.sample(now);
  const delta = Math.min((now - previousTime) / 1000, 0.05);
  previousTime = now;
  if (pointerLocked) {
    if (!performanceMonitor.isBenchmarking) updatePlayer(delta);
    updateWeapon(delta);
    updateTargets(delta);
  }
  updateTransientEffects(delta);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
