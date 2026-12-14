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
  EYE_HEIGHT,
  MESSAGES,
  PLAYER_MAX_HEALTH,
  POSE_SEND_RATE,
  RESPAWN_DELAY_SECONDS,
  SHOT_RANGE,
  SPAWN_POINTS,
  WEAPON_RULES,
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
  type PoseMessage,
  type RespawnedMessage,
  type ShotMessage,
  type ThrowMessage,
  type GrabMessage,
  type StickyGrabMessage,
  type WeaponEffectMessage,
} from "../../shared/protocol.js";
import { ARENA_COLLIDERS, BRICK_COLLIDERS, PRISTINE_SHOT_BLOCKERS, SHOT_BLOCKERS, boxBounds, type Aabb } from "../../shared/arena.js";
import { EXPLOSIVE_RULES } from "../../shared/explosives.js";
import {
  ARENA_BRICKS,
  brickBounds,
  BrickIntegrity,
  brickBlastHits,
  firearmBrickDamage,
  type BrickChange,
  type BrickHit,
} from "../../shared/fracture.js";
import { CHECKPOINT_BOXES, CHECKPOINT_BRICKS, CHECKPOINT_POINT, CHECKPOINT_ROUTES, CHECKPOINT_SPAWNS, CheckpointRound } from "../../shared/checkpoint.js";
import { SPARRING_PATROL, areAllies, type Team } from "../../shared/playSession.js";
import { damageBearing } from "../../shared/damageBearing.js";
import { SparringBrain, SPARRING_BRAIN_TUNING as BOT } from "./sparringBrain.js";
import { PLAYER_MOVEMENT_TUNING } from "../../src/game/playerMovementTuning.js";
import { RagdollRegistry, type RagdollKind, type RagdollWeaponSlot } from "../../shared/ragdolls.js";
import { nearestBlocker, playerBounds, prepareShot, rayBoxDistance, type ShotTarget, type Vec3 } from "./hitscan.js";
import { BoxSim } from "./boxSim.js";
import { validatePose } from "./poseValidation.js";
import {
  BoxNetState,
  ExplosiveNetState,
  GameState,
  PlayerState,
  ProjectileNetState,
  TargetNetState,
  RagdollNetState,
  MedicalKitNetState,
  AmmoCrateNetState,
  SentryNetState,
} from "../../shared/gameState.js";
import { MedicalKitPhysics } from "../../src/game/medicalKitPhysics.js";
import type { MedicalKitFeedback } from "../../shared/medicalKit.js";
import { AmmoCratePhysics } from "../../src/game/ammoCratePhysics.js";
import { SentryPhysics } from "../../src/game/sentryPhysics.js";
import { SentryProjectiles } from "./sentryProjectiles.js";
import { SENTRY, sentryVariantForTool, type SentryFeedback, type SentryResult } from "../../shared/sentry.js";
import { refillAmmunition, STICKY_BOMB_CAPACITY, type AmmoSupplyMessage } from "../../shared/ammoCrate.js";
import { WeaponSystem } from "../../src/game/weapon.js";
import { WEAPON_CATALOGUE } from "../../shared/weapons.js";
import { PHYSICS_ASSET_TUNING } from "../../shared/physicsAssetTuning.js";
import { TARGET_YAW, TARGET_HITBOXES, targetBounds } from "../../shared/targets.js";
import { getDefaultSoldierLoadout, isValidSoldierToolSelection } from "../../shared/soldierLoadouts.js";
import { scaleBotDamage } from "../../shared/targets.js";
import { TargetSim } from "./targetSim.js";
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

// Launch speeds (m/s) that clients use to throw local fracture pieces away from an impact.
const BULLET_FRACTURE_STRENGTH = 3;
const BLAST_FRACTURE_STRENGTH = 7;
// Death impulses handed to client-simulated ragdolls (N·s).
const SHOT_RAGDOLL_IMPULSE = 14;
const BLAST_RAGDOLL_IMPULSE = 45;

export class GameRoom extends Room<{ state: GameState }> {
  maxClients = MAX_PLAYERS;
  patchRate = 1000 / POSE_SEND_RATE;
  state = new GameState();
  /** Server-wide switch for AI target fire; tests turn it off to keep fights deterministic. */
  static targetsFire = true;
  readonly sim = new TargetSim();
  bricks = new BrickIntegrity();
  readonly ragdolls = new RagdollRegistry();
  private readonly shotBlockers: Aabb[] = [...PRISTINE_SHOT_BLOCKERS];
  protected readonly mode: "range" | "practice" | "checkpoint" = "range";
  private staticBlockers = SHOT_BLOCKERS;
  private brickColliders = BRICK_COLLIDERS;
  private readonly bots = new Map<string, { brain: SparringBrain; reactionOffset: number; owner: string; debug: boolean; move?: Vec3 }>();
  private botSequence = 0;
  private decisionElapsed = 0;
  private host = "";
  private round?: CheckpointRound;
  private roundNumber = 1;
  private readonly actorSpawns = new Map<string, Vec3>();
  boxes?: BoxSim;
  private medicalKits?: MedicalKitPhysics;
  private ammoCrates?: AmmoCratePhysics;
  private sentries?: SentryPhysics;
  private readonly sentryProjectiles = new SentryProjectiles();
  private readonly sentryRequests = new Map<string, Map<string, SentryFeedback>>();
  private readonly firearmAmmo = new Map<string, WeaponSystem>();
  private readonly selectedWeapon = new Map<string, number>();
  private readonly lastMedicalKitFeedback = new Map<string, string>();
  private readonly lastPoseAt = new Map<string, number>();
  private readonly lastShotAt = new Map<string, number>();
  private readonly lastExplosiveAt = new Map<string, Partial<Record<ExplosiveMessage["kind"], number>>>();
  private readonly botDifficulty = new Map<string, number>();
  private readonly classLoadoutLocked = new Set<string>();
  private readonly stickyAmmo = new Map<string, number>();
  private readonly stickyReloadReadyAt = new Map<string, number>();
  private readonly reviveTargets = new Map<string, string>();
  private readonly reviveProgress = new Map<string, number>();
  private readonly downedKillers = new Map<string, string>();
  // Shots closer together than this share of the weapon's interval are dropped.
  private readonly fireRateTolerance = 0.8;
  /** Replaceable so tests can choose the respawn point. */
  pickSpawn = () => SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];

  messages = {
    [MESSAGES.startCheckpoint]: (client: Client) => {
      if (this.mode === "checkpoint" && client.sessionId === this.host && !this.state.round.winner) {
        this.state.round.active = true;
      }
    },
    [MESSAGES.spawnSparringBot]: (client: Client, choice: unknown) => {
      if (this.mode !== "practice" || (choice !== "teammate" && choice !== "enemy")) {
        client.send(MESSAGES.sparringNotice, "Bot spawning is only available in Sparring Range.");
        return;
      }
      if (this.bots.size >= BOT.maxBots) {
        client.send(MESSAGES.sparringNotice, `Sparring Range supports up to ${BOT.maxBots} bots.`);
        return;
      }
      const spawn = SPARRING_PATROL.find((point) => [...this.state.players.values()].every((actor) =>
        !actor.alive || Math.hypot(actor.x - point.x, actor.z - point.z) >= 1.5));
      if (!spawn) {
        client.send(MESSAGES.sparringNotice, "No clear bot spawn. Move away from the patrol area.");
        return;
      }
      this.addBot(choice === "teammate" ? 1 : 2, spawn, client.sessionId);
      client.send(MESSAGES.sparringNotice, `Spawned ${choice} bot.`);
    },
    [MESSAGES.removeSparringBot]: (client: Client, id: unknown) => {
      if (this.mode !== "practice" || typeof id !== "string" || this.bots.get(id)?.owner !== client.sessionId) {
        client.send(MESSAGES.sparringNotice, "Only the owner can remove a sparring bot.");
        return;
      }
      this.bots.delete(id);
      this.removeActor(id);
      client.send(MESSAGES.sparringNotice, "Bot removed.");
    },
    [MESSAGES.sparringDebug]: (client: Client, enabled: unknown) => {
      if (this.mode !== "practice" || typeof enabled !== "boolean") return;
      for (const bot of this.bots.values()) if (bot.owner === client.sessionId) bot.debug = enabled;
    },
    [MESSAGES.restartCheckpoint]: (client: Client) => {
      if (this.mode !== "checkpoint" || client.sessionId !== this.host || !this.state.round.winner) {
        client.send(MESSAGES.sparringNotice, "The host can restart after the round ends.");
        return;
      }
      this.resetCheckpoint();
    },
    [MESSAGES.sentryAction]: (client: Client, message: unknown) => this.handleSentryAction(client, message),
    [MESSAGES.pose]: (client: Client, message: PoseMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !player.alive || player.downed || !isPoseMessage(message)) return;
      const now = Date.now();
      const lastAt = this.lastPoseAt.get(client.sessionId);
      this.lastPoseAt.set(client.sessionId, now);
      const pose = validatePose(
        lastAt === undefined && this.mode !== "checkpoint" ? undefined : player,
        message,
        lastAt === undefined ? 0 : (now - lastAt) / 1000,
      );
      const previousY = player.y;
      player.x = pose.x;
      player.y = pose.y;
      player.z = pose.z;
      player.yaw = pose.yaw;
      player.pitch = pose.pitch;
      player.crouching = message.crouching ?? false;
      const poseDelta = lastAt === undefined ? 0 : Math.max((now - lastAt) / 1000, 1 / 120);
      const inferredVerticalVelocity = poseDelta > 0 ? (pose.y - previousY) / poseDelta : 0;
      player.verticalVelocity = message.verticalVelocity ?? inferredVerticalVelocity;
      player.grounded = message.grounded ?? (pose.y <= 0.08 && inferredVerticalVelocity <= 0.75);
      player.aiming = message.aiming ?? false;
      player.equippedWeapon = message.equippedWeapon ?? 0;
      this.boxes?.setPose(client.sessionId, pose);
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
    [MESSAGES.useAmmoCrate]: (client: Client, message: { id: string }) => this.useAmmoCrate(client, message),
    [MESSAGES.selectWeapon]: (client: Client, message: { weapon: number }) => {
      if (!this.state.players.has(client.sessionId) || !Number.isInteger(message?.weapon) || message.weapon < -1 || message.weapon > 3) return;
      this.selectedWeapon.set(client.sessionId, message.weapon);
      this.firearmAmmo.get(client.sessionId)?.switchWeapon(message.weapon);
    },
    [MESSAGES.reloadWeapon]: (client: Client, message: { weapon: number }) => {
      const player = this.state.players.get(client.sessionId);
      if (!player?.alive || player.downed || !Number.isInteger(message?.weapon) ||
          message.weapon < 0 || message.weapon >= WEAPON_CATALOGUE.length) return;
      const inventory = this.firearmAmmo.get(client.sessionId);
      inventory?.switchWeapon(message.weapon);
      this.selectedWeapon.set(client.sessionId, message.weapon);
      inventory?.startReload();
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
    [MESSAGES.startRevive]: (client: Client, message: { victimId: string }) => this.startRevive(client, message),
    [MESSAGES.cancelRevive]: (client: Client) => this.cancelRevive(client.sessionId),
    [MESSAGES.earlyRespawn]: (client: Client) => this.requestEarlyRespawn(client),
    [MESSAGES.explosive]: (client: Client, message: ExplosiveMessage) => this.handleExplosive(client, message),
    [MESSAGES.detonateSticky]: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player?.alive || player.downed || !this.boxes) return;
      this.boxes.detonateStickyBombs(client.sessionId, (explosion) => this.applyExplosion(explosion.position, explosion.owner));
    },
    [MESSAGES.reloadSticky]: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      const now = Date.now();
      if (!player?.alive || player.downed || (this.stickyAmmo.get(client.sessionId) ?? STICKY_BOMB_CAPACITY) >= STICKY_BOMB_CAPACITY || now < (this.stickyReloadReadyAt.get(client.sessionId) ?? 0)) return;
      this.stickyAmmo.set(client.sessionId, STICKY_BOMB_CAPACITY);
      client.send(MESSAGES.stickyAmmo, { ammo: STICKY_BOMB_CAPACITY });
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
        if (!message.id && (player.classId !== "engineer" ||
            ![...player.toolOptionIds].some((id) => sentryVariantForTool(id) === message.variant))) {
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
    if (this.classLoadoutLocked.has(client.sessionId)) {
      client.send(MESSAGES.classLoadoutRejected, { reason: "LOADOUT_LOCKED" });
      return;
    }
    if (!isValidSoldierToolSelection(message.classId, message.toolOptionIds)) {
      client.send(MESSAGES.classLoadoutRejected, { reason: "INVALID_LOADOUT" });
      return;
    }

    player.classId = message.classId;
    player.toolOptionIds.splice(0, player.toolOptionIds.length, ...message.toolOptionIds);
    client.send(MESSAGES.classLoadoutConfirmed, {
      classId: player.classId,
      toolOptionIds: [...player.toolOptionIds],
    });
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
    if (!player.toolOptionIds.includes(message.toolOptionId)) {
      client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "TOOL_NOT_EQUIPPED" });
      return;
    }
    if (sentryVariantForTool(message.toolOptionId)) {
      client.send(MESSAGES.classToolRejected, { requestId: message.requestId, reason: "DEPLOYMENT_UNAVAILABLE" });
      return;
    }

    const medical = message.toolOptionId === "medical-kit" || message.toolOptionId === "medical-kit-upgraded";
    const ammunition = message.toolOptionId === "ammo-supply-kit" || message.toolOptionId === "ammo-supply-kit-upgraded";
    if (medical || ammunition) {
      const horizontal = Math.cos(player.pitch);
      const direction = { x: Math.sin(player.yaw) * horizontal, y: Math.sin(player.pitch), z: -Math.cos(player.yaw) * horizontal };
      const origin = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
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

  private handleExplosive(client: Client, message: ExplosiveMessage) {
    if (this.round && !this.canFight()) {
      client.send(MESSAGES.explosiveRejected, "ROUND IS NOT ACTIVE");
      return;
    }
    const shooter = this.state.players.get(client.sessionId);
    if (!shooter || !shooter.alive || shooter.downed || this.sentries?.heldBy(client.sessionId) || !isExplosiveMessage(message) || !this.boxes) {
      client.send(MESSAGES.explosiveRejected, "EXPLOSIVE REQUEST REJECTED");
      return;
    }
    const ray = prepareShot({ weapon: 0, origin: message.origin, direction: message.direction }, shooter);
    const now = Date.now();
    const last = this.lastExplosiveAt.get(client.sessionId);
    if (message.kind === "stickyBomb" && (this.stickyAmmo.get(client.sessionId) ?? STICKY_BOMB_CAPACITY) <= 0) {
      client.send(MESSAGES.explosiveRejected, "NO STICKY BOMBS — RELOAD");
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
    if (!this.boxes.launchExplosive(client.sessionId, message.kind, ray.origin, ray.direction)) {
      client.send(MESSAGES.explosiveRejected, "PROJECTILE LIMIT REACHED");
      return;
    }
    this.lastExplosiveAt.set(client.sessionId, { ...last, [message.kind]: now });
    if (message.kind === "stickyBomb") {
      const ammo = Math.max(0, (this.stickyAmmo.get(client.sessionId) ?? STICKY_BOMB_CAPACITY) - 1);
      this.stickyAmmo.set(client.sessionId, ammo);
      this.stickyReloadReadyAt.set(client.sessionId, now + 1250);
      client.send(MESSAGES.stickyAmmo, { ammo });
    }
    if (message.kind === "impactGrenade") {
      this.broadcast(MESSAGES.weaponEffect, {
        kind: "launcher", shooterId: client.sessionId,
      } satisfies WeaponEffectMessage, { except: client });
    }
  }

  private handleShot(client: Client, message: ShotMessage) {
    this.fireShot(client.sessionId, message, client);
  }

  private fireShot(id: string, message: ShotMessage, client?: Client) {
    const shooter = this.state.players.get(id);
    if (!shooter || !shooter.alive || shooter.downed || !this.canFight() || this.sentries?.heldBy(id) || !isShotMessage(message)) return;
    const rule = WEAPON_RULES[message.weapon];
    const now = Date.now();
    const last = this.lastShotAt.get(id);
    if (!acceptFireRequest(last, now, rule.shotsPerSecond, this.fireRateTolerance)) return;
    this.lastShotAt.set(id, now);

    const ray = prepareShot(message, shooter);
    if (!ray) return;
    const inventory = this.firearmAmmo.get(id);
    if (!inventory) throw new Error("Missing authoritative firearm inventory");
    inventory.switchWeapon(message.weapon);
    this.selectedWeapon.set(id, message.weapon);
    // The existing server gate above owns cadence, including its network tolerance.
    inventory.getActive().fireCooldown = 0;
    if (!inventory.fire()) return;
    this.resolveFirearmRay(ray.origin, ray.direction, SHOT_RANGE, rule, shooter.id, client);
  }

  private resolveFirearmRay(
    origin: Vec3, direction: Vec3, range: number, rule: { damage: number; boxImpulse: number },
    ownerId: string, client?: Client, sentryId?: string, effects = true,
  ): { hit: boolean; distance: number } {
    const candidates: ShotTarget[] = [];
    for (const player of this.state.players.values()) {
      if (player.alive && (sentryId || (player.id !== ownerId && !player.downed))) {
        candidates.push({ id: player.id, bounds: playerBounds(player) });
      }
    }
    for (const target of this.sim.targets) {
      if (target.alive) candidates.push({ id: target.def.id, bounds: targetBounds(target.x, target.z) });
    }
    const staticDistance = nearestBlocker(origin, direction, this.shotBlockers);
    const wall = Math.min(range, staticDistance);
    let hit: { id: string; distance: number } | undefined;
    for (const target of candidates) {
      const distance = rayBoxDistance(origin, direction, target.bounds);
      if (distance !== undefined && distance <= wall && (!hit || distance < hit.distance)) hit = { id: target.id, distance };
    }
    const reach = Math.min(hit?.distance ?? range, wall);
    const boxHit = this.boxes?.castBox(origin, direction, reach);
    const device = this.sentries?.cast(origin, direction, reach, sentryId);
    const distance = Math.min(reach, boxHit?.distance ?? reach, device?.distance ?? reach);
    if (effects) this.broadcast(MESSAGES.weaponEffect, {
      kind: "firearm",
      shooterId: sentryId ?? ownerId,
      origin,
      end: {
        x: origin.x + direction.x * distance,
        y: origin.y + direction.y * distance,
        z: origin.z + direction.z * distance,
      },
    } satisfies WeaponEffectMessage, client ? { except: client } : undefined);
    if (device && device.distance <= (boxHit?.distance ?? reach)) {
      this.sentries?.damage(device.id, rule.damage);
      return { hit: true, distance };
    }
    if (this.boxes && boxHit) {
      const result = this.boxes.applyShotImpulse(boxHit.index, direction, rule.boxImpulse, ownerId);
      const health = this.boxes.damageBox(boxHit.index, rule.damage, ownerId);
      client?.send(MESSAGES.boxHit, {
        id: this.boxes.boxId(boxHit.index),
        ...result,
        ...(health === undefined ? {} : { health }),
      } satisfies BoxHitMessage);
      return { hit: true, distance };
    }
    if (!hit) {
      const brick = this.firstBrickOnRay(origin, direction, reach);
      if (brick) {
        this.damageBricks([{ index: brick.index, damage: firearmBrickDamage(rule.damage) }], {
          x: origin.x + direction.x * brick.distance,
          y: origin.y + direction.y * brick.distance,
          z: origin.z + direction.z * brick.distance,
        }, BULLET_FRACTURE_STRENGTH);
      }
      return { hit: staticDistance <= range, distance };
    }

    const shotImpulse = {
      x: direction.x * SHOT_RAGDOLL_IMPULSE,
      y: direction.y * SHOT_RAGDOLL_IMPULSE + 2,
      z: direction.z * SHOT_RAGDOLL_IMPULSE,
    };
    const targetResult = this.sim.damage(hit.id, rule.damage);
    if (targetResult) {
      if (targetResult.killed) this.spawnTargetRagdoll(hit.id, shotImpulse);
      client?.send(MESSAGES.hit, {
        victim: hit.id,
        damage: rule.damage,
        health: targetResult.health,
        killed: targetResult.killed,
      } satisfies HitMessage);
      return { hit: true, distance };
    }
    const victim = this.state.players.get(hit.id);
    if (!victim || sentryId || areAllies(victim.team, this.state.players.get(ownerId)?.team ?? 0)) return { hit: true, distance };
    this.damagePlayer(victim, rule.damage, ownerId, damageBearing(-direction.x, -direction.z));
    client?.send(MESSAGES.hit, {
      victim: victim.id,
      damage: rule.damage,
      health: victim.health,
      killed: false,
    } satisfies HitMessage);
    return { hit: true, distance };
  }

  private firstBrickOnRay(origin: Vec3, direction: Vec3, reach: number): { index: number; distance: number } | undefined {
    let nearest: { index: number; distance: number } | undefined;
    for (const brick of this.bricks.bricks) {
      if (!this.bricks.isIntact(brick.index)) continue;
      const distance = rayBoxDistance(origin, direction, this.brickColliders[brick.index]);
      if (distance === undefined || distance > reach + 1e-6) continue;
      if (!nearest || distance < nearest.distance) nearest = { index: brick.index, distance };
    }
    return nearest;
  }

  /** Applies authoritative brick damage, tells clients where it came from and replicates the result. */
  damageBricks(hits: readonly BrickHit[], impact: Vec3, strength: number): BrickChange[] {
    const changes = this.bricks.applyDamages(hits);
    if (changes.length === 0) return changes;
    this.broadcast(MESSAGES.fracture, { x: impact.x, y: impact.y, z: impact.z, strength } satisfies FractureMessage);
    for (const change of changes) {
      this.state.bricks.set(String(change.index), change.value);
      this.boxes?.setBrickIntact(change.index, change.value > 0);
    }
    if (changes.some((change) => change.value <= 0)) {
      const intact = this.bricks.bricks.filter((brick) => this.bricks.isIntact(brick.index)).map((brick) => this.brickColliders[brick.index]);
      this.shotBlockers.splice(0, this.shotBlockers.length, ...this.staticBlockers, ...intact);
    }
    return changes;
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
    return !this.round || (this.state.round.active && !this.state.round.winner);
  }

  /** Lethal damage incapacitates the player; bleed-out or early respawn completes death. */
  private damagePlayer(victim: PlayerState, damage: number, killerId: string, bearing?: number): void {
    const source = this.state.players.get(killerId);
    if (!victim.alive || !this.canFight() || !Number.isFinite(damage) || damage <= 0 ||
      (source && source.id !== victim.id && areAllies(source.team, victim.team))) return;
    this.cancelRevivesFor(victim.id, "damaged");
    if (victim.downed) return;
    const wasDowned = damagePlayerState(victim, damage);
    if (bearing !== undefined && !victim.bot) {
      this.clients.find((client) => client.sessionId === victim.id)?.send(MESSAGES.damageBearing, bearing);
    }
    if (wasDowned) {
      this.boxes?.release(victim.id);
      this.medicalKits?.release(victim.id);
      this.ammoCrates?.release(victim.id);
      this.sentries?.release(victim.id);
      this.downedKillers.set(victim.id, killerId);
      this.cancelRevivesFor(victim.id);
      this.broadcast(MESSAGES.downed, {
        victim: victim.id, killer: killerId, bleedoutSeconds: BLEEDOUT_DURATION_SECONDS,
      } satisfies DownedMessage);
      return;
    }
  }

  private finishPlayerDeath(victim: PlayerState, killerId: string, impulse: Vec3 = { x: 0, y: 0, z: 0 }) {
    if (!finishDownedPlayerState(victim)) return;
    this.cancelRevivesFor(victim.id);
    this.downedKillers.delete(victim.id);
    const killer = this.state.players.get(killerId);
    if (killer && killer.id !== victim.id) killer.kills += 1;
    this.boxes?.setAlive(victim.id, false);
    this.spawnRagdoll(victim.id, "player", { x: victim.x, y: victim.y, z: victim.z }, victim.yaw, impulse);
    this.broadcast(MESSAGES.died, { victim: victim.id, killer: killerId } satisfies DiedMessage);
    this.clock.setTimeout(() => this.respawn(victim.id), RESPAWN_DELAY_SECONDS * 1000);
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
    if (!reviver?.alive || reviver.downed) {
      this.sendReviveStatus(client.sessionId, victimId, false, 0, "player-unavailable");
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
    this.finishPlayerDeath(player, this.downedKillers.get(player.id) ?? "");
  }

  private tickPlayerLifecycle(deltaSeconds: number) {
    for (const player of this.state.players.values()) {
      if (!player.downed) continue;
      const expired = tickDownedPlayerState(player, deltaSeconds);
      player.bleedoutRemaining = Math.max(0, player.bleedoutRemaining);
      if (expired || (player.bot && player.bleedoutRemaining <= BLEEDOUT_DURATION_SECONDS - BOT.downedRecoverySeconds)) {
        this.finishPlayerDeath(player, this.downedKillers.get(player.id) ?? "");
      }
    }
    for (const [reviverId, victimId] of this.reviveTargets) {
      const reviver = this.state.players.get(reviverId);
      const victim = this.state.players.get(victimId);
      if (!reviver?.alive || reviver.downed) {
        this.cancelRevive(reviverId, "player-unavailable");
        continue;
      }
      if (!victim?.alive || !victim.downed) {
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
          this.downedKillers.delete(victim.id);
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

  private addBot(team: Team, spawn: Vec3, owner: string): void {
    const id = `sparring-${++this.botSequence}`;
    const actor = new PlayerState();
    Object.assign(actor, spawn, { id, team, bot: true, yaw: team === 1 ? 0 : Math.PI });
    this.addActor(actor);
    this.actorSpawns.set(id, spawn);
    const reactionOffset = ((this.botSequence - 1) % BOT.maxBots) * BOT.reactionStaggerSeconds;
    this.bots.set(id, { brain: this.botBrain(actor, reactionOffset), reactionOffset, owner, debug: false });
  }

  private botBrain(actor: PlayerState, reactionOffset: number): SparringBrain {
    const team = actor.team === 2 ? 2 : 1;
    const spawn = this.actorSpawns.get(actor.id) ?? actor;
    return new SparringBrain(this.mode === "checkpoint" ? CHECKPOINT_ROUTES[team][spawn.x < 0 ? 0 : 1] : SPARRING_PATROL, reactionOffset);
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
      const direction = { x: x / distance, y: y / distance, z: z / distance };
      if ((Math.sin(actor.yaw) * x - Math.cos(actor.yaw) * z) < Math.hypot(x, z) * Math.cos(BOT.visionHalfAngleRadians)) continue;
      if (nearestBlocker(origin, direction, this.shotBlockers) < distance || this.boxes?.castBox(origin, direction, distance)) continue;
      nearest = distance;
      seen = { id: opponent.id, point };
    }
    return seen;
  }

  private tickSparring(delta: number, players: readonly PlayerState[]): void {
    if (this.bots.size === 0 || (this.round && (!this.state.round.active || this.state.round.winner))) return;
    const step = Math.min(delta, BOT.maxTickSeconds);
    this.moveBots(step);
    this.decisionElapsed += step;
    if (this.decisionElapsed < BOT.updateIntervalSeconds) return;
    const elapsed = this.decisionElapsed;
    this.decisionElapsed = 0;
    for (const [id, bot] of this.bots) {
      const actor = this.state.players.get(id);
      const inventory = this.firearmAmmo.get(id);
      if (!actor?.alive || actor.downed || !inventory || !this.boxes) continue;
      const visible = this.visibleOpponent(actor, players);
      const leader = this.state.players.get(bot.owner);
      const point = this.mode === "checkpoint" && Math.hypot(actor.x - CHECKPOINT_POINT.x, actor.z - CHECKPOINT_POINT.z) < CHECKPOINT_POINT.radius
        ? { x: actor.team === 1 ? -0.75 : 0.75, y: 0, z: 0 } : undefined;
      const goal = point ?? (this.mode === "practice" && actor.team === 1 && leader?.alive && !leader.downed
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
      if (bot.debug) this.clients.find((client) => client.sessionId === bot.owner)?.send(MESSAGES.sparringDebug, {
        id, state: intent.state, visible: visible !== undefined, goal: intent.move,
      });
    }
    if (this.round) {
      const { owner, contested, scores, winner, capturingTeam, captureProgress } = this.round.step(elapsed, players);
      Object.assign(this.state.round, { owner, contested, blue: scores[1], red: scores[2], winner, capturingTeam, captureProgress });
    }
  }

  private moveBots(delta: number): void {
    if (!this.boxes) return;
    for (const [id, bot] of this.bots) {
      const actor = this.state.players.get(id);
      if (!actor?.alive || actor.downed || !bot.move) continue;
      const x = bot.move.x - actor.x, z = bot.move.z - actor.z;
      const length = Math.hypot(x, z);
      if (length < 0.05) continue;
      const scale = Math.min(1, PLAYER_MOVEMENT_TUNING.walkSpeed * BOT.walkSpeedScale * delta / length);
      const feet = this.boxes.moveSoldier(id, { x: x * scale, y: -delta, z: z * scale });
      if (!feet) continue;
      Object.assign(actor, feet);
      if (!actor.aiming) {
        const difference = Math.atan2(x, -z) - actor.yaw;
        const angle = Math.atan2(Math.sin(difference), Math.cos(difference));
        const turn = BOT.walkTurnRadiansPerSecond * delta;
        actor.yaw += Math.max(-turn, Math.min(turn, angle));
        actor.pitch = 0;
      }
      this.boxes.setPose(id, actor);
    }
  }

  private tick(deltaMs: number) {
    this.tickPlayerLifecycle(deltaMs / 1000);
    for (const [id, inventory] of this.firearmAmmo) {
      const player = this.state.players.get(id);
      const selected = this.selectedWeapon.get(id) ?? 0;
      if (player?.alive && !player.downed && selected >= 0 && selected < WEAPON_CATALOGUE.length) {
        inventory.update(deltaMs / 1000);
      }
    }
    const players = [...this.state.players.values()];
    this.tickSparring(deltaMs / 1000, players);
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
        this.applyExplosion(position, owner);
      },
    );
    this.tickBoxes(deltaMs / 1000);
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
    for (const bullet of this.sentryProjectiles.snapshots()) {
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
      synced.x = projectile.x;
      synced.y = projectile.y;
      synced.z = projectile.z;
      synced.kind = projectile.kind;
    }
    for (const id of [...this.state.projectiles.keys()]) {
      if (!live.has(id)) this.state.projectiles.delete(id);
    }
  }

  /** Shared blast outcome for player explosives and target-carried impact grenades. */
  private applyExplosion(position: Vec3, owner: string, sourceCollider?: number, impulseMultiplier = 1): void {
    const boxes = this.boxes;
    if (!boxes) throw new Error("Cannot apply an explosion before physics initialization");

      this.broadcast(MESSAGES.explosion, { ...position, impulseMultiplier } satisfies ExplosionMessage);
      const brickHits = brickBlastHits(position, this.bricks, (index, point) => boxes.brickBlastExposed(position, index, point, sourceCollider));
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
        if (result && client) client.send(MESSAGES.hit, { victim: target.def.id, damage, ...result } satisfies HitMessage);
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
      if (brickHits.length) this.damageBricks(brickHits, position, BLAST_FRACTURE_STRENGTH * impulseMultiplier);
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
    boxes.step(delta, ({ targetId, damage, credit, boxId }) => {
      const result = this.sim.damage(targetId, damage);
      if (result?.killed) {
        const box = boxes.sandbox.bodies[boxes.indexOf(boxId)]?.linvel();
        this.spawnTargetRagdoll(targetId, box ? { x: box.x * 2, y: box.y * 2 + 2, z: box.z * 2 } : { x: 0, y: 0, z: 0 });
      }
      const client = credit ? this.clients.find((candidate) => candidate.sessionId === credit) : undefined;
      if (result && client) {
        client.send(MESSAGES.hit, {
          victim: targetId,
          damage,
          health: result.health,
          killed: result.killed,
        } satisfies HitMessage);
      }
    }, ({ position, owner, sourceCollider, impulseMultiplier }) =>
      this.applyExplosion(position, owner, sourceCollider, impulseMultiplier));
    this.sentryProjectiles.step(delta, (shot, origin, reach) => {
      if (SENTRY.variants[shot.variant].projectile === "bullet") {
        return this.resolveFirearmRay(origin, shot.direction, reach,
          { damage: shot.damage, boxImpulse: shot.impulse }, shot.ownerId, undefined, shot.id, false);
      }
      const distance = boxes.castSentryShell(origin, shot.direction, reach, this.sentries?.colliderHandle(shot.id));
      if (distance === undefined) return { hit: false, distance: reach };
      const position = {
        x: origin.x + shot.direction.x * distance,
        y: origin.y + shot.direction.y * distance,
        z: origin.z + shot.direction.z * distance,
      };
      boxes.applyBlastImpulse(position, shot.ownerId);
      this.applyExplosion(position, shot.ownerId);
      return { hit: true, distance };
    });
    this.sentries?.step(delta, this.sim.targets.map((target) => ({
      id: target.def.id, x: target.x, y: TARGET_HITBOXES[1].center[1], z: target.z, alive: target.alive,
    })), (shot) => {
      if (!this.sentryProjectiles.emit(shot)) return false;
      this.broadcast(MESSAGES.weaponEffect, {
        kind: SENTRY.variants[shot.variant].projectile === "impactGrenade" ? "sentry-shell" : "firearm",
        shooterId: shot.id, origin: shot.origin,
        end: { x: shot.origin.x + shot.direction.x * 0.2, y: shot.origin.y + shot.direction.y * 0.2,
          z: shot.origin.z + shot.direction.z * 0.2 } } satisfies WeaponEffectMessage);
      return true;
    });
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
    this.medicalKits?.step(delta, this.state.players.values(),
      (position) => this.broadcast(MESSAGES.medicalKitDepleted, position),
      (playerId, feedback) => this.sendMedicalKitFeedback(playerId, feedback));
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
  }

  async onCreate() {
    if (this.mode === "checkpoint") {
      this.sim.targets.length = 0;
      this.staticBlockers = CHECKPOINT_BOXES.map(boxBounds);
      this.brickColliders = CHECKPOINT_BRICKS.map(brickBounds);
      this.bricks = new BrickIntegrity(CHECKPOINT_BRICKS);
      this.shotBlockers.splice(0, this.shotBlockers.length, ...this.staticBlockers, ...this.brickColliders);
      this.boxes = await BoxSim.create(this.shotBlockers, this.staticBlockers, this.brickColliders, []);
      this.round = new CheckpointRound();
      this.state.round.number = this.roundNumber;
    } else {
      this.boxes = await BoxSim.create(this.shotBlockers, ARENA_COLLIDERS);
    }
    this.medicalKits = new MedicalKitPhysics(this.boxes.sandbox.world);
    this.ammoCrates = new AmmoCratePhysics(this.boxes.sandbox.world);
    this.sentries = new SentryPhysics(this.boxes.sandbox.world,
      (handle) => this.boxes!.sandbox.isColliderEnabled(handle),
      (actorId, handle) => this.boxes!.isPlayerCollider(actorId, handle));
    for (let index = 0; index < this.boxes.boxCount; index += 1) {
      const synced = new BoxNetState();
      Object.assign(synced, this.boxes.snapshot(index));
      this.state.boxes.set(synced.id, synced);
    }
    this.sim.firing = this.mode === "range" && GameRoom.targetsFire;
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
    return this.medicalKits?.heldBy(playerId) ?? this.ammoCrates?.heldBy(playerId) ?? this.sentries?.heldBy(playerId);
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

  private canSeePack(eye: Vec3, center: Vec3): boolean {
    const dx = center.x - eye.x, dy = center.y - eye.y, dz = center.z - eye.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 1e-6) return true;
    const direction = { x: dx / distance, y: dy / distance, z: dz / distance };
    const reach = Math.max(0, distance - Math.max(...PHYSICS_ASSET_TUNING.portablePack.halfExtents));
    return nearestBlocker(eye, direction, this.shotBlockers) >= reach && !this.boxes?.castBox(eye, direction, reach);
  }

  private useAmmoCrate(client: Client, message: { id: string }) {
    const player = this.state.players.get(client.sessionId);
    const inventory = this.firearmAmmo.get(client.sessionId);
    if (typeof message?.id !== "string" || !message.id || message.id.length > 64) {
      client.send(MESSAGES.ammoSupply, { result: "invalid-request", remaining: 0, capacity: 0 } satisfies AmmoSupplyMessage);
      return;
    }
    if (!player || !inventory || !this.ammoCrates) {
      client.send(MESSAGES.ammoSupply, { result: "unavailable", remaining: 0, capacity: 0 } satisfies AmmoSupplyMessage);
      return;
    }
    const eye = { x: player.x, y: player.y + EYE_HEIGHT, z: player.z };
    const result = this.ammoCrates.use(message.id, player, (center) => this.canSeePack(eye, center), () => {
      const sticky = {
        ammo: this.stickyAmmo.get(player.id) ?? STICKY_BOMB_CAPACITY,
        magazineSize: STICKY_BOMB_CAPACITY, reserveAmmo: 0, reserve: 0, reloadTimer: 0, refillOnReload: true,
      };
      const changed = refillAmmunition([...inventory.getAll(), sticky]);
      if (changed) this.stickyAmmo.set(player.id, sticky.ammo);
      return changed;
    }, (position) => this.broadcast(MESSAGES.ammoCrateDepleted, position));
    if (result.result === "resupplied") {
      result.reserves = inventory.getAll().map((weapon) => weapon.reserveAmmo);
      result.stickyAmmo = this.stickyAmmo.get(player.id) ?? STICKY_BOMB_CAPACITY;
      client.send(MESSAGES.stickyAmmo, { ammo: result.stickyAmmo });
    }
    client.send(MESSAGES.ammoSupply, result);
  }

  private respawn(id: string) {
    const player = this.state.players.get(id);
    if (!player) return;
    const spawn = this.actorSpawns.get(id) ?? this.pickSpawn();
    if (!respawnPlayerState(player, spawn, PLAYER_MAX_HEALTH)) return;
    this.finishRespawn(player, spawn);
  }

  private finishRespawn(player: PlayerState, spawn: Vec3) {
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
    this.stickyAmmo.set(id, STICKY_BOMB_CAPACITY);
    this.stickyReloadReadyAt.delete(id);
    this.clients.find((client) => client.sessionId === id)?.send(MESSAGES.stickyAmmo, { ammo: STICKY_BOMB_CAPACITY });
    this.boxes?.setAlive(id, true, spawn);
    // The next pose is the first one again, so the teleport is not speed-limited.
    this.lastPoseAt.delete(id);
    const bot = this.bots.get(id);
    if (bot) {
      this.firearmAmmo.get(id)?.reset();
      bot.brain = this.botBrain(player, bot.reactionOffset);
      bot.move = undefined;
      player.yaw = player.team === 1 ? 0 : Math.PI;
      player.pitch = 0;
      player.aiming = false;
    }
    this.broadcast(MESSAGES.respawned, { id, ...spawn } satisfies RespawnedMessage);
  }

  private resetCheckpoint(): void {
    this.round = new CheckpointRound();
    Object.assign(this.state.round, {
      active: false, owner: 0, contested: false, blue: 0, red: 0, winner: 0,
      capturingTeam: 0, captureProgress: 0, number: ++this.roundNumber,
    });
    this.bricks = new BrickIntegrity(CHECKPOINT_BRICKS);
    this.shotBlockers.splice(0, this.shotBlockers.length, ...this.staticBlockers, ...this.brickColliders);
    for (const key of this.state.bricks.keys()) this.boxes?.setBrickIntact(Number(key), true);
    this.state.bricks.clear();
    this.boxes?.clearExplosives();
    this.medicalKits?.clear();
    this.ammoCrates?.clear();
    this.lastShotAt.clear();
    this.lastExplosiveAt.clear();
    this.downedKillers.clear();
    this.broadcast(MESSAGES.resetCheckpointWorld, {});
    for (const player of this.state.players.values()) {
      const spawn = this.actorSpawns.get(player.id);
      if (!spawn) throw new Error("Missing checkpoint spawn");
      this.cancelRevivesFor(player.id);
      Object.assign(player, spawn, { alive: true, health: PLAYER_MAX_HEALTH, deaths: 0, kills: 0 });
      this.firearmAmmo.get(player.id)?.reset();
      this.finishRespawn(player, spawn);
    }
  }

  onJoin(client: Client) {
    const player = new PlayerState();
    const defaultLoadout = getDefaultSoldierLoadout("assault");
    player.id = client.sessionId;
    player.classId = defaultLoadout.classId;
    player.toolOptionIds.push(...defaultLoadout.defaultToolOptionIds);
    if (this.mode !== "range") {
      this.host = client.sessionId;
      player.team = 1;
      if (this.mode === "checkpoint") {
        const spawn = CHECKPOINT_SPAWNS[1][0];
        Object.assign(player, spawn);
        this.actorSpawns.set(player.id, spawn);
      }
    }
    this.addActor(player);
    if (this.mode === "checkpoint") {
      this.addBot(1, CHECKPOINT_SPAWNS[1][1], player.id);
      this.addBot(2, CHECKPOINT_SPAWNS[2][0], player.id);
      this.addBot(2, CHECKPOINT_SPAWNS[2][1], player.id);
    }
    this.botDifficulty.set(client.sessionId, 10);
    this.stickyAmmo.set(client.sessionId, STICKY_BOMB_CAPACITY);
    client.send(MESSAGES.stickyAmmo, { ammo: STICKY_BOMB_CAPACITY });
    client.send(MESSAGES.classLoadoutConfirmed, {
      classId: player.classId,
      toolOptionIds: [...player.toolOptionIds],
    });
  }

  private addActor(player: PlayerState): void {
    this.state.players.set(player.id, player);
    this.boxes?.addPlayer(player.id, player);
    this.firearmAmmo.set(player.id, new WeaponSystem(WEAPON_CATALOGUE));
    this.selectedWeapon.set(player.id, 0);
  }

  onDispose() {
    this.medicalKits?.clear();
    this.ammoCrates?.clear();
    this.sentries?.clear();
    this.sentryProjectiles.clear();
    this.boxes?.dispose();
  }

  onLeave(client: Client, _code: CloseCode) {
    for (const [id, bot] of this.bots) {
      if (bot.owner !== client.sessionId) continue;
      this.bots.delete(id);
      this.removeActor(id);
    }
    this.removeActor(client.sessionId);
  }

  private removeActor(id: string) {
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
    this.sentryRequests.delete(id);
    this.firearmAmmo.delete(id);
    this.selectedWeapon.delete(id);
    this.ragdolls.remove(id);
    this.lastPoseAt.delete(id);
    this.lastShotAt.delete(id);
    this.lastExplosiveAt.delete(id);
    this.stickyAmmo.delete(id);
    this.stickyReloadReadyAt.delete(id);
    this.boxes?.removeStickyBombs(id);
    this.botDifficulty.delete(id);
    this.classLoadoutLocked.delete(id);
    this.cancelRevivesFor(id, "player-unavailable");
    this.downedKillers.delete(id);
    this.actorSpawns.delete(id);
  }
}

export class PracticeRoom extends GameRoom {
  maxClients = 1;
  protected readonly mode = "practice";
}

export class CheckpointRoom extends GameRoom {
  maxClients = 1;
  protected readonly mode = "checkpoint";
}
