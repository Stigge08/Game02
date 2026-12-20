import { currentEditorPreview } from "./presentation/editorPlaytest.js";
import { setGrassContacts } from "./adapters/rendering/three/vegetationWind.js";
import { bindTerrainQuality, updateTerrainDetail } from "./adapters/rendering/three/terrainDecoration.js";
import { WaterContact, WATER_MOVEMENT, type SwimInput } from "../shared/waterMovement.js";
import * as THREE from "three";
import type { BoxCollider } from "./game/collision";
import { WeaponSystem, type WeaponConfig } from "./game/weapon";
import { getLauncher, getPrimaryWeapon, GRENADE_LAUNCHER_INDEX, LAUNCHER_CATALOGUE, PERSONAL_WEAPONS, PRIMARY_WEAPONS, STICKY_BOMB_INDEX } from "../shared/weapons";
import { SoldierClassSelection } from "./presentation/classSelection";
import { getSoldierClassDefinition } from "../shared/soldierClasses";
import { SpotMarkers } from "./presentation/spotMarkers";
import { PUNCH } from "../shared/melee";
import { samplePunch } from "./game/ragdollAnimation";
import { equippedBombKind, getBuiltInSoldierToolOption, type BuiltInSoldierToolOptionId } from "../shared/soldierLoadouts";
import { ClassEquipmentControls } from "./game/classEquipmentControls";
import { ClassEquipmentView } from "./presentation/classEquipmentView";
import { SupplyPackVisuals } from "./adapters/rendering/three/supplyPackVisuals";
import { createSupplyStationDetails } from "./adapters/rendering/three/supplyStationModel";
import { SupplyTransferEffects } from "./adapters/rendering/three/supplyTransferEffects";
import { ExplosionEffects } from "./adapters/rendering/three/explosionEffects";
import { SurfaceImpacts } from "./adapters/rendering/three/surfaceImpacts";
import { FireEffect } from "./adapters/rendering/three/fireEffect";
import type { MedicalKitSnapshot } from "./game/medicalKitPhysics";
import { MEDICAL_KIT, type MedicalKitFeedback } from "../shared/medicalKit";
import { medicalKitFeedbackText } from "./presentation/medicalKitFeedback";
import { AMMO_CRATE, STICKY_BOMB_CAPACITY, type AmmoSupplyMessage } from "../shared/ammoCrate";
import { ammoCrateFeedbackText } from "./presentation/ammoCrateFeedback";
import { SentryClient } from "./game/sentryClient";
import { REPAIR_TOOL, structuralRepairStatus, type RepairTarget, type RepairStatus } from "../shared/repairTool";
import { areAllies } from "../shared/playSession";
import { RepairFeedback } from "./presentation/repairFeedback";
import { RepairToolView } from "./presentation/repairToolView";
import { BINOCULARS } from "../shared/binoculars";
import type { FieldToolView } from "../shared/fieldTools";
import { FieldToolVisuals } from "./presentation/fieldToolVisuals";
import { ARTILLERY, artilleryLaunch, predictArtillery, type ArtilleryRequest } from "../shared/artillery";
import type { ArtilleryPhysics } from "./game/artilleryPhysics";
import { ArtilleryView } from "./presentation/artilleryView";
import { CROUCH_EYE_HEIGHT, EYE_HEIGHT, REVIVE_RANGE_METRES, type HqLadderIntent } from "../shared/protocol";
import { SENTRY, sentryVariantForTool } from "../shared/sentry";
import { PlayerHealth } from "./game/playerHealth";
import { StructuralColliders } from "./game/structuralColliders";
import type { PhysicsSandbox } from "./game/physicsSandbox";
import { PLAYER_MOVEMENT_TUNING } from "./game/playerMovementTuning";
import { separateFromHostiles } from "../shared/actorSeparation";
import type { FractureDebris } from "./game/fractureDebris";
import { composeMapShotBlockers, findPickupTarget } from "./game/pickupTarget";
import { resolveServerBoxActive } from "./game/serverBoxVisibility";
import { primaryClickAction } from "./game/heldObjectControls";
import { WorldInspector } from "./game/worldInspector";
import { createInspectionExport, formatInspectionReport } from "./game/inspectionExport";
import { NetworkClient, resolveServerUrl, type BoxSnapshot, type TargetSnapshot, type PlayerClassLoadoutSnapshot } from "./net/networkClient";
import { DEFAULT_DEVELOPMENT_SCENARIO, DEVELOPMENT_SCENARIOS, getDevelopmentScenario } from "../shared/developmentScenarios";
import { CHECKPOINT_BOXES, CHECKPOINT_BRICKS, CHECKPOINT_POINT, CHECKPOINT_SPAWNS } from "../shared/checkpoint";
import { FIELD_COLORS } from "../shared/fieldBuildings.js";
import { BASE_AMMO_STATIONS, BASE_AUTHORED_COLORS, BASE_BARRELS, BASE_BOXES, BASE_BRICKS, BASE_SPAWNS, baseStationStanding, getBaseBrickAdjacency } from "../shared/baseDestruction";
import { BASE_DESTRUCTION_LADDERS } from "../shared/baseHqLadders";
import { nearMapLadder } from "../shared/mapLadders";
import type { BaseBuildingArt } from "./adapters/rendering/three/baseBuildingArt";
import { limitHorizontalMovement } from "../shared/mapMovementBounds";
import { BASE_DESTRUCTION_ROOM, CHECKPOINT_ROOM } from "../shared/playSession";
import { getPlayMode, PlaySessionMenu } from "./presentation/playSession";
import { TrainingMenu } from "./presentation/trainingMenu";
import { TRAINING_BARRELS, trainingHalfExtents, type TrainingAction, type TrainingSpawn } from "../shared/trainingRange";
import type { GameState } from "../shared/gameState";
import { DamageIndicator } from "./presentation/damageIndicator";
import {
  brickColliderBounds,

  BrickIntegrity,
  connectedGroups,
  MAX_FRACTURE_PIECES,
  type BrickChange,
} from "../shared/fracture";
import { BLAST_RADIUS, EXPLOSIVE_RULES, isAdhesiveBomb } from "../shared/explosives";
import { buildRuntimeMapWorld, type RuntimeMapWorld } from "../shared/runtimeMapWorld.js";
import { RuntimeMapFractureClient } from "./game/runtimeMapFractureClient.js";
import { createRuntimeMapStructureInspectionProxy, disposeRuntimeMapStructureInspectionProxy } from "./game/runtimeMapInspection.js";
import type { RuntimeMapDefinition } from "../shared/runtimeMap.js";
import { runtimeMapGroundColliders } from "../shared/runtimeMapGround.js";
import { runtimeMapCollapsedTeams, runtimeMapSupplyBounds, runtimeMapSupplyStanding } from "../shared/runtimeMapSupply.js";
import { buildRuntimeMapScene, collectOfficialMapObjects, type RuntimeMapScene } from "./adapters/rendering/three/runtimeMapScene.js";
import { RuntimeMapBuildingArt } from "./adapters/rendering/three/runtimeMapBuildingArt.js";
import { attachHandGrenadeModel, createBombModel, deployHeldBombModel, disposeFieldProjectile, updateBombModel, updateHeldBombModel } from "./presentation/bombModel";
import { HeldFieldAsset, hideFieldSurface } from "./presentation/fieldAssets";
import { BARREL_HEIGHT, BARREL_RADIUS, EXPLOSIVE_BARREL } from "../shared/barrels";
import { WINDOW_GLASS_MATERIAL_ID } from "../shared/structures";
import { attachAuthoredBarrel, createBarrelMesh, showAuthoredBarrelDamage } from "./adapters/rendering/three/barrelModels";
import {
  RAGDOLL_LIFETIME_SECONDS,
  RAGDOLL_PARTS,
  RAGDOLL_JOINTS,
  RAGDOLL_REPLAY_WINDOW_SECONDS,
  type RagdollWeaponSlot,
} from "../shared/ragdolls";
import {
  PRACTICE_TARGET_ID,
  TARGET_YAW,
  type TargetDef,
} from "../shared/targets";
import { avatarColor, RemotePlayers } from "./game/remotePlayers";
import { soldierTeamColor } from "./presentation/soldierPalette";
import { SessionWorldLoad } from "./game/sessionWorldLoad";
import { networkLabel } from "./net/networkStatus";
import { fetchOfficialMapCatalog } from "./net/officialMapCatalog.js";
import { conditionsFromSearch, NetSimulator } from "./net/netConditions";
import { PerformanceMonitor } from "./performanceMonitor";
import { benchmarkRoute, positionBenchmarkCamera } from "./benchmarkCamera.js";
import type { BenchmarkCapture, BenchmarkFrame } from "./benchmarkCapture.js";
import { GameHud } from "./presentation/hud";
import { GameMenu, handleRespawnShortcut } from "./presentation/menu";
import { RoundTransitions } from "./presentation/roundTransitions";
import { DownedPresentation } from "./presentation/downedPresentation";
import { PlayerView } from "./presentation/playerView";
import { advanceProjectileFlight, beginProjectileFlight, type ProjectileFlight } from "./presentation/projectileFlight";
import { FirearmFlight } from "./presentation/firearmFlight";
import { bulletPosition, FIREARM_BALLISTICS } from "../shared/firearmBallistics";
import { CarbineView } from "./presentation/carbineView";
import { SidekickView } from "./presentation/sidekickView";
import { AuthoredWeaponView, type AuthoredWeaponSlug } from "./presentation/authoredWeaponView";
import { createArcOptic, isOpticRifle, showRifleOptic } from "./presentation/rifleOptics";
import { BoltActionScope } from "./presentation/boltActionScope";
import { animateDetachedHelmet } from "./presentation/soldierProtectionView";
import { LifecycleCamera } from "./presentation/lifecycleCamera";
import { VictoryCamera } from "./presentation/victoryCamera";
import {
  DEFAULT_PERSONAL_SETTINGS,
  exportLegacyTuningPresets,
  loadPersonalSettings,
  savePersonalSettings,
  type PersonalSettings,
} from "./presentation/tuningPresets";
import { BrowserInputAdapter } from "./adapters/input/browserInput";
import { CONTROL_CODES, CONTROL_MOUSE_BUTTONS } from "./application/controlBindings";
import { moveTabFocus } from "./presentation/tabNavigation";
import { renderControlsLegend } from "./presentation/controlBindings";
import { MatchScoreboard } from "./presentation/scoreboard";
import { MuzzleEffects } from "./presentation/muzzleEffects";
import { ConfirmationDialog } from "./presentation/confirmationDialog";
import type { RagdollSystem } from "./game/ragdoll";
import {
  applyAtmosphere,
  createThreeWorld,
  createToonMaterialFactory,
  resizeThreeViewport,
} from "./adapters/rendering/three/world";
import { BrickRenderer, SpatialBrickRenderer, FracturePieceRenderer } from "./adapters/rendering/three/fractureRenderer";
import type { NetworkPort } from "./application/ports/network";
import type { CollapseMotion } from "../shared/structuralSupport";
import type { RubbleChunk } from "../shared/rubble";
import type {
  PhysicsPlayerPort,
  FractureDebrisPort,
  FractureImpactPort,
} from "./application/ports/physics";

const RUNTIME_MAP_FRACTURE_IMPACT_WAIT_MS = 150;

const TUNING = {
  player: {
    ...PLAYER_MOVEMENT_TUNING,
    acceleration: 13,
    jumpStrength: 7.3,
    gravity: 21,
    standingHeight: EYE_HEIGHT,
    crouchHeight: CROUCH_EYE_HEIGHT,
    radius: 0.34,
    mouseSensitivity: DEFAULT_PERSONAL_SETTINGS.mouseSensitivity,
    maxPitch: Math.PI * 0.48,
  },
};

const STICKY_BOMB: WeaponConfig = {
  name: "BREACH CHARGES",
  type: "GADGET / REMOTE DETONATION",
  magazineSize: STICKY_BOMB_CAPACITY,
  reserve: 0,
  fireRate: 1 / EXPLOSIVE_RULES.stickyBomb.cooldown,
  reloadTime: 0,
  damage: 0,
};

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

const game = getElement<HTMLElement>("#game");
const boltScopeOverlay = getElement<HTMLElement>("#bolt-scope");
const boltScopeZoom = getElement<HTMLElement>("#bolt-scope-zoom");
const boltScopes = { factory: new BoltActionScope("factory"), "long-range": new BoltActionScope("long-range") };
const canvas = getElement<HTMLCanvasElement>("#game-canvas");
const water = new WaterContact();
const cameraWater = new WaterContact();
let waterSeconds = 0;
let serverSwimY: number | undefined;
function swimInput(): SwimInput {
  if (!pointerLocked || artilleryView.owner) return 0;
  if (browserInput.keys.has(CONTROL_CODES.jump)) return 1;
  return browserInput.keys.has(CONTROL_CODES.crouchLeft) || browserInput.keys.has(CONTROL_CODES.crouchRight) ? -1 : 0;
}

function resetWater(): void {
  waterSeconds = 0;
  serverSwimY = undefined;
  water.swimming = water.wet = false;
}

let network: NetworkPort | undefined;
const killFeed = getElement<HTMLElement>("#kill-feed");
const killFeedEntries: HTMLElement[] = [];
function showKillFeed(message: { victim: string; killer: string; weapon?: string; revived?: boolean }): void {
  const players = network?.getScoreboardSnapshot()?.players ?? [];
  const label = (id: string) => players.find((player) => player.id === id)?.bot ? `BOT ${id.slice(0, 5)}` :
    (id === network?.localId ? "YOU" : id.slice(0, 8));
  const killer = label(message.killer), victim = label(message.victim);
  const entry = document.createElement("div");
  entry.className = `kill-feed-entry${message.killer === message.victim ? " self" : ""}`;
  entry.innerHTML = message.revived
    ? `<span class="victim">${victim}</span> was revived by <span class="killer">${killer}</span>`
    : message.killer === message.victim
    ? `<span class="killer">${killer}</span> committed suicide${message.weapon ? ` with ${message.weapon.toLowerCase()}` : ""}`
    : `<span class="killer">${killer}</span> killed <span class="victim">${victim}</span>${message.weapon ? ` with ${message.weapon.toLowerCase()}` : ""}`;
  killFeed.prepend(entry); killFeedEntries.unshift(entry);
  while (killFeedEntries.length > 4) killFeedEntries.pop()?.remove();
  window.setTimeout(() => { entry.remove(); const index = killFeedEntries.indexOf(entry); if (index >= 0) killFeedEntries.splice(index, 1); }, 5000);
}
const clientIncarnation = crypto.getRandomValues(new Uint32Array(4)).join("-");
const soldierClassSelection = new SoldierClassSelection(
  getElement<HTMLElement>("#class-selection-options"),
  getElement<HTMLTemplateElement>("#class-preview-template"),
  (classId, toolOptionIds, primary, launcher) => {
    network?.sendClassLoadout(classId, toolOptionIds, primary, launcher);
  },
  (rifle, optic) => {
    authoredWeaponViews.get(rifle)?.setOptic(optic);
    if (soldierClassSelection.activeLoadout.primaryWeaponId !== rifle) return;
    ragdollSystem?.refreshHeldWeapons(0, LOCAL_RAGDOLL_ID);
    ragdollSystem?.refreshHeldWeapons(0, PRACTICE_TARGET_ID);
  },
);

function refreshClassEquipment() {
  stopClassEquipment();
  stopRepair();
  sentryClient.cancel();
  fieldToolPreview = undefined;
  if (weaponSystem.getActiveIndex() === STICKY_BOMB_INDEX) {
    if (!equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds)) weaponSystem.switchWeapon(0);
    stickyBombMode = "bomb";
    syncWeaponPresentation();
    network?.sendWeaponSelection(weaponSystem.getActiveIndex());
  }
}

function receiveActiveClassLoadout(loadout?: PlayerClassLoadoutSnapshot) {
  const previous = soldierClassSelection.activeLoadout;
  const changed = soldierClassSelection.setActiveLoadout(loadout);
  const active = soldierClassSelection.activeLoadout;
  const primary = getPrimaryWeapon(active.primaryWeaponId);
  const launcher = getLauncher(active.launcherId);
  if (!primary || !launcher) throw new Error("Missing active weapon definition");
  weaponSystem.equip(0, primary);
  weaponSystem.equip(GRENADE_LAUNCHER_INDEX, launcher);
  if (changed) {
    for (const id of [LOCAL_RAGDOLL_ID, PRACTICE_TARGET_ID]) {
      ragdollSystem?.refreshProtection(id);
      if (previous.primaryWeaponId !== active.primaryWeaponId) ragdollSystem?.refreshHeldWeapons(0, id);
      if (previous.launcherId !== active.launcherId) ragdollSystem?.refreshHeldWeapons(GRENADE_LAUNCHER_INDEX, id);
    }
    refreshClassEquipment();
    syncWeaponPresentation();
    updateHud();
  }
}

const playButton = getElement<HTMLButtonElement>("#play-button");
const physicsStatus = getElement<HTMLElement>("#physics-status");
const physicsReadout = getElement<HTMLElement>("#physics-readout");
const networkReadout = getElement<HTMLElement>("#network-readout");
const damageIndicator = new DamageIndicator(getElement("#damage-indicator"));
let networkDetail: string | undefined;
let networkText = "";
let physicsReady = false;
let serverUrl: string | undefined;
try {
  serverUrl = resolveServerUrl(window.location, {
    development: import.meta.env.DEV,
    serverUrl: import.meta.env.VITE_GAME_SERVER_URL,
  });
} catch (error: unknown) {
  console.error("Invalid game server configuration", error);
  networkDetail = error instanceof Error ? error.message : "Invalid game server configuration";
}
const editorPreview = currentEditorPreview();
const playMode = getPlayMode(window.location.search);
const checkpoint = playMode === CHECKPOINT_ROOM;
const baseDestruction = playMode === BASE_DESTRUCTION_ROOM;
const objective = baseDestruction || checkpoint;
const scenarioId = new URLSearchParams(window.location.search).get("scenario") ?? DEFAULT_DEVELOPMENT_SCENARIO;
const selectedScenario = getDevelopmentScenario(scenarioId);
if (!selectedScenario) {
  document.documentElement.classList.remove("deploy-arrival");
  physicsStatus.hidden = false;
  physicsStatus.textContent = `UNSUPPORTED SCENARIO: ${scenarioId}. Remove the scenario URL parameter to use the standard range.`;
  playButton.disabled = true;
  throw new RangeError(`Unsupported scenario: ${scenarioId}`);
}
const developmentScenario = selectedScenario;
let recoveryStorage: Storage | undefined;
try {
  if (!editorPreview) recoveryStorage = window.sessionStorage;
} catch (error: unknown) {
  console.warn("Same-tab reload recovery is unavailable because session storage is disabled", error);
}
const ARENA_BRICKS = baseDestruction ? BASE_BRICKS : checkpoint ? CHECKPOINT_BRICKS : developmentScenario.bricks;
const BRICK_COLLIDERS = ARENA_BRICKS.map(brickColliderBounds);
const trainingRange = !playMode && developmentScenario.id === DEFAULT_DEVELOPMENT_SCENARIO;
const sessionBoxes = baseDestruction ? BASE_BARRELS
  : checkpoint ? [] : trainingRange ? [...developmentScenario.boxes, ...TRAINING_BARRELS] : developmentScenario.boxes;
let trainingState: GameState["training"] | undefined;
let trainingPlacement: Omit<Extract<TrainingAction, { kind: "spawn" }>, "kind" | "point"> | undefined;
let trainingUnlock = false;
let trainingRevision: number | undefined;
const trainingMenu = trainingRange ? new TrainingMenu(game, getElement<HTMLElement>("#class-selection"),
  action => network?.sendTrainingAction(action), placement => {
    trainingPlacement = placement;
    trainingMenu?.notice("Close the panel, then click the range to regain mouse look.");
  }, closeTrainingMenu) : undefined;
const scoreboard = new MatchScoreboard({
  root: getElement<HTMLElement>("#match-scoreboard"),
  title: getElement<HTMLElement>("#scoreboard-title"),
  summary: getElement<HTMLElement>("#scoreboard-summary"),
  content: getElement<HTMLElement>("#scoreboard-content"),
  note: getElement<HTMLElement>("#scoreboard-note"),
  closeButton: getElement<HTMLButtonElement>("#scoreboard-close"),
  switchTeamButton: getElement<HTMLButtonElement>("#scoreboard-switch-team"),
  holdButton: getElement<HTMLButtonElement>("#scoreboard-hold"),
  menuButton: getElement<HTMLButtonElement>("#scoreboard-menu-button"),
  menuSurface: getElement<HTMLElement>("#start-screen"),
}, checkpoint ? "checkpoint" : baseDestruction ? "base-destruction" : "training",
  team => network?.sendTrainingAction({ kind: "switch-team", team }));
const sessionSpawn = baseDestruction ? BASE_SPAWNS[1][0] : checkpoint ? CHECKPOINT_SPAWNS[1][0] : { x: 0, y: 0, z: 11 };
let sessionMenu: PlaySessionMenu;
let remotePlayers: RemotePlayers | undefined;
const netConditions = conditionsFromSearch(window.location.search);
const serverTargets = new Map<string, TargetSnapshot>();
const serverRagdolls = new Set<string>();
const remotePlayerPositions = new Map<string, { x: number; y: number; z: number }>();
const downedRemotePlayers = new Set<string>();
const serverBoxes = new Map<string, BoxSnapshot>();
const serverProjectiles = new Map<string, ProjectileFlight>();
const serverExplosives = new Map<string, ProjectileFlight & { goalRotation: THREE.Quaternion; kind: string; holder: string; ownerId: string; lifecycle: string; placementMode: string; armed: boolean }>();
let localLauncherDeparture: { position: THREE.Vector3; time: number } | undefined;
// Gameplay collision and rendering mirror server-owned brick integrity.
const bricks = new BrickIntegrity(ARENA_BRICKS, baseDestruction ? getBaseBrickAdjacency() : undefined);
const brickByCollider = new Map<number, number>();
let brickColliderBase = -1;
const serverRubble = new Map<string, { chunk: RubbleChunk; mesh: THREE.Mesh; collider: ReturnType<PhysicsSandbox["addStaticBoxCollider"]> }>();
const rubbleGeometry = new THREE.BoxGeometry();
// Fracture impacts from the server, used to throw local pieces away from the hit.
const recentFractureImpacts: (FractureImpactPort & { at: number; collapses?: CollapseMotion[] })[] = [];
const FRACTURE_IMPACT_WINDOW_MS = 600;
let reviveActive = false;
let reviveIntent: string | undefined;
let reviveNoticeUntil = 0;
let reviveNoticeTitle = "";
let reviveNoticeDetail = "";
let initialPreferencesPending = false;
let hqLadderState: "free" | "mounted" | "releasing" = "free";
let sessionWorldError: string | undefined;
const sessionWorldLoad = new SessionWorldLoad(updateConnectionControls, handleSessionWorldFailure);
network = serverUrl
  ? new NetworkClient(serverUrl, {
      onOnlineCount: (count) => {
        getElement<HTMLElement>("#online-player-count").textContent = `PLAYERS ONLINE — ${count}`;
      },
      onStatus: (status, detail) => {
        networkDetail = detail;
        if (status !== "online") {
          resetWater();
          const worldWasLoading = sessionWorldLoad.status === "loading";
          sessionWorldLoad.invalidate();
          if (worldWasLoading) {
            clearRuntimeMap();
            restoreOfficialMap();
          }
          if (status === "connecting") sessionWorldError = undefined;
          hqLadderState = "free";
          scoreboard.hide();
          scoreboardKeyboardHeld = false;
          trainingMenu?.setOpen(false);
          trainingPlacement = undefined;
          trainingState = undefined;
          trainingRevision = undefined;
          punchAt = undefined;
          supplyTransfers.clear();
          stopRevive();
          fireHeld = false; aimHeld = false;
          weaponSystem.getAll()[STICKY_BOMB_INDEX].reloadTimer = 0;
          browserInput.keys.clear();
          stopClassEquipment(); stopRepair(); sentryClient.cancel();
          fieldToolPreview = undefined;
          artilleryView.exit();
          physicsPlayer?.setEnabled(false);
          downedPresentation.hidePrompt();
          gameMenu.openDeployMenu();
          if (document.pointerLockElement === canvas) document.exitPointerLock();
          if (pendingPackRequest) {
            pendingPackRequest = undefined;
            medicalKitNotice("PACK REQUEST INTERRUPTED", "SERVER CONNECTION LOST");
          }
        } else if (initialPreferencesPending) {
          initialPreferencesPending = false;
          network?.sendBotDifficulty(botDifficultyPercent);
          const selected = soldierClassSelection.selectedLoadout;
          network?.sendClassLoadout(selected.classId, soldierClassSelection.selectedToolOptionIds, selected.primaryWeaponId, selected.launcherId);
        }
        updateConnectionControls();
        console.info(`[online] ${status}${detail ? `: ${detail}` : ""}`);
      },
      onSession: (snapshot, resumed) => {
        hqLadderState = "free";
        initialPreferencesPending = !resumed;
        weaponSystem.getAll()[STICKY_BOMB_INDEX].reloadTimer = 0;
        const pose = snapshot.pose;
        player.position.set(pose.x, pose.y, pose.z);
        playerView.capturePosition(player.position);
        player.yaw = pose.yaw; player.pitch = pose.pitch;
        player.isCrouching = pose.crouching === true;
        player.grounded = pose.grounded === true;
        player.verticalVelocity = pose.verticalVelocity ?? 0;
        player.velocity.set(0, 0, 0);
        physicsPlayer?.teleport(player.position);
        physicsPlayer?.setEnabled(snapshot.alive && !snapshot.downed);
        playerHealth.synchronize(snapshot.health);
        lifecycleCamera.end();
        if (!snapshot.alive || snapshot.downed) beginLifecycleCamera(snapshot.attacker);
        downedPresentation.restore(snapshot.downed);
        if (snapshot.alive && !snapshot.downed) removeRagdoll(LOCAL_RAGDOLL_ID);
        receiveActiveClassLoadout(snapshot.loadout);
        if (resumed) {
          soldierClassSelection.restoreSelection(snapshot.pendingLoadout ?? snapshot.loadout);
          botDifficultyPercent = snapshot.botDifficulty;
          botDifficultyInput.value = String(snapshot.botDifficulty);
          botDifficultyOutput.value = `${snapshot.botDifficulty}%`;
        }
        weaponSystem.synchronize(snapshot.inventory);
        grenadeAmmo = snapshot.inventory.grenades;
        for (const spot of snapshot.spots) spotMarkers.receive(spot, performance.now());
        if (snapshot.result) sessionMenu.showResults(snapshot.result, network?.localId);
        followServerBoxes(1, true);
        fractureDebris?.clear();
        void sessionWorldLoad.load((isCurrent) => applyRuntimeMap(snapshot.runtimeMap, snapshot.bricks, isCurrent));
        updatePlayerCamera(0);
        updateHud();
      },
      onInventory: (inventory) => {
        const previous = weaponSystem.getActiveIndex();
        weaponSystem.synchronize(inventory);
        grenadeAmmo = inventory.grenades;
        if (previous !== weaponSystem.getActiveIndex()) syncWeaponPresentation();
        updateHud();
      },
      onWorldReset: () => {
        runtimeMapFractureClient?.clear();
        clearServerRubble();
        remoteLoadouts.clear();
        playerHelmets.clear();
        for (const entry of detachedHelmets.splice(0)) entry.visual.dispose();
        punchAt = undefined;
        supplyTransfers.clear();
        explosionEffects.clear();
        impacts.clear();
        lifecycleCamera.end();
        removeRagdoll(LOCAL_RAGDOLL_ID);
        for (const id of serverRagdolls) removeRagdoll(id);
        serverRagdolls.clear();
        for (const target of targets) {
          for (const mesh of ragdollSystem?.meshes(target.id) ?? []) {
            worldInspector.unregister(mesh);
            const index = shotBlockers.indexOf(mesh);
            if (index >= 0) shotBlockers.splice(index, 1);
          }
          removeRagdoll(target.id);
        }
        for (const change of runtimeMapWorld?.integrity.restore([]) ?? []) {
          structuralColliders?.changed(change.index);
          runtimeMapBrickRenderer?.setBrick(change.index, change.value);
          runtimeMapBuildingArt?.setBrick(change.index, change.value > 0);
        }
        structuralColliders?.flush();
        for (const collider of runtimeMapColliders) collider.setEnabled(true);
        syncRuntimeMapStructureVisibility();
        spawnTargetRigs();
        for (const id of remotePlayerPositions.keys()) {
          remotePlayers?.remove(id);
        }
        remotePlayerPositions.clear();
        downedRemotePlayers.clear();
        serverTargets.clear();
        serverBoxes.clear();
        localLauncherDeparture = undefined;
        for (const id of [...serverProjectiles.keys()]) removeServerProjectile(id);
        firearmFlight.clear();
        for (const projectile of serverExplosives.values()) {
          disposeFieldProjectile(projectile.mesh);
          scene.remove(projectile.mesh);
          const index = shotBlockers.indexOf(projectile.mesh);
          if (index >= 0) shotBlockers.splice(index, 1);
        }
        serverExplosives.clear();
        medicalKitVisuals.clear(); ammoCrateVisuals.clear(); sentryClient.clear();
        remoteFieldTools = new Map();
        fieldToolVisuals.sync(remoteFieldTools);
        fieldToolVisuals.syncShells([]);
        artilleryPhysics?.clear();
        artilleryView.exit();
        fieldToolPreview = undefined;
        spotMarkers.clear();
        sessionMenu.resetResults();
        activeMedicalKitFeedback = undefined;
        recentFractureImpacts.length = 0;
        fractureDebris?.clear();
        applyBrickChanges(bricks.restore([]), undefined, false);
      },
      onRound: baseDestruction ? (round) => sessionMenu.updateBaseRound(round, network?.localId)
        : checkpoint ? (round) => sessionMenu.updateRound(round, network?.localId) : undefined,
      onTraining: trainingRange ? (state) => {
        if (trainingRevision !== undefined && trainingRevision !== state.revision) trainingPlacement = undefined;
        trainingRevision = state.revision;
        trainingState = state;
        trainingMenu?.update(state, network?.localId);
      } : undefined,
      onSparringNotice: (message) => {
        if (!trainingRange) sessionMenu.showNotice(message);
        else if (trainingMenu?.open) trainingMenu.notice(message);
        else setToast(message, 2.5);
      },
      onRepairStatus: (status) => {
        if (!status) {
          stopRepair();
          return;
        }
        if (heldRepair && status && sameRepairTarget(heldRepair, status.target)) confirmedRepair = status;
      },
      onBinocularSpot: (spot) => spotMarkers.receive(spot, performance.now()),
      onCheckpointResult: (result) => sessionMenu.showResults(result, network?.localId),
      onFieldTools: (devices) => {
        const previousOperator = artilleryView.owner;
        const previouslyMoving = artilleryView.moving;
        remoteFieldTools = devices;
        fieldToolVisuals.sync(devices);
        artilleryPhysics?.sync(devices);
        artilleryView.observe(devices, network?.localId ?? "");
        if (artilleryView.aiming && (!pointerLocked || playerHealth.dead)) exitArtillery();
        if (previousOperator !== artilleryView.owner || previouslyMoving !== artilleryView.moving) {
          fieldToolPreview = artilleryView.owner && artilleryView.moving && pointerLocked ? "artillery" : undefined;
          if (artilleryView.owner) {
            fireHeld = false; aimHeld = false;
            stopClassEquipment(); stopRepair(); sentryClient.cancel();
          }
          syncWeaponPresentation();
        }
      },
      onArtilleryFeedback: (feedback) => {
        if (!feedback.ok) {
          medicalKitNotice("ARTILLERY", feedback.reason);
          if (feedback.action === "move") fieldToolPreview = undefined;
          return;
        }
        if (feedback.action === "target") medicalKitNotice("TARGET LOCKED", "AUTOMATIC SALVO / E DEACTIVATE AND PICK UP");
      },
      onDeployableDepleted: showEquipmentDepletionPuff,
      onDamageBearing: (bearing) => damageIndicator.show(bearing, performance.now()),
      onCheckpointReset: () => {
        clearServerRubble();
        firearmFlight.clear();
        punchAt = undefined;
        sessionMenu.resetResults();
        spotMarkers.clear();
        artilleryView.exit();
        artilleryPhysics?.clear();
        fieldToolPreview = undefined;
        roundTransitions.onRoundReset();
        recentFractureImpacts.length = 0;
        fractureDebris?.clear();
        if (runtimeMapFractureClient) runtimeMapFractureClient.reset();
        else applyBrickChanges(bricks.restore([]), undefined, false);
        weaponSystem.reset();
        sessionMenu.showNotice("New round ready. Deploy to start.");
      },
      onRemoteJoin: (id, pose, actor) => {
        remotePlayerPositions.set(id, { x: pose.x, y: pose.y, z: pose.z });
        remotePlayers?.add(id, pose, performance.now() / 1000, actor?.team, actor?.bot);
        registerRagdollInspection(id, "player", actor?.team ?? 0);
      },
      onPlayerTeam: (id, team) => {
        if (id === network?.localId) {
          const color = soldierTeamColor(team);
          ragdollSystem?.setBodyColor(LOCAL_RAGDOLL_ID, color);
          if (trainingState?.mirror) ragdollSystem?.setBodyColor(PRACTICE_TARGET_ID, color);
          registerRagdollInspection(LOCAL_RAGDOLL_ID, "player", team);
        } else {
          remotePlayers?.setTeam(id, team);
          registerRagdollInspection(id, "player", team);
        }
      },
      onRemotePose: (id, pose, swimming) => {
        const previous = remotePlayerPositions.get(id);
        if (swimming && previous && Math.hypot(previous.x - pose.x, previous.z - pose.z) > 0.02) {
          runtimeMapScene?.recordWake(id, pose.x, pose.y, pose.z, waterSeconds);
        }
        remotePlayerPositions.set(id, { x: pose.x, y: pose.y, z: pose.z });
        remotePlayers?.pushPose(id, pose, performance.now() / 1000);
      },
      onRemoteLeave: (id) => {
        unregisterRagdollInspection(id);
        remoteLoadouts.delete(id);
        playerHelmets.delete(id);
        spotMarkers.remove(id);
        remotePlayerPositions.delete(id);
        downedRemotePlayers.delete(id);
        remotePlayers?.remove(id);
      },
      onRemoteAlive: (id, alive) => remotePlayers?.setAlive(id, alive),
      onRemoteClassLoadout: (id, loadout) => {
        const previous = remoteLoadouts.get(id);
        remoteLoadouts.set(id, loadout);
        if (previous?.classId !== loadout.classId) ragdollSystem?.refreshProtection(id);
        if (previous?.primaryWeaponId !== loadout.primaryWeaponId) ragdollSystem?.refreshHeldWeapons(0, id);
        if (previous?.launcherId !== loadout.launcherId) ragdollSystem?.refreshHeldWeapons(GRENADE_LAUNCHER_INDEX, id);
      },
      onPlayerHelmet: (id, equipped) => {
        const local = id === network?.localId;
        const rigId = local ? LOCAL_RAGDOLL_ID : id;
        playerHelmets.set(rigId, equipped);
        ragdollSystem?.refreshProtection(rigId);
        if (local) ragdollSystem?.refreshProtection(PRACTICE_TARGET_ID);
      },
      onRemoteDowned: (id, downed) => {
        if (downed) downedRemotePlayers.add(id);
        else downedRemotePlayers.delete(id);
        remotePlayers?.setDowned(id, downed);
      },
      onWeaponEffect: (effect) => {
        if (effect.kind === "surface-impact") {
          impacts.surface(effect);
          return;
        }
        if (effect.kind === "water-entry") {
          impacts.entry(effect.point, effect.strength);
          return;
        }
        if (effect.kind === "helmet-knockoff") {
          detachedHelmets.push({
            lifetime: 3,
            visual: animateDetachedHelmet(scene, effect.classId, effect.point, effect.direction,
              (origin, distance) => physicsSandbox?.fixedSurfaceBelow(origin, distance)),
          });
          return;
        }
        if (effect.kind === "punch") {
          if (effect.shooterId === network?.localId) {
            punchAt = performance.now() / 1000;
            fireHeld = false;
            aimHeld = false;
          } else remotePlayers?.punch(effect.shooterId, performance.now() / 1000);
          return;
        }
        if (effect.kind === "firearm-impact") {
          ragdollSystem?.firearmImpact(effect.target === network?.localId ? LOCAL_RAGDOLL_ID : effect.target,
            effect.origin, effect.direction, effect.point);
          return;
        }
        if (effect.kind === "punch-impact") {
          if (effect.contact === "actor") {
            const contact = ragdollSystem?.hitActorAlong(
              effect.target === network?.localId ? LOCAL_RAGDOLL_ID : effect.target,
              effect.origin, effect.direction, effect.point, effect.reach);
            showImpactPuff(contact?.point ?? effect.point, 0xc3b8a2, 0.13, 0.19);
          } else {
            const downedHit = ragdollSystem?.downedImpactAlong(effect.origin, effect.point,
              effect.shooterId === network?.localId ? LOCAL_RAGDOLL_ID : effect.shooterId, "punch");
            if (downedHit) showImpactPuff(downedHit, 0xc3b8a2, 0.15, 0.20);
            else if (effect.contact === "surface") showImpactPuff(effect.point, 0xd5c4a4, 0.12, 0.19);
          }
          return;
        }
        if (effect.kind === "firearm-launch") {
          if (effect.shooterId !== network?.localId) playMuzzleEffect(effect.shooterId, effect.slot);
          firearmFlight.start(effect.id, effect.launch, firearmMuzzle(effect.shooterId, effect.slot));
          return;
        }
        if (effect.kind === "sentry-bullet" || effect.kind === "sentry-shell") {
          sentryClient.visuals.fire(effect.shooterId, new THREE.Vector3().copy(effect.end).sub(effect.origin));
          return;
        }
        if (effect.kind === "firearm") {
          const own = effect.shooterId === network?.localId;
          const launch = firearmFlight.finish(effect.bulletId, effect.end, effect.flightTime);
          if (!launch) return;
          const segments = Math.max(1, Math.ceil(effect.flightTime / FIREARM_BALLISTICS.maxSweepSeconds));
          let from = effect.origin;
          let helmetContact = false, downedContact = false;
          for (let i = 1; i <= segments; i++) {
            const to = i < segments ? bulletPosition(launch, effect.flightTime * i / segments) : effect.end;
            if (!helmetContact) helmetContact = kickHelmetAlong(from, to);
            if (!downedContact) downedContact = Boolean(ragdollSystem?.downedImpactAlong(from, to,
              own ? LOCAL_RAGDOLL_ID : effect.shooterId, "firearm"));
            from = to;
          }
          return;
        }
        if (effect.kind === "launcher") playMuzzleEffect(effect.shooterId, GRENADE_LAUNCHER_INDEX);
      },
      onPunchRejected: (reason) => setToast(reason),
      onTarget: (id, snapshot) => {
        const previous = serverTargets.get(id);
        serverTargets.set(id, snapshot);
        const target = targets.find((candidate) => candidate.id === id);
        if (target && target.weaponSlot !== snapshot.weaponSlot) {
          target.weaponSlot = snapshot.weaponSlot;
          if (target.id !== PRACTICE_TARGET_ID) ragdollSystem?.setHeldWeapon(target.id, snapshot.weaponSlot);
        }
        if (target && previous && snapshot.health < previous.health) ragdollSystem?.flash(target.id, 0.12, undefined, 0.25);
      },
      onProjectile: (id, position, replaying) => {
        let projectile = serverProjectiles.get(id);
        if (!projectile) {
          const mesh = new THREE.Mesh(
            projectileGeometry,
            position.kind === "bullet" ? projectileMaterials.bullet : projectileMaterials.impactGrenade,
          );
          if (position.kind === "bullet") mesh.scale.set(0.022, 0.022, 0.085);
          else mesh.scale.setScalar(0.16);
          let muzzle: THREE.Vector3 | undefined;
          if (!replaying && position.sourceId) {
            muzzle = sentryClient.visuals.takeRoundMuzzle(position.sourceId);
            if (!muzzle && position.kind === "launcher-round") muzzle = launcherMuzzle(position.sourceId);
            if (!muzzle && position.kind === "bullet") {
              const slot = serverTargets.get(position.sourceId)?.weaponSlot;
              if (slot === 0 || slot === 1) muzzle = firearmMuzzle(position.sourceId, slot);
            }
          }
          scene.add(mesh);
          projectile = beginProjectileFlight(mesh, position, muzzle);
          serverProjectiles.set(id, projectile);
        }
        if (position.kind === "launcher-round") {
          attachLauncherRound(projectile.mesh);
        }
        projectile.mesh.quaternion.set(position.qx, position.qy, position.qz, position.qw);
        projectile.goal.set(position.x, position.y, position.z);
      },
      onProjectileRemove: (id) => removeServerProjectile(id),
      onStickyAmmo: (ammo) => {
        const sticky = weaponSystem.getAll()[STICKY_BOMB_INDEX];
        if (sticky) { sticky.ammo = ammo; sticky.reloadTimer = 0; updateHud(); }
      },
      onMedicalKit: (snapshot) => updateMedicalKitVisual(snapshot),
      onMedicalKitRemove: (id) => removeMedicalKitVisual(id),
      onMedicalKitDepleted: showEquipmentDepletionPuff,
      onMedicalKitFeedback: (feedback) => {
        if (feedback?.origin && !playerHealth.dead && !lifecycleCamera.active) {
          supplyTransfers.heal(feedback.origin, performance.now());
        }
        renderMedicalKitFeedback(feedback);
      },
      onAmmoCrate: (snapshot) => {
        ammoCrateVisuals.update(snapshot, true);
        confirmPackPickup(snapshot);
      },
      onAmmoCrateRemove: (id) => ammoCrateVisuals.remove(id),
      onAmmoCrateDepleted: showEquipmentDepletionPuff,
      onAmmoSupply: (message) => receiveAmmoSupply(message),
      onSentry: (snapshot) => { sentryClient.receive(snapshot); syncWeaponPresentation(); },
      onSentryRemove: (id) => { sentryClient.remove(id); syncWeaponPresentation(); },
      onSentryFeedback: (feedback) => { sentryClient.feedback(feedback); syncWeaponPresentation(); },
      onClassToolValidated: (result) => {
        if (!finishPackRequest(result.requestId)) return;
        if (result.toolOptionId !== "binoculars" && classEquipment.tool === result.toolOptionId) stopClassEquipment();
        if (result.toolOptionId === "medical-kit" || result.toolOptionId === "medical-kit-upgraded") {
          medicalKitNotice("MEDICAL KIT DEPLOYED", `STAY WITHIN ${MEDICAL_KIT.radius} M TO HEAL`);
        } else if (result.toolOptionId === "ammo-supply-kit" || result.toolOptionId === "ammo-supply-kit-upgraded") {
          medicalKitNotice("AMMO CRATE DEPLOYED", "STAY NEAR TO RESUPPLY / E MOVE");
        } else if (result.toolOptionId === "binoculars") {
          medicalKitNotice("TARGET SPOTTED", "LAST KNOWN POSITION SHARED WITH TEAM");
        } else if (result.toolOptionId === "compact-artillery") {
          fieldToolPreview = undefined;
          medicalKitNotice("FIELD TOOL CONFIRMED", "MOUSE AIM / LMB LOCK TARGET AND EXIT / E EXIT / Q MOVE");
        }
      },
      onClassLoadoutConfirmed: receiveActiveClassLoadout,
      onClassLoadoutQueued: () => {
        if (trainingMenu?.open) trainingMenu.notice("Loadout queued for your next respawn.");
        else setToast("LOADOUT QUEUED FOR NEXT RESPAWN");
      },
      onClassLoadoutRejected: (reason) => setToast(`LOADOUT: ${reason.replaceAll("_", " ")}`),
      onClassToolRejected: (result) => {
        if (!finishPackRequest(result.requestId)) return;
        if (result.reason === "INVALID_PLACEMENT" || result.reason === "FIELD_TOOL_NOT_READY") {
          medicalKitNotice("FIELD TOOL NOT USED", result.reason === "INVALID_PLACEMENT"
            ? "AIM AT CLEAR, VISIBLE GROUND" : "DEVICE ACTIVE, COOLING DOWN OR OUT OF ROUNDS");
          return;
        }
        if (result.reason === "NO_SPOT_TARGET" || result.reason === "SPOT_COOLDOWN") {
          medicalKitNotice("TARGET NOT SPOTTED", result.reason === "SPOT_COOLDOWN"
            ? "WAIT BEFORE SPOTTING AGAIN" : "AIM AT A VISIBLE OPPONENT");
          return;
        }
        const detail = result.reason === "KIT_ALREADY_DEPLOYED"
          ? "ONE ACTIVE KIT / WAIT FOR IT TO FINISH OR EXPIRE"
          : result.reason === "HANDS_OCCUPIED" ? "DROP HELD OBJECT BEFORE DEPLOYING"
          : result.reason === "DEPLOYMENT_UNAVAILABLE" ? "THE SERVER CANNOT DEPLOY A KIT YET"
          : result.reason === "TOOL_NOT_EQUIPPED" ? "EQUIP THE KIT BEFORE ENTERING THE RANGE"
          : result.reason === "PLAYER_NOT_ALIVE" ? "A REVIVE OR RESPAWN IS REQUIRED"
          : "THE SERVER REJECTED THE REQUEST";
        medicalKitNotice("KIT NOT DEPLOYED", detail);
      },
      onPackPickupFeedback: ({ requestId, result }) => {
        if (result === "picked-up" || !finishPackRequest(requestId)) return;
        medicalKitNotice("PACK NOT PICKED UP", {
          "invalid-request": "THE SERVER REJECTED THE REQUEST",
          "player-not-alive": "A REVIVE OR RESPAWN IS REQUIRED",
          "hands-occupied": "DROP HELD OBJECT BEFORE PICKING UP",
          "out-of-range": "MOVE CLOSER TO THE PACK",
          blocked: "THE PACK IS BLOCKED",
          unavailable: "PACK IS EMPTY, HELD OR NO LONGER AVAILABLE",
        }[result]);
      },
      onExplosive: (id, position, replaying) => {
        let projectile = serverExplosives.get(id);
        const localId = network?.localId;
        const wasHeld = localId !== undefined && projectile?.holder === localId;
        if (!projectile) {
          const mesh = isAdhesiveBomb(position.kind) ? createBombModel(position.kind)
            : new THREE.Mesh(projectileGeometry, projectileMaterials[position.kind]);
          mesh.scale.setScalar(isAdhesiveBomb(position.kind) ? 1 : position.kind === "grenade" ? 0.2 : 0.16);
          if (position.kind === "grenade") attachHandGrenadeModel(mesh);
          mesh.quaternion.set(position.qx, position.qy, position.qz, position.qw);
          const muzzle = !replaying && position.kind === "impactGrenade" ? launcherMuzzle(position.ownerId, true) : undefined;
          scene.add(mesh);
          if (isAdhesiveBomb(position.kind)) shotBlockers.push(mesh);
          projectile = { ...beginProjectileFlight(mesh, position, muzzle), goalRotation: new THREE.Quaternion(), kind: position.kind, holder: position.holder, ownerId: position.ownerId,
            lifecycle: position.lifecycle, placementMode: position.placementMode, armed: position.armed };
          serverExplosives.set(id, projectile);
        }
        if (position.kind === "impactGrenade") attachLauncherRound(projectile.mesh);
        projectile.goal.set(position.x, position.y, position.z);
        projectile.goalRotation.set(position.qx, position.qy, position.qz, position.qw);
        projectile.kind = position.kind;
        projectile.holder = position.holder;
        projectile.ownerId = position.ownerId;
        projectile.lifecycle = position.lifecycle;
        projectile.placementMode = position.placementMode;
        projectile.armed = position.armed;
        const isHeld = localId !== undefined && position.holder === localId;
        if (isHeld && !wasHeld) {
          setToast(`${position.kind === "proximityBomb" ? "PROXIMITY BOMB" : "BREACH CHARGE"} HELD — E DROP / LEFT CLICK THROW`);
          syncWeaponPresentation();
        } else if (wasHeld && !isHeld) {
          setToast("BOMB RELEASED");
          syncWeaponPresentation();
        }
      },
      onExplosiveRemove: (id) => {
        const projectile = serverExplosives.get(id);
        const wasHeld = projectile?.holder !== undefined && projectile.holder === network?.localId;
        if (projectile) {
          disposeFieldProjectile(projectile.mesh);
          scene.remove(projectile.mesh);
          const blockerIndex = shotBlockers.indexOf(projectile.mesh);
          if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
        }
        serverExplosives.delete(id);
        if (wasHeld) syncWeaponPresentation();
      },
      onExplosion: (position) => {
        explosionEffects.play(position);
        impacts.explosion(runtimeMapDefinition, position, waterSeconds);
        pushCosmeticsFromBlast(position, position.impulseMultiplier ?? 1);
      },
      onExplosiveRejected: (reason) => setToast(reason),
      onBox: (id, snapshot) => {
        const localId = network?.localId;
        const wasHeld = localId !== undefined && serverBoxes.get(id)?.holder === localId;
        serverBoxes.set(id, snapshot);
        const isHeld = snapshot.holder !== "" && snapshot.holder === localId;
        if (isHeld && !wasHeld) {
          setToast("BOX HELD — E DROP / LEFT CLICK THROW");
          syncWeaponPresentation();
        } else if (!isHeld && wasHeld) {
          setToast("BOX RELEASED");
          syncWeaponPresentation();
        }
      },
      onBoxHit: (hit) =>
        hit.health === undefined
          ? setToast(
            "BOX HIT",
            1.3,
            `${hit.id} — IMPULSE ${hit.impulse.toFixed(2)} N·s / +${hit.speedChange.toFixed(1)} M/S`,
          )
          : showBarrelHealth(hit.health),
      onFracture: (impact) => {
        if (runtimeMapFractureClient?.onFracture(impact)) return;
        recentFractureImpacts.push({
          origin: { x: impact.x, y: impact.y, z: impact.z },
          strength: impact.strength,
          at: performance.now(), collapses: impact.collapses,
        });
        if (recentFractureImpacts.length > 8) recentFractureImpacts.shift();
      },
      onRubble: addServerRubble,
      onRubbleRemove: removeServerRubble,
      onBricks: (updates) => {
        if (runtimeMapFractureClient) {
          runtimeMapFractureClient.onBricks(updates);
          return;
        }
        // Late-join state arrives without a fracture impact, so it hides bricks without spawning pieces.
        const now = performance.now();
        const impacts = recentFractureImpacts.filter((candidate) => now - candidate.at < FRACTURE_IMPACT_WINDOW_MS);
        const impact = impacts.at(-1);
        applyBrickChanges(bricks.assign(updates), impact, impact !== undefined, impacts.flatMap(({ collapses }) => collapses ?? []));
      },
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
        const wasDead = playerHealth.dead;
        const lost = playerHealth.health - state.health;
        playerHealth.synchronize(state.health);
        if (lost > 0) {
          playerDamageFlashTimer = 0.15;
          setToast(`DAMAGE TAKEN — ${lost} HP`);
        }
        if (!state.alive || state.downed) {
          trainingMenu?.setOpen(false);
          trainingPlacement = undefined;
          if (!wasDead) killPlayer();
          beginLifecycleCamera();
        }
        if (state.downed) beginLocalDownedPresentation();
        else if (!state.alive) {
          ragdollSystem?.kill(LOCAL_RAGDOLL_ID);
          registerRagdollInspection(LOCAL_RAGDOLL_ID, "player",
            network?.localId ? network.teamOf(network.localId) : 0);
        }
        if (!state.downed && (state.health > 0 || !state.alive)) {
          if (downedPresentation.clearDowned() && state.alive && gameplayReady()) gameMenu.resumeGameplay(pointerLocked);
        }
        if (wasDead && state.alive && !state.downed && state.health > 0) {
          lifecycleCamera.end();
          if (playerView.mode === "first-person") removeRagdoll(LOCAL_RAGDOLL_ID);
          physicsPlayer?.setEnabled(true);
          downedPresentation.hideStatus();
        }
        updateHud();
      },
      onWaterState: (seconds, y, swimming) => {
        if (!runtimeMapDefinition?.waterBodies?.length) return;
        const error = seconds - waterSeconds;
        waterSeconds += Math.abs(error) > 0.3 ? error : error * 0.18;
        serverSwimY = swimming ? y : undefined;
      },
      onHqLadderPose: ({ x, y, z, mounted }) => {
        if (!gameplayReady() || playerHealth.dead || network?.localState.downed) return;
        if (!mounted) hqLadderState = "free";
        else if (hqLadderState !== "releasing") hqLadderState = "mounted";
        player.velocity.set(0, 0, 0);
        player.verticalVelocity = 0;
        player.grounded = !mounted && y <= 0.08;
        player.position.set(x, y, z);
        physicsPlayer?.teleport(player.position);
      },
      onRespawned: (respawned) => {
        if (respawned.id === network?.localId) {
          lifecycleCamera.end();
          receiveActiveClassLoadout(respawned.loadout);
          downedPresentation.clearDowned();
          playerHealth.respawn();
          downedPresentation.hideStatus();
          respawnPlayer(respawned);
          roundTransitions.onLocalRespawn();
        } else {
          remotePlayers?.snap(
            respawned.id,
            { ...respawned, yaw: 0, pitch: 0 },
            performance.now() / 1000,
          );
        }
      },
      onDowned: (message) => {
        // A down is the immediate combat outcome; announce it without waiting for bleed-out.
        showKillFeed(message);
        if (message.victim === network?.localId) {
          beginLifecycleCamera(message.killer);
          beginLocalDownedPresentation();
          downedPresentation.restore(true);
          setToast("DOWNED", 2, `BLEED-OUT ${message.bleedoutSeconds}s`);
        } else {
          downedRemotePlayers.add(message.victim);
          remotePlayers?.setDowned(message.victim, true);
        }
      },
      onRevived: (message) => {
        showKillFeed({ victim: message.victim, killer: message.reviver, revived: true });
        downedRemotePlayers.delete(message.victim);
        remotePlayers?.setDowned(message.victim, false);
        if (message.victim === network?.localId) {
          lifecycleCamera.end();
          if (playerView.mode === "first-person") removeRagdoll(LOCAL_RAGDOLL_ID);
          setToast("REVIVED — 80 HP", 2);
        }
      },
      onReviveStatus: (message) => {
        if (message.active) {
          reviveActive = true;
          reviveNoticeUntil = 0;
          renderReviveFeedback(
            "REVIVING",
            `HOLD E · ${message.progressSeconds.toFixed(1)} / ${message.durationSeconds.toFixed(1)}S`,
            message.progressSeconds / message.durationSeconds,
          );
          return;
        }
        reviveActive = false;
        reviveIntent = undefined;
        if (message.reason === "released") {
          reviveFeedback.hidden = true;
          return;
        }
        if (message.reason === "completed") {
          reviveFeedback.hidden = true;
          setToast("REVIVE COMPLETE", 2, "PLAYER RESTORED TO 80 HP");
          return;
        }
        const interruption = {
          "medic-required": ["REVIVE UNAVAILABLE", "ONLY MEDICS CAN REVIVE TEAMMATES"],
          "out-of-range": ["REVIVE INTERRUPTED", "OUT OF RANGE — MOVE CLOSER"],
          damaged: ["REVIVE INTERRUPTED", "DAMAGE INTERRUPTED THE REVIVE"],
          "player-unavailable": ["REVIVE INTERRUPTED", "REVIVER UNAVAILABLE"],
          "target-unavailable": ["REVIVE INTERRUPTED", "PLAYER IS NO LONGER DOWNED"],
          "invalid-target": ["REVIVE FAILED", "NO VALID DOWNED PLAYER"],
        } as const;
        const notice = message.reason ? interruption[message.reason] : undefined;
        if (notice) {
          reviveNoticeTitle = notice[0];
          reviveNoticeDetail = notice[1];
          reviveNoticeUntil = performance.now() + 1800;
          renderReviveFeedback(reviveNoticeTitle, reviveNoticeDetail, 0);
        } else {
          reviveFeedback.hidden = true;
        }
      },
      onDied: (died) => {
        if (died.victim === network?.localId) beginLifecycleCamera(died.killer);
        downedRemotePlayers.delete(died.victim);
        const remote = remotePlayers;
        remote?.setAlive(died.victim, false);
      },
      onRagdoll: (snapshot) => {
        if (!ragdollSystem) return;
        // The server decides the death and impulse; this client simulates the body.
        const local = snapshot.id === network?.localId;
        const replay = snapshot.remaining >= RAGDOLL_LIFETIME_SECONDS - RAGDOLL_REPLAY_WINDOW_SECONDS;
        if (targets.some((target) => target.id === snapshot.id)) {
          ragdollSystem.kill(snapshot.id, replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined);
          registerRagdollInspection(snapshot.id, "target", 0);
          return;
        }
        serverRagdolls.add(snapshot.id === network?.localId ? LOCAL_RAGDOLL_ID : snapshot.id);
        if (!local && remotePlayers?.has(snapshot.id)) {
          remotePlayers.ensureRig(snapshot.id);
          ragdollSystem.kill(snapshot.id, replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined);
          registerRagdollInspection(snapshot.id, "player", network?.teamOf(snapshot.id) ?? 0);
          return;
        }
        if (local && ragdollSystem.has(LOCAL_RAGDOLL_ID)) {
          ragdollSystem.kill(LOCAL_RAGDOLL_ID, replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined);
          registerRagdollInspection(LOCAL_RAGDOLL_ID, "player", network?.teamOf(snapshot.id) ?? 0);
          return;
        }
        const ragdollId = local ? LOCAL_RAGDOLL_ID : snapshot.id;
        ragdollSystem.spawn(ragdollId, snapshot.kind, {
          position: { x: snapshot.x, y: snapshot.y, z: snapshot.z },
          yaw: snapshot.yaw,
          velocity: local ? localPlayerVelocity() : replay ? { x: snapshot.vx, y: snapshot.vy, z: snapshot.vz } : undefined,
          impulse: replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined,
          remaining: snapshot.remaining,
        }, snapshot.weaponSlot, snapshot.kind === "player"
          ? soldierTeamColor(network?.teamOf(snapshot.id) ?? 0, local ? undefined : avatarColor(snapshot.id))
          : undefined);
        registerRagdollInspection(ragdollId, snapshot.kind, network?.teamOf(snapshot.id) ?? 0);
      },
      onRagdollRemove: (id) => {
        const ragdollId = id === network?.localId ? LOCAL_RAGDOLL_ID : id;
        serverRagdolls.delete(ragdollId);
        unregisterRagdollInspection(ragdollId);
        if (targets.some((target) => target.id === id)) return;
        if (remotePlayers?.has(id)) remotePlayers.removeRagdoll(id);
        else removeRagdoll(ragdollId);
      },
    }, new NetSimulator(netConditions), playMode, { scenario: scenarioId, storage: recoveryStorage })
  : undefined;
let hasDeployed = false;
let deployOnArrival = false;
let pendingSession: string | undefined;
let sessionSwitchInProgress = false;
let sessionMenuReady = false;
sessionMenu = new PlaySessionMenu(getElement, playMode,
  () => roundTransitions.returnToDeploy(), () => roundTransitions.requestRestart(), () => {
    if (sessionMenuReady) updateConnectionControls();
  }, (runtimeMap, officialMapKey) => {
    if (!pendingSession) network?.setRuntimeMap(runtimeMap, officialMapKey);
  });
sessionMenuReady = true;
let physicsSandbox: PhysicsSandbox | undefined;
let cosmeticEvents: import("@dimforge/rapier3d-compat").EventQueue | undefined;
let physicsPlayer: PhysicsPlayerPort | undefined;
let fractureDebris: (FractureDebrisPort & Pick<FractureDebris, "values" | "afterStep" | "registerBricks" | "clearBricks" | "unregisterBricks" | "spawnDestroyed" | "spawnIsland">) | undefined;
let ragdollSystem: RagdollSystem | undefined;
let brickRenderer: BrickRenderer | undefined;
let baseBuildingArt: BaseBuildingArt | undefined;
let pieceRenderer: FracturePieceRenderer | undefined;
const LOCAL_RAGDOLL_ID = "local-player";
let localRigWeapon: RagdollWeaponSlot | undefined;
const physicsMeshes: THREE.Mesh[] = [];
const boxFires = new Map<number, { fire: FireEffect; height: number }>();
playButton.disabled = true;
physicsStatus.hidden = false;
physicsStatus.textContent = "LOADING PHYSICS SANDBOX...";
const hitMarker = getElement<HTMLElement>("#hit-marker");
const weaponName = getElement<HTMLElement>("#weapon-name");
const weaponType = getElement<HTMLElement>("#weapon-type");
const ammoCurrent = getElement<HTMLElement>("#ammo-current");
const ammoReserve = getElement<HTMLElement>("#ammo-reserve");
const grenadeReadout = getElement<HTMLElement>("#grenade-stock");
const activeClassBadge = getElement<HTMLElement>("#active-class");
const reloadStatus = getElement<HTMLElement>("#reload-status");
const playerHealthDisplay = getElement<HTMLElement>("#player-health");
const playerHealthBar = getElement<HTMLElement>("#player-health-bar");
const medicalKitReadout = getElement<HTMLElement>("#medical-kit-feedback");
const medicalKitReadoutTitle = getElement<HTMLElement>("#medical-kit-feedback-title");
const medicalKitReadoutDetail = getElement<HTMLElement>("#medical-kit-feedback-detail");
let medicalKitFeedbackUntil = 0;
let medicalKitNoticeUntil = 0;
let activeMedicalKitFeedback: MedicalKitFeedback | undefined;
let nextAmmoCratePromptAt = 0;
const PACK_REQUEST_TIMEOUT_MS = 5000;
let pendingPackRequest: { id: string; deadline: number; pickupId?: string } | undefined;

function setMedicalKitReadout(title: string, detail: string, duration = 2000) {
  if (medicalKitReadoutTitle.textContent !== title) medicalKitReadoutTitle.textContent = title;
  if (medicalKitReadoutDetail.textContent !== detail) medicalKitReadoutDetail.textContent = detail;
  medicalKitReadout.hidden = false;
  medicalKitFeedbackUntil = performance.now() + duration;
}

function medicalKitNotice(title: string, detail: string) {
  setMedicalKitReadout(title, detail);
  medicalKitNoticeUntil = medicalKitFeedbackUntil;
}

function requestPackAction(title: string, send: () => string | undefined, pickupId?: string): void {
  if (pendingPackRequest) return;
  const id = send();
  if (!id) {
    medicalKitNotice("PACK REQUEST NOT SENT", "NOT CONNECTED TO THE SERVER");
    return;
  }
  setMedicalKitReadout(title, "WAITING FOR SERVER CONFIRMATION", PACK_REQUEST_TIMEOUT_MS);
  pendingPackRequest = { id, deadline: medicalKitFeedbackUntil, pickupId };
}

function finishPackRequest(id: string): boolean {
  if (pendingPackRequest?.id !== id) return false;
  pendingPackRequest = undefined;
  return true;
}

function confirmPackPickup(snapshot: { id: string; holder: string }): void {
  if (!snapshot.holder || snapshot.holder !== network?.localId || pendingPackRequest?.pickupId !== snapshot.id) return;
  pendingPackRequest = undefined;
  medicalKitNotice("PACK PICKED UP", "E DROP / LEFT CLICK THROW");
}

function renderMedicalKitFeedback(feedback: MedicalKitFeedback | undefined) {
  activeMedicalKitFeedback = feedback;
  if (!feedback || pendingPackRequest || performance.now() < medicalKitNoticeUntil) return;
  const { title, detail } = medicalKitFeedbackText(feedback);
  setMedicalKitReadout(title, detail);
}
const respawnButton = getElement<HTMLButtonElement>("#respawn-button");
const downedPresentation = new DownedPresentation({
  status: getElement<HTMLElement>("#respawn-status"),
  screen: getElement<HTMLElement>("#downed-screen"),
  bleedout: getElement<HTMLElement>("#downed-bleedout"),
  button: respawnButton,
  hint: getElement<HTMLElement>("#respawn-hint"),
}, () => network?.requestEarlyRespawn());
const reviveFeedback = getElement<HTMLElement>("#revive-feedback");
const reviveFeedbackTitle = getElement<HTMLElement>("#revive-feedback-title");
const reviveFeedbackDetail = getElement<HTMLElement>("#revive-feedback-detail");
const reviveProgress = getElement<HTMLElement>("#revive-progress");
const reviveProgressBar = getElement<HTMLElement>("#revive-progress-bar");
const toast = getElement<HTMLElement>("#toast");

function requestEarlyRespawn() {
  const localState = network?.status === "online" ? network.localState : undefined;
  downedPresentation.requestEarlyRespawn(localState, localBaseRespawnLocked());
}

function localBaseRespawnLocked(): boolean {
  const id = network?.localId;
  return baseDestruction && !!id && !!network && sessionMenu.baseRespawnLocked(network.teamOf(id));
}

respawnButton.addEventListener("click", requestEarlyRespawn);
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
const classTabButton = getElement<HTMLButtonElement>("#class-tab");
const classPanel = getElement<HTMLElement & { hidden: boolean }>("#class-panel");
const settingsControlsPanel = getElement<HTMLElement & { hidden: boolean }>("#settings-controls-panel");
const settingsGameplayPanel = getElement<HTMLElement & { hidden: boolean }>("#settings-gameplay-panel");
const settingsControlsTabButton = getElement<HTMLButtonElement>("#settings-controls-tab");
const settingsGameplayTabButton = getElement<HTMLButtonElement>("#settings-gameplay-tab");
const settingsControlsHost = getElement<HTMLElement>("#settings-controls-host");
renderControlsLegend(settingsControlsHost);
const settingsToolsTabButton = getElement<HTMLButtonElement>("#settings-tools-tab");
const playButtonLabel = getElement<HTMLElement>("#play-button-label");
bindTerrainQuality(getElement<HTMLSelectElement>("#terrain-quality"));
const soldierQuality = getElement<HTMLSelectElement>("#soldier-quality");
function applySoldierQuality() {
  const value = soldierQuality.value;
  if (ragdollSystem) ragdollSystem.quality = value==="low" || value==="high" ? value : "medium";
}
soldierQuality.addEventListener("change",applySoldierQuality);
const mouseSensitivity = getElement<HTMLInputElement>(
  "#mouse-sensitivity",
);
const mouseSensitivityOutput =
  getElement<HTMLOutputElement>("#mouse-sensitivity-output");
const botDifficultyInput = getElement<HTMLInputElement>("#bot-difficulty");
const botDifficultyOutput = getElement<HTMLOutputElement>("#bot-difficulty-output");
const playerViewSelect = getElement<HTMLSelectElement>("#player-view");
const devDiagnostics = getElement<
  HTMLElement & { hidden: boolean }
>("#dev-diagnostics");
const devPerformance = getElement<HTMLElement>("#dev-performance");
const devPhysics = getElement<HTMLElement>("#dev-physics");
const resetSceneButton =
  getElement<HTMLButtonElement>("#reset-scene-button");
const developerTabs = [
  { button: getElement<HTMLButtonElement>("#dev-overview-tab"), panel: getElement<HTMLElement>("#dev-overview-panel"), id: "overview" },
  { button: getElement<HTMLButtonElement>("#dev-asset-tab"), panel: getElement<HTMLElement>("#dev-asset-panel"), id: "assets" },
  { button: getElement<HTMLButtonElement>("#dev-rig-tab"), panel: getElement<HTMLElement>("#dev-rig-panel"), id: "rig" },
] as const;
function selectDeveloperSubtab(id: "overview" | "assets" | "rig"): void {
  const selected = developerTabs.find(tab => tab.id === id);
  if (!selected) return;
  for (const tab of developerTabs) {
    const active = tab === selected;
    tab.panel.hidden = !active;
    tab.button.setAttribute("aria-selected", String(active));
    tab.button.tabIndex = active ? 0 : -1;
  }
}
for (const tab of developerTabs) {
  tab.button.addEventListener("click", () => selectDeveloperSubtab(tab.id));
  tab.button.addEventListener("keydown", event => {
    const current = developerTabs.findIndex(entry => entry.id === tab.id);
    const nextIndex = moveTabFocus(event, developerTabs.map(entry => entry.button), current);
    if (nextIndex !== undefined) selectDeveloperSubtab(developerTabs[nextIndex].id);
  });
}
const assetPanel = getElement<HTMLElement>("#dev-asset-panel");
const assetBrowserHost = getElement<HTMLElement>("#asset-browser-host");
let assetBrowser: import("./presentation/assetBrowser").AssetBrowser | undefined;
let assetBrowserLoading = false;
let assetBrowserFailed = false;
function assetBrowserVisible(): boolean {
  return !assetPanel.hidden &&
    !devDiagnostics.hidden && game.classList.contains("menu-open");
}
function updateAssetBrowser(delta: number): void {
  if (!assetBrowserVisible()) {
    assetBrowser?.dispose(); assetBrowser = undefined; assetBrowserFailed = false; return;
  }
  if (assetBrowser) { assetBrowser.update(delta); return; }
  if (assetBrowserLoading || assetBrowserFailed) return;
  assetBrowserLoading = true;
  void import("./presentation/assetBrowser")
    .then(({ AssetBrowser }) => new AssetBrowser(assetBrowserHost, () => selectDeveloperSubtab("rig")))
    .then(browser => { if (!assetBrowserVisible()) browser.dispose(); else assetBrowser = browser; })
    .catch((error: unknown) => {
      console.error("Asset Browser failed to load", error); assetBrowserFailed = true;
      assetBrowserHost.textContent = "Asset Browser failed to initialize. Switch tabs and reopen it to retry.";
    })
    .finally(() => { assetBrowserLoading = false; });
}

const scenarioSelect = getElement<HTMLSelectElement>("#development-scenario");
for (const scenario of DEVELOPMENT_SCENARIOS) {
  if (!playMode || scenario.id === "standard") scenarioSelect.add(new Option(scenario.label, scenario.id));
}
scenarioSelect.value = scenarioId;
getElement<HTMLButtonElement>("#apply-scenario").addEventListener("click", () => {
  const url = new URL(window.location.href);
  url.searchParams.set("scenario", scenarioSelect.value);
  void navigateSession(url.href);
});
getElement<HTMLButtonElement>("#export-legacy-tuning").addEventListener("click", () => {
  const status = getElement<HTMLElement>("#legacy-tuning-status");
  try {
    const blob = new Blob([exportLegacyTuningPresets(window.localStorage)], { type: "application/json" });
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = "legacy-tuning-presets.json"; link.click();
    URL.revokeObjectURL(url);
    status.textContent = "Legacy presets exported without applying gameplay overrides.";
  } catch (error: unknown) {
    console.error("Could not export legacy tuning presets", error);
    status.textContent = "Export failed: browser storage is unavailable.";
  }
});
const connectionStatus = getElement<HTMLElement>("#connection-status");
const playButtonStatus = getElement<HTMLElement>("#play-button-status");
const deployArrivalStatus = getElement<HTMLElement>("#deploy-arrival-status span");
const retryConnection = getElement<HTMLButtonElement>("#retry-connection");
const menuCancelConnection = getElement<HTMLButtonElement>("#menu-cancel-connection");
const newSession = getElement<HTMLButtonElement>("#new-session");
const confirmationDialog = new ConfirmationDialog(
  getElement<HTMLDialogElement>("#confirmation-dialog"),
  getElement<HTMLElement>("#confirmation-title"),
  getElement<HTMLElement>("#confirmation-message"),
  getElement<HTMLButtonElement>("#confirmation-accept"),
  getElement<HTMLButtonElement>("#confirmation-cancel"),
);
function gameplayReady(): boolean {
  return physicsReady && network?.status === "online" && sessionWorldLoad.status === "ready";
}

function canCancelConnection(): boolean {
  const status = network?.status;
  return sessionWorldLoad.status === "loading" || status === "connecting" ||
    status === "synchronizing" || status === "reconnecting";
}

function finishDeployArrival(): void {
  deployOnArrival = false;
  document.documentElement.classList.remove("deploy-arrival");
}
function handleSessionWorldFailure(error: unknown): void {
  if (editorPreview) { editorPreview.exit(String(error)); return; }
  sessionWorldError = `Map could not be loaded: ${error instanceof Error ? error.message : String(error)}`;
  console.error("Could not install the session world", error);
  finishDeployArrival();
  sessionMenu.resetResults();
  gameMenu.openDeployMenu();
  void network?.disconnect().catch((leaveError: unknown) => {
    console.warn("Could not close the failed map session", leaveError);
  });
}
function updateConnectionControls(): void {
  const status = network?.status ?? "error";
  if (deployOnArrival && gameplayReady() && sessionMenu.mapSelected && !sessionMenu.ended) {
    hasDeployed = true;
    roundTransitions.onDeploy();
    gameMenu.resumeGameplay(false);
    scoreboard.hide();
    setToast("DEPLOYED", 4, "CLICK THE GAME TO CAPTURE THE MOUSE");
    finishDeployArrival();
    editorPreview?.ready();
  } else if (deployOnArrival && (status === "error" || status === "ended" || (status === "online" && sessionMenu.ended))) {
    finishDeployArrival();
    if (editorPreview) { editorPreview.exit(networkDetail ?? "Game server unavailable."); return; }
    if (!sessionMenu.resultsOpen) gameMenu.openDeployMenu();
  }
  playButton.disabled = !sessionMenu.mapSelected || (pendingSession ? sessionSwitchInProgress : !gameplayReady() || sessionMenu.ended);
  const actionLabel = !sessionMenu.mapSelected ? "SELECT A MAP" : hasDeployed && !pendingSession ? "RESUME" : "DEPLOY";
  playButtonLabel.textContent = actionLabel;
  playButton.setAttribute("aria-label", actionLabel === "SELECT A MAP" ? "Select a map before deploying" : actionLabel === "RESUME" ? "Resume gameplay" : "Deploy to selected map");
  resetSceneButton.disabled = !physicsReady || !network;
  const canCancel = canCancelConnection();
  // Only show the cancellation action while a connection can be cancelled.
  menuCancelConnection.hidden = !canCancel;
  menuCancelConnection.textContent = "CANCEL CONNECTION";
  retryConnection.hidden = !network || (!canCancel && status !== "error" && status !== "disconnected");
  retryConnection.textContent = canCancel ? "CANCEL CONNECTION" : "RETRY CONNECTION";
  newSession.hidden = !network || status !== "ended";
  const labels = {
    disconnected: "Not connected.",
    connecting: "Connecting to game server…",
    synchronizing: "Synchronizing session…",
    online: "Server session ready",
    reconnecting: "Reconnecting…",
    error: "Connection unavailable",
    ended: "Session ended or expired",
  } as const;
  const guidance = sessionWorldError ? "Retry to join the selected map, or choose another map."
    : status === "reconnecting" ? "The world continues and your player remains vulnerable."
    : status === "error" ? "Start the local server with npm start, or check your server URL, then Retry."
    : status === "ended" ? "Start a new session to continue." : undefined;
  const loadingWorld = sessionWorldLoad.status === "loading";
  const arrivalLabel = loadingWorld ? "Loading game world…" : "Joining game…";
  if (deployArrivalStatus.textContent !== arrivalLabel) deployArrivalStatus.textContent = arrivalLabel;
  const subtitle = pendingSession ? "Switch to selected mode" : sessionWorldError ? "Map load failed"
    : loadingWorld ? "Loading game world…" : status !== "online" ? labels[status]
    : !physicsReady ? "Loading game world…"
    : sessionMenu.ended ? "Waiting for round restart"
    : labels.online;
  if (playButtonStatus.textContent !== subtitle) playButtonStatus.textContent = subtitle;
  const detail = sessionWorldError ?? networkDetail;
  const announcement = [subtitle, detail, guidance].filter(Boolean).join(" ");
  connectionStatus.classList.toggle("visually-hidden", !guidance && !detail);
  if (connectionStatus.textContent !== announcement) connectionStatus.textContent = announcement;
}
updateConnectionControls();
async function startFreshSession(): Promise<void> {
  hasDeployed = false;
  if (!physicsReady || !network) {
    setToast("SESSION UNAVAILABLE", 3, networkDetail ?? "WAIT FOR WORLD INITIALIZATION");
    return;
  }
  await network.connectFresh();
}
async function requestFreshSession(): Promise<void> {
  browserInput.clearKeys();
  const confirmed = await confirmationDialog.confirm({
    title: "Start a fresh session?",
    message: "This leaves the current session and creates a new server-backed world. Other players may remain in the old room.",
    confirmLabel: "Start fresh session",
  });
  if (confirmed) await startFreshSession();
}
async function navigateSession(href: string): Promise<void> {
  await network?.disconnect();
  window.location.href = href;
}
function cancelConnection(): void {
  if (editorPreview) { editorPreview.exit(); return; }
  // Invalidate an in-flight connection attempt immediately. If there is no
  // pending attempt, this is simply a safe route back to the Deploy menu.
  const shouldDisconnect = canCancelConnection();
  finishDeployArrival();
  gameMenu.openDeployMenu();
  // Do not let a slow/rejected transport leave() block the menu recovery path.
  if (shouldDisconnect) {
    void network?.disconnect().catch((error: unknown) => {
      console.warn("Connection cancellation cleanup failed", error);
    });
  }
}
menuCancelConnection.addEventListener("click", cancelConnection);
retryConnection.addEventListener("click", () => {
  if (!network) return;
  if (canCancelConnection()) cancelConnection();
  else if (physicsReady) void network.connect();
});
getElement<HTMLButtonElement>("#cancel-deploy-arrival").addEventListener("click", cancelConnection);
newSession.addEventListener("click", () => void requestFreshSession());
for (const id of ["session-range", "session-checkpoint", "session-base-destruction"]) {
  getElement<HTMLAnchorElement>(`#${id}`).addEventListener("click", (event) => {
    event.preventDefault();
    if (sessionSwitchInProgress) return;
    const href = (event.currentTarget as HTMLAnchorElement).href;
    const targetMode = getPlayMode(new URL(href, window.location.href).search);
    const destination = targetMode === playMode ? undefined : href;
    if (destination === pendingSession) return;
    pendingSession = destination;
    sessionMenu.browseMode(targetMode);
    for (const card of document.querySelectorAll(".mode-card")) card.removeAttribute("aria-current");
    (event.currentTarget as HTMLAnchorElement).setAttribute("aria-current", "page");
    updateConnectionControls();
  });
}
async function deployFromMenu(): Promise<void> {
  const href = pendingSession;
  if (!sessionMenu.mapSelected || sessionSwitchInProgress) return;
  if (!href) {
    if (sessionMenu.runtimeMapKey === network?.activeMapKey) {
      requestPointerLock();
      return;
    }
    sessionSwitchInProgress = true;
    updateConnectionControls();
    try {
      if (network?.status === "online") {
        browserInput.clearKeys();
        const confirmed = await confirmationDialog.confirm({
          title: "Switch to selected map?",
          message: "Deploying to this map leaves the current room and creates a new server-backed world. Other players may remain in the old room.",
          confirmLabel: "Switch and deploy",
        });
        if (!confirmed) return;
      }
      if (!network) return;
      sessionMenu.rememberMode(playMode);
      deployOnArrival = true;
      await network.connectFresh();
      updateConnectionControls();
    } finally {
      sessionSwitchInProgress = false;
      updateConnectionControls();
    }
    return;
  }
  sessionSwitchInProgress = true;
  updateConnectionControls();
  try {
    if (network?.status === "online") {
      browserInput.clearKeys();
      const confirmed = await confirmationDialog.confirm({
        title: "Leave current session?",
        message: "Deploying to the selected mode leaves this room. The current world may continue for other players.",
        confirmLabel: "Leave and deploy",
      });
      if (!confirmed) return;
    }
    const destination = new URL(href);
    sessionMenu.rememberMode(getPlayMode(destination.search));
    destination.searchParams.set("deployMap", sessionMenu.selectedMapId ?? "");
    await navigateSession(destination.href);
  } finally {
    sessionSwitchInProgress = false;
    updateConnectionControls();
  }
}
const rigPanel = getElement<HTMLElement>("#dev-rig-panel");
const animationHost = getElement<HTMLElement>("#animation-gallery");
const animationStatus = getElement<HTMLElement>("#animation-status");
let animationGallery: import("./presentation/animationGallery").AnimationGallery | undefined;
let animationGalleryLoading = false;
let animationGalleryFailed = false;

function galleryVisible(): boolean {
  return !rigPanel.hidden &&
    !devDiagnostics.hidden && game.classList.contains("menu-open");
}

function updateAnimationGallery(delta: number): void {
  if (!galleryVisible()) {
    animationGallery?.dispose();
    animationGallery = undefined;
    animationGalleryFailed = false;
    return;
  }
  if (animationGallery) {
    animationGallery.update(delta);
    return;
  }
  if (animationGalleryLoading || animationGalleryFailed) return;
  animationGalleryLoading = true;
  animationStatus.textContent = "Loading animation gallery...";
  void import("./presentation/animationGallery")
    .then(({ AnimationGallery }) => AnimationGallery.create(animationHost))
    .then(gallery => {
      if (!galleryVisible()) gallery.dispose();
      else {
        animationGallery = gallery;
        animationStatus.textContent = "Pause, slow down or focus a rig for close inspection. Compare the small-hop and high-jump landings.";
      }
    })
    .catch((error: unknown) => {
      console.error("Animation gallery failed to load", error);
      animationGalleryFailed = true;
      animationStatus.textContent = "Animation gallery failed to load. Reopen this tab to retry.";
    })
    .finally(() => { animationGalleryLoading = false; });
}
const gameMenu = new GameMenu(
  {
    settingsPanel,
    settingsButton,
    classTabButton,
    classPanel,
    settingsControlsPanel,
    settingsGameplayPanel,
    settingsControlsTabButton,
    settingsGameplayTabButton,
    settingsToolsTabButton,
    game,
    startScreen: getElement<HTMLElement>("#start-screen"),
    canvas,
    playButton,
    playButtonLabel,
    resetSceneButton,
    sensitivityInput: mouseSensitivity,
    sensitivityOutput: mouseSensitivityOutput,
    botDifficultyInput,
    botDifficultyOutput,
    playerViewSelect,
    devDiagnostics,
    devPerformance,
    devPhysics,
  },
  (value) => {
    TUNING.player.mouseSensitivity = value;
    persistPersonalSettings();
  },
  () => void requestFreshSession(),
  (percent) => {
    botDifficultyPercent = percent;
    network?.sendBotDifficulty(percent);
    persistPersonalSettings();
  },
  applyPlayerViewMode,
);
const roundTransitions = new RoundTransitions(playMode, network, gameMenu, resumeAfterRespawn);
gameMenu.setPlayButtonMode(false, checkpoint ? "checkpoint" : baseDestruction ? "base destruction" : undefined);
updateConnectionControls();

function applyPlayerViewMode(mode: "first-person" | "third-person"): void {
  playerView.setMode(mode);
  playerViewSelect.value = mode;
  canvas.setAttribute("aria-label", mode === "third-person" ? "Third-person shooter game" : "First-person shooter game");
  updatePlayerCamera(0);
  updateLocalPlayerRig(0, false);
  weaponHolder.visible = mode === "first-person" && !isHoldingObject();
}
const performanceMonitor = new PerformanceMonitor(
  performanceReadout,
  benchmarkStatus,
  (result) => {
    const mode = baseDestruction ? "base-destruction" : checkpoint ? "checkpoint" : "training-range";
    const mapName = runtimeMapDefinition?.name ?? developmentScenario.id;
    const exportedAt = new Date().toISOString();
    const safeName = mapName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "map";
    const filename = `benchmark-${mode}-${safeName}-${exportedAt.replace(/[:.]/g, "-")}.json`;
    try {
      downloadJson(filename, { schemaVersion: 1, exportedAt, mode, map: { name: mapName, bounds: runtimeMapDefinition?.bounds },
        viewport: { width: canvas.width, height: canvas.height }, result });
      setToast(`BENCHMARK EXPORTED: ${filename}`, 3);
    } catch (error: unknown) {
      console.error("Could not export performance benchmark", error);
      setToast("BENCHMARK EXPORT FAILED");
    }
  },
);

const {
  scene,
  camera,
  renderer,
  gradientMap,
} = createThreeWorld(canvas, window.devicePixelRatio);
// Only the isolated benchmark build can expose the capture surface.
const benchmarkFrames: BenchmarkFrame[] = [];
let benchmarkStarted: number | undefined;
let benchmarkLastFrame: number | undefined;
const automatedBenchmark: BenchmarkCapture | undefined =
  import.meta.env.MODE === "benchmark" && new URLSearchParams(location.search).has("benchmark")
    ? {
      ready: false, mapId: null,
      get bots() {
        // Only materialize a scoreboard when the harness actually checks the roster.
        return network?.getScoreboardSnapshot()?.players.filter(actor => actor.bot).length ?? 0;
      },
      connected: false, renderer: "unknown", width: 0, height: 0,
      start() {
        benchmarkFrames.length = 0;
        benchmarkStarted = performance.now();
        benchmarkLastFrame = undefined;
      },
      stop() {
        benchmarkStarted = undefined;
        return benchmarkFrames.slice();
      },
    } : undefined;
const captureParams = automatedBenchmark && new URLSearchParams(location.search);
const cameraRoute = benchmarkRoute(captureParams?.get("camera") ?? undefined);
const benchmarkFixture = captureParams?.get("deployMap")?.startsWith("custom:") ?? false;
if (automatedBenchmark) {
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  automatedBenchmark.renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  window.__game02Benchmark = automatedBenchmark;
}
const toonMaterial = createToonMaterialFactory(gradientMap);
const playerView = new PlayerView(camera);
const lifecycleCamera = new LifecycleCamera(camera);
const victoryCamera = new VictoryCamera();
const reduceVictoryMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const repairFeedback = new RepairFeedback(scene, getElement<HTMLElement>);
const fieldToolVisuals = new FieldToolVisuals(scene);
const artilleryView = new ArtilleryView();
let artilleryPhysics: ArtilleryPhysics | undefined;
let artilleryRequestId = 0;
let artilleryAimAt = 0;
let artilleryPrediction: THREE.Vector3 | undefined;
let remoteFieldTools: ReadonlyMap<string, FieldToolView> = new Map();
let fieldToolPreview: "artillery" | undefined;
const spotMarkers = new SpotMarkers(scene);
const classEquipment = new ClassEquipmentControls();
const classEquipmentFeedback = getElement<HTMLElement>("#class-equipment-feedback");
const classEquipmentTitle = getElement<HTMLElement>("#class-equipment-title");
const classEquipmentDetail = getElement<HTMLElement>("#class-equipment-detail");
const cameraSurfaces: THREE.Object3D[] = [];

/**
 * A target's only visible body is its powered ragdoll rig (see RagdollSystem). `root` tracks the
 * gameplay position; `root.visible` doubles as the alive flag.
 */
type TargetState = {
  id: string;
  root: THREE.Group;
  bodyColor: THREE.ColorRepresentation;
  weaponSlot: RagdollWeaponSlot;
  mirroredWeaponSlot?: RagdollWeaponSlot;
};
type VectorTuple = [number, number, number];

const WORLD_MATERIALS = {
  ...BASE_AUTHORED_COLORS,
  ...FIELD_COLORS,
  "material-base-1": 0x898375,
  "material-base-2": 0x898375,
  "material-base-hq": 0x989080,
  "material-base-steel": 0x464e4b,
  "material-base-sheet": 0x5d6457,
  [WINDOW_GLASS_MATERIAL_ID]: 0xb9e8e1,
  "material-base-ammo": 0x7f9b37,
  "material-base-health": 0xf1dfc5,
  "material-ground": 0x80977f,
  "material-grid": 0x4c6157,
  "material-boundary": 0x62766a,
  "material-building-left": 0xc2b59b,
  "material-building-roof": 0x39463d,
  "material-building-trim": 0x586253,
  "material-building-right": 0x9f907c,
  "material-cover-left": 0x79968c,
  "material-cover-right": 0xd2c391,
  "material-supply-station": 0x687343,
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
  "material-barrel-wood": 0x8a5a34,
  "material-barrel-explosive": 0xc0392b,
} as const;
type WorldMaterialId = keyof typeof WORLD_MATERIALS;
const worldInspector = new WorldInspector();
const allColliders: BoxCollider[] = [];
const shotBlockers: THREE.Object3D[] = [];
const officialMapObjects: THREE.Object3D[] = [];
let officialColliderCount = 0;
let officialShotBlockers: THREE.Object3D[] = [];
let runtimeMapWorld: RuntimeMapWorld | undefined;
let runtimeMapDefinition: RuntimeMapDefinition | undefined;
let runtimeMapScene: RuntimeMapScene | undefined;
let runtimeMapBrickRenderer: SpatialBrickRenderer | undefined;
let runtimeMapBuildingArt: RuntimeMapBuildingArt | undefined;
let runtimeMapDebrisIndexes: number[] = [];
let runtimeMapFractureClient: RuntimeMapFractureClient | undefined;
let runtimeMapBarrelIndexes: number[] = [];
let runtimeMapMeshes = new Set<THREE.Object3D>();
let runtimeMapInspectionRoots: THREE.Object3D[] = [];
const ragdollInspectionRoots = new Map<string, THREE.Mesh[]>();
let structuralColliders: StructuralColliders | undefined;
const runtimeMapColliders: ReturnType<PhysicsSandbox["addStaticBoxCollider"]>[] = [];
const runtimeSupplyColliders = new Map<string, ReturnType<PhysicsSandbox["addStaticBoxCollider"]>>();
const baseLockers: { mesh: THREE.Mesh; details: THREE.Group; collider: number }[] = [];
const packActorId = () => network?.status === "online" ? network.localId : LOCAL_RAGDOLL_ID;
const medicalKitVisuals = new SupplyPackVisuals(scene, shotBlockers, "medical", packActorId, () => syncWeaponPresentation());
const ammoCrateVisuals = new SupplyPackVisuals(scene, shotBlockers, "ammo", packActorId, () => syncWeaponPresentation());
const supplyTransfers = new SupplyTransferEffects(scene);
const explosionEffects = new ExplosionEffects(scene);
const impacts = new SurfaceImpacts(scene);
void impacts.loadGround().catch(error => console.warn("Ground impact assets unavailable", error));
void impacts.load().catch(error => console.warn("Water impact assets unavailable", error));
const muzzleEffects = new MuzzleEffects(scene);
const supplyRecipient = new THREE.Vector3();
const sentryClient = new SentryClient(playerInteractionCamera, scene, {
  actorId: () => packActorId() ?? LOCAL_RAGDOLL_ID,
  status: () => network?.status ?? "disconnected",
  variant: () => soldierClassSelection.activeToolOptionIds.map(sentryVariantForTool)
    .find((variant) => variant !== undefined),
  holdingOther: () => isHoldingObject() && !sentryClient.held() && !sentryClient.previewActive,
  yaw: () => player.yaw,
  notice: medicalKitNotice,
  send: (request) => network?.sendSentryAction(request),
}, shotBlockers);
const targets: TargetState[] = [];
const projectileGeometry = new THREE.SphereGeometry(1, 10, 8);
const projectileMaterials = {
  bullet: new THREE.MeshBasicMaterial({ color: 0xffe6a3 }),
  impactGrenade: new THREE.MeshBasicMaterial({ color: 0xff722c }),
  grenade: new THREE.MeshBasicMaterial({ color: 0xb2cb54 }),
  stickyBomb: new THREE.MeshBasicMaterial({ color: 0xbc823e }),
};
const firearmFlight = new FirearmFlight(scene, projectileGeometry, projectileMaterials.bullet);
const explosions: {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  timer: number;
  duration: number;
  size: number;
}[] = [];

const player = {
  position: new THREE.Vector3(sessionSpawn.x, sessionSpawn.y, sessionSpawn.z),
  velocity: new THREE.Vector3(),
  verticalVelocity: 0,
  yaw: objective ? Math.PI : 0,
  pitch: -0.025,
  grounded: true,
  isCrouching: false,
  spawnPoint: new THREE.Vector3(sessionSpawn.x, sessionSpawn.y, sessionSpawn.z),
};

let browserInput: BrowserInputAdapter;
const playerHealth = new PlayerHealth(100, 2.5);
const weaponSystem = new WeaponSystem([...PERSONAL_WEAPONS, STICKY_BOMB]);
const remoteLoadouts = new Map<string, PlayerClassLoadoutSnapshot>();
const playerHelmets = new Map<string, boolean>();
const detachedHelmets: { lifetime: number; visual: ReturnType<typeof animateDetachedHelmet> }[] = [];
const HELMET_FADE_SECONDS = 0.35;

let pointerLocked = false;
let scoreboardKeyboardHeld = false;
let scoreboardRefreshAt = 0;
let aimHeld = false;
let fireHeld = false;
let stickyBombMode: "bomb" | "detonator" = "bomb";
let breachReturnWeapon = 0;
let recoil = 0;
let hitMarkerTimer = 0;
let playerDamageFlashTimer = 0;
let grenadeCooldown = 0;
let grenadeAmmo = 0;
let punchAt: number | undefined;

function localPunchElapsed(now = performance.now() / 1000): number | undefined {
  if (punchAt === undefined) return;
  const elapsed = Math.max(0, now - punchAt);
  if (elapsed < PUNCH.durationSeconds) return elapsed;
  punchAt = undefined;
}
let lastWheelWeaponSwitch = -Infinity;
let botDifficultyPercent = DEFAULT_PERSONAL_SETTINGS.botDifficulty;

function browserStorage(): Storage | undefined {
  try { return window.localStorage; }
  catch (error: unknown) {
    console.warn("Personal settings storage is unavailable", error);
    return undefined;
  }
}

function persistPersonalSettings(): void {
  const storage = browserStorage();
  if (!storage || !savePersonalSettings(storage, {
    mouseSensitivity: TUNING.player.mouseSensitivity,
    botDifficulty: botDifficultyPercent,
  })) setToast("SETTINGS COULD NOT BE SAVED", 3, "BROWSER STORAGE IS UNAVAILABLE");
}

function applyPersonalSettings(settings: PersonalSettings): void {
  TUNING.player.mouseSensitivity = settings.mouseSensitivity;
  mouseSensitivity.value = String(settings.mouseSensitivity);
  mouseSensitivityOutput.value = (settings.mouseSensitivity * 1000).toFixed(1);
  botDifficultyPercent = settings.botDifficulty;
  botDifficultyInput.value = String(settings.botDifficulty);
  botDifficultyOutput.value = String(settings.botDifficulty) + "%";
  updateHud();
}

const initialTuningStorage = browserStorage();
applyPersonalSettings(initialTuningStorage
  ? loadPersonalSettings(initialTuningStorage)
  : DEFAULT_PERSONAL_SETTINGS);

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

function buildArena() {
  const existingChildren = new Set(scene.children);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(38, 38),
    toonMaterial(WORLD_MATERIALS["material-ground"]),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);
  cameraSurfaces.push(ground);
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

  for (const box of baseDestruction ? BASE_BOXES : checkpoint ? CHECKPOINT_BOXES : developmentScenario.arenaBoxes) {
    const collider = allColliders.length;
    const mesh = createBox(
      box.id,
      box.position,
      box.size,
      box.materialId as WorldMaterialId,
      { collidable: box.collidable, blocksShots: box.blocksShots },
    );
    if (box.supplyStation) {
      const details = createSupplyStationDetails(mesh);
      details.position.copy(mesh.position);
      scene.add(details);
      worldInspector.setVisualRoot(mesh, details);
      if (baseDestruction) baseLockers.push({ mesh, details, collider });
    }
  }

  // Keep the static collider offsets aligned with the shared brick indexes.
  brickColliderBase = allColliders.length;
  allColliders.push(...BRICK_COLLIDERS);
  const brickColor = (materialId: string) => WORLD_MATERIALS[materialId as WorldMaterialId] ?? 0xc3b295;
  const glassMaterial = toonMaterial(0xffffff, { transparent: true, opacity: 0.42, depthWrite: false });
  brickRenderer = new BrickRenderer(scene, ARENA_BRICKS, brickColor, toonMaterial(0xffffff), glassMaterial);
  shotBlockers.push(brickRenderer.mesh);
  if (brickRenderer.paneMesh) {
    shotBlockers.push(brickRenderer.paneMesh);
    worldInspector.register(brickRenderer.paneMesh, {
      objectId: "window-panes",
      materialId: WINDOW_GLASS_MATERIAL_ID,
      clonedMaterial: false,
    });
  }
  worldInspector.register(brickRenderer.mesh, {
    objectId: "structure-bricks",
    displayName: "Structure",
    materialId: "material-structure-wall",
    clonedMaterial: false,
    team: baseDestruction ? "Mixed ownership · Team 1 and Team 2 bases" : "Neutral / map-owned",
    diagnostics: () => [
      "SOURCE  Official map structure renderer",
      "RENDERING  Aggregated instanced brick mesh",
      "INSPECTION  Individual bricks are not separate selectable objects.",
      `INTACT BRICKS  ${bricks.snapshot().filter((brick) => brick.value > 0).length} / ${ARENA_BRICKS.length}`,
    ],
  });
  pieceRenderer = new FracturePieceRenderer(
    scene,
    brickColor,
    toonMaterial(0xffffff),
    glassMaterial,
    ARENA_BRICKS.length + MAX_FRACTURE_PIECES * 4,
    MAX_FRACTURE_PIECES * 4,
  );
  for (const { index, value } of bricks.snapshot()) brickRenderer.setBrick(index, value);
  if (baseDestruction) {
    void import("./adapters/rendering/three/baseBuildingArt")
      .then(({ BaseBuildingArt }) => BaseBuildingArt.load(scene, toonMaterial, (index) => bricks.isIntact(index)))
      .then((art) => { baseBuildingArt = art; art.setVisible(!runtimeMapWorld); })
      .catch((error: unknown) => console.error("Could not load Base Destruction building art", error));
  }

  if (!objective) {
    for (const definition of developmentScenario.targets) createTarget(definition);
  } else if (checkpoint) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(CHECKPOINT_POINT.radius - 0.1, CHECKPOINT_POINT.radius, 36),
      new THREE.MeshBasicMaterial({ color: 0xe6bb61, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(CHECKPOINT_POINT.x, 0.02, CHECKPOINT_POINT.z);
    scene.add(ring);
  }
  officialMapObjects.push(...collectOfficialMapObjects(scene, existingChildren, pieceRenderer.sceneObjects));
  officialColliderCount = allColliders.length;
  officialShotBlockers = [...shotBlockers];
}

function isObjectEffectivelyVisible(object: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

function syncRuntimeMapStructureVisibility(playExplosion = false): void {
  if (!runtimeMapWorld || !runtimeMapScene) return;
  const collapsed = runtimeMapCollapsedTeams(runtimeMapWorld);
  for (const supply of runtimeMapWorld.supplies) {
    const standing = runtimeMapSupplyStanding(runtimeMapWorld, supply, collapsed);
    const root = runtimeMapScene.roots.get(supply.id);
    if (playExplosion && root?.visible && !standing && supply.team && collapsed.has(supply.team)) {
      explosionEffects.play(root.position);
    }
    runtimeMapScene.setEntityVisible(supply.id, standing);
    runtimeSupplyColliders.get(supply.id)?.setEnabled(standing);
  }
  const nonMapBlockers = shotBlockers.filter((blocker) => !runtimeMapMeshes.has(blocker));
  shotBlockers.splice(0, shotBlockers.length, ...nonMapBlockers,
    ...[...runtimeMapMeshes].filter(isObjectEffectivelyVisible));
}

function clearRuntimeMapInspection(): void {
  for (const root of runtimeMapInspectionRoots) {
    worldInspector.unregister(root);
    if (root.userData.runtimeMapInspectionProxy === true) {
      disposeRuntimeMapStructureInspectionProxy(root as THREE.Group);
    }
  }
  runtimeMapInspectionRoots = [];
}

function registerRuntimeMapInspection(map: RuntimeMapDefinition, roots: ReadonlyMap<string, THREE.Object3D>): void {
  const byId = new Map(map.entities.map((entity) => [entity.id, entity] as const));
  const structuralVisualIds = new Set(map.entities.flatMap((entity) =>
    entity.kind === "structure" && entity.visualEntityId ? [entity.visualEntityId] : []));
  const label = (candidate: RuntimeMapDefinition["entities"][number]) =>
    "name" in candidate && candidate.name?.trim() ? candidate.name.trim() : candidate.id;

  for (const entity of map.entities) {
    if (entity.kind === "group" || entity.kind === "spawn-point" ||
        (entity.kind === "asset" && structuralVisualIds.has(entity.id))) continue;
    const root = roots.get(entity.id);
    if (!root) continue;
    // Structural GLB component nodes are hidden behind BrickRenderer. Register a matching
    // invisible proxy instead, so inspection follows the visible destructible footprint.
    const inspectionRoot = entity.kind === "structure"
      ? createRuntimeMapStructureInspectionProxy(entity)
      : root;
    if (entity.kind === "structure") scene.add(inspectionRoot);

    const parent = entity.parentId ? byId.get(entity.parentId) : undefined;
    let group = parent?.kind === "group" ? parent : undefined;
    let ancestor = parent;
    let team = "team" in entity ? entity.team : undefined;
    const visited = new Set<string>();
    while (ancestor && !visited.has(ancestor.id)) {
      visited.add(ancestor.id);
      if (!group && ancestor.kind === "group") group = ancestor;
      if (team === undefined && "team" in ancestor && ancestor.team != null) team = ancestor.team;
      ancestor = ancestor.parentId ? byId.get(ancestor.parentId) : undefined;
    }
    const children = map.entities.filter((candidate) => candidate.parentId === entity.id);
    const attached = map.entities.filter((candidate) => candidate.kind === "supply" && candidate.attachmentParentId === entity.id);
    const diagnostics: string[] = [
      "4. TRANSFORM",
      `   Position: ${root.position.x.toFixed(2)}, ${root.position.y.toFixed(2)}, ${root.position.z.toFixed(2)}`,
      `   Rotation: ${THREE.MathUtils.radToDeg(root.rotation.x).toFixed(1)}°, ${THREE.MathUtils.radToDeg(root.rotation.y).toFixed(1)}°, ${THREE.MathUtils.radToDeg(root.rotation.z).toFixed(1)}°`,
      `   Scale: ${root.scale.x.toFixed(2)}, ${root.scale.y.toFixed(2)}, ${root.scale.z.toFixed(2)}`,
      "5. PHYSICS",
    ];
    if (entity.kind === "asset") diagnostics.push(`   Asset: ${entity.assetId}`, "   Body: No independent runtime body registered for this visual asset.");
    if (entity.kind === "structure") diagnostics.push("   Body: Server-owned static structural colliders.");
    if (entity.kind === "supply") diagnostics.push(`   Supply: ${entity.supplyType} / ${entity.variant}`, "   Body: No independent dynamic body registered for this visual.");
    if (entity.kind === "objective") diagnostics.push(`   Capture radius: ${entity.radius.toFixed(2)} m`, `   Occupancy height: ${entity.occupancyHeight.toFixed(2)} m`, "   Body: Gameplay capture volume; visual marker only.");
    diagnostics.push("6. DAMAGE");
    if (entity.kind === "structure") diagnostics.push(
      `   Profile: ${entity.profileId}`,
      `   Components: ${entity.components.length}`,
      `   Maximum configured integrity: ${entity.components.reduce((sum, component) => sum + component.maxIntegrity, 0).toFixed(0)}`,
    );
    else diagnostics.push("   Damage: No per-entity damage state is exposed for this visual.");
    diagnostics.push("7. INTERACTION", "   Interaction: Determined by the entity's runtime gameplay type.");
    if (entity.kind === "structure") diagnostics.push("8. STRUCTURE", `   Structural components: ${entity.components.length}`);
    worldInspector.register(inspectionRoot, {
      objectId: entity.id,
      displayName: entity.name?.trim() || (entity.kind === "structure" ? "Structure" :
        entity.kind === "asset" ? entity.assetId : entity.kind === "supply" ? `${entity.supplyType} supply` : "Objective"),
      materialId: entity.kind === "structure" ? "runtime-structure-components" : "runtime-map-visual",
      clonedMaterial: false,
      allowInvisibleProxy: entity.kind === "structure",
      team: team === 1 ? "Team 1" : team === 2 ? "Team 2" : "Unassigned / neutral",
      parentId: parent ? label(parent) : undefined,
      groupId: group ? label(group) : undefined,
      childObjects: children.map(label),
      attachedProps: attached.map(label),
      diagnostics: () => {
        if (entity.kind !== "structure") return diagnostics;
        const componentIndexes = runtimeMapWorld?.componentBrickIds.get(entity.id);
        const indexes = componentIndexes ? [...componentIndexes.values()].flat() : [];
        const intact = indexes.filter((index) => runtimeMapWorld?.integrity.isIntact(index)).length;
        return [...diagnostics, `   Current intact structural colliders: ${intact} / ${indexes.length}`];
      },
    });
    runtimeMapInspectionRoots.push(inspectionRoot);
  }
}

function clearRuntimeMapBarrelBodies(): void {
  if (!physicsSandbox) return;
  for (const index of [...runtimeMapBarrelIndexes].sort((a, b) => b - a)) {
    const mesh = physicsMeshes[index];
    if (mesh) {
      const blockerIndex = shotBlockers.indexOf(mesh);
      if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
      worldInspector.unregister(mesh);
      scene.remove(mesh);
      mesh.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.geometry.dispose();
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) material.dispose();
      });
      physicsMeshes.splice(index, 1);
    }
    const fire = boxFires.get(index);
    if (fire) scene.remove(fire.fire.root);
    const shifted = [...boxFires.entries()].filter(([key]) => key !== index)
      .map(([key, value]) => [key > index ? key - 1 : key, value] as const);
    boxFires.clear();
    for (const [key, value] of shifted) boxFires.set(key, value);
    physicsSandbox.removeRuntimeBox(index);
  }
  runtimeMapBarrelIndexes = [];
}

function clearRuntimeMap(): void {
  physicsSandbox?.setTerrain();
  clearRuntimeMapBarrelBodies();
  runtimeMapFractureClient?.clear();
  runtimeMapFractureClient = undefined;
  if (runtimeMapDebrisIndexes.length) fractureDebris?.unregisterBricks(runtimeMapDebrisIndexes);
  runtimeMapDebrisIndexes = [];
  runtimeMapBuildingArt?.dispose();
  runtimeMapBuildingArt = undefined;
  runtimeMapBrickRenderer?.dispose();
  runtimeMapBrickRenderer = undefined;
  clearRuntimeMapInspection();
  resetWater();
  renderer.domElement.style.filter = "";
  runtimeMapScene?.dispose();
  runtimeMapScene = undefined;
  runtimeMapWorld = undefined;
  runtimeMapDefinition = undefined;
  applyAtmosphere(scene, camera);
  impacts.clear();
  for (let index = shotBlockers.length - 1; index >= 0; index--) {
    if (runtimeMapMeshes.has(shotBlockers[index])) shotBlockers.splice(index, 1);
  }
  runtimeMapMeshes.clear();
  structuralColliders?.dispose();
  structuralColliders = undefined;
  for (const collider of runtimeMapColliders.splice(0)) physicsSandbox?.removeStaticBoxCollider(collider);
  runtimeSupplyColliders.clear();
}

function restoreOfficialMap(): void {
  for (let index = 0; index < officialColliderCount; index += 1) physicsSandbox?.setStaticColliderEnabled(index, true);
  for (const object of officialMapObjects) object.visible = true;
  baseBuildingArt?.setVisible(true);
  shotBlockers.splice(0, shotBlockers.length, ...composeMapShotBlockers(
    officialShotBlockers, new Set(), physicsMeshes.slice(0, physicsSandbox?.baseBoxCount ?? 0),
  ));
  for (const target of targets) {
    target.root.visible = true;
    removeRagdoll(target.id);
  }
  spawnTargetRigs();
}

async function applyRuntimeMap(
  map: RuntimeMapDefinition | undefined,
  brickSnapshot: readonly { index: number; value: number }[],
  isCurrent: () => boolean,
): Promise<void> {
  clearRuntimeMap();
  if (!map) {
    restoreOfficialMap();
    applyBrickChanges(bricks.restore(brickSnapshot), undefined, false);
    return;
  }

  try {
    const nextWorld = buildRuntimeMapWorld(map);
    runtimeMapDebrisIndexes = fractureDebris?.registerBricks(nextWorld.bricks).map(({ index }) => index) ?? [];
    nextWorld.integrity.restore(brickSnapshot);
    runtimeMapWorld = nextWorld;
    runtimeMapDefinition = map;
    applyAtmosphere(scene, camera, map.atmosphere);
    runtimeMapFractureClient = new RuntimeMapFractureClient(nextWorld, fractureDebris, runtimeMapDebrisIndexes, {
      settledSources: () => new Set([...serverRubble.values()].map(({ chunk }) => chunk.source)),
      onBrickChange: (change) => {
        structuralColliders?.changed(change.index);
        runtimeMapBrickRenderer?.setBrick(change.index, change.value);
        runtimeMapBuildingArt?.setBrick(change.index, change.value > 0);
      },
      onChangesApplied: () => {
        structuralColliders?.flush();
        syncRuntimeMapStructureVisibility(true);
      },
    });
    const stagedRoot = new THREE.Group();
    const nextScene = await buildRuntimeMapScene(map, stagedRoot);
    if (!isCurrent()) {
      nextScene.dispose();
      return;
    }
    physicsSandbox?.setTerrain(map.terrain);
    runtimeMapScene = {
      ...nextScene,
      dispose: () => {
        stagedRoot.removeFromParent();
        nextScene.dispose();
      },
    };
    scene.add(stagedRoot);
    registerRuntimeMapInspection(map, nextScene.roots);
    runtimeMapBrickRenderer = new SpatialBrickRenderer(
      scene,
      nextWorld.bricks,
      (materialId) => WORLD_MATERIALS[materialId as WorldMaterialId] ?? 0xc3b295,
      brickRenderer
        ? (Array.isArray(brickRenderer.mesh.material) ? brickRenderer.mesh.material[0] : brickRenderer.mesh.material)
        : toonMaterial(0xffffff),
      brickRenderer?.paneMesh
        ? (Array.isArray(brickRenderer.paneMesh.material) ? brickRenderer.paneMesh.material[0] : brickRenderer.paneMesh.material)
        : toonMaterial(0xffffff, { transparent: true, opacity: 0.42, depthWrite: false }),
      nextWorld.regions,
    );
    runtimeMapBuildingArt = new RuntimeMapBuildingArt(
      scene, map, nextWorld, nextScene, toonMaterial, (index) => nextWorld.integrity.isIntact(index),
    );
    for (const components of nextScene.structuralComponents.values()) {
      for (const component of components.values()) component.visible = false;
    }
    for (const { index, value } of nextWorld.integrity.snapshot()) runtimeMapBrickRenderer.setBrick(index, value);
    for (const object of officialMapObjects) object.visible = false;
    baseBuildingArt?.setVisible(false);
    for (const target of targets) {
      for (const mesh of ragdollSystem?.meshes(target.id) ?? []) {
        const index = shotBlockers.indexOf(mesh);
        if (index >= 0) shotBlockers.splice(index, 1);
      }
      target.root.visible = false;
      removeRagdoll(target.id);
    }
    for (let index = 0; index < officialColliderCount; index += 1) physicsSandbox?.setStaticColliderEnabled(index, false);
    if (physicsSandbox) structuralColliders = new StructuralColliders(physicsSandbox, nextWorld);
    for (const ground of map.terrain ? [] : runtimeMapGroundColliders(map.bounds)) {
      const collider = physicsSandbox?.addStaticBoxCollider(
        { x: (ground.minX + ground.maxX) / 2, y: (ground.minY + ground.maxY) / 2, z: (ground.minZ + ground.maxZ) / 2 },
        { x: ground.maxX - ground.minX, y: ground.maxY - ground.minY, z: ground.maxZ - ground.minZ },
      );
      if (collider) runtimeMapColliders.push(collider);
    }
    const collapsed = runtimeMapCollapsedTeams(nextWorld);
    for (const supply of nextWorld.supplies) {
      const bounds = runtimeMapSupplyBounds(supply);
      const collider = physicsSandbox?.addStaticBoxCollider(
        { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2, z: (bounds.minZ + bounds.maxZ) / 2 },
        { x: bounds.maxX - bounds.minX, y: bounds.maxY - bounds.minY, z: bounds.maxZ - bounds.minZ },
      );
      if (!collider) continue;
      collider.setEnabled(runtimeMapSupplyStanding(nextWorld, supply, collapsed));
      runtimeMapColliders.push(collider);
      runtimeSupplyColliders.set(supply.id, collider);
    }
    const mapMeshes = new Set<THREE.Object3D>();
    for (const root of new Set(nextScene.roots.values())) {
      root.traverse((node) => { if (node instanceof THREE.Mesh) mapMeshes.add(node); });
    }
    for (const barrel of nextWorld.barrels) {
      nextScene.setEntityVisible(barrel.id, false);
      nextScene.roots.get(barrel.id)?.traverse((node) => {
        if (node instanceof THREE.Mesh) mapMeshes.delete(node);
      });
    }
    runtimeMapMeshes = mapMeshes;
    const officialMeshes = new Set<THREE.Object3D>();
    for (const root of officialMapObjects) {
      root.traverse((node) => { if (node instanceof THREE.Mesh) officialMeshes.add(node); });
    }
    shotBlockers.splice(0, shotBlockers.length, ...composeMapShotBlockers(
      officialShotBlockers, officialMeshes, physicsMeshes.slice(0, physicsSandbox?.baseBoxCount ?? 0), [...mapMeshes],
    ));
    for (const barrel of nextWorld.barrels) {
      const index = physicsSandbox?.addRuntimeBarrel(
        `runtime-map-barrel:${barrel.id}`,
        { x: barrel.position[0], y: barrel.position[1], z: barrel.position[2] },
        barrel.kind, barrel.radius, barrel.height,
      );
      if (index === undefined) continue;
      runtimeMapBarrelIndexes.push(index);
      addPhysicsMesh(index);
      physicsMeshes[index].scale.set(
        barrel.radius / BARREL_RADIUS, barrel.height / BARREL_HEIGHT, barrel.radius / BARREL_RADIUS,
      );
      const fire = boxFires.get(index);
      if (fire) fire.height = barrel.height;
    }
    syncRuntimeMapStructureVisibility();
  } catch (error) {
    if (!isCurrent()) return;
    clearRuntimeMap();
    restoreOfficialMap();
    throw error;
  }
}

/**
 * Applies brick transitions to collision and rendering. Bricks that break spawn local fracture
 * pieces: destroyed bricks become primitive chips, detached groups fall as compound islands.
 */
function applyBrickChanges(changes: readonly BrickChange[], impact?: FractureImpactPort, spawnPieces = true,
  collapses: readonly CollapseMotion[] = []) {
  const destroyed: number[] = [];
  const detached: number[] = [];
  for (const change of changes) {
    brickRenderer?.setBrick(change.index, change.value);
    baseBuildingArt?.setBrick(change.index, change.value > 0);
    if (physicsSandbox && brickColliderBase >= 0) {
      physicsSandbox.setStaticColliderEnabled(brickColliderBase + change.index, change.value > 0);
    }
    if (change.previous <= 0 || change.value > 0) continue;
    (change.value === 0 ? destroyed : detached).push(change.index);
  }
  syncBaseLockers(spawnPieces);
  if (!spawnPieces || !fractureDebris) return;
  if (destroyed.length) fractureDebris.spawnDestroyed(destroyed, impact);
  const fallByBrick = new Map(collapses.map((fall) => [fall.brick, fall]));
  const settled = new Set([...serverRubble.values()].map(({ chunk }) => chunk.source));
  for (const island of connectedGroups(detached, bricks.adjacency)) {
    if (settled.has(island[0])) continue;
    const witness = island.find((index) => fallByBrick.has(index));
    fractureDebris.spawnIsland(island, impact, witness === undefined ? undefined : fallByBrick.get(witness));
  }
}

function syncBaseLockers(playExplosion: boolean): void {
  baseLockers.forEach(({ mesh, details, collider }, index) => {
    const standing = baseStationStanding(BASE_AMMO_STATIONS[index], (brick) => bricks.isIntact(brick));
    physicsSandbox?.setStaticColliderEnabled(collider, standing);
    if (mesh.visible === standing) return;
    mesh.visible = details.visible = standing;
    if (standing) {
      shotBlockers.push(mesh);
    } else {
      const blocker = shotBlockers.indexOf(mesh);
      if (blocker >= 0) shotBlockers.splice(blocker, 1);
      if (playExplosion) explosionEffects.play(mesh.position);
    }
  });
}

function addServerRubble(id: string, chunk: RubbleChunk): void {
  if (serverRubble.has(id) || !physicsSandbox) return;
  const { x, y, z, sx, sy, sz, qx, qz, qw } = chunk;
  const qy = chunk.qy ?? 0;
  const collider = physicsSandbox.addStaticBoxCollider({ x, y, z }, { x: sx, y: sy, z: sz });
  const rotation = { x: qx, y: qy, z: qz, w: qw };
  collider.setRotation(rotation);
  const mesh = new THREE.Mesh(rubbleGeometry, toonMaterial(0x756e63));
  mesh.position.set(x, y, z);
  mesh.quaternion.set(qx, qy, qz, qw);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  shotBlockers.push(mesh);
  serverRubble.set(id, { chunk, mesh, collider });
  fractureDebris?.clearIsland(chunk.source);
}

function removeServerRubble(id: string): void {
  const rubble = serverRubble.get(id);
  if (!rubble) return;
  physicsSandbox?.removeStaticBoxCollider(rubble.collider);
  scene.remove(rubble.mesh);
  const blocker = shotBlockers.indexOf(rubble.mesh);
  if (blocker !== -1) shotBlockers.splice(blocker, 1);
  serverRubble.delete(id);
}

function clearServerRubble(): void {
  for (const id of serverRubble.keys()) removeServerRubble(id);
}

function localPlayerVelocity() {
  return { x: player.velocity.x, y: player.verticalVelocity, z: player.velocity.z };
}

function createTarget(def: TargetDef) {
  const root = new THREE.Group();
  root.position.set(def.x, 0, def.z);
  scene.add(root);
  targets.push({
    id: def.id,
    root,
    bodyColor: def.id === "target-back"
      ? WORLD_MATERIALS["material-target-gold"]
      : def.id === PRACTICE_TARGET_ID ? 0x8fa3b8 : WORLD_MATERIALS["material-target-red"],
    weaponSlot: -1,
  });
}

/** Builds each target's powered ragdoll body once physics is available. */
function spawnTargetRigs() {
  if (!ragdollSystem) return;
  for (const target of targets) {
    target.mirroredWeaponSlot = undefined;
    ragdollSystem.spawn(target.id, "target", {
      position: { x: target.root.position.x, y: 0, z: target.root.position.z },
      yaw: TARGET_YAW,
      powered: true,
    }, target.weaponSlot, target.bodyColor);
    registerTargetRig(target);
    if (!target.root.visible) ragdollSystem.kill(target.id);
  }
}

function unregisterRagdollInspection(id: string): void {
  for (const mesh of ragdollInspectionRoots.get(id) ?? []) {
    worldInspector.unregister(mesh);
    const blockerIndex = shotBlockers.indexOf(mesh);
    if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
  }
  ragdollInspectionRoots.delete(id);
}

function removeRagdoll(id: string): void {
  unregisterRagdollInspection(id);
  ragdollSystem?.remove(id);
}

function registerRagdollInspection(id: string, kind: "player" | "target", team = 0): void {
  if (!ragdollSystem) return;
  unregisterRagdollInspection(id);
  const parts = RAGDOLL_PARTS;
  const meshes = ragdollSystem.meshes(id);
  const registered: THREE.Mesh[] = [];
  for (const part of parts) {
    const index = RAGDOLL_PARTS.findIndex((definition) => definition.name === part.name);
    const mesh = meshes[index], definition = RAGDOLL_PARTS[index];
    if (!mesh || !definition) continue;
    const connected = RAGDOLL_JOINTS.filter((joint) => joint.parent === part.name || joint.child === part.name)
      .map((joint) => joint.parent === part.name ? joint.child : joint.parent);
    worldInspector.register(mesh, {
      objectId: `ragdoll:${id}:${part.name}`,
      displayName: `${kind === "target" ? "Target" : "Soldier"} ragdoll · ${part.name}`,
      materialId: kind === "target" ? "material-target-red" : "material-soldier-body",
      clonedMaterial: true,
      team: team === 1 ? "Team 1" : team === 2 ? "Team 2" : "Unassigned / unavailable",
      groupId: id,
      childObjects: connected,
      diagnostics: () => {
        const physical = ragdollSystem?.physics.parts(id)?.[index];
        if (!physical) return [
          "4. TRANSFORM", `   Position: ${mesh.position.toArray().map(n=>n.toFixed(2)).join(", ")}`,
          "5. PHYSICS", `   Animated hit shape: ${definition.shape.kind}`,
          "6. DAMAGE", "   Server-authoritative actor damage",
          "9. RAGDOLL", `   Part: ${part.name}`, "   Physics activates on downing or death",
        ];
        const {body,collider} = physical;
        const position = body.translation(), velocity = body.linvel();
        const remaining = ragdollSystem?.remaining(id);
        const lifetime = remaining === undefined ? "Unavailable" : Number.isFinite(remaining) ? `${remaining.toFixed(1)} s` : "Persistent";
        const bodyType = body.isDynamic() ? "Dynamic" : body.isKinematic() ? "Kinematic" : "Fixed";
        return [
          "4. TRANSFORM", `   Position: ${position.x.toFixed(2)}, ${position.y.toFixed(2)}, ${position.z.toFixed(2)}`,
          "5. PHYSICS", `   Body type: ${bodyType}`, `   Shape: ${definition.shape.kind}`,
          `   Mass: ${body.mass().toFixed(2)} kg`, `   Friction: ${collider.friction().toFixed(2)}`,
          `   Restitution: ${collider.restitution().toFixed(2)}`,
          `   Linear speed: ${Math.hypot(velocity.x, velocity.y, velocity.z).toFixed(2)} m/s`,
          `   Enabled: ${body.isEnabled() && collider.isEnabled() ? "Yes" : "No"}`,
          "6. DAMAGE", "   Damage: Cosmetic ragdoll; no independent health or damage simulation.",
          "7. INTERACTION", "   Interaction: Physics collision only; not a pickup object.",
          "9. RAGDOLL", `   Kind: ${kind}`, `   Part: ${part.name}`,
          `   Lifetime remaining: ${lifetime}`,
          `   Powered / animated: ${ragdollSystem?.isPowered(id) ? "Yes" : "No"}`,
          `   Persistent rig: ${ragdollSystem?.isPersistent(id) ? "Yes" : "No"}`,
        ];
      },
    });
    registered.push(mesh);
    if (kind === "target") shotBlockers.push(mesh);
  }
  ragdollInspectionRoots.set(id, registered);
}

function registerTargetRig(target: TargetState): void {
  registerRagdollInspection(target.id, "target", 0);
}

const weaponHolder = new THREE.Group();
camera.add(weaponHolder);
scene.add(camera);
const punchFist = new THREE.Group();
makeGunPart(punchFist, [0.115, 0.12, 0.28], [0.035, -0.035, 0.15], 0x61796c, [0.16, -0.22, 0]);
makeGunPart(punchFist, [0.12, 0.12, 0.08], [0.01, -0.008, 0.075], 0x35433e);
makeGunPart(punchFist, [0.145, 0.108, 0.135], [0, 0, -0.015], 0x4c5c53);
makeGunPart(punchFist, [0.128, 0.055, 0.048], [0, 0.022, -0.077], 0x758377);
makeGunPart(punchFist, [0.056, 0.061, 0.09], [-0.059, -0.034, -0.014], 0x596960, [0, -0.26, 0.13]);
punchFist.visible = false;
camera.add(punchFist);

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

  const models = [carbine, sidekick];
  for (const [model, z] of [[carbine, -0.72], [sidekick, -0.56]] as const) {
    const muzzle = new THREE.Object3D();
    muzzle.name = "socket_muzzle";
    muzzle.position.z = z;
    model.add(muzzle);
  }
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
    const muzzle = new THREE.Object3D();
    muzzle.name = "socket_muzzle";
    muzzle.position.z = -0.36;
    launcher.add(muzzle);
    models.push(launcher);
  }
  {
    const detonator = new THREE.Group();
    makeGunPart(detonator, [0.2, 0.13, 0.3], [0, 0, 0], 0x303b37);
    makeGunPart(detonator, [0.13, 0.08, 0.12], [0, 0.105, -0.02], 0xd94a3f);
    makeGunPart(detonator, [0.08, 0.05, 0.08], [0, 0.17, -0.02], 0xf2d16b);
    makeGunPart(detonator, [0.12, 0.2, 0.12], [0, -0.13, 0.08], 0x795b43, [-0.18, 0, 0]);
    detonator.scale.setScalar(0.9);
    detonator.position.set(0.42, -0.25, -0.78);
    detonator.visible = false;
    weaponHolder.add(detonator);
    models.push(detonator);
  }

  return models;
}

const weaponModels = buildWeaponModels();
let carbineView: CarbineView | undefined;
let sidekickView: SidekickView | undefined;
let visibleWeaponSlot = 0;
const authoredWeaponViews = new Map<AuthoredWeaponSlug, AuthoredWeaponView>();
const authoredWeaponUrls = import.meta.glob<string>(
  "../art/equipment/{assault-rifle,short-barrel-rifle,submachine-gun,light-machine-gun,designated-marksman-rifle,bolt-action-rifle,grenade-launcher,rocket-launcher}/*.glb",
  { query: "?url", import: "default" },
);
const weaponAssetLoader = import("three/addons/loaders/GLTFLoader.js");

function attachLauncherRound(mesh: THREE.Mesh): void {
  if (mesh.getObjectByName("rocket_round")) return;
  const round = authoredWeaponViews.get("rocket-launcher")?.cloneProjectile();
  if (!round) return;
  round.scale.multiplyScalar(1 / mesh.scale.x);
  mesh.add(round);
  hideFieldSurface(mesh);
}

function characterWeaponView(slot: number, actorId: string) {
  const loadout = actorId === LOCAL_RAGDOLL_ID || actorId === PRACTICE_TARGET_ID
    ? soldierClassSelection.activeLoadout : remoteLoadouts.get(actorId);
  if (slot === 1) return sidekickView;
  if (slot === 0) {
    const primary = loadout?.primaryWeaponId ?? "arc-carbine";
    return primary === "arc-carbine" ? carbineView : authoredWeaponViews.get(primary);
  }
  if (slot === GRENADE_LAUNCHER_INDEX) return authoredWeaponViews.get(loadout?.launcherId ?? "grenade-launcher");
}

function localWeaponView(slot: number) {
  return characterWeaponView(slot, LOCAL_RAGDOLL_ID);
}

function playMuzzleEffect(shooterId: string, slot: 0 | 1 | 2): void {
  const own = shooterId === network?.localId;
  const actor = own ? LOCAL_RAGDOLL_ID : shooterId;
  ragdollSystem?.fire(actor);
  if (own) ragdollSystem?.fire(PRACTICE_TARGET_ID);
  const loadout = own ? soldierClassSelection.activeLoadout : remoteLoadouts.get(shooterId);
  const weapon = slot === 0 ? loadout?.primaryWeaponId ?? "arc-carbine"
    : slot === 1 ? "sidekick" : loadout?.launcherId ?? "grenade-launcher";
  let muzzle: THREE.Object3D | undefined;
  if (own && playerView.mode === "first-person" && weaponHolder.visible && !lifecycleCamera.active) {
    muzzle = localWeaponView(slot)?.muzzle ?? weaponModels[slot].getObjectByName("socket_muzzle");
  } else if (ragdollSystem?.has(actor)) {
    muzzle = ragdollSystem.weaponMuzzleSocket(actor, slot);
    if (!muzzle) {
      if (!own && remotePlayers?.has(actor)) remotePlayers.setWeapon(actor, slot);
      else ragdollSystem.setHeldWeapon(actor, slot);
      muzzle = ragdollSystem.weaponMuzzleSocket(actor, slot);
    }
  }
  if (muzzle) muzzleEffects.fire(muzzle, weapon);
}

function firearmMuzzle(shooterId: string, slot: 0 | 1): THREE.Vector3 | undefined {
  const own = shooterId === network?.localId;
  if (own && playerView.mode === "first-person" && weaponHolder.visible && !lifecycleCamera.active) {
    const authored = localWeaponView(slot);
    const muzzle = authored?.root.visible ? authored.muzzle : weaponModels[slot].getObjectByName("socket_muzzle");
    return muzzle?.getWorldPosition(new THREE.Vector3());
  }
  const actor = own ? LOCAL_RAGDOLL_ID : shooterId;
  if (!ragdollSystem?.has(actor)) return;
  const muzzle = ragdollSystem.weaponMuzzle(actor, slot);
  if (muzzle) return muzzle;
  if (!own && remotePlayers?.has(actor)) remotePlayers.setWeapon(actor, slot);
  else ragdollSystem.setHeldWeapon(actor, slot);
  return ragdollSystem.weaponMuzzle(actor, slot);
}

function launcherMuzzle(shooterId: string, takeLocalDeparture = false): THREE.Vector3 | undefined {
  const slot = GRENADE_LAUNCHER_INDEX;
  if (shooterId !== network?.localId) return ragdollSystem?.weaponMuzzle(shooterId, slot);
  if (takeLocalDeparture) {
    const departure = localLauncherDeparture;
    localLauncherDeparture = undefined;
    if (departure && performance.now() - departure.time < EXPLOSIVE_RULES.impactGrenade.cooldown * 1000) return departure.position;
  }
  if (playerView.mode === "third-person") return ragdollSystem?.weaponMuzzle(LOCAL_RAGDOLL_ID, slot);
  if (!weaponHolder.visible || weaponSystem.getActiveIndex() !== slot) return undefined;
  const authored = localWeaponView(slot);
  const muzzle = authored?.root.visible ? authored.muzzle : weaponModels[slot].getObjectByName("socket_muzzle");
  return muzzle?.getWorldPosition(new THREE.Vector3());
}

const arcOpticReady = weaponAssetLoader
  .then(({ GLTFLoader }) =>
    new GLTFLoader().loadAsync(new URL("../art/equipment/arc-carbine/arc-carbine.glb", import.meta.url).href))
  .then((asset) => {
    carbineView = new CarbineView(asset, gradientMap);
    camera.add(carbineView.root);
    syncWeaponPresentation();
    ragdollSystem?.refreshHeldWeapons(0);
    return carbineView.heldWeaponTemplate;
  })
  .catch((error: unknown) => {
    console.error("Could not load the Arc Carbine model", error);
    setToast("ARC CARBINE MODEL UNAVAILABLE", 3, "USING THE ORIGINAL MODEL");
  })
  .then((template) => template ? createArcOptic(template) : undefined)
  .catch((error: unknown) => {
    console.error("Could not load the reusable Arc Optic", error);
    setToast("ARC OPTIC UNAVAILABLE", 3, "USING FACTORY SIGHTS");
    return undefined;
  });

function loadAuthoredWeapon(slug: AuthoredWeaponSlug, sharedRound?: Promise<THREE.Object3D | undefined>) {
  return (async () => {
    const url = authoredWeaponUrls[`../art/equipment/${slug}/${slug}.glb`];
    if (!url) throw new Error(`Missing authored weapon asset: ${slug}`);
    const [{ GLTFLoader }, href] = await Promise.all([weaponAssetLoader, url()]);
    const [asset, optic, round] = await Promise.all([
      new GLTFLoader().loadAsync(href),
      isOpticRifle(slug) || slug === "rocket-launcher" ? arcOpticReady : undefined,
      sharedRound,
    ]);
    const view = new AuthoredWeaponView(asset, gradientMap, slug, optic, round);
    if (isOpticRifle(slug)) view.setOptic(soldierClassSelection.rifleOptic(slug));
    authoredWeaponViews.set(slug, view);
    camera.add(view.root);
    syncWeaponPresentation();
    ragdollSystem?.refreshHeldWeapons(getLauncher(slug) ? GRENADE_LAUNCHER_INDEX : 0);
    return view;
  })().catch((error: unknown) => {
    console.error(`Could not load weapon model: ${slug}`, error);
    setToast("WEAPON MODEL UNAVAILABLE", 3, (getLauncher(slug) ?? getPrimaryWeapon(slug))?.name ?? slug);
    return undefined;
  });
}
const rocketViewReady = loadAuthoredWeapon("rocket-launcher");
for (const { id } of [...PRIMARY_WEAPONS, ...LAUNCHER_CATALOGUE]) {
  if (id === "arc-carbine" || id === "rocket-launcher") continue;
  void loadAuthoredWeapon(id, id === "grenade-launcher" ? rocketViewReady.then((view) => view?.cloneProjectile()) : undefined);
}
void weaponAssetLoader
  .then(({ GLTFLoader }) =>
    new GLTFLoader().loadAsync(new URL("../art/equipment/sidekick/sidekick.glb", import.meta.url).href))
  .then((asset) => {
    sidekickView = new SidekickView(asset, gradientMap);
    camera.add(sidekickView.root);
    syncWeaponPresentation();
    ragdollSystem?.refreshHeldWeapons(1);
  })
  .catch((error: unknown) => {
    console.error("Could not load the Sidekick model", error);
    setToast("SIDEKICK MODEL UNAVAILABLE", 3, "USING THE ORIGINAL MODEL");
  });
const repairToolView = new RepairToolView(camera);
const classEquipmentView = new ClassEquipmentView(camera);
const stickyBombView = createBombModel("stickyBomb", true);
stickyBombView.scale.setScalar(0.9);
stickyBombView.position.set(0.42, -0.25, -0.78);
stickyBombView.visible = false;
weaponHolder.add(stickyBombView);
const proximityBombView = createBombModel("proximityBomb", true);
proximityBombView.scale.copy(stickyBombView.scale);
proximityBombView.position.copy(stickyBombView.position);
proximityBombView.visible = false;
weaponHolder.add(proximityBombView);
const detonatorModel = weaponModels[STICKY_BOMB_INDEX];
const detonatorFallback = [...detonatorModel.children];
const detonatorView = new HeldFieldAsset("breach-detonator", detonatorModel, () => {
  for (const child of detonatorFallback) child.visible = false;
});
/** Each rig owns the resources of its weapon clone. */
function createCharacterHeldWeapon(slot: RagdollWeaponSlot, id: string): THREE.Group {
  if (slot === -1) return new THREE.Group();
  const authoredWeapon = characterWeaponView(slot, id)?.heldWeaponTemplate;
  const source = authoredWeapon ?? weaponModels[slot];
  const weapon = source.clone(true);
  if (slot === 0 && (id === LOCAL_RAGDOLL_ID || id === PRACTICE_TARGET_ID)) {
    const rifle = soldierClassSelection.activeLoadout.primaryWeaponId;
    if (isOpticRifle(rifle)) showRifleOptic(weapon, soldierClassSelection.rifleOptic(rifle));
  }
  weapon.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (!Array.isArray(object.material) && object.material.visible && !object.material.transparent &&
        !(object instanceof THREE.SkinnedMesh) && !object.morphTargetInfluences) {
      object.userData.batchSource = object.geometry.uuid + ":" + object.material.uuid;
    }
    object.geometry = object.geometry.clone();
    if (Array.isArray(object.material)) {
      object.material = object.material.map((material) => material.clone());
    } else {
      object.material = object.material.clone();
      if (object.material instanceof THREE.MeshBasicMaterial) object.visible = false;
    }
    object.frustumCulled = false;
  });
  if (!authoredWeapon) {
    weapon.position.set(0, -0.04, -0.04);
    weapon.scale.multiplyScalar(0.55);
  }
  weapon.visible = true;
  return weapon;
}

function updateHud() {
  const activeWeapon = weaponSystem.getActive();
  grenadeReadout.textContent = String(grenadeAmmo);
  activeClassBadge.textContent = getSoldierClassDefinition(soldierClassSelection.activeClassId)?.name
    ?? soldierClassSelection.activeClassId;
  const proximity = equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds) === "proximityBomb";
  gameHud.update({
    weapon: weaponSystem.getActiveIndex() === STICKY_BOMB_INDEX
      ? { ...activeWeapon, name: proximity ? "PROXIMITY BOMBS" : stickyBombMode === "bomb" ? "BREACH CHARGES" : "REMOTE DETONATOR",
        type: proximity ? "LMB THROW / AUTO PROXIMITY / Q RETURN" : stickyBombMode === "bomb" ? "LMB THROW / RMB DETONATOR / Q RETURN" : "LMB DETONATE / RMB CHARGE / Q RETURN" }
      : activeWeapon,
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

function renderReviveFeedback(title: string, detail: string, progress: number) {
  const normalized = Math.max(0, Math.min(1, progress));
  reviveFeedbackTitle.textContent = title;
  reviveFeedbackDetail.textContent = detail;
  reviveProgressBar.style.width = `${normalized * 100}%`;
  reviveProgress.setAttribute("aria-valuenow", String(Math.round(normalized * 100)));
  reviveFeedback.hidden = false;
}

function nearestDownedPlayerWithinReviveRange(): string | undefined {
  if (soldierClassSelection.activeClassId !== "medic") return undefined;
  const origin = player.position;
  let nearestId: string | undefined;
  let nearestDistance = REVIVE_RANGE_METRES;
  for (const id of downedRemotePlayers) {
    const team = network?.teamOf(network.localId ?? "") ?? 0;
    if (team !== 0 && !areAllies(team, network?.teamOf(id) ?? 0)) continue;
    const position = remotePlayerPositions.get(id);
    if (!position) continue;
    const distance = Math.hypot(position.x - origin.x, position.y - origin.y, position.z - origin.z);
    if (distance <= nearestDistance) {
      nearestDistance = distance;
      nearestId = id;
    }
  }
  return nearestId;
}

function stopRevive(): void {
  if (reviveIntent) network?.sendReviveIntent(null);
  reviveIntent = undefined;
  reviveActive = false;
}

function beginRevive(): boolean {
  if (isHoldingObject() || artilleryView.owner) return false;
  const victim = nearestDownedPlayerWithinReviveRange();
  if (!victim) return false;
  stopClassEquipment(); stopRepair(); sentryClient.cancel();
  fireHeld = false; aimHeld = false;
  reviveIntent = victim;
  network?.sendReviveIntent(victim);
  return true;
}

function updateRevivePrompt(now: number) {
  if (reviveActive) return;
  if (now < reviveNoticeUntil) {
    renderReviveFeedback(reviveNoticeTitle, reviveNoticeDetail, 0);
    return;
  }
  if (!pointerLocked || (network?.status === "online" && network.localState.downed)) {
    reviveFeedback.hidden = true;
    return;
  }
  if (network?.status === "online" && nearestDownedPlayerWithinReviveRange()) {
    renderReviveFeedback("REVIVE TEAMMATE", `HOLD E / STAY WITHIN ${REVIVE_RANGE_METRES} M`, 0);
  } else {
    reviveFeedback.hidden = true;
  }
}

function startReload() {
  if (localPunchElapsed() !== undefined) return;
  if (weaponSystem.getActiveIndex() === STICKY_BOMB_INDEX) {
    if (weaponSystem.getActive().ammo < STICKY_BOMB_CAPACITY) setToast("RESUPPLY REQUIRED");
    return;
  }
  if (artilleryView.owner || heldRepair || classEquipment.tool || isHoldingObject() || !weaponSystem.startReload()) {
    return;
  }
  if (network?.status === "online" && weaponSystem.getActiveIndex() < PERSONAL_WEAPONS.length) {
    network.sendWeaponReload(weaponSystem.getActiveIndex());
  }
  fireHeld = false;
  updateHud();
}

function setWeapon(index: number) {
  if (index === STICKY_BOMB_INDEX && !equippedBombKind(
    soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds)) {
    setToast("BOMB KIT REQUIRED");
    return;
  }
  if (artilleryView.owner || heldRepair || classEquipment.tool || fieldToolPreview || isHoldingObject() || !weaponSystem.switchWeapon(index)) return;
  stickyBombMode = "bomb";
  if (network?.status === "online") network.sendWeaponSelection(index);
  syncWeaponPresentation();
}

function cycleWeapon(direction: number) {
  if (artilleryView.owner || heldRepair || classEquipment.tool || fieldToolPreview || isHoldingObject() ||
    !weaponSystem.cycleWeapon(direction, STICKY_BOMB_INDEX)) return;
  if (network?.status === "online") network.sendWeaponSelection(weaponSystem.getActiveIndex());
  syncWeaponPresentation();
}

function syncWeaponPresentation() {
  const activeIndex = weaponSystem.getActiveIndex();
  const holdingObject = isHoldingObject();
  visibleWeaponSlot = -1;
  weaponModels.forEach((model, modelIndex) => {
    const visible = !repairToolView.active && !classEquipment.tool && !holdingObject && modelIndex === activeIndex &&
      (modelIndex !== STICKY_BOMB_INDEX || stickyBombMode === "detonator");
    if (visible) visibleWeaponSlot = modelIndex;
    model.visible = visible && !localWeaponView(modelIndex);
  });
  const proximity = equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds) === "proximityBomb";
  const bombVisible = !repairToolView.active && !classEquipment.tool && !holdingObject && activeIndex === STICKY_BOMB_INDEX && stickyBombMode === "bomb";
  stickyBombView.visible = bombVisible && !proximity;
  proximityBombView.visible = bombVisible && proximity;
  fireHeld = false;
  aimHeld = false;
  updateHud();
}

function kickHelmetAlong(from: { x: number; y: number; z: number }, to: typeof from): boolean {
  if (!detachedHelmets.length) return false;
  const origin = new THREE.Vector3().copy(from);
  const direction = new THREE.Vector3().copy(to).sub(origin);
  const distance = direction.length();
  if (distance <= 0) return false;
  const ray = new THREE.Raycaster(origin, direction.divideScalar(distance), 0, distance);
  let nearest: { helmet: (typeof detachedHelmets)[number]["visual"]; point: THREE.Vector3 } | undefined;
  for (const { visual } of detachedHelmets) {
    const hit = visual.shotContact(ray);
    if (!hit) continue;
    nearest = { helmet: visual, point: hit.point };
    ray.far = hit.distance;
  }
  if (!nearest) return false;
  nearest.helmet.kick(direction);
  showImpactPuff(nearest.point, 0xffdc9d, 0.12, 0.10);
  return true;
}

function showEquipmentDepletionPuff(position: { x: number; y: number; z: number }) {
  showImpactPuff(position, 0x7dff8d, 0.25, 0.35);
}

function showImpactPuff(position: { x: number; y: number; z: number }, color: number, size: number, duration: number) {
  const mesh = new THREE.Mesh(
    projectileGeometry,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  mesh.position.set(position.x, position.y, position.z);
  mesh.scale.setScalar(0.3 * size);
  scene.add(mesh);
  explosions.push({ mesh, timer: duration, duration, size });
}

function updateMedicalKitVisual(snapshot: MedicalKitSnapshot) {
  medicalKitVisuals.update(snapshot, true);
  confirmPackPickup(snapshot);
}

function removeMedicalKitVisual(id: string) {
  medicalKitVisuals.remove(id);
}

function heldMedicalKit(): string | undefined {
  return medicalKitVisuals.held();
}

function findMedicalKit(): string | undefined {
  return medicalKitVisuals.pick(playerInteractionCamera())?.id;
}

function receiveAmmoSupply(message: AmmoSupplyMessage) {
  if (message.result === "resupplied" && message.origin && !playerHealth.dead && !lifecycleCamera.active) {
    supplyTransfers.resupply(message.origin);
  }
  if (message.result === "resupplied" && message.reserves) {
    message.reserves.forEach((reserve, index) => {
      const weapon = weaponSystem.getAll()[index];
      if (weapon) weapon.reserveAmmo = Math.min(weapon.reserve, reserve);
    });
    if (message.stickyAmmo !== undefined) {
      const sticky = weaponSystem.getAll()[STICKY_BOMB_INDEX];
      sticky.ammo = message.stickyAmmo;
      sticky.reloadTimer = 0;
    }
    updateHud();
  }
  const { title, detail } = ammoCrateFeedbackText(message);
  medicalKitNotice(title, detail);
}

/** Non-blocking cosmetic response to a server-confirmed explosion. */
function pushCosmeticsFromBlast(position: { x: number; y: number; z: number }, impulseMultiplier = 1) {
  fractureDebris?.applyBlast(position, BLAST_RADIUS, 9 * impulseMultiplier);
  ragdollSystem?.applyBlast(position, BLAST_RADIUS, 6 * impulseMultiplier);
}

function isHoldingObject(): boolean {
  return artilleryView.moving || heldServerBox() !== undefined || heldServerStickyBomb() !== undefined ||
    heldMedicalKit() !== undefined || ammoCrateVisuals.held() !== undefined ||
    sentryClient.held() !== undefined || sentryClient.previewActive;
}

function throwHeldObject(): boolean {
  if (!gameplayReady() || !isHoldingObject()) return false;
  if (sentryClient.held() || sentryClient.previewActive || artilleryView.moving) return false;
  network?.sendThrow(playerAimDirection());
  syncWeaponPresentation();
  return true;
}

function fireWeapon(triggerPressed = false) {
  if (!gameplayReady() || !pointerLocked || artilleryView.owner || heldRepair || classEquipment.tool || isHoldingObject() ||
    localPunchElapsed() !== undefined) return;
  const activeIndex = weaponSystem.getActiveIndex();
  const bombKind = equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds);
  if (activeIndex === STICKY_BOMB_INDEX && !bombKind) {
    setToast("BOMB KIT REQUIRED"); setWeapon(0); return;
  }
  if (activeIndex === STICKY_BOMB_INDEX && bombKind === "stickyBomb" && stickyBombMode === "detonator") {
    detonatorView.play("use");
    network?.sendStickyDetonate(); return;
  }
  if (!weaponSystem.fire()) {
    const weapon = weaponSystem.getActive();
    if (weapon.reloadTimer === 0 && weapon.ammo === 0 && weapon.reserveAmmo > 0) startReload();
    else if (weapon.ammo === 0 && weapon.reserveAmmo === 0) {
      if (triggerPressed && weapon.reloadTimer === 0) {
        localWeaponView(activeIndex)?.playImpulse("empty");
      }
      setToast("OUT OF AMMO — RESUPPLY REQUIRED");
    }
    return;
  }
  const origin = playerEyePosition(), direction = playerAimDirection();
  const shooterId = network?.localId;
  if (shooterId && activeIndex === GRENADE_LAUNCHER_INDEX) {
    const position = launcherMuzzle(shooterId);
    localLauncherDeparture = position && { position, time: performance.now() };
  }
  if (activeIndex === STICKY_BOMB_INDEX && bombKind) {
    deployHeldBombModel(bombKind === "stickyBomb" ? stickyBombView : proximityBombView);
    network?.sendExplosive({ kind: bombKind, origin, direction });
  } else {
    const view = localWeaponView(activeIndex);
    if (view instanceof CarbineView) view.playImpulse("fire");
    else view?.playImpulse(weaponSystem.getActive().ammo === 0 ? "fire_last" : "fire");
    recoil = 1;
    if (shooterId && (activeIndex === 0 || activeIndex === 1 || activeIndex === GRENADE_LAUNCHER_INDEX)) {
      playMuzzleEffect(shooterId, activeIndex);
    }
    if (activeIndex === GRENADE_LAUNCHER_INDEX) {
      network?.sendExplosive({ kind: "impactGrenade", origin, direction });
    } else {
      network?.sendShot({ weapon: activeIndex, origin, direction });
    }
  }
  updateHud();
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

function killPlayer() {
  hqLadderState = "free";
  punchAt = undefined;
  stopRevive();
  stopClassEquipment(); stopRepair(); sentryClient.cancel();
  fireHeld = false; aimHeld = false;
  physicsPlayer?.setEnabled(false);
  setToast("PLAYER DOWN");
}

function beginLifecycleCamera(attacker?: string): void {
  const valid = attacker && attacker !== network?.localId && remotePlayerPositions.has(attacker);
  lifecycleCamera.begin(player.yaw, valid ? attacker : undefined);
}

function localSoldierColor(): number {
  return soldierTeamColor(network?.localId ? network.teamOf(network.localId) : 0);
}

function beginLocalDownedPresentation(): void {
  hqLadderState = "free";
  if (!ragdollSystem) return;
  if (!ragdollSystem.has(LOCAL_RAGDOLL_ID)) {
    localRigWeapon = localWeaponSlot();
    ragdollSystem.spawn(LOCAL_RAGDOLL_ID, "player", {
      position: player.position, yaw: player.yaw, velocity: localPlayerVelocity(), powered: true,
    }, localRigWeapon, localSoldierColor());
  }
  ragdollSystem.setMovement(LOCAL_RAGDOLL_ID, {
    velocity: localPlayerVelocity(), yaw: player.yaw, grounded: player.grounded, downed: true,
  }, 0);
  registerRagdollInspection(LOCAL_RAGDOLL_ID, "player",
    network?.localId ? network.teamOf(network.localId) : 0);
}

function respawnPlayer(position: { x: number; y: number; z: number } = player.spawnPoint) {
  serverSwimY = undefined;
  water.swimming = false;
  hqLadderState = "free";
  damageIndicator.clear();
  removeRagdoll(LOCAL_RAGDOLL_ID);
  localRigWeapon = undefined;
  player.position.set(position.x, position.y, position.z);
  playerView.capturePosition(player.position);
  player.velocity.set(0, 0, 0);
  player.verticalVelocity = 0;
  player.grounded = true;
  physicsPlayer?.teleport(player.position);
  physicsPlayer?.setEnabled(true);
  if (gameplayReady()) updatePlayer(0);
  updatePlayerCamera(0);
  setToast("RESPAWNED");
  updateHud();
}

function resumeAfterRespawn(): void {
  if (!gameplayReady()) return;
  gameMenu.resumeGameplay(pointerLocked);
  if (!pointerLocked) setToast("RESPAWNED", 3, "CLICK THE GAME TO CAPTURE THE MOUSE");
}

function hqLadderIntent(): HqLadderIntent | undefined {
  if (hqLadderState === "releasing") return "release";
  const mounted = hqLadderState === "mounted";
  if (!pointerLocked || artilleryView.owner || browserInput.keys.has(CONTROL_CODES.jump)) {
    return mounted ? "release" : undefined;
  }
  const ladders = runtimeMapWorld?.ladders ?? (baseDestruction ? BASE_DESTRUCTION_LADDERS : []);
  if (!mounted && !ladders.some((ladder) => nearMapLadder(ladder, player.position))) return;
  const forward = Number(browserInput.keys.has(CONTROL_CODES.moveForward)) -
    Number(browserInput.keys.has(CONTROL_CODES.moveBackward));
  return forward > 0 ? "up" : forward < 0 ? "down" : mounted ? "hold" : undefined;
}

function updatePlayer(delta: number) {
  recoil += (0 - recoil) * Math.min(1, delta * 13);
  weaponHolder.position.y = recoil * -0.025;
  weaponHolder.rotation.x = recoil * -0.04;
  if (hqLadderState !== "free") return;
  const forwardInput =
    Number(browserInput.keys.has(CONTROL_CODES.moveForward)) -
    Number(browserInput.keys.has(CONTROL_CODES.moveBackward));
  const sideInput =
    Number(browserInput.keys.has(CONTROL_CODES.moveRight)) -
    Number(browserInput.keys.has(CONTROL_CODES.moveLeft));
  const inputLength = Math.hypot(forwardInput, sideInput) || 1;
  const forward = forwardInput / inputLength;
  const side = sideInput / inputLength;

  const moving = !artilleryView.aiming && (forwardInput !== 0 || sideInput !== 0);
  const wasSwimming = water.swimming;
  water.sample(runtimeMapDefinition, player.position, waterSeconds);
  if (wasSwimming !== water.swimming) player.verticalVelocity = 0;
  const crouchRequested =
    artilleryView.aiming ||
    browserInput.keys.has(CONTROL_CODES.crouchLeft) ||
    browserInput.keys.has(CONTROL_CODES.crouchRight);
  if (!physicsPlayer) throw new Error("Physics player is not initialized");
  player.isCrouching = (crouchRequested && !water.swimming) || !physicsPlayer.canStand(TUNING.player.standingHeight);
  const playerHeight = player.isCrouching
    ? TUNING.player.crouchHeight
    : TUNING.player.standingHeight;
  const speed = water.swimming ? WATER_MOVEMENT.swimSpeed : player.isCrouching
    ? TUNING.player.crouchSpeed
    : water.wet ? WATER_MOVEMENT.wadeSpeed : browserInput.keys.has(CONTROL_CODES.sprintLeft) ||
      browserInput.keys.has(CONTROL_CODES.sprintRight)
      ? TUNING.player.sprintSpeed
      : TUNING.player.walkSpeed;

  const desiredX =
    (Math.sin(player.yaw) * forward + Math.cos(player.yaw) * side) *
    (moving ? speed : 0);
  const desiredZ =
    (-Math.cos(player.yaw) * forward + Math.sin(player.yaw) * side) *
    (moving ? speed : 0);
  const response = Math.min(1, delta * (water.swimming ? WATER_MOVEMENT.acceleration : TUNING.player.acceleration));
  if (artilleryView.aiming) player.velocity.set(0, 0, 0);
  player.velocity.x += (desiredX - player.velocity.x) * response;
  player.velocity.z += (desiredZ - player.velocity.z) * response;
  if (water.wet) {
    const horizontalSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    if (horizontalSpeed > speed) player.velocity.multiplyScalar(speed / horizontalSpeed);
  }
  if (water.swimming) {
    player.verticalVelocity = water.velocity(player.position.y, player.verticalVelocity, swimInput(), delta);
    if (serverSwimY !== undefined) {
      const error = serverSwimY - player.position.y;
      player.verticalVelocity = THREE.MathUtils.clamp(player.verticalVelocity + error * 2,
        -WATER_MOVEMENT.dive, WATER_MOVEMENT.rise);
    }
  } else player.verticalVelocity -= TUNING.player.gravity * delta;
  const desired = { x: player.velocity.x * delta, z: player.velocity.z * delta };
  const id = network?.localId;
  const { x, y, z } = player.position;
  const horizontal = !artilleryView.aiming && network && id
    ? separateFromHostiles({ id, team: network.teamOf(id), x, y, z }, desired, delta, network.movementNeighbors())
    : desired;
  const bounded = baseDestruction ? limitHorizontalMovement(player.position, horizontal, runtimeMapDefinition?.bounds) : horizontal;
  const movement = physicsPlayer.move(
    {
      x: bounded.x,
      y: player.verticalVelocity * delta,
      z: bounded.z,
    },
    playerHeight,
  );
  player.position.set(movement.feet.x, movement.feet.y, movement.feet.z);
  player.grounded = !water.swimming && movement.grounded;
  if (movement.grounded || movement.hitCeiling) player.verticalVelocity = 0;

}

function localWeaponSlot(): RagdollWeaponSlot {
  const slot = weaponSystem.getActiveIndex();
  return artilleryView.owner || repairToolView.active || classEquipment.tool || isHoldingObject() || slot > 2 ? -1 : slot === 1 ? 1 : slot === 2 ? 2 : 0;
}

function playerEyePosition(): THREE.Vector3 {
  if (playerView.mode === "first-person" && !artilleryView.owner) return camera.position.clone();
  return player.position.clone().add(new THREE.Vector3(0, player.isCrouching ? TUNING.player.crouchHeight : TUNING.player.standingHeight, 0));
}

function playerAimObjects(): THREE.Object3D[] {
  const rigs = ragdollSystem;
  const actors = rigs ? [...rigs.ids()].filter(id => id !== LOCAL_RAGDOLL_ID).flatMap(id => [...rigs.meshes(id)]) : [];
  return [...shotBlockers, ...cameraSurfaces, ...actors];
}
let heldRepair: RepairTarget | undefined;
let confirmedRepair: RepairStatus | undefined;
let nextRepairIntentAt = 0;
let nextRepairProbeAt = 0;
let repairStartsAt = 0;
const sameRepairTarget = (a: RepairTarget, b: RepairTarget) => a.kind === b.kind && a.id === b.id;

function stopRepair(): void {
  if (heldRepair) network?.sendRepairIntent(null);
  heldRepair = undefined;
  confirmedRepair = undefined;
  if (repairToolView.active) {
    repairToolView.active = false;
    syncWeaponPresentation();
  }
  repairFeedback.update(undefined, false);
}

function aimedRepair(): RepairStatus | undefined {
  if (!pointerLocked || playerHealth.dead || network?.localState.downed || performanceMonitor.isBenchmarking ||
    soldierClassSelection.activeClassId !== "engineer" || sentryClient.previewActive || isHoldingObject() ||
    (network && network.status !== "online")) return;
  const actor = network?.localId ?? LOCAL_RAGDOLL_ID;
  const hit = sentryClient.physics?.castToolRay(actor, playerEyePosition(), playerAimDirection(), REPAIR_TOOL.reach);
  if (!hit) return;
  if (hit.sentryId) {
    const sentry = sentryClient.snapshots().find(({ id }) => id === hit.sentryId);
    if (sentry && !sentry.holder && (sentry.ownerId === actor ||
      (network && areAllies(network.teamOf(actor), network.teamOf(sentry.ownerId))))) {
      return { target: { kind: "sentry", id: sentry.id }, integrity: sentry.health, maximum: SENTRY.health };
    }
  } else {
    if (runtimeMapWorld && structuralColliders) {
      const eye = playerEyePosition();
      const id = structuralColliders.hitBrick(hit.handle, eye, playerAimDirection());
      return id === undefined ? undefined : structuralRepairStatus(runtimeMapWorld.integrity, id, eye);
    }
    const index = brickByCollider.get(hit.handle);
    if (index !== undefined && bricks.isIntact(index)) {
      return structuralRepairStatus(bricks, index, playerEyePosition());
    }
  }
}

function updateRepair(now: number): void {
  if (now < nextRepairProbeAt) return;
  nextRepairProbeAt = now + 80;
  let status = aimedRepair();
  if (heldRepair?.kind === "brick" && status?.target.kind === "brick" && !sameRepairTarget(heldRepair, status.target) &&
    status.integrity < status.maximum) {
    // Sweeping across a wall keeps the held repair and moves its area.
    heldRepair = status.target;
    confirmedRepair = undefined;
    nextRepairIntentAt = 0;
  }
  if (heldRepair && (!status || !sameRepairTarget(heldRepair, status.target))) stopRepair();
  if (heldRepair && confirmedRepair && status) {
    if (status.integrity >= confirmedRepair.integrity) confirmedRepair = undefined;
    else status = confirmedRepair;
  }
  if (heldRepair && status && status.integrity < status.maximum && now >= repairStartsAt) {
    if (network && now >= nextRepairIntentAt) {
      network.sendRepairIntent(heldRepair);
      nextRepairIntentAt = now + REPAIR_TOOL.intentIntervalSeconds * 1000;
    }
  }
  const active = !!heldRepair && !!status && status.integrity < status.maximum && now >= repairStartsAt;
  const toolEquipped = !!heldRepair && now >= repairStartsAt;
  repairToolView.working = active;
  if (repairToolView.active !== toolEquipped) {
    repairToolView.active = toolEquipped;
    syncWeaponPresentation();
  }
  const target = status?.target;
  const canMove = target?.kind === "sentry" && sentryClient.canPickUp(target.id);
  repairFeedback.update(status && (status.integrity < status.maximum || heldRepair) ? status : undefined,
    active, (status?.bricks ?? []).map((index) => ARENA_BRICKS[index]), canMove);
}

function beginRepair(): boolean {
  const status = aimedRepair();
  if (!status || status.integrity >= status.maximum) return false;
  heldRepair = status.target;
  repairStartsAt = performance.now() + REPAIR_TOOL.holdSeconds * 1000;
  confirmedRepair = undefined;
  nextRepairIntentAt = 0;
  nextRepairProbeAt = 0;
  fireHeld = false;
  aimHeld = false;
  updateRepair(performance.now());
  return true;
}

function stopClassEquipment(): void {
  if (!classEquipment.tool) return;
  classEquipment.release();
  classEquipmentFeedback.hidden = true;
  syncWeaponPresentation();
}

function classEquipmentAvailable(tool: BuiltInSoldierToolOptionId): boolean {
  if (!gameplayReady()) return false;
  if (tool === "binoculars") return true;
  const medical = tool === "medical-kit" || tool === "medical-kit-upgraded";
  const owner = network?.localId;
  return owner !== undefined && !(medical ? medicalKitVisuals : ammoCrateVisuals).hasOwnedPack(owner);
}

function beginClassEquipment(): boolean {
  const tool = getBuiltInSoldierToolOption(
    soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds);
  if (!tool) return false;
  const interactionAvailable = isHoldingObject() || !!findMedicalKit() ||
    !!ammoCrateVisuals.pick(playerInteractionCamera()) ||
    !!findServerStickyBomb() ||
    findPickupTarget(playerInteractionCamera(), shotBlockers, physicsMeshes, 2.8) !== undefined;
  const available = classEquipmentAvailable(tool);
  if (!classEquipment.begin(tool, interactionAvailable, available)) {
    if (!interactionAvailable && !available) {
      medicalKitNotice("PACK UNAVAILABLE", !physicsReady || network?.status === "connecting"
        ? "WAIT FOR WORLD AND CONNECTION" : "ONE ACTIVE PACK / WAIT FOR IT TO FINISH OR EXPIRE");
      return true;
    }
    return false;
  }
  fieldToolPreview = undefined;
  syncWeaponPresentation();
  classEquipmentFeedback.hidden = false;
  classEquipmentTitle.textContent = soldierClassSelection.activeLoadout.toolOptions.find((option) => option.id === tool)?.name.toUpperCase() ?? "";
  classEquipmentDetail.textContent = tool === "binoculars"
    ? "HOLD RMB TO LOOK / LMB SPOT / RELEASE E TO RETURN"
    : "LMB THROW PACK / RELEASE E TO RETURN";
  return true;
}

function useClassEquipment(): void {
  const tool = classEquipment.tool;
  if (!tool || isHoldingObject() || !gameplayReady()) return;
  const title = classEquipment.primaryAction() === "spot" ? "REQUESTING SPOT"
    : tool === "medical-kit" || tool === "medical-kit-upgraded" ? "THROWING MEDICAL KIT" : "THROWING AMMO CRATE";
  requestPackAction(title, () => network?.sendClassToolAction(tool));
  classEquipmentView.deploy(tool);
}

function fieldToolPlacement(trainingItem?: TrainingSpawn) {
  const actor = network?.localId ?? LOCAL_RAGDOLL_ID;
  return sentryClient.physics?.findPlacement(playerEyePosition(), playerAimDirection(),
    trainingItem ? 0 : player.yaw, undefined, actor, trainingItem ? trainingHalfExtents(trainingItem) : undefined);
}

function useFieldTool(): void {
  if (!gameplayReady()) return;
  if (artilleryView.owner && artilleryView.moving) { artilleryAction("place"); return; }
  requestPackAction("REQUESTING ARTILLERY", () => network?.sendClassToolAction("compact-artillery"));
}

function artilleryDevices(): ReadonlyMap<string, FieldToolView> { return remoteFieldTools; }

function exitArtillery(): void {
  if (artilleryView.owner) artilleryAction("exit");
  artilleryView.exit();
  artilleryPrediction = undefined;
  fieldToolPreview = undefined;
  fieldToolVisuals.showAim();
  syncWeaponPresentation();
  updatePlayerCamera(0);
}

function artilleryAction(action: ArtilleryRequest["action"], owner = artilleryView.owner): void {
  if (!owner || !gameplayReady()) return;
  const requestId = `artillery-${clientIncarnation}-${++artilleryRequestId}`;
  network?.sendArtilleryAction(action === "aim" || action === "target"
    ? { action, owner, requestId, yaw: artilleryView.yaw, pitch: artilleryView.pitch }
    : { action, owner, requestId });
  if (action === "target") {
    artilleryView.exit();
    artilleryPrediction = undefined;
    fieldToolVisuals.showAim();
    syncWeaponPresentation();
    updatePlayerCamera(0);
    medicalKitNotice("TARGET REQUESTED", "WAITING FOR SERVER CONFIRMATION");
  }
}

function aimedArtillery(): string | undefined {
  const actor = network?.localId ?? LOCAL_RAGDOLL_ID;
  const hit = sentryClient.physics?.castToolRay(actor, playerEyePosition(), playerAimDirection(), ARTILLERY.interactionReach);
  return hit ? artilleryPhysics?.ownerFor(hit.handle) : undefined;
}

function interactArtillery(): boolean {
  if (isHoldingObject()) return false;
  const owner = aimedArtillery();
  if (owner === undefined) return false;
  fireHeld = false; aimHeld = false;
  artilleryAction("move", owner);
  stopClassEquipment();
  stopRepair();
  return true;
}

function playerAimDirection(): THREE.Vector3 {
  return playerView.aimDirection(playerEyePosition(), playerView.mode === "third-person" ? playerAimObjects() : []);
}

function playerInteractionCamera(): THREE.PerspectiveCamera {
  return playerView.interactionCamera(playerEyePosition(), playerView.mode === "third-person" ? playerAimObjects() : []);
}

function requestedBoltScope(): BoltActionScope | undefined {
  const canScope = pointerLocked && gameplayReady() && aimHeld && !playerHealth.dead && !lifecycleCamera.active &&
    !artilleryView.owner && !classEquipment.tool && !performanceMonitor.isBenchmarking &&
    playerView.mode === "first-person" && weaponSystem.getActiveIndex() === 0 && visibleWeaponSlot === 0 &&
    soldierClassSelection.activeLoadout.primaryWeaponId === "bolt-action-rifle" &&
    authoredWeaponViews.has("bolt-action-rifle") && weaponSystem.getActive().reloadTimer <= 0 &&
    localPunchElapsed() === undefined && !isHoldingObject();
  if (!canScope) return undefined;
  const optic = soldierClassSelection.rifleOptic("bolt-action-rifle");
  return optic === "arc-optic" ? undefined : boltScopes[optic];
}

function updatePlayerCamera(delta: number, bob = 0, alpha = 1, scope?: BoltActionScope): void {
  if (lifecycleCamera.active) {
    const pelvis = ragdollSystem?.pelvisPosition(LOCAL_RAGDOLL_ID);
    const victim = pelvis ? { x: pelvis.x, y: pelvis.y - 0.6, z: pelvis.z } : player.position;
    lifecycleCamera.update(delta, victim, (id) => remotePlayers?.livingPose(id, animationSampleTime),
      [...shotBlockers, ...cameraSurfaces]);
    return;
  }
  const device = artilleryView.owner ? artilleryDevices().get(artilleryView.owner) : undefined;
  if (device && !artilleryView.moving) {
    artilleryView.update(camera, device, [...shotBlockers, ...cameraSurfaces]);
    return;
  }
  playerView.update(player.position, player.yaw, player.pitch,
    player.isCrouching ? TUNING.player.crouchHeight : TUNING.player.standingHeight,
    aimHeld, delta, [...shotBlockers, ...cameraSurfaces], scope || classEquipment.aiming ? 0 : bob,
    scope?.fieldOfView ?? (classEquipment.aiming ? BINOCULARS.fieldOfView : undefined), alpha);
}

function localLivingRigPose() {
  const punchElapsed = localPunchElapsed();
  const slot = punchElapsed === undefined ? localWeaponSlot() : -1;
  return {
    slot,
    movement: {
      climbing: hqLadderState === "mounted",
      playerControlled: true,
      reloadDuration: weaponSystem.getActive().reloadTimer > 0 ? weaponSystem.getActive().reloadTime : 0,
      punchElapsed,
      velocity: pointerLocked ? localPlayerVelocity() : { x: 0, y: 0, z: 0 },
      yaw: player.yaw, pitch: player.pitch, grounded: player.grounded,
      crouching: player.isCrouching, aiming: aimHeld, armed: slot !== -1,
    },
  };
}

function updateLocalPlayerRig(delta: number, victoryShot: boolean): void {
  if (!ragdollSystem) return;
  if (network?.status === "online" && network.localState.downed) {
    beginLocalDownedPresentation();
    return;
  }
  if (playerHealth.dead) return;
  if (playerView.mode === "first-person" && !artilleryView.aiming && !victoryShot) {
    removeRagdoll(LOCAL_RAGDOLL_ID);
    localRigWeapon = undefined;
    return;
  }
  const { slot, movement } = localLivingRigPose();
  if (!ragdollSystem.has(LOCAL_RAGDOLL_ID)) {
    ragdollSystem.spawn(LOCAL_RAGDOLL_ID, "player", { position: player.position, yaw: player.yaw, powered: true }, slot, localSoldierColor());
    localRigWeapon = slot;
    registerRagdollInspection(LOCAL_RAGDOLL_ID, "player",
      network?.localId ? network.teamOf(network.localId) : 0);
  } else if (localRigWeapon !== slot) {
    ragdollSystem.setHeldWeapon(LOCAL_RAGDOLL_ID, slot);
    localRigWeapon = slot;
  }
  ragdollSystem.setRootPose(LOCAL_RAGDOLL_ID, player.position, player.yaw);
  ragdollSystem.setMovement(LOCAL_RAGDOLL_ID, movement, delta);
}

let mirrorMarker: THREE.Sprite | undefined;
let mirrorWeapon: number | undefined;
function updateTrainingMirror(delta: number): void {
  if (!trainingRange || !ragdollSystem) return;
  if (!trainingState?.mirror) {
    if (mirrorMarker) mirrorMarker.visible = false;
    removeRagdoll(PRACTICE_TARGET_ID);
    mirrorWeapon = undefined;
    return;
  }
  const { mirrorX: x, mirrorY: y, mirrorZ: z } = trainingState;
  const { slot, movement } = localLivingRigPose();
  const yaw = player.yaw + Math.PI;
  const position = { x, y, z };
  if (!ragdollSystem.has(PRACTICE_TARGET_ID)) {
    ragdollSystem.spawn(PRACTICE_TARGET_ID, "player", { position, yaw, powered: true, presentationOnly: true }, slot, localSoldierColor());
    mirrorWeapon = slot;
  } else if (mirrorWeapon !== slot) {
    ragdollSystem.setHeldWeapon(PRACTICE_TARGET_ID, slot);
    mirrorWeapon = slot;
  }
  ragdollSystem.setRootPose(PRACTICE_TARGET_ID, position, yaw);
  ragdollSystem.setMovement(PRACTICE_TARGET_ID, {
    ...movement, yaw, inPlace: true,
    velocity: { x: -movement.velocity.x, y: movement.velocity.y, z: -movement.velocity.z },
  }, delta);
  if (!mirrorMarker) {
    const surface = document.createElement("canvas");
    surface.width = 256;
    surface.height = 64;
    const context = surface.getContext("2d");
    if (!context) throw new Error("Cannot draw the Training Range mirror marker");
    context.fillStyle = "#182430";
    context.fillRect(0, 0, surface.width, surface.height);
    context.fillStyle = "#d9faff";
    context.font = "bold 36px sans-serif";
    context.textAlign = "center";
    context.fillText("Mirror", 128, 45);
    mirrorMarker = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(surface) }));
    mirrorMarker.scale.set(0.9, 0.225, 1);
    scene.add(mirrorMarker);
  }
  mirrorMarker.position.set(x, y + TUNING.player.standingHeight + 0.24, z);
  mirrorMarker.visible = true;
}

let trainingGhost: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial> | undefined;
function updateTrainingPlacement(): void {
  if (!trainingRange) return;
  const placement = trainingPlacement;
  const preview = placement && pointerLocked && !trainingMenu?.open && !playerHealth.dead && fieldToolPlacement(placement.item);
  if (!placement || !preview) { if (trainingGhost) trainingGhost.visible = false; return; }
  if (!trainingGhost) {
    trainingGhost = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, wireframe: true }));
    scene.add(trainingGhost);
  }
  const footprint = trainingHalfExtents(placement.item);
  trainingGhost.scale.set(footprint.x, footprint.y * 2, footprint.z);
  trainingGhost.position.set(preview.point.x, preview.point.y + footprint.y, preview.point.z);
  trainingGhost.material.color.setHex(preview.reason ? 0xf8776a : 0x77edaa);
  trainingGhost.visible = true;
}

function removeServerProjectile(id: string) {
  const projectile = serverProjectiles.get(id);
  if (!projectile) return;
  scene.remove(projectile.mesh);
  serverProjectiles.delete(id);
}

/** While online, the server owns target motion, health and shots; the client only draws them. */
function updateServerTargets(delta: number, previousPlayerX: number, previousPlayerZ: number) {
  const follow = Math.min(1, delta * 14);
  for (const target of targets) {
    const snapshot = serverTargets.get(target.id);
    if (!snapshot) continue;
    const previousX = target.root.position.x;
    const previousZ = target.root.position.z;
    target.root.position.x += (snapshot.x - target.root.position.x) * follow;
    target.root.position.z += (snapshot.z - target.root.position.z) * follow;
    if (target.root.visible !== snapshot.alive) {
      target.root.visible = snapshot.alive;
      // The kill impulse arrives with the server's ragdoll trigger (onRagdoll).
      if (snapshot.alive) reviveTarget(target);
      else ragdollSystem?.kill(target.id);
    }
    if (snapshot.alive) {
      if (target.id === PRACTICE_TARGET_ID && ragdollSystem?.has(target.id)) {
        const { slot, movement } = localLivingRigPose();
        if (target.mirroredWeaponSlot !== slot) {
          ragdollSystem.setHeldWeapon(target.id, slot);
          target.mirroredWeaponSlot = slot;
        }
        const yaw = player.yaw + Math.PI;
        ragdollSystem.setRootPose(target.id, target.root.position, yaw);
        ragdollSystem.setMovement(target.id, {
          ...movement,
          yaw,
          inPlace: true,
          // Rotate travel with the facing so the opposite-facing dummy keeps the same local stride.
          velocity: {
            x: (previousPlayerX - player.position.x) / delta,
            y: movement.velocity.y,
            z: (previousPlayerZ - player.position.z) / delta,
          },
        }, delta);
        continue;
      }
      const elapsed = delta;
      ragdollSystem?.setRootPose(target.id, target.root.position, snapshot.yaw);
      ragdollSystem?.setMovement(target.id, {
        velocity: {
          x: (target.root.position.x - previousX) / elapsed,
          y: 0,
          z: (target.root.position.z - previousZ) / elapsed,
        },
        yaw: snapshot.yaw,
        grounded: true,
        armed: target.weaponSlot !== -1,
        aiming: snapshot.aiming,
        pitch: snapshot.pitch,
      }, delta);
    }
  }
}

function updateProjectileVisuals(delta: number) {
  for (const projectile of serverProjectiles.values()) advanceProjectileFlight(projectile, delta);
  for (const projectile of serverExplosives.values()) {
    advanceProjectileFlight(projectile, delta);
    projectile.mesh.quaternion.slerp(projectile.goalRotation, Math.min(1, delta * 20));
    if (isAdhesiveBomb(projectile.kind)) updateBombModel(projectile.mesh, projectile.armed, performance.now() / 1000);
  }
}

function reviveTarget(target: TargetState) {
  ragdollSystem?.revive(target.id, { x: target.root.position.x, y: 0, z: target.root.position.z }, TARGET_YAW);
}

function updateTransientEffects(delta: number) {
  explosionEffects.update(delta);
  impacts.update(delta);
  firearmFlight.step(delta);
  for (let i = detachedHelmets.length - 1; i >= 0; i--) {
    const entry = detachedHelmets[i];
    entry.lifetime -= delta;
    if (entry.lifetime > 0) {
      entry.visual.step(delta);
      if (entry.lifetime < HELMET_FADE_SECONDS) entry.visual.fade(entry.lifetime / HELMET_FADE_SECONDS);
    } else {
      entry.visual.dispose();
      detachedHelmets.splice(i, 1);
    }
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

  if (!gameplayReady()) {
    downedPresentation.update(undefined);
  } else if (playerHealth.dead && !performanceMonitor.isBenchmarking) {
    downedPresentation.update({
      local: network?.localState, pointerLocked, menuOpen: game.classList.contains("menu-open"),
      respawnTimer: playerHealth.respawnTimer, respawnLocked: localBaseRespawnLocked(),
    });
  }

  for (let i = explosions.length - 1; i >= 0; i -= 1) {
    const explosion = explosions[i];
    explosion.timer -= delta;
    const progress = 1 - Math.max(0, explosion.timer) / explosion.duration;
    explosion.mesh.scale.setScalar((0.3 + progress * 2.2) * explosion.size);
    explosion.mesh.material.opacity = (1 - progress) * 0.7;
    if (explosion.timer <= 0) {
      scene.remove(explosion.mesh);
      explosion.mesh.material.dispose();
      explosions.splice(i, 1);
    }
  }
}

function updateWeapon(delta: number) {
  if (isHoldingObject()) fireHeld = false;
  grenadeCooldown = Math.max(0, grenadeCooldown - delta);
  const activeIndex = weaponSystem.getActiveIndex();
  const wasReloading = weaponSystem.getActive().reloadTimer > 0;
  weaponSystem.update(delta);
  if (wasReloading && weaponSystem.getActive().reloadTimer === 0) {
    updateHud();
  }
  if (fireHeld && !isHoldingObject() && activeIndex === 0 &&
    getPrimaryWeapon(soldierClassSelection.activeLoadout.primaryWeaponId)?.fireMode === "full-auto") fireWeapon();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  resizeThreeViewport(camera, renderer, width, height);
}

function requestPointerLock() {
  if (trainingMenu?.open || !sessionMenu.mapSelected) return;
  if (!gameplayReady()) {
    setToast("SESSION NOT READY", 3, networkDetail ?? "WAIT FOR WORLD AND SERVER SYNCHRONIZATION");
    return;
  }
  if (sessionMenu.ended) {
    sessionMenu.showNotice("Restart the finished round before deploying.");
    return;
  }
  browserInput.requestPointerLock();
}

function closeTrainingMenu(): void {
  if (!trainingMenu?.open) return;
  trainingMenu.setOpen(false);
  if (!pointerLocked) setToast(trainingPlacement ? "CLICK TO RESUME · LMB PLACE / RMB CANCEL" : "CLICK TO RESUME", 2.5);
}

function clearInspection() {
  worldInspector.setHeld(false);
  inspectionReadout.hidden = true;
  inspectionReadout.textContent = "";
}

function downloadJson(filename: string, data: object): void {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function exportCurrentInspection() {
  const details = worldInspector.inspect(camera);
  if (!details) {
    setToast("NO WORLD OBJECT TO EXPORT");
    return;
  }
  try {
    const exported = createInspectionExport(details);
    const safeName = exported.object.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "object";
    const timestamp = exported.exportedAt.replace(/[:.]/g, "-");
    const filename = `inspection-${safeName}-${timestamp}.json`;
    downloadJson(filename, exported);
    setToast(`INSPECTION EXPORTED: ${filename}`, 3);
  } catch (error: unknown) {
    console.error("Could not export world inspection", error);
    setToast("INSPECTION EXPORT FAILED");
  }
}

browserInput = new BrowserInputAdapter(
  canvas,
  playButton,
  document,
  window,
  {
    onDeploy: () => void deployFromMenu(),
    onRequestPointerLock: () => { if (!pendingSession) requestPointerLock(); },
    onPointerLockChange: (locked) => {
      if (locked && !gameplayReady()) {
        document.exitPointerLock();
        return;
      }
      // Browsers consume Escape while the mouse is captured. Handle the
      // resulting unlock too, except for intentional training and downed UI.
      if (editorPreview && pointerLocked && !locked && !trainingUnlock && !network?.localState.downed) {
        editorPreview.exit();
      }
      pointerLocked = locked;
      if (!locked && artilleryView.aiming) exitArtillery();
      if (!locked) stopClassEquipment();
      if (!locked) stopRevive();
      if (!locked) stopRepair();
      if (!locked) fieldToolPreview = undefined;
      if (network?.status === "online") network.sendWeaponSelection(locked ? weaponSystem.getActiveIndex() : -1);
      if (locked) {
        hasDeployed = true;
        roundTransitions.onDeploy();
        gameMenu.setPlayButtonMode(true, checkpoint ? "checkpoint" : baseDestruction ? "base destruction" : undefined);
        gameMenu.resumeGameplay(true);
        scoreboard.hide();
      }
      const downed = downedPresentation.isDowned(network?.status === "online" ? network.localState : undefined);
      game.classList.toggle("is-playing", pointerLocked || downed);
      game.classList.toggle("is-paused", !pointerLocked && !downed);
      if (!pointerLocked) {
        sentryClient.cancel();
        fireHeld = false;
        aimHeld = false;
        browserInput.keys.clear();
        clearInspection();
        performanceMonitor.cancelBenchmark();
        if (!trainingUnlock) roundTransitions.onPointerUnlock(downed, sessionMenu.resultsOpen);
        trainingUnlock = false;
      }
      updateHud();
    },
    onPointerLockError: () => setToast("MOUSE CAPTURE UNAVAILABLE"),
    onMouseMove: (movementX, movementY) => {
      if (!pointerLocked || trainingMenu?.open || performanceMonitor.isBenchmarking) return;
      if (lifecycleCamera.active) {
        lifecycleCamera.turn(movementX, movementY, TUNING.player.mouseSensitivity);
        return;
      }
      if (playerHealth.dead)
        return;
      if (artilleryView.moving) {
        fieldToolVisuals.showAim();
        medicalKitNotice("ARTILLERY HELD", fieldToolPreview ? "LMB PLACE / Q OR RMB HIDE PREVIEW" : "Q OR E PLACEMENT PREVIEW / NO THROW");
      } else if (artilleryView.owner) {
        artilleryView.turn(movementX, movementY, TUNING.player.mouseSensitivity);
        return;
      }
      const zoom = boltScopeOverlay.hidden ? 1 : requestedBoltScope()?.magnification ?? 1;
      const sensitivity = TUNING.player.mouseSensitivity / zoom;
      player.yaw += movementX * sensitivity;
      player.pitch -= movementY * sensitivity;
      player.pitch = THREE.MathUtils.clamp(
        player.pitch,
        -TUNING.player.maxPitch,
        TUNING.player.maxPitch,
      );
    },
    onMiddleClick: () => {
      if (!gameplayReady() || playerHealth.dead || lifecycleCamera.active || artilleryView.owner || performanceMonitor.isBenchmarking) return;
      applyPlayerViewMode(playerView.mode === "first-person" ? "third-person" : "first-person");
    },
    onMouseDown: (button) => {
      if (trainingMenu?.open) return;
      if (pointerLocked && lifecycleCamera.active) {
        if (button === CONTROL_MOUSE_BUTTONS.fire) lifecycleCamera.returnToPlayer();
        return;
      }
      if (!pointerLocked || playerHealth.dead || performanceMonitor.isBenchmarking)
        return;
      if (trainingPlacement) {
        if (button === CONTROL_MOUSE_BUTTONS.aim) trainingPlacement = undefined;
        else if (button === CONTROL_MOUSE_BUTTONS.fire) {
          const preview = fieldToolPlacement(trainingPlacement.item);
          if (!preview || preview.reason) setToast("CANNOT PLACE HERE", 2, preview?.reason);
          else {
            network?.sendTrainingAction({ kind: "spawn", ...trainingPlacement, point: preview.point });
            trainingPlacement = undefined;
          }
        }
        return;
      }
      if (artilleryView.owner && !artilleryView.moving) {
        if (button === CONTROL_MOUSE_BUTTONS.fire) artilleryAction("target");
        return;
      }
      if (artilleryView.owner && artilleryView.moving) {
        if (button === CONTROL_MOUSE_BUTTONS.fire && fieldToolPreview) useFieldTool();
        if (button === CONTROL_MOUSE_BUTTONS.aim) fieldToolPreview = undefined;
        return;
      }
      if (heldRepair) return;
      if (classEquipment.tool) {
        if (button === CONTROL_MOUSE_BUTTONS.fire) useClassEquipment();
        if (button === CONTROL_MOUSE_BUTTONS.aim) classEquipment.aim(true);
        return;
      }
      if (button === CONTROL_MOUSE_BUTTONS.aim && sentryClient.previewActive) {
        sentryClient.cancel();
        syncWeaponPresentation();
        return;
      }
      if (button === CONTROL_MOUSE_BUTTONS.fire && sentryClient.primary()) {
        fireHeld = false;
        aimHeld = false;
        syncWeaponPresentation();
        return;
      }
      if (fieldToolPreview) {
        if (button === CONTROL_MOUSE_BUTTONS.fire && !isHoldingObject()) useFieldTool();
        if (button === CONTROL_MOUSE_BUTTONS.aim) fieldToolPreview = undefined;
        return;
      }
      if (button === CONTROL_MOUSE_BUTTONS.fire) {
        if (primaryClickAction(isHoldingObject()) === "throw-held-object") {
          fireHeld = false;
          throwHeldObject();
        } else {
          fireHeld = true;
          fireWeapon(true);
        }
      }
      if (button === CONTROL_MOUSE_BUTTONS.aim) {
        if (weaponSystem.getActiveIndex() === STICKY_BOMB_INDEX) {
          if (equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds) === "stickyBomb") {
            stickyBombMode = stickyBombMode === "bomb" ? "detonator" : "bomb";
            syncWeaponPresentation();
            setToast(stickyBombMode === "bomb" ? "BREACH CHARGE MODE" : "DETONATOR MODE");
          } else medicalKitNotice("PROXIMITY BOMBS", "AUTOMATIC ENEMY DETECTION AFTER ARMING / NO DETONATOR");
        } else {
          aimHeld = true;
          updateHud();
        }
      }
    },
    onMouseUp: (button) => {
      if (button === CONTROL_MOUSE_BUTTONS.fire) fireHeld = false;
      if (button === CONTROL_MOUSE_BUTTONS.aim) classEquipment.aim(false);
      if (button === CONTROL_MOUSE_BUTTONS.aim && weaponSystem.getActiveIndex() !== STICKY_BOMB_INDEX) {
        aimHeld = false;
        updateHud();
      }
    },
    onWheel: (deltaY) => {
      const now = performance.now();
      if (
        !pointerLocked ||
        playerHealth.dead ||
        performanceMonitor.isBenchmarking ||
        deltaY === 0 ||
        now - lastWheelWeaponSwitch < 80
      ) return;
      lastWheelWeaponSwitch = now;
      const scope = requestedBoltScope();
      if (scope) {
        scope.scroll(deltaY);
        return;
      }
      cycleWeapon(deltaY);
    },
    onKeyDown: (event) => {
  if (confirmationDialog.isOpen) {
    browserInput.keys.delete(event.code);
    return;
  }
  if (worldInspector.isHeld &&
      (event.code === CONTROL_CODES.crouchLeft || event.code === CONTROL_CODES.crouchRight)) {
    event.preventDefault();
    browserInput.keys.delete(event.code);
    if (!event.repeat) exportCurrentInspection();
    return;
  }
  if (event.code === CONTROL_CODES.deployMenu && scoreboard.isVisible && game.classList.contains("menu-open")) {
    event.preventDefault();
    scoreboard.hide();
    return;
  }
  if (event.code === CONTROL_CODES.scoreboard && !game.classList.contains("menu-open") &&
      !trainingMenu?.open && !sessionMenu.resultsOpen && gameplayReady() &&
      !performanceMonitor.isBenchmarking && (pointerLocked || document.activeElement === canvas)) {
    event.preventDefault();
    if (!event.repeat) {
      scoreboardKeyboardHeld = true;
      scoreboard.showFromKeyboard();
    }
    return;
  }
  if (event.code === CONTROL_CODES.trainingMenu && trainingMenu && (pointerLocked || trainingMenu.open || !game.classList.contains("menu-open")) &&
    gameplayReady() && !lifecycleCamera.active && !playerHealth.dead && !performanceMonitor.isBenchmarking) {
    event.preventDefault();
    if (event.repeat) return;
    if (trainingMenu.open) closeTrainingMenu();
    else {
      scoreboard.hide();
      trainingMenu.update(trainingState, network?.localId);
      trainingMenu.setOpen(true);
      fireHeld = false;
      aimHeld = false;
      browserInput.clearKeys();
      if (pointerLocked) {
        trainingUnlock = true;
        document.exitPointerLock();
      }
    }
    return;
  }
  if (trainingMenu?.open) {
    browserInput.keys.delete(event.code);
    if (event.code === CONTROL_CODES.deployMenu) {
      trainingPlacement = undefined;
      closeTrainingMenu();
    }
    return;
  }
  if (event.code === CONTROL_CODES.deployMenu && trainingPlacement) {
    trainingPlacement = undefined;
    return;
  }
  if (event.code === CONTROL_CODES.deployMenu && scoreboardKeyboardHeld) {
    scoreboardKeyboardHeld = false;
    scoreboard.hide();
  }
  if (sessionMenu.resultsOpen) return;
  if (event.code === CONTROL_CODES.deployMenu) {
    if (gameplayReady() && lifecycleCamera.active && game.classList.contains("menu-open") && !pointerLocked) {
      gameMenu.resumeGameplay(false);
      return;
    }
    sentryClient.cancel();
    roundTransitions.openDeploy();
    if (pointerLocked) document.exitPointerLock();
    return;
  }
  const locallyDowned = gameplayReady() && network?.localState.downed === true;
  if (handleRespawnShortcut(event, locallyDowned && downedPresentation.promptVisible && !game.classList.contains("menu-open"),
    requestEarlyRespawn)) return;
  if (!pointerLocked || !gameplayReady()) return;
  if (event.code === CONTROL_CODES.inspect && event.ctrlKey) {
    event.preventDefault();
    browserInput.keys.delete(CONTROL_CODES.crouchLeft);
    browserInput.keys.delete(CONTROL_CODES.crouchRight);
    worldInspector.setHeld(true);
    if (!event.repeat) exportCurrentInspection();
    return;
  }
  if (playerHealth.dead && !locallyDowned) return;
  if (event.code === CONTROL_CODES.benchmark && !event.repeat) {
    if (performanceMonitor.isBenchmarking) {
      performanceMonitor.cancelBenchmark();
    } else {
      stopClassEquipment();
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
  if (([CONTROL_CODES.jump, CONTROL_CODES.crouchLeft, CONTROL_CODES.crouchRight] as readonly string[]).includes(event.code)) {
    event.preventDefault();
  }

  if (event.repeat) return;
  if (locallyDowned) return;
  if (event.code === CONTROL_CODES.melee) {
    if (localPunchElapsed() === undefined && !heldRepair && !reviveIntent && !classEquipment.tool &&
      !artilleryView.owner && !isHoldingObject() && !fieldToolPreview && weaponSystem.getActive().reloadTimer === 0) {
      network?.sendPunch();
    } else setToast("PUNCH UNAVAILABLE");
    return;
  }
  if (localPunchElapsed() !== undefined && ([CONTROL_CODES.interact, CONTROL_CODES.grenade, CONTROL_CODES.deployable, CONTROL_CODES.reload] as readonly string[]).includes(event.code)) return;
  if (event.code === CONTROL_CODES.interact && beginRevive()) return;
  if (artilleryView.owner) {
    if (artilleryView.aiming) {
      if (event.code === CONTROL_CODES.interact) exitArtillery();
      else if (event.code === CONTROL_CODES.deployable) artilleryAction("move");
      return;
    }
    if (event.code === CONTROL_CODES.interact || event.code === CONTROL_CODES.deployable) {
      fieldToolPreview = fieldToolPreview ? undefined : "artillery";
      return;
    }
    if (event.code === CONTROL_CODES.grenade) {
      medicalKitNotice("ARTILLERY HELD", "Q OR E PLACEMENT PREVIEW / LMB PLACE / NO THROW");
      return;
    }
  }
  if ((heldRepair || classEquipment.tool) && (event.code === CONTROL_CODES.deployable || event.code === CONTROL_CODES.grenade)) return;
  if (event.code === CONTROL_CODES.grenade && (fieldToolPreview || sentryClient.previewActive || sentryClient.held())) {
    medicalKitNotice("HANDS OCCUPIED", sentryClient.held() ? "PLACE THE HELD SENTRY FIRST" : "CANCEL PLACEMENT PREVIEW FIRST");
    return;
  }
  if (event.code === CONTROL_CODES.deployable) {
    if (event.repeat) return;
    const option = soldierClassSelection.activeToolOptionIds.find((id) =>
      !soldierClassSelection.activeLoadout.builtInToolOptionIds.some((builtIn) => builtIn === id));
    if (equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds)) {
      if (isHoldingObject()) {
        medicalKitNotice("HANDS OCCUPIED", "DROP HELD OBJECT BEFORE EQUIPPING BOMBS");
        return;
      }
      const activeIndex = weaponSystem.getActiveIndex();
      if (activeIndex !== STICKY_BOMB_INDEX) breachReturnWeapon = activeIndex;
      setWeapon(activeIndex === STICKY_BOMB_INDEX ? breachReturnWeapon : STICKY_BOMB_INDEX);
      return;
    }
    if (sentryClient.previewActive || sentryClient.held() || (option !== undefined && sentryVariantForTool(option) !== undefined)) {
      fireHeld = false;
      aimHeld = false;
      sentryClient.togglePreview();
      syncWeaponPresentation();
      return;
    }
    if (option === "compact-artillery") {
      if (isHoldingObject()) {
        medicalKitNotice("HANDS OCCUPIED", "DROP HELD OBJECT BEFORE DEPLOYING");
        return;
      }
      const kind = "artillery";
      const current = remoteFieldTools.get(network?.localId ?? "");
      if (current) medicalKitNotice("DEVICE ALREADY DEPLOYED", "E DEACTIVATE AND PICK UP");
      else fieldToolPreview = fieldToolPreview === kind ? undefined : kind;
      fireHeld = false;
      aimHeld = false;
      return;
    }
    medicalKitNotice("NO Q DEPLOYABLE", "HOLD E FOR BUILT-IN CLASS EQUIPMENT");
  } else if (event.code === CONTROL_CODES.interact && event.repeat) {
    return;
  } else if (event.code === CONTROL_CODES.interact && interactArtillery()) {
    return;
  } else if (event.code === CONTROL_CODES.interact && beginRepair()) {
    return;
  } else if (event.code === CONTROL_CODES.interact && (sentryClient.held() || (!isHoldingObject() && sentryClient.interact("grab")))) {
    fireHeld = false;
    aimHeld = false;
    if (sentryClient.held()) sentryClient.togglePreview();
    syncWeaponPresentation();
  } else if (event.code === CONTROL_CODES.interact && beginClassEquipment()) {
    return;
  } else if (event.code === CONTROL_CODES.inspect) {
    worldInspector.setHeld(true);
  } else if (event.code === CONTROL_CODES.jump && hqLadderState !== "free") {
    hqLadderState = "releasing";
  } else if (event.code === CONTROL_CODES.jump && !water.swimming && player.grounded) {
    player.verticalVelocity = TUNING.player.jumpStrength;
    player.grounded = false;
  } else if (event.code === CONTROL_CODES.interact && network?.status === "online") {
    if (heldServerBox() !== undefined || heldServerStickyBomb() !== undefined || heldMedicalKit() !== undefined || ammoCrateVisuals.held() !== undefined) {
      network.sendRelease();
    } else {
      fireHeld = false;
      aimHeld = false;
      const medicalId = findMedicalKit();
      const ammoId = ammoCrateVisuals.pick(playerInteractionCamera())?.id;
      const stickyId = findServerStickyBomb();
      if (ammoId) {
        requestPackAction("PICKING UP AMMO CRATE", () => network?.sendAmmoCrateGrab(ammoId), ammoId);
      } else if (medicalId) {
        requestPackAction("PICKING UP MEDICAL KIT", () => network?.sendMedicalKitGrab(medicalId), medicalId);
      } else if (stickyId) {
        network.sendStickyGrab(stickyId);
      } else {
        const index = findPickupTarget(playerInteractionCamera(), shotBlockers, physicsMeshes, 2.8);
        if (index === undefined || !physicsSandbox) setToast("NO OBJECT IN REACH");
        else network.sendGrab(physicsSandbox.boxIds[index]);
      }
    }
  } else if (event.code === CONTROL_CODES.grenade && network?.status === "online") {
    const direction = playerAimDirection();
    if (grenadeAmmo <= 0) {
      setToast("OUT OF GRENADES — RESUPPLY REQUIRED");
    } else if (grenadeCooldown > 0) {
      setToast("GRENADE RECHARGING");
    } else {
      network.sendExplosive({ kind: "grenade", origin: playerEyePosition(), direction });
      grenadeCooldown = EXPLOSIVE_RULES.grenade.cooldown;
    }
  } else if (event.code === CONTROL_CODES.reload) {
    startReload();
  } else if (event.code === CONTROL_CODES.weaponPrimary) {
    setWeapon(0);
  } else if (event.code === CONTROL_CODES.weaponSecondary) {
    setWeapon(1);
  } else if (event.code === CONTROL_CODES.weaponLauncher) {
    setWeapon(GRENADE_LAUNCHER_INDEX);
  }
    },
    onKeyUp: (event) => {
      browserInput.keys.delete(event.code);
      if (event.code === CONTROL_CODES.scoreboard && scoreboardKeyboardHeld) {
        event.preventDefault();
        scoreboardKeyboardHeld = false;
        scoreboard.hideFromKeyboard();
        return;
      }
      if (trainingMenu?.open) return;
      if (event.code === CONTROL_CODES.interact) {
        stopRevive();
        stopClassEquipment();
        const target = aimedRepair()?.target;
        if (heldRepair?.kind === "sentry" && target && sameRepairTarget(heldRepair, target) &&
          performance.now() < repairStartsAt && sentryClient.canPickUp(heldRepair.id) &&
          sentryClient.interact("grab", heldRepair.id)) {
          fireHeld = false;
          aimHeld = false;
          syncWeaponPresentation();
        }
        stopRepair();
      }
      if (event.code === CONTROL_CODES.inspect) clearInspection();
    },
    onBlur: () => {
      scoreboardKeyboardHeld = false;
      scoreboard.hide();
      if (!trainingMenu?.open) trainingPlacement = undefined;
      stopRevive();
      if (artilleryView.aiming) exitArtillery();
      stopClassEquipment();
      stopRepair();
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

remotePlayers = new RemotePlayers(() => ragdollSystem);
buildArena();
resize();
updateHud();

let previousTime = performance.now();
let animationSampleTime = previousTime / 1000;
function animate(now: number) {
  const measuring = benchmarkStarted !== undefined;
  const frameStart = measuring ? performance.now() : 0;
  let simulationMs = 0, rigMs = 0;
  requestAnimationFrame(animate);
  damageIndicator.update(player.yaw, now);
  performanceMonitor.sample(now);
  if (scoreboard.isVisible && now - scoreboardRefreshAt >= 200) {
    scoreboardRefreshAt = now;
    scoreboard.update(network?.getScoreboardSnapshot(), network?.localId);
  }
  gameMenu.updateDiagnostics(
    performanceReadout.textContent ?? "FPS --",
    physicsReadout.textContent ??
      "PHYSICS LOADING",
  );
  const delta = Math.max(0, Math.min((now - previousTime) / 1000, 0.05));
  previousTime = now;
  if (runtimeMapDefinition?.waterBodies?.length) waterSeconds += delta;
  const fractureImpactWaitMs = Math.max(RUNTIME_MAP_FRACTURE_IMPACT_WAIT_MS, netConditions.latencyMs + netConditions.jitterMs + 50);
  runtimeMapFractureClient?.flushExpired(now, fractureImpactWaitMs);
  const victory = sessionMenu.baseVictory;
  if (!victory) victoryCamera.end();
  else if (!victoryCamera.active) victoryCamera.begin(runtimeMapDefinition?.bounds);
  const victoryShot = victoryCamera.active;
  game.classList.toggle("victory-shot", victoryShot);
  const scope = !victoryShot && authoredWeaponViews.get("bolt-action-rifle")?.sightRaised ? requestedBoltScope() : undefined;
  boltScopeOverlay.hidden = !scope;
  game.classList.toggle("is-bolt-scoped", scope !== undefined);
  if (scope) {
    const zoomLabel = `${scope.magnification}×`;
    if (boltScopeZoom.textContent !== zoomLabel) boltScopeZoom.textContent = zoomLabel;
  }
  if (classEquipment.tool && (!pointerLocked || playerHealth.dead || network?.localState.downed ||
    performanceMonitor.isBenchmarking || !browserInput.keys.has(CONTROL_CODES.interact) || isHoldingObject() ||
    !classEquipmentAvailable(classEquipment.tool))) stopClassEquipment();
  updateRepair(now);
  if (pendingPackRequest && now >= pendingPackRequest.deadline) {
    pendingPackRequest = undefined;
    medicalKitNotice("NO PACK CONFIRMATION", "CHECK THE PACK BEFORE TRYING AGAIN");
  }
  if (activeMedicalKitFeedback) renderMedicalKitFeedback(activeMedicalKitFeedback);
  if (!pendingPackRequest && pointerLocked && !playerHealth.dead && now >= medicalKitNoticeUntil && now >= nextAmmoCratePromptAt) {
    nextAmmoCratePromptAt = now + 100;
    const crate = ammoCrateVisuals.pick(playerInteractionCamera(), 3.5);
    if (crate) {
      const feet = playerBody();
      const withinRange = Math.hypot(feet.x - crate.x, feet.y - crate.y, feet.z - crate.z) <= AMMO_CRATE.radius;
      setMedicalKitReadout(withinRange ? "STAY CLOSE TO RESUPPLY / E MOVE" : "AMMO CRATE / MOVE CLOSER",
        `${crate.remaining}/${crate.capacity} PLAYER REFILLS / RESERVES + EXPLOSIVES`);
    }
  }
  if (now >= medicalKitFeedbackUntil) medicalKitReadout.hidden = true;
  updateRevivePrompt(now);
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
  if (gameplayReady()) network?.update(delta, {
    x: player.position.x,
    y: player.position.y,
    z: player.position.z,
    yaw: player.yaw,
    pitch: player.pitch,
    crouching: player.isCrouching,
    grounded: player.grounded,
    verticalVelocity: player.verticalVelocity,
    aiming: aimHeld && !isHoldingObject(),
    equippedWeapon: localWeaponSlot(),
    swimInput: water.swimming ? swimInput() : undefined,
    hqLadder: hqLadderIntent(),
  });
  if (physicsSandbox && gameplayReady()) {
    const timestep = physicsSandbox.world.timestep;
    followServerBoxes(delta);
    const simulationStart = measuring ? performance.now() : 0;
    physicsSandbox.step(delta, () => {
      animationSampleTime += timestep;
      if (Math.abs(now / 1000 - animationSampleTime) > 0.25) animationSampleTime = now / 1000;
      const rigStart = measuring ? performance.now() : 0;
      remotePlayers?.update(animationSampleTime, timestep, trainingState?.frozen);
      if (measuring) rigMs += performance.now() - rigStart;
      const { x: previousPlayerX, z: previousPlayerZ } = player.position;
      playerView.capturePosition(player.position);
      if (pointerLocked && !lifecycleCamera.active && !performanceMonitor.isBenchmarking && !playerHealth.dead) updatePlayer(timestep);
      updateServerTargets(timestep, previousPlayerX, previousPlayerZ);
      updateTrainingMirror(timestep);
      if (!performanceMonitor.isBenchmarking) updateLocalPlayerRig(timestep, victoryShot);
      const prepareStart = measuring ? performance.now() : 0;
      ragdollSystem?.prepareStep(timestep, camera.position, camera);
      if (measuring) rigMs += performance.now() - prepareStart;
    }, () => {
      if (cosmeticEvents) fractureDebris?.afterStep(cosmeticEvents, timestep);
      fractureDebris?.step(timestep);
    }, cosmeticEvents);
    if (measuring) simulationMs = performance.now() - simulationStart;
    if (!performanceMonitor.isBenchmarking) {
      const moving = player.velocity.lengthSq() > 0.01 && player.grounded;
      const bob = moving ? Math.sin(now * 0.009) * 0.018 : 0;
      updatePlayerCamera(delta, bob, physicsSandbox.interpolationAlpha, scope);
    }
    sentryClient.update(delta, pointerLocked && !playerHealth.dead && !performanceMonitor.isBenchmarking);
    updateProjectileVisuals(delta);
    if (fractureDebris) pieceRenderer?.update(fractureDebris.values());
    if (pointerLocked && !lifecycleCamera.active && !playerHealth.dead) updateWeapon(delta);
  }
  updateBoxFires(delta);
  const syncStart = measuring ? performance.now() : 0;
  const expiredRagdolls = ragdollSystem?.update(
    pointerLocked || network?.status === "online" ? delta : 0,
    physicsSandbox?.interpolationAlpha ?? 1,
  ) ?? [];
  ragdollSystem?.batchSoldiers(LOCAL_RAGDOLL_ID);
  if (measuring) rigMs += performance.now() - syncStart;
  for (const id of expiredRagdolls) unregisterRagdollInspection(id);
  if (network?.status === "online") {
    medicalKitVisuals.interpolate(delta);
    ammoCrateVisuals.interpolate(delta);
  }
  if (playerHealth.dead || lifecycleCamera.active) supplyTransfers.clear();
  else {
    supplyRecipient.copy(player.position);
    supplyRecipient.y += (player.isCrouching ? TUNING.player.crouchHeight : TUNING.player.standingHeight) * 0.76;
    supplyTransfers.update(delta, supplyRecipient);
  }
  const punchElapsed = localPunchElapsed(now / 1000);
  weaponHolder.visible = !victoryShot && !lifecycleCamera.active && punchElapsed === undefined &&
    !artilleryView.owner && playerView.mode === "first-person" && !isHoldingObject();
  punchFist.visible = !victoryShot && punchElapsed !== undefined && pointerLocked && !playerHealth.dead && playerView.mode === "first-person";
  if (punchElapsed !== undefined) {
    const { guard, coil, drive } = samplePunch(punchElapsed);
    punchFist.position.set(0.35 + 0.13 * coil - 0.28 * drive, -0.58 + 0.32 * guard + 0.17 * drive,
      -0.42 + 0.16 * coil - 0.44 * drive);
    punchFist.rotation.set(0.5 + 0.25 * coil - 0.5 * drive, -0.1 + 0.38 * coil - 0.4 * drive,
      -0.22 - 0.43 * coil + 0.64 * drive);
  }
  repairToolView.update(delta, playerView.mode === "first-person" && pointerLocked && !playerHealth.dead);
  classEquipmentView.update(classEquipment.tool, classEquipment.aiming,
    playerView.mode === "first-person" && pointerLocked && !playerHealth.dead, delta);
  updateHeldBombModel(stickyBombView, weaponHolder.visible && stickyBombView.visible, delta);
  updateHeldBombModel(proximityBombView, weaponHolder.visible && proximityBombView.visible, delta);
  detonatorView.update(weaponHolder.visible && detonatorModel.visible, delta);
  repairFeedback.animate(now / 1000);
  ragdollSystem?.setVisible(LOCAL_RAGDOLL_ID,
    victoryShot || playerHealth.dead || (!performanceMonitor.isBenchmarking && (artilleryView.aiming || playerView.bodyVisible)));
  updateTransientEffects(delta);
  const selectedView = localWeaponView(visibleWeaponSlot);
  const frame = {
    aiming: aimHeld, firing: fireHeld, grounded: player.grounded,
    crouching: player.isCrouching, yaw: player.yaw, velocity: player.velocity,
  };
  for (const [slug, view] of authoredWeaponViews) {
    const slot = getLauncher(slug) ? GRENADE_LAUNCHER_INDEX : 0;
    const weapon = weaponSystem.getAll()[slot];
    view.update(delta, {
      ...frame,
      visible: weaponHolder.visible && selectedView === view,
      ammo: weapon.ammo,
      reloadTimer: weapon.reloadTimer,
      reloadDuration: weapon.reloadTime,
    });
    if (slug === "bolt-action-rifle" && scope) view.root.visible = false;
  }
  if (carbineView) {
    const active = weaponSystem.getAll()[0];
    carbineView.update(delta, {
      ...frame,
      visible: weaponHolder.visible && selectedView === carbineView,
      reloadTimer: active.reloadTimer,
      reloadDuration: active.reloadTime,
    });
  }
  if (sidekickView) {
    const pistol = weaponSystem.getAll()[1];
    sidekickView.update(delta, {
      visible: weaponHolder.visible && selectedView === sidekickView,
      aiming: aimHeld,
      ammo: pistol.ammo,
      reloadTimer: pistol.reloadTimer,
      reloadDuration: pistol.reloadTime,
    });
  }
  muzzleEffects.update(delta);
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
        ? formatInspectionReport(details).join("\n")
        : "NO WORLD OBJECT";
    }
  }
  updateAnimationGallery(delta);
  updateAssetBrowser(delta);
  if (artilleryView.owner && (playerHealth.dead || (network?.status === "online" && network.localState.downed))) exitArtillery();
  if (artilleryView.owner && !artilleryView.moving) {
    const device = artilleryDevices().get(artilleryView.owner);
    if (device && now >= artilleryAimAt && artilleryPhysics) {
      artilleryAimAt = now + ARTILLERY.aimInterval * 1000;
      if (!device.warning) {
        artilleryAction("aim");
        const point = predictArtillery(artilleryLaunch(artilleryView.owner, device,
          { yaw: artilleryView.yaw, pitch: artilleryView.pitch }), artilleryPhysics.cast);
        artilleryPrediction = point ? new THREE.Vector3(point.x, point.y, point.z) : undefined;
      } else artilleryPrediction = new THREE.Vector3(device.warning.x, device.warning.y, device.warning.z);
      medicalKitNotice("ARTILLERY", device.warning ? "SALVO ACTIVE / E EXIT / Q STOP AND MOVE"
        : artilleryPrediction ? "MOUSE AIM / LMB LOCK TARGET AND EXIT / E EXIT / Q MOVE" : "NO VALID IMPACT / ADJUST AIM");
    }
    if (device) fieldToolVisuals.aim(artilleryView.owner, device.warning ? device.aimYaw : artilleryView.yaw,
      device.warning ? device.aimPitch : artilleryView.pitch);
    fieldToolVisuals.showAim(artilleryPrediction);
  } else {
    fieldToolVisuals.showAim();
    if (pointerLocked && !playerHealth.dead && !classEquipment.tool && !heldRepair && !fieldToolPreview &&
      !isHoldingObject() && now >= artilleryAimAt) {
      artilleryAimAt = now + ARTILLERY.aimInterval * 1000;
      const owner = aimedArtillery();
      const device = owner === undefined ? undefined : artilleryDevices().get(owner);
      if (device) medicalKitNotice("ARTILLERY", device.operator ? "IN USE" : `E DEACTIVATE AND PICK UP / ${device.rounds} ROUNDS`);
    }
  }
  fieldToolVisuals.update(delta);
  const preview = fieldToolPreview ? fieldToolPlacement() : undefined;
  updateTrainingPlacement();
  fieldToolVisuals.showPreview(fieldToolPreview && preview ? { kind: fieldToolPreview, point: preview.point, yaw: player.yaw,
    valid: !preview.reason, heldOwner: artilleryView.moving ? artilleryView.owner : undefined } : undefined);
  spotMarkers.update(now);
  if (runtimeMapDefinition?.waterBodies?.length) {
    const speed = pointerLocked ? Math.hypot(player.velocity.x, player.velocity.z) : 0;
    runtimeMapScene?.updateWater(waterSeconds, player.position,
      water.wet && !playerHealth.dead ? Math.min(1, speed / WATER_MOVEMENT.swimSpeed) : 0);
    cameraWater.sample(runtimeMapDefinition, camera.position, waterSeconds);
    renderer.domElement.style.filter = !victoryShot && cameraWater.submerged(camera.position.y)
      ? "brightness(0.78) sepia(0.32) hue-rotate(135deg) saturate(1.4)" : "";
  }
  if (victoryShot) {
    victoryCamera.update(reduceVictoryMotion.matches ? 0 : delta, camera.aspect);
    runtimeMapBuildingArt?.updateDetail(victoryCamera.camera.position);
    victoryCamera.render(scene, renderer);
  } else {
    if (automatedBenchmark && benchmarkStarted !== undefined && runtimeMapDefinition) {
      positionBenchmarkCamera(camera, runtimeMapDefinition, (now - benchmarkStarted) / 1000, cameraRoute, benchmarkFixture);
    }
    runtimeMapBuildingArt?.updateDetail(camera.position, camera.zoom * 76 / camera.fov);
    const detail = runtimeMapScene?.terrainDetail;
    if (detail) {
      updateTerrainDetail(detail, camera.position);
      setGrassContacts(camera.position, playerHealth.dead ? undefined : player.position,
        ragdollSystem?.standingRoots(LOCAL_RAGDOLL_ID));
    }
    const renderStart = measuring ? performance.now() : 0;
    if (!document.documentElement.classList.contains("editor-playtesting")) renderer.render(scene, camera);
    const renderMs = measuring ? performance.now() - renderStart : 0;
    if (automatedBenchmark) {
      automatedBenchmark.connected = network?.status === "online";
      automatedBenchmark.ready = gameplayReady() && hasDeployed;
      automatedBenchmark.mapId = runtimeMapDefinition?.id ?? null;
      automatedBenchmark.width = canvas.width;
      automatedBenchmark.height = canvas.height;
      if (benchmarkStarted !== undefined && automatedBenchmark.ready) {
        const renderedAt = performance.now();
        if (benchmarkLastFrame !== undefined && renderedAt > benchmarkLastFrame && benchmarkFrames.length < 60_000) {
          const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
          benchmarkFrames.push({
            ms: renderedAt - benchmarkLastFrame,
            updateMs: renderStart - frameStart, simulationMs, rigMs, renderMs,
            rigs: ragdollSystem?.size ?? 0,
            calls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            bodies: physicsSandbox?.world.bodies.len() ?? 0,
            debris: fractureDebris?.size ?? 0,
            heapBytes: memory?.usedJSHeapSize ?? null,
          });
        }
        benchmarkLastFrame = renderedAt;
      }
    }
  }
}
let physicsReadoutTimer = 0;

const boxGoal = new THREE.Vector3();
const boxGoalRotation = new THREE.Quaternion();

/** Smooths box meshes toward server snapshots and moves the local obstacle bodies with them. */
function followServerBoxes(delta: number, snap = false) {
  if (!physicsSandbox) return;
  const follow = Math.min(1, delta * 18);
  for (let index = 0; index < physicsSandbox.bodies.length; index += 1) {
    const snapshot = serverBoxes.get(physicsSandbox.boxIds[index]);
    const mesh = physicsMeshes[index];
    if (!mesh) continue;
    if (index < physicsSandbox.baseBoxCount) {
      const resolvedActive = resolveServerBoxActive(snapshot?.active, runtimeMapDefinition !== undefined);
      if (resolvedActive !== undefined && resolvedActive !== mesh.visible) setBoxActive(index, resolvedActive);
    }
    if (!snapshot) continue;
    const changed = snapshot.active !== mesh.visible;
    if (changed) setBoxActive(index, snapshot.active);
    mesh.position.lerp(boxGoal.set(snapshot.x, snapshot.y, snapshot.z), changed ? 1 : follow);
    mesh.quaternion.slerp(boxGoalRotation.set(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw), changed ? 1 : follow);
    const body = physicsSandbox.bodies[index];
    if (snap || changed) {
      body.setTranslation(mesh.position, true);
      body.setRotation(mesh.quaternion, true);
    }
    body.setNextKinematicTranslation(mesh.position);
    body.setNextKinematicRotation(mesh.quaternion);
  }
}

/** Index of the box the local player holds on the server, if any. */
function heldServerStickyBomb(): string | undefined {
  const localId = network?.localId;
  if (!localId) return undefined;
  for (const [id, explosive] of serverExplosives) {
    if (isAdhesiveBomb(explosive.kind) && explosive.holder === localId) return id;
  }
  return undefined;
}

function findServerStickyBomb(): string | undefined {
  const candidates = [...serverExplosives.entries()].filter(([, explosive]) =>
    isAdhesiveBomb(explosive.kind) && explosive.holder === "");
  const index = findPickupTarget(playerInteractionCamera(), shotBlockers, candidates.map(([, explosive]) => explosive.mesh), 2.8);
  return index === undefined ? undefined : candidates[index][0];
}

function heldServerBox(): number | undefined {
  const localId = network?.localId;
  if (!physicsSandbox || !localId) return undefined;
  const index = physicsSandbox.boxIds.findIndex((id) => serverBoxes.get(id)?.holder === localId);
  return index < 0 ? undefined : index;
}

/** Hides or restores a box, e.g. an explosive barrel that detonated, in physics, rendering and shots. */
function setBoxActive(index: number, active: boolean) {
  if (!physicsSandbox) return;
  physicsSandbox.setBoxEnabled(index, active);
  const mesh = physicsMeshes[index];
  mesh.visible = active;
  const blockerIndex = shotBlockers.indexOf(mesh);
  if (!active && blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
  if (active && blockerIndex < 0) shotBlockers.push(mesh);
}

function updateBoxFires(delta: number) {
  if (!physicsSandbox) return;
  for (const [index, { fire, height }] of boxFires) {
    const mesh = physicsMeshes[index];
    const snapshot = serverBoxes.get(physicsSandbox.boxIds[index]);
    const burning = snapshot?.active && snapshot.burning;
    showAuthoredBarrelDamage(mesh, burning === true);
    if (burning) {
      const progress = THREE.MathUtils.clamp(1 - snapshot.burnFuseTenths / (EXPLOSIVE_BARREL.burnSeconds * 10), 0, 1);
      fire.root.position.set(0, height / 2, 0).applyQuaternion(mesh.quaternion).add(mesh.position);
      fire.update(delta, THREE.MathUtils.lerp(0.25, 1, progress));
    } else {
      fire.update(delta, 0);
    }
  }
}

function addBoxFire(index: number, height: number) {
  const fire = new FireEffect();
  scene.add(fire.root);
  boxFires.set(index, { fire, height });
}

function showBarrelHealth(health: number) {
  setToast(
    health > 0 ? "EXPLOSIVE BARREL HIT" : "EXPLOSIVE BARREL DETONATED",
    1.3,
    `${health} / ${EXPLOSIVE_BARREL.maxHealth} HP`,
  );
}

function addPhysicsMesh(index: number) {
  if (!physicsSandbox) throw new Error("Physics sandbox is not initialized");
  const position = physicsSandbox.bodies[index].translation();
  const barrel = physicsSandbox.boxKinds[index] === "barrel"
    ? physicsSandbox.boxBarrels[index] ?? "wooden"
    : undefined;
  if (barrel) {
    const mesh = createBarrelMesh(barrel, (color) => toonMaterial(color));
    attachAuthoredBarrel(mesh, barrel);
    mesh.position.set(position.x, position.y, position.z);
    scene.add(mesh);
    const objectId = physicsSandbox.boxIds[index];
    const runtimeEntityId = objectId.startsWith("runtime-map-barrel:") ? objectId.slice("runtime-map-barrel:".length) : objectId;
    const authored = runtimeMapDefinition?.entities.find((entity) => entity.id === runtimeEntityId);
    const mapEntities = runtimeMapDefinition?.entities ?? [];
    const mapById = new Map(mapEntities.map((entity) => [entity.id, entity] as const));
    const parent = authored?.parentId ? mapById.get(authored.parentId) : undefined;
    let group = parent?.kind === "group" ? parent : undefined;
    let team = authored && "team" in authored ? authored.team : undefined;
    let ancestor = parent;
    const visited = new Set<string>();
    while (ancestor && !visited.has(ancestor.id)) {
      visited.add(ancestor.id);
      if (!group && ancestor.kind === "group") group = ancestor;
      if (team == null && "team" in ancestor && ancestor.team != null) team = ancestor.team;
      ancestor = ancestor.parentId ? mapById.get(ancestor.parentId) : undefined;
    }
    const childObjects = mapEntities.filter((entity) => entity.parentId === runtimeEntityId).map((entity) => entity.id);
    const attachedProps = mapEntities.filter((entity) => entity.kind === "supply" && entity.attachmentParentId === runtimeEntityId).map((entity) => entity.id);
    worldInspector.register(mesh, {
      objectId,
      displayName: barrel === "explosive" ? "Explosive Barrel" : "Wooden Barrel",
      materialId: physicsSandbox.boxMaterials[index],
      clonedMaterial: false,
      allowInvisibleProxy: true,
      team: team === 1 ? "Team 1" : team === 2 ? "Team 2" : "Unassigned / neutral",
      parentId: parent?.id,
      groupId: group?.id,
      childObjects,
      attachedProps,
      diagnostics: () => {
        const snapshot = serverBoxes.get(objectId);
        const body = physicsSandbox?.bodies[index];
        return [
          "4. TRANSFORM", `   Position: ${mesh.position.x.toFixed(2)}, ${mesh.position.y.toFixed(2)}, ${mesh.position.z.toFixed(2)}`,
          `   Rotation: ${mesh.rotation.x.toFixed(2)}, ${mesh.rotation.y.toFixed(2)}, ${mesh.rotation.z.toFixed(2)} rad`,
          "5. PHYSICS", "   Body type: Kinematic client mirror (server-owned dynamic body)", "   Collider: Cylinder",
          `   Mass: ${body?.mass().toFixed(2) ?? "unavailable"} kg`,
          `   Friction: ${body?.collider(0).friction().toFixed(2) ?? "unavailable"}`,
          `   Restitution: ${body?.collider(0).restitution().toFixed(2) ?? "unavailable"}`,
          `   Linear speed: ${body ? Math.hypot(body.linvel().x, body.linvel().y, body.linvel().z).toFixed(2) + " m/s" : "unavailable"}`,
          `   Active: ${snapshot?.active === false ? "No" : "Yes"}`,
          "6. DAMAGE", `   Damageable: ${barrel === "explosive" ? "Yes" : "No"}`,
          ...(barrel === "explosive" ? [
            `   Maximum health: ${EXPLOSIVE_BARREL.maxHealth} HP`,
            `   Blast damage: ${EXPLOSIVE_BARREL.blastDamage}`,
            `   Blast impulse multiplier: ${EXPLOSIVE_BARREL.blastImpulseMultiplier}`,
            `   Burning: ${snapshot?.burning ? "Yes" : "No"}`,
            `   Burn fuse: ${snapshot?.burning ? (snapshot.burnFuseTenths / 10).toFixed(1) + " s" : "Not burning"}`,
            "   Current HP: Not replicated to clients",
          ] : ["   Wooden barrels are not damageable."]),
          "7. INTERACTION", `   Holder: ${snapshot?.holder || "Nobody"}`, "   Pickup / move / throw: Server-authoritative",
        ];
      },
    });
    shotBlockers.push(mesh);
    physicsMeshes.push(mesh);
    if (!physicsSandbox.bodies[index].isEnabled()) setBoxActive(index, false);
    if (barrel === "explosive") addBoxFire(index, BARREL_HEIGHT);
    return;
  }
  const size = physicsSandbox.boxSizes[index];
  const mesh = createBox(
    physicsSandbox.boxIds[index],
    [position.x, position.y, position.z],
    [size, size, size],
    physicsSandbox.boxMaterials[index] as WorldMaterialId,
    { collidable: false, blocksShots: true },
  );
  physicsMeshes.push(mesh);
  if (physicsSandbox.boxExplosives[index]) addBoxFire(index, size);
}

function updatePhysicsReadout(delta: number) {
  if (!physicsSandbox) return;
  physicsReadoutTimer += delta;
  if (physicsReadoutTimer < 0.5) return;
  physicsReadoutTimer = 0;
  const stats = physicsSandbox.takeStepStats();
  const readout =
    `PHYSICS ${stats.averageMs.toFixed(2)} ms/step (max ${stats.maxMs.toFixed(2)}) · ` +
    `${physicsSandbox.bodies.length} server-mirrored boxes`;
  physicsReadout.textContent = readout;
  gameMenu.updateDiagnostics(
    performanceReadout.textContent ?? "FPS --",
    readout,
  );
}

async function start() {
  if (editorPreview) {
    if (!network) { editorPreview.exit(networkDetail ?? "A game server is required."); return; }
    editorPreview.disconnect = () => network!.disconnect();
    window.addEventListener("keydown", event => {
      if (event.code !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      editorPreview.exit();
    }, true);
    sessionMenu.selectEditorPreview(editorPreview.runtime);
    deployOnArrival = true;
  } else if (serverUrl) {
    try {
      sessionMenu.setOfficialMaps(await fetchOfficialMapCatalog(serverUrl));
    } catch (error) {
      console.warn("Could not load the server's official maps", error);
      sessionMenu.showNotice("Could not load the server's official maps. Built-in and imported maps are still listed. Reload to try again.");
    }
  }
  const arrivalUrl = new URL(window.location.href);
  const arrivalMap = arrivalUrl.searchParams.get("deployMap");
  if (!editorPreview && arrivalMap !== null) {
    deployOnArrival = !pendingSession && sessionMenu.selectMap(arrivalMap);
    if (!deployOnArrival) {
      finishDeployArrival();
      if (!pendingSession) sessionMenu.showNotice("The selected map is unavailable in this mode. Choose a map to continue.");
    }
    arrivalUrl.searchParams.delete("deployMap");
    window.history.replaceState(window.history.state, "", arrivalUrl);
  }

  const { createPhysicsSandbox } = await import("./game/physicsSandbox");
  const { PhysicsPlayer } = await import("./game/physicsPlayer");
  const { SentryPhysics } = await import("./game/sentryPhysics");
  const { ArtilleryPhysics } = await import("./game/artilleryPhysics");
  const { FractureDebris } = await import("./game/fractureDebris");
  const { RagdollSystem } = await import("./game/ragdoll");
  const { default: RAPIER } = await import("@dimforge/rapier3d-compat");
  physicsSandbox = await createPhysicsSandbox(allColliders, sessionBoxes);
  physicsSandbox.setNetworked(true);
  cosmeticEvents = new RAPIER.EventQueue(true);
  artilleryPhysics = new ArtilleryPhysics(physicsSandbox.world, (handle) => physicsSandbox!.isColliderEnabled(handle));
  sentryClient.physics = new SentryPhysics(physicsSandbox.world,
    (handle) => physicsSandbox!.isColliderEnabled(handle),
    (actorId, handle) => actorId === network?.localId && (physicsPlayer?.isCollider(handle) ?? false),
    () => runtimeMapDefinition?.bounds);
  fractureDebris = new FractureDebris(physicsSandbox.world, ARENA_BRICKS);
  const omitRigs = automatedBenchmark && new URLSearchParams(location.search).get("rigs") === "0";
  ragdollSystem = omitRigs ? undefined : new RagdollSystem(physicsSandbox.world, scene, createCharacterHeldWeapon, (id) => {
    const local = id === LOCAL_RAGDOLL_ID || id === PRACTICE_TARGET_ID;
    const loadout = local ? soldierClassSelection.activeLoadout : remoteLoadouts.get(id);
    if (loadout) return { classId: loadout.classId, helmetEquipped: playerHelmets.get(local ? LOCAL_RAGDOLL_ID : id) ?? false };
  }, () => runtimeMapWorld?.ladders ?? (baseDestruction ? BASE_DESTRUCTION_LADDERS : []));
  applySoldierQuality();
  await ragdollSystem?.loadSoldiers().catch(error => console.warn("Using procedural soldier fallback", error));
  spawnTargetRigs();
  for (const brick of ARENA_BRICKS) {
    const index = brickColliderBase + brick.index;
    const collider = physicsSandbox.staticColliders[index];
    if (!collider) throw new Error(`Missing brick collider: ${brick.index}`);
    brickByCollider.set(collider.handle, brick.index);
    physicsSandbox.setStaticColliderEnabled(index, bricks.isIntact(brick.index));
  }
  syncBaseLockers(false);
  physicsPlayer = new PhysicsPlayer(physicsSandbox.world, player.position, TUNING.player.radius,
    TUNING.player.standingHeight, (handle) => physicsSandbox!.isColliderEnabled(handle));
  physicsPlayer.setEnabled(false);
  for (let index = 0; index < physicsSandbox.bodies.length; index += 1) addPhysicsMesh(index);
  physicsReadout.hidden = false;
  for (const id of ["physics-pickup-hint", "physics-throw-hint", "physics-launcher-hint"]) getElement<HTMLElement>(`#${id}`).hidden = false;
  getElement<HTMLElement>("#training-controls-hint").hidden = !trainingRange;
  physicsStatus.hidden = true;
  physicsReady = true;
  updateConnectionControls();
  previousTime = performance.now();
  requestAnimationFrame(animate);
  if (network) await network.connect();
}

void start().catch((error: unknown) => {
  if (editorPreview) { editorPreview.exit(String(error)); return; }
  console.error("Failed to start physics sandbox", error);
  finishDeployArrival();
  physicsStatus.hidden = false;
  physicsStatus.textContent =
    "PHYSICS SANDBOX FAILED TO LOAD. CHECK THE CONSOLE.";
});
