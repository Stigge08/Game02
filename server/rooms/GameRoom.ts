import { contributionScore } from "../application/contributionScore.js";
import { Client, CloseCode, Room } from "colyseus";
import {
  isGrabMessage,
  isStickyGrabMessage,
  isExplosiveMessage,
  isBotDifficultyMessage,
  isClassLoadoutMessage,
  isClassToolActionMessage,
  isSentryRequest,
  isPoseMessage,
  isShotMessage,
  isThrowMessage,
  MAX_PLAYERS,
  ARENA_LIMITS,
  EYE_HEIGHT,
  CROUCH_EYE_HEIGHT,
  MESSAGES,
  PLAYER_MAX_HEALTH,
  PLAYER_BODY_HEIGHT,
  POSE_SEND_RATE,
  RESPAWN_DELAY_SECONDS,
  type BoxHitMessage,
  type DiedMessage,
  type DownedMessage,
  type RevivedMessage,
  type ReviveStatusMessage,
  type ExplosiveMessage,
  type BotDifficultyMessage,
  type ClassLoadoutMessage,
  type ClassToolActionMessage,
  type PackPickupFeedback,
  type PackPickupMessage,
  type ExplosionMessage,
  type FractureMessage,
  type HitMessage,
  type HqLadderIntent,
  type HqLadderPose,
  type PoseMessage,
  type RespawnedMessage,
  type ShotMessage,
  type ThrowMessage,
  type GrabMessage,
  type StickyGrabMessage,
  type WeaponEffectMessage,
} from "../../shared/protocol.js";
import { BRICK_COLLIDERS, PRISTINE_SHOT_BLOCKERS, RANGE_RESUPPLY_STATIONS, SHOT_BLOCKERS, boxBounds, type Aabb } from "../../shared/arena.js";
import { EXPLOSIVE_RULES, GRENADE_CAPACITY, isAdhesiveBomb, proximityBombCanTrigger, STRUCTURAL_BLAST_MULTIPLIERS, type BlastSource } from "../../shared/explosives.js";
import {
  brickColliderBounds,
  BrickIntegrity,
  brickBlastHits,
  firearmBrickDamage,
  type BrickChange,
  type BrickHit,
} from "../../shared/fracture.js";
import { CHECKPOINT_BOXES, CHECKPOINT_BRICKS, CHECKPOINT_POINT, CHECKPOINT_RESUPPLY_STATIONS, CHECKPOINT_ROUTES, CHECKPOINT_RULES, CHECKPOINT_SPAWNS, CheckpointRound } from "../../shared/checkpoint.js";
import {
  BASE_AMMO_STATIONS, BASE_BARRELS, BASE_BOXES, BASE_BRICKS, BASE_BRICK_IDS, BASE_CENTERS, BASE_MAX_FEET_Y, BASE_SPAWNS, BASE_STATIONS, BASE_TEAM_BY_BRICK,
  baseBotRoute, baseRoundWinner, baseShouldCollapse, baseSpawnYaw, baseStationStanding, getBaseBrickAdjacency,
} from "../../shared/baseDestruction.js";
import { SPARRING_PATROL, TEAMS, areAllies, type Team } from "../../shared/playSession.js";
import { damageBearing } from "../../shared/damageBearing.js";
import { REPAIR_TOOL, isRepairTarget, repairStructuralArea, structuralRepairStatus, type RepairTarget, type RepairStatus } from "../../shared/repairTool.js";
import { BINOCULARS, visibleSpot, type SpotRecord } from "../../shared/binoculars.js";
import { PUNCH } from "../../shared/melee.js";
import { FIELD_TOOLS, FieldTools, mineCanTrigger } from "../../shared/fieldTools.js";
import { ARTILLERY, ArtilleryShells, artilleryLaunch, predictArtillery, type ArtilleryFeedback } from "../../shared/artillery.js";
import { isArtilleryRequest } from "../../shared/protocol.js";
import { ArtilleryPhysics } from "../../src/game/artilleryPhysics.js";
import { SparringBrain, SPARRING_BRAIN_TUNING as BOT } from "./sparringBrain.js";
import { PLAYER_MOVEMENT_TUNING } from "../../src/game/playerMovementTuning.js";
import { separateFromHostiles } from "../../shared/actorSeparation.js";
import { RagdollRegistry, type RagdollKind, type RagdollWeaponSlot } from "../../shared/ragdolls.js";
import { RayIndex, invalidateBlockers, nearestBlocker, paddedMeleeContact, playerBounds, writePlayerBounds, prepareShot, rayBoxDistance, rayPoint, type ShotTarget, type Vec3 } from "./hitscan.js";
import { BoxSim } from "./boxSim.js";
import { ladderClimbSupported, moveOnLadder, startLadderClimb, type LadderClimb } from "./ladderClimb.js";
import { BASE_DESTRUCTION_LADDERS } from "../../shared/baseHqLadders.js";
import type { MapLadder } from "../../shared/mapLadders.js";
import { SettledRubble } from "./settledRubble.js";
import { WaterContact, WATER_MOVEMENT, type SwimInput } from "../../shared/waterMovement.js";
import { sampleMapTerrainHeight } from "../../shared/mapTerrain.js";
import { validatePose } from "./poseValidation.js";
import {
  BoxNetState,
  ExplosiveNetState,
  GameState,
  PlayerState,
  ProjectileNetState,
  RubbleNetState,
  TargetNetState,
  RagdollNetState,
  MedicalKitNetState,
  AmmoCrateNetState,
  SentryNetState,
  FieldToolNetState,
  ScoreboardPlayerState,
  scoreboardPlayer,
} from "../../shared/gameState.js";
import { MedicalKitPhysics } from "../../src/game/medicalKitPhysics.js";
import { MEDICAL_KIT, medicalHealingTime, type MedicalKitFeedback } from "../../shared/medicalKit.js";
import { AmmoCratePhysics } from "../../src/game/ammoCratePhysics.js";
import { SentryPhysics } from "../../src/game/sentryPhysics.js";
import { SentryProjectiles } from "./sentryProjectiles.js";
import { FirearmProjectiles } from "./firearmProjectiles.js";
import { groundCrossing, solidMaterial, type ImpactMaterial } from "../../shared/groundImpact.js";
import { waterContact } from "../../shared/waterContact.js";
import { launcherRoundSnapshot } from "./projectilePresentation.js";
import { SENTRY, sentryVariantForTool, type SentryFeedback, type SentryResult } from "../../shared/sentry.js";
import { needsAmmunition, refillAmmunition, stationSupplyPoint, STICKY_BOMB_CAPACITY, type AmmoSupplyMessage, type ResupplyStation } from "../../shared/ammoCrate.js";
import { WeaponSystem } from "../../src/game/weapon.js";
import {
  getLauncher, getWeaponDefinition, GRENADE_LAUNCHER_INDEX, PERSONAL_WEAPONS, SHOT_RAGDOLL_IMPULSE, STICKY_BOMB_INDEX,
} from "../../shared/weapons.js";
import { PHYSICS_ASSET_TUNING } from "../../shared/physicsAssetTuning.js";
import { GROUND_HALF_EXTENT } from "../../shared/physicsBoxes.js";
import { SOLDIER_CLASSES, type SoldierClassId } from "../../shared/soldierClasses.js";
import { isTrainingAction, TRAINING_BARRELS, TRAINING_LIMITS, TRAINING_SPAWN_CLEARANCE, TRAINING_STARTER, trainingHalfExtents, type TrainingSpawn } from "../../shared/trainingRange.js";
import { TARGET_YAW, TARGET_HITBOXES, targetBounds } from "../../shared/targets.js";
import { equippedBombKind, getDefaultSoldierLoadout, hasSoldierToolOption, isValidSoldierToolSelection, resolveSoldierWeapons } from "../../shared/soldierLoadouts.js";
import { scaleBotDamage } from "../../shared/targets.js";
import { TargetSim } from "./targetSim.js";
import { SoldierProtection, type FirearmContact } from "./soldierProtection.js";
import {
  BLEEDOUT_DURATION_SECONDS,
  REVIVE_DURATION_SECONDS,
  REVIVE_RANGE_METRES,
  REVIVE_HEALTH,
  damagePlayerState,
  tickDownedPlayerState,
  canEarlyRespawnPlayer,
  finishDownedPlayerState,
  revivePlayerState,
  respawnPlayerState,
} from "../application/playerLifecycle.js";
import {
  acceptExplosiveRequest,
  acceptFireRequest,
} from "../application/combatRules.js";
import { DEFAULT_DEVELOPMENT_SCENARIO, getDevelopmentScenario } from "../../shared/developmentScenarios.js";
import { RECONNECT_SECONDS, SESSION_MESSAGES, SESSION_VERSION, type InventorySnapshot, type SessionLoadout, type SessionSnapshot } from "../../shared/session.js";
import { getSoldierClassDefinition } from "../../shared/soldierClasses.js";
import { chooseSpawnPoint, eligibleSpawnPoints, eligibleTrainingRangeSpawnPoints, makeSpawnPoints, TRAINING_RANGE_SPAWN_POINTS, type SpawnPoint } from "../../shared/spawnPoints.js";
import { RUNTIME_MAP_DEFAULTS, RUNTIME_MAP_LIMITS, runtimeMapRoomKey, type RuntimeMapDefinition, type RuntimeMapEntity } from "../../shared/runtimeMap.js";
import { createRuntimeMapPhysics, type RuntimeMapPhysics } from "./runtimeMapPhysics.js";
import { runtimeMapCollapsedTeams, runtimeMapSupplyStanding } from "../../shared/runtimeMapSupply.js";
import { grassConcealment } from "../../shared/mapTerrainDecoration.js";
import { parseRuntimeMapOption } from "./runtimeMapOptions.js";
import { isOfficialMapRoomKey } from "../../shared/officialMaps.js";
import { officialMapCatalog } from "../officialMaps.js";

// Launch speeds (m/s) that clients use to throw local fracture pieces away from an impact.
const BULLET_FRACTURE_STRENGTH = 3;
const BLAST_FRACTURE_STRENGTH = 7;
// Death impulses handed to client-simulated ragdolls (N·s).
const BLAST_RAGDOLL_IMPULSE = 45;

const ASSIST_WINDOW_MS = 10_000;

export class GameRoom extends Room<{ state: GameState }> {
  private static readonly onlineRooms = new Set<GameRoom>();
  private static readonly onlineHumans = new Set<string>();

  private static publishOnlineCount(): void {
    const message = { count: GameRoom.onlineHumans.size };
    for (const room of GameRoom.onlineRooms) room.broadcast(MESSAGES.onlineCount, message);
  }

  maxClients = MAX_PLAYERS;
  patchRate = 1000 / POSE_SEND_RATE;
  state = new GameState();
  /** Server-wide switch for AI target fire; tests turn it off to keep fights deterministic. */
  static targetsFire = true;
  static seedTraining = true;
  readonly sim = new TargetSim();
  bricks = new BrickIntegrity();
  readonly ragdolls = new RagdollRegistry();
  private readonly shotBlockers: Aabb[] = [...PRISTINE_SHOT_BLOCKERS];
  private readonly rubble = new SettledRubble();
  protected readonly mode: "range" | "checkpoint" | "base-destruction" = "range";
  private staticBlockers = SHOT_BLOCKERS;
  private brickIndex?: RayIndex;
  private brickColliders = BRICK_COLLIDERS;
  private readonly bots = new Map<string, { brain: SparringBrain; reactionOffset: number; standing: boolean; move?: Vec3 }>();
  private botSequence = 0;
  private decisionElapsed = 0;
  private host = "";
  private trainingStarted = false;
  private trainingCombat = false;
  private round?: CheckpointRound;
  private roundNumber = 1;
  private readonly actorSpawns = new Map<string, Vec3>();
  boxes?: BoxSim;
  private medicalKits?: MedicalKitPhysics;
  private ammoCrates?: AmmoCratePhysics;
  private sentries?: SentryPhysics;
  private readonly sentryProjectiles = new SentryProjectiles();
  private readonly firearmProjectiles = new FirearmProjectiles();
  private readonly sentryRequests = new Map<string, Map<string, SentryFeedback>>();
  private readonly firearmAmmo = new Map<string, WeaponSystem>();
  private readonly selectedWeapon = new Map<string, number>();
  private readonly lastMedicalKitFeedback = new Map<string, string>();
  private medicalStationCharge = new Map<string, number>();
  private readonly water = new WaterContact();
  private readonly swimInputs = new Map<string, SwimInput>();
  private readonly lastPoseAt = new Map<string, number>();
  private readonly hqClimbers = new Map<string, LadderClimb>();
  private mapLadders: readonly MapLadder[] = [];
  private readonly lastShotAt = new Map<string, number>();
  private readonly nextRepairAt = new Map<string, number>();
  private readonly repairIntents = new Map<string, { target: RepairTarget; expires: number }>();
  private readonly nextSpotAt = new Map<string, number>();
  private readonly spots = new Map<string, SpotRecord>();
  private checkpointResult?: import("../../shared/checkpoint.js").CheckpointResult;
  private readonly fieldTools = new FieldTools();
  private readonly artilleryShells = new ArtilleryShells();
  private artilleryPhysics?: ArtilleryPhysics;
  private readonly artilleryRequests = new Map<string, Map<string, ArtilleryFeedback>>();
  private readonly lastExplosiveAt = new Map<string, Partial<Record<ExplosiveMessage["kind"], number>>>();
  private readonly botDifficulty = new Map<string, number>();
  private readonly classLoadoutLocked = new Set<string>();
  private readonly pendingClassLoadouts = new Map<string, SessionLoadout>();
  private readonly stickyAmmo = new Map<string, number>();
  private readonly grenades = new Map<string, number>();
  private readonly lastHostileHits = new Map<string, Map<string, number>>();
  private readonly reviveTargets = new Map<string, string>();
  private readonly punches = new Map<string, { elapsed: number; resolved: boolean }>();
  private readonly reviveProgress = new Map<string, number>();
  private readonly downedKillers = new Map<string, string>();
  private readonly protection = new SoldierProtection();
  private scenario = getDevelopmentScenario(DEFAULT_DEVELOPMENT_SCENARIO)!;
  private readonly dropped = new Set<string>();
  // Shots closer together than this share of the weapon's interval are dropped.
  private readonly fireRateTolerance = 0.8;
  /** Replaceable so tests can choose the respawn point. */
  private readonly trainingPlayerSpawns = TRAINING_RANGE_SPAWN_POINTS;
  private runtimeMapDefinition?: RuntimeMapDefinition;
  private hiddenInGrass = grassConcealment();
  private runtimeMapKey = runtimeMapRoomKey(undefined);
  private runtimeMapPhysics?: RuntimeMapPhysics;
  pickSpawn = () => chooseSpawnPoint(eligibleTrainingRangeSpawnPoints(this.runtimeMapPhysics?.world.spawnPoints ?? this.trainingPlayerSpawns));

  messages = {
    [SESSION_MESSAGES.synchronize]: (client: Client) => {
      this.sendSessionSnapshot(client);
      client.send(MESSAGES.onlineCount, { count: GameRoom.onlineHumans.size });
    },
    [MESSAGES.repairIntent]: (client: Client, target: unknown) => {
      const id = client.sessionId;
      if (target === null) {
        this.repairIntents.delete(id);
      } else if (!this.punches.has(id) && isRepairTarget(target) && this.state.players.get(id)?.classId === "engineer") {
        this.repairIntents.set(id, { target, expires: Date.now() + REPAIR_TOOL.intentTimeoutSeconds * 1000 });
      } else {
        client.send(MESSAGES.repairStatus, null);
      }
    },
    [MESSAGES.startCheckpoint]: (client: Client) => {
      if (this.mode === "checkpoint" && client.sessionId === this.host && !this.state.round.winner) {
        this.state.round.active = true;
      }
    },
    [MESSAGES.startBaseDestruction]: (client: Client) => {
      if (this.mode === "base-destruction" && client.sessionId === this.host && !this.state.round.winner) {
        this.state.round.active = true;
      }
    },
    [MESSAGES.restartBaseDestruction]: (client: Client) => {
      if (this.mode !== "base-destruction" || client.sessionId !== this.host || !this.state.round.winner) {
        client.send(MESSAGES.sparringNotice, "The host can restart after the round ends.");
        return;
      }
      this.resetObjectiveWorld();
    },
    [MESSAGES.trainingAction]: (client: Client, action: unknown) => this.handleTrainingAction(client, action),
    [MESSAGES.restartCheckpoint]: (client: Client) => {
      if (this.mode !== "checkpoint" || client.sessionId !== this.host || !this.state.round.winner) {
        client.send(MESSAGES.sparringNotice, "The host can restart after the round ends.");
        return;
      }
      this.resetObjectiveWorld();
    },
    [MESSAGES.sentryAction]: (client: Client, message: unknown) => this.handleSentryAction(client, message),
    [MESSAGES.artilleryAction]: (client: Client, message: unknown) => this.handleArtilleryAction(client, message),
    [MESSAGES.reviveIntent]: (client: Client, message: unknown) => {
      if (typeof message !== "object" || message === null || !("victimId" in message) ||
        (message.victimId !== null && (typeof message.victimId !== "string" ||
          message.victimId.length === 0 || message.victimId.length > 128))) {
        this.sendReviveStatus(client.sessionId, "", false, 0, "invalid-target");
        return;
      }
      if (message.victimId === null) this.cancelRevive(client.sessionId, "released");
      else this.startRevive(client, { victimId: message.victimId });
    },
    [MESSAGES.pose]: (client: Client, message: PoseMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || player.downed || !isPoseMessage(message)) return;
      const now = Date.now();
      const lastAt = this.lastPoseAt.get(client.sessionId);
      this.lastPoseAt.set(client.sessionId, now);
      const elapsed = lastAt === undefined ? 0 : (now - lastAt) / 1000;
      const map = this.runtimeMapDefinition;
      const hasWater = !!map?.waterBodies?.length;
      this.water.sample(map, player, this.state.waterTimeMs / 1000);
      const swimming = this.water.swimming;
      const ground = map?.terrain ? sampleMapTerrainHeight(map.terrain, player.x, player.z) ?? 0 : 0;
      const pose = validatePose(
        lastAt === undefined && !hasWater && this.mode !== "checkpoint" && this.mode !== "base-destruction" ? undefined : player,
        message,
        elapsed,
        this.runtimeMapDefinition
          ? Math.max(ARENA_LIMITS.maxY + Math.max(0, ground), Math.max(0, ...this.brickColliders.map((bounds) => bounds.maxY)) + PLAYER_BODY_HEIGHT)
          : this.mode === "base-destruction" ? BASE_MAX_FEET_Y : undefined,
        map?.bounds,
        hasWater ? Math.min(0, ground) : 0,
        swimming ? WATER_MOVEMENT.swimSpeed : this.water.wet ? WATER_MOVEMENT.wadeSpeed : undefined,
      );
      if (hasWater) {
        this.swimInputs.set(player.id, message.swimInput ?? 0);
        // Check the destination using the last accepted Y, never the claimed Y.
        this.water.sample(map, { x: pose.x, y: player.y, z: pose.z }, this.state.waterTimeMs / 1000);
        if (swimming || this.water.swimming) pose.y = player.y;
      }
      const previousY = player.y;
      const operating = this.fieldTools.operatedBy(player.id) !== undefined;
      const ladder = this.mapLadders.length
        ? this.advanceLadderClimb(client, player, pose.yaw, operating ? undefined : message.hqLadder, elapsed)
        : undefined;
      const accepted = ladder ?? pose;
      if (!operating) {
        player.x = accepted.x;
        player.y = accepted.y;
        player.z = accepted.z;
      }
      player.yaw = pose.yaw;
      player.pitch = pose.pitch;
      player.crouching = operating || (message.crouching ?? false);
      const poseDelta = lastAt === undefined ? 0 : Math.max((now - lastAt) / 1000, 1 / 120);
      const inferredVerticalVelocity = poseDelta > 0 ? (accepted.y - previousY) / poseDelta : 0;
      player.swimming = !operating && !ladder && this.water.swimming;
      player.verticalVelocity = player.swimming ? (swimming ? player.verticalVelocity : 0) : ladder ? inferredVerticalVelocity : message.verticalVelocity ?? inferredVerticalVelocity;
      player.grounded = player.swimming ? false : ladder ? !ladder.mounted && ladder.y <= 0.08
        : message.grounded ?? (pose.y <= 0.08 && inferredVerticalVelocity <= 0.75);
      player.aiming = message.aiming ?? false;
      player.equippedWeapon = message.equippedWeapon ?? 0;
      this.boxes?.setPose(client.sessionId, operating ? player : { ...accepted, yaw: pose.yaw, pitch: pose.pitch });
    },
    [MESSAGES.grab]: (client: Client, message: GrabMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (player?.alive && !player.downed && !this.heldPack(client.sessionId) && isGrabMessage(message)) this.boxes?.grab(client.sessionId, message.boxId);
    },
    [MESSAGES.grabSticky]: (client: Client, message: StickyGrabMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (player?.alive && !player.downed && !this.heldPack(client.sessionId) && isStickyGrabMessage(message)) this.boxes?.grabStickyBomb(client.sessionId, message.stickyId);
    },
    [MESSAGES.grabMedicalKit]: (client: Client, message: PackPickupMessage) => this.handlePackPickup(client, message, "medical"),
    [MESSAGES.grabAmmoCrate]: (client: Client, message: PackPickupMessage) => this.handlePackPickup(client, message, "ammo"),
    [MESSAGES.selectWeapon]: (client: Client, message: { weapon: number }) => {
      if (!this.state.players.has(client.sessionId) || !Number.isInteger(message?.weapon) || message.weapon < -1 || message.weapon > STICKY_BOMB_INDEX) return;
      this.selectedWeapon.set(client.sessionId, message.weapon);
      this.firearmAmmo.get(client.sessionId)?.switchWeapon(message.weapon);
      this.sendInventory(client.sessionId);
    },
    [MESSAGES.reloadWeapon]: (client: Client, message: { weapon: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player?.alive || player.downed || !this.canFight() || this.punches.has(client.sessionId) || !Number.isInteger(message?.weapon) ||
          message.weapon < 0 || message.weapon >= PERSONAL_WEAPONS.length) {
        this.sendInventory(client.sessionId);
        return;
      }
      const inventory = this.firearmAmmo.get(client.sessionId);
      inventory?.switchWeapon(message.weapon);
      this.selectedWeapon.set(client.sessionId, message.weapon);
      inventory?.startReload();
      this.sendInventory(client.sessionId);
    },
    [MESSAGES.release]: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (player?.alive && !player.downed) {
        this.sentries?.release(client.sessionId);
        this.medicalKits?.release(client.sessionId);
        this.ammoCrates?.release(client.sessionId);
        this.boxes?.release(client.sessionId);
      }
    },
    [MESSAGES.throw]: (client: Client, message: ThrowMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (player?.alive && !player.downed && isThrowMessage(message)) {
        if (!this.medicalKits?.release(client.sessionId, message.direction) &&
            !this.ammoCrates?.release(client.sessionId, message.direction)) this.boxes?.throwHeld(client.sessionId, message.direction);
      }
    },
    [MESSAGES.shot]: (client: Client, message: ShotMessage) => this.handleShot(client, message),
    [MESSAGES.punch]: (client: Client) => this.startPunch(client),
    [MESSAGES.earlyRespawn]: (client: Client) => this.requestEarlyRespawn(client),
    [MESSAGES.explosive]: (client: Client, message: ExplosiveMessage) => {
      this.handleExplosive(client, message);
      this.sendInventory(client.sessionId);
    },
    [MESSAGES.detonateSticky]: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player?.alive || player.downed || this.punches.has(client.sessionId) || !this.canFight() || !this.boxes) return;
      if (!this.authorizeBreachKit(client, player)) return;
      this.boxes.detonateStickyBombs(client.sessionId, (explosion) => this.applyExplosion(explosion.position, explosion.owner));
    },
    [MESSAGES.reloadSticky]: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player?.alive || player.downed) return;
      if (equippedBombKind(player.classId, [...player.toolOptionIds]) !== "proximityBomb" && !this.authorizeBreachKit(client, player)) return;
      client.send(MESSAGES.explosiveRejected, "RESUPPLY REQUIRED");
      this.sendInventory(client.sessionId);
    },
    [MESSAGES.botDifficulty]: (client: Client, message: BotDifficultyMessage) => {
      if (isBotDifficultyMessage(message) && this.state.players.has(client.sessionId)) {
        this.botDifficulty.set(client.sessionId, message.percent);
      }
    },
    [MESSAGES.setClassLoadout]: (client: Client, message: ClassLoadoutMessage) =>
      this.handleClassLoadout(client, message),
    [MESSAGES.lockClassLoadout]: (client: Client) => {
      if (this.state.players.has(client.sessionId)) this.classLoadoutLocked.add(client.sessionId);
    },
    [MESSAGES.useClassTool]: (client: Client, message: ClassToolActionMessage) =>
      this.handleClassToolAction(client, message),
  };

  private handleSentryAction(client: Client, message: unknown): void {
    if (this.fieldTools.controlledBy(client.sessionId) !== undefined || this.punches.has(client.sessionId)) {
      client.send(MESSAGES.sentryFeedback, { requestId: "", ok: false, reason: "EXIT ARTILLERY FIRST" });
      return;
    }
    if (!isSentryRequest(message)) {
      client.send(MESSAGES.sentryFeedback, { requestId: "", ok: false, reason: "INVALID SENTRY REQUEST" } satisfies SentryFeedback);
      return;
    }
    let requests = this.sentryRequests.get(client.sessionId);
    if (!requests) {
      requests = new Map();
      this.sentryRequests.set(client.sessionId, requests);
    }
    const previous = requests.get(message.requestId);
    if (previous) {
      client.send(MESSAGES.sentryFeedback, previous);
      return;
    }
    const player = this.state.players.get(client.sessionId);
    let result: SentryResult;
    if (!player?.alive || player.downed || !this.sentries) {
      result = { ok: false, reason: "SENTRY ACTION UNAVAILABLE" };
    } else {
      const eye = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
      if (message.action === "place") {
        if (!message.id && ![...player.toolOptionIds].some((id) =>
          sentryVariantForTool(id) === message.variant &&
          hasSoldierToolOption(player.classId, [...player.toolOptionIds], id))) {
          result = { ok: false, reason: "SENTRY VARIANT NOT EQUIPPED" };
        } else if (this.boxes?.hasHeldObject(player.id) || this.medicalKits?.heldBy(player.id) || this.ammoCrates?.heldBy(player.id)) {
          result = { ok: false, reason: "HANDS OCCUPIED" };
        } else if (this.sentryCharacterOverlap(message.point, message.yaw)) {
          result = { ok: false, reason: "PLACEMENT OVERLAPS A CHARACTER" };
        } else {
          result = this.sentries.place(player.id, message.variant, eye, message.point, message.yaw, message.id);
        }
      } else if (message.action === "grab") {
        result = this.boxes?.hasHeldObject(player.id) || this.heldPack(player.id)
          ? { ok: false, reason: "HANDS OCCUPIED" } : this.sentries.grab(message.id, player.id, eye);
      } else {
        result = this.sentries.toggle(message.id, player.id, eye);
      }
    }
    const feedback: SentryFeedback = { ...result, requestId: message.requestId };
    if (requests.size >= 32) requests.delete(requests.keys().next().value!);
    requests.set(message.requestId, feedback);
    client.send(MESSAGES.sentryFeedback, feedback);
  }

  private sentryCharacterOverlap(point: Vec3, yaw: number): boolean {
    const [hx, hy, hz] = PHYSICS_ASSET_TUNING.sentry.halfExtents;
    const x = Math.abs(Math.cos(yaw)) * hx + Math.abs(Math.sin(yaw)) * hz;
    const z = Math.abs(Math.sin(yaw)) * hx + Math.abs(Math.cos(yaw)) * hz;
    const bounds = { minX: point.x - x, maxX: point.x + x, minY: point.y,
      maxY: point.y + hy * 2, minZ: point.z - z, maxZ: point.z + z };
    const characters = [...this.state.players.values()].filter((p) => p.alive).map(playerBounds);
    for (const target of this.sim.targets) if (target.alive) characters.push(targetBounds(target.x, target.z));
    return characters.some((other) => bounds.minX < other.maxX && bounds.maxX > other.minX &&
      bounds.minY < other.maxY && bounds.maxY > other.minY && bounds.minZ < other.maxZ && bounds.maxZ > other.minZ);
  }

  private handleClassLoadout(client: Client, message: ClassLoadoutMessage) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    if (!isClassLoadoutMessage(message)) {
      client.send(MESSAGES.classLoadoutRejected, { reason: "INVALID_REQUEST" });
      return;
    }
    const definition = getSoldierClassDefinition(message.classId);
    const weapons = definition && resolveSoldierWeapons(definition.id, message.primaryWeaponId, message.launcherId);
    if (!definition || !weapons || !isValidSoldierToolSelection(message.classId, message.toolOptionIds)) {
      client.send(MESSAGES.classLoadoutRejected, { reason: "INVALID_LOADOUT" });
      return;
    }
    const loadout = { classId: definition.id, toolOptionIds: [...message.toolOptionIds], ...weapons };
    const changed = player.classId !== loadout.classId || player.primaryWeaponId !== loadout.primaryWeaponId ||
      player.launcherId !== loadout.launcherId || player.toolOptionIds.length !== loadout.toolOptionIds.length ||
      loadout.toolOptionIds.some((id) => !player.toolOptionIds.includes(id));
    const instant = this.standardTraining && player.alive && !player.downed;
    if (!instant && this.classLoadoutLocked.has(client.sessionId)) {
      if (changed) this.pendingClassLoadouts.set(player.id, loadout);
      else this.pendingClassLoadouts.delete(player.id);
      client.send(MESSAGES.classLoadoutConfirmed, { ...loadout, pendingRespawn: changed });
      return;
    }

    const inventory = this.applyLoadout(player, loadout);
    if (instant) {
      this.pendingClassLoadouts.delete(player.id);
      if (changed) {
        const activeSlot = inventory.getActiveIndex();
        inventory.reset();
        inventory.switchWeapon(activeSlot);
        this.grenades.set(player.id, GRENADE_CAPACITY);
        this.stickyAmmo.set(player.id, STICKY_BOMB_CAPACITY);
      }
    }
    client.send(MESSAGES.classLoadoutConfirmed, this.classLoadoutOf(player));
    this.sendInventory(player.id);
  }

  private advanceLadderClimb(client: Client, player: PlayerState, yaw: number,
    intent: HqLadderIntent | undefined, elapsed: number): HqLadderPose | undefined {
    const sim = this.boxes;
    if (!sim) return;
    const feet = { x: player.x, y: player.y, z: player.z };
    const isIntact = (index: number) => this.bricks.isIntact(index);
    const previous = this.hqClimbers.get(player.id);
    const active = this.canFight() &&
      intent !== undefined && intent !== "release";
    const climb = previous ?? (active ? startLadderClimb(this.mapLadders, feet, yaw, intent, isIntact) : undefined);
    if (!climb) return;
    if (!previous) sim.teleportPlayer(player.id, feet);
    const motion = active && ladderClimbSupported(climb, isIntact)
      ? moveOnLadder(climb, feet, intent, elapsed, (delta) => sim.moveSoldier(player.id, delta))
      : { feet, mounted: false };
    if (motion.mounted) this.hqClimbers.set(player.id, climb);
    else this.hqClimbers.delete(player.id);
    const result = { ...motion.feet, mounted: motion.mounted };
    client.send(MESSAGES.hqLadderPose, result);
    return result;
  }

  private applyLoadout(player: PlayerState, loadout: SessionLoadout): WeaponSystem {
    const primary = getWeaponDefinition(loadout.primaryWeaponId ?? getDefaultSoldierLoadout(loadout.classId).primaryWeaponId);
    const launcher = getLauncher(loadout.launcherId ?? "grenade-launcher");
    const inventory = this.firearmAmmo.get(player.id);
    if (!inventory || !primary || !launcher) throw new Error("Missing authoritative loadout configuration");
    player.classId = loadout.classId;
    player.primaryWeaponId = primary.id;
    player.launcherId = launcher.id;
    player.toolOptionIds.splice(0, player.toolOptionIds.length, ...loadout.toolOptionIds);
    inventory.equip(0, primary);
    inventory.equip(GRENADE_LAUNCHER_INDEX, launcher);
    return inventory;
  }

  private classLoadoutOf(player: PlayerState): SessionLoadout {
    const definition = getSoldierClassDefinition(player.classId);
    const weapons = definition && resolveSoldierWeapons(definition.id, player.primaryWeaponId, player.launcherId);
    if (!definition || !weapons) throw new Error("Invalid authoritative soldier loadout");
    return { classId: definition.id, toolOptionIds: [...player.toolOptionIds], ...weapons };
  }

  private handleClassToolAction(client: Client, message: ClassToolActionMessage) {
    const player = this.state.players.get(client.sessionId);
    if (!isClassToolActionMessage(message)) {
      client.send(MESSAGES.classToolRejected, { requestId: "", reason: "INVALID_REQUEST" });
      return;
    }
    if (!player?.alive || player.downed) {
      client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "PLAYER_NOT_ALIVE" });
      return;
    }
    if (!hasSoldierToolOption(player.classId, [...player.toolOptionIds], message.toolOptionId)) {
      client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "TOOL_NOT_EQUIPPED" });
      return;
    }
    if (this.fieldTools.controlledBy(client.sessionId) !== undefined) {
      client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "HANDS_OCCUPIED" });
      return;
    }
    if (sentryVariantForTool(message.toolOptionId)) {
      client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "DEPLOYMENT_UNAVAILABLE" });
      return;
    }

    const medical = message.toolOptionId === "medical-kit" || message.toolOptionId === "medical-kit-upgraded";
    const ammunition = message.toolOptionId === "ammo-supply-kit" || message.toolOptionId === "ammo-supply-kit-upgraded";
    if (message.toolOptionId === "binoculars") {
      const reason = this.spotWithBinoculars(player);
      if (reason) {
        client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason });
        return;
      }
    } else if (message.toolOptionId === "compact-artillery") {
      const reason = this.useFieldTool(player);
      if (reason) {
        client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason });
        return;
      }
    } else if (medical || ammunition) {
      const { origin, direction } = this.toolRay(player);
      if (this.boxes?.hasHeldObject(player.id) || this.heldPack(player.id)) {
        client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "HANDS_OCCUPIED" });
        return;
      }
      const packs = medical ? this.medicalKits : this.ammoCrates;
      if (!packs) {
        client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "DEPLOYMENT_UNAVAILABLE" });
        return;
      }
      if (!packs.deploy(player.id, message.toolOptionId.endsWith("-upgraded") ? "upgraded" : "standard", origin, direction)) {
        client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "KIT_ALREADY_DEPLOYED" });
        return;
      }
    }

    // Other class tools remain validation-only until their implementation stages.
    client.send(MESSAGES.classToolValidated, {
      requestId: message.requestId,
      toolOptionId: message.toolOptionId,
    });
  }

  private creditSupport(ownerId: string, recipientId: string, stat: "healingDone" | "ammoSupplied", amount: number): void {
    const owner = this.state.players.get(ownerId);
    const recipient = this.state.players.get(recipientId);
    if (!this.canFight() || !owner || !recipient || owner === recipient || amount <= 0 ||
        (!areAllies(owner.team, recipient.team) && !(this.mode === "range" && owner.team === 0 && recipient.team === 0))) return;
    owner[stat] = Math.min(Number.MAX_SAFE_INTEGER, owner[stat] + amount);
    owner.contributionScore = contributionScore(owner);
  }

  private repairWithTool(player: PlayerState, target: RepairTarget): RepairStatus | undefined {
    if (player.classId !== "engineer" || !player.alive || player.downed || !this.canFight() || !this.boxes || !this.sentries) return;
    if (this.boxes.hasHeldObject(player.id) || this.heldPack(player.id)) return;
    const horizontal = Math.cos(player.pitch);
    const direction = { x: Math.sin(player.yaw) * horizontal, y: Math.sin(player.pitch), z: -Math.cos(player.yaw) * horizontal };
    const origin = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
    const hit = this.sentries.castToolRay(player.id, origin, direction, REPAIR_TOOL.reach);
    if (!hit) return;
    if (target.kind === "sentry" && hit.sentryId === target.id) {
      const sentry = this.sentries.snapshots().find(({ id }) => id === target.id);
      if (sentry && this.sentries.repair(target.id, REPAIR_TOOL.integrityPerUse, (owner) =>
        owner === player.id || areAllies(player.team, this.state.players.get(owner)?.team ?? 0))) {
        const integrity = Math.min(SENTRY.health, sentry.health + REPAIR_TOOL.integrityPerUse);
        player.repairsDone = Math.min(Number.MAX_SAFE_INTEGER, player.repairsDone + integrity - sentry.health);
        player.contributionScore = contributionScore(player);
        return { target, integrity, maximum: SENTRY.health };
      }
    } else if (target.kind === "brick") {
      const index = this.boxes.brickIndexForCollider(hit.handle, origin, direction);
      if (index === undefined) return;
      const area = structuralRepairStatus(this.bricks, index, origin);
      if (!area || area.integrity === area.maximum) return;
      for (const change of repairStructuralArea(this.bricks, area)) {
        this.state.bricks.set(String(change.index), change.value);
        const team = this.runtimeMapPhysics ? this.runtimeMapPhysics.world.teamByBrick[change.index]
          : this.mode === "base-destruction" ? BASE_TEAM_BY_BRICK[change.index] : undefined;
        if (team && team === player.team) {
          player.repairsDone = Math.min(Number.MAX_SAFE_INTEGER, player.repairsDone + change.value - change.previous);
        }
      }
      player.contributionScore = contributionScore(player);
      return structuralRepairStatus(this.bricks, index, origin);
    }
  }

  private tickRepairs(): void {
    const now = Date.now();
    for (const [id, intent] of this.repairIntents) {
      const player = this.state.players.get(id);
      const expired = now >= intent.expires || !player?.alive || player.downed;
      if (!expired && now < (this.nextRepairAt.get(id) ?? 0)) continue;
      const status = !expired && player ? this.repairWithTool(player, intent.target) : undefined;
      if (status) this.nextRepairAt.set(id, now + REPAIR_TOOL.cooldownSeconds * 1000);
      if (!status || status.integrity === status.maximum) this.repairIntents.delete(id);
      this.clients.find((client) => client.sessionId === id)?.send(MESSAGES.repairStatus, status ?? null);
    }
  }

  private toolRay(player: PlayerState) {
    const horizontal = Math.cos(player.pitch);
    return {
      origin: { x: player.x, y: player.y + EYE_HEIGHT, z: player.z },
      direction: { x: Math.sin(player.yaw) * horizontal, y: Math.sin(player.pitch), z: -Math.cos(player.yaw) * horizontal },
    };
  }

  private useFieldTool(player: PlayerState) {
    if (!this.canFight() || !this.boxes || !this.sentries) return "DEPLOYMENT_UNAVAILABLE";
    if (this.boxes.hasHeldObject(player.id) || this.heldPack(player.id)) return "HANDS_OCCUPIED";
    const { origin, direction } = this.toolRay(player);
    const current = this.fieldTools.get(player.id);
    if (current) return "FIELD_TOOL_NOT_READY";
    const placement = this.sentries.findPlacement(origin, direction, player.yaw, undefined, player.id);
    if (placement.reason || this.sentryCharacterOverlap(placement.point, player.yaw)) return "INVALID_PLACEMENT";
    if (!this.fieldTools.deploy(player.id, "artillery", placement.point, player.yaw)) return "FIELD_TOOL_NOT_READY";
    this.fieldTools.mount(player.id, player.id);
    player.crouching = true;
  }

  private handleArtilleryAction(client: Client, value: unknown): void {
    if (!isArtilleryRequest(value)) {
      client.send(MESSAGES.artilleryFeedback, { requestId: "", owner: "", action: "move", ok: false, reason: "INVALID ARTILLERY REQUEST" });
      return;
    }
    const request = value;
    let cache = this.artilleryRequests.get(client.sessionId);
    if (!cache) { cache = new Map(); this.artilleryRequests.set(client.sessionId, cache); }
    const previous = cache.get(request.requestId);
    if (previous) { client.send(MESSAGES.artilleryFeedback, previous); return; }
    const player = this.state.players.get(client.sessionId);
    const device = this.fieldTools.get(request.owner);
    const source = this.state.players.get(request.owner);
    let reason = "";
    if (request.action === "exit" && device?.operator === client.sessionId) {
      this.fieldTools.release(client.sessionId);
    } else if (!player?.alive || player.downed || !this.canFight() || !this.sentries || !this.artilleryPhysics || !device ||
      device.kind !== "artillery") reason = "ARTILLERY UNAVAILABLE";
    else if (request.owner !== player.id && !areAllies(player.team, source?.team ?? 0)) reason = "TEAMMATES ONLY";
    else if (Math.hypot(device.x - player.x, device.y - player.y, device.z - player.z) > ARTILLERY.interactionReach ||
      !this.sentries.visible({ x: player.x, y: player.y + EYE_HEIGHT, z: player.z },
        { x: device.x, y: device.y + ARTILLERY.muzzleHeight + 0.05, z: device.z })) reason = "BLOCKED OR OUT OF REACH";
    else if (this.boxes?.hasHeldObject(player.id) || this.medicalKits?.heldBy(player.id) ||
      this.ammoCrates?.heldBy(player.id) || this.sentries?.heldBy(player.id)) reason = "HANDS OCCUPIED";
    else if (request.action === "move") {
      if (!this.fieldTools.move(request.owner, player.id)) reason = "ARTILLERY OCCUPIED";
      else {
        this.fieldTools.moveHeld(player.id, player, player.yaw);
        this.artilleryPhysics.sync(new Map(this.fieldTools.entries()));
      }
    } else if (device.operator !== player.id) reason = "NOT OPERATING ARTILLERY";
    else if (request.action === "place") {
      const { origin, direction } = this.toolRay(player);
      const placement = this.sentries.findPlacement(origin, direction, player.yaw, undefined, player.id);
      if (placement.reason || this.sentryCharacterOverlap(placement.point, player.yaw) ||
        !this.fieldTools.reposition(request.owner, player.id, placement.point, player.yaw)) reason = "INVALID PLACEMENT";
      else {
        player.crouching = true;
        this.artilleryPhysics.sync(new Map(this.fieldTools.entries()));
      }
    } else if (request.action === "aim" || request.action === "target") {
      if (!this.fieldTools.aim(request.owner, player.id, request)) reason = "REPOSITION BEFORE RETARGETING";
      else if (request.action === "target") {
        const target = predictArtillery(artilleryLaunch(request.owner, device, request), this.artilleryPhysics.cast);
        if (!target || !this.fieldTools.designate(request.owner, target, player.id)) reason = "NO VALID IMPACT";
      }
    }
    if (request.action === "target") this.fieldTools.release(client.sessionId);
    const feedback: ArtilleryFeedback = { requestId: request.requestId, owner: request.owner, action: request.action, ok: !reason, reason };
    cache.set(request.requestId, feedback);
    if (cache.size > 64) cache.delete(cache.keys().next().value!);
    client.send(MESSAGES.artilleryFeedback, feedback);
  }

  private tickFieldTools(delta: number, players: readonly PlayerState[]) {
    for (const [owner, device] of this.fieldTools.entries()) {
      if (device.kind !== "artillery") continue;
      const operator = this.state.players.get(device.operator);
      if (device.moving && operator) this.fieldTools.moveHeld(operator.id, operator, operator.yaw);
      if (!device.moving && !this.artilleryPhysics?.supported(owner, device)) { this.fieldTools.destroy(owner); continue; }
      if (device.operator && (!operator?.alive || operator.downed ||
        Math.hypot(operator.x - device.x, operator.y - device.y, operator.z - device.z) > ARTILLERY.interactionReach ||
        !this.canFight())) this.fieldTools.release(device.operator);
    }
    if (this.canFight()) this.fieldTools.step(delta, (owner, mine) => {
      const source = this.state.players.get(owner);
      if (!source) return false;
      return players.some((target) => mineCanTrigger(source, target, mine) &&
        (this.boxes?.blastStrength(mine, { x: target.x, y: target.y + 0.5, z: target.z }) ?? 0) > 0);
    }, (owner, point) => {
      const position = { x: point.x, y: point.y + 0.12, z: point.z };
      this.boxes?.applyBlastImpulse(position, owner);
      this.applyExplosion(position, owner);
    }, (shell) => this.artilleryShells.emit(shell),
    (point) => this.broadcast(MESSAGES.deployableDepleted, point));
    if (this.canFight() && this.artilleryPhysics) this.artilleryShells.step(delta, this.artilleryPhysics.cast, (position, owner) => {
      this.boxes?.applyBlastImpulse(position, owner);
      this.applyExplosion(position, owner);
    });
    for (const [owner, device] of this.fieldTools.entries()) {
      const state = this.state.fieldTools.get(owner) ?? new FieldToolNetState();
      const warning = this.fieldTools.warning(owner);
      Object.assign(state, { kind: device.kind, x: device.x, y: device.y, z: device.z,
        rounds: device.rounds, armed: device.armed, operator: device.operator, baseYaw: device.baseYaw, aimYaw: device.aimYaw,
        aimPitch: device.aimPitch, moving: device.moving, health: device.health, warning: warning !== undefined,
        strikeX: warning?.x ?? 0, strikeY: warning?.y ?? 0, strikeZ: warning?.z ?? 0 });
      if (!this.state.fieldTools.has(owner)) this.state.fieldTools.set(owner, state);
    }
    for (const owner of this.state.fieldTools.keys()) {
      if (!this.fieldTools.get(owner)) this.state.fieldTools.delete(owner);
    }
    this.artilleryPhysics?.sync(new Map([...this.fieldTools.entries()]));
  }

  private spotWithBinoculars(player: PlayerState) {
    if (!this.canFight() || !this.boxes || !this.sentries) return "DEPLOYMENT_UNAVAILABLE";
    if (this.boxes.hasHeldObject(player.id) || this.heldPack(player.id)) return "HANDS_OCCUPIED";
    const now = Date.now();
    if (now < (this.nextSpotAt.get(player.id) ?? 0)) return "SPOT_COOLDOWN";
    this.nextSpotAt.set(player.id, now + BINOCULARS.cooldownSeconds * 1000);
    const { origin, direction } = this.toolRay(player);
    let reach = Math.min(BINOCULARS.spotRange, nearestBlocker(origin, direction, this.shotBlockers));
    reach = Math.min(reach, this.boxes.castBox(origin, direction, reach)?.distance ?? reach);
    reach = Math.min(reach, this.sentries.cast(origin, direction, reach)?.distance ?? reach);
    let target: PlayerState | undefined;
    for (const actor of this.state.players.values()) {
      if (actor.id === player.id || !actor.alive) continue;
      const distance = rayBoxDistance(origin, direction, playerBounds(actor));
      if (distance === undefined || distance >= reach) continue;
      reach = distance;
      target = actor;
    }
    if (!target || target.downed || areAllies(player.team, target.team)) return "NO_SPOT_TARGET";
    const spot: SpotRecord = {
      targetId: target.id, position: { x: target.x, y: target.y, z: target.z },
      expiresAt: now + BINOCULARS.spotSeconds * 1000, observer: player.id, team: player.team,
    };
    this.spots.set(JSON.stringify([player.team || player.id, target.id]), spot);
    for (const peer of this.clients) {
      const ally = this.state.players.get(peer.sessionId);
      const mark = ally && visibleSpot(spot, ally, now);
      if (mark) peer.send(MESSAGES.binocularSpot, mark);
    }
  }

  private authorizeBreachKit(client: Client, player: PlayerState): boolean {
    if (hasSoldierToolOption(player.classId, [...player.toolOptionIds], "breach-kit")) return true;
    client.send(MESSAGES.explosiveRejected, "ASSAULT BREACH KIT REQUIRED");
    return false;
  }

  private canPunch(player: PlayerState): boolean {
    const id = player.id;
    return player.alive && !player.downed && this.canFight() && !this.dropped.has(id) &&
      !this.heldPack(id) && !this.boxes?.hasHeldObject(id) &&
      this.fieldTools.controlledBy(id) === undefined && !this.repairIntents.has(id) &&
      !this.reviveTargets.has(id) && !this.firearmAmmo.get(id)?.getAll().some((weapon) => weapon.reloadTimer > 0);
  }

  private startPunch(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !this.canPunch(player) || this.punches.has(player.id)) {
      client.send(MESSAGES.punchRejected, "PUNCH UNAVAILABLE");
      return;
    }
    this.punches.set(player.id, { elapsed: 0, resolved: false });
    this.broadcast(MESSAGES.weaponEffect, { kind: "punch", shooterId: player.id } satisfies WeaponEffectMessage);
  }

  private tickPunches(delta: number): void {
    for (const [id, attack] of this.punches) {
      const player = this.state.players.get(id);
      if (!player || !player.alive || player.downed || !this.canFight() || this.dropped.has(id)) {
        this.punches.delete(id);
        continue;
      }
      attack.elapsed += delta;
      if (!attack.resolved && attack.elapsed >= PUNCH.windupSeconds) {
        attack.resolved = true;
        if (this.canPunch(player)) {
          const { origin, direction } = this.toolRay(player);
          if (player.crouching) origin.y = player.y + CROUCH_EYE_HEIGHT;
          this.resolveFirearmRay(origin, direction, PUNCH.reach, { damage: PUNCH.damage, boxImpulse: 0 },
            id, this.clients.find((client) => client.sessionId === id), undefined, undefined, true);
        }
      }
      if (attack.elapsed >= PUNCH.durationSeconds) this.punches.delete(id);
    }
  }

  private handleExplosive(client: Client, message: ExplosiveMessage) {
    if (!this.canFight()) {
      client.send(MESSAGES.explosiveRejected, "ROUND IS NOT ACTIVE");
      return;
    }
    const shooter = this.state.players.get(client.sessionId);
    if (!shooter || !shooter.alive || shooter.downed || this.punches.has(client.sessionId) || this.fieldTools.controlledBy(client.sessionId) !== undefined ||
      this.sentries?.heldBy(client.sessionId) || !isExplosiveMessage(message) || !this.boxes) {
      client.send(MESSAGES.explosiveRejected, "EXPLOSIVE REQUEST REJECTED");
      return;
    }
    if (message.kind === "stickyBomb" && !this.authorizeBreachKit(client, shooter)) return;
    if (message.kind === "proximityBomb" && equippedBombKind(shooter.classId, [...shooter.toolOptionIds]) !== "proximityBomb") {
      client.send(MESSAGES.explosiveRejected, "RECON PROXIMITY BOMB KIT REQUIRED");
      return;
    }
    if (this.boxes.hasHeldObject(client.sessionId) || this.heldPack(client.sessionId)) {
      client.send(MESSAGES.explosiveRejected, "HANDS OCCUPIED");
      return;
    }
    const ray = prepareShot({ weapon: 0, origin: message.origin, direction: message.direction }, shooter);
    const now = Date.now();
    const last = this.lastExplosiveAt.get(client.sessionId);
    const inventory = this.firearmAmmo.get(shooter.id);
    if (!inventory) throw new Error("Missing authoritative explosive inventory");
    const launcher = inventory.getAll()[GRENADE_LAUNCHER_INDEX];
    if (isAdhesiveBomb(message.kind) && (this.stickyAmmo.get(shooter.id) ?? 0) <= 0 ||
      message.kind === "grenade" && (this.grenades.get(shooter.id) ?? 0) <= 0) {
      client.send(MESSAGES.explosiveRejected, "OUT OF AMMO — RESUPPLY REQUIRED");
      return;
    }
    if (message.kind === "impactGrenade" && (launcher.ammo <= 0 || launcher.reloadTimer > 0)) {
      client.send(MESSAGES.explosiveRejected, launcher.reloadTimer > 0 ? "RELOADING" :
        launcher.reserveAmmo > 0 ? "LAUNCHER EMPTY — RELOAD" : "OUT OF AMMO — RESUPPLY REQUIRED");
      return;
    }
    if (!ray || !acceptExplosiveRequest(
      last?.[message.kind],
      now,
      EXPLOSIVE_RULES[message.kind].cooldown,
      this.fireRateTolerance,
    )) {
      client.send(MESSAGES.explosiveRejected, "EXPLOSIVE REQUEST REJECTED");
      return;
    }
    const launcherDefinition = message.kind === "impactGrenade" ? getLauncher(shooter.launcherId) : undefined;
    if (message.kind === "impactGrenade" && !launcherDefinition) throw new Error("Missing authoritative launcher definition");
    if (!this.boxes.launchExplosive(client.sessionId, message.kind, ray.origin, ray.direction, launcherDefinition)) {
      client.send(MESSAGES.explosiveRejected, "PROJECTILE LIMIT REACHED");
      return;
    }
    this.lastExplosiveAt.set(client.sessionId, { ...last, [message.kind]: now });
    if (isAdhesiveBomb(message.kind)) {
      const ammo = Math.max(0, (this.stickyAmmo.get(client.sessionId) ?? STICKY_BOMB_CAPACITY) - 1);
      this.stickyAmmo.set(client.sessionId, ammo);
      client.send(MESSAGES.stickyAmmo, { ammo });
    }
    if (message.kind === "grenade") this.grenades.set(shooter.id, (this.grenades.get(shooter.id) ?? 0) - 1);
    if (message.kind === "impactGrenade") {
      launcher.ammo -= 1;
      inventory.switchWeapon(GRENADE_LAUNCHER_INDEX);
      this.selectedWeapon.set(shooter.id, GRENADE_LAUNCHER_INDEX);
      this.broadcast(MESSAGES.weaponEffect, {
        kind: "launcher", shooterId: client.sessionId,
      } satisfies WeaponEffectMessage, { except: client });
    }
  }

  private handleShot(client: Client, message: ShotMessage) {
    this.fireShot(client.sessionId, message);
    this.sendInventory(client.sessionId);
  }

  private fireShot(id: string, message: ShotMessage) {
    const shooter = this.state.players.get(id);
    if (!shooter || !shooter.alive || shooter.downed || !this.canFight() || this.punches.has(id) ||
      this.fieldTools.controlledBy(id) !== undefined || this.sentries?.heldBy(id) || !isShotMessage(message) ||
      this.firearmProjectiles.full) return;
    const rule = getWeaponDefinition(message.weapon === 0 ? shooter.primaryWeaponId : "sidekick");
    if (!rule) throw new Error("Missing authoritative firearm definition");
    const now = Date.now();
    const last = this.lastShotAt.get(id);
    if (!acceptFireRequest(last, now, rule.fireRate, this.fireRateTolerance)) return;

    const ray = prepareShot(message, shooter);
    if (!ray) return;
    const inventory = this.firearmAmmo.get(id);
    if (!inventory) throw new Error("Missing authoritative firearm inventory");
    inventory.switchWeapon(message.weapon);
    this.selectedWeapon.set(id, message.weapon);
    // The existing server gate above owns cadence, including its network tolerance.
    inventory.getActive().fireCooldown = 0;
    if (!inventory.fire()) return;
    this.lastShotAt.set(id, now);
    this.broadcast(MESSAGES.weaponEffect, {
      kind: "firearm-launch", shooterId: id, slot: message.weapon === 0 ? 0 : 1,
      ...this.firearmProjectiles.launch(id, ray.origin, ray.direction, rule),
    } satisfies WeaponEffectMessage);
  }

  private resolveFirearmRay(
    origin: Vec3, direction: Vec3, range: number, rule: { damage: number; boxImpulse: number },
    ownerId: string, client?: Client, sentryId?: string, finish?: (distance: number) => void, melee = false,
  ): { hit: boolean; distance: number; material?: ImpactMaterial } {
    const staticDistance = nearestBlocker(origin, direction, this.shotBlockers);
    const wall = Math.min(range, staticDistance);
    let hit: { id: string; distance: number; point?: Vec3 } | undefined;
    // Only melee needs the second, padded contact pass.
    const candidates: ShotTarget[] | undefined = melee ? [] : undefined;
    let scratch: Aabb | undefined;
    for (const player of this.state.players.values()) {
      if (!player.alive || (!sentryId && (player.id === ownerId || player.downed))) continue;
      const bounds = scratch ? writePlayerBounds(player, scratch) : playerBounds(player);
      if (candidates) candidates.push({ id: player.id, bounds });
      else scratch = bounds;
      const distance = rayBoxDistance(origin, direction, bounds);
      if (distance !== undefined && distance <= wall && (!hit || distance < hit.distance)) hit = { id: player.id, distance };
    }
    for (const target of this.sim.targets) {
      if (!target.alive) continue;
      const bounds = targetBounds(target.x, target.z);
      candidates?.push({ id: target.def.id, bounds });
      const distance = rayBoxDistance(origin, direction, bounds);
      if (distance !== undefined && distance <= wall && (!hit || distance < hit.distance)) hit = { id: target.def.id, distance };
    }
    // Melee needs the entire unobstructed swing for the visual rig, not just the entry into its gameplay bounds.
    const reach = melee ? wall : Math.min(hit?.distance ?? range, wall);
    const boxHit = this.boxes?.castBox(origin, direction, reach);
    const device = this.sentries?.cast(origin, direction, reach, sentryId);
    const artillery = this.artilleryPhysics?.pick(origin, direction, reach);
    const unobstructed = Math.min(reach, boxHit?.distance ?? reach, device?.distance ?? reach, artillery?.distance ?? reach);
    const blocked = staticDistance <= range || !!boxHit || !!device || !!artillery;
    if (candidates) {
      if (hit && blocked && hit.distance >= unobstructed) hit = undefined;
      if (!hit) {
        for (const { id, bounds } of candidates) {
          const contact = paddedMeleeContact(origin, direction, bounds, PUNCH.contactRadius);
          if (!contact || contact.distance > unobstructed || (blocked && contact.distance === unobstructed) ||
              (hit && hit.distance <= contact.distance) || !this.canReachMeleeContact(origin, direction, contact.point, range)) continue;
          hit = { id, ...contact };
        }
      }
    }
    const distance = melee && hit ? hit.distance : unobstructed;
    if (melee && !hit) {
      if (boxHit && boxHit.distance === distance && boxHit.distance < staticDistance && (!device || boxHit.distance < device.distance) &&
          (!artillery || boxHit.distance < artillery.distance)) {
        this.boxes?.applyShotImpulse(boxHit.index, direction, PUNCH.propImpulse, ownerId);
      }
      const contact = blocked ? "surface" : "miss";
      this.broadcastPunchImpact(ownerId, origin, direction, distance, { contact });
      return { hit: contact === "surface", distance };
    }
    if (hit || blocked) finish?.(distance);
    if (!melee && artillery && artillery.distance <= Math.min(boxHit?.distance ?? reach, device?.distance ?? reach)) {
      this.fieldTools.damage(artillery.owner, rule.damage);
      return { hit: true, distance, material: "metal" };
    }
    if (!melee && device && device.distance <= (boxHit?.distance ?? reach)) {
      this.sentries?.damage(device.id, rule.damage);
      return { hit: true, distance, material: "metal" };
    }
    if (!melee && this.boxes && boxHit) {
      const result = this.boxes.applyShotImpulse(boxHit.index, direction, rule.boxImpulse, ownerId);
      const health = this.boxes.damageBox(boxHit.index, rule.damage, ownerId);
      client?.send(MESSAGES.boxHit, {
        id: this.boxes.boxId(boxHit.index),
        ...result,
        ...(health === undefined ? {} : { health }),
      } satisfies BoxHitMessage);
      const sandbox = this.boxes.sandbox;
      const material = sandbox.boxExplosives[boxHit.index] ? "metal"
        : solidMaterial(sandbox.boxMaterials[boxHit.index] ?? "", "wood");
      return { hit: true, distance, material };
    }
    if (!hit) {
      const rubble = this.rubble.cast(origin, direction, reach);
      if (rubble !== undefined && this.boxes) {
        this.damageRubble([[rubble, firearmBrickDamage(rule.damage)]], this.boxes);
        return { hit: true, distance, material: "concrete" };
      }
      const brick = this.firstBrickOnRay(origin, direction, reach);
      if (brick) {
        this.damageBricks([{ index: brick.index, damage: firearmBrickDamage(rule.damage) }], {
          x: origin.x + direction.x * brick.distance,
          y: origin.y + direction.y * brick.distance,
          z: origin.z + direction.z * brick.distance,
        }, BULLET_FRACTURE_STRENGTH, ownerId);
      }
      const part = brick && this.bricks.bricks[brick.index];
      const material = part?.kind === "pane" ? "glass" : solidMaterial(part?.materialId ?? "");
      return { hit: staticDistance <= range, distance, material: staticDistance <= range ? material : undefined };
    }

    if (melee) this.broadcastPunchImpact(ownerId, origin, direction, hit.distance,
      { contact: "actor", target: hit.id, direction, reach: unobstructed }, hit.point);
    else if (hit.id !== ownerId) this.broadcast(MESSAGES.weaponEffect, {
      kind: "firearm-impact", shooterId: sentryId ?? ownerId, target: hit.id, origin, direction,
      point: rayPoint(origin, direction, hit.distance),
    } satisfies WeaponEffectMessage);
    const strength = melee ? PUNCH.ragdollImpulse : SHOT_RAGDOLL_IMPULSE;
    const shotImpulse = { x: direction.x * strength, y: direction.y * strength + 2, z: direction.z * strength };
    const targetResult = this.sim.damage(hit.id, rule.damage);
    if (targetResult) {
      if (targetResult.killed) this.spawnTargetRagdoll(hit.id, shotImpulse);
      if (!targetResult.invincible) client?.send(MESSAGES.hit, {
        victim: hit.id,
        damage: rule.damage,
        health: targetResult.health,
        killed: targetResult.killed,
      } satisfies HitMessage);
      return { hit: true, distance };
    }
    const victim = this.state.players.get(hit.id);
    if (!victim || victim.id === ownerId) return { hit: true, distance };
    const allied = areAllies(victim.team, this.state.players.get(ownerId)?.team ?? 0);
    if (!allied) {
      const firearm = melee ? undefined : {
        point: rayPoint(origin, direction, hit.distance), direction, shooterId: sentryId ?? ownerId,
      };
      const damage = this.damagePlayer(victim, rule.damage, ownerId, damageBearing(-direction.x, -direction.z), firearm);
      client?.send(MESSAGES.hit, {
        victim: victim.id,
        damage: damage ?? rule.damage,
        health: victim.health,
        killed: false,
      } satisfies HitMessage);
    }
    return { hit: true, distance };
  }

  private canReachMeleeContact(origin: Vec3, aim: Vec3, point: Vec3, range: number): boolean {
    const x = point.x - origin.x, y = point.y - origin.y, z = point.z - origin.z;
    const distance = Math.hypot(x, y, z);
    if (distance > range || x * aim.x + y * aim.y + z * aim.z < 0) return false;
    if (distance === 0) return true;
    const direction = { x: x / distance, y: y / distance, z: z / distance };
    return nearestBlocker(origin, direction, this.shotBlockers) > distance &&
      !this.boxes?.castBox(origin, direction, distance) &&
      !this.sentries?.cast(origin, direction, distance) &&
      !this.artilleryPhysics?.pick(origin, direction, distance);
  }

  private broadcastPunchImpact(shooterId: string, origin: Vec3, direction: Vec3, distance: number,
    contact: { contact: "actor"; target: string; direction: Vec3; reach: number } | { contact: "surface" | "miss" },
    point = rayPoint(origin, direction, distance)): void {
    this.broadcast(MESSAGES.weaponEffect, { kind: "punch-impact", shooterId, origin, point, ...contact } satisfies WeaponEffectMessage);
  }

  private firstBrickOnRay(origin: Vec3, direction: Vec3, reach: number): { index: number; distance: number } | undefined {
    this.brickIndex ??= new RayIndex(this.brickColliders);
    return this.brickIndex.first(origin, direction, reach + 1e-6, index => this.bricks.isIntact(index));
  }

  /** Applies authoritative brick damage, tells clients where it came from and replicates the result. */
  damageBricks(hits: readonly BrickHit[], impact: Vec3, strength: number, ownerId?: string): BrickChange[] {
    if (this.mode === "base-destruction" && !this.canFight()) return [];
    const changes = this.runtimeMapPhysics?.applyDamage(hits) ?? this.bricks.applyDamages(hits);
    const attacker = ownerId ? this.state.players.get(ownerId) : undefined;
    if (attacker && this.mode === "base-destruction" && attacker.team) {
      const directDamage = new Map<number, number>();
      for (const hit of hits) {
        if (Number.isFinite(hit.damage) && hit.damage > 0) {
          directDamage.set(hit.index, (directDamage.get(hit.index) ?? 0) + hit.damage);
        }
      }
      for (const change of changes) {
        const team = this.runtimeMapPhysics ? this.runtimeMapPhysics.world.teamByBrick[change.index]
          : BASE_TEAM_BY_BRICK[change.index];
        if (team && team !== attacker.team) attacker.structureDamage = Math.min(Number.MAX_SAFE_INTEGER,
          attacker.structureDamage + Math.max(0, Math.min(directDamage.get(change.index) ?? 0, change.previous - change.value)));
      }
      attacker.contributionScore = contributionScore(attacker);
    }
    this.publishBrickChanges(changes, impact, strength);
    if (this.mode === "base-destruction") this.updateBaseIntegrity(changes);
    return changes;
  }

  private publishBrickChanges(changes: readonly BrickChange[], impact: Vec3, strength: number): void {
    if (changes.length === 0) return;
    const collapses = changes.flatMap(({ collapse }) => collapse ? [collapse] : []);
    this.broadcast(MESSAGES.fracture, {
      x: impact.x, y: impact.y, z: impact.z, strength, changes: [...changes],
      ...(collapses.length ? { collapses } : {}),
    } satisfies FractureMessage);
    for (const change of changes) {
      this.state.bricks.set(String(change.index), change.value);
      this.boxes?.setBrickIntact(change.index, change.value > 0);
    }
    if (changes.some((change) => change.value <= 0)) {
      this.refreshShotBlockers();
      if (this.boxes) this.rubble.schedule(changes, this.bricks.bricks, this.bricks.adjacency, this.boxes, strength);
      for (const [id, climb] of this.hqClimbers) {
        if (ladderClimbSupported(climb, (index) => this.bricks.isIntact(index))) continue;
        this.hqClimbers.delete(id);
        const player = this.state.players.get(id);
        if (player) this.clients.getById(id)?.send(MESSAGES.hqLadderPose, {
          x: player.x, y: player.y, z: player.z, mounted: false,
        } satisfies HqLadderPose);
      }
    }
  }

  private refreshShotBlockers(): void {
    const intact = this.bricks.bricks.filter((brick) => this.bricks.isIntact(brick.index)).map((brick) => this.brickColliders[brick.index]);
    const staticBlockers = this.mode === "base-destruction" && !this.runtimeMapPhysics ? this.staticBlockers.filter((_, index) => {
      const standing = baseStationStanding(BASE_AMMO_STATIONS[index], (brick) => this.bricks.isIntact(brick));
      this.boxes?.sandbox.setStaticColliderEnabled(index, standing);
      return standing;
    }) : this.staticBlockers;
    invalidateBlockers(this.shotBlockers);
    this.shotBlockers.splice(0, this.shotBlockers.length, ...staticBlockers,
      ...(this.runtimeMapPhysics?.refreshSupplyBlockers() ?? []), ...intact, ...this.rubble.blockers());
  }

  private damageRubble(hits: readonly [string, number][], boxes: BoxSim): void {
    let removed = false;
    for (const [id, damage] of hits) if (this.rubble.damage(id, damage, boxes)) {
      this.state.rubble.delete(id);
      removed = true;
    }
    if (removed) this.refreshShotBlockers();
  }

  private baseRemaining(team: number): number {
    return this.runtimeMapPhysics?.teamRemaining(team as 1 | 2) ??
      (team === 1 ? this.state.round.blueBase : this.state.round.redBase);
  }

  private restoreBaseIntegrity(): void {
    this.state.round.blueBaseTotal = this.runtimeMapPhysics?.teamTotal(1) ?? BASE_BRICK_IDS[1].length;
    this.state.round.redBaseTotal = this.runtimeMapPhysics?.teamTotal(2) ?? BASE_BRICK_IDS[2].length;
    this.state.round.blueBase = this.state.round.blueBaseTotal;
    this.state.round.redBase = this.state.round.redBaseTotal;
  }

  private updateBaseIntegrity(changes: readonly BrickChange[]): void {
    const round = this.state.round;
    if (this.runtimeMapPhysics && this.runtimeMapDefinition) {
      for (const team of TEAMS) {
        const key = team === 1 ? "blueBase" : "redBase";
        const total = this.runtimeMapPhysics.teamTotal(team);
        const remaining = this.runtimeMapPhysics.teamRemaining(team);
        if (!total || round[key] === 0) continue;
        round[key] = remaining;
        if (!baseShouldCollapse(remaining, total)) continue;
        round[key] = 0;
        const structures = this.runtimeMapDefinition.entities.filter((entity): entity is Extract<RuntimeMapEntity, { kind: "structure" }> =>
          entity.kind === "structure" && entity.team === team);
        const center = structures.length
          ? structures.reduce((sum, entity) => ({
            x: sum.x + entity.transform.position[0] / structures.length,
            y: sum.y + entity.transform.position[1] / structures.length,
            z: sum.z + entity.transform.position[2] / structures.length,
          }), { x: 0, y: 0, z: 0 })
          : { x: (this.runtimeMapDefinition.bounds.minX + this.runtimeMapDefinition.bounds.maxX) / 2,
            y: 0, z: (this.runtimeMapDefinition.bounds.minZ + this.runtimeMapDefinition.bounds.maxZ) / 2 };
        this.publishBrickChanges(this.runtimeMapPhysics.detachTeam(team), center, BLAST_FRACTURE_STRENGTH);
      }
      return;
    }
    const lost = { 1: 0, 2: 0 };
    for (const change of changes) {
      const team = BASE_TEAM_BY_BRICK[change.index];
      if (team !== undefined && this.bricks.bricks[change.index].kind !== "pane" && change.previous > 0 && change.value <= 0) lost[team]++;
    }
    for (const team of TEAMS) {
      if (!lost[team]) continue;
      const key = team === 1 ? "blueBase" : "redBase";
      const remaining = round[key] - lost[team];
      if (!baseShouldCollapse(remaining, BASE_BRICK_IDS[team].length)) {
        round[key] = remaining;
        continue;
      }
      round[key] = 0;
      const base = BASE_BRICKS.filter(({ index }) => BASE_TEAM_BY_BRICK[index] === team).map(({ index }) => index);
      this.publishBrickChanges(this.bricks.detach(base), BASE_CENTERS[team], BLAST_FRACTURE_STRENGTH);
    }
  }

  private evaluateBaseRound(): void {
    if (this.mode !== "base-destruction" || !this.canFight()) return;
    const standing = { 1: false, 2: false };
    for (const player of this.state.players.values()) {
      if (player.alive && !player.downed && (player.team === 1 || player.team === 2)) standing[player.team] = true;
    }
    const round = this.state.round;
    round.winner = baseRoundWinner(round.blueBase === 0 && !standing[1], round.redBase === 0 && !standing[2]);
    if (round.winner) this.freezeScoreboard();
  }

  private freezeScoreboard(): void {
    for (const player of this.state.players.values()) {
      const row = new ScoreboardPlayerState();
      Object.assign(row, scoreboardPlayer(player));
      this.state.finalScoreboard.set(player.id, row);
    }
  }

  private spawnRagdoll(id: string, kind: RagdollKind, feet: Vec3, yaw: number, impulse: Vec3, weaponSlot: RagdollWeaponSlot = 0): void {
    this.ragdolls.spawn(id, kind, {
      weaponSlot, x: feet.x, y: feet.y, z: feet.z, yaw,
      vx: 0, vy: 0, vz: 0, ix: impulse.x, iy: impulse.y, iz: impulse.z,
    });
  }

  private spawnTargetRagdoll(id: string, impulse: Vec3): void {
    const target = this.sim.targets.find((candidate) => candidate.def.id === id);
    if (target) this.spawnRagdoll(id, "target", { x: target.x, y: 0, z: target.z }, target.yaw, impulse, target.weaponSlot);
  }

  private canFight() {
    return (!this.round && this.mode !== "base-destruction") || (this.state.round.active && !this.state.round.winner);
  }

  /** Lethal damage incapacitates the player; bleed-out or early respawn completes death. */
  private damagePlayer(victim: PlayerState, damage: number, killerId: string, bearing?: number, firearm?: FirearmContact): number | undefined {
    const source = this.state.players.get(killerId);
    if ((!victim.bot && this.scenario.invincible) || !victim.alive || !this.canFight() || !Number.isFinite(damage) || damage <= 0 ||
      (source && source.id !== victim.id && areAllies(source.team, victim.team))) return;
    this.cancelRevivesFor(victim.id, "damaged");
    if (victim.downed) return;
    if (firearm) {
      const result = this.protection.resolve(victim, damage, firearm);
      damage = result.damage;
      if (result.knockoff) {
        this.broadcast(MESSAGES.weaponEffect, {
          kind: "helmet-knockoff", shooterId: firearm.shooterId, target: victim.id,
          direction: firearm.direction, ...result.knockoff,
        } satisfies WeaponEffectMessage);
      }
    }
    const previousHealth = victim.health;
    const wasDowned = damagePlayerState(victim, damage);
    const appliedDamage = previousHealth - victim.health;
    if (source && source.id !== victim.id && appliedDamage > 0) {
      source.damageDealt = Math.min(Number.MAX_SAFE_INTEGER, source.damageDealt + appliedDamage);
      if (wasDowned) source.kills += 1;
      source.contributionScore = contributionScore(source);
      const hits = this.lastHostileHits.get(victim.id) ?? new Map<string, number>();
      hits.set(source.id, Date.now());
      this.lastHostileHits.set(victim.id, hits);
    }
    if (bearing !== undefined && !victim.bot) {
      this.clients.find((client) => client.sessionId === victim.id)?.send(MESSAGES.damageBearing, bearing);
    }
    if (wasDowned) {
      const hits = this.lastHostileHits.get(victim.id);
      if (hits) {
        const cutoff = Date.now() - ASSIST_WINDOW_MS;
        for (const [id, hitAt] of hits) if (hitAt < cutoff) hits.delete(id);
      }
      this.boxes?.release(victim.id);
      this.medicalKits?.release(victim.id);
      this.ammoCrates?.release(victim.id);
      this.sentries?.release(victim.id);
      this.downedKillers.set(victim.id, killerId);
      this.cancelRevivesFor(victim.id);
      this.broadcast(MESSAGES.downed, {
        victim: victim.id, killer: killerId, bleedoutSeconds: BLEEDOUT_DURATION_SECONDS,
      } satisfies DownedMessage);
    }
    return damage;
  }

  private finishPlayerDeath(victim: PlayerState, killerId: string, impulse: Vec3 = { x: 0, y: 0, z: 0 }) {
    if (!finishDownedPlayerState(victim)) return;
    this.cancelRevivesFor(victim.id);
    for (const id of this.lastHostileHits.get(victim.id)?.keys() ?? []) {
      const assister = this.state.players.get(id);
      if (assister && id !== killerId && !areAllies(assister.team, victim.team)) {
        assister.assists = Math.min(0xffffffff, assister.assists + 1);
        assister.contributionScore = contributionScore(assister);
      }
    }
    this.lastHostileHits.delete(victim.id);
    this.hqClimbers.delete(victim.id);
    this.boxes?.setAlive(victim.id, false);
    this.spawnRagdoll(victim.id, "player", { x: victim.x, y: victim.y, z: victim.z }, victim.yaw, impulse);
    const killer = this.state.players.get(killerId);
    const selected = killer ? this.selectedWeapon.get(killerId) : undefined;
    const weapon = selected === undefined || selected < 0 ? undefined
      : selected === GRENADE_LAUNCHER_INDEX ? "GRENADE LAUNCHER"
      : selected === STICKY_BOMB_INDEX ? "STICKY BOMB"
      : (killer ? getWeaponDefinition(selected === 0 ? killer.primaryWeaponId : "sidekick")?.name : undefined);
    this.broadcast(MESSAGES.died, { victim: victim.id, killer: killerId, weapon } satisfies DiedMessage);
    const round = this.state.round.number;
    this.clock.setTimeout(() => {
      if (this.mode !== "base-destruction" || round === this.state.round.number) this.respawn(victim.id);
    }, RESPAWN_DELAY_SECONDS * 1000);
  }

  private sendReviveStatus(
    reviverId: string,
    victimId: string,
    active: boolean,
    progressSeconds: number,
    reason?: ReviveStatusMessage["reason"],
  ) {
    const client = this.clients.find((candidate) => candidate.sessionId === reviverId);
    client?.send(MESSAGES.reviveStatus, {
      victimId,
      active,
      progressSeconds,
      durationSeconds: REVIVE_DURATION_SECONDS,
      ...(reason ? { reason } : {}),
    } satisfies ReviveStatusMessage);
  }

  private startRevive(client: Client, message: { victimId: string }) {
    const victimId = typeof message?.victimId === "string" ? message.victimId : "";
    const reviver = this.state.players.get(client.sessionId);
    const victim = victimId ? this.state.players.get(victimId) : undefined;
    if (!this.canFight() || !reviver?.alive || reviver.downed || this.punches.has(client.sessionId)) {
      this.sendReviveStatus(client.sessionId, victimId, false, 0, "player-unavailable");
      return;
    }
    if (reviver.classId !== "medic") {
      this.sendReviveStatus(client.sessionId, victimId, false, 0, "medic-required");
      return;
    }
    if (!victim?.alive || !victim.downed || victim.id === reviver.id || (reviver.team !== 0 && !areAllies(reviver.team, victim.team))) {
      this.sendReviveStatus(client.sessionId, victimId, false, 0, "invalid-target");
      return;
    }
    const dx = reviver.x - victim.x;
    const dy = reviver.y - victim.y;
    const dz = reviver.z - victim.z;
    if (dx * dx + dy * dy + dz * dz > REVIVE_RANGE_METRES * REVIVE_RANGE_METRES) {
      this.sendReviveStatus(client.sessionId, victimId, false, 0, "out-of-range");
      return;
    }
    if (this.reviveTargets.get(reviver.id) === victim.id) return;
    this.cancelRevive(reviver.id, "released");
    this.reviveTargets.set(reviver.id, victim.id);
    this.reviveProgress.set(reviver.id, 0);
    this.sendReviveStatus(reviver.id, victim.id, true, 0);
  }

  private cancelRevive(
    reviverId: string,
    reason: NonNullable<ReviveStatusMessage["reason"]> = "released",
  ) {
    const victimId = this.reviveTargets.get(reviverId);
    if (!victimId) return;
    const progress = this.reviveProgress.get(reviverId) ?? 0;
    this.reviveTargets.delete(reviverId);
    this.reviveProgress.delete(reviverId);
    this.sendReviveStatus(reviverId, victimId, false, progress, reason);
  }

  private cancelRevivesFor(
    playerId: string,
    reason: NonNullable<ReviveStatusMessage["reason"]> = "damaged",
  ) {
    this.cancelRevive(playerId, reason);
    for (const [reviverId, victimId] of this.reviveTargets) {
      if (victimId === playerId) this.cancelRevive(reviverId, reason);
    }
  }

  private requestEarlyRespawn(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (!player || !canEarlyRespawnPlayer(player)) return;
    if (this.mode === "base-destruction" && (!this.canFight() || this.baseRemaining(player.team) === 0)) return;
    this.finishPlayerDeath(player, this.downedKillers.get(player.id) ?? "");
  }

  private tickPlayerLifecycle(deltaSeconds: number) {
    for (const player of this.state.players.values()) {
      if (!player.downed) continue;
      const expired = tickDownedPlayerState(player, deltaSeconds);
      player.bleedoutRemaining = Math.max(0, player.bleedoutRemaining);
      if (expired) {
        this.finishPlayerDeath(player, this.downedKillers.get(player.id) ?? "");
      }
    }
    for (const [reviverId, victimId] of this.reviveTargets) {
      const reviver = this.state.players.get(reviverId);
      const victim = this.state.players.get(victimId);
      if (!this.canFight() || !reviver?.alive || reviver.downed) {
        this.cancelRevive(reviverId, "player-unavailable");
        continue;
      }
      if (reviver.classId !== "medic") {
        this.cancelRevive(reviverId, "medic-required");
        continue;
      }
      if (!victim?.alive || !victim.downed || (reviver.team !== 0 && !areAllies(reviver.team, victim.team))) {
        this.cancelRevive(reviverId, "target-unavailable");
        continue;
      }
      const dx = reviver.x - victim.x;
      const dy = reviver.y - victim.y;
      const dz = reviver.z - victim.z;
      if (dx * dx + dy * dy + dz * dz > REVIVE_RANGE_METRES * REVIVE_RANGE_METRES) {
        this.cancelRevive(reviverId, "out-of-range");
        continue;
      }
      const progress = (this.reviveProgress.get(reviverId) ?? 0) + deltaSeconds;
      if (progress >= REVIVE_DURATION_SECONDS) {
        if (revivePlayerState(victim)) {
          const attackerId = this.downedKillers.get(victim.id);
          const attacker = attackerId && attackerId !== victim.id ? this.state.players.get(attackerId) : undefined;
          this.downedKillers.delete(victim.id);
          if (attacker) {
            attacker.revivedEnemyDowns += 1;
            attacker.contributionScore = contributionScore(attacker);
          }
          this.lastHostileHits.delete(victim.id);
          reviver.revives = Math.min(0xffffffff, reviver.revives + 1);
          reviver.contributionScore = contributionScore(reviver);
          this.broadcast(MESSAGES.revived, {
            victim: victim.id, reviver: reviver.id, health: REVIVE_HEALTH,
          } satisfies RevivedMessage);
          this.cancelRevive(reviverId, "completed");
        } else {
          this.cancelRevive(reviverId, "target-unavailable");
        }
      } else {
        this.reviveProgress.set(reviverId, progress);
        this.sendReviveStatus(reviverId, victimId, true, progress);
      }
    }
  }

  private get standardTraining(): boolean {
    return this.mode === "range" && !this.runtimeMapDefinition && this.scenario.id === DEFAULT_DEVELOPMENT_SCENARIO;
  }

  /** Host controls are available in the official range and imported Training Range sessions. */
  private get trainingControlsEnabled(): boolean {
    return this.mode === "range" && (this.standardTraining || !!this.runtimeMapDefinition);
  }

  private handleTrainingAction(client: Client, input: unknown): void {
    const notice = (text: string) => client.send(MESSAGES.sparringNotice, text);
    if (!isTrainingAction(input)) {
      notice("Invalid Training Range action.");
      return;
    }
    if (input.kind === "switch-team") {
      const player = this.state.players.get(client.sessionId);
      if (!this.trainingControlsEnabled || !player || player.bot || this.dropped.has(player.id)) return;
      if (!player.alive || player.downed) {
        notice("You can switch teams when you are standing.");
        return;
      }
      if (player.team === input.team) return;
      this.cancelRevivesFor(player.id);
      this.lastHostileHits.delete(player.id);
      for (const hits of this.lastHostileHits.values()) hits.delete(player.id);
      for (const [key, spot] of this.spots) {
        if (spot.observer === player.id || spot.targetId === player.id) this.spots.delete(key);
      }
      player.team = input.team;
      return;
    }
    if (!this.trainingControlsEnabled || client.sessionId !== this.state.training.host) {
      notice("Only the Training Range host can change the range.");
      return;
    }
    if (input.kind === "freeze") { this.state.training.frozen = input.frozen; return; }
    if (input.kind === "clear") {
      for (const id of this.bots.keys()) {
        this.bots.delete(id);
        this.removeActor(id);
      }
      for (const { id } of TRAINING_BARRELS) {
        const index = this.boxes?.indexOf(id) ?? -1;
        if (index >= 0) this.boxes?.setTrainingBarrel(index);
      }
      this.state.training.mirror = false;
      this.state.training.revision++;
      notice("Training actors and spawned barrels cleared.");
      return;
    }
    const player = this.state.players.get(client.sessionId);
    if (!player?.alive || player.downed || !this.sentries) { notice("Stand up before placing an item."); return; }
    const { origin } = this.toolRay(player);
    const footprint = trainingHalfExtents(input.item);
    const placement = input.point
      ? { point: input.point, reason: this.sentries.validatePlacement(origin, input.point, 0, undefined, player.id, footprint) }
      : { point: this.sentries.findOpenPlacementAhead(origin, player.yaw, player.id,
        footprint, TRAINING_SPAWN_CLEARANCE, point => this.trainingSpotOccupied(point)), reason: undefined };
    if (placement.reason) { notice(`Cannot place here: ${placement.reason}.`); return; }
    if (!placement.point) { notice("No clear space ahead. Move or turn to place more items."); return; }
    const failure = this.spawnTrainingItem(input.item, placement.point, input.classId);
    if (failure) notice(failure);
  }

  private trainingSpotOccupied(point: Vec3): boolean {
    for (const actor of this.state.players.values()) {
      if (actor.alive && Math.abs(actor.y - point.y) < EYE_HEIGHT &&
        Math.hypot(actor.x - point.x, actor.z - point.z) < TRAINING_SPAWN_CLEARANCE - 1e-6) return true;
    }
    return false;
  }

  private spawnTrainingItem(item: TrainingSpawn, point: Vec3, classId?: SoldierClassId): string | undefined {
    if (this.trainingSpotOccupied(point)) return "That spot is occupied.";
    if (item === "mirror") {
      Object.assign(this.state.training, { mirror: true, mirrorX: point.x, mirrorY: point.y, mirrorZ: point.z });
      return;
    }
    if (item === "wooden-barrel" || item === "explosive-barrel") {
      const boxes = this.boxes;
      if (!boxes) throw new Error("Training Range physics is not initialized");
      const kind = item === "wooden-barrel" ? "wooden" : "explosive";
      const index = TRAINING_BARRELS.filter(box => box.barrel === kind).map(box => boxes.indexOf(box.id))
        .find(index => index >= 0 && !boxes.sandbox.bodies[index].isEnabled());
      if (index === undefined) return `Too many ${kind} barrels. Clear the range to make room.`;
      boxes.setTrainingBarrel(index, point);
      boxes.sandbox.world.propagateModifiedBodyPositionsToColliders();
      return;
    }
    if (this.bots.size >= TRAINING_LIMITS.soldiers) return `Training Range supports up to ${TRAINING_LIMITS.soldiers} bots.`;
    if (!this.trainingCombat) {
      this.trainingCombat = true;
      for (const actor of this.state.players.values()) if (!actor.bot && actor.team === 0) actor.team = 1;
    }
    const chosen = classId ?? SOLDIER_CLASSES[Math.floor(Math.random() * SOLDIER_CLASSES.length)].id;
    this.addBot(item === "teammate" ? 1 : 2, point, chosen, item === "standing-enemy");
  }

  private seedTrainingRange(): void {
    const points = [
      { x: 4, y: 0, z: 12 }, { x: 7, y: 0, z: 10 }, { x: 10, y: 0, z: 8 },
      { x: 7, y: 0, z: 14 }, { x: 11, y: 0, z: 13 }, { x: -7, y: 0, z: 10 },
      { x: -10, y: 0, z: 12 }, { x: -10, y: 0, z: 8 }, { x: 2, y: 0, z: 14 },
    ];
    for (let i = points.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    for (const item of TRAINING_STARTER) {
      const index = points.findIndex(point =>
        !this.sentries?.validatePlacement({ ...point, y: 2 }, point, 0, undefined, undefined, trainingHalfExtents(item)));
      if (index >= 0) {
        const [point] = points.splice(index, 1);
        const reason = this.spawnTrainingItem(item, point);
        if (reason) console.warn(`Could not seed Training Range ${item}: ${reason}`);
      } else {
        console.warn(`Could not seed Training Range ${item}: no clear placement`);
      }
    }
  }

  private addBot(team: Team, spawn: Vec3, classId: SoldierClassId = "assault", standing = false): void {
    const id = `sparring-${++this.botSequence}`;
    const actor = new PlayerState();
    const target = this.runtimeTeamTarget(team);
    const yaw = target
      ? Math.atan2(target.x - spawn.x, spawn.z - target.z)
      : this.mode === "base-destruction" ? baseSpawnYaw(team) : team === 1 ? 0 : Math.PI;
    Object.assign(actor, spawn, { id, team, bot: true, yaw });
    this.addActor(actor);
    const loadout = getDefaultSoldierLoadout(classId);
    this.applyLoadout(actor, { ...loadout, toolOptionIds: [...loadout.defaultToolOptionIds] });
    this.actorSpawns.set(id, spawn);
    const reactionOffset = ((this.botSequence - 1) % BOT.maxBots) * BOT.reactionStaggerSeconds;
    this.bots.set(id, { brain: this.botBrain(actor, reactionOffset), reactionOffset, standing });
  }

  private get objectiveSpawns(): Readonly<Record<Team, readonly SpawnPoint[]>> | undefined {
    if (this.runtimeMapPhysics && this.mode !== "range") return {
      1: eligibleSpawnPoints(this.runtimeMapPhysics.world.spawnPoints, { kind: "player", team: 1 }),
      2: eligibleSpawnPoints(this.runtimeMapPhysics.world.spawnPoints, { kind: "player", team: 2 }),
    };
    if (this.mode === "base-destruction") return {
      1: makeSpawnPoints("base-team-1", "team-1", BASE_SPAWNS[1]),
      2: makeSpawnPoints("base-team-2", "team-2", BASE_SPAWNS[2]),
    };
    if (this.mode === "checkpoint") return {
      1: makeSpawnPoints("checkpoint-team-1", "team-1", CHECKPOINT_SPAWNS[1]),
      2: makeSpawnPoints("checkpoint-team-2", "team-2", CHECKPOINT_SPAWNS[2]),
    };
  }

  private objectiveSlotOccupant(spawn: SpawnPoint): PlayerState | undefined {
    for (const [id, point] of this.actorSpawns) {
      if (point === spawn.position) return this.state.players.get(id);
    }
  }

  private canSpawnInObjectiveSlot(team: Team): boolean {
    return !this.state.round.winner && (this.mode !== "base-destruction" || this.baseRemaining(team) > 0);
  }

  private fillRuntimeTrainingBots(): void {
    if (!this.runtimeMapPhysics || this.mode !== "range") return;
    const spawns = this.runtimeMapPhysics.world.spawnPoints.filter((spawn) => spawn.assignment === "bot-only")
      .slice(0, RUNTIME_MAP_LIMITS.maxBots);
    for (const spawn of spawns) {
      if (this.objectiveSlotOccupant(spawn)) continue;
      this.addBot(spawn.botTeam ?? RUNTIME_MAP_DEFAULTS.trainingBotTeam, spawn.position, spawn.botClassId ?? RUNTIME_MAP_DEFAULTS.trainingBotClassId);
    }
  }

  private fillObjectiveBotSlots(spawns: Readonly<Record<Team, readonly SpawnPoint[]>>): void {
    for (const team of TEAMS) {
      if (!this.canSpawnInObjectiveSlot(team)) continue;
      let spawned = [...this.bots.keys()].filter((id) => this.state.players.get(id)?.team === team).length;
      const limit = this.runtimeMapPhysics ? RUNTIME_MAP_LIMITS.maxBotsPerTeam : spawns[team].length;
      for (const spawn of eligibleSpawnPoints(spawns[team], { kind: "bot", team })) {
        if (spawned >= limit) break;
        if (!this.objectiveSlotOccupant(spawn)) {
          this.addBot(team, spawn.position);
          spawned += 1;
        }
      }
    }
  }

  private assignObjectiveSlot(player: PlayerState, spawns: Readonly<Record<Team, readonly SpawnPoint[]>>): void {
    const humans = { 1: 0, 2: 0 };
    for (const actor of this.state.players.values()) {
      if (!actor.bot && (actor.team === 1 || actor.team === 2)) humans[actor.team]++;
    }
    const team = !this.host || humans[1] < humans[2] ? 1 : 2;
    const replaceable = eligibleSpawnPoints(spawns[team], { kind: "player", team }).map((spawn) => ({ spawn, occupant: this.objectiveSlotOccupant(spawn) }));
    const slot = replaceable.find(({ occupant }) => !occupant) ??
      replaceable.find(({ occupant }) => occupant?.bot && (!occupant.alive || occupant.downed)) ??
      replaceable.find(({ occupant }) => occupant?.bot);
    if (!slot) throw new Error(`Missing replaceable ${this.mode} slot`);
    if (slot.occupant) {
      this.bots.delete(slot.occupant.id);
      this.removeActor(slot.occupant.id);
    }
    const alive = this.canSpawnInObjectiveSlot(team);
    const target = this.runtimeTeamTarget(team);
    const yaw = target
      ? Math.atan2(target.x - slot.spawn.position.x, slot.spawn.position.z - target.z)
      : this.mode === "base-destruction" ? baseSpawnYaw(team) : team === 1 ? 0 : Math.PI;
    Object.assign(player, slot.spawn.position, { team, alive, health: alive ? PLAYER_MAX_HEALTH : 0, yaw });
    this.actorSpawns.set(player.id, slot.spawn.position);
    if (!this.host) this.state.round.host = this.host = player.id;
  }

  private runtimeTeamTarget(team: Team): Vec3 | undefined {
    if (!this.runtimeMapDefinition) return undefined;
    if (this.mode === "checkpoint") {
      const objective = this.runtimeMapDefinition.entities.find((entity) => entity.kind === "objective");
      if (objective) return { x: objective.position[0], y: objective.position[1], z: objective.position[2] };
    }
    if (this.mode === "base-destruction") {
      const structures = this.runtimeMapDefinition.entities.filter((entity): entity is Extract<RuntimeMapEntity, { kind: "structure" }> =>
        entity.kind === "structure" && entity.team === (team === 1 ? 2 : 1));
      if (structures.length) return structures.reduce((sum, entity) => ({
        x: sum.x + entity.transform.position[0] / structures.length,
        y: sum.y + entity.transform.position[1] / structures.length,
        z: sum.z + entity.transform.position[2] / structures.length,
      }), { x: 0, y: 0, z: 0 });
    }
    return {
      x: (this.runtimeMapDefinition.bounds.minX + this.runtimeMapDefinition.bounds.maxX) / 2,
      y: 0,
      z: (this.runtimeMapDefinition.bounds.minZ + this.runtimeMapDefinition.bounds.maxZ) / 2,
    };
  }

  private botBrain(actor: PlayerState, reactionOffset: number): SparringBrain {
    const team = actor.team === 2 ? 2 : 1;
    const spawn = this.actorSpawns.get(actor.id) ?? actor;
    const target = this.runtimeTeamTarget(team);
    const route = this.runtimeMapDefinition && target
      ? [spawn, target]
      : this.mode === "base-destruction" ? baseBotRoute(team, spawn.x)
      : this.mode === "checkpoint" ? CHECKPOINT_ROUTES[team][spawn.x < 0 ? 0 : 1] : SPARRING_PATROL;
    return new SparringBrain(route, reactionOffset);
  }

  private visibleOpponent(actor: PlayerState, players: readonly PlayerState[]): { id: string; point: Vec3 } | undefined {
    const origin = { x: actor.x, y: actor.y + EYE_HEIGHT, z: actor.z };
    let nearest: number = BOT.visionRange;
    let seen: { id: string; point: Vec3 } | undefined;
    for (const opponent of players) {
      if (opponent.id === actor.id || !opponent.alive || opponent.downed || areAllies(actor.team, opponent.team)) continue;
      const point = { x: opponent.x, y: opponent.y + (opponent.crouching ? 0.85 : 1.28), z: opponent.z };
      const x = point.x - origin.x, y = point.y - origin.y, z = point.z - origin.z;
      const distance = Math.hypot(x, y, z);
      if (distance < 1e-4 || distance >= nearest) continue;
      if (this.hiddenInGrass(opponent, distance, origin.y)) continue;
      const direction = { x: x / distance, y: y / distance, z: z / distance };
      if ((Math.sin(actor.yaw) * x - Math.cos(actor.yaw) * z) < Math.hypot(x, z) * Math.cos(BOT.visionHalfAngleRadians)) continue;
      if (nearestBlocker(origin, direction, this.shotBlockers) < distance || this.boxes?.castBox(origin, direction, distance)) continue;
      nearest = distance;
      seen = { id: opponent.id, point };
    }
    return seen;
  }

  private tickSparring(delta: number, players: readonly PlayerState[]): void {
    if (this.bots.size === 0 || !this.canFight() || (this.trainingControlsEnabled && this.state.training.frozen)) return;
    const step = Math.min(delta, BOT.maxTickSeconds);
    this.moveBots(step);
    this.decisionElapsed += step;
    if (this.decisionElapsed < BOT.updateIntervalSeconds) return;
    const elapsed = this.decisionElapsed;
    this.decisionElapsed = 0;
    for (const [id, bot] of this.bots) {
      const actor = this.state.players.get(id);
      const inventory = this.firearmAmmo.get(id);
      if (!actor?.alive || actor.downed || bot.standing || !inventory || !this.boxes) continue;
      const visible = this.visibleOpponent(actor, players);
      const leader = this.standardTraining ? this.state.players.get(this.state.training.host) : undefined;
      const objective = this.runtimeMapDefinition?.entities.find((entity) => entity.kind === "objective");
      const objectivePosition = objective?.kind === "objective" ? objective.position : undefined;
      const pointX = objectivePosition?.[0] ?? CHECKPOINT_POINT.x;
      const pointZ = objectivePosition?.[2] ?? CHECKPOINT_POINT.z;
      const pointRadius = objective?.kind === "objective" ? objective.radius : CHECKPOINT_POINT.radius;
      const point = this.mode === "checkpoint" && Math.hypot(actor.x - pointX, actor.z - pointZ) < pointRadius
        ? { x: pointX + (actor.team === 1 ? -CHECKPOINT_RULES.botApproachOffset : CHECKPOINT_RULES.botApproachOffset), y: 0, z: pointZ } : undefined;
      const goal = point ?? (this.standardTraining && actor.team === 1 && leader?.alive && !leader.downed && leader.team === actor.team
        ? { x: leader.x - BOT.followDistance * Math.sin(leader.yaw), y: leader.y, z: leader.z + BOT.followDistance * Math.cos(leader.yaw) } : undefined);
      const intent = bot.brain.step({ delta: elapsed, self: actor, visible, goal, advanceWhileEngaging: this.mode === "checkpoint" });
      bot.move = intent.move;
      const look = intent.aim;
      if (look && Math.hypot(look.x - actor.x, look.z - actor.z) > 0.05) {
        actor.yaw = Math.atan2(look.x - actor.x, actor.z - look.z);
        actor.pitch = Math.atan2(look.y - actor.y - EYE_HEIGHT, Math.hypot(look.x - actor.x, look.z - actor.z));
      }
      actor.aiming = intent.aim !== undefined;
      this.boxes.setPose(id, actor);
      const weapon = inventory.getActive();
      if (weapon.ammo === 0) inventory.startReload();
      if (intent.fire && visible && weapon.ammo > 0) {
        const origin = { x: actor.x, y: actor.y + EYE_HEIGHT, z: actor.z };
        const direction = { x: Math.sin(actor.yaw) * Math.cos(actor.pitch), y: Math.sin(actor.pitch), z: -Math.cos(actor.yaw) * Math.cos(actor.pitch) };
        const { point } = visible;
        const reach = Math.hypot(point.x - origin.x, point.y - origin.y, point.z - origin.z);
        const safeLane = players.every((other) => {
          if (other.id === id || !other.alive || !areAllies(actor.team, other.team)) return true;
          const next = rayBoxDistance(origin, direction, playerBounds(other));
          return next === undefined || next > reach;
        });
        if (safeLane) this.fireShot(id, { weapon: 0, origin, direction });
      }
    }
  }

  private tickCheckpoint(delta: number, players: readonly PlayerState[]): void {
    if (!this.round || !this.canFight()) return;
    const previous = this.round.snapshot();
    const { owner, contested, scores, winner, capturingTeam, captureProgress } = this.round.step(delta, players);
    if (owner && !contested) {
      const earned = scores[owner] - previous.scores[owner];
      const captured = previous.owner !== owner;
      if (earned > 0 || captured) {
        const occupants = players.filter(player => player.team === owner && this.round?.occupiesPoint(player));
        for (const player of occupants) {
          player.objectivePoints += earned / occupants.length;
          if (captured) player.captures += 1;
          player.contributionScore = contributionScore(player);
        }
      }
    }
    Object.assign(this.state.round, { owner, contested, blue: scores[1], red: scores[2], winner, capturingTeam, captureProgress });
    if (winner && !this.checkpointResult) {
      this.freezeScoreboard();
      this.checkpointResult = {
        round: this.state.round.number, winner, blue: scores[1], red: scores[2],
        players: Array.from(this.state.finalScoreboard.values(), scoreboardPlayer),
      };
      this.broadcast(MESSAGES.checkpointResult, this.checkpointResult);
    }
  }

  private moveBots(delta: number): void {
    if (!this.boxes) return;
    for (const [id, bot] of this.bots) {
      const actor = this.state.players.get(id);
      if (!actor?.alive || actor.downed || bot.standing) continue;
      const x = (bot.move?.x ?? actor.x) - actor.x, z = (bot.move?.z ?? actor.z) - actor.z;
      const length = Math.hypot(x, z);
      const walking = length >= 0.05;
      const walkSpeed = PLAYER_MOVEMENT_TUNING.walkSpeed * BOT.walkSpeedScale;
      const speed = actor.swimming ? Math.min(walkSpeed, WATER_MOVEMENT.swimSpeed) : walkSpeed;
      const scale = walking ? Math.min(1, speed * delta / length) : 0;
      const horizontal = separateFromHostiles(actor, { x: x * scale, z: z * scale }, delta, this.state.players.values());
      if (horizontal.x === 0 && horizontal.z === 0 && (this.mode !== "base-destruction" || actor.y <= 0.02)) continue;
      const feet = this.boxes.moveSoldier(id, { ...horizontal, y: actor.swimming ? 0 : -delta });
      if (!feet) continue;
      Object.assign(actor, feet);
      if (walking && !actor.aiming) {
        const difference = Math.atan2(x, -z) - actor.yaw;
        const angle = Math.atan2(Math.sin(difference), Math.cos(difference));
        const turn = BOT.walkTurnRadiansPerSecond * delta;
        actor.yaw += Math.max(-turn, Math.min(turn, angle));
        actor.pitch = 0;
      }
      this.boxes.setPose(id, actor);
    }
  }

  private tickWater(deltaMs: number): void {
    const map = this.runtimeMapDefinition;
    if (!map?.waterBodies?.length) return;
    this.state.waterTimeMs += Math.max(0, Math.round(deltaMs));
    const dt = Math.min(0.1, Math.max(0, deltaMs / 1000));
    const now = Date.now();
    for (const player of this.state.players.values()) {
      const id = player.id;
      if (!player.alive || player.downed || this.hqClimbers.has(id) || this.fieldTools.operatedBy(id)) {
        player.swimming = false;
        this.swimInputs.delete(id);
        continue;
      }
      this.water.sample(map, player, this.state.waterTimeMs / 1000);
      const wasSwimming = player.swimming;
      player.swimming = this.water.swimming;
      if (!player.swimming) {
        if (wasSwimming) player.verticalVelocity = 0;
        continue;
      }
      const input = now - (this.lastPoseAt.get(id) ?? 0) < 350 ? this.swimInputs.get(id) ?? 0 : 0;
      const speed = this.water.velocity(player.y, wasSwimming ? player.verticalVelocity : 0, input, dt);
      player.grounded = false;
      player.verticalVelocity = speed;
      if (!this.boxes || !dt) continue;
      const feet = { x: player.x, y: player.y, z: player.z };
      this.boxes.teleportPlayer(id, feet);
      const moved = this.boxes.moveSoldier(id, { x: 0, y: speed * dt, z: 0 });
      if (moved) {
        player.y = moved.y;
        this.boxes.setPose(id, player);
      }
    }
  }

  private tick(deltaMs: number) {
    this.tickWater(deltaMs);
    this.tickPunches(deltaMs / 1000);
    const now = Date.now();
    for (const [key, spot] of this.spots) if (spot.expiresAt <= now) this.spots.delete(key);
    this.tickPlayerLifecycle(deltaMs / 1000);
    this.tickRepairs();
    for (const [id, inventory] of this.firearmAmmo) {
      const player = this.state.players.get(id);
      const selected = this.selectedWeapon.get(id) ?? 0;
      if (player?.alive && !player.downed && selected >= 0 && selected < PERSONAL_WEAPONS.length) {
        const reloading = inventory.getActive().reloadTimer > 0;
        inventory.update(deltaMs / 1000);
        if (reloading && inventory.getActive().reloadTimer === 0) this.sendInventory(id);
      }
    }
    const players = [...this.state.players.values()];
    if (this.canFight()) this.stepFirearmProjectiles(deltaMs / 1000);
    else this.firearmProjectiles.clear();
    this.tickSparring(deltaMs / 1000, players);
    for (const player of players) {
      const weapon = this.firearmAmmo.get(player.id)?.getActive();
      player.climbing = this.hqClimbers.has(player.id);
      player.reloadDuration = player.alive && !player.downed && weapon && weapon.reloadTimer > 0 ? weapon.reloadTime : 0;
    }
    this.tickCheckpoint(deltaMs / 1000, players);
    this.tickFieldTools(deltaMs / 1000, players);
    const boxes = this.boxes;
    this.sim.update(
      deltaMs / 1000,
      players,
      (playerId, damage, targetId, bearing) => {
        const victim = this.state.players.get(playerId);
        if (victim) this.damagePlayer(victim, scaleBotDamage(damage, this.botDifficulty.get(playerId) ?? 10), targetId, bearing);
      },
      boxes && {
        cast: (origin, direction, distance, radius) => boxes.castProjectileBox(origin, direction, distance, radius),
        impact: (index, direction, impulse) => {
          boxes.sandbox.bodies[index].applyImpulse({
            x: direction.x * impulse,
            y: direction.y * impulse,
            z: direction.z * impulse,
          }, true);
        },
      },
      this.shotBlockers,
      (position, owner) => {
        boxes?.applyBlastImpulse(position, owner);
        this.applyExplosion(position, owner, undefined, undefined, "launcher");
      },
    );
    this.tickBoxes(deltaMs / 1000);
    if (boxes) {
      const { added, removed } = this.rubble.step(deltaMs / 1000, boxes);
      for (const id of removed) this.state.rubble.delete(id);
      for (const [id, chunk] of added) this.state.rubble.set(id, new RubbleNetState(chunk));
      if (added.length || removed.length) this.refreshShotBlockers();
    }
    for (const target of this.sim.targets) {
      const synced = this.state.targets.get(target.def.id);
      if (!synced) continue;
      if (target.alive) this.ragdolls.remove(target.def.id);
      synced.x = target.x;
      synced.z = target.z;
      synced.weaponSlot = target.weaponSlot;
      synced.yaw = target.yaw;
      synced.pitch = target.pitch;
      synced.aiming = target.aiming;
      synced.health = target.health;
      synced.alive = target.alive;
    }
    const live = new Set<string>();
    for (const bullet of [...this.sentryProjectiles.snapshots(), ...this.artilleryShells.snapshots()]) {
      live.add(bullet.id);
      let synced = this.state.projectiles.get(bullet.id);
      if (!synced) {
        synced = new ProjectileNetState();
        this.state.projectiles.set(bullet.id, synced);
      }
      Object.assign(synced, bullet);
    }
    for (const projectile of this.sim.projectiles) {
      live.add(projectile.id);
      let synced = this.state.projectiles.get(projectile.id);
      if (!synced) {
        synced = new ProjectileNetState();
        synced.id = projectile.id;
        this.state.projectiles.set(projectile.id, synced);
      }
      const { x, y, z, dx, dy, dz, kind } = projectile;
      Object.assign(synced, kind === "impactGrenade"
        ? launcherRoundSnapshot(projectile.shooter, projectile, { x: dx, y: dy, z: dz })
        : { ...launcherRoundSnapshot(projectile.shooter, projectile, { x: dx, y: dy, z: dz }), kind });
    }
    for (const id of [...this.state.projectiles.keys()]) {
      if (!live.has(id)) this.state.projectiles.delete(id);
    }
  }

  /** Shared blast outcome for player explosives and target-carried impact grenades. */
  private applyExplosion(
    position: Vec3, owner: string, sourceCollider?: number, impulseMultiplier = 1,
    blastSource: BlastSource = "standard",
  ): void {
    const boxes = this.boxes;
    if (!boxes) throw new Error("Cannot apply an explosion before physics initialization");

      const visualPreset = blastSource === "barrel" || blastSource === "launcher" ? blastSource : undefined;
      this.broadcast(MESSAGES.explosion, {
        ...position, impulseMultiplier, ...(visualPreset ? { visualPreset } : {}),
      } satisfies ExplosionMessage);
      const structuralMultiplier = STRUCTURAL_BLAST_MULTIPLIERS[blastSource];
      const brickHits = brickBlastHits(position, this.bricks,
        (index, point) => boxes.brickBlastExposed(position, index, point, sourceCollider),
        structuralMultiplier);
      const rubbleHits = this.rubble.blastHits(position, boxes, sourceCollider, structuralMultiplier);
      const client = this.clients.find((candidate) => candidate.sessionId === owner);
      const blastImpulse = (point: Vec3, strength: number): Vec3 => {
        const x = point.x - position.x;
        const z = point.z - position.z;
        const length = Math.hypot(x, z) || 1;
        const force = BLAST_RAGDOLL_IMPULSE * strength * impulseMultiplier;
        return { x: (x / length) * force, y: force * 0.6, z: (z / length) * force };
      };
      for (const target of this.sim.targets) {
        if (!target.alive) continue;
        const point = { x: target.x, y: 1.07, z: target.z };
        const strength = boxes.blastStrength(position, point, undefined, sourceCollider);
        if (strength <= 0) continue;
        const damage = Math.max(1, Math.round(100 * strength));
        const result = this.sim.damage(target.def.id, damage);
        if (result?.killed) this.spawnTargetRagdoll(target.def.id, blastImpulse(point, strength));
        if (result && !result.invincible && client) client.send(MESSAGES.hit, { victim: target.def.id, damage, ...result } satisfies HitMessage);
      }
      for (const player of this.state.players.values()) {
        const source = this.state.players.get(owner);
        if (!player.alive || (source && source.id !== player.id && areAllies(source.team, player.team))) continue;
        const point = { x: player.x, y: player.y + 0.86, z: player.z };
        const strength = boxes.blastStrength(position, point, undefined, sourceCollider);
        if (strength <= 0) continue;
        const rawDamage = Math.max(1, Math.round(100 * strength));
        const damage = owner.startsWith("target-")
          ? scaleBotDamage(rawDamage, this.botDifficulty.get(player.id) ?? 10)
          : rawDamage;
        if (damage === 0) continue;
        this.damagePlayer(player, damage, owner, damageBearing(position.x - player.x, position.z - player.z));
        if (client && player.id !== owner) {
          client.send(MESSAGES.hit, { victim: player.id, damage, health: player.health, killed: false } satisfies HitMessage);
        }
      }
      for (const sentry of this.sentries?.snapshots() ?? []) {
        const strength = boxes.blastStrength(position, sentry, undefined, this.sentries?.colliderHandle(sentry.id), sourceCollider);
        if (strength > 0) this.sentries?.damage(sentry.id, Math.max(1, Math.round(100 * strength)));
      }
      for (const [deviceOwner, device] of this.fieldTools.entries()) {
        const strength = boxes.blastStrength(position, { ...device, y: device.y + FIELD_TOOLS[device.kind].height / 2 },
          undefined, this.artilleryPhysics?.collider(deviceOwner), sourceCollider);
        if (strength > 0) this.fieldTools.damage(deviceOwner, Math.max(1, Math.round(100 * strength)));
      }
      if (brickHits.length) this.damageBricks(brickHits, position, BLAST_FRACTURE_STRENGTH * impulseMultiplier, owner);
      this.damageRubble(rubbleHits, boxes);
  }

  private waterEntry(from: Vec3, to: Vec3, shooterId: string, strength: number | "launcher"): boolean {
    const point = waterContact(this.runtimeMapDefinition, from, to, this.state.waterTimeMs / 1000);
    if (!point) return false;
    this.broadcast(MESSAGES.weaponEffect, { kind: "water-entry", shooterId, point, strength } satisfies WeaponEffectMessage);
    return true;
  }

  private stepFirearmProjectiles(delta: number): void {
    this.firearmProjectiles.step(delta, (bullet, origin, direction, reach, finish) => {
      const ground = direction.y < 0 && origin.y >= 0 ? -origin.y / direction.y : Infinity;
      const floorHit = ground <= reach &&
        Math.abs(origin.x + direction.x * ground) <= GROUND_HALF_EXTENT &&
        Math.abs(origin.z + direction.z * ground) <= GROUND_HALF_EXTENT;
      let travel = floorHit ? ground : reach;
      const result = this.resolveFirearmRay(origin, direction, travel, bullet, bullet.shooterId,
        this.clients.find(client => client.sessionId === bullet.shooterId), undefined, distance => {
          travel = distance;
          finish(distance);
        });
      if (!bullet.splashed && this.runtimeMapDefinition?.waterBodies?.length) {
        bullet.splashed = this.waterEntry(origin, rayPoint(origin, direction, travel), bullet.shooterId, bullet.damage);
      }
      if (!bullet.groundEffect) {
        const point = rayPoint(origin, direction, travel);
        const contact = groundCrossing(this.runtimeMapDefinition, origin, point, this.state.waterTimeMs / 1000)
          ?? (result.material && { point, material: result.material });
        if (contact) {
          this.broadcast(MESSAGES.weaponEffect, { kind: "surface-impact", shooterId: bullet.shooterId,
            ...contact, direction, damage: bullet.damage } satisfies WeaponEffectMessage);
          bullet.groundEffect = true;
        }
      }
      if (floorHit && !result.hit) finish(ground);
    }, (bullet, end, flightTime) => this.broadcast(MESSAGES.weaponEffect, {
      kind: "firearm", shooterId: bullet.shooterId, origin: bullet.launch.origin, end, bulletId: bullet.id, flightTime,
    } satisfies WeaponEffectMessage));
  }

  private tickBoxes(delta: number) {
    const boxes = this.boxes;
    if (!boxes) return;
    for (const player of this.state.players.values()) {
      const horizontal = Math.cos(player.pitch);
      this.medicalKits?.moveHeld(player.id, { x: player.x, y: player.y + EYE_HEIGHT, z: player.z },
        { x: Math.sin(player.yaw) * horizontal, y: Math.sin(player.pitch), z: -Math.cos(player.yaw) * horizontal });
      this.ammoCrates?.moveHeld(player.id, { x: player.x, y: player.y + EYE_HEIGHT, z: player.z },
        { x: Math.sin(player.yaw) * horizontal, y: Math.sin(player.pitch), z: -Math.cos(player.yaw) * horizontal });
      this.sentries?.moveHeld(player.id, { x: player.x, y: player.y + EYE_HEIGHT, z: player.z },
        { x: Math.sin(player.yaw) * horizontal, y: Math.sin(player.pitch), z: -Math.cos(player.yaw) * horizontal });
    }
    for (const target of this.sim.targets) boxes.setTarget(target.def.id, target.x, target.z, target.alive);
    if (this.runtimeMapDefinition?.waterBodies?.length) {
      boxes.enteredWater ??= (from, to, owner) => this.waterEntry(from, to, owner, "launcher");
    }
    boxes.step(delta, ({ targetId, damage, credit, boxId }) => {
      const result = this.sim.damage(targetId, damage);
      if (result?.killed) {
        const box = boxes.sandbox.bodies[boxes.indexOf(boxId)]?.linvel();
        this.spawnTargetRagdoll(targetId, box ? { x: box.x * 2, y: box.y * 2 + 2, z: box.z * 2 } : { x: 0, y: 0, z: 0 });
      }
      const client = credit ? this.clients.find((candidate) => candidate.sessionId === credit) : undefined;
      if (result && !result.invincible && client) {
        client.send(MESSAGES.hit, {
          victim: targetId,
          damage,
          health: result.health,
          killed: result.killed,
        } satisfies HitMessage);
      }
    }, ({ position, owner, sourceCollider, impulseMultiplier, source }) =>
      this.applyExplosion(position, owner, sourceCollider, impulseMultiplier, source));
    if (this.canFight()) boxes.detonateProximityBombs((owner, point) => {
      const source = this.state.players.get(owner);
      if (!source) return false;
      const playerInReach = [...this.state.players.values()].some((actor) => {
        const center = { id: actor.id, team: actor.team, alive: actor.alive, downed: actor.downed,
          x: actor.x, y: actor.y + EYE_HEIGHT / 2, z: actor.z };
        return proximityBombCanTrigger(source, center, point) && boxes.blastStrength(point, center) > 0;
      });
      return playerInReach || this.sim.targets.some((target) => {
        const center = { id: target.def.id, team: 0, alive: target.alive, downed: false,
          x: target.x, y: EYE_HEIGHT / 2, z: target.z };
        return proximityBombCanTrigger(source, center, point) && boxes.blastStrength(point, center) > 0;
      });
    }, ({ position, owner }) => this.applyExplosion(position, owner));
    this.sentryProjectiles.step(delta, (shot, origin, reach) => {
      if (SENTRY.variants[shot.variant].projectile === "bullet") {
        return this.resolveFirearmRay(origin, shot.direction, reach,
          { damage: shot.damage, boxImpulse: shot.impulse }, shot.ownerId, undefined, shot.id);
      }
      const distance = boxes.castSentryShell(origin, shot.direction, reach, this.sentries?.colliderHandle(shot.id));
      if (distance === undefined) return { hit: false, distance: reach };
      const position = {
        x: origin.x + shot.direction.x * distance,
        y: origin.y + shot.direction.y * distance,
        z: origin.z + shot.direction.z * distance,
      };
      boxes.applyBlastImpulse(position, shot.ownerId);
      this.applyExplosion(position, shot.ownerId, undefined, undefined, "launcher");
      return { hit: true, distance };
    });
    if (this.sentries?.size) {
      const sentryTargets = this.sim.targets.map((target) => ({
        id: target.def.id, x: target.x, y: TARGET_HITBOXES[1].center[1], z: target.z, alive: target.alive,
      }));
      for (const actor of this.state.players.values()) sentryTargets.push({
        id: actor.id, x: actor.x, y: actor.y + EYE_HEIGHT / 2, z: actor.z, alive: actor.alive && !actor.downed,
      });
      this.sentries?.step(delta, sentryTargets, (shot) => {
        if (!this.sentryProjectiles.emit(shot)) return false;
        this.broadcast(MESSAGES.weaponEffect, {
          kind: SENTRY.variants[shot.variant].projectile === "impactGrenade" ? "sentry-shell" : "sentry-bullet",
          shooterId: shot.id, origin: shot.origin,
          end: { x: shot.origin.x + shot.direction.x * 0.2, y: shot.origin.y + shot.direction.y * 0.2,
            z: shot.origin.z + shot.direction.z * 0.2 } } satisfies WeaponEffectMessage);
        return true;
      }, (point) => this.broadcast(MESSAGES.deployableDepleted, point), (ownerId, targetId) => {
        if (ownerId === targetId || !this.canFight()) return false;
        const owner = this.state.players.get(ownerId), target = this.state.players.get(targetId);
        return owner !== undefined && (!target || !areAllies(owner.team, target.team));
      });
    }
    const liveSentries = new Set<string>();
    for (const snapshot of this.sentries?.snapshots() ?? []) {
      liveSentries.add(snapshot.id);
      let synced = this.state.sentries.get(snapshot.id);
      if (!synced) {
        synced = new SentryNetState();
        this.state.sentries.set(snapshot.id, synced);
      }
      Object.assign(synced, snapshot);
    }
    for (const id of this.state.sentries.keys()) if (!liveSentries.has(id)) this.state.sentries.delete(id);
    const baseStations = this.mode === "base-destruction" && !this.runtimeMapPhysics
      ? BASE_STATIONS.filter((station) => baseStationStanding(station, (index) => this.bricks.isIntact(index))) : [];
    const runtimePhysics = this.runtimeMapPhysics;
    const collapsed = runtimePhysics?.world.supplies.length ? runtimeMapCollapsedTeams(runtimePhysics.world) : undefined;
    const runtimeSupplies = runtimePhysics?.world.supplies.flatMap((supply, index) =>
      collapsed && runtimeMapSupplyStanding(runtimePhysics.world, supply, collapsed) ? [{
        ...runtimePhysics.supplyStations[index], team: supply.team, supplyType: supply.supplyType, variant: supply.variant,
      }] : []);
    const medicalStations = runtimeSupplies
      ? runtimeSupplies.filter(({ supplyType }) => supplyType === "medical")
        .map((station) => ({ ...station, capacity: MEDICAL_KIT.capacity[station.variant] }))
      : baseStations.filter(({ kind }) => kind === "health").map((station) => ({ ...station, capacity: PLAYER_MAX_HEALTH }));
    const medicalFeedback = this.stepMedicalStations(delta, this.canFight() ? medicalStations : []);
    this.medicalKits?.step(delta, this.state.players.values(),
      (position) => this.broadcast(MESSAGES.medicalKitDepleted, position),
      (playerId, feedback) => this.sendMedicalKitFeedback(playerId,
        feedback?.origin ? feedback : medicalFeedback.get(playerId) ?? feedback),
      (ownerId, playerId, amount) => this.creditSupport(ownerId, playerId, "healingDone", amount));
    const liveMedicalKits = new Set<string>();
    for (const snapshot of this.medicalKits?.snapshots() ?? []) {
      liveMedicalKits.add(snapshot.id);
      let synced = this.state.medicalKits.get(snapshot.id);
      if (!synced) {
        synced = new MedicalKitNetState();
        this.state.medicalKits.set(snapshot.id, synced);
      }
      Object.assign(synced, snapshot);
    }
    for (const id of this.state.medicalKits.keys()) if (!liveMedicalKits.has(id)) this.state.medicalKits.delete(id);
    this.ammoCrates?.step(delta, (ownerId) =>
      this.clients.find((client) => client.sessionId === ownerId)?.send(MESSAGES.ammoSupply,
        { result: "expired", remaining: 0, capacity: 0 } satisfies AmmoSupplyMessage));
    const runtimeAmmoStations = runtimeSupplies?.filter(({ supplyType }) => supplyType === "ammo");
    const stations = runtimeAmmoStations ?? (this.mode === "base-destruction" ? baseStations.filter(({ kind }) => kind === "ammo")
      : this.mode === "checkpoint" ? CHECKPOINT_RESUPPLY_STATIONS : RANGE_RESUPPLY_STATIONS);
    this.ammoCrates?.stepResupply(delta, this.canFight() ? this.state.players.values() : [], (id) => {
      if (this.dropped.has(id) || (!this.bots.has(id) && !this.clients.some((client) => client.sessionId === id))) return false;
      const entries = this.ammunitionEntries(id);
      return !!entries && needsAmmunition(entries.weapons);
    }, (id, point, source) => {
      const player = this.state.players.get(id);
      if (!player) return false;
      const eye = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
      const baseStation = baseStations.find(({ id }) => id === source);
      const runtimeStation = runtimeAmmoStations?.find(({ id }) => id === source);
      if (baseStation && player.team !== baseStation.team) return false;
      if (runtimeStation && (runtimeStation.team === 1 || runtimeStation.team === 2) && player.team !== runtimeStation.team) return false;
      const station = stations.find(({ id }) => id === source);
      return station ? this.canSeePack(eye, stationSupplyPoint(station), 0) : this.canSeePack(eye, point);
    }, (id, source) => {
      this.resupplyActor(id, source, stations.find((station) => station.id === source));
    }, (id, status) => this.clients.find(({ sessionId }) => sessionId === id)?.send(MESSAGES.ammoSupply, status), stations);
    const liveCrates = new Set<string>();
    for (const snapshot of this.ammoCrates?.snapshots() ?? []) {
      liveCrates.add(snapshot.id);
      let synced = this.state.ammoCrates.get(snapshot.id);
      if (!synced) {
        synced = new AmmoCrateNetState();
        this.state.ammoCrates.set(snapshot.id, synced);
      }
      Object.assign(synced, snapshot);
    }
    for (const id of this.state.ammoCrates.keys()) if (!liveCrates.has(id)) this.state.ammoCrates.delete(id);
    const liveExplosives = new Set<string>();
    for (const snapshot of boxes.explosiveSnapshots()) {
      liveExplosives.add(snapshot.id);
      let synced = this.state.explosives.get(snapshot.id);
      if (!synced) {
        synced = new ExplosiveNetState();
        synced.id = snapshot.id;
        this.state.explosives.set(snapshot.id, synced);
      }
      Object.assign(synced, snapshot);
    }
    for (const id of this.state.explosives.keys()) {
      if (!liveExplosives.has(id)) this.state.explosives.delete(id);
    }
    this.ragdolls.step(delta);
    const liveRagdolls = new Set<string>();
    for (const snapshot of this.ragdolls.snapshots()) {
      liveRagdolls.add(snapshot.id);
      let synced = this.state.ragdolls.get(snapshot.id);
      if (!synced) {
        synced = new RagdollNetState();
        synced.id = snapshot.id;
        Object.assign(synced, snapshot);
        this.state.ragdolls.set(snapshot.id, synced);
      }
      // Clients simulate ragdolls; only the coarse remaining lifetime keeps changing.
      synced.remaining = Math.ceil(snapshot.remaining);
    }
    for (const id of this.state.ragdolls.keys()) {
      if (!liveRagdolls.has(id)) this.state.ragdolls.delete(id);
    }
    for (let index = 0; index < boxes.boxCount; index += 1) {
      const snapshot = boxes.snapshot(index);
      const synced = this.state.boxes.get(snapshot.id);
      if (synced) Object.assign(synced, snapshot);
    }
    this.evaluateBaseRound();
  }

  async onCreate(options: { scenario?: unknown; runtimeMap?: unknown; runtimeMapId?: unknown } = {}) {
    const scenarioId = options.scenario === undefined ? DEFAULT_DEVELOPMENT_SCENARIO : options.scenario;
    const scenario = typeof scenarioId === "string" ? getDevelopmentScenario(scenarioId) : undefined;
    if (!scenario) throw new Error(`Unknown development scenario: ${String(scenarioId)}`);
    if (scenario.id !== DEFAULT_DEVELOPMENT_SCENARIO &&
        (this.mode !== "range" || process.env.GAME02_DEVELOPMENT_SCENARIOS !== "1")) {
      throw new Error("Development scenarios require range mode and GAME02_DEVELOPMENT_SCENARIOS=1");
    }
    this.scenario = scenario;
    const runtimeMode = this.mode === "range" ? "training-range" : this.mode;
    if (isOfficialMapRoomKey(options.runtimeMapId)) {
      if (options.runtimeMap !== undefined) throw new Error("Official maps are selected by key, not by a client map payload.");
      const entry = officialMapCatalog().find(({ roomKey, map }) => roomKey === options.runtimeMapId && map.mode === runtimeMode);
      if (!entry) throw new Error("The requested official map is unavailable or has changed. Reload Deploy to refresh the map list.");
      this.runtimeMapDefinition = entry.map;
      this.runtimeMapKey = entry.roomKey;
    } else {
      this.runtimeMapDefinition = parseRuntimeMapOption(options.runtimeMap, runtimeMode);
      this.runtimeMapKey = runtimeMapRoomKey(this.runtimeMapDefinition);
      if (options.runtimeMapId !== undefined && options.runtimeMapId !== this.runtimeMapKey) {
        throw new Error("Requested runtime map ID does not match the map payload.");
      }
    }
    this.hiddenInGrass = grassConcealment(this.runtimeMapDefinition);
    if (this.roomId) await this.setMetadata({
      ...this.metadata, scenario: scenario.id, runtimeMapId: this.runtimeMapKey,
    });
    if (this.runtimeMapDefinition) {
      this.sim.targets.length = 0;
      this.runtimeMapPhysics = await createRuntimeMapPhysics(this.runtimeMapDefinition, [], this.mode === "range");
      this.mapLadders = this.runtimeMapPhysics.world.ladders;
      this.staticBlockers = [...this.runtimeMapPhysics.staticBlockers];
      this.brickColliders = [...this.runtimeMapPhysics.world.brickColliders];
      this.bricks = this.runtimeMapPhysics.world.integrity;
      this.boxes = this.runtimeMapPhysics.boxes;
      this.refreshShotBlockers();
      if (this.mode === "base-destruction") this.restoreBaseIntegrity();
      if (this.mode === "checkpoint") this.round = this.createCheckpointRound();
      this.state.round.number = this.roundNumber;
    } else if (this.mode === "checkpoint" || this.mode === "base-destruction") {
      const base = this.mode === "base-destruction";
      if (base) this.mapLadders = BASE_DESTRUCTION_LADDERS;
      this.sim.targets.length = 0;
      this.staticBlockers = (base ? BASE_BOXES : CHECKPOINT_BOXES).map(boxBounds);
      const bricks = base ? BASE_BRICKS : CHECKPOINT_BRICKS;
      this.brickColliders = bricks.map(brickColliderBounds);
      this.bricks = new BrickIntegrity(bricks, base ? getBaseBrickAdjacency() : undefined);
      invalidateBlockers(this.shotBlockers);
      this.shotBlockers.splice(0, this.shotBlockers.length, ...this.staticBlockers, ...this.brickColliders);
      this.boxes = await BoxSim.create(this.shotBlockers, this.staticBlockers, this.brickColliders, base ? BASE_BARRELS : []);
      if (base) this.restoreBaseIntegrity();
      else this.round = new CheckpointRound();
      this.state.round.number = this.roundNumber;
    } else {
      this.staticBlockers = scenario.colliders;
      this.brickColliders = scenario.bricks.map(brickColliderBounds);
      this.bricks = new BrickIntegrity(scenario.bricks);
      invalidateBlockers(this.shotBlockers);
      this.shotBlockers.splice(0, this.shotBlockers.length, ...this.staticBlockers, ...this.brickColliders);
      const targetIds = new Set(this.mode === "range" ? scenario.targets.map((target) => target.id) : []);
      this.sim.targets.splice(0, this.sim.targets.length, ...this.sim.targets.filter((target) => targetIds.has(target.def.id)));
      this.boxes = await BoxSim.create(this.shotBlockers, scenario.colliders, this.brickColliders,
        this.standardTraining ? [...scenario.boxes, ...TRAINING_BARRELS] : scenario.boxes);
    }
    this.medicalKits = new MedicalKitPhysics(this.boxes.sandbox.world);
    this.ammoCrates = new AmmoCratePhysics(this.boxes.sandbox.world);
    this.sentries = new SentryPhysics(this.boxes.sandbox.world,
      (handle) => this.boxes!.sandbox.isColliderEnabled(handle),
      (actorId, handle) => this.boxes!.isPlayerCollider(actorId, handle),
      () => this.runtimeMapDefinition?.bounds);
    this.artilleryPhysics = new ArtilleryPhysics(this.boxes.sandbox.world,
      (handle) => this.boxes!.sandbox.isColliderEnabled(handle));
    for (let index = 0; index < this.boxes.boxCount; index += 1) {
      const synced = new BoxNetState();
      Object.assign(synced, this.boxes.snapshot(index));
      this.state.boxes.set(synced.id, synced);
    }
    this.sim.firing = !this.runtimeMapDefinition && this.mode === "range" && GameRoom.targetsFire && scenario.targetFiring;
    for (const target of this.sim.targets) {
      const synced = new TargetNetState();
      synced.id = target.def.id;
      synced.weaponSlot = target.weaponSlot;
      synced.x = target.x;
      synced.z = target.z;
      this.state.targets.set(target.def.id, synced);
    }
    this.setSimulationInterval((deltaMs) => this.tick(deltaMs), 1000 / 30);
  }

  private sendMedicalKitFeedback(playerId: string, feedback: MedicalKitFeedback | undefined) {
    const message = feedback ? { ...feedback, distance: Math.ceil(feedback.distance) } : null;
    const key = JSON.stringify(message);
    if (this.lastMedicalKitFeedback.get(playerId) === key) return;
    this.lastMedicalKitFeedback.set(playerId, key);
    this.clients.find((client) => client.sessionId === playerId)?.send(MESSAGES.medicalKitFeedback, message);
  }

  private heldPack(playerId: string): string | undefined {
    return this.medicalKits?.heldBy(playerId) ?? this.ammoCrates?.heldBy(playerId) ?? this.sentries?.heldBy(playerId) ??
      this.fieldTools.controlledBy(playerId);
  }

  private handlePackPickup(client: Client, message: PackPickupMessage, kind: "medical" | "ammo"): void {
    const requestId = message?.requestId;
    if (requestId !== undefined && (typeof requestId !== "string" || !requestId.length || requestId.length > 64)) return;
    const actorId = client.sessionId;
    const player = this.state.players.get(actorId);
    let result: PackPickupFeedback["result"];
    if (typeof message?.id !== "string" || !message.id.length || message.id.length > 64) result = "invalid-request";
    else if (!player?.alive || player.downed) result = "player-not-alive";
    else if (this.boxes?.hasHeldObject(actorId) || this.heldPack(actorId)) result = "hands-occupied";
    else {
      const eye = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
      const packs = kind === "medical" ? this.medicalKits : this.ammoCrates;
      result = packs?.tryGrab(message.id, actorId, eye, (origin, target) => {
        if (kind === "ammo") return this.canSeePack(origin, target);
        const dx = target.x - origin.x, dy = target.y - origin.y, dz = target.z - origin.z;
        const distance = Math.hypot(dx, dy, dz);
        return distance < 1e-6 || nearestBlocker(origin, { x: dx / distance, y: dy / distance, z: dz / distance }, this.shotBlockers) >= distance - 0.24;
      }) ?? "unavailable";
    }
    if (requestId !== undefined) client.send(MESSAGES.packPickupFeedback, { requestId, result } satisfies PackPickupFeedback);
  }

  private canSeePack(eye: Vec3, center: Vec3, targetMargin = Math.max(...PHYSICS_ASSET_TUNING.portablePack.halfExtents)): boolean {
    const dx = center.x - eye.x, dy = center.y - eye.y, dz = center.z - eye.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 1e-6) return true;
    const direction = { x: dx / distance, y: dy / distance, z: dz / distance };
    const reach = Math.max(0, distance - targetMargin);
    return nearestBlocker(eye, direction, this.shotBlockers) >= reach && !this.boxes?.castBox(eye, direction, reach);
  }

  private ammunitionEntries(id: string) {
    const player = this.state.players.get(id);
    const inventory = this.firearmAmmo.get(id);
    if (!player || !inventory) return;
    const carried = (ammo: number, magazineSize: number) =>
      ({ ammo, magazineSize, reserveAmmo: 0, reserve: 0, refillCarried: true });
    const grenades = carried(this.grenades.get(id) ?? 0, GRENADE_CAPACITY);
    const adhesive = equippedBombKind(player.classId, [...player.toolOptionIds])
      ? carried(this.stickyAmmo.get(id) ?? 0, STICKY_BOMB_CAPACITY) : undefined;
    return { player, inventory, grenades, adhesive,
      weapons: [...inventory.getAll(), grenades, adhesive ?? carried(STICKY_BOMB_CAPACITY, STICKY_BOMB_CAPACITY)] };
  }

  private stepMedicalStations(
    delta: number,
    stations: readonly (ResupplyStation & { team?: Team | null; capacity: number })[],
  ): Map<string, MedicalKitFeedback> {
    const next = new Map<string, number>();
    const feedback = new Map<string, MedicalKitFeedback>();
    for (const station of stations) {
      const origin = stationSupplyPoint(station);
      for (const player of this.state.players.values()) {
        if ((station.team && player.team !== station.team) || !player.alive || player.downed || this.dropped.has(player.id) ||
            player.health >= PLAYER_MAX_HEALTH) continue;
        const distance = Math.hypot(player.x - station.x, player.y - station.y, player.z - station.z);
        const eye = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
        if (distance > MEDICAL_KIT.radius || !this.canSeePack(eye, origin, 0)) continue;
        const time = medicalHealingTime(this.medicalStationCharge, next, `${player.id}:${station.id}`, delta);
        player.health = Math.min(PLAYER_MAX_HEALTH, player.health + MEDICAL_KIT.healingPerSecond * time);
        const previous = feedback.get(player.id);
        if (time > 0 || !previous?.origin) feedback.set(player.id, {
          state: time === 0 ? "charging" : player.health >= PLAYER_MAX_HEALTH ? "full" : "healing",
          capacity: station.capacity, remaining: station.capacity, distance, ...(time > 0 ? { origin } : {}),
        });
      }
    }
    this.medicalStationCharge = next;
    return feedback;
  }

  private resupplyActor(id: string, source: string, station: ResupplyStation | undefined): void {
    const entries = this.ammunitionEntries(id);
    if (!entries || !this.ammoCrates) return;
    const { player, inventory, grenades, adhesive, weapons } = entries;
    const eye = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
    const supplier = station ? undefined : this.ammoCrates.ownerOf(source);
    let supplied = 0;
    const units = () => weapons.reduce((total, weapon) => total + weapon.ammo + weapon.reserveAmmo, 0);
    const refill = (available: number) => {
      const before = supplier ? units() : 0;
      const spent = refillAmmunition(weapons, available);
      if (supplier) supplied += units() - before;
      return spent;
    };
    const result: AmmoSupplyMessage = station
      ? { result: refill(Infinity) > 0 ? "resupplied" : "full", remaining: 0, capacity: 0, source: "station" }
      : this.ammoCrates.use(source, player, (center) => this.canSeePack(eye, center), refill,
        (position) => this.broadcast(MESSAGES.ammoCrateDepleted, position));
    const client = this.clients.find((peer) => peer.sessionId === id);
    if (result.result === "resupplied") {
      if (station) result.origin = stationSupplyPoint(station);
      if (supplier) this.creditSupport(supplier, id, "ammoSupplied", supplied);
      this.grenades.set(id, grenades.ammo);
      if (adhesive) this.stickyAmmo.set(id, adhesive.ammo);
      result.reserves = inventory.getAll().map((weapon) => weapon.reserveAmmo);
      if (adhesive) {
        result.stickyAmmo = adhesive.ammo;
        client?.send(MESSAGES.stickyAmmo, { ammo: adhesive.ammo });
      }
      this.sendInventory(id);
    }
    client?.send(MESSAGES.ammoSupply, result);
  }

  private respawn(id: string) {
    const player = this.state.players.get(id);
    if (!player) return;
    if (this.mode === "base-destruction" && (!this.canFight() || this.baseRemaining(player.team) === 0)) return;
    const spawn = this.actorSpawns.get(id) ?? this.pickSpawn();
    if (!respawnPlayerState(player, spawn, PLAYER_MAX_HEALTH)) return;
    this.finishRespawn(player, spawn);
  }

  private finishRespawn(player: PlayerState, spawn: Vec3) {
    player.swimming = false;
    player.verticalVelocity = 0;
    this.swimInputs.delete(player.id);
    this.protection.equipHelmet(player);
    this.punches.delete(player.id);
    this.downedKillers.delete(player.id);
    this.lastHostileHits.delete(player.id);
    const pending = this.pendingClassLoadouts.get(player.id);
    if (pending) {
      this.applyLoadout(player, pending);
      this.pendingClassLoadouts.delete(player.id);
      this.clients.find((client) => client.sessionId === player.id)?.send(MESSAGES.classLoadoutConfirmed, pending);
    }
    this.fieldTools.release(player.id);
    this.fieldTools.remove(player.id);
    this.artilleryShells.removeOwned(player.id);
    const id = player.id;
    player.downed = false;
    player.bleedoutRemaining = 0;
    this.ragdolls.remove(id);
    this.boxes?.removeStickyBombs(id);
    this.medicalKits?.release(id);
    this.medicalKits?.removeOwned(id);
    this.ammoCrates?.release(id);
    this.ammoCrates?.removeOwned(id);
    this.sentries?.release(id);
    this.sentries?.removeOwned(id);
    this.sentryProjectiles.removeOwned(id);
    this.firearmProjectiles.removeOwned(id);
    this.stickyAmmo.set(id, STICKY_BOMB_CAPACITY);
    this.grenades.set(id, GRENADE_CAPACITY);
    this.clients.find((client) => client.sessionId === id)?.send(MESSAGES.stickyAmmo, { ammo: STICKY_BOMB_CAPACITY });
    this.boxes?.setAlive(id, true, spawn);
    this.firearmAmmo.get(id)?.reset();
    this.selectedWeapon.set(id, 0);
    // The next pose is the first one again, so the teleport is not speed-limited.
    this.lastPoseAt.delete(id);
    this.swimInputs.delete(id);
    this.hqClimbers.delete(id);
    const bot = this.bots.get(id);
    if (bot) {
      bot.brain = this.botBrain(player, bot.reactionOffset);
      bot.move = undefined;
      player.yaw = this.mode === "base-destruction" ? baseSpawnYaw(player.team) : player.team === 1 ? 0 : Math.PI;
      player.pitch = 0;
      player.aiming = false;
    }
    this.broadcast(MESSAGES.respawned, {
      id, ...spawn, loadout: this.classLoadoutOf(player),
    } satisfies RespawnedMessage);
    this.sendInventory(id);
  }

  private createCheckpointRound(): CheckpointRound {
    const objective = this.runtimeMapPhysics?.world.objectives[0];
    return objective ? new CheckpointRound({
      x: objective.position[0], y: objective.position[1], z: objective.position[2],
      radius: objective.radius, occupancyHeight: objective.occupancyHeight,
    }) : new CheckpointRound();
  }

  private resetObjectiveWorld(): void {
    this.punches.clear();
    this.firearmProjectiles.clear();
    this.checkpointResult = undefined;
    this.state.finalScoreboard.clear();
    this.spots.clear();
    if (this.mode === "checkpoint") this.round = this.createCheckpointRound();
    Object.assign(this.state.round, {
      active: false, owner: 0, contested: false, blue: 0, red: 0, winner: 0,
      capturingTeam: 0, captureProgress: 0, number: ++this.roundNumber,
    });
    if (this.runtimeMapPhysics) this.runtimeMapPhysics.reset();
    else this.bricks = new BrickIntegrity(this.bricks.bricks, this.bricks.adjacency);
    if (this.mode === "base-destruction") this.restoreBaseIntegrity();
    if (this.boxes) this.rubble.clear(this.boxes);
    this.state.rubble.clear();
    this.refreshShotBlockers();
    for (const key of this.state.bricks.keys()) this.boxes?.setBrickIntact(Number(key), true);
    this.state.bricks.clear();
    this.boxes?.clearExplosives();
    if (this.mode === "base-destruction" && !this.runtimeMapPhysics && this.boxes) {
      for (const { id, position } of BASE_BARRELS) {
        this.boxes.resetBarrel(this.boxes.indexOf(id), { ...position, y: 0 });
      }
    }
    this.medicalKits?.clear();
    this.ammoCrates?.clear();
    this.lastShotAt.clear();
    this.nextRepairAt.clear();
    this.repairIntents.clear();
    this.nextSpotAt.clear();
    this.fieldTools.clear();
    this.artilleryShells.clear();
    this.artilleryPhysics?.clear();
    this.artilleryRequests.clear();
    this.lastExplosiveAt.clear();
    this.downedKillers.clear();
    this.lastHostileHits.clear();
    this.broadcast(MESSAGES.resetCheckpointWorld, {});
    for (const player of this.state.players.values()) {
      const spawn = this.actorSpawns.get(player.id);
      if (!spawn) throw new Error("Missing objective mode spawn");
      this.cancelRevivesFor(player.id);
      Object.assign(player, spawn, { alive: true, health: PLAYER_MAX_HEALTH, deaths: 0, kills: 0, revivedEnemyDowns: 0, assists: 0, damageDealt: 0, revives: 0, healingDone: 0, ammoSupplied: 0, repairsDone: 0, contributionScore: 0, objectivePoints: 0, captures: 0, structureDamage: 0 });
      this.firearmAmmo.get(player.id)?.reset();
      this.finishRespawn(player, spawn);
    }
    const spawns = this.objectiveSpawns;
    if (spawns) this.fillObjectiveBotSlots(spawns);
  }

  onJoin(client: Client, options: { scenario?: unknown; runtimeMapId?: unknown; runtimeMap?: unknown } = {}) {
    const scenarioId = options.scenario === undefined ? DEFAULT_DEVELOPMENT_SCENARIO : options.scenario;
    if (typeof scenarioId !== "string" || !getDevelopmentScenario(scenarioId)) {
      throw new Error(`Unknown development scenario: ${String(scenarioId)}`);
    }
    if (scenarioId !== this.scenario.id) throw new Error("Requested scenario does not match this room");
    const official = isOfficialMapRoomKey(this.runtimeMapKey);
    if ((official || options.runtimeMapId !== undefined) && options.runtimeMapId !== this.runtimeMapKey) {
      throw new Error("Requested runtime map does not match this room.");
    }
    if (official && options.runtimeMap !== undefined) {
      throw new Error("Official maps are selected by key, not by a client map payload.");
    }
    GameRoom.onlineRooms.add(this);
    GameRoom.onlineHumans.add(client.sessionId);
    const player = new PlayerState();
    const defaultLoadout = getDefaultSoldierLoadout("assault");
    player.id = client.sessionId;
    player.classId = defaultLoadout.classId;
    player.toolOptionIds.push(...defaultLoadout.defaultToolOptionIds);
    const spawns = this.objectiveSpawns;
    if (spawns) this.assignObjectiveSlot(player, spawns);
    else if (this.mode === "range") Object.assign(player, this.pickSpawn(), this.runtimeMapDefinition ? { team: 1 } : {});
    else {
      this.host = client.sessionId;
      player.team = 1;
    }
    if (this.trainingControlsEnabled && !this.state.training.host) {
      this.state.training.host = client.sessionId;
    }
    if (this.standardTraining && this.trainingCombat) player.team = 1;
    this.addActor(player);
    if (this.runtimeMapDefinition && this.mode === "range") this.fillRuntimeTrainingBots();
    if (this.standardTraining && !this.trainingStarted) {
      this.trainingStarted = true;
      if (GameRoom.seedTraining) this.seedTrainingRange();
    }
    if (spawns) {
      if (!player.alive) this.boxes?.setAlive(player.id, false);
      this.fillObjectiveBotSlots(spawns);
    }
    GameRoom.publishOnlineCount();
    this.botDifficulty.set(client.sessionId, 10);
    this.stickyAmmo.set(client.sessionId, STICKY_BOMB_CAPACITY);
    client.send(MESSAGES.stickyAmmo, { ammo: STICKY_BOMB_CAPACITY });
    client.send(MESSAGES.classLoadoutConfirmed, this.classLoadoutOf(player));
    this.sendInventory(player.id);
  }

  private addActor(player: PlayerState): void {
    this.protection.equipHelmet(player);
    this.state.players.set(player.id, player);
    this.boxes?.addPlayer(player.id, player);
    this.firearmAmmo.set(player.id, new WeaponSystem(PERSONAL_WEAPONS));
    this.stickyAmmo.set(player.id, STICKY_BOMB_CAPACITY);
    this.grenades.set(player.id, GRENADE_CAPACITY);
    this.selectedWeapon.set(player.id, 0);
  }

  private inventorySnapshot(id: string): InventorySnapshot | undefined {
    const inventory = this.firearmAmmo.get(id);
    if (!inventory) return;
    return {
      weapons: inventory.getAll().map(({ ammo, reserveAmmo, fireCooldown, reloadTimer }) =>
        ({ ammo, reserveAmmo, fireCooldown, reloadTimer })),
      stickyAmmo: this.stickyAmmo.get(id) ?? STICKY_BOMB_CAPACITY,
      grenades: this.grenades.get(id) ?? 0,
      selectedWeapon: this.selectedWeapon.get(id) ?? 0,
    };
  }

  private sendInventory(id: string): void {
    const client = this.clients.find((candidate) => candidate.sessionId === id);
    const inventory = this.inventorySnapshot(id);
    if (client && inventory) client.send(SESSION_MESSAGES.inventory, inventory);
  }

  private sendSessionSnapshot(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    const inventory = this.inventorySnapshot(client.sessionId);
    if (!player || !inventory || this.dropped.has(client.sessionId)) return;
    const pending = this.pendingClassLoadouts.get(player.id);
    client.send(SESSION_MESSAGES.snapshot, {
      version: SESSION_VERSION,
      pose: {
        x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch,
        crouching: player.crouching, grounded: player.grounded, verticalVelocity: player.verticalVelocity,
        aiming: player.aiming, equippedWeapon: player.equippedWeapon as PoseMessage["equippedWeapon"],
      },
      health: player.health, alive: player.alive, downed: player.downed,
      bleedoutRemaining: player.bleedoutRemaining, kills: player.kills, deaths: player.deaths,
      attacker: this.downedKillers.get(player.id),
      loadout: this.classLoadoutOf(player),
      pendingLoadout: pending,
      inventory, botDifficulty: this.botDifficulty.get(player.id) ?? 10,
      bricks: this.bricks.snapshot(), scenario: this.scenario.id,
      spots: [...this.spots.values()].flatMap((record) => visibleSpot(record, player, Date.now()) ?? []),
      result: this.checkpointResult,
      runtimeMap: this.runtimeMapDefinition,
    } satisfies SessionSnapshot);
  }

  onDrop(client: Client): void {
    this.punches.delete(client.sessionId);
    this.ammoCrates?.stopResupply(client.sessionId);
    const id = client.sessionId;
    if (!this.state.players.has(id)) return;
    this.dropped.add(id);
    this.repairIntents.delete(id);
    this.cancelRevivesFor(id, "player-unavailable");
    this.fieldTools.release(id);
    this.sentries?.release(id);
    this.medicalKits?.release(id);
    this.ammoCrates?.release(id);
    this.boxes?.release(id);
    const player = this.state.players.get(id);
    if (player) player.aiming = false;
    // Colyseus invokes final onLeave when the finite reservation is rejected/expired.
    void this.allowReconnection(client, RECONNECT_SECONDS).catch(() => {});
  }

  onReconnect(client: Client): void {
    GameRoom.onlineRooms.add(this);
    GameRoom.onlineHumans.add(client.sessionId);
    GameRoom.publishOnlineCount();
    this.dropped.delete(client.sessionId);
    if (!this.lastPoseAt.has(client.sessionId)) this.lastPoseAt.set(client.sessionId, Date.now());
    this.sendSessionSnapshot(client);
  }

  onDispose() {
    GameRoom.onlineRooms.delete(this);
    GameRoom.publishOnlineCount();
    this.artilleryShells.clear();
    this.artilleryPhysics?.clear();
    this.medicalKits?.clear();
    this.ammoCrates?.clear();
    this.sentries?.clear();
    this.sentryProjectiles.clear();
    this.firearmProjectiles.clear();
    if (this.runtimeMapPhysics) this.runtimeMapPhysics.dispose();
    else this.boxes?.dispose();
  }

  onLeave(client: Client, _code: CloseCode) {
    this.hqClimbers.delete(client.sessionId);
    GameRoom.onlineHumans.delete(client.sessionId);
    GameRoom.publishOnlineCount();
    const spawns = this.objectiveSpawns;
    if (spawns) {
      this.removeActor(client.sessionId);
      if (this.host === client.sessionId) {
        const humans = [...this.state.players.values()].filter((actor) => !actor.bot);
        this.host = humans.find((actor) => !this.dropped.has(actor.id))?.id ?? humans[0]?.id ?? "";
        this.state.round.host = this.host;
      }
      if (this.host) this.fillObjectiveBotSlots(spawns);
      else {
        for (const id of this.bots.keys()) {
          this.bots.delete(id);
          this.removeActor(id);
        }
      }
      return;
    }
    if (this.trainingControlsEnabled) {
      this.removeActor(client.sessionId);
      if (this.state.training.host === client.sessionId) {
        const humans = [...this.state.players.values()].filter(actor => !actor.bot);
        this.state.training.host = humans.find(actor => !this.dropped.has(actor.id))?.id ?? humans[0]?.id ?? "";
      }
      return;
    }
    this.removeActor(client.sessionId);
  }

  private removeActor(id: string) {
    this.dropped.delete(id);
    this.fieldTools.release(id);
    this.artilleryShells.removeOwned(id);
    this.artilleryRequests.delete(id);
    this.lastMedicalKitFeedback.delete(id);
    this.state.players.delete(id);
    this.boxes?.removePlayer(id);
    this.medicalKits?.release(id);
    this.medicalKits?.removeOwned(id);
    this.ammoCrates?.release(id);
    this.ammoCrates?.removeOwned(id);
    this.sentries?.release(id);
    this.sentries?.removeOwned(id);
    this.sentryProjectiles.removeOwned(id);
    this.firearmProjectiles.removeOwned(id);
    this.sentryRequests.delete(id);
    this.firearmAmmo.delete(id);
    this.selectedWeapon.delete(id);
    this.ragdolls.remove(id);
    this.lastPoseAt.delete(id);
    this.swimInputs.delete(id);
    this.lastShotAt.delete(id);
    this.nextRepairAt.delete(id);
    this.repairIntents.delete(id);
    this.nextSpotAt.delete(id);
    this.punches.delete(id);
    for (const [key, spot] of this.spots) {
      if (spot.targetId === id || (spot.team === 0 && spot.observer === id)) this.spots.delete(key);
    }
    this.fieldTools.remove(id);
    this.lastExplosiveAt.delete(id);
    this.stickyAmmo.delete(id);
    this.grenades.delete(id);
    this.boxes?.removeStickyBombs(id);
    this.botDifficulty.delete(id);
    this.classLoadoutLocked.delete(id);
    this.pendingClassLoadouts.delete(id);
    this.cancelRevivesFor(id, "player-unavailable");
    this.downedKillers.delete(id);
    this.lastHostileHits.delete(id);
    for (const hits of this.lastHostileHits.values()) hits.delete(id);
    this.actorSpawns.delete(id);
  }
}

export class CheckpointRoom extends GameRoom {
  maxClients = 4;
  protected readonly mode = "checkpoint";
}

export class BaseDestructionRoom extends GameRoom {
  maxClients = 4;
  protected readonly mode = "base-destruction";
}
