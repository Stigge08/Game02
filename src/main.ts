import * as THREE from "three";
import "./style.css";
import type { BoxCollider } from "./game/collision";
import { WeaponSystem, type WeaponConfig } from "./game/weapon";
import { WEAPON_CATALOGUE } from "../shared/weapons";
import { SoldierClassSelection } from "./presentation/classSelection";
import { equippedBombKind, getBuiltInSoldierToolOption, hasSoldierToolOption, type BuiltInSoldierToolOptionId } from "../shared/soldierLoadouts";
import { ClassEquipmentControls } from "./game/classEquipmentControls";
import { ClassEquipmentView } from "./presentation/classEquipmentView";
import { SupplyPackVisuals } from "./adapters/rendering/three/supplyPackVisuals";
import type { MedicalKitPhysics, MedicalKitSnapshot } from "./game/medicalKitPhysics";
import { MEDICAL_KIT, type MedicalKitFeedback } from "../shared/medicalKit";
import { medicalKitFeedbackText } from "./presentation/medicalKitFeedback";
import type { AmmoCratePhysics } from "./game/ammoCratePhysics";
import { AMMO_CRATE, needsAmmunition, refillAmmunition, STICKY_BOMB_CAPACITY, type AmmoSupplyMessage } from "../shared/ammoCrate";
import { ammoCrateFeedbackText } from "./presentation/ammoCrateFeedback";
import { SentryClient } from "./game/sentryClient";
import { REPAIR_TOOL, repairStructuralArea, structuralRepairStatus, type RepairTarget, type RepairStatus } from "../shared/repairTool";
import { areAllies } from "../shared/playSession";
import { RepairFeedback } from "./presentation/repairFeedback";
import { RepairToolView } from "./presentation/repairToolView";
import { BINOCULARS } from "../shared/binoculars";
import { FIELD_TOOLS, FieldTools, type FieldToolView } from "../shared/fieldTools";
import { FieldToolVisuals } from "./presentation/fieldToolVisuals";
import { ARTILLERY, ArtilleryShells, artilleryLaunch, predictArtillery, type ArtilleryRequest } from "../shared/artillery";
import type { ArtilleryPhysics } from "./game/artilleryPhysics";
import { ArtilleryView } from "./presentation/artilleryView";
import { EYE_HEIGHT } from "../shared/protocol";
import { SENTRY, sentryVariantForTool, type SentryShot } from "../shared/sentry";
import { targetShotDirection } from "./game/targetShot";
import { PlayerHealth } from "./game/playerHealth";
import type { PhysicsSandbox } from "./game/physicsSandbox";
import { MAX_STRESS_BOXES, STRESS_BOX_SIZE } from "./game/physicsSandbox";
import type { PhysicsPlayer } from "./game/physicsPlayer";
import { PLAYER_MOVEMENT_TUNING } from "./game/playerMovementTuning";
import type { PhysicsGrab } from "./game/physicsGrab";
import type { FractureDebris } from "./game/fractureDebris";
import type {
  PhysicsCombat,
  PhysicsProjectile,
  ProjectileKind,
} from "./game/physicsCombat";
import { findPickupTarget } from "./game/pickupTarget";
import { primaryClickAction } from "./game/heldObjectControls";
import { WorldInspector } from "./game/worldInspector";
import { NetworkClient, onlineSettings, type BoxSnapshot, type TargetSnapshot, type PlayerClassLoadoutSnapshot } from "./net/networkClient";
import { ARENA_BOXES, BRICK_COLLIDERS as RANGE_BRICK_COLLIDERS } from "../shared/arena";
import { CHECKPOINT_BOXES, CHECKPOINT_BRICKS, CHECKPOINT_POINT, CHECKPOINT_SPAWNS } from "../shared/checkpoint";
import { CHECKPOINT_ROOM, PRACTICE_ROOM } from "../shared/playSession";
import { getPlayMode, PlaySessionMenu } from "./presentation/playSession";
import { damageBearing } from "../shared/damageBearing";
import { DamageIndicator } from "./presentation/damageIndicator";
import {
  ARENA_BRICKS as RANGE_BRICKS,
  brickBounds,
  BrickIntegrity,
  brickBlastHits,
  connectedGroups,
  fractureStructure,
  firearmBrickDamage,
  MAX_FRACTURE_PIECES,
  type Brick,
  type BrickChange,
} from "../shared/fracture";
import { createSandboxBuilding } from "../shared/structures";
import { BLAST_RADIUS, isAdhesiveBomb, proximityBombArmed, PROXIMITY_BOMB } from "../shared/explosives";
import { createBombModel, updateBombModel } from "./presentation/bombModel";
import { BOXES } from "../shared/physicsBoxes";
import { BARREL_HEIGHT, EXPLOSIVE_BARREL, ExplosiveBarrels } from "../shared/barrels";
import { createBarrelMesh } from "./adapters/rendering/three/barrelModels";
import {
  RAGDOLL_LIFETIME_SECONDS,
  RAGDOLL_PARTS,
  RAGDOLL_REPLAY_WINDOW_SECONDS,
  type RagdollWeaponSlot,
} from "../shared/ragdolls";
import {
  TARGET_DEFS,
  TARGET_RULES,
  TARGET_YAW,
  targetPosition,
  targetWeaponRule,
  randomTargetWeapon,
  scaleBotDamage,
  type TargetDef,
} from "../shared/targets";
import { RemotePlayers } from "./game/remotePlayers";
import { networkLabel } from "./net/networkStatus";
import { conditionsFromSearch, NetSimulator } from "./net/netConditions";
import { PerformanceMonitor } from "./performanceMonitor";
import { GameHud } from "./presentation/hud";
import { GameMenu } from "./presentation/menu";
import { PlayerView } from "./presentation/playerView";
import { getDeveloperAssets, searchDeveloperAssets, subscribeDeveloperAssets, type DeveloperAsset, type AssetCategory } from "./presentation/assetCatalog";
import {
  DEFAULT_TUNING_PRESET,
  hasTuningPreset,
  loadTuningPreset,
  normalizeTuningPreset,
  promoteTuningPreset,
  resetTuningPreset,
  saveTuningPreset,
  type TuningPreset,
} from "./presentation/tuningPresets";
import { BrowserInputAdapter } from "./adapters/input/browserInput";
import type { RagdollSystem } from "./game/ragdoll";
import {
  createThreeWorld,
  resizeThreeViewport,
} from "./adapters/rendering/three/world";
import { BrickRenderer, FracturePieceRenderer } from "./adapters/rendering/three/fractureRenderer";
import type { NetworkPort } from "./application/ports/network";
import type {
  PhysicsSandboxPort,
  PhysicsPlayerPort,
  PhysicsGrabPort,
  PhysicsCombatPort,
  FractureDebrisPort,
  FractureImpactPort,
} from "./application/ports/physics";

const TUNING = {
  player: {
    ...PLAYER_MOVEMENT_TUNING,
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
  weapons: WEAPON_CATALOGUE.map((weapon): WeaponConfig => ({
    name: weapon.name,
    type: weapon.type,
    magazineSize: weapon.magazineSize,
    reserve: weapon.reserve,
    fireRate: weapon.fireRate,
    reloadTime: weapon.reloadTime,
    damage: weapon.damage,
  })),
};

const GRENADE_LAUNCHER_INDEX = 2;
const STICKY_BOMB_INDEX = 3;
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
const STICKY_BOMB: WeaponConfig = {
  name: "BREACH CHARGES",
  type: "GADGET / REMOTE DETONATION",
  magazineSize: STICKY_BOMB_CAPACITY,
  reserve: 0,
  fireRate: 1,
  reloadTime: 1.25,
  damage: 0,
  refillOnReload: true,
};

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

const game = getElement<HTMLElement>("#game");
const canvas = getElement<HTMLCanvasElement>("#game-canvas");
let network: NetworkPort | undefined;
const soldierClassSelection = new SoldierClassSelection(
  getElement<HTMLElement>("#class-selection-options"),
  getElement<HTMLTemplateElement>("#class-preview-template"),
  (classId, toolOptionIds) => {
    if (network?.status !== "online") refreshClassEquipment();
    network?.sendClassLoadout(classId, toolOptionIds);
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
  if (soldierClassSelection.setActiveLoadout(loadout)) refreshClassEquipment();
}

const playButton = getElement<HTMLButtonElement>("#play-button");
const physicsStatus = getElement<HTMLElement>("#physics-status");
const physicsReadout = getElement<HTMLElement>("#physics-readout");
const networkReadout = getElement<HTMLElement>("#network-readout");
const damageIndicator = new DamageIndicator(getElement("#damage-indicator"));
let networkDetail: string | undefined;
let networkText = "";
let physicsReady = false;
const online = onlineSettings(window.location);
const playMode = getPlayMode(window.location.search);
const checkpoint = playMode === CHECKPOINT_ROOM;
const ARENA_BRICKS = checkpoint ? CHECKPOINT_BRICKS : RANGE_BRICKS;
const BRICK_COLLIDERS = checkpoint ? CHECKPOINT_BRICKS.map(brickBounds) : RANGE_BRICK_COLLIDERS;
const sessionBoxes = checkpoint ? [] : BOXES;
const sessionSpawn = checkpoint ? CHECKPOINT_SPAWNS[1][0] : { x: 0, y: 0, z: 11 };
let sessionMenu: PlaySessionMenu;
let remotePlayers: RemotePlayers | undefined;
const netConditions = conditionsFromSearch(window.location.search);
const serverTargets = new Map<string, TargetSnapshot>();
const remotePlayerPositions = new Map<string, { x: number; y: number; z: number }>();
const downedRemotePlayers = new Set<string>();
const serverBoxes = new Map<string, BoxSnapshot>();
let boxesNetworked = false;
const serverProjectiles = new Map<string, { mesh: THREE.Mesh; goal: THREE.Vector3 }>();
const serverExplosives = new Map<string, { mesh: THREE.Mesh; goal: THREE.Vector3; goalRotation: THREE.Quaternion; kind: string; holder: string; ownerId: string; lifecycle: string; placementMode: string; armed: boolean }>();
// One brick model: authoritative offline, a mirror of server state while online.
const bricks = new BrickIntegrity(ARENA_BRICKS);
const brickByCollider = new Map<number, number>();
const developerHouseByCollider = new Map<number, { house: DeveloperHouse; brickIndex: number }>();
const developerHouses = new Map<string, DeveloperHouse>();
let brickColliderBase = -1;
// Fracture impacts from the server, used to throw local pieces away from the hit.
const recentFractureImpacts: (FractureImpactPort & { at: number })[] = [];
const FRACTURE_IMPACT_WINDOW_MS = 600;
const BULLET_FRACTURE_STRENGTH = 3;
const BLAST_FRACTURE_STRENGTH = 7;
const SHOT_RAGDOLL_IMPULSE = 14;
const BLAST_RAGDOLL_IMPULSE = 45;
// Recent firearm rays (own shots and replicated tracers) used to place online hit reactions.
const recentShotRays: { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number }; at: number }[] = [];
const SHOT_RAY_WINDOW_MS = 500;
let reviveActive = false;
let reviveNoticeUntil = 0;
let reviveNoticeTitle = "";
let reviveNoticeDetail = "";
let earlyRespawnRequested = false;
let localDownedScreenActive = false;
network = online.enabled || playMode
  ? new NetworkClient(online.url, {
      onStatus: (status, detail) => {
        networkDetail = detail;
        if (status !== "online") receiveActiveClassLoadout();
        stopClassEquipment();
        spotMarker.visible = false;
        remoteFieldTools = new Map();
        fieldToolVisuals.sync(new Map());
        artilleryView.exit();
        artilleryPhysics?.sync(new Map());
        artilleryShells.clear();
        fieldToolVisuals.syncShells([]);
        if (status === "online") {
          sentryClient.clear();
          medicalKits?.clear();
          ammoCrates?.clear();
          ammoCrateVisuals.clear();
          clearMedicalKitVisuals();
          network?.sendBotDifficulty(botDifficultyPercent);
          network?.sendClassLoadout(soldierClassSelection.selectedClassId, soldierClassSelection.selectedToolOptionIds);
          if (pointerLocked) network?.lockClassLoadout();
        }
        if (status === "connecting") {
          // The server replicates only damaged bricks, so start from a pristine structure.
          fractureDebris?.clear();
          applyBrickChanges(bricks.restore([]));
        }
        if (status === "offline" || status === "error") {
          if (pendingPackRequest) {
            pendingPackRequest = undefined;
            medicalKitNotice("PACK REQUEST INTERRUPTED", "SERVER CONNECTION LOST");
          }
          sentryClient.clear();
          activeMedicalKitFeedback = undefined;
          // The mirrored server brick state simply becomes the local offline state.
          serverTargets.clear();
          serverBoxes.clear();
          for (const id of [...serverProjectiles.keys()]) removeServerProjectile(id);
          for (const projectile of serverExplosives.values()) {
            scene.remove(projectile.mesh);
            const blockerIndex = shotBlockers.indexOf(projectile.mesh);
            if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
          }
          serverExplosives.clear();
          ammoCrateVisuals.clear();
          clearMedicalKitVisuals();
        }
        console.info(`[online] ${status}${detail ? `: ${detail}` : ""}`);
      },
      onRound: checkpoint ? (round) => sessionMenu.updateRound(round) : undefined,
      onSparringNotice: (message) => sessionMenu.showNotice(message),
      onRepairStatus: (status) => {
        if (!status) {
          stopRepair();
          return;
        }
        if (heldRepair && status && sameRepairTarget(heldRepair, status.target)) confirmedRepair = status;
      },
      onBinocularSpot: ({ position }) => {
        spotMarker.position.set(position.x, position.y + EYE_HEIGHT, position.z);
        spotMarker.visible = true;
        spotExpiresAt = performance.now() + BINOCULARS.spotSeconds * 1000;
      },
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
      onDeployableDepleted: (point) => showExplosion(point, true),
      onDamageBearing: (bearing) => damageIndicator.show(bearing, performance.now()),
      onSparringDebug: import.meta.env.DEV ? (message) => sessionMenu.showDebug(message) : undefined,
      onCheckpointReset: () => {
        artilleryView.exit();
        artilleryShells.clear();
        artilleryPhysics?.clear();
        fieldToolPreview = undefined;
        hasEnteredRange = false;
        recentFractureImpacts.length = 0;
        fractureDebris?.clear();
        applyBrickChanges(bricks.restore([]), undefined, false);
        weaponSystem.reset();
        sessionMenu.showNotice("New round ready. Deploy to start.");
      },
      onRemoteJoin: (id, pose, actor) => {
        if (playMode === PRACTICE_ROOM && actor?.bot) sessionMenu.addBot(id, actor.team);
        remotePlayerPositions.set(id, { x: pose.x, y: pose.y, z: pose.z });
        remotePlayers?.add(id, pose, performance.now() / 1000, actor?.team);
      },
      onRemotePose: (id, pose) => {
        remotePlayerPositions.set(id, { x: pose.x, y: pose.y, z: pose.z });
        remotePlayers?.pushPose(id, pose, performance.now() / 1000);
      },
      onRemoteLeave: (id) => {
        if (playMode === PRACTICE_ROOM) sessionMenu.removeBot(id);
        remotePlayerPositions.delete(id);
        downedRemotePlayers.delete(id);
        remotePlayers?.remove(id);
      },
      onRemoteAlive: (id, alive) => remotePlayers?.setAlive(id, alive),
      onRemoteDowned: (id, downed) => {
        if (downed) downedRemotePlayers.add(id);
        else downedRemotePlayers.delete(id);
        remotePlayers?.setDowned(id, downed);
      },
      onWeaponEffect: (effect) => {
        remotePlayers?.flashWeapon(effect.shooterId, performance.now() / 1000);
        if (effect.kind === "firearm" || effect.kind === "sentry-shell") {
          const direction = {
            x: effect.end.x - effect.origin.x,
            y: effect.end.y - effect.origin.y,
            z: effect.end.z - effect.origin.z,
          };
          sentryClient.visuals.fire(effect.shooterId, direction);
          if (effect.kind === "sentry-shell") return;
          recordShotRay(effect.origin, direction);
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
        if (target && target.weaponSlot !== snapshot.weaponSlot && snapshot.weaponSlot !== -1) {
          target.weaponSlot = snapshot.weaponSlot;
          ragdollSystem?.setHeldWeapon(target.id, snapshot.weaponSlot);
        }
        if (target && previous && snapshot.health < previous.health) reactToServerTargetHit(target);
      },
      onProjectile: (id, position) => {
        let projectile = serverProjectiles.get(id);
        if (!projectile) {
          const mesh = new THREE.Mesh(
            projectileGeometry,
            position.kind === "impactGrenade" ? projectileMaterials.impactGrenade : projectileMaterials.bullet,
          );
          mesh.scale.setScalar(position.kind === "impactGrenade" ? 0.16 : 0.045);
          mesh.position.set(position.x, position.y, position.z);
          scene.add(mesh);
          projectile = { mesh, goal: new THREE.Vector3() };
          serverProjectiles.set(id, projectile);
        }
        projectile.goal.set(position.x, position.y, position.z);
      },
      onProjectileRemove: (id) => removeServerProjectile(id),
      onStickyAmmo: (ammo) => {
        const sticky = weaponSystem.getAll()[STICKY_BOMB_INDEX];
        if (sticky) { sticky.ammo = ammo; sticky.reloadTimer = 0; updateHud(); }
      },
      onMedicalKit: (snapshot) => updateMedicalKitVisual(snapshot),
      onMedicalKitRemove: (id) => removeMedicalKitVisual(id),
      onMedicalKitDepleted: (position) => showExplosion(position, true),
      onMedicalKitFeedback: (feedback) => renderMedicalKitFeedback(feedback),
      onAmmoCrate: (snapshot) => {
        ammoCrateVisuals.update(snapshot, true);
        confirmPackPickup(snapshot);
      },
      onAmmoCrateRemove: (id) => ammoCrateVisuals.remove(id),
      onAmmoCrateDepleted: (position) => showExplosion(position, true),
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
      onLocalClassLoadout: receiveActiveClassLoadout,
      onClassLoadoutConfirmed: receiveActiveClassLoadout,
      onClassLoadoutQueued: () => setToast("LOADOUT QUEUED FOR NEXT RESPAWN"),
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
      onExplosive: (id, position) => {
        let projectile = serverExplosives.get(id);
        const localId = network?.localId;
        const wasHeld = localId !== undefined && projectile?.holder === localId;
        if (!projectile) {
          const mesh = isAdhesiveBomb(position.kind) ? createBombModel(position.kind)
            : new THREE.Mesh(projectileGeometry, projectileMaterials[position.kind]);
          mesh.scale.setScalar(isAdhesiveBomb(position.kind) ? 1 : position.kind === "grenade" ? 0.2 : 0.16);
          mesh.position.set(position.x, position.y, position.z);
          mesh.quaternion.set(position.qx, position.qy, position.qz, position.qw);
          scene.add(mesh);
          if (isAdhesiveBomb(position.kind)) shotBlockers.push(mesh);
          projectile = { mesh, goal: new THREE.Vector3(), goalRotation: new THREE.Quaternion(), kind: position.kind, holder: position.holder, ownerId: position.ownerId,
            lifecycle: position.lifecycle, placementMode: position.placementMode, armed: position.armed };
          serverExplosives.set(id, projectile);
        }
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
          scene.remove(projectile.mesh);
          const blockerIndex = shotBlockers.indexOf(projectile.mesh);
          if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
        }
        serverExplosives.delete(id);
        if (wasHeld) syncWeaponPresentation();
      },
      onExplosion: (position) => {
        showExplosion(position);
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
        recentFractureImpacts.push({ origin: { x: impact.x, y: impact.y, z: impact.z }, strength: impact.strength, at: performance.now() });
        if (recentFractureImpacts.length > 8) recentFractureImpacts.shift();
      },
      onBricks: (updates) => {
        // Late-join state arrives without a fracture impact, so it hides bricks without spawning pieces.
        const now = performance.now();
        const impact = [...recentFractureImpacts].reverse().find((candidate) => now - candidate.at < FRACTURE_IMPACT_WINDOW_MS);
        applyBrickChanges(bricks.assign(updates), impact, impact !== undefined);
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
        if (state.downed) beginLocalDownedPresentation();
        else if (!state.alive) ragdollSystem?.kill(LOCAL_RAGDOLL_ID);
        if (!state.downed && (state.health > 0 || !state.alive)) {
          earlyRespawnRequested = false;
          downedScreen.hidden = true;
          if (document.activeElement === respawnButton) respawnButton.blur();
          if (localDownedScreenActive) {
            localDownedScreenActive = false;
            if (state.alive) gameMenu.resumeGameplay(pointerLocked);
          }
        }
        const lost = playerHealth.health - state.health;
        if (lost > 0) damagePlayer(lost, true);
        else if (!state.downed && state.health > playerHealth.health) {
          playerHealth.revive(state.health);
          if (playerView.mode === "first-person") ragdollSystem?.remove(LOCAL_RAGDOLL_ID);
          physicsPlayer?.setEnabled(true);
          respawnStatus.hidden = true;
          updateHud();
        }
      },
      onRespawned: (respawned) => {
        if (respawned.id === network?.localId) {
          earlyRespawnRequested = false;
          downedScreen.hidden = true;
          localDownedScreenActive = false;
          playerHealth.respawn();
          respawnStatus.hidden = true;
          respawnPlayer(respawned);
          resumeAfterRespawn();
        } else {
          remotePlayers?.snap(
            respawned.id,
            { ...respawned, yaw: 0, pitch: 0 },
            performance.now() / 1000,
          );
        }
      },
      onDowned: (message) => {
        if (message.victim === network?.localId) {
          beginLocalDownedPresentation();
          earlyRespawnRequested = false;
          localDownedScreenActive = true;
          setToast("DOWNED", 2, `BLEED-OUT ${message.bleedoutSeconds}s`);
        } else {
          downedRemotePlayers.add(message.victim);
          remotePlayers?.setDowned(message.victim, true);
        }
      },
      onRevived: (message) => {
        downedRemotePlayers.delete(message.victim);
        remotePlayers?.setDowned(message.victim, false);
        if (message.victim === network?.localId) {
          if (playerView.mode === "first-person") ragdollSystem?.remove(LOCAL_RAGDOLL_ID);
          setToast("REVIVED — 80 HP", 2);
        }
      },
      onReviveStatus: (message) => {
        if (message.active) {
          reviveActive = true;
          reviveNoticeUntil = 0;
          renderReviveFeedback(
            "REVIVING",
            `STAY NEARBY · ${message.progressSeconds.toFixed(1)} / ${message.durationSeconds.toFixed(1)}S`,
            message.progressSeconds / message.durationSeconds,
          );
          return;
        }
        reviveActive = false;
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
          // Targets keep one persistent body; the trigger only makes it limp and pushes it.
          ragdollSystem.kill(snapshot.id, replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined);
          return;
        }
        if (!local && remotePlayers?.has(snapshot.id)) {
          remotePlayers.ensureRig(snapshot.id);
          ragdollSystem.kill(snapshot.id, replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined);
          return;
        }
        if (local && ragdollSystem.has(LOCAL_RAGDOLL_ID)) {
          ragdollSystem.kill(LOCAL_RAGDOLL_ID, replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined);
          return;
        }
        ragdollSystem.spawn(local ? LOCAL_RAGDOLL_ID : snapshot.id, snapshot.kind, {
          position: { x: snapshot.x, y: snapshot.y, z: snapshot.z },
          yaw: snapshot.yaw,
          velocity: local ? localPlayerVelocity() : replay ? { x: snapshot.vx, y: snapshot.vy, z: snapshot.vz } : undefined,
          impulse: replay ? { x: snapshot.ix, y: snapshot.iy, z: snapshot.iz } : undefined,
          remaining: snapshot.remaining,
        }, snapshot.weaponSlot);
      },
      onRagdollRemove: (id) => {
        if (targets.some((target) => target.id === id)) return;
        if (remotePlayers?.has(id)) remotePlayers.removeRagdoll(id);
        else ragdollSystem?.remove(id === network?.localId ? LOCAL_RAGDOLL_ID : id);
      },
    }, new NetSimulator(netConditions), playMode)
  : undefined;
sessionMenu = new PlaySessionMenu(getElement, network, playMode, developerModeEnabled);
let physicsSandbox: PhysicsSandbox | undefined;
let physicsPlayer: PhysicsPlayerPort | undefined;
let physicsGrab: PhysicsGrabPort | undefined;
let physicsCombat: PhysicsCombat | undefined;
let medicalKits: MedicalKitPhysics | undefined;
let ammoCrates: AmmoCratePhysics | undefined;
// Offline barrel health; online the server owns it and replicates detonation through box state.
const explosiveBarrels = new ExplosiveBarrels(sessionBoxes);
let fractureDebris: (FractureDebrisPort & Pick<FractureDebris, "values" | "afterStep" | "registerBricks" | "clearBricks" | "unregisterBricks" | "spawnDestroyed" | "spawnIsland">) | undefined;
let ragdollSystem: RagdollSystem | undefined;
let brickRenderer: BrickRenderer | undefined;
let pieceRenderer: FracturePieceRenderer | undefined;
const LOCAL_RAGDOLL_ID = "local-player";
let localRigWeapon: RagdollWeaponSlot | undefined;
// Set while applying a blast so the local death ragdoll inherits its impulse.
let pendingDeathImpulse: { x: number; y: number; z: number } | undefined;
const physicsMeshes: THREE.Mesh[] = [];
playButton.disabled = true;
physicsStatus.hidden = false;
physicsStatus.textContent = "LOADING PHYSICS SANDBOX...";
const hitMarker = getElement<HTMLElement>("#hit-marker");
const weaponName = getElement<HTMLElement>("#weapon-name");
const weaponType = getElement<HTMLElement>("#weapon-type");
const ammoCurrent = getElement<HTMLElement>("#ammo-current");
const ammoReserve = getElement<HTMLElement>("#ammo-reserve");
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
const respawnStatus = getElement<HTMLElement>("#respawn-status");
const downedScreen = getElement<HTMLElement>("#downed-screen");
const downedBleedout = getElement<HTMLElement>("#downed-bleedout");
const respawnButton = getElement<HTMLButtonElement>("#respawn-button");
const respawnHint = getElement<HTMLElement>("#respawn-hint");
const reviveFeedback = getElement<HTMLElement>("#revive-feedback");
const reviveFeedbackTitle = getElement<HTMLElement>("#revive-feedback-title");
const reviveFeedbackDetail = getElement<HTMLElement>("#revive-feedback-detail");
const reviveProgress = getElement<HTMLElement>("#revive-progress");
const reviveProgressBar = getElement<HTMLElement>("#revive-progress-bar");
const toast = getElement<HTMLElement>("#toast");

function requestEarlyRespawn() {
  const localState = network?.status === "online" ? network.localState : undefined;
  if (
    earlyRespawnRequested ||
    !localState?.downed ||
    (localState.bleedoutRemaining ?? 15) > 12
  ) return;
  earlyRespawnRequested = true;
  respawnButton.disabled = true;
  respawnButton.textContent = "RESPAWNING...";
  respawnHint.textContent = "REQUEST SENT — WAITING FOR SERVER";
  network?.requestEarlyRespawn();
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
const developerTabButton = getElement<HTMLButtonElement>("#developer-tab");
const classPanel = getElement<HTMLElement & { hidden: boolean }>("#class-panel");
const playButtonLabel = getElement<HTMLElement>("#play-button-label");
const mouseSensitivity = getElement<HTMLInputElement>(
  "#mouse-sensitivity",
);
const mouseSensitivityOutput =
  getElement<HTMLOutputElement>("#mouse-sensitivity-output");
const botDifficultyInput = getElement<HTMLInputElement>("#bot-difficulty");
const botDifficultyOutput = getElement<HTMLOutputElement>("#bot-difficulty-output");
const playerViewSelect = getElement<HTMLSelectElement>("#player-view");
const devModeButton = getElement<HTMLButtonElement>("#dev-mode-button");
const devDiagnostics = getElement<
  HTMLElement & { hidden: boolean }
>("#dev-diagnostics");
const devPerformance = getElement<HTMLElement>("#dev-performance");
const devPhysics = getElement<HTMLElement>("#dev-physics");
const resetSceneButton =
  getElement<HTMLButtonElement>("#reset-scene-button");
const invincibleInput =
  getElement<HTMLInputElement>("#dev-invincible");
const devEnemiesInput = getElement<HTMLInputElement>("#dev-enemies");
devEnemiesInput.checked = true;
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
const assetSearchInput = getElement<HTMLInputElement>("#asset-search");
const assetCategorySelect = getElement<HTMLSelectElement>("#asset-category");
const assetCatalogElement = getElement<HTMLElement>("#asset-catalog");
const assetDescription = getElement<HTMLElement>("#asset-description");
const assetStatus = getElement<HTMLElement>("#asset-status");
let lastDeveloperBlockReason: string | undefined;
const placementMap = getElement<HTMLElement>("#placement-map");
const placementMapImage = getElement<HTMLCanvasElement>("#placement-map-image");
const placementMarkers = getElement<HTMLElement>("#placement-markers");
const placementCoordinates = getElement<HTMLOutputElement>("#placement-coordinates");
const placementConfirm = getElement<HTMLButtonElement>("#placement-confirm");
const placementReset = getElement<HTMLButtonElement>("#placement-reset");
const tuningPresetName = getElement<HTMLInputElement>("#tuning-preset-name");
const tuningSaveButton = getElement<HTMLButtonElement>("#tuning-save");
const tuningLoadButton = getElement<HTMLButtonElement>("#tuning-load");
const tuningResetButton = getElement<HTMLButtonElement>("#tuning-reset");
const tuningPromoteButton = getElement<HTMLButtonElement>("#tuning-promote");
const tuningStatus = getElement<HTMLElement>("#tuning-status");
const selectedDeveloperAssets = new Set<string>();
const pendingAssetPlacements: { asset: DeveloperAsset; x: number; z: number }[] = [];
let developerAssetCounter = 0;
const MAX_DEVELOPER_RAGDOLLS = 8;
const MAX_DEVELOPER_HOUSES = 4;
const developerTargetIds = new Set<string>();
const developerStaticMeshes: THREE.Mesh[] = [];
const developerStaticColliders: ReturnType<PhysicsSandbox["addStaticBoxCollider"]>[] = [];
const developerPlacedAssets = new Map<string, PlacedDeveloperAsset>();
let draggingAssetId: string | undefined;
let draggingPointerId: number | undefined;
let draggedMarker = false;
const developerTabs = [
  { button: getElement<HTMLButtonElement>("#dev-overview-tab"), panel: getElement<HTMLElement>("#dev-overview-panel"), id: "overview" },
  { button: getElement<HTMLButtonElement>("#dev-weapons-tab"), panel: getElement<HTMLElement>("#dev-weapons-panel"), id: "weapons" },
  { button: getElement<HTMLButtonElement>("#dev-map-tab"), panel: getElement<HTMLElement>("#dev-map-panel"), id: "map" },
  { button: getElement<HTMLButtonElement>("#dev-animation-tab"), panel: getElement<HTMLElement>("#dev-animation-panel"), id: "animations" },
] as const;
const animationPanel = getElement<HTMLElement>("#dev-animation-panel");
const animationHost = getElement<HTMLElement>("#animation-gallery");
const animationStatus = getElement<HTMLElement>("#animation-status");
let animationGallery: import("./presentation/animationGallery").AnimationGallery | undefined;
let animationGalleryLoading = false;
let animationGalleryFailed = false;

function galleryVisible(): boolean {
  return import.meta.env.DEV && developerModeEnabled() && !animationPanel.hidden &&
    !getElement<HTMLElement>("#dev-diagnostics").hidden && game.classList.contains("menu-open");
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
let devInvincible = import.meta.env.DEV;
invincibleInput.checked = devInvincible;
if (devInvincible) {
  devModeStatus.textContent = "DEV BUILD — INVINCIBLE BY DEFAULT (OFFLINE ONLY)";
}
const gameMenu = new GameMenu(
  {
    settingsPanel,
    settingsButton,
    classTabButton,
    developerTabButton,
    classPanel,
    game,
    playButton,
    playButtonLabel,
    resetSceneButton,
    sensitivityInput: mouseSensitivity,
    sensitivityOutput: mouseSensitivityOutput,
    botDifficultyInput,
    botDifficultyOutput,
    playerViewSelect,
    devModeButton,
    devDiagnostics,
    devPerformance,
    devPhysics,
    invincibleInput,
    devEnemiesInput,
    weaponSelect,
    weaponDamageInput,
    weaponFireRateInput,
    weaponReloadInput,
    weaponApplyButton,
    devModeStatus,
  },
  (value) => {
    TUNING.player.mouseSensitivity = value;
    persistTuningPreset();
  },
  () => window.location.reload(),
  (enabled) => {
    devInvincible = enabled;
    devModeStatus.textContent = network?.status === "online" || network?.status === "connecting"
      ? "INVINCIBILITY IGNORED ONLINE"
      : enabled
        ? "INVINCIBLE ENABLED"
        : "OFFLINE TUNING ONLY";
  },
  (tune) => {
    if (network?.status === "online" || network?.status === "connecting") {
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
      persistTuningPreset();
      updateHud();
      setToast("WEAPON TUNING APPLIED");
    }
  },
  (percent) => {
    botDifficultyPercent = percent;
    network?.sendBotDifficulty(percent);
    persistTuningPreset();
  },
  (enabled) => setDevEnemiesEnabled(enabled),
  (mode) => {
    playerView.setMode(mode);
    canvas.setAttribute("aria-label", mode === "third-person" ? "Third-person shooter game" : "First-person shooter game");
    updatePlayerCamera(0);
    updateLocalPlayerRig(0);
    weaponHolder.visible = mode === "first-person" && !isHoldingObject();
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
const playerView = new PlayerView(camera);
const repairFeedback = new RepairFeedback(scene, getElement<HTMLElement>);
const fieldToolVisuals = new FieldToolVisuals(scene);
const localFieldTools = new FieldTools();
const artilleryView = new ArtilleryView();
const artilleryShells = new ArtilleryShells();
let artilleryPhysics: ArtilleryPhysics | undefined;
let artilleryRequestId = 0;
let artilleryAimAt = 0;
let artilleryPrediction: THREE.Vector3 | undefined;
let remoteFieldTools: ReadonlyMap<string, FieldToolView> = new Map();
let fieldToolPreview: "artillery" | undefined;
const spotMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshBasicMaterial({ color: 0xffb74b }));
spotMarker.visible = false;
scene.add(spotMarker);
let spotExpiresAt = 0;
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
  def: TargetDef;
  root: THREE.Group;
  bodyColor: THREE.ColorRepresentation;
  health: number;
  respawnTimer: number;
  fireCooldown: number;
  weaponSlot: RagdollWeaponSlot;
};
type DeveloperHouse = {
  id: string;
  x: number;
  z: number;
  bricks: Brick[];
  debrisBricks: readonly Brick[];
  integrity: BrickIntegrity;
  renderer: BrickRenderer;
  colliders: ReturnType<PhysicsSandbox["addStaticBoxCollider"]>[];
};
type PlacedDeveloperAsset = {
  id: string;
  asset: DeveloperAsset;
  x: number;
  z: number;
  moveTo: (x: number, z: number) => void;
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
  "material-barrel-wood": 0x8a5a34,
  "material-barrel-explosive": 0xc0392b,
} as const;
type WorldMaterialId = keyof typeof WORLD_MATERIALS;
const worldInspector = new WorldInspector();
const allColliders: BoxCollider[] = [];
const shotBlockers: THREE.Object3D[] = [];
const packActorId = () => network?.status === "online" ? network.localId : LOCAL_RAGDOLL_ID;
const medicalKitVisuals = new SupplyPackVisuals(scene, shotBlockers, "medical", packActorId, () => syncWeaponPresentation());
const ammoCrateVisuals = new SupplyPackVisuals(scene, shotBlockers, "ammo", packActorId, () => syncWeaponPresentation());
const sentryClient = new SentryClient(playerInteractionCamera, scene, {
  actorId: () => packActorId() ?? LOCAL_RAGDOLL_ID,
  status: () => network?.status ?? "offline",
  variant: () => soldierClassSelection.activeToolOptionIds.map(sentryVariantForTool)
    .find((variant) => variant !== undefined),
  holdingOther: () => isHoldingObject() && !sentryClient.held() && !sentryClient.previewActive,
  yaw: () => player.yaw,
  notice: medicalKitNotice,
  send: (request) => network?.sendSentryAction(request),
}, shotBlockers);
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
  stickyBomb: new THREE.MeshBasicMaterial({ color: 0xbc823e }),
  enemyBullet: targetProjectileMaterial,
  enemyImpactGrenade: new THREE.MeshBasicMaterial({ color: 0xff722c }),
};
const explosions: {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  timer: number;
  small: boolean;
}[] = [];

const player = {
  position: new THREE.Vector3(sessionSpawn.x, sessionSpawn.y, sessionSpawn.z),
  velocity: new THREE.Vector3(),
  verticalVelocity: 0,
  yaw: checkpoint ? Math.PI : 0,
  pitch: -0.025,
  grounded: true,
  isCrouching: false,
  spawnPoint: new THREE.Vector3(sessionSpawn.x, sessionSpawn.y, sessionSpawn.z),
};

let browserInput: BrowserInputAdapter;
const playerHealth = new PlayerHealth(100, 2.5);
const weaponSystem = new WeaponSystem([...TUNING.weapons, GRENADE_LAUNCHER, STICKY_BOMB]);

let pointerLocked = false;
let hasEnteredRange = false;
let aimHeld = false;
let fireHeld = false;
let stickyBombMode: "bomb" | "detonator" = "bomb";
let breachReturnWeapon = 0;
let flashWeaponIndex = 0;
let recoil = 0;
let flashTimer = 0;
let hitMarkerTimer = 0;
let targetMotionTime = 0;
let playerDamageFlashTimer = 0;
let grenadeCooldown = 0;
let lastWheelWeaponSwitch = -Infinity;
let botDifficultyPercent = 10;

function browserStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

function currentTuningPreset(): TuningPreset {
  const weapons = weaponSystem.getAll();
  return normalizeTuningPreset({
    version: 1,
    name: tuningPresetName.value,
    mouseSensitivity: TUNING.player.mouseSensitivity,
    botDifficulty: botDifficultyPercent,
    weapons: {
      "0": { damage: weapons[0].damage, fireRate: weapons[0].fireRate, reloadTime: weapons[0].reloadTime },
      "1": { damage: weapons[1].damage, fireRate: weapons[1].fireRate, reloadTime: weapons[1].reloadTime },
    },
  });
}

function persistTuningPreset(): boolean {
  const storage = browserStorage();
  return storage ? saveTuningPreset(storage, currentTuningPreset()) : false;
}

function applyTuningPreset(value: unknown): void {
  const preset = normalizeTuningPreset(value);
  tuningPresetName.value = preset.name;
  TUNING.player.mouseSensitivity = preset.mouseSensitivity;
  mouseSensitivity.value = String(preset.mouseSensitivity);
  mouseSensitivityOutput.value = (preset.mouseSensitivity * 1000).toFixed(1);
  botDifficultyPercent = preset.botDifficulty;
  botDifficultyInput.value = String(preset.botDifficulty);
  botDifficultyOutput.value = String(preset.botDifficulty) + "%";
  for (const index of [0, 1] as const) {
    weaponSystem.configure(index, preset.weapons[String(index) as "0" | "1"]);
  }
  updateHud();
}

const initialTuningStorage = browserStorage();
applyTuningPreset(initialTuningStorage
  ? loadTuningPreset(initialTuningStorage)
  : DEFAULT_TUNING_PRESET);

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

  for (const box of checkpoint ? CHECKPOINT_BOXES : ARENA_BOXES) {
    createBox(
      box.id,
      box.position,
      box.size,
      box.materialId as WorldMaterialId,
      { collidable: box.collidable, blocksShots: box.blocksShots },
    );
  }

  // Every structural component is a grid of breakable bricks: one static collider each, drawn instanced.
  brickColliderBase = allColliders.length;
  allColliders.push(...BRICK_COLLIDERS);
  const brickColor = (materialId: string) => WORLD_MATERIALS[materialId as WorldMaterialId] ?? 0xc3b295;
  brickRenderer = new BrickRenderer(scene, ARENA_BRICKS, brickColor, toonMaterial(0xffffff));
  shotBlockers.push(brickRenderer.mesh);
  worldInspector.register(brickRenderer.mesh, {
    objectId: "structure-bricks",
    materialId: "material-structure-wall",
    clonedMaterial: false,
  });
  pieceRenderer = new FracturePieceRenderer(
    scene,
    brickColor,
    toonMaterial(0xffffff),
    ARENA_BRICKS.length + MAX_FRACTURE_PIECES * 4 + MAX_DEVELOPER_HOUSES * 512,
    MAX_FRACTURE_PIECES * 4,
  );
  for (const { index, value } of bricks.snapshot()) brickRenderer.setBrick(index, value);

  if (!checkpoint) {
    for (const definition of TARGET_DEFS) createTarget(definition);
  } else {
    const ring = new THREE.Mesh(new THREE.RingGeometry(CHECKPOINT_POINT.radius - 0.1, CHECKPOINT_POINT.radius, 36),
      new THREE.MeshBasicMaterial({ color: 0xe6bb61, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(CHECKPOINT_POINT.x, 0.02, CHECKPOINT_POINT.z);
    scene.add(ring);
  }
}

/**
 * Applies brick transitions to collision and rendering. Bricks that break spawn local fracture
 * pieces: destroyed bricks become primitive chips, detached groups fall as compound islands.
 */
function applyBrickChanges(changes: readonly BrickChange[], impact?: FractureImpactPort, spawnPieces = true) {
  const destroyed: number[] = [];
  const detached: number[] = [];
  for (const change of changes) {
    brickRenderer?.setBrick(change.index, change.value);
    if (physicsSandbox && brickColliderBase >= 0) {
      physicsSandbox.setStaticColliderEnabled(brickColliderBase + change.index, change.value > 0);
    }
    if (change.previous <= 0 || change.value > 0) continue;
    (change.value === 0 ? destroyed : detached).push(change.index);
  }
  if (!spawnPieces || !fractureDebris) return;
  if (destroyed.length) fractureDebris.spawnDestroyed(destroyed, impact);
  for (const island of connectedGroups(detached, bricks.adjacency)) fractureDebris.spawnIsland(island, impact);
}

function damageBricksLocally(hits: { index: number; damage: number }[], impact: FractureImpactPort) {
  if (network?.status === "online" || hits.length === 0) return;
  applyBrickChanges(bricks.applyDamages(hits), impact);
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
    def,
    root,
    bodyColor: def.id === "target-back"
      ? WORLD_MATERIALS["material-target-gold"]
      : def.id === "target-practice" ? 0x8fa3b8 : WORLD_MATERIALS["material-target-red"],
    health: TARGET_RULES.health,
    respawnTimer: 0,
    fireCooldown: 0,
    weaponSlot: def.fires ? randomTargetWeapon() : 2,
  });
}

/** Builds each target's powered ragdoll body once physics is available. */
function spawnTargetRigs() {
  if (!ragdollSystem) return;
  for (const target of targets) {
    ragdollSystem.spawn(target.id, "target", {
      position: { x: target.root.position.x, y: 0, z: target.root.position.z },
      yaw: TARGET_YAW,
      powered: true,
    }, target.weaponSlot, target.bodyColor);
    registerTargetRig(target);
    if (!target.root.visible) ragdollSystem.kill(target.id);
  }
}

function registerTargetRig(target: TargetState): void {
  for (const [index, mesh] of ragdollSystem?.meshes(target.id).entries() ?? []) {
    worldInspector.register(mesh, {
      objectId: `${target.id}-${RAGDOLL_PARTS[index].name}`,
      materialId: "material-target-red",
      clonedMaterial: true,
    });
    shotBlockers.push(mesh);
  }
}

function removeTargetRig(id: string): void {
  for (const mesh of ragdollSystem?.meshes(id) ?? []) {
    worldInspector.unregister(mesh);
    const blockerIndex = shotBlockers.indexOf(mesh);
    if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
  }
  ragdollSystem?.remove(id);
}

function targetChest(target: TargetState) {
  return { x: target.root.position.x, y: 1.1, z: target.root.position.z };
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

  return { models, flashes };
}

const { models: weaponModels, flashes } = buildWeaponModels();
const repairToolView = new RepairToolView(camera);
const classEquipmentView = new ClassEquipmentView(camera);
const stickyBombView = createBombModel("stickyBomb");
stickyBombView.scale.setScalar(0.9);
stickyBombView.position.set(0.42, -0.25, -0.78);
stickyBombView.visible = false;
weaponHolder.add(stickyBombView);
const proximityBombView = createBombModel("proximityBomb");
proximityBombView.scale.copy(stickyBombView.scale);
proximityBombView.position.copy(stickyBombView.position);
proximityBombView.visible = false;
weaponHolder.add(proximityBombView);

/** Clones the player's exact weapon model so a target carries the same silhouette and materials. */
function createTargetHeldWeapon(slot: RagdollWeaponSlot): THREE.Group {
  if (slot === -1) return new THREE.Group();
  const source = weaponModels[slot];
  const weapon = source.clone(true);
  weapon.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry = object.geometry.clone();
    if (Array.isArray(object.material)) {
      object.material = object.material.map((material) => material.clone());
    } else {
      object.material = object.material.clone();
      if (object.material instanceof THREE.MeshBasicMaterial) object.visible = false;
    }
    object.frustumCulled = false;
  });
  weapon.position.set(0, -0.04, -0.04);
  weapon.scale.multiplyScalar(0.55);
  weapon.visible = true;
  return weapon;
}

function updateHud() {
  const activeWeapon = weaponSystem.getActive();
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
  const origin = player.position;
  let nearestId: string | undefined;
  let nearestDistance = 2.5;
  for (const id of downedRemotePlayers) {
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
    renderReviveFeedback("PROXIMITY REVIVE", "STAY WITHIN 2.5 M", 0);
  } else {
    reviveFeedback.hidden = true;
  }
}

function startReload() {
  if (artilleryView.owner || heldRepair || classEquipment.tool || isHoldingObject() || !weaponSystem.startReload()) {
    return;
  }
  if (network?.status === "online" && weaponSystem.getActiveIndex() < WEAPON_CATALOGUE.length) {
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
  weaponModels.forEach((model, modelIndex) => {
    model.visible = !repairToolView.active && !classEquipment.tool && !holdingObject && modelIndex === activeIndex && (modelIndex !== STICKY_BOMB_INDEX || stickyBombMode === "detonator");
  });
  const proximity = equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds) === "proximityBomb";
  const bombVisible = !repairToolView.active && !classEquipment.tool && !holdingObject && activeIndex === STICKY_BOMB_INDEX && stickyBombMode === "bomb";
  stickyBombView.visible = bombVisible && !proximity;
  proximityBombView.visible = bombVisible && proximity;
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
  origin = playerEyePosition(),
  direction = playerAimDirection(),
  shooterIndex?: number,
  sentryShot?: SentryShot,
): boolean {
  if (!physicsCombat) throw new Error("Physics combat is not initialized");
  const projectile = physicsCombat.launch(
    kind,
    origin,
    direction,
    damage,
    shooterIndex,
    sentryShot && { id: sentryShot.id, ownerId: sentryShot.ownerId,
      sourceCollider: sentryClient.physics?.colliderHandle(sentryShot.id), range: sentryShot.range },
  );
  if (!projectile) {
    setToast("PROJECTILE LIMIT REACHED");
    return false;
  }
  const mesh = isAdhesiveBomb(kind) ? createBombModel(kind) : new THREE.Mesh(projectileGeometry, projectileMaterials[kind]);
  mesh.scale.setScalar(
    kind === "bullet" || kind === "enemyBullet" ? 0.045 :
      kind === "grenade" ? 0.18 : isAdhesiveBomb(kind) ? 1 : 0.16,
  );
  mesh.position.copy(origin);
  scene.add(mesh);
  if (isAdhesiveBomb(kind)) shotBlockers.push(mesh);
  projectileVisuals.set(projectile, { mesh, previous: origin.clone() });
  return true;
}

function showExplosion(position: { x: number; y: number; z: number }, small = false) {
  const mesh = new THREE.Mesh(
    projectileGeometry,
    new THREE.MeshBasicMaterial({
      color: small ? 0x7dff8d : 0xffad39,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  mesh.position.set(position.x, position.y, position.z);
  scene.add(mesh);
  explosions.push({ mesh, timer: 0.35, small });
}

function updateMedicalKitVisual(snapshot: MedicalKitSnapshot) {
  medicalKitVisuals.update(snapshot, true);
  confirmPackPickup(snapshot);
}

function removeMedicalKitVisual(id: string) {
  medicalKitVisuals.remove(id);
}

function clearMedicalKitVisuals() {
  medicalKitVisuals.clear();
}

function heldMedicalKit(): string | undefined {
  return medicalKitVisuals.held();
}

function findMedicalKit(): string | undefined {
  return medicalKitVisuals.pick(playerInteractionCamera())?.id;
}

function receiveAmmoSupply(message: AmmoSupplyMessage) {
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

function tickLocalAmmoResupply(delta: number) {
  const crates = ammoCrates;
  if (!crates) return;
  const actor = { id: LOCAL_RAGDOLL_ID, ...playerBody(), alive: !playerHealth.dead, downed: false };
  const visible = (position: { x: number; y: number; z: number }, crate: string) =>
    (physicsCombat?.blastStrength(playerEyePosition(), position, undefined, crates.colliderHandle(crate)) ?? 0) > 0;
  crates.stepResupply(delta, [actor], () => needsAmmunition(weaponSystem.getAll()), (_id, point, crate) => visible(point, crate),
    (_id, crate) => receiveAmmoSupply(crates.use(crate, actor, (point) => visible(point, crate),
      (available) => refillAmmunition(weaponSystem.getAll(), available), (position) => showExplosion(position, true))),
    (_id, status) => receiveAmmoSupply(status));
}

/** Local, presentation-only blast response shared by offline and server explosions. */
function pushCosmeticsFromBlast(position: { x: number; y: number; z: number }, impulseMultiplier = 1) {
  fractureDebris?.applyBlast(position, BLAST_RADIUS, 9 * impulseMultiplier);
  ragdollSystem?.applyBlast(position, BLAST_RADIUS, 6 * impulseMultiplier);
}

function blastRagdollImpulse(
  origin: { x: number; y: number; z: number },
  point: { x: number; y: number; z: number },
  strength: number,
  impulseMultiplier = 1,
) {
  const x = point.x - origin.x;
  const z = point.z - origin.z;
  const length = Math.hypot(x, z) || 1;
  const force = BLAST_RAGDOLL_IMPULSE * strength * impulseMultiplier;
  return { x: (x / length) * force, y: force * 0.6, z: (z / length) * force };
}

function handleExplosion(
  position: { x: number; y: number; z: number },
  kind: ProjectileKind,
  sourceCollider?: number,
  impulseMultiplier = 1,
) {
  if (!physicsCombat) throw new Error("Physics combat is not initialized");
  const combat = physicsCombat;
  showExplosion(position);
  // Cover checks run before anything breaks so bricks shield each other within one blast.
  const brickHits = network?.status === "online" ? [] : brickBlastHits(position, bricks, (index, point) => {
    const collider = physicsSandbox?.staticColliders[brickColliderBase + index];
    if (!collider) throw new Error(`Missing brick collider: ${index}`);
    return combat.blastStrength(position, point, undefined, collider.handle, sourceCollider) > 0;
  });
  if (network?.status !== "online") {
    for (const [owner, device] of localFieldTools.entries()) {
      const strength = combat.blastStrength(position, { ...device, y: device.y + FIELD_TOOLS[device.kind].height / 2 },
        undefined, artilleryPhysics?.collider(owner), sourceCollider);
      if (strength > 0) localFieldTools.damage(owner, Math.max(1, Math.round(100 * strength)));
    }
    for (const house of developerHouses.values()) {
      const hits = brickBlastHits(position, house.integrity, (index, point) =>
        combat.blastStrength(position, point, undefined, house.colliders[index].handle, sourceCollider) > 0,
      );
      applyDeveloperHouseDamage(house, hits, { origin: position, strength: BLAST_FRACTURE_STRENGTH * impulseMultiplier });
    }
  }
  pushCosmeticsFromBlast(position, impulseMultiplier);
  for (const target of targets) {
    if (!target.root.visible) continue;
    const point = target.root.position
      .clone()
      .add(new THREE.Vector3(0, 1.2, 0));
    const strength = combat.blastStrength(position, point, undefined, sourceCollider);
    if (strength > 0) {
      damageTarget(
        target,
        Math.max(1, Math.round(100 * strength)),
        undefined,
        blastRagdollImpulse(position, point, strength, impulseMultiplier),
      );
    }
  }
  if (!playerHealth.dead) {
    const body = playerBody();
    const strength = combat.blastStrength(position, {
      x: body.x,
      y: body.y + body.height / 2,
      z: body.z,
    }, undefined, sourceCollider);
    if (strength > 0) {
      pendingDeathImpulse = blastRagdollImpulse(position, body, strength, impulseMultiplier);
      const rawDamage = Math.max(1, Math.round(100 * strength));
      const damage = kind === "enemyImpactGrenade"
        ? scaleBotDamage(rawDamage, botDifficultyPercent)
        : rawDamage;
      if (damage > 0) damagePlayer(damage, false, damageBearing(position.x - body.x, position.z - body.z));
      pendingDeathImpulse = undefined;
    }
  }
  if (network?.status !== "online") {
    for (const sentry of sentryClient.snapshots()) {
      const strength = combat.blastStrength(position, sentry, undefined, sentryClient.physics?.colliderHandle(sentry.id), sourceCollider);
      if (strength > 0) sentryClient.physics?.damage(sentry.id, Math.max(1, Math.round(100 * strength)));
    }
  }
  damageBricksLocally(brickHits, { origin: position, strength: BLAST_FRACTURE_STRENGTH * impulseMultiplier });
}

function isHoldingObject(): boolean {
  return artilleryView.moving || physicsGrab?.heldIndex !== undefined ||
    heldServerBox() !== undefined ||
    physicsCombat?.heldStickyBomb !== undefined ||
    heldServerStickyBomb() !== undefined || heldMedicalKit() !== undefined || ammoCrateVisuals.held() !== undefined ||
    sentryClient.held() !== undefined || sentryClient.previewActive;
}

function throwHeldObject(): boolean {
  if (!isHoldingObject()) return false;
  const direction = playerAimDirection();
  if (ammoCrateVisuals.held()) {
    if (network?.status === "online") network.sendThrow(direction);
    else ammoCrates?.release(LOCAL_RAGDOLL_ID, direction);
    medicalKitNotice("AMMO CRATE THROWN", "STAY NEAR TO RESUPPLY / E PICK UP");
    return true;
  }
  if (heldMedicalKit()) {
    if (network?.status === "online") network.sendThrow(direction);
    else medicalKits?.release(LOCAL_RAGDOLL_ID, direction);
    setToast("MEDICAL KIT THROWN");
    return true;
  }
  if (network?.status === "online") {
    const stickyBombHeld = heldServerStickyBomb() !== undefined;
    if (!stickyBombHeld && heldServerBox() === undefined) return false;
    network.sendThrow(direction);
    setToast(stickyBombHeld ? "BOMB THROWN" : "BOX THROWN");
    syncWeaponPresentation();
    return true;
  }
  if (physicsCombat?.throwStickyBomb(direction)) {
    setToast("BOMB THROWN");
    syncWeaponPresentation();
    return true;
  }
  if (physicsGrab?.throw(direction)) {
    setToast("BOX THROWN");
    syncWeaponPresentation();
    return true;
  }
  return false;
}

function fireWeapon() {
  if (!pointerLocked || artilleryView.owner || heldRepair || classEquipment.tool || isHoldingObject()) return;
  const activeIndex = weaponSystem.getActiveIndex();
  const bombKind = equippedBombKind(soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds);
  if (activeIndex === STICKY_BOMB_INDEX && !bombKind) {
    setToast("BOMB KIT REQUIRED");
    setWeapon(0);
    return;
  }
  if (activeIndex === STICKY_BOMB_INDEX && bombKind === "stickyBomb" && stickyBombMode === "detonator") {
    if (network?.status === "online") network.sendStickyDetonate();
    else {
      const count = physicsCombat?.detonateStickyBombs() ?? 0;
      setToast(count > 0 ? "BREACH CHARGES DETONATED" : "NO DEPLOYED BREACH CHARGES");
    }
    return;
  }
  if (physicsCombat && !physicsCombat.canLaunch &&
      !(network?.status === "online" && activeIndex === GRENADE_LAUNCHER_INDEX)) {
    setToast("PROJECTILE LIMIT REACHED");
    return;
  }
  if (!weaponSystem.fire()) {
    const weapon = weaponSystem.getActive();
    if (
      weapon.reloadTimer === 0 &&
      weapon.ammo === 0 &&
      (weapon.reserveAmmo > 0 || weapon.refillOnReload)
    ) {
      startReload();
    } else if (weapon.ammo === 0 && weapon.reserveAmmo === 0) {
      setToast("OUT OF AMMO");
    }
    return;
  }

  const weapon = weaponSystem.getActive();
  if (activeIndex === STICKY_BOMB_INDEX && bombKind) {
    const direction = playerAimDirection();
    if (network?.status === "online") network.sendExplosive({ kind: bombKind, origin: playerEyePosition(), direction });
    else launchPhysicsProjectile(bombKind, 0);
    updateHud();
    return;
  }
  recoil = 1;
  flashes[flashWeaponIndex].visible = false;
  flashTimer = 0.055;
  flashWeaponIndex = activeIndex;
  flashes[activeIndex].visible = true;

  const isLauncher = activeIndex === GRENADE_LAUNCHER_INDEX;
  if (network?.status === "online" && isLauncher) {
    const direction = playerAimDirection();
    network.sendExplosive({ kind: "impactGrenade", origin: playerEyePosition(), direction });
    updateHud();
    return;
  }
  // Online, the server resolves hitscan damage; the local projectile only pushes boxes.
  if (network?.status === "online" && !isLauncher) {
    const aim = playerAimDirection();
    const origin = playerEyePosition();
    recordShotRay(origin, aim);
    network.sendShot({
      weapon: weaponSystem.getActiveIndex(),
      origin: { x: origin.x, y: origin.y, z: origin.z },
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
  ragdollImpulse?: { x: number; y: number; z: number },
  hitPoint: { x: number; y: number; z: number } = targetChest(target),
  silent = false,
) {
  // Online, target health belongs to the server.
  if (network?.status === "online") return;
  target.health -= damage;
  const directionLength = Math.hypot(hitDirection.x, hitDirection.y, hitDirection.z);
  const impulse = ragdollImpulse ?? (directionLength > 0.001 ? {
    x: (hitDirection.x / directionLength) * SHOT_RAGDOLL_IMPULSE,
    y: (hitDirection.y / directionLength) * SHOT_RAGDOLL_IMPULSE,
    z: (hitDirection.z / directionLength) * SHOT_RAGDOLL_IMPULSE,
  } : undefined);

  if (!silent) {
    hitMarker.classList.add("is-visible");
    hitMarkerTimer = 0.16;
    setToast(
      target.health <= 0 ? "TARGET DOWN" : "CONFIRMED HIT",
      1.3,
      `DAMAGE ${damage} — ${Math.max(0, target.health)} HP LEFT`,
    );
  }

  if (target.health <= 0) {
    ragdollSystem?.flash(target.id);
    ragdollSystem?.kill(target.id, impulse && { ...impulse, y: impulse.y + 2 });
    target.health = TARGET_RULES.health;
    target.respawnTimer = TARGET_RULES.respawnSeconds;
    target.root.visible = false;
  } else if (impulse && !ragdollImpulse) {
    // Blasts already push every rig; direct hits shove the body part that was struck.
    ragdollSystem?.hitAt(target.id, hitPoint, impulse);
  } else {
    ragdollSystem?.flash(target.id);
  }
}

function fireAtPlayer(target: TargetState) {
  const rule = targetWeaponRule(target.weaponSlot);
  if (!rule) return;
  const startPos = target.root.position.clone();
  startPos.y = TARGET_RULES.muzzleHeight;

  const direction = targetShotDirection(
    startPos,
    playerBody(),
    (Math.random() - 0.5) * TUNING.targetShots.aimSpread,
  );
  launchPhysicsProjectile(
    rule.kind === "impactGrenade" ? "enemyImpactGrenade" : "enemyBullet",
    rule.damage,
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

function damagePlayer(damage: number, fromServer = false, bearing?: number) {
  // While connected, only the server decides damage to the player.
  if (network?.status === "online" && !fromServer) return;
  if (devInvincible && network?.status !== "online") return;
  if (!playerHealth.damage(damage)) return;
  if (bearing !== undefined) damageIndicator.show(bearing, performance.now());
  playerDamageFlashTimer = 0.15;
  setToast(`DAMAGE TAKEN — ${damage} HP`);
  if (playerHealth.dead) {
    killPlayer();
  }
  updateHud();
}

function killPlayer() {
  stopClassEquipment();
  sentryClient.cancel();
  sentryClient.physics?.release(LOCAL_RAGDOLL_ID);
  browserInput.keys.clear();
  fireHeld = false;
  aimHeld = false;
  // Online, the server's ragdoll trigger spawns the body (see onRagdoll) with this velocity.
  if (network?.status !== "online") {
    if (ragdollSystem?.has(LOCAL_RAGDOLL_ID)) ragdollSystem.kill(LOCAL_RAGDOLL_ID, pendingDeathImpulse);
    else ragdollSystem?.spawn(LOCAL_RAGDOLL_ID, "player", {
      position: { x: player.position.x, y: player.position.y, z: player.position.z },
      yaw: player.yaw,
      velocity: localPlayerVelocity(),
      impulse: pendingDeathImpulse,
    });
  }

  physicsCombat?.clearEnemyProjectiles();
  physicsGrab?.drop();
  physicsCombat?.dropStickyBomb();
  medicalKits?.release(LOCAL_RAGDOLL_ID);
  ammoCrates?.release(LOCAL_RAGDOLL_ID);
  physicsPlayer?.setEnabled(false);
  setToast("PLAYER DOWN");
}

function beginLocalDownedPresentation(): void {
  if (!ragdollSystem) return;
  if (!ragdollSystem.has(LOCAL_RAGDOLL_ID)) {
    localRigWeapon = localWeaponSlot();
    ragdollSystem.spawn(LOCAL_RAGDOLL_ID, "player", {
      position: player.position, yaw: player.yaw, velocity: localPlayerVelocity(), powered: true,
    }, localRigWeapon);
  }
  ragdollSystem.setMovement(LOCAL_RAGDOLL_ID, {
    velocity: localPlayerVelocity(), yaw: player.yaw, grounded: player.grounded, downed: true,
  }, 0);
}

function respawnPlayer(
  position: { x: number; y: number; z: number } = player.spawnPoint,
) {
  damageIndicator.clear();
  if (!network) {
    localFieldTools.release(LOCAL_RAGDOLL_ID);
    localFieldTools.remove(LOCAL_RAGDOLL_ID);
    artilleryShells.removeOwned(LOCAL_RAGDOLL_ID);
    artilleryView.exit();
    artilleryPhysics?.sync(artilleryDevices());
  }
  if (network?.status !== "online") physicsCombat?.clearStickyBombs();
  if (network?.status !== "online") medicalKits?.removeOwned(LOCAL_RAGDOLL_ID);
  if (network?.status !== "online") ammoCrates?.removeOwned(LOCAL_RAGDOLL_ID);
  if (network?.status !== "online") sentryClient.physics?.removeOwned(LOCAL_RAGDOLL_ID);
  const sticky = weaponSystem.getAll()[STICKY_BOMB_INDEX];
  if (sticky) { sticky.ammo = STICKY_BOMB_CAPACITY; sticky.reserveAmmo = 0; sticky.reloadTimer = 0; }
  ragdollSystem?.remove(LOCAL_RAGDOLL_ID);
  localRigWeapon = undefined;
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

function resumeAfterRespawn(): void {
  gameMenu.resumeGameplay(pointerLocked);
  if (!pointerLocked) setToast("RESPAWNED", 3, "CLICK THE GAME TO CAPTURE THE MOUSE");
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

  const moving = !artilleryView.aiming && (forwardInput !== 0 || sideInput !== 0);
  const crouchRequested =
    artilleryView.aiming ||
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
  if (artilleryView.aiming) player.velocity.set(0, 0, 0);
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

  const bob =
    moving && player.grounded ? Math.sin(performance.now() * 0.009) * 0.018 : 0;
  if (playerView.mode === "first-person") updatePlayerCamera(delta, bob);

  recoil += (0 - recoil) * Math.min(1, delta * 13);
  weaponHolder.position.y = recoil * -0.025;
  weaponHolder.rotation.x = recoil * -0.04;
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
  const actors = rigs ? [...rigs.physics.ids()].filter(id => id !== LOCAL_RAGDOLL_ID).flatMap(id => [...rigs.meshes(id)]) : [];
  return [...shotBlockers, ...cameraSurfaces, ...actors];
}

let nextLocalRepairAt = 0;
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
    } else if (!network && now >= nextLocalRepairAt) {
      nextLocalRepairAt = now + REPAIR_TOOL.cooldownSeconds * 1000;
      if (heldRepair.kind === "sentry") {
        sentryClient.physics?.repair(heldRepair.id, REPAIR_TOOL.integrityPerUse, (owner) => owner === LOCAL_RAGDOLL_ID);
      } else {
        applyBrickChanges(repairStructuralArea(bricks, status));
      }

      status = aimedRepair();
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
  if (tool === "binoculars") return true;
  const medical = tool === "medical-kit" || tool === "medical-kit-upgraded";
  if (network?.status === "connecting") return false;
  if (network?.status === "online") {
    const owner = network.localId;
    return owner !== undefined && !(medical ? medicalKitVisuals : ammoCrateVisuals).hasOwnedPack(owner);
  }
  const packs = medical ? medicalKits : ammoCrates;
  return !!packs && !packs.snapshots().some(({ ownerId }) => ownerId === LOCAL_RAGDOLL_ID);
}

function beginClassEquipment(): boolean {
  const tool = getBuiltInSoldierToolOption(
    soldierClassSelection.activeClassId, soldierClassSelection.activeToolOptionIds);
  if (!tool) return false;
  const interactionAvailable = isHoldingObject() || !!findMedicalKit() ||
    !!ammoCrateVisuals.pick(playerInteractionCamera()) ||
    (network?.status === "online" ? !!findServerStickyBomb() : !!findLocalStickyBomb()) ||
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
  if (!tool || isHoldingObject()) return;
  if (network?.status === "connecting") {
    medicalKitNotice("EQUIPMENT UNAVAILABLE", "WAIT FOR SERVER CONNECTION");
    return;
  }
  if (classEquipment.primaryAction() === "spot") {
    if (network?.status === "online") requestPackAction("REQUESTING SPOT", () => network?.sendClassToolAction(tool));
    else medicalKitNotice("SPOTTING ONLINE ONLY", "BINOCULAR ZOOM IS AVAILABLE IN THE TRAINING RANGE");
    return;
  }
  const medical = tool === "medical-kit" || tool === "medical-kit-upgraded";
  if (network?.status === "online") {
    requestPackAction(medical ? "THROWING MEDICAL KIT" : "THROWING AMMO CRATE", () => network?.sendClassToolAction(tool));
    return;
  }
  const packs = medical ? medicalKits : ammoCrates;
  if (!packs) {
    medicalKitNotice("EQUIPMENT UNAVAILABLE", "WAIT FOR PHYSICS TO LOAD");
  } else if (!packs.deploy(LOCAL_RAGDOLL_ID, tool.endsWith("-upgraded") ? "upgraded" : "standard",
    playerEyePosition(), playerAimDirection())) {
    medicalKitNotice("KIT ALREADY DEPLOYED", "WAIT FOR IT TO FINISH OR EXPIRE");
  } else {
    stopClassEquipment();
    medicalKitNotice(medical ? "MEDICAL KIT THROWN" : "AMMO CRATE THROWN",
      medical ? `STAY WITHIN ${MEDICAL_KIT.radius} M TO HEAL` : "STAY NEAR TO RESUPPLY / E MOVE");
  }
}

function fieldToolPlacement() {
  const actor = network?.localId ?? LOCAL_RAGDOLL_ID;
  return sentryClient.physics?.findPlacement(playerEyePosition(), playerAimDirection(), player.yaw, undefined, actor);
}

function useFieldTool(): void {
  if (artilleryView.owner && artilleryView.moving) {
    artilleryAction("place");
    return;
  }
  if (network?.status === "online") {
    requestPackAction("REQUESTING ARTILLERY", () => network?.sendClassToolAction("compact-artillery"));
    return;
  }
  if (network) {
    medicalKitNotice("FIELD TOOL UNAVAILABLE", "WAIT FOR THE SERVER CONNECTION");
    return;
  }
  if (localFieldTools.get(LOCAL_RAGDOLL_ID)) {
    medicalKitNotice("DEVICE ALREADY DEPLOYED", "E DEACTIVATE AND PICK UP THE ARTILLERY");
    return;
  }
  const placement = fieldToolPlacement();
  if (!placement || placement.reason) {
    medicalKitNotice("INVALID PLACEMENT", placement?.reason?.replaceAll("-", " ").toUpperCase() ?? "WAIT FOR PHYSICS TO LOAD");
    return;
  }
  if (!localFieldTools.deploy(LOCAL_RAGDOLL_ID, "artillery", placement.point, player.yaw)) {
    medicalKitNotice("DEPLOYMENT UNAVAILABLE", "DEVICE ALREADY DEPLOYED OR DEPLOYMENT ALLOWANCE SPENT");
    return;
  }
  fieldToolPreview = undefined;
  localFieldTools.mount(LOCAL_RAGDOLL_ID, LOCAL_RAGDOLL_ID);
  artilleryView.enter(LOCAL_RAGDOLL_ID, localFieldTools.get(LOCAL_RAGDOLL_ID)!);
  artilleryPhysics?.sync(new Map(localFieldTools.entries()));
  medicalKitNotice("ARTILLERY PLACED", "MOUSE AIM / LMB LOCK TARGET AND EXIT / E EXIT / Q MOVE");
}

function artilleryDevices(): ReadonlyMap<string, FieldToolView> {
  return network ? remoteFieldTools : new Map([...localFieldTools.entries()].map(([owner, device]) =>
    [owner, { ...device, warning: localFieldTools.warning(owner) }]));
}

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
  if (!owner) return;
  const request: ArtilleryRequest = action === "aim" || action === "target"
    ? { action, owner, requestId: `artillery-${++artilleryRequestId}`, yaw: artilleryView.yaw, pitch: artilleryView.pitch }
    : { action, owner, requestId: `artillery-${++artilleryRequestId}` };
  if (network?.status === "online") network.sendArtilleryAction(request);
  else if (!network) {
    const device = localFieldTools.get(owner);
    let ok = false;
    if (action === "exit") { localFieldTools.release(LOCAL_RAGDOLL_ID); ok = true; }
    else if (action === "move") {
      ok = localFieldTools.move(owner, LOCAL_RAGDOLL_ID);
      if (ok && device) {
        localFieldTools.moveHeld(LOCAL_RAGDOLL_ID, player.position, player.yaw);
        artilleryView.enter(owner, device);
        artilleryPhysics?.sync(artilleryDevices());
        fieldToolPreview = "artillery";
        updatePlayerCamera(0);
      }
    } else if (action === "place") {
      const placement = fieldToolPlacement();
      ok = !!placement && !placement.reason && localFieldTools.reposition(owner, LOCAL_RAGDOLL_ID, placement.point, player.yaw);
      if (ok && device) {
        artilleryView.enter(owner, device);
        artilleryPhysics?.sync(artilleryDevices());
        fieldToolPreview = undefined;
      }
    } else if (device && (request.action === "aim" || request.action === "target")) {
      ok = localFieldTools.aim(owner, LOCAL_RAGDOLL_ID, request);
      if (ok && request.action === "target") {
        const target = artilleryPhysics && predictArtillery(artilleryLaunch(owner, device, request), artilleryPhysics.cast);
        ok = !!target && localFieldTools.designate(owner, target, LOCAL_RAGDOLL_ID);
      }
    }
    if (!ok) {
      medicalKitNotice("ARTILLERY ACTION REJECTED", "CHECK PLACEMENT / TARGET / REPOSITION TO RETARGET");
      return;
    }
  }
  if (action === "target") {
    artilleryView.exit();
    artilleryPrediction = undefined;
    fieldToolVisuals.showAim();
    syncWeaponPresentation();
    updatePlayerCamera(0);
    medicalKitNotice(network ? "TARGET REQUESTED" : "TARGET LOCKED",
      network ? "WAITING FOR SERVER CONFIRMATION" : "AUTOMATIC SALVO AFTER SHORT DELAY / E DEACTIVATE AND PICK UP");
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

function updatePlayerCamera(delta: number, bob = 0): void {
  const device = artilleryView.owner ? artilleryDevices().get(artilleryView.owner) : undefined;
  if (device && !artilleryView.moving) {
    artilleryView.update(camera, device, [...shotBlockers, ...cameraSurfaces]);
    return;
  }
  playerView.update(player.position, player.yaw, player.pitch,
    player.isCrouching ? TUNING.player.crouchHeight : TUNING.player.standingHeight,
    aimHeld, delta, [...shotBlockers, ...cameraSurfaces], classEquipment.aiming ? 0 : bob,
    classEquipment.aiming ? BINOCULARS.fieldOfView : undefined);
}

function updateLocalPlayerRig(delta: number): void {
  if (!ragdollSystem) return;
  if (network?.status === "online" && network.localState.downed) {
    beginLocalDownedPresentation();
    return;
  }
  if (playerHealth.dead) return;
  if (playerView.mode === "first-person" && !artilleryView.aiming) {
    ragdollSystem.remove(LOCAL_RAGDOLL_ID);
    localRigWeapon = undefined;
    return;
  }
  const slot = localWeaponSlot();
  if (!ragdollSystem.has(LOCAL_RAGDOLL_ID)) {
    ragdollSystem.spawn(LOCAL_RAGDOLL_ID, "player", { position: player.position, yaw: player.yaw, powered: true }, slot);
    localRigWeapon = slot;
  } else if (localRigWeapon !== slot) {
    ragdollSystem.setHeldWeapon(LOCAL_RAGDOLL_ID, slot);
    localRigWeapon = slot;
  }
  ragdollSystem.setRootPose(LOCAL_RAGDOLL_ID, player.position, player.yaw);
  ragdollSystem.setMovement(LOCAL_RAGDOLL_ID, {
    velocity: pointerLocked ? localPlayerVelocity() : { x: 0, y: 0, z: 0 },
    yaw: player.yaw, pitch: player.pitch, grounded: player.grounded,
    crouching: player.isCrouching, aiming: aimHeld, armed: slot !== -1,
  }, delta);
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
  for (const projectile of serverProjectiles.values()) {
    projectile.mesh.position.lerp(projectile.goal, Math.min(1, delta * 20));
  }
  for (const projectile of serverExplosives.values()) {
    projectile.mesh.position.lerp(projectile.goal, Math.min(1, delta * 20));
    projectile.mesh.quaternion.slerp(projectile.goalRotation, Math.min(1, delta * 20));
    if (isAdhesiveBomb(projectile.kind)) updateBombModel(projectile.mesh, projectile.armed, performance.now() / 1000);
  }
}

function recordShotRay(origin: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }) {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (length < 1e-6) return;
  recentShotRays.push({
    origin: { ...origin },
    direction: { x: direction.x / length, y: direction.y / length, z: direction.z / length },
    at: performance.now(),
  });
  if (recentShotRays.length > 16) recentShotRays.shift();
}

/** Online hits only report health, so find the recent shot ray that passed the target to shove it. */
function reactToServerTargetHit(target: TargetState) {
  const chest = targetChest(target);
  const now = performance.now();
  for (let i = recentShotRays.length - 1; i >= 0; i -= 1) {
    const { origin, direction, at } = recentShotRays[i];
    if (now - at > SHOT_RAY_WINDOW_MS) break;
    const along = (chest.x - origin.x) * direction.x + (chest.y - origin.y) * direction.y + (chest.z - origin.z) * direction.z;
    if (along < 0) continue;
    const point = { x: origin.x + direction.x * along, y: origin.y + direction.y * along, z: origin.z + direction.z * along };
    if (Math.hypot(point.x - chest.x, point.y - chest.y, point.z - chest.z) > 0.9) continue;
    ragdollSystem?.hitAt(target.id, point, {
      x: direction.x * SHOT_RAGDOLL_IMPULSE,
      y: direction.y * SHOT_RAGDOLL_IMPULSE,
      z: direction.z * SHOT_RAGDOLL_IMPULSE,
    });
    return;
  }
  ragdollSystem?.flash(target.id);
}

function setDevEnemiesEnabled(enabled: boolean) {
  if (!import.meta.env.DEV) return;
  if (network?.status === "online" || network?.status === "connecting") {
    devEnemiesInput.checked = true;
    devModeStatus.textContent = "ENEMY TOGGLE DISABLED ONLINE — SERVER AUTHORITY";
    setToast("ENEMY TOGGLE IS OFFLINE-ONLY");
    return;
  }
  for (const [index, target] of targets.entries()) {
    if (!target.def.fires) continue;
    target.respawnTimer = 0;
    target.root.visible = enabled;
    target.health = TARGET_RULES.health;
    target.fireCooldown = 0.5;
    for (const mesh of ragdollSystem?.meshes(target.id) ?? []) mesh.visible = enabled;
    if (enabled) reviveTarget(target);
    else ragdollSystem?.kill(target.id);
    physicsCombat?.updateTarget(index, target.root.position, enabled);
  }
  devModeStatus.textContent = enabled ? "ENEMIES ENABLED (OFFLINE)" : "ENEMIES DISABLED (OFFLINE)";
}

function reviveTarget(target: TargetState) {
  ragdollSystem?.revive(target.id, { x: target.root.position.x, y: 0, z: target.root.position.z }, TARGET_YAW);
}

function targetAimPitch(target: TargetState): number {
  const chest = targetChest(target);
  const eye = playerEyePosition();
  return Math.atan2(eye.y - chest.y, Math.hypot(eye.x - chest.x, eye.z - chest.z));
}

function targetAimYaw(target: TargetState): number {
  const eye = playerEyePosition();
  return target.def.fires
    ? Math.atan2(eye.x - target.root.position.x, target.root.position.z - eye.z)
    : TARGET_YAW;
}

function updateTargets(delta: number) {
  if (network?.status === "online") {
    updateServerTargets(delta);
    return;
  }
  targetMotionTime += delta;
  for (const target of targets) {
    const previousX = target.root.position.x;
    const previousZ = target.root.position.z;
    const position = targetPosition(target.def, targetMotionTime);
    target.root.position.x = position.x;
    target.root.position.z = position.z;

    if (target.respawnTimer > 0) {
      target.respawnTimer -= delta;
      if (target.respawnTimer <= 0) {
        target.root.visible = true;
        reviveTarget(target);
        if (target.def.fires) target.weaponSlot = randomTargetWeapon();
        ragdollSystem?.setHeldWeapon(target.id, target.weaponSlot);
        target.fireCooldown = 0.5;
      }
    }

    if (target.root.visible) {
      const elapsed = delta;
      ragdollSystem?.setRootPose(target.id, target.root.position, targetAimYaw(target));
      ragdollSystem?.setMovement(target.id, {
        velocity: {
          x: (target.root.position.x - previousX) / elapsed,
          y: 0,
          z: (target.root.position.z - previousZ) / elapsed,
        },
        yaw: targetAimYaw(target),
        grounded: true,
        armed: target.weaponSlot !== -1,
        aiming: target.def.fires,
        pitch: targetAimPitch(target),
      }, delta);
    }

    if (
      devEnemiesInput.checked &&
      target.def.fires &&
      target.root.visible &&
      !playerHealth.dead &&
      !performanceMonitor.isBenchmarking
    ) {
      target.fireCooldown -= delta;
      if (target.fireCooldown <= 0) {
        fireAtPlayer(target);
        target.fireCooldown = targetWeaponRule(target.weaponSlot)?.fireInterval ?? 1;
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
  gameHud.updateTransientEffects(delta);

  if (playerDamageFlashTimer > 0) {
    playerDamageFlashTimer -= delta;
    const opacity = Math.max(0, playerDamageFlashTimer / 0.15);
    game.style.boxShadow = `inset 0 0 60px rgba(255, 0, 0, ${opacity * 0.4})`;
    if (playerDamageFlashTimer <= 0) {
      game.style.boxShadow = "";
    }
  }

  const serverDowned = localDownedScreenActive ||
    (network?.status === "online" && network.localState.downed);
  if (
    (pointerLocked || serverDowned) &&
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
    const localState = network?.status === "online" ? network.localState : undefined;
    const serverRespawn = localState !== undefined;
    const downedOnline = localDownedScreenActive || (localState?.downed ?? false);
    const respawned = playerHealth.update(
      delta,
      !serverRespawn && (!physicsPlayer || spawn !== undefined),
    );
    const bleedoutRemaining = Math.max(0, localState?.bleedoutRemaining ?? 15);
    const earlyRespawnReady = downedOnline && bleedoutRemaining <= 12;
    const countdownSeconds = downedOnline
      ? Math.ceil(bleedoutRemaining)
      : Math.ceil(playerHealth.respawnTimer);
    downedScreen.hidden = !downedOnline;
    if (downedOnline) {
      downedBleedout.textContent = `BLEED-OUT: ${countdownSeconds}S`;
      if (earlyRespawnRequested) {
        respawnButton.disabled = true;
        respawnButton.textContent = "RESPAWNING...";
        respawnHint.textContent = "REQUEST SENT — WAITING FOR SERVER";
      } else if (earlyRespawnReady) {
        const shouldFocus = respawnButton.disabled;
        respawnButton.disabled = false;
        respawnButton.textContent = "RESPAWN";
        respawnHint.textContent = "PRESS ENTER OR SPACE · T ALSO WORKS";
        if (shouldFocus) respawnButton.focus({ preventScroll: true });
      } else {
        respawnButton.disabled = true;
        respawnButton.textContent = `RESPAWN IN ${Math.max(1, Math.ceil(bleedoutRemaining - 12))}`;
        respawnHint.textContent = "AVAILABLE AFTER 3 SECONDS · T ALSO WORKS";
      }
    } else {
      earlyRespawnRequested = false;
    }
    if (respawned) {
      respawnPlayer(spawn ?? player.spawnPoint);
      respawnStatus.hidden = true;
      resumeAfterRespawn();
    } else {
      respawnStatus.textContent = downedOnline
        ? `DOWNED — BLEED-OUT ${countdownSeconds}S`
        : countdownSeconds > 0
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
    explosion.mesh.scale.setScalar((0.3 + progress * 2.2) * (explosion.small ? 0.25 : 1));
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
    if (activeIndex === STICKY_BOMB_INDEX && network?.status === "online") network.sendStickyReload();
    updateHud();
  }
  if (fireHeld && !isHoldingObject() && activeIndex === 0) fireWeapon();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  resizeThreeViewport(camera, renderer, width, height);
}

function requestPointerLock() {
  const downed = localDownedScreenActive ||
    (network?.status === "online" && network.localState.downed);
  if (!physicsReady || downed) return;
  if (playMode && network?.status !== "online") {
    sessionMenu.showNotice("Start the local game server, then reload to connect.");
    return;
  }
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
      if (!locked && artilleryView.aiming) exitArtillery();
      if (!locked) stopClassEquipment();
      if (!locked) stopRepair();
      if (!locked) fieldToolPreview = undefined;
      if (network?.status === "online") network.sendWeaponSelection(locked ? weaponSystem.getActiveIndex() : -1);
      if (locked) {
        if (checkpoint) network?.startCheckpoint();
        hasEnteredRange = true;
        network?.lockClassLoadout();
        game.classList.remove("menu-open");
        gameMenu.setPlayButtonMode(false, checkpoint);
      }
      const downed = localDownedScreenActive ||
        (network?.status === "online" && network.localState.downed);
      game.classList.toggle("is-playing", pointerLocked || downed);
      game.classList.toggle("is-paused", !pointerLocked && !downed);
      if (!pointerLocked) {
        sentryClient.cancel();
        fireHeld = false;
        aimHeld = false;
        browserInput.keys.clear();
        clearInspection();
        performanceMonitor.cancelBenchmark();
        if (!downed) {
          gameMenu.setPlayButtonMode(hasEnteredRange, checkpoint);
          gameMenu.openDeployMenu();
        }
      }
      updateHud();
    },
    onPointerLockError: () => setToast("MOUSE CAPTURE UNAVAILABLE"),
    onMouseMove: (movementX, movementY) => {
      if (!pointerLocked || playerHealth.dead || performanceMonitor.isBenchmarking)
        return;
      if (artilleryView.moving) {
        fieldToolVisuals.showAim();
        medicalKitNotice("ARTILLERY HELD", fieldToolPreview ? "LMB PLACE / Q OR RMB HIDE PREVIEW" : "Q OR E PLACEMENT PREVIEW / NO THROW");
      } else if (artilleryView.owner) {
        artilleryView.turn(movementX, movementY, TUNING.player.mouseSensitivity);
        return;
      }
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
      if (artilleryView.owner && !artilleryView.moving) {
        if (button === 0) artilleryAction("target");
        return;
      }
      if (artilleryView.owner && artilleryView.moving) {
        if (button === 0 && fieldToolPreview) useFieldTool();
        if (button === 2) fieldToolPreview = undefined;
        return;
      }
      if (heldRepair) return;
      if (classEquipment.tool) {
        if (button === 0) useClassEquipment();
        if (button === 2) classEquipment.aim(true);
        return;
      }
      if (button === 2 && sentryClient.previewActive) {
        sentryClient.cancel();
        syncWeaponPresentation();
        return;
      }
      if (button === 0 && sentryClient.primary()) {
        fireHeld = false;
        aimHeld = false;
        syncWeaponPresentation();
        return;
      }
      if (fieldToolPreview) {
        if (button === 0 && !isHoldingObject()) useFieldTool();
        if (button === 2) fieldToolPreview = undefined;
        return;
      }
      if (button === 0) {
        if (primaryClickAction(isHoldingObject()) === "throw-held-object") {
          fireHeld = false;
          throwHeldObject();
        } else {
          fireHeld = true;
          fireWeapon();
        }
      }
      if (button === 2) {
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
      if (button === 0) fireHeld = false;
      if (button === 2) classEquipment.aim(false);
      if (button === 2 && weaponSystem.getActiveIndex() !== STICKY_BOMB_INDEX) {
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
      cycleWeapon(deltaY);
    },
    onKeyDown: (event) => {
  if (event.code === "Escape") {
    sentryClient.cancel();
    gameMenu.setPlayButtonMode(hasEnteredRange, checkpoint);
    gameMenu.openDeployMenu();
    if (pointerLocked) document.exitPointerLock();
    return;
  }
  const locallyDowned = network?.status === "online" && network.localState.downed;
  if (locallyDowned && !event.repeat && event.code === "KeyT") {
    requestEarlyRespawn();
    return;
  }
  if (!pointerLocked) return;
  if (playerHealth.dead && !locallyDowned) return;
  if (event.code === "KeyB" && !event.repeat) {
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
  if (["Space", "ControlLeft", "ControlRight"].includes(event.code)) {
    event.preventDefault();
  }

  if (event.repeat) return;
  if (locallyDowned) return;
  if (artilleryView.owner) {
    if (artilleryView.aiming) {
      if (event.code === "KeyE") exitArtillery();
      else if (event.code === "KeyQ") artilleryAction("move");
      return;
    }
    if (event.code === "KeyE" || event.code === "KeyQ") {
      fieldToolPreview = fieldToolPreview ? undefined : "artillery";
      return;
    }
    if (event.code === "KeyG") {
      medicalKitNotice("ARTILLERY HELD", "Q OR E PLACEMENT PREVIEW / LMB PLACE / NO THROW");
      return;
    }
  }
  if ((heldRepair || classEquipment.tool) && (event.code === "KeyQ" || event.code === "KeyG")) return;
  if (event.code === "KeyG" && (fieldToolPreview || sentryClient.previewActive || sentryClient.held())) {
    medicalKitNotice("HANDS OCCUPIED", sentryClient.held() ? "PLACE THE HELD SENTRY FIRST" : "CANCEL PLACEMENT PREVIEW FIRST");
    return;
  }
  if (event.code === "KeyQ") {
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
      const current = network ? remoteFieldTools.get(network.localId ?? "") : localFieldTools.get(LOCAL_RAGDOLL_ID);
      if (current) medicalKitNotice("DEVICE ALREADY DEPLOYED", "E DEACTIVATE AND PICK UP");
      else fieldToolPreview = fieldToolPreview === kind ? undefined : kind;
      fireHeld = false;
      aimHeld = false;
      return;
    }
    medicalKitNotice("NO Q DEPLOYABLE", "HOLD E FOR BUILT-IN CLASS EQUIPMENT");
  } else if (event.code === "KeyE" && event.repeat) {
    return;
  } else if (event.code === "KeyE" && interactArtillery()) {
    return;
  } else if (event.code === "KeyE" && beginRepair()) {
    return;
  } else if (event.code === "KeyE" && (sentryClient.held() || (!isHoldingObject() && sentryClient.interact("grab")))) {
    fireHeld = false;
    aimHeld = false;
    if (sentryClient.held()) sentryClient.togglePreview();
    syncWeaponPresentation();
  } else if (event.code === "KeyE" && beginClassEquipment()) {
    return;
  } else if (event.code === "KeyI") {
    worldInspector.setHeld(true);
  } else if (event.code === "Space" && player.grounded) {
    player.verticalVelocity = TUNING.player.jumpStrength;
    player.grounded = false;
  } else if (event.code === "KeyE" && physicsGrab && network?.status === "online") {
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
  } else if (event.code === "KeyE" && physicsGrab && physicsCombat) {
    if (ammoCrateVisuals.held()) {
      ammoCrates?.release(LOCAL_RAGDOLL_ID);
      medicalKitNotice("AMMO CRATE DROPPED", "STAY NEAR TO RESUPPLY");
    } else if (heldMedicalKit()) {
      medicalKits?.release(LOCAL_RAGDOLL_ID);
      setToast("MEDICAL KIT DROPPED");
    } else if (physicsCombat.heldStickyBomb) {
      physicsCombat.dropStickyBomb();
      setToast("BOMB DROPPED");
      syncWeaponPresentation();
    } else if (physicsGrab.drop()) {
      setToast("BOX DROPPED");
      syncWeaponPresentation();
    } else {
      fireHeld = false;
      aimHeld = false;
      const medicalId = findMedicalKit();
      const ammoId = ammoCrateVisuals.pick(playerInteractionCamera())?.id;
      const sticky = findLocalStickyBomb();
      if (ammoId && ammoCrates?.grab(ammoId, LOCAL_RAGDOLL_ID, playerEyePosition(), () => true)) {
        ammoCrateVisuals.sync(ammoCrates.snapshots());
        medicalKitNotice("AMMO CRATE HELD", "E DROP / LEFT CLICK THROW");
      } else if (medicalId && medicalKits?.grab(medicalId, LOCAL_RAGDOLL_ID, playerEyePosition(), () => true)) {
        setToast("MEDICAL KIT HELD — E DROP / LEFT CLICK THROW");
      } else if (sticky) {
        if (physicsCombat.grabStickyBomb(sticky.collider.handle)) { setToast("BOMB HELD — E DROP / LEFT CLICK THROW"); syncWeaponPresentation(); }
      } else {
        const index = findPickupTarget(playerInteractionCamera(), shotBlockers, physicsMeshes, 2.8);
        if (index === undefined) {
          setToast("NO OBJECT IN REACH");
        } else {
          physicsGrab.pickup(index);
          setToast("BOX HELD — E DROP / LEFT CLICK THROW");
          syncWeaponPresentation();
        }
      }
    }
  } else if (event.code === "KeyK" && physicsSandbox) {
    if (network?.status === "online" || network?.status === "connecting") setToast("STRESS BOXES ARE OFFLINE ONLY");
    else spawnStressBatch();
  } else if (event.code === "KeyL" && physicsSandbox) {
    if (network?.status === "online" || network?.status === "connecting") setToast("STRESS BOXES ARE OFFLINE ONLY");
    else clearStressBoxes();
  } else if (event.code === "KeyG" && physicsGrab && physicsCombat) {
    const direction = playerAimDirection();
    if (grenadeCooldown > 0) {
      setToast("GRENADE RECHARGING");
    } else if (network?.status === "online") {
      network.sendExplosive({ kind: "grenade", origin: playerEyePosition(), direction });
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
      if (event.code === "KeyE") {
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
      if (event.code === "KeyI") clearInspection();
    },
    onBlur: () => {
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
gameMenu.setPlayButtonMode(false, checkpoint);
void network?.connect();
buildArena();
resize();
updateHud();

let previousTime = performance.now();
let animationSampleTime = previousTime / 1000;
function animate(now: number) {
  requestAnimationFrame(animate);
  damageIndicator.update(player.yaw, now);
  performanceMonitor.sample(now);
  gameMenu.updateDiagnostics(
    performanceReadout.textContent ?? "FPS --",
    physicsReadout.textContent ??
      "PHYSICS LOADING",
  );
  const delta = Math.max(0, Math.min((now - previousTime) / 1000, 0.05));
  previousTime = now;
  if (classEquipment.tool && (!pointerLocked || playerHealth.dead || network?.localState.downed ||
    performanceMonitor.isBenchmarking || !browserInput.keys.has("KeyE") || isHoldingObject() ||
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
  network?.update(delta, {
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
  });
  if (pointerLocked || network?.status === "online") {
    if (physicsSandbox) {
      const timestep = physicsSandbox.world.timestep;
      const networked = network?.status === "online";
      if (networked !== boxesNetworked) {
        boxesNetworked = networked;
        physicsGrab?.drop();
        physicsCombat?.dropStickyBomb();
        physicsSandbox.setNetworked(networked);
      }
      if (networked) followServerBoxes(delta);
      physicsCombat?.setPaused(performanceMonitor.isBenchmarking);
      physicsSandbox.step(
        delta,
        () => {
          physicsCombat?.prepareSentryStep(timestep);
          animationSampleTime += timestep;
          if (Math.abs(now / 1000 - animationSampleTime) > 0.25) animationSampleTime = now / 1000;
          remotePlayers?.update(animationSampleTime, timestep);
          if (!performanceMonitor.isBenchmarking) updateTargets(timestep);
          targets.forEach((target, index) => {
            physicsCombat?.updateTarget(
              index,
              target.root.position,
              target.root.visible,
            );
          });
          if (pointerLocked && !performanceMonitor.isBenchmarking && !playerHealth.dead) {
            updatePlayer(timestep);
          }
          if (!performanceMonitor.isBenchmarking) updateLocalPlayerRig(timestep);
          if (!networked && medicalKits?.heldBy(LOCAL_RAGDOLL_ID)) {
            medicalKits.moveHeld(LOCAL_RAGDOLL_ID, playerEyePosition(), playerAimDirection());
          }
          if (!networked && ammoCrates?.heldBy(LOCAL_RAGDOLL_ID)) {
            ammoCrates.moveHeld(LOCAL_RAGDOLL_ID, playerEyePosition(), playerAimDirection());
          }
          if (!networked && sentryClient.held()) {
            sentryClient.physics?.moveHeld(LOCAL_RAGDOLL_ID, playerEyePosition(), playerAimDirection());
          }
          ragdollSystem?.prepareStep(timestep);
          if (physicsGrab?.heldIndex !== undefined || physicsCombat?.heldStickyBomb) {
            const direction = playerAimDirection();
            const eye = playerEyePosition();
            const anchor = eye
              .clone()
              .addScaledVector(direction, 2);
            if (physicsCombat?.heldStickyBomb) {
              if (!physicsCombat.updateStickyBomb(anchor, eye)) setToast("BOMB OUT OF REACH");
            } else if (physicsGrab?.heldIndex !== undefined && !physicsGrab.update(anchor, eye)) {
              setToast("BOX OUT OF REACH");
            }
          }
        },
        () => {
          physicsCombat?.afterStep(timestep);
          if (!networked) {
            const local = { id: LOCAL_RAGDOLL_ID, ...playerBody(), health: playerHealth.health, alive: !playerHealth.dead, downed: false };
            medicalKits?.step(timestep, [local], (position) => showExplosion(position, true),
              (_playerId, feedback) => renderMedicalKitFeedback(feedback));
            ammoCrates?.step(timestep, () => receiveAmmoSupply({ result: "expired", remaining: 0, capacity: 0 }));
            tickLocalAmmoResupply(timestep);
            sentryClient.physics?.step(timestep, targets.map((target) => ({
              id: target.id, x: target.root.position.x, y: targetChest(target).y,
              z: target.root.position.z, alive: target.root.visible,
            })), (shot) => {
              const launched = launchPhysicsProjectile(SENTRY.variants[shot.variant].projectile, shot.damage,
                new THREE.Vector3(shot.origin.x, shot.origin.y, shot.origin.z),
                new THREE.Vector3(shot.direction.x, shot.direction.y, shot.direction.z), undefined, shot);
              if (launched) sentryClient.visuals.fire(shot.id, shot.direction);
              return launched;
            }, (point) => showExplosion(point, true));
            if (local.health > playerHealth.health) {
              playerHealth.revive(local.health);
              updateHud();
            }
            for (const index of explosiveBarrels.step(timestep)) detonateBarrel(index);
          }
          if (fractureDebris && physicsCombat) {
            fractureDebris.afterStep(physicsCombat.events, timestep);
            fractureDebris.step(timestep);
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
      if (!networked && medicalKits) {
        medicalKitVisuals.sync(medicalKits.snapshots());
      }
      if (!networked && ammoCrates) ammoCrateVisuals.sync(ammoCrates.snapshots());
      sentryClient.update(delta, pointerLocked && !playerHealth.dead && !performanceMonitor.isBenchmarking);
      updateBarrelFlames(networked);
      if (fractureDebris) pieceRenderer?.update(fractureDebris.values());
      for (const [projectile, visual] of projectileVisuals) {
        const position = projectile.body.translation();
        visual.mesh.position.set(position.x, position.y, position.z);
        const rotation = projectile.body.rotation();
        visual.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
        if (isAdhesiveBomb(projectile.kind)) updateBombModel(visual.mesh, proximityBombArmed(projectile), now / 1000);
        if (
          projectile.kind === "bullet" &&
          visual.previous.distanceToSquared(visual.mesh.position) > 0.0001
        ) {
          createTracer(visual.previous, visual.mesh.position);
        }
        visual.previous.copy(visual.mesh.position);
      }
    }
    if (pointerLocked && !playerHealth.dead) updateWeapon(delta);
  }
  ragdollSystem?.update(
    pointerLocked || network?.status === "online" ? delta : 0,
    physicsSandbox?.interpolationAlpha ?? 1,
  );
  if ((playerView.mode === "third-person" || artilleryView.owner) && !performanceMonitor.isBenchmarking) updatePlayerCamera(delta);
  if (network?.status === "online") {
    medicalKitVisuals.interpolate(delta);
    ammoCrateVisuals.interpolate(delta);
  }
  weaponHolder.visible = !artilleryView.owner && playerView.mode === "first-person" && !isHoldingObject();
  repairToolView.update(delta, playerView.mode === "first-person" && pointerLocked && !playerHealth.dead);
  classEquipmentView.update(classEquipment.tool, classEquipment.aiming,
    playerView.mode === "first-person" && pointerLocked && !playerHealth.dead);
  repairFeedback.animate(now / 1000);
  for (const mesh of ragdollSystem?.meshes(LOCAL_RAGDOLL_ID) ?? []) {
    mesh.visible = playerHealth.dead || (!performanceMonitor.isBenchmarking && (artilleryView.aiming || playerView.bodyVisible));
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
  updateAnimationGallery(delta);
  if (!network) {
    const activeDelta = pointerLocked && !performanceMonitor.isBenchmarking ? Math.min(delta, 0.1) : 0;
    if (activeDelta > 0) physicsCombat?.detonateProximityBombs((bomb) => targets.some((target) => {
      const center = target.root.position.clone().add(new THREE.Vector3(0, EYE_HEIGHT / 2, 0));
      return target.root.visible && center.distanceTo(new THREE.Vector3(bomb.x, bomb.y, bomb.z)) <= PROXIMITY_BOMB.triggerRadius &&
        (physicsCombat?.blastStrength(bomb, center) ?? 0) > 0;
    }));
    localFieldTools.moveHeld(LOCAL_RAGDOLL_ID, player.position, player.yaw);
    for (const [owner, device] of localFieldTools.entries()) {
      if (device.kind === "artillery" && !device.moving && artilleryPhysics && !artilleryPhysics.supported(owner, device)) localFieldTools.destroy(owner);
    }
    const operated = artilleryView.owner ? localFieldTools.get(artilleryView.owner) : undefined;
    if (artilleryView.owner && (playerHealth.dead || !operated ||
      player.position.distanceTo(new THREE.Vector3(operated.x, operated.y, operated.z)) > ARTILLERY.interactionReach)) exitArtillery();
    localFieldTools.step(activeDelta, (_owner, mine) => targets.some((target) => target.root.visible &&
      target.root.position.distanceTo(new THREE.Vector3(mine.x, mine.y, mine.z)) <= FIELD_TOOLS.mine.triggerRadius &&
      (physicsCombat?.blastStrength(mine, target.root.position.clone().add(new THREE.Vector3(0, 0.5, 0))) ?? 0) > 0),
    (_owner, point) => physicsCombat?.explodeAt({ ...point, y: point.y + 0.12 }),
    (shell) => artilleryShells.emit(shell), (point) => showExplosion(point, true));
    if (artilleryPhysics) artilleryShells.step(activeDelta, artilleryPhysics.cast,
      (point) => physicsCombat?.explodeAt(point));
    const devices = artilleryDevices();
    fieldToolVisuals.sync(devices);
    artilleryPhysics?.sync(devices);
    artilleryView.observe(devices, LOCAL_RAGDOLL_ID);
    fieldToolVisuals.syncShells(artilleryShells.snapshots());
  }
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
  fieldToolVisuals.showPreview(fieldToolPreview && preview ? { kind: fieldToolPreview, point: preview.point, yaw: player.yaw,
    valid: !preview.reason, heldOwner: artilleryView.moving ? artilleryView.owner : undefined } : undefined);
  if (spotMarker.visible && performance.now() >= spotExpiresAt) spotMarker.visible = false;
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
    if (snapshot.active !== mesh.visible) setBoxActive(index, snapshot.active);
    mesh.position.lerp(boxGoal.set(snapshot.x, snapshot.y, snapshot.z), follow);
    mesh.quaternion.slerp(boxGoalRotation.set(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw), follow);
    const body = physicsSandbox.bodies[index];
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

function findLocalStickyBomb(): PhysicsProjectile | undefined {
  const candidates = [...projectileVisuals.entries()].filter(([projectile]) =>
    isAdhesiveBomb(projectile.kind) && projectile !== physicsCombat?.heldStickyBomb);
  const index = findPickupTarget(playerInteractionCamera(), shotBlockers, candidates.map(([, visual]) => visual.mesh), 2.8);
  return index === undefined ? undefined : candidates[index][0];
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

/** Offline detonation: the barrel disappears and explodes with the sticky bomb's blast. */
function detonateBarrel(index: number) {
  if (!physicsSandbox || !physicsCombat) return;
  const position = { ...physicsSandbox.bodies[index].translation() };
  if (physicsGrab?.heldIndex === index) {
    physicsGrab.drop();
    syncWeaponPresentation();
  }
  physicsCombat.explodeAt(position, physicsSandbox.bodies[index]);
  setBoxActive(index, false);
}

function updateBarrelFlames(networked: boolean) {
  if (!physicsSandbox) return;
  for (let index = 0; index < physicsSandbox.boxBarrels.length; index += 1) {
    if (!physicsSandbox.boxExplosives[index]) continue;
    const flame = physicsMeshes[index].userData.flame as THREE.Mesh | undefined;
    if (!flame) continue;
    const burning = networked
      ? serverBoxes.get(physicsSandbox.boxIds[index])?.burning ?? false
      : explosiveBarrels.isBurning(index);
    flame.visible = burning;
    // Keep the flame upright while the barrel tumbles, and flicker it.
    if (burning) {
      flame.quaternion.copy(physicsMeshes[index].quaternion).invert();
      flame.scale.set(1, 0.8 + Math.random() * 0.45, 1);
    }
  }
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
    mesh.position.set(position.x, position.y, position.z);
    scene.add(mesh);
    worldInspector.register(mesh, {
      objectId: physicsSandbox.boxIds[index],
      materialId: physicsSandbox.boxMaterials[index],
      clonedMaterial: false,
    });
    shotBlockers.push(mesh);
    physicsMeshes.push(mesh);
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
  if (physicsSandbox.boxExplosives[index]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.36, 8),
      new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85 }),
    );
    flame.position.y = size / 2 + 0.18;
    flame.visible = false;
    mesh.add(flame);
    mesh.userData.flame = flame;
  }
  physicsMeshes.push(mesh);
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
  explosiveBarrels.removeFrom(first);
  const removed = physicsSandbox.removeStressBoxes();
  for (const mesh of physicsMeshes.splice(first)) {
    scene.remove(mesh);
    worldInspector.unregister(mesh);
    const blockerIndex = shotBlockers.indexOf(mesh);
    if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
    mesh.geometry.dispose();
    for (const child of mesh.children) {
      if (child instanceof THREE.LineSegments || child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => material.dispose());
      }
    }
  }
  stressBatches = 0;
  setToast("STRESS BOXES CLEARED", 1.3, `${removed} REMOVED`);
}

const ASSET_GLYPHS: Record<DeveloperAsset["kind"], string> = {
  box: "▧",
  barrel: "◉",
  "explosive-barrel": "✹",
  "explosive-box": "▣",
  ragdoll: "♟",
  house: "⌂",
  cover: "▰",
  stress: "▦",
};

function developerModeEnabled(): boolean {
  return devModeButton.getAttribute("aria-pressed") === "true";
}

function developerToolBlockReason(): string | undefined {
  if (!developerModeEnabled()) return "Enable Developer Mode to use these tools.";
  if (network?.status === "online" || network?.status === "connecting") {
    return "Spawning and gameplay tuning are disabled while connected to a server.";
  }
  if (!physicsReady) return "The range is still loading.";
  return undefined;
}

function syncDeveloperAssetAvailability(): void {
  const reason = developerToolBlockReason();
  placementConfirm.disabled = Boolean(reason) || !pendingAssetPlacements.length;
  placementReset.disabled = Boolean(reason) || (!developerPlacedAssets.size && !pendingAssetPlacements.length);
  if (reason) {
    assetStatus.textContent = reason;
    lastDeveloperBlockReason = reason;
  } else if (lastDeveloperBlockReason) {
    assetStatus.textContent = "Select one or more assets, then click the map.";
    lastDeveloperBlockReason = undefined;
  }
}

function renderDeveloperAssetCatalog(): void {
  const category = assetCategorySelect.value as AssetCategory | "all";
  const assets = searchDeveloperAssets(assetSearchInput.value, category, getDeveloperAssets());
  assetCatalogElement.replaceChildren();
  for (const asset of assets) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "asset-card";
    card.setAttribute("aria-pressed", String(selectedDeveloperAssets.has(asset.id)));
    card.setAttribute("aria-label", `${asset.name}. ${asset.description}`);
    const thumb = document.createElement("span");
    thumb.className = `asset-thumb ${asset.thumbnail}`;
    thumb.setAttribute("aria-hidden", "true");
    thumb.textContent = ASSET_GLYPHS[asset.kind];
    const name = document.createElement("strong");
    name.textContent = asset.name.toUpperCase();
    card.append(thumb, name);
    card.addEventListener("click", () => {
      if (selectedDeveloperAssets.has(asset.id)) selectedDeveloperAssets.delete(asset.id);
      else selectedDeveloperAssets.add(asset.id);
      assetDescription.textContent = selectedDeveloperAssets.size
        ? `${selectedDeveloperAssets.size} asset type${selectedDeveloperAssets.size === 1 ? "" : "s"} selected. ${asset.description}`
        : "Select one or more assets, then click the map.";
      renderDeveloperAssetCatalog();
      syncDeveloperAssetAvailability();
    });
    assetCatalogElement.append(card);
  }
  if (!assets.length) {
    const empty = document.createElement("p");
    empty.className = "asset-description";
    empty.textContent = "No assets match this search.";
    assetCatalogElement.append(empty);
  }
  if (!selectedDeveloperAssets.size) assetDescription.textContent = "Select one or more assets, then click the map.";
  syncDeveloperAssetAvailability();
}

function addDeveloperStaticProp(
  id: string,
  position: { x: number; y: number; z: number },
  size: { x: number; y: number; z: number },
  material: WorldMaterialId,
): { mesh: THREE.Mesh; collider: ReturnType<PhysicsSandbox["addStaticBoxCollider"]> } | undefined {
  if (!physicsSandbox) return undefined;
  const mesh = createBox(id, [position.x, position.y, position.z], [size.x, size.y, size.z], material, {
    collidable: false,
    blocksShots: true,
  });
  developerStaticMeshes.push(mesh);
  const collider = physicsSandbox.addStaticBoxCollider(position, size);
  developerStaticColliders.push(collider);
  return { mesh, collider };
}

function registerDeveloperPlacement(asset: DeveloperAsset, id: string, x: number, z: number, moveTo: (x: number, z: number) => void): void {
  developerPlacedAssets.set(id, { id, asset, x, z, moveTo });
  renderPlacementMarkers();
  syncDeveloperAssetAvailability();
}

function createDeveloperHouse(id: string, x: number, z: number): DeveloperHouse | undefined {
  if (!physicsSandbox || !fractureDebris || !pieceRenderer) return undefined;
  const sandbox = physicsSandbox;
  if (developerHouses.size >= MAX_DEVELOPER_HOUSES) {
    assetStatus.textContent = `House limit reached (${MAX_DEVELOPER_HOUSES}).`;
    return undefined;
  }
  const definition = createSandboxBuilding(id, x, z, 4.4, 4.8, 2.4, 4.8, 5.2, 2.5, 0.2);
  const houseBricks = fractureStructure(definition.components);
  const integrity = new BrickIntegrity(houseBricks);
  const brickColor = (materialId: string) => WORLD_MATERIALS[materialId as WorldMaterialId] ?? 0xc3b295;
  const houseRenderer = new BrickRenderer(scene, houseBricks, brickColor, toonMaterial(0xffffff));
  houseRenderer.mesh.name = `developer-house-${id}`;
  shotBlockers.push(houseRenderer.mesh);
  worldInspector.register(houseRenderer.mesh, { objectId: `developer-house-${id}`, materialId: "material-structure-wall", clonedMaterial: false });
  const colliders = houseBricks.map((brick) => sandbox.addStaticBoxCollider(
    { x: brick.position[0], y: brick.position[1], z: brick.position[2] },
    { x: brick.size[0], y: brick.size[1], z: brick.size[2] },
  ));
  const house: DeveloperHouse = {
    id, x, z, bricks: houseBricks, debrisBricks: fractureDebris.registerBricks(houseBricks), integrity, renderer: houseRenderer, colliders,
  };
  colliders.forEach((collider, brickIndex) => {
    developerHouseByCollider.set(collider.handle, { house, brickIndex });
  });
  developerHouses.set(id, house);
  return house;
}

function moveDeveloperHouse(house: DeveloperHouse, x: number, z: number): void {
  const dx = x - house.x;
  const dz = z - house.z;
  house.x = x;
  house.z = z;
  house.bricks.forEach((brick, index) => {
    const position: [number, number, number] = [brick.position[0] + dx, brick.position[1], brick.position[2] + dz];
    brick.position = position;
    house.debrisBricks[index].position = [...position];
    house.renderer.setBrickPosition(index, position, house.integrity.value(index) > 0);
    house.colliders[index].setTranslation({ x: position[0], y: position[1], z: position[2] });
  });
}

function applyDeveloperHouseDamage(house: DeveloperHouse, hits: readonly { index: number; damage: number }[], impact: FractureImpactPort): void {
  const changes = house.integrity.applyDamages(hits);
  const destroyed: number[] = [];
  const detached: number[] = [];
  for (const change of changes) {
    house.renderer.setBrick(change.index, change.value);
    physicsSandbox?.setColliderEnabled(house.colliders[change.index], change.value > 0);
    if (change.previous > 0 && change.value <= 0) (change.value === 0 ? destroyed : detached).push(change.index);
  }
  const debrisIndices = (indexes: readonly number[]) => indexes.map((index) => house.debrisBricks[index].index);
  if (destroyed.length) fractureDebris?.spawnDestroyed(debrisIndices(destroyed), impact);
  for (const group of connectedGroups(detached, house.integrity.adjacency)) {
    fractureDebris?.spawnIsland(debrisIndices(group), impact);
  }
}

function spawnDeveloperAsset(asset: DeveloperAsset, x: number, z: number): boolean {
  if (developerToolBlockReason()) {
    syncDeveloperAssetAvailability();
    return false;
  }
  developerAssetCounter += 1;
  const id = `dev-${asset.id}-${developerAssetCounter}`;
  if (asset.kind === "box" || asset.kind === "explosive-box" || asset.kind === "stress" || asset.kind === "barrel" || asset.kind === "explosive-barrel") {
    if (!physicsSandbox || !physicsCombat) return false;
    const isBarrel = asset.kind === "barrel" || asset.kind === "explosive-barrel";
    const isExplosive = asset.kind === "explosive-barrel" || asset.kind === "explosive-box";
    const barrelKind = isExplosive ? "explosive" : "wooden";
    const kind = isBarrel ? "barrel" : "box";
    const y = kind === "barrel" ? BARREL_HEIGHT / 2 + 0.05 : STRESS_BOX_SIZE / 2 + 0.1;
    if (!physicsSandbox.addStressBox({ x, y, z }, kind, barrelKind)) {
      assetStatus.textContent = `Spawn limit reached (${MAX_STRESS_BOXES} dynamic props).`;
      developerAssetCounter -= 1;
      return false;
    }
    const index = physicsSandbox.bodies.length - 1;
    if (isExplosive) explosiveBarrels.register(index);
    physicsCombat.registerBox(index);
    addPhysicsMesh(index);
    registerDeveloperPlacement(asset, id, x, z, (nextX, nextZ) => {
      if (physicsGrab?.heldIndex === index) physicsGrab.drop();
      const body = physicsSandbox!.bodies[index];
      body.setTranslation({ x: nextX, y, z: nextZ }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    });
  } else if (asset.kind === "ragdoll") {
    if (!ragdollSystem || !physicsCombat) return false;
    if (developerTargetIds.size >= MAX_DEVELOPER_RAGDOLLS) {
      developerAssetCounter -= 1;
      assetStatus.textContent = `Target dummy limit reached (${MAX_DEVELOPER_RAGDOLLS}).`;
      return false;
    }
    const practice = TARGET_DEFS.find((target) => !target.fires);
    if (!practice) {
      developerAssetCounter -= 1;
      assetStatus.textContent = "No non-firing target profile is available.";
      return false;
    }
    createTarget({ ...practice, id, x, z, motionRange: 0, motionSpeed: 0, weaponSlot: -1, fires: false });
    const target = targets[targets.length - 1];
    target.weaponSlot = -1;
    target.bodyColor = 0x8fa3b8;
    physicsCombat.addTarget(target.root.position);
    if (!ragdollSystem.spawn(id, "target", { position: { x, y: 0, z }, yaw: TARGET_YAW, powered: true }, target.weaponSlot, target.bodyColor)) {
      physicsCombat.removeTarget(targets.length - 1);
      targets.pop();
      scene.remove(target.root);
      developerAssetCounter -= 1;
      assetStatus.textContent = "Could not create the target dummy.";
      return false;
    }
    registerTargetRig(target);
    developerTargetIds.add(id);
    const targetIndex = targets.length - 1;
    registerDeveloperPlacement(asset, id, x, z, (nextX, nextZ) => {
      const state = targets[targetIndex];
      if (!state || !ragdollSystem || !physicsCombat) return;
      removeTargetRig(state.id);
      state.root.position.set(nextX, 0, nextZ);
      state.health = TARGET_RULES.health;
      state.respawnTimer = 0;
      state.root.visible = true;
      physicsCombat.updateTarget(targetIndex, state.root.position, true);
      ragdollSystem.spawn(state.id, "target", { position: { x: nextX, y: 0, z: nextZ }, yaw: TARGET_YAW, powered: true }, state.weaponSlot, state.bodyColor);
      registerTargetRig(state);
    });
  } else if (asset.kind === "cover") {
    const prop = addDeveloperStaticProp(id, { x, y: 0.7, z }, { x: 2.4, y: 1.4, z: 0.55 }, "material-cover-left");
    if (!prop) return false;
    registerDeveloperPlacement(asset, id, x, z, (nextX, nextZ) => {
      prop.mesh.position.set(nextX, 0.7, nextZ);
      prop.collider.setTranslation({ x: nextX, y: 0.7, z: nextZ });
    });
  } else {
    const house = createDeveloperHouse(id, x, z);
    if (!house) {
      developerAssetCounter -= 1;
      return false;
    }
    registerDeveloperPlacement(asset, id, x, z, (nextX, nextZ) => moveDeveloperHouse(house, nextX, nextZ));
  }
  syncDeveloperAssetAvailability();
  assetStatus.textContent = `${asset.name} spawned at X ${x.toFixed(1)} / Z ${z.toFixed(1)}.`;
  return true;
}

function renderPlacementMap(): void {
  const size = 768;
  const mapCamera = new THREE.OrthographicCamera(-19, 19, 19, -19, 0.1, 120);
  mapCamera.position.set(0, 55, 0);
  mapCamera.up.set(0, 0, -1);
  mapCamera.lookAt(0, 0, 0);
  mapCamera.updateProjectionMatrix();
  const target = new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
  });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const previousTarget = renderer.getRenderTarget();
  const previousViewport = renderer.getViewport(new THREE.Vector4());
  const previousScissor = renderer.getScissor(new THREE.Vector4());
  const previousScissorTest = renderer.getScissorTest();
  const previousClearColor = renderer.getClearColor(new THREE.Color());
  const previousClearAlpha = renderer.getClearAlpha();
  const previousAutoClear = renderer.autoClear;
  const previousWeaponVisibility = weaponHolder.visible;
  const previousFog = scene.fog;
  const previousBrickFrustumCulled = brickRenderer?.mesh.frustumCulled;
  const pixels = new Uint8Array(size * size * 4);
  try {
    weaponHolder.visible = false;
    scene.fog = null;
    if (brickRenderer) brickRenderer.mesh.frustumCulled = false;
    renderer.setRenderTarget(target);
    renderer.setViewport(0, 0, size, size);
    renderer.setScissorTest(false);
    renderer.autoClear = true;
    renderer.setClearColor(0x111d1b, 1);
    renderer.clear(true, true, true);
    renderer.render(scene, mapCamera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  } finally {
    renderer.setRenderTarget(previousTarget);
    renderer.setViewport(previousViewport);
    renderer.setScissor(previousScissor);
    renderer.setScissorTest(previousScissorTest);
    renderer.setClearColor(previousClearColor, previousClearAlpha);
    renderer.autoClear = previousAutoClear;
    weaponHolder.visible = previousWeaponVisibility;
    scene.fog = previousFog;
    if (brickRenderer && previousBrickFrustumCulled !== undefined) {
      brickRenderer.mesh.frustumCulled = previousBrickFrustumCulled;
    }
    target.dispose();
  }
  placementMapImage.width = size;
  placementMapImage.height = size;
  const context = placementMapImage.getContext("2d");
  if (!context) return;
  const image = context.createImageData(size, size);
  const rowLength = size * 4;
  for (let row = 0; row < size; row += 1) {
    const sourceStart = (size - row - 1) * rowLength;
    image.data.set(pixels.subarray(sourceStart, sourceStart + rowLength), row * rowLength);
  }
  context.putImageData(image, 0, 0);

  // The scene render is the map background. Draw the existing roof grid over it so low top-down
  // geometry remains legible at the placement panel's small display size.
  for (const brick of ARENA_BRICKS) {
    if (brick.kind !== "roof" || bricks.value(brick.index) <= 0) continue;
    const [x, , z] = brick.position;
    const width = (brick.size[0] / 38) * size;
    const height = (brick.size[2] / 38) * size;
    const left = ((x + 19) / 38) * size - width / 2;
    const top = ((z + 19) / 38) * size - height / 2;
    const damaged = bricks.value(brick.index) < brick.maxIntegrity;
    context.fillStyle = damaged ? "#75674f" : "#49584d";
    context.fillRect(left, top, width, height);
    context.strokeStyle = "#d8d0b380";
    context.lineWidth = 0.6;
    context.strokeRect(left, top, width, height);
  }
}

function clearDeveloperAssets(): void {
  if (developerToolBlockReason()) {
    syncDeveloperAssetAvailability();
    return;
  }
  clearStressBoxes();
  for (let index = targets.length - 1; index >= 0; index -= 1) {
    const target = targets[index];
    if (!developerTargetIds.has(target.id)) continue;
    removeTargetRig(target.id);
    physicsCombat?.removeTarget(index);
    scene.remove(target.root);
    targets.splice(index, 1);
    developerTargetIds.delete(target.id);
  }
  for (const house of developerHouses.values()) {
    for (const collider of house.colliders) {
      developerHouseByCollider.delete(collider.handle);
      physicsSandbox?.removeStaticBoxCollider(collider);
    }
    fractureDebris?.unregisterBricks(house.debrisBricks.map((brick) => brick.index));
    worldInspector.unregister(house.renderer.mesh);
    const blockerIndex = shotBlockers.indexOf(house.renderer.mesh);
    if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
    house.renderer.dispose();
  }
  developerHouses.clear();
  for (const collider of developerStaticColliders.splice(0)) physicsSandbox?.removeStaticBoxCollider(collider);
  for (const mesh of developerStaticMeshes.splice(0)) {
    scene.remove(mesh);
    worldInspector.unregister(mesh);
    const blockerIndex = shotBlockers.indexOf(mesh);
    if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
    mesh.geometry.dispose();
    for (const child of mesh.children) {
      if (child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => material.dispose());
      }
    }
  }
  developerPlacedAssets.clear();
  pendingAssetPlacements.length = 0;
  developerAssetCounter = 0;
  renderPlacementMarkers();
  renderPlacementMap();
  placementCoordinates.textContent = "Select assets and click the map";
  assetStatus.textContent = "Developer placements reset. The range is ready for new assets.";
  syncDeveloperAssetAvailability();
}

function renderPlacementMarkers(): void {
  placementMarkers.replaceChildren();
  for (const placement of developerPlacedAssets.values()) {
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = `asset-map-marker placed-asset-marker asset-kind-${placement.asset.kind}`;
    marker.dataset.placedId = placement.id;
    marker.textContent = ASSET_GLYPHS[placement.asset.kind];
    marker.title = `${placement.asset.name} · drag to move`;
    marker.setAttribute("aria-label", `${placement.asset.name}, placed at X ${placement.x.toFixed(1)} Z ${placement.z.toFixed(1)}. Drag to move.`);
    marker.style.left = `${((placement.x + 19) / 38) * 100}%`;
    marker.style.top = `${((placement.z + 19) / 38) * 100}%`;
    placementMarkers.append(marker);
  }
  pendingAssetPlacements.forEach((placement, index) => {
    const marker = document.createElement("span");
    marker.className = `asset-map-marker draft-asset-marker asset-kind-${placement.asset.kind}`;
    marker.textContent = ASSET_GLYPHS[placement.asset.kind];
    marker.title = `Preview ${placement.asset.name}`;
    marker.style.left = `${((placement.x + 19) / 38) * 100}%`;
    marker.style.top = `${((placement.z + 19) / 38) * 100}%`;
    marker.dataset.draftIndex = String(index);
    placementMarkers.append(marker);
  });
}

function coordinatesOnMap(clientX: number, clientY: number, margin = 0.5): { x: number; z: number } {
  const bounds = placementMap.getBoundingClientRect();
  const u = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
  const v = Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height));
  return {
    x: Math.max(-19 + margin, Math.min(19 - margin, (u - 0.5) * 38)),
    z: Math.max(-19 + margin, Math.min(19 - margin, (v - 0.5) * 38)),
  };
}

function assetPlacementMargin(asset: DeveloperAsset): number {
  return asset.kind === "house" ? 2.8 : 0.6;
}

placementMap.addEventListener("click", (event) => {
  if (draggedMarker) {
    draggedMarker = false;
    return;
  }
  const target = event.target instanceof Element ? event.target : undefined;
  if (target?.closest(".placed-asset-marker") || developerToolBlockReason()) return;
  const assets = getDeveloperAssets().filter((asset) => selectedDeveloperAssets.has(asset.id));
  if (!assets.length) {
    assetStatus.textContent = "Select one or more assets from the library first.";
    return;
  }
  if (pendingAssetPlacements.length + assets.length > 32) {
    assetStatus.textContent = "Place up to 32 assets at a time; add the current preview first.";
    return;
  }
  const point = coordinatesOnMap(event.clientX, event.clientY, 0.5);
  const columns = Math.ceil(Math.sqrt(assets.length));
  const spacing = assets.some((asset) => asset.kind === "house") ? 6 : 1.8;
  assets.forEach((asset, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const margin = assetPlacementMargin(asset);
    const x = Math.max(-19 + margin, Math.min(19 - margin, point.x + (column - (Math.min(columns, assets.length) - 1) / 2) * spacing));
    const z = Math.max(-19 + margin, Math.min(19 - margin, point.z + row * spacing));
    pendingAssetPlacements.push({ asset, x, z });
  });
  placementCoordinates.textContent = `${pendingAssetPlacements.length} asset preview${pendingAssetPlacements.length === 1 ? "" : "s"} · click again to add another group`;
  assetStatus.textContent = `Previewing ${assets.length} asset${assets.length === 1 ? "" : "s"}. Drag placed markers to move existing assets.`;
  renderPlacementMarkers();
  syncDeveloperAssetAvailability();
});
placementConfirm.addEventListener("click", () => {
  if (developerToolBlockReason() || !pendingAssetPlacements.length) return;
  const placements = pendingAssetPlacements.splice(0);
  let added = 0;
  for (const placement of placements) {
    if (spawnDeveloperAsset(placement.asset, placement.x, placement.z)) added += 1;
  }
  placementCoordinates.textContent = "Select assets and click the map";
  renderPlacementMap();
  assetStatus.textContent = `Added ${added} of ${placements.length} previewed assets. Continue placing or reset the map.`;
  renderPlacementMarkers();
  syncDeveloperAssetAvailability();
});
placementReset.addEventListener("click", clearDeveloperAssets);
placementMarkers.addEventListener("pointerdown", (event) => {
  if (!(event.target instanceof Element)) return;
  const marker = event.target.closest<HTMLButtonElement>(".placed-asset-marker[data-placed-id]");
  if (!marker) return;
  const id = marker.dataset.placedId;
  if (!id) return;
  draggingAssetId = id;
  draggingPointerId = event.pointerId;
  draggedMarker = true;
  marker.setPointerCapture(event.pointerId);
  event.preventDefault();
});
placementMap.addEventListener("pointermove", (event) => {
  if (!draggingAssetId || draggingPointerId !== event.pointerId) return;
  const placement = developerPlacedAssets.get(draggingAssetId);
  const marker = placementMarkers.querySelector<HTMLButtonElement>(`[data-placed-id="${CSS.escape(draggingAssetId)}"]`);
  if (!placement || !marker) return;
  const { x, z } = coordinatesOnMap(event.clientX, event.clientY, assetPlacementMargin(placement.asset));
  marker.style.left = `${((x + 19) / 38) * 100}%`;
  marker.style.top = `${((z + 19) / 38) * 100}%`;
  placementCoordinates.textContent = `MOVE ${placement.asset.name.toUpperCase()} · X ${x.toFixed(1)} / Z ${z.toFixed(1)}`;
});
placementMap.addEventListener("pointerup", (event) => {
  if (!draggingAssetId || draggingPointerId !== event.pointerId) return;
  const placement = developerPlacedAssets.get(draggingAssetId);
  if (placement) {
    const { x, z } = coordinatesOnMap(event.clientX, event.clientY, assetPlacementMargin(placement.asset));
    placement.moveTo(x, z);
    placement.x = x;
    placement.z = z;
    renderPlacementMap();
    assetStatus.textContent = `Moved ${placement.asset.name} to X ${x.toFixed(1)} / Z ${z.toFixed(1)}.`;
  }
  draggingAssetId = undefined;
  draggingPointerId = undefined;
  renderPlacementMarkers();
  syncDeveloperAssetAvailability();
});
placementMap.addEventListener("pointercancel", () => {
  draggingAssetId = undefined;
  draggingPointerId = undefined;
  renderPlacementMarkers();
});
assetSearchInput.addEventListener("input", renderDeveloperAssetCatalog);
assetCategorySelect.addEventListener("change", renderDeveloperAssetCatalog);
subscribeDeveloperAssets(renderDeveloperAssetCatalog);
for (const [index, tab] of developerTabs.entries()) {
  tab.button.addEventListener("click", () => {
    developerTabs.forEach((entry, entryIndex) => {
      const selected = index === entryIndex;
      entry.button.setAttribute("aria-selected", String(selected));
      entry.panel.hidden = !selected;
    });
    if (tab.id === "map") {
      renderDeveloperAssetCatalog();
      renderPlacementMap();
      renderPlacementMarkers();
    }
  });
  tab.button.addEventListener("keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
    event.preventDefault();
    const next = key === "Home" ? 0 : key === "End" ? developerTabs.length - 1
      : (index + (key === "ArrowRight" ? 1 : developerTabs.length - 1)) % developerTabs.length;
    developerTabs[next].button.focus();
    developerTabs[next].button.click();
  });
}
devModeButton.addEventListener("click", () => queueMicrotask(syncDeveloperAssetAvailability));

function namedTuningAction(action: "save" | "load" | "reset" | "promote"): void {
  const storage = browserStorage();
  if (!storage) {
    tuningStatus.textContent = "Browser storage is unavailable.";
    return;
  }
  const blocked = developerToolBlockReason();
  if (blocked) {
    tuningStatus.textContent = blocked;
    return;
  }
  if (action === "save") {
    const preset = currentTuningPreset();
    const ok = saveTuningPreset(storage, preset);
    tuningStatus.textContent = ok ? `Saved “${preset.name}” on this browser.` : "Could not save this preset.";
  } else if (action === "load") {
    const name = tuningPresetName.value.trim();
    if (!hasTuningPreset(storage, name)) {
      tuningStatus.textContent = `No saved preset named “${name || "(empty)"}”.`;
      return;
    }
    const preset = loadTuningPreset(storage, name);
    applyTuningPreset(preset);
    tuningStatus.textContent = `Loaded “${preset.name}”.`;
  } else if (action === "reset") {
    applyTuningPreset(resetTuningPreset(storage));
    tuningStatus.textContent = "Restored this browser’s promoted defaults.";
  } else {
    const preset = currentTuningPreset();
    const ok = promoteTuningPreset(storage, preset);
    if (!ok) {
      tuningStatus.textContent = "Could not promote this preset.";
      return;
    }
    const file = new Blob([JSON.stringify(preset, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    const slug = preset.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "game-tuning";
    link.href = url;
    link.download = `game02-defaults-${slug}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    tuningStatus.textContent = `“${preset.name}” is the default in this browser; exported JSON for source review.`;
  }
  syncDeveloperAssetAvailability();
}

tuningSaveButton.addEventListener("click", () => namedTuningAction("save"));
tuningLoadButton.addEventListener("click", () => namedTuningAction("load"));
tuningResetButton.addEventListener("click", () => namedTuningAction("reset"));
tuningPromoteButton.addEventListener("click", () => namedTuningAction("promote"));
renderDeveloperAssetCatalog();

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
    const { MedicalKitPhysics } = await import("./game/medicalKitPhysics");
    const { AmmoCratePhysics } = await import("./game/ammoCratePhysics");
    const { SentryPhysics } = await import("./game/sentryPhysics");
    const { ArtilleryPhysics } = await import("./game/artilleryPhysics");
    const { FractureDebris } = await import("./game/fractureDebris");
    const { RagdollSystem } = await import("./game/ragdoll");
    physicsSandbox = await createPhysicsSandbox(allColliders, sessionBoxes);
    artilleryPhysics = new ArtilleryPhysics(physicsSandbox.world, (handle) => physicsSandbox!.isColliderEnabled(handle));
    medicalKits = new MedicalKitPhysics(physicsSandbox.world);
    ammoCrates = new AmmoCratePhysics(physicsSandbox.world);
    sentryClient.physics = new SentryPhysics(physicsSandbox.world,
      (handle) => physicsSandbox!.isColliderEnabled(handle),
      (actorId, handle) => actorId === (network?.status === "online" ? network.localId : LOCAL_RAGDOLL_ID) &&
        (physicsPlayer?.isCollider(handle) ?? false));
    fractureDebris = new FractureDebris(physicsSandbox.world);
    ragdollSystem = new RagdollSystem(physicsSandbox.world, scene, createTargetHeldWeapon);
    spawnTargetRigs();
    for (const brick of ARENA_BRICKS) {
      const index = brickColliderBase + brick.index;
      const collider = physicsSandbox.staticColliders[index];
      if (!collider) throw new Error(`Missing brick collider: ${brick.index}`);
      brickByCollider.set(collider.handle, brick.index);
      physicsSandbox.setStaticColliderEnabled(index, bricks.isIntact(brick.index));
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
      (index, damage, direction, point, projectile) => {
        const target = targets[index];
        if (target.root.visible) damageTarget(target, damage, direction, undefined, point, !!projectile?.sentryId);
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
        const blockerIndex = shotBlockers.indexOf(visual.mesh);
        if (blockerIndex >= 0) shotBlockers.splice(blockerIndex, 1);
        projectileVisuals.delete(projectile);
      },
      (index, strength, phase) => {
        if (phase === "impulse") {
          if (physicsGrab?.heldIndex === index) physicsGrab.drop();
          return;
        }
        if (network?.status !== "online") {
          explosiveBarrels.damage(index, EXPLOSIVE_BARREL.blastDamage * strength, 0, true);
        }
      },
      (colliderHandle, damage, incoming) => {
        if (!playerHealth.dead && physicsPlayer?.isCollider(colliderHandle))
          damagePlayer(scaleBotDamage(damage, botDifficultyPercent), false, damageBearing(-incoming.x, -incoming.z));
      },
      ({ index, impulse, speedChange, damage, projectile }) => {
        if (network?.status === "online") return;
        const health = explosiveBarrels.damage(index, damage);
        if (projectile?.sentryId) return;
        if (health !== undefined) {
          showBarrelHealth(health);
          return;
        }
        setToast(
          "BOX HIT",
          1.3,
          `${physicsSandbox?.boxIds[index] ?? "BOX"} — IMPULSE ${impulse.toFixed(2)} N·s / +${speedChange.toFixed(1)} M/S`,
        );
      },
      (colliderHandle, damage, projectile) => {
        if (network?.status !== "online" && sentryClient.physics?.hitCollider(colliderHandle, damage)) return;
        const artilleryOwner = artilleryPhysics?.ownerFor(colliderHandle);
        if (network?.status !== "online" && artilleryOwner !== undefined) {
          localFieldTools.damage(artilleryOwner, damage);
          return;
        }
        const index = brickByCollider.get(colliderHandle);
        const velocity = projectile.previousVelocity;
        const speed = Math.hypot(velocity.x, velocity.y, velocity.z) || 1;
        const structural = firearmBrickDamage(damage);
        if (network?.status === "online") return;
        const impact: FractureImpactPort = { origin: { x: 0, y: 0, z: 0 }, strength: BULLET_FRACTURE_STRENGTH };
        if (index !== undefined) {
          const brick = ARENA_BRICKS[index];
          impact.origin = {
            x: brick.position[0] - (velocity.x / speed) * 0.5,
            y: brick.position[1] - (velocity.y / speed) * 0.5,
            z: brick.position[2] - (velocity.z / speed) * 0.5,
          };
          damageBricksLocally([{ index, damage: structural }], impact);
          if (!projectile.sentryId) setToast("STRUCTURE DAMAGED", 1, `${brick.componentId} — ${structural} DAMAGE`);
          return;
        }
        const developerBrick = developerHouseByCollider.get(colliderHandle);
        if (!developerBrick) return;
        const { house, brickIndex } = developerBrick;
        const brick = house.bricks[brickIndex];
        impact.origin = {
          x: brick.position[0] - (velocity.x / speed) * 0.5,
          y: brick.position[1] - (velocity.y / speed) * 0.5,
          z: brick.position[2] - (velocity.z / speed) * 0.5,
        };
        applyDeveloperHouseDamage(house, [{ index: brickIndex, damage: structural }], impact);
        if (!projectile.sentryId) setToast("STRUCTURE DAMAGED", 1, `${house.id} — ${structural} DAMAGE`);
      },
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
      "PHYSICS SANDBOX: E INTERACT / HOLD CLASS EQUIPMENT, LEFT CLICK THROW / PLACE, G GRENADE, Q DEPLOYABLE.";
    physicsReady = true;
    playButton.disabled = false;
    syncDeveloperAssetAvailability();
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
