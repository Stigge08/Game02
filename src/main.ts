import * as THREE from "three";
import "./style.css";
import type { BoxCollider } from "./game/collision";
import { WeaponSystem, type WeaponConfig } from "./game/weapon";
import { targetShotDirection } from "./game/targetShot";
import { PlayerHealth } from "./game/playerHealth";
import type { PhysicsSandbox } from "./game/physicsSandbox";
import { MAX_STRESS_BOXES } from "./game/physicsSandbox";
import type { PhysicsPlayer } from "./game/physicsPlayer";
import type { PhysicsGrab } from "./game/physicsGrab";
import type { PhysicsDebris, DebrisSnapshot } from "./game/physicsDebris";
import type {
  PhysicsCombat,
  PhysicsProjectile,
  ProjectileKind,
} from "./game/physicsCombat";
import { findPickupTarget } from "./game/pickupTarget";
import { WorldInspector } from "./game/worldInspector";
import { NetworkClient, onlineSettings, type BoxSnapshot, type TargetSnapshot } from "./net/networkClient";
import { ARENA_BOXES } from "../shared/arena";
import { StructuralIntegrity, type StructuralSnapshot } from "../shared/structuralIntegrity";
import { structuralBlastHits } from "../shared/structuralBlast";
import { ARENA_STRUCTURE } from "../shared/structures";
import { TARGET_RULES } from "../shared/targets";
import { TARGET_DEFS } from "../shared/targets";
import { WallPanelIntegrity, type WallPanelSnapshot } from "../shared/wallPanels";
import { TargetRig, type TargetWeaponSlot } from "./game/targetRig";
import { RemotePlayers } from "./game/remotePlayers";
import { networkLabel } from "./net/networkStatus";
import { conditionsFromSearch, NetSimulator } from "./net/netConditions";
import { PerformanceMonitor } from "./performanceMonitor";
import { GameHud } from "./presentation/hud";
import { GameMenu } from "./presentation/menu";
import { BrowserInputAdapter } from "./adapters/input/browserInput";
import type { RagdollSystem } from "./game/ragdoll";
import {
  createThreeWorld,
  resizeThreeViewport,
} from "./adapters/rendering/three/world";
import type { NetworkPort } from "./application/ports/network";
import type {
  PhysicsSandboxPort,
  PhysicsPlayerPort,
  PhysicsGrabPort,
  PhysicsCombatPort,
  PhysicsDebrisPort,
} from "./application/ports/physics";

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
  targetShots: {
    radius: 0.16,
    aimSpread: 1.6,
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

const GRENADE_LAUNCHER_INDEX = 2;
const GRENADE_LAUNCHER: WeaponConfig = {
  name: "GRENADE LAUNCHER",
  type: "SEMI AUTO / EXPLOSIVE",
  magazineSize: 1,
  reserve: 0,
  fireRate: 1.25,
  reloadTime: 0,
  damage: 0,
  unlimitedAmmo: true,
};

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

const game = getElement<HTMLElement>("#game");
const canvas = getElement<HTMLCanvasElement>("#game-canvas");
const playButton = getElement<HTMLButtonElement>("#play-button");
const physicsStatus = getElement<HTMLElement>("#physics-status");
const physicsReadout = getElement<HTMLElement>("#physics-readout");
const networkReadout = getElement<HTMLElement>("#network-readout");
let networkDetail: string | undefined;
let networkText = "";
let physicsReady = false;
const online = onlineSettings(window.location);
let remotePlayers: RemotePlayers | undefined;
const netConditions = conditionsFromSearch(window.location.search);
const serverTargets = new Map<string, TargetSnapshot>();
const serverBoxes = new Map<string, BoxSnapshot>();
let boxesNetworked = false;
const serverProjectiles = new Map<string, { mesh: THREE.Mesh; goal: THREE.Vector3 }>();
const serverExplosives = new Map<string, { mesh: THREE.Mesh; goal: THREE.Vector3 }>();
const localStructure = new StructuralIntegrity(ARENA_STRUCTURE);
const localWallPanels = new WallPanelIntegrity(ARENA_STRUCTURE.components);
const serverWallPanels = new Map<string, WallPanelSnapshot>();
const serverStructure = new Map<string, StructuralSnapshot>();
const serverDebris = new Map<string, DebrisSnapshot>();
let pendingLocalDebris: DebrisSnapshot[] = [];
const structureDefinitions = new Map(ARENA_STRUCTURE.components.map((component) => [component.id, component]));
const structureVisuals = new Map<string, { mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshToonMaterial>; base: THREE.Color }>();
const wallPanelVisuals = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshToonMaterial>>();
const structureColliderIndexes = new Map<number, string>();
const wallPanelColliderIndexes = new Map<string, number>();
const structureHandlesById = new Map<string, number>();
const damageColor = new THREE.Color(0x282421);
const network: NetworkPort | undefined = online.enabled
  ? new NetworkClient(online.url, {
      onStatus: (status, detail) => {
        networkDetail = detail;
        if (status === "connecting") {
          for (const id of [...debrisMeshes.keys()]) removeDebris(id);
        }
        if (status === "offline" || status === "error") {
          serverTargets.clear();
          serverBoxes.clear();
          if (physicsDebris) {
            for (const id of serverDebris.keys()) physicsDebris.setLocal(id);
          } else {
            pendingLocalDebris = [...serverDebris.values()];
          }
          serverDebris.clear();
          if (serverStructure.size === structureDefinitions.size) {
            localStructure.restore([...serverStructure.values()]);
          } else if (serverStructure.size > 0) {
            console.warn("Incomplete server structure snapshot; retaining local structure state");
          }
          serverStructure.clear();
          for (const snapshot of localStructure.snapshot()) updateStructureVisual(snapshot);
          for (const id of [...serverProjectiles.keys()]) removeServerProjectile(id);
          for (const projectile of serverExplosives.values()) scene.remove(projectile.mesh);
          serverExplosives.clear();
        }
        console.info(`[online] ${status}${detail ? `: ${detail}` : ""}`);
      },
      onRemoteJoin: (id, pose) =>
        remotePlayers?.add(id, pose, performance.now() / 1000),
      onRemotePose: (id, pose) =>
        remotePlayers?.pushPose(id, pose, performance.now() / 1000),
      onRemoteLeave: (id) => remotePlayers?.remove(id),
      onRemoteAlive: (id, alive) => remotePlayers?.setAlive(id, alive),
      onWeaponEffect: (effect) => {
        remotePlayers?.flashWeapon(effect.shooterId, performance.now() / 1000);
        if (effect.kind === "firearm") {
          createTracer(
            new THREE.Vector3(effect.origin.x, effect.origin.y, effect.origin.z),
            new THREE.Vector3(effect.end.x, effect.end.y, effect.end.z),
          );
        }
      },
      onTarget: (id, snapshot) => {
        const previous = serverTargets.get(id);
        serverTargets.set(id, snapshot);
        const target = targets.find((candidate) => candidate.id === id);
        if (target && previous && snapshot.health < previous.health) {
          target.flashTimer = 0.12;
          target.hitLean = Math.min(0.18, target.hitLean + 0.08);
          target.hitKick.set(
            snapshot.x >= target.root.position.x ? -0.5 : 0.5,
            0.4,
          );
          target.parts.forEach((part) => part.material.color.setHex(0xf3e596));
        }
      },
      onProjectile: (id, position) => {
        let projectile = serverProjectiles.get(id);
        if (!projectile) {
          const mesh = new THREE.Mesh(targetProjectileGeometry, targetProjectileMaterial);
          mesh.position.set(position.x, position.y, position.z);
          scene.add(mesh);
          projectile = { mesh, goal: new THREE.Vector3() };
          serverProjectiles.set(id, projectile);
        }
        projectile.goal.set(position.x, position.y, position.z);
      },
      onProjectileRemove: (id) => removeServerProjectile(id),
      onExplosive: (id, position) => {
        let projectile = serverExplosives.get(id);
        if (!projectile) {
          const mesh = new THREE.Mesh(projectileGeometry, projectileMaterials[position.kind]);
          mesh.scale.setScalar(position.kind === "grenade" ? 0.18 : 0.16);
          mesh.position.set(position.x, position.y, position.z);
          scene.add(mesh);
          projectile = { mesh, goal: new THREE.Vector3() };
          serverExplosives.set(id, projectile);
        }
        projectile.goal.set(position.x, position.y, position.z);
      },
      onExplosiveRemove: (id) => {
        const projectile = serverExplosives.get(id);
        if (projectile) scene.remove(projectile.mesh);
        serverExplosives.delete(id);
      },
      onExplosion: (position) => showExplosion(position),
      onExplosiveRejected: (reason) => setToast(reason),
      onBox: (id, snapshot) => {
        const localId = network?.localId;
        const wasHeld = localId !== undefined && serverBoxes.get(id)?.holder === localId;
        serverBoxes.set(id, snapshot);
        const isHeld = snapshot.holder !== "" && snapshot.holder === localId;
        if (isHeld && !wasHeld) setToast("BOX HELD — E DROP / G THROW");
        else if (!isHeld && wasHeld) setToast("BOX RELEASED");
      },
      onBoxHit: (hit) =>
        setToast(
          "BOX HIT",
          1.3,
          `${hit.id} — IMPULSE ${hit.impulse.toFixed(2)} N·s / +${hit.speedChange.toFixed(1)} M/S`,
        ),
      onStructure: (id, snapshot) => {
        serverStructure.set(id, snapshot);
        updateStructureVisual(snapshot);
      },
      onWallPanel: (snapshot) => {
        serverWallPanels.set(snapshot.id, snapshot);
        updateWallPanelVisual(snapshot);
      },
      onDebris: (snapshot) => {
        if (network?.status === "offline" || network?.status === "error") return;
        serverDebris.set(snapshot.id, snapshot);
        if (physicsDebris) followDebris(snapshot);
      },
      onDebrisRemove: (id) => {
        if (network?.status === "offline" || network?.status === "error") return;
        serverDebris.delete(id);
        removeDebris(id);
      },
      onCosmeticDebris: (id) => createCosmeticDebris(id),
      onHit: (hit) => {
        hitMarker.classList.add("is-visible");
        hitMarkerTimer = 0.16;
        setToast(
          hit.killed ? "PLAYER DOWN" : "CONFIRMED HIT",
          1.3,
          `DAMAGE ${hit.damage} — ${hit.health} HP LEFT`,
        );
      },
      onLocalState: (state) => {
        const lost = playerHealth.health - state.health;
        if (lost > 0) damagePlayer(lost, true);
      },
      onRespawned: (respawned) => {
        if (respawned.id === network?.localId) {
          playerHealth.respawn();
          respawnStatus.hidden = true;
          respawnPlayer(respawned);
        } else {
          remotePlayers?.snap(
            respawned.id,
            { ...respawned, yaw: 0, pitch: 0 },
            performance.now() / 1000,
          );
        }
      },
      onDied: (died) => {
        const remote = remotePlayers;
        remote?.setAlive(died.victim, false);
      },
      onRagdoll: (snapshot) => {
        if (!ragdollSystem) return;
        if (ragdollSystem.snapshot(snapshot.id) === undefined) {
          ragdollSystem.spawn(
            snapshot.id,
            snapshot.kind,
            { x: snapshot.x, y: snapshot.y, z: snapshot.z },
            { x: 0, y: 0, z: 0 },
            snapshot.weaponSlot,
          );
        }
      },
      onRagdollRemove: (id) => ragdollSystem?.remove(id),
    }, new NetSimulator(netConditions))
  : undefined;
let physicsSandbox: PhysicsSandbox | undefined;
let physicsPlayer: PhysicsPlayerPort | undefined;
let physicsGrab: PhysicsGrabPort | undefined;
let physicsCombat: PhysicsCombat | undefined;
let physicsDebris: PhysicsDebris | undefined;
let ragdollSystem: RagdollSystem | undefined;
const debrisMeshes = new Map<string, THREE.Mesh>();
const cosmeticDebris: { mesh: THREE.Mesh; velocity: number; remaining: number }[] = [];
const physicsMeshes: THREE.Mesh[] = [];
playButton.disabled = true;
physicsStatus.hidden = false;
physicsStatus.textContent = "LOADING PHYSICS SANDBOX...";
const pauseBanner = getElement<HTMLElement>("#pause-banner");
const hitMarker = getElement<HTMLElement>("#hit-marker");
const weaponName = getElement<HTMLElement>("#weapon-name");
const weaponType = getElement<HTMLElement>("#weapon-type");
const ammoCurrent = getElement<HTMLElement>("#ammo-current");
const ammoReserve = getElement<HTMLElement>("#ammo-reserve");
const reloadStatus = getElement<HTMLElement>("#reload-status");
const playerHealthDisplay = getElement<HTMLElement>("#player-health");
const playerHealthBar = getElement<HTMLElement>("#player-health-bar");
const respawnStatus = getElement<HTMLElement>("#respawn-status");
const toast = getElement<HTMLElement>("#toast");
const toastDetail = getElement<HTMLElement>("#toast-detail");
const performanceReadout = getElement<HTMLElement>("#performance-readout");
const benchmarkStatus = getElement<HTMLElement>("#benchmark-status");
const inspectionReadout = getElement<HTMLElement>("#inspection-readout");
const gameHud = new GameHud({
  game,
  weaponName,
  weaponType,
  ammoCurrent,
  ammoReserve,
  reloadStatus,
  playerHealth: playerHealthDisplay,
  playerHealthBar,
  toast,
  toastDetail,
});
const settingsPanel = getElement<
  HTMLElement & { hidden: boolean }
>("#settings-panel");
const settingsButton = getElement<HTMLButtonElement>("#settings-button");
const settingsCloseButton = getElement<HTMLButtonElement>(
  "#settings-close-button",
);
const mouseSensitivity = getElement<HTMLInputElement>(
  "#mouse-sensitivity",
);
const mouseSensitivityOutput =
  getElement<HTMLOutputElement>("#mouse-sensitivity-output");
const devModeButton = getElement<HTMLButtonElement>("#dev-mode-button");
const devDiagnostics = getElement<
  HTMLElement & { hidden: boolean }
>("#dev-diagnostics");
const devPerformance = getElement<HTMLElement>("#dev-performance");
const devPhysics = getElement<HTMLElement>("#dev-physics");
const pauseMenu = getElement<HTMLElement & { hidden: boolean }>("#pause-menu");
const resumeButton = getElement<HTMLButtonElement>("#resume-button");
const pauseSettingsButton =
  getElement<HTMLButtonElement>("#pause-settings-button");
const resetSceneButton =
  getElement<HTMLButtonElement>("#reset-scene-button");
const invincibleInput =
  getElement<HTMLInputElement>("#dev-invincible");
const weaponSelect =
  getElement<HTMLSelectElement>("#dev-weapon");
const weaponDamageInput =
  getElement<HTMLInputElement>("#dev-damage");
const weaponFireRateInput =
  getElement<HTMLInputElement>("#dev-fire-rate");
const weaponReloadInput =
  getElement<HTMLInputElement>("#dev-reload");
const weaponApplyButton =
  getElement<HTMLButtonElement>("#dev-weapon-apply");
const devModeStatus =
  getElement<HTMLElement>("#dev-mode-status");
let devInvincible = false;
const gameMenu = new GameMenu(
  {
    settingsPanel,
    settingsButton,
    settingsCloseButton,
    pauseMenu,
    resumeButton,
    pauseSettingsButton,
    resetSceneButton,
    sensitivityInput: mouseSensitivity,
    sensitivityOutput: mouseSensitivityOutput,
    devModeButton,
    devDiagnostics,
    devPerformance,
    devPhysics,
    invincibleInput,
    weaponSelect,
    weaponDamageInput,
    weaponFireRateInput,
    weaponReloadInput,
    weaponApplyButton,
    devModeStatus,
  },
  (value) => {
    TUNING.player.mouseSensitivity = value;
  },
  () => requestPointerLock(),
  () => window.location.reload(),
  (enabled) => {
    devInvincible = enabled;
    devModeStatus.textContent = network?.status === "online"
      ? "INVINCIBILITY IGNORED ONLINE"
      : enabled
        ? "INVINCIBLE ENABLED"
        : "OFFLINE TUNING ONLY";
  },
  (tune) => {
    if (network?.status === "online") {
      devModeStatus.textContent = "WEAPON TUNING DISABLED ONLINE";
      setToast("WEAPON TUNING DISABLED ONLINE");
      return;
    }
    if (weaponSystem.configure(tune.weaponIndex, {
      damage: tune.damage,
      fireRate: tune.fireRate,
      reloadTime: tune.reloadTime,
    })) {
      devModeStatus.textContent = "WEAPON TUNING APPLIED";
      updateHud();
      setToast("WEAPON TUNING APPLIED");
    }
  },
);
if (import.meta.env.DEV) devModeButton.hidden = false;
const performanceMonitor = new PerformanceMonitor(
  performanceReadout,
  benchmarkStatus,
);

const {
  scene,
  camera,
  renderer,
  gradientMap,
} = createThreeWorld(canvas, window.devicePixelRatio);

type TargetPart = THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
type TargetState = {
  id: string;
  weaponSlot: TargetWeaponSlot;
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
  hitLean: number;
  hitKick: THREE.Vector2;
  parts: TargetPart[];
};
type VectorTuple = [number, number, number];

const materials = new Map<string, THREE.MeshToonMaterial>();
const WORLD_MATERIALS = {
  "material-ground": 0x80977f,
  "material-grid": 0x4c6157,
  "material-boundary": 0x62766a,
  "material-building-left": 0xc2b59b,
  "material-building-roof": 0x39463d,
  "material-building-trim": 0x586253,
  "material-building-right": 0x9f907c,
  "material-cover-left": 0x79968c,
  "material-cover-right": 0xd2c391,
  "material-cover-rust": 0xb47c55,
  "material-barricade": 0x7d9589,
  "material-gate-post": 0x586b61,
  "material-gate-beam": 0xcbbf96,
  "material-marker": 0xd1bb83,
  "material-structure-support": 0x5d6457,
  "material-structure-wall": 0xc3b295,
  "material-structure-roof": 0x49584d,
  "material-target-base": 0x49584d,
  "material-target-red": 0xcf7955,
  "material-target-gold": 0xd6ac60,
  "material-target-head": 0xe4c695,
  "material-target-stripe": 0x28322f,
  "material-physics-box": 0xe09040,
  "material-physics-heavy": 0x0b0b0d,
} as const;
type WorldMaterialId = keyof typeof WORLD_MATERIALS;
const worldInspector = new WorldInspector();
const allColliders: BoxCollider[] = [];
const shotBlockers: THREE.Object3D[] = [];
const targets: TargetState[] = [];
const targetProjectileGeometry = new THREE.SphereGeometry(
  TUNING.targetShots.radius,
  12,
  8,
);
const targetProjectileMaterial = new THREE.MeshBasicMaterial({
  color: 0xff6633,
});
const tracers: {
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  timer: number;
}[] = [];
const projectileVisuals = new Map<
  PhysicsProjectile,
  {
    mesh: THREE.Mesh;
    previous: THREE.Vector3;
  }
>();
const projectileGeometry = new THREE.SphereGeometry(1, 10, 8);
const projectileMaterials = {
  bullet: new THREE.MeshBasicMaterial({ color: 0xffe6a3 }),
  impactGrenade: new THREE.MeshBasicMaterial({ color: 0xff722c }),
  grenade: new THREE.MeshBasicMaterial({ color: 0xb2cb54 }),
  enemyBullet: targetProjectileMaterial,
};
const explosions: {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  timer: number;
}[] = [];

const player = {
  position: new THREE.Vector3(0, 0, 11),
  velocity: new THREE.Vector3(),
  verticalVelocity: 0,
  yaw: 0,
  pitch: -0.025,
  grounded: true,
  isCrouching: false,
  spawnPoint: new THREE.Vector3(0, 0, 11),
};

let browserInput: BrowserInputAdapter;
const playerHealth = new PlayerHealth(100, 2.5);
const weaponSystem = new WeaponSystem([...TUNING.weapons, GRENADE_LAUNCHER]);

let pointerLocked = false;
let aimHeld = false;
let fireHeld = false;
let flashWeaponIndex = 0;
let recoil = 0;
let flashTimer = 0;
let hitMarkerTimer = 0;
let targetMotionTime = 0;
let playerDamageFlashTimer = 0;
let grenadeCooldown = 0;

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
  id: string,
  position: VectorTuple,
  size: VectorTuple,
  materialId: WorldMaterialId,
  {
    collidable = true,
    blocksShots = collidable,
    outline = true,
    clonedMaterial = false,
  }: { collidable?: boolean; blocksShots?: boolean; outline?: boolean; clonedMaterial?: boolean } = {},
) {
  const material = toonMaterial(WORLD_MATERIALS[materialId]);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(...size),
    clonedMaterial ? material.clone() : material,
  );
  mesh.position.set(...position);
  scene.add(mesh);
  worldInspector.register(mesh, {
    objectId: id,
    materialId,
    clonedMaterial,
  });

  if (outline) addOutline(mesh);

  if (collidable) {
    const bounds = {
      minX: position[0] - size[0] / 2,
      maxX: position[0] + size[0] / 2,
      minY: position[1] - size[1] / 2,
      maxY: position[1] + size[1] / 2,
      minZ: position[2] - size[2] / 2,
      maxZ: position[2] + size[2] / 2,
    };
    allColliders.push(bounds);
  }
  if (blocksShots) shotBlockers.push(mesh);
  return mesh;
}

function createCylinder(
  id: string,
  position: VectorTuple,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  materialId: WorldMaterialId,
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 8),
    toonMaterial(WORLD_MATERIALS[materialId]),
  );
  mesh.position.set(...position);
  scene.add(mesh);
  worldInspector.register(mesh, {
    objectId: id,
    materialId,
    clonedMaterial: false,
  });
  addOutline(mesh);
  return mesh;
}

function buildArena() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38),
    toonMaterial(WORLD_MATERIALS["material-ground"]),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);
  worldInspector.register(ground, {
    objectId: "arena-ground",
    materialId: "material-ground",
    clonedMaterial: false,
  });

  const trimMaterial = toonMaterial(WORLD_MATERIALS["material-grid"]);
  for (let i = -16; i <= 16; i += 4) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.015, 32),
      trimMaterial,
    );
    stripe.position.set(i, 0.005, -1);
    scene.add(stripe);
    worldInspector.register(stripe, {
      objectId: `arena-grid-x-${i}`,
      materialId: "material-grid",
      clonedMaterial: false,
    });
  }
  for (let i = -15; i <= 15; i += 4) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(32, 0.015, 0.045),
      trimMaterial,
    );
    stripe.position.set(0, 0.005, i);
    scene.add(stripe);
    worldInspector.register(stripe, {
      objectId: `arena-grid-z-${i}`,
      materialId: "material-grid",
      clonedMaterial: false,
    });
  }

  for (const box of ARENA_BOXES) {
    const component = structureDefinitions.get(box.id);
    if (box.id.startsWith("test-wall-north-panel-")) {
      wallPanelColliderIndexes.set(box.id, allColliders.length);
    }
    if (component && box.collidable !== false) structureColliderIndexes.set(allColliders.length, box.id);
    const mesh = createBox(
      box.id,
      box.position,
      box.size,
      box.materialId as WorldMaterialId,
      { collidable: box.collidable, blocksShots: box.blocksShots, clonedMaterial: !!component },
    );
    if (component) {
      structureVisuals.set(component.id, { mesh, base: mesh.material.color.clone() });
    }
    if (box.id.startsWith("test-wall-north-panel-")) {
      wallPanelVisuals.set(box.id, mesh);
      if (box.id === "test-wall-north-panel-0") {
        structureVisuals.set("test-wall-north", {
          mesh,
          base: mesh.material.color.clone(),
        });
      }
    }
  }

  for (const definition of TARGET_DEFS) {
    createTarget(
      definition.id,
      definition.x,
      definition.z,
      definition.id === "target-back"
        ? "material-target-gold"
        : "material-target-red",
      definition.weaponSlot,
    );
  }
}

function updateWallPanelVisual(snapshot: WallPanelSnapshot) {
  const mesh = wallPanelVisuals.get(snapshot.id);
  const colliderIndex = wallPanelColliderIndexes.get(snapshot.id);
  if (colliderIndex !== undefined) {
    physicsSandbox?.setStaticColliderEnabled(colliderIndex, snapshot.supported);
  }
  if (!mesh) return;
  const damage = 1 - snapshot.integrity / snapshot.maxIntegrity;
  mesh.material.color.setHex(
    snapshot.supported ? 0xc3b295 : 0x282421,
  );
  mesh.visible = snapshot.supported;
  if (damage > 0 && snapshot.supported) {
    mesh.material.color.lerp(damageColor, damage * 0.75);
  }
}

function updateStructureVisual(snapshot: StructuralSnapshot, createLocalDebris = false) {
  const visual = structureVisuals.get(snapshot.id);
  const definition = structureDefinitions.get(snapshot.id);
  if (!visual || !definition) {
    console.error(`Unknown structure component: ${snapshot.id}`);
    return;
  }
  const damage = 1 - snapshot.integrity / definition.maxIntegrity;
  visual.mesh.material.color.copy(visual.base).lerp(damageColor, damage * 0.75);
  if (visual.mesh.visible === snapshot.supported) return;
  visual.mesh.visible = snapshot.supported;
  const blockerIndex = shotBlockers.indexOf(visual.mesh);
  if (snapshot.supported && blockerIndex < 0) shotBlockers.push(visual.mesh);
  else if (!snapshot.supported && blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
  for (const [index, id] of structureColliderIndexes) {
    if (id !== snapshot.id) continue;
    physicsSandbox?.setStaticColliderEnabled(index, snapshot.supported);
    break;
  }
  if (!snapshot.supported && createLocalDebris && physicsDebris) {
    if (physicsDebris.spawn(definition)) createDebrisMesh(snapshot.id, true);
    else createCosmeticDebris(snapshot.id);
  }
}

function createDebrisMesh(id: string, blocking: boolean): THREE.Mesh {
  const visual = structureVisuals.get(id);
  if (!visual) throw new Error(`Missing structure visual: ${id}`);
  const mesh = new THREE.Mesh(visual.mesh.geometry, visual.mesh.material);
  mesh.position.copy(visual.mesh.position);
  mesh.quaternion.copy(visual.mesh.quaternion);
  scene.add(mesh);
  if (blocking) {
    const definition = structureDefinitions.get(id);
    if (!definition) throw new Error(`Unknown debris component: ${id}`);
    worldInspector.register(mesh, {
      objectId: `debris-${id}`,
      materialId: definition.materialId,
      clonedMaterial: true,
    });
    debrisMeshes.set(id, mesh);
    shotBlockers.push(mesh);
  }
  return mesh;
}

function createCosmeticDebris(id: string) {
  if (cosmeticDebris.length >= 64) return;
  cosmeticDebris.push({ mesh: createDebrisMesh(id, false), velocity: 0, remaining: 2 });
}

function removeDebris(id: string) {
  physicsDebris?.remove(id);
  const mesh = debrisMeshes.get(id);
  if (!mesh) return;
  const index = shotBlockers.indexOf(mesh);
  if (index >= 0) shotBlockers.splice(index, 1);
  worldInspector.unregister(mesh);
  scene.remove(mesh);
  debrisMeshes.delete(id);
}

function followDebris(snapshot: DebrisSnapshot) {
  if (!physicsDebris) return;
  if (!physicsDebris.body(snapshot.id)) {
    const component = structureDefinitions.get(snapshot.id);
    if (!component) throw new Error(`Unknown debris component: ${snapshot.id}`);
    if (!physicsDebris.spawn(component, true)) throw new Error("Server debris exceeds client body limit");
    physicsDebris.snap(snapshot);
    createDebrisMesh(snapshot.id, true);
  }
  physicsDebris.follow(snapshot);
}

function createTarget(
  id: string,
  x: number,
  z: number,
  materialId: WorldMaterialId,
  weaponSlot: TargetWeaponSlot,
) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const targetIndex = targets.length;
  const target: TargetState = {
    id,
    weaponSlot,
    root,
    baseX: x,
    baseZ: z,
    motionAxis: targetIndex === 3 ? "z" : "x",
    motionRange: targetIndex === 3 ? 0.65 : 1.8,
    motionSpeed: 0.9 + (targetIndex % 3) * 0.16,
    motionPhase: targetIndex * 1.7,
    health: 100,
    respawnTimer: 0,
    flashTimer: 0,
    fireCooldown: 0,
    hitLean: 0,
    hitKick: new THREE.Vector2(),
    parts: [],
  };
  targets.push(target);

  const rig = new TargetRig(
    {
      id,
      weaponSlot,
      bodyColor:
        materialId === "material-target-gold" ? 0xd6ac60 : 0xcf7955,
      accentColor:
        materialId === "material-target-gold" ? 0x49584d : 0x49584d,
    },
    (color) => toonMaterial(color).clone(),
  );
  root.add(rig.root);
  for (const mesh of rig.parts) {
    mesh.userData.target = target;
    if (!Array.isArray(mesh.material)) {
      mesh.userData.originalColor = (
        mesh.material as THREE.MeshToonMaterial
      ).color.clone();
    }
    const partName = mesh.name.slice(id.length + 1);
    worldInspector.register(mesh, {
      objectId: `${id}-${partName}`,
      materialId:
        partName === "head"
          ? "material-target-head"
          : partName.includes("arm") ||
              partName.includes("leg") ||
              partName.includes("foot")
            ? "material-target-stripe"
            : materialId,
      clonedMaterial: true,
    });
    addOutline(mesh, 0x28322f, 35);
    shotBlockers.push(mesh);
    target.parts.push(mesh as TargetPart);
  }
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

  const models = [carbine, sidekick];
  const flashes = [flash, sidekickFlash];
  {
    const launcher = new THREE.Group();
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.72, 10),
      toonMaterial(0x596a50),
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.frustumCulled = false;
    launcher.add(barrel);
    addOutline(barrel);
    makeGunPart(launcher, [0.2, 0.17, 0.32], [0, -0.07, 0.16], 0x394842);
    makeGunPart(
      launcher,
      [0.12, 0.22, 0.14],
      [0, -0.22, 0.16],
      0x8a674e,
      [-0.2, 0, 0],
    );
    makeGunPart(launcher, [0.1, 0.06, 0.1], [0, 0.16, -0.15], 0xe7a16d);
    launcher.scale.setScalar(0.82);
    launcher.position.set(0.42, -0.25, -0.82);
    launcher.visible = false;
    weaponHolder.add(launcher);
    const launcherFlash = flash.clone();
    launcherFlash.position.z = -0.4;
    launcher.add(launcherFlash);
    models.push(launcher);
    flashes.push(launcherFlash);
  }

  return { models, flashes };
}

const { models: weaponModels, flashes } = buildWeaponModels();

function updateHud() {
  gameHud.update({
    weapon: weaponSystem.getActive(),
    health: playerHealth.health,
    maxHealth: playerHealth.maxHealth,
    aimHeld,
    pointerLocked,
    dead: playerHealth.dead,
  });
}

function setToast(message: string, duration = 1.3, detail = "") {
  gameHud.showToast(message, duration, detail);
}

function startReload() {
  if (!weaponSystem.startReload()) {
    return;
  }
  fireHeld = false;
  updateHud();
}

function setWeapon(index: number) {
  if (!weaponSystem.switchWeapon(index)) return;
  weaponModels.forEach((model, modelIndex) => {
    model.visible = modelIndex === weaponSystem.getActiveIndex();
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

function launchPhysicsProjectile(
  kind: ProjectileKind,
  damage = 0,
  origin = camera.position,
  direction = camera.getWorldDirection(new THREE.Vector3()),
  shooterIndex?: number,
): boolean {
  if (!physicsCombat) throw new Error("Physics combat is not initialized");
  const projectile = physicsCombat.launch(
    kind,
    origin,
    direction,
    damage,
    shooterIndex,
  );
  if (!projectile) {
    setToast("PROJECTILE LIMIT REACHED");
    return false;
  }
  const mesh = new THREE.Mesh(projectileGeometry, projectileMaterials[kind]);
  mesh.scale.setScalar(
    kind === "bullet" ? 0.045 : kind === "grenade" ? 0.18 : 0.16,
  );
  mesh.position.copy(origin);
  scene.add(mesh);
  projectileVisuals.set(projectile, { mesh, previous: origin.clone() });
  return true;
}

function showExplosion(position: { x: number; y: number; z: number }) {
  const mesh = new THREE.Mesh(
    projectileGeometry,
    new THREE.MeshBasicMaterial({
      color: 0xffad39,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  mesh.position.set(position.x, position.y, position.z);
  scene.add(mesh);
  explosions.push({ mesh, timer: 0.35 });
}

function handleExplosion(position: { x: number; y: number; z: number }) {
  if (!physicsCombat) throw new Error("Physics combat is not initialized");
  showExplosion(position);
  if (network?.status !== "online" && physicsDebris) {
    for (const snapshot of physicsDebris.snapshots()) {
      const body = physicsDebris.body(snapshot.id);
      if (!body) throw new Error(`Missing debris body: ${snapshot.id}`);
      const point = body.translation();
      const strength = physicsCombat.blastStrength(position, point, body);
      if (strength <= 0) continue;
      const x = point.x - position.x;
      const y = point.y - position.y;
      const z = point.z - position.z;
      const length = Math.hypot(x, y, z);
      const force = 6 * strength;
      body.applyImpulse(length < 0.001 ? { x: 0, y: force, z: 0 } :
        { x: x * force / length, y: y * force / length, z: z * force / length }, true);
    }
  }
  const structuralHits = network?.status === "online" ? [] :
    structuralBlastHits(position, ARENA_STRUCTURE.components, localStructure.snapshot(), (id, point) => {
      const handle = structureHandlesById.get(id);
      if (handle === undefined) throw new Error(`Missing structure collider: ${id}`);
      return physicsCombat!.blastStrength(position, point, undefined, handle) > 0;
    });
  for (const target of targets) {
    if (!target.root.visible) continue;
    const point = target.root.position
      .clone()
      .add(new THREE.Vector3(0, 1.2, 0));
    const strength = physicsCombat.blastStrength(position, point);
    if (strength > 0)
      damageTarget(target, Math.max(1, Math.round(100 * strength)));
  }
  if (!playerHealth.dead) {
    const body = playerBody();
    const strength = physicsCombat.blastStrength(position, {
      x: body.x,
      y: body.y + body.height / 2,
      z: body.z,
    });
    if (strength > 0) damagePlayer(Math.max(1, Math.round(100 * strength)));
  }
  if (structuralHits.length) {
    for (const snapshot of localStructure.applyDamages(structuralHits)) updateStructureVisual(snapshot, true);
    for (const hit of structuralHits) {
      const component = ARENA_STRUCTURE.components.find((candidate) => candidate.id === hit.id);
      if (!component) continue;
      const [x, y, z] = component.position;
      const [sx, sy, sz] = component.size;
      const point = {
        x: Math.max(x - sx / 2, Math.min(position.x, x + sx / 2)),
        y: Math.max(y - sy / 2, Math.min(position.y, y + sy / 2)),
        z: Math.max(z - sz / 2, Math.min(position.z, z + sz / 2)),
      };
      for (const panel of localWallPanels.applyBlast(hit.id, point, hit.damage)) {
        updateWallPanelVisual(panel);
      }
    }
  }
}

function fireWeapon() {
  if (physicsCombat && !physicsCombat.canLaunch &&
      !(network?.status === "online" && weaponSystem.getActiveIndex() === GRENADE_LAUNCHER_INDEX)) {
    setToast("PROJECTILE LIMIT REACHED");
    return;
  }
  if (!pointerLocked || !weaponSystem.fire()) {
    const weapon = weaponSystem.getActive();
    if (
      weapon.reloadTimer === 0 &&
      weapon.ammo === 0 &&
      weapon.reserveAmmo > 0
    ) {
      startReload();
    } else if (weapon.ammo === 0 && weapon.reserveAmmo === 0) {
      setToast("OUT OF AMMO");
    }
    return;
  }

  const weapon = weaponSystem.getActive();
  recoil = 1;
  flashes[flashWeaponIndex].visible = false;
  flashTimer = 0.055;
  flashWeaponIndex = weaponSystem.getActiveIndex();
  flashes[weaponSystem.getActiveIndex()].visible = true;

  const isLauncher = weaponSystem.getActiveIndex() === GRENADE_LAUNCHER_INDEX;
  if (network?.status === "online" && isLauncher) {
    const direction = camera.getWorldDirection(new THREE.Vector3());
    network.sendExplosive({ kind: "impactGrenade", origin: camera.position, direction });
    updateHud();
    return;
  }
  // Online, the server resolves hitscan damage; the local projectile only pushes boxes.
  if (network?.status === "online" && !isLauncher) {
    const aim = new THREE.Vector3();
    camera.getWorldDirection(aim);
    network.sendShot({
      weapon: weaponSystem.getActiveIndex(),
      origin: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
      direction: { x: aim.x, y: aim.y, z: aim.z },
    });
  }

  launchPhysicsProjectile(isLauncher ? "impactGrenade" : "bullet", weapon.damage);
  updateHud();
}

function damageTarget(
  target: TargetState,
  damage: number,
  hitDirection: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 },
) {
  // Online, target health belongs to the server.
  if (network?.status === "online") return;
  target.health -= damage;
  target.flashTimer = 0.12;
  const directionLength = Math.hypot(hitDirection.x, hitDirection.y, hitDirection.z);
  if (directionLength > 0.001) {
    target.hitKick.set(
      -hitDirection.z / directionLength,
      hitDirection.x / directionLength,
    );
    target.hitLean = Math.min(0.18, target.hitLean + 0.08);
  }
  target.parts.forEach((part) => {
    part.material.color.setHex(0xf3e596);
  });

  hitMarker.classList.add("is-visible");
  hitMarkerTimer = 0.16;
  setToast(
    target.health <= 0 ? "TARGET DOWN" : "CONFIRMED HIT",
    1.3,
    `DAMAGE ${damage} — ${Math.max(0, target.health)} HP LEFT`,
  );

  if (target.health <= 0) {
    ragdollSystem?.spawn(
      target.id,
      "target",
      { x: target.root.position.x, y: 0, z: target.root.position.z },
      { x: 0, y: 0, z: 0 },
      target.weaponSlot,
    );
    target.health = 100;
    target.respawnTimer = TARGET_RULES.respawnSeconds;
    target.root.visible = false;
  }
}

function fireAtPlayer(target: TargetState) {
  const startPos = target.root.position.clone();
  startPos.y = 1.85;

  const direction = targetShotDirection(
    startPos,
    playerBody(),
    (Math.random() - 0.5) * TUNING.targetShots.aimSpread,
  );
  launchPhysicsProjectile(
    "enemyBullet",
    10 + Math.floor(Math.random() * 16),
    startPos,
    direction,
    targets.indexOf(target),
  );
}

function playerBody() {
  return {
    x: player.position.x,
    y: player.position.y,
    z: player.position.z,
    radius: TUNING.player.radius,
    height: player.isCrouching
      ? TUNING.player.crouchHeight
      : TUNING.player.standingHeight,
  };
}

function damagePlayer(damage: number, fromServer = false) {
  // While connected, only the server decides damage to the player.
  if (network?.status === "online" && !fromServer) return;
  if (devInvincible && network?.status !== "online") return;
  if (!playerHealth.damage(damage)) return;
  playerDamageFlashTimer = 0.15;
  setToast(`DAMAGE TAKEN — ${damage} HP`);
  if (playerHealth.dead) {
    killPlayer();
  }
  updateHud();
}

function killPlayer() {
  browserInput.keys.clear();
  fireHeld = false;
  aimHeld = false;
  ragdollSystem?.spawn(
    "local-player",
    "player",
    { x: player.position.x, y: player.position.y, z: player.position.z },
    { x: 0, y: 0, z: 0 },
  );
  physicsCombat?.clearEnemyProjectiles();
  physicsGrab?.drop();
  physicsPlayer?.setEnabled(false);
  setToast("PLAYER DOWN");
}

function respawnPlayer(
  position: { x: number; y: number; z: number } = player.spawnPoint,
) {
  ragdollSystem?.remove("local-player");
  player.position.set(position.x, position.y, position.z);
  player.velocity.set(0, 0, 0);
  player.verticalVelocity = 0;
  player.grounded = true;
  physicsPlayer?.teleport(player.position);
  physicsPlayer?.setEnabled(true);
  updatePlayer(0);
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
  const forwardInput =
    Number(browserInput.keys.has("KeyW")) -
    Number(browserInput.keys.has("KeyS"));
  const sideInput =
    Number(browserInput.keys.has("KeyD")) -
    Number(browserInput.keys.has("KeyA"));
  const inputLength = Math.hypot(forwardInput, sideInput) || 1;
  const forward = forwardInput / inputLength;
  const side = sideInput / inputLength;

  const moving = forwardInput !== 0 || sideInput !== 0;
  const crouchRequested =
    browserInput.keys.has("ControlLeft") ||
    browserInput.keys.has("ControlRight");
  if (!physicsPlayer) throw new Error("Physics player is not initialized");
  player.isCrouching = crouchRequested || !physicsPlayer.canStand(TUNING.player.standingHeight);
  const playerHeight = player.isCrouching
    ? TUNING.player.crouchHeight
    : TUNING.player.standingHeight;
  const speed = player.isCrouching
    ? TUNING.player.crouchSpeed
    : browserInput.keys.has("ShiftLeft") ||
      browserInput.keys.has("ShiftRight")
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
  player.verticalVelocity -= TUNING.player.gravity * delta;
  const movement = physicsPlayer.move(
    {
      x: player.velocity.x * delta,
      y: player.verticalVelocity * delta,
      z: player.velocity.z * delta,
    },
    playerHeight,
  );
  player.position.set(movement.feet.x, movement.feet.y, movement.feet.z);
  player.grounded = movement.grounded;
  if (movement.grounded || movement.hitCeiling) player.verticalVelocity = 0;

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

function removeServerProjectile(id: string) {
  const projectile = serverProjectiles.get(id);
  if (!projectile) return;
  scene.remove(projectile.mesh);
  serverProjectiles.delete(id);
}

/** While online, the server owns target motion, health and shots; the client only draws them. */
function updateServerTargets(delta: number) {
  const follow = Math.min(1, delta * 14);
  for (const target of targets) {
    target.hitLean *= Math.pow(0.06, delta);
    target.hitKick.multiplyScalar(Math.pow(0.08, delta));
    target.root.rotation.x = target.hitLean * target.hitKick.y;
    target.root.rotation.z = target.hitLean * target.hitKick.x;
    const snapshot = serverTargets.get(target.id);
    if (!snapshot) continue;
    if (!target.root.visible && snapshot.alive) {
      target.root.visible = true;
      restoreTargetColors(target);
      ragdollSystem?.remove(target.id);
    }
    if (target.root.visible !== snapshot.alive) target.root.visible = snapshot.alive;
    target.root.position.x += (snapshot.x - target.root.position.x) * follow;
    target.root.position.z += (snapshot.z - target.root.position.z) * follow;
    if (target.flashTimer > 0) {
      target.flashTimer -= delta;
      if (target.flashTimer <= 0) restoreTargetColors(target);
    }
  }
  for (const projectile of serverProjectiles.values()) {
    projectile.mesh.position.lerp(projectile.goal, Math.min(1, delta * 20));
  }
  for (const projectile of serverExplosives.values()) {
    projectile.mesh.position.lerp(projectile.goal, Math.min(1, delta * 20));
  }
}

function updateTargets(delta: number) {
  if (network?.status === "online") {
    updateServerTargets(delta);
    return;
  }
  targetMotionTime += delta;
  for (const target of targets) {
    target.hitLean *= Math.pow(0.06, delta);
    target.hitKick.multiplyScalar(Math.pow(0.08, delta));
    target.root.rotation.x = target.hitLean * target.hitKick.y;
    target.root.rotation.z = target.hitLean * target.hitKick.x;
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
        ragdollSystem?.remove(target.id);
        target.fireCooldown = 0.5;
      }
    } else if (target.flashTimer > 0) {
      target.flashTimer -= delta;
      if (target.flashTimer <= 0) restoreTargetColors(target);
    }

    if (
      target.root.visible &&
      !playerHealth.dead &&
      !performanceMonitor.isBenchmarking
    ) {
      target.fireCooldown -= delta;
      if (target.fireCooldown <= 0) {
        fireAtPlayer(target);
        target.fireCooldown = 2.5 + Math.random() * 1.5;
      }
    }
  }
}

function updateTransientEffects(delta: number) {
  for (let i = cosmeticDebris.length - 1; i >= 0; i -= 1) {
    const debris = cosmeticDebris[i];
    debris.remaining -= delta;
    debris.velocity -= 9.81 * delta;
    debris.mesh.position.y += debris.velocity * delta;
    debris.mesh.rotation.x += delta;
    if (debris.remaining <= 0) {
      scene.remove(debris.mesh);
      cosmeticDebris.splice(i, 1);
    }
  }
  if (flashTimer > 0) {
    flashTimer -= delta;
    if (flashTimer <= 0) flashes[flashWeaponIndex].visible = false;
  }
  if (hitMarkerTimer > 0) {
    hitMarkerTimer -= delta;
    if (hitMarkerTimer <= 0) hitMarker.classList.remove("is-visible");
  }
  gameHud.updateTransientEffects(delta);

  if (playerDamageFlashTimer > 0) {
    playerDamageFlashTimer -= delta;
    const opacity = Math.max(0, playerDamageFlashTimer / 0.15);
    game.style.boxShadow = `inset 0 0 60px rgba(255, 0, 0, ${opacity * 0.4})`;
    if (playerDamageFlashTimer <= 0) {
      game.style.boxShadow = "";
    }
  }

  if (
    pointerLocked &&
    !performanceMonitor.isBenchmarking &&
    playerHealth.dead
  ) {
    const spawn =
      physicsPlayer && playerHealth.respawnTimer <= delta
        ? physicsPlayer.findSpawn(
            player.spawnPoint,
            TUNING.player.standingHeight,
          )
        : undefined;
    const serverRespawn = network?.status === "online";
    const respawned = playerHealth.update(
      delta,
      !serverRespawn && (!physicsPlayer || spawn !== undefined),
    );
    const countdownSeconds = Math.ceil(playerHealth.respawnTimer);
    if (respawned) {
      respawnPlayer(spawn ?? player.spawnPoint);
      respawnStatus.hidden = true;
    } else {
      respawnStatus.textContent =
        countdownSeconds > 0
          ? `RESPAWNING IN ${countdownSeconds}S`
          : serverRespawn
            ? "RESPAWNING..."
            : "SPAWN BLOCKED";
      respawnStatus.hidden = false;
    }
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
  for (let i = explosions.length - 1; i >= 0; i -= 1) {
    const explosion = explosions[i];
    explosion.timer -= delta;
    const progress = 1 - Math.max(0, explosion.timer) / 0.35;
    explosion.mesh.scale.setScalar(0.3 + progress * 2.2);
    explosion.mesh.material.opacity = (1 - progress) * 0.7;
    if (explosion.timer <= 0) {
      scene.remove(explosion.mesh);
      explosion.mesh.material.dispose();
      explosions.splice(i, 1);
    }
  }
}

function updateWeapon(delta: number) {
  grenadeCooldown = Math.max(0, grenadeCooldown - delta);
  const wasReloading = weaponSystem.getActive().reloadTimer > 0;
  weaponSystem.update(delta);
  if (wasReloading && weaponSystem.getActive().reloadTimer === 0) updateHud();
  if (fireHeld && weaponSystem.getActiveIndex() === 0) fireWeapon();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  resizeThreeViewport(camera, renderer, width, height);
}

function requestPointerLock() {
  if (!physicsReady) return;
  browserInput.requestPointerLock();
}

function clearInspection() {
  worldInspector.setHeld(false);
  inspectionReadout.hidden = true;
  inspectionReadout.textContent = "";
}

browserInput = new BrowserInputAdapter(
  canvas,
  playButton,
  document,
  window,
  {
    onRequestPointerLock: requestPointerLock,
    onPointerLockChange: (locked) => {
      pointerLocked = locked;
      game.classList.toggle("is-playing", pointerLocked);
      game.classList.toggle("is-paused", !pointerLocked);
      pauseBanner.setAttribute("aria-hidden", String(pointerLocked));
      if (!pointerLocked) {
        fireHeld = false;
        aimHeld = false;
        browserInput.keys.clear();
        clearInspection();
        performanceMonitor.cancelBenchmark();
        gameMenu.openPauseMenu();
      }
      updateHud();
    },
    onPointerLockError: () => setToast("MOUSE CAPTURE UNAVAILABLE"),
    onMouseMove: (movementX, movementY) => {
      if (!pointerLocked || playerHealth.dead || performanceMonitor.isBenchmarking)
        return;
      player.yaw += movementX * TUNING.player.mouseSensitivity;
      player.pitch -= movementY * TUNING.player.mouseSensitivity;
      player.pitch = THREE.MathUtils.clamp(
        player.pitch,
        -TUNING.player.maxPitch,
        TUNING.player.maxPitch,
      );
    },
    onMouseDown: (button) => {
      if (!pointerLocked || playerHealth.dead || performanceMonitor.isBenchmarking)
        return;
      if (button === 0) {
        fireHeld = true;
        fireWeapon();
      }
      if (button === 2) {
        aimHeld = true;
        updateHud();
      }
    },
    onMouseUp: (button) => {
      if (button === 0) fireHeld = false;
      if (button === 2) {
        aimHeld = false;
        updateHud();
      }
    },
    onKeyDown: (event) => {
  if (event.code === "Escape") {
    gameMenu.openPauseMenu();
    if (pointerLocked) document.exitPointerLock();
    return;
  }
  if (!pointerLocked) return;
  if (playerHealth.dead) return;
  if (event.code === "KeyB" && !event.repeat) {
    if (performanceMonitor.isBenchmarking) {
      performanceMonitor.cancelBenchmark();
    } else {
      browserInput.keys.clear();
      fireHeld = false;
      aimHeld = false;
      clearInspection();
      updateHud();
      performanceMonitor.startBenchmark(performance.now());
    }
    return;
  }
  if (performanceMonitor.isBenchmarking) return;
  if (["Space", "ControlLeft", "ControlRight"].includes(event.code)) {
    event.preventDefault();
  }

  if (event.repeat) return;

  if (event.code === "KeyI") {
    worldInspector.setHeld(true);
  } else if (event.code === "Space" && player.grounded) {
    player.verticalVelocity = TUNING.player.jumpStrength;
    player.grounded = false;
  } else if (event.code === "KeyE" && physicsGrab && network?.status === "online") {
    if (heldServerBox() !== undefined) {
      network.sendRelease();
    } else {
      const index = findPickupTarget(camera, shotBlockers, physicsMeshes, 2.8);
      if (index === undefined || !physicsSandbox) setToast("NO BOX IN REACH");
      else network.sendGrab(physicsSandbox.boxIds[index]);
    }
  } else if (event.code === "KeyE" && physicsGrab) {
    if (physicsGrab.drop()) {
      setToast("BOX DROPPED");
    } else {
      const index = findPickupTarget(camera, shotBlockers, physicsMeshes, 2.8);
      if (index === undefined) {
        setToast("NO BOX IN REACH");
      } else {
        physicsGrab.pickup(index);
        setToast("BOX HELD — E DROP / G THROW");
      }
    }
  } else if (event.code === "KeyK" && physicsSandbox) {
    if (network?.status === "online") setToast("STRESS BOXES ARE OFFLINE ONLY");
    else spawnStressBatch();
  } else if (event.code === "KeyL" && physicsSandbox) {
    clearStressBoxes();
  } else if (event.code === "KeyG" && physicsGrab && physicsCombat) {
    const direction = camera.getWorldDirection(new THREE.Vector3());
    if (network?.status === "online" && heldServerBox() !== undefined) {
      network.sendThrow(direction);
      setToast("BOX THROWN");
    } else if (physicsGrab.throw(direction)) {
      setToast("BOX THROWN");
    } else if (grenadeCooldown > 0) {
      setToast("GRENADE RECHARGING");
    } else if (network?.status === "online") {
      network.sendExplosive({ kind: "grenade", origin: camera.position, direction });
      grenadeCooldown = 1.2;
      setToast("GRENADE THROWN");
    } else if (launchPhysicsProjectile("grenade")) {
      grenadeCooldown = 1.2;
      setToast("GRENADE THROWN");
    }
  } else if (event.code === "KeyR") {
    startReload();
  } else if (event.code === "Digit1") {
    setWeapon(0);
  } else if (event.code === "Digit2") {
    setWeapon(1);
  } else if (event.code === "Digit3" && physicsCombat) {
    setWeapon(GRENADE_LAUNCHER_INDEX);
  }
    },
    onKeyUp: (event) => {
      browserInput.keys.delete(event.code);
      if (event.code === "KeyI") clearInspection();
    },
    onBlur: () => {
      fireHeld = false;
      aimHeld = false;
      browserInput.keys.clear();
      clearInspection();
      performanceMonitor.cancelBenchmark();
      updateHud();
    },
    onResize: resize,
  },
);

remotePlayers = new RemotePlayers(scene, (color) =>
  toonMaterial(color).clone(),
);
void network?.connect();
buildArena();
resize();
updateHud();

let previousTime = performance.now();
function animate(now: number) {
  requestAnimationFrame(animate);
  performanceMonitor.sample(now);
  gameMenu.updateDiagnostics(
    performanceReadout.textContent ?? "FPS --",
    physicsReadout.textContent ??
      "PHYSICS LOADING",
  );
  const delta = Math.min((now - previousTime) / 1000, 0.05);
  previousTime = now;
  remotePlayers?.update(performance.now() / 1000);
  ragdollSystem?.update(delta);
  if (network) {
    const simulated = network.simulated
      ? ` · SIM ${netConditions.latencyMs}ms +${netConditions.jitterMs} ${Math.round(netConditions.loss * 100)}% LOSS`
      : "";
    const text =
      networkLabel(
        network.status,
        network.remotePlayerCount,
        networkDetail,
        network.localState,
      ) + simulated;
    if (text !== networkText) {
      networkText = text;
      networkReadout.textContent = text;
      networkReadout.dataset.status = network.status;
      networkReadout.hidden = false;
    }
  }
  network?.update(delta, {
    x: player.position.x,
    y: player.position.y,
    z: player.position.z,
    yaw: player.yaw,
    pitch: player.pitch,
  });
  if (pointerLocked) {
    if (physicsSandbox) {
      const timestep = physicsSandbox.world.timestep;
      const networked = network?.status === "online";
      if (networked !== boxesNetworked) {
        boxesNetworked = networked;
        physicsGrab?.drop();
        physicsSandbox.setNetworked(networked);
      }
      if (networked) followServerBoxes(delta);
      physicsCombat?.setPaused(performanceMonitor.isBenchmarking);
      physicsSandbox.step(
        delta,
        () => {
          targets.forEach((target, index) => {
            physicsCombat?.updateTarget(
              index,
              target.root.position,
              target.root.visible,
            );
          });
          if (!performanceMonitor.isBenchmarking && !playerHealth.dead) {
            updatePlayer(timestep);
          }
          if (physicsGrab?.heldIndex !== undefined) {
            const direction = camera.getWorldDirection(new THREE.Vector3());
            const anchor = camera.position
              .clone()
              .addScaledVector(direction, 2);
            if (!physicsGrab.update(anchor, camera.position))
              setToast("BOX OUT OF REACH");
          }
        },
        () => {
          physicsCombat?.afterStep(timestep);
          if (!networked && physicsDebris) {
            for (const id of physicsDebris.step(timestep)) removeDebris(id);
          }
        },
        physicsCombat?.events,
        physicsCombat?.hooks,
      );
      physicsSandbox.bodies.forEach((body, index) => {
        const position = body.translation();
        const rotation = body.rotation();
        physicsMeshes[index].position.set(position.x, position.y, position.z);
        physicsMeshes[index].quaternion.set(
          rotation.x,
          rotation.y,
          rotation.z,
          rotation.w,
        );
      });
      for (const [id, mesh] of debrisMeshes) {
        const body = physicsDebris?.body(id);
        if (!body) throw new Error(`Missing debris body: ${id}`);
        const position = body.translation();
        const rotation = body.rotation();
        mesh.position.set(position.x, position.y, position.z);
        mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      }
      for (const [projectile, visual] of projectileVisuals) {
        const position = projectile.body.translation();
        visual.mesh.position.set(position.x, position.y, position.z);
        if (
          projectile.kind === "bullet" &&
          visual.previous.distanceToSquared(visual.mesh.position) > 0.0001
        ) {
          createTracer(visual.previous, visual.mesh.position);
        }
        visual.previous.copy(visual.mesh.position);
      }
    }
    if (!playerHealth.dead) updateWeapon(delta);
    updateTargets(delta);
  }
  updateTransientEffects(delta);
  if (pointerLocked) updatePhysicsReadout(delta);
  if (worldInspector.isHeld) {
    if (
      !pointerLocked ||
      playerHealth.dead ||
      performanceMonitor.isBenchmarking
    ) {
      clearInspection();
    } else {
      const details = worldInspector.inspect(camera);
      inspectionReadout.hidden = false;
      inspectionReadout.textContent = details
        ? `OBJECT  ${details.objectId}\nMATERIAL  ${details.materialId} (${details.clonedMaterial ? "clone" : "cached / shared"})`
        : "NO WORLD OBJECT";
    }
  }
  renderer.render(scene, camera);
}

const STRESS_BATCH_SIZE = 25;
let stressBatches = 0;
let physicsReadoutTimer = 0;

const boxGoal = new THREE.Vector3();
const boxGoalRotation = new THREE.Quaternion();

/** Smooths box meshes toward server snapshots and moves the local obstacle bodies with them. */
function followServerBoxes(delta: number) {
  if (!physicsSandbox) return;
  const follow = Math.min(1, delta * 18);
  for (let index = 0; index < physicsSandbox.baseBoxCount; index += 1) {
    const snapshot = serverBoxes.get(physicsSandbox.boxIds[index]);
    if (!snapshot) continue;
    const mesh = physicsMeshes[index];
    mesh.position.lerp(boxGoal.set(snapshot.x, snapshot.y, snapshot.z), follow);
    mesh.quaternion.slerp(boxGoalRotation.set(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw), follow);
    const body = physicsSandbox.bodies[index];
    body.setNextKinematicTranslation(mesh.position);
    body.setNextKinematicRotation(mesh.quaternion);
  }
}

/** Index of the box the local player holds on the server, if any. */
function heldServerBox(): number | undefined {
  const localId = network?.localId;
  if (!physicsSandbox || !localId) return undefined;
  const index = physicsSandbox.boxIds.findIndex((id) => serverBoxes.get(id)?.holder === localId);
  return index < 0 ? undefined : index;
}

function addPhysicsMesh(index: number) {
  if (!physicsSandbox) throw new Error("Physics sandbox is not initialized");
  const position = physicsSandbox.bodies[index].translation();
  const size = physicsSandbox.boxSizes[index];
  physicsMeshes.push(
    createBox(
      physicsSandbox.boxIds[index],
      [position.x, position.y, position.z],
      [size, size, size],
      physicsSandbox.boxMaterials[index] as WorldMaterialId,
      { collidable: false, blocksShots: true },
    ),
  );
}

function spawnStressBatch() {
  if (!physicsSandbox || !physicsCombat) return;
  const height = 6 + (stressBatches % 4) * 0.8;
  let added = 0;
  for (let i = 0; i < STRESS_BATCH_SIZE; i += 1) {
    const x = ((i % 5) - 2) * 0.7;
    const z = -6 + (Math.floor(i / 5) - 2) * 0.7;
    if (!physicsSandbox.addStressBox({ x, y: height, z })) break;
    const index = physicsSandbox.bodies.length - 1;
    physicsCombat.registerBox(index);
    addPhysicsMesh(index);
    added += 1;
  }
  stressBatches += 1;
  setToast(
    added === 0 ? "STRESS BOX LIMIT REACHED" : `+${added} STRESS BOXES`,
    1.3,
    `${physicsSandbox.stressBoxCount} / ${MAX_STRESS_BOXES}`,
  );
}

function clearStressBoxes() {
  if (!physicsSandbox || !physicsCombat) return;
  const first = physicsSandbox.baseBoxCount;
  if (physicsGrab?.heldIndex !== undefined && physicsGrab.heldIndex >= first) {
    physicsGrab.drop();
  }
  physicsCombat.forgetBoxesFrom(first);
  const removed = physicsSandbox.removeStressBoxes();
  for (const mesh of physicsMeshes.splice(first)) {
    scene.remove(mesh);
    worldInspector.unregister(mesh);
    const blockerIndex = shotBlockers.indexOf(mesh);
    if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
    mesh.geometry.dispose();
    for (const child of mesh.children) {
      if (child instanceof THREE.LineSegments) child.geometry.dispose();
    }
  }
  stressBatches = 0;
  setToast("STRESS BOXES CLEARED", 1.3, `${removed} REMOVED`);
}

function updatePhysicsReadout(delta: number) {
  if (!physicsSandbox) return;
  physicsReadoutTimer += delta;
  if (physicsReadoutTimer < 0.5) return;
  physicsReadoutTimer = 0;
  const stats = physicsSandbox.takeStepStats();
  const readout =
    `PHYSICS ${stats.averageMs.toFixed(2)} ms/step (max ${stats.maxMs.toFixed(2)}) · ` +
    `${physicsSandbox.bodies.length} boxes · K +${STRESS_BATCH_SIZE} / L CLEAR`;
  physicsReadout.textContent = readout;
  gameMenu.updateDiagnostics(
    performanceReadout.textContent ?? "FPS --",
    readout,
  );
}

async function start() {
  {
    const { createPhysicsSandbox } = await import("./game/physicsSandbox");
    const { PhysicsPlayer } = await import("./game/physicsPlayer");
    const { PhysicsGrab } = await import("./game/physicsGrab");
    const { PhysicsCombat } = await import("./game/physicsCombat");
    const { PhysicsDebris } = await import("./game/physicsDebris");
    const { RagdollSystem } = await import("./game/ragdoll");
    physicsSandbox = await createPhysicsSandbox(allColliders);
    physicsDebris = new PhysicsDebris(physicsSandbox.world);
    ragdollSystem = new RagdollSystem(physicsSandbox.world, scene);
    for (const snapshot of serverDebris.values()) followDebris(snapshot);
    for (const snapshot of pendingLocalDebris) {
      followDebris(snapshot);
      physicsDebris.setLocal(snapshot.id);
    }
    pendingLocalDebris = [];
    for (const [index, id] of structureColliderIndexes) {
      const collider = physicsSandbox.staticColliders[index];
      if (!collider) throw new Error(`Missing collider for structure component: ${id}`);
      structureHandlesById.set(id, collider.handle);
      const visual = structureVisuals.get(id);
      if (!visual) throw new Error(`Missing structure visual: ${id}`);
      physicsSandbox.setStaticColliderEnabled(index, visual.mesh.visible);
    }
    physicsGrab = new PhysicsGrab(physicsSandbox.bodies);
    physicsPlayer = new PhysicsPlayer(
      physicsSandbox.world,
      player.position,
      TUNING.player.radius,
      TUNING.player.standingHeight,
      (handle) => physicsSandbox!.isColliderEnabled(handle),
    );
    physicsCombat = new PhysicsCombat(
      physicsSandbox.world,
      physicsSandbox.bodies,
      (index, damage, direction) => {
        const target = targets[index];
        if (target.root.visible) damageTarget(target, damage, direction);
      },
      handleExplosion,
      (projectile, position) => {
        const visual = projectileVisuals.get(projectile);
        if (!visual) throw new Error("Missing projectile visual");
        if (projectile.kind === "bullet") {
          createTracer(
            visual.previous,
            new THREE.Vector3(position.x, position.y, position.z),
          );
        }
        scene.remove(visual.mesh);
        projectileVisuals.delete(projectile);
      },
      (index) => {
        if (physicsGrab?.heldIndex === index) physicsGrab.drop();
      },
      (colliderHandle, damage) => {
        if (!playerHealth.dead && physicsPlayer?.isCollider(colliderHandle))
          damagePlayer(damage);
      },
      ({ index, impulse, speedChange }) => {
        if (network?.status === "online") return;
        setToast(
          "BOX HIT",
          1.3,
          `${physicsSandbox?.boxIds[index] ?? "BOX"} — IMPULSE ${impulse.toFixed(2)} N·s / +${speedChange.toFixed(1)} M/S`,
        );
      },
      undefined,
      (handle) => physicsSandbox!.isColliderEnabled(handle),
    );
    updatePlayer(0);
    for (const target of targets) physicsCombat.addTarget(target.root.position);
    for (let index = 0; index < physicsSandbox.bodies.length; index += 1) {
      addPhysicsMesh(index);
    }
    physicsReadout.hidden = false;
    getElement<HTMLElement>("#physics-pickup-hint").hidden = false;
    getElement<HTMLElement>("#physics-throw-hint").hidden = false;
    getElement<HTMLElement>("#physics-launcher-hint").hidden = false;
    getElement<HTMLElement>("#physics-stress-hint").hidden = false;
    physicsStatus.textContent =
      "PHYSICS SANDBOX: E PICK UP / DROP, G THROW BOX OR GRENADE, 3 GRENADE LAUNCHER.";
    physicsReady = true;
    playButton.disabled = false;
  }
  previousTime = performance.now();
  requestAnimationFrame(animate);
}

void start().catch((error: unknown) => {
  console.error("Failed to start physics sandbox", error);
  physicsStatus.hidden = false;
  physicsStatus.textContent =
    "PHYSICS SANDBOX FAILED TO LOAD. CHECK THE CONSOLE.";
});
