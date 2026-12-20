import RAPIER from "@dimforge/rapier3d-compat";
import { PhysicsGrab } from "../../src/game/physicsGrab.js";
import { SENTRY_PROJECTILE_GROUP, TARGET_GROUP } from "../../src/game/physicsGroups.js";
import { stickyBounceVelocity } from "../../src/game/stickyBounce.js";
import { blastImpulsePoint } from "../../src/game/blastImpulse.js";
import { createPhysicsSandbox, type PhysicsSandbox, type PhysicsSandboxOptions } from "../../src/game/physicsSandbox.js";
import { ARENA_COLLIDERS, BRICK_COLLIDERS, PRISTINE_SHOT_BLOCKERS, type Aabb } from "../../shared/arena.js";
import { BLAST_RADIUS, BOMB_BODY, EXPLOSIVE_RULES, isAdhesiveBomb, proximityBombArmed, PROXIMITY_BOMB, type BlastSource, type ExplosiveKind } from "../../shared/explosives.js";
import { attachBomb, followBombAttachment, releaseBombAttachment, type BombAttachment } from "../../src/game/bombAttachment.js";
import { EYE_HEIGHT, GRAB_REACH, PLAYER_BODY_HEIGHT, PLAYER_BODY_RADIUS } from "../../shared/protocol.js";
import { StructuralColliders } from "../../src/game/structuralColliders.js";
import type { RuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import { nearestBlocker, rayBoxDistance, type Vec3 } from "./hitscan.js";
import { TARGET_HITBOXES } from "../../shared/targets.js";
import { BOXES } from "../../shared/physicsBoxes.js";
import { EXPLOSIVE_BARREL, ExplosiveBarrels } from "../../shared/barrels.js";
import { transitionPortableDeployable, type PortableDeployableState } from "../../shared/portableDeployables.js";
import { PLAYER_QUERY_GROUP } from "../../src/game/physicsGroups.js";
import type { LAUNCHER_CATALOGUE, LauncherId } from "../../shared/weapons.js";
import { roundFlightRotation } from "./projectilePresentation.js";

export const BOX_IMPACT_MIN_SPEED = 3;
export const BOX_IMPACT_DAMAGE_PER_MOMENTUM = 4;
export const BOX_IMPACT_MAX_DAMAGE = 100;
const BOX_IMPACT_COOLDOWN = 0.5;
const HOLD_DISTANCE = 2;
// Player bodies follow the latest pose by this share of the gap per physics step,
// so a 20 Hz pose stream does not turn into velocity spikes that kick boxes.
const PLAYER_FOLLOW = 0.35;
const PLAYER_TELEPORT_DISTANCE = 1.5;

export type PlayerPose = { x: number; y: number; z: number; yaw: number; pitch: number };
export type BoxSnapshot = {
  id: string;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  holder: string;
  active: boolean;
  burning: boolean;
  burnFuseTenths: number;
};
export type TargetImpact = { targetId: string; damage: number; boxId: string; credit?: string };
export type Explosion = {
  position: Vec3; owner: string; sourceCollider?: number; impulseMultiplier: number;
  source: BlastSource;
};
export type ExplosiveSnapshot = {
  id: string; kind: ExplosiveKind; x: number; y: number; z: number; holder: string;
  launcherId: LauncherId | "";
  qx: number; qy: number; qz: number; qw: number;
  ownerId: string; lifecycle: string; placementMode: string; armed: boolean;
};

type PlayerEntry = {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  grab: PhysicsGrab;
  pose: PlayerPose;
  alive: boolean;
  heldStickyBomb?: number;
};

/** Server-owned rigid boxes: players push them through kinematic bodies, shots and grabs act on them. */
export class BoxSim {
  private readonly players = new Map<string, PlayerEntry>();
  private readonly boxByCollider = new Map<number, number>();
  private readonly targetColliders = new Map<number, string>();
  private readonly targets = new Map<string, RAPIER.RigidBody>();
  private readonly lastToucher: (string | undefined)[];
  readonly barrels: ExplosiveBarrels;
  private readonly characterController: RAPIER.KinematicCharacterController;
  private readonly blastTransparentColliders = new Set<number>();
  private regions?: StructuralColliders;
  private readonly brickCount: number;
  private readonly impactAt = new Map<number, number>();
  private readonly events = new RAPIER.EventQueue(true);
  private readonly explosives = new Map<number, {
    id: string;
    owner: string;
    kind: ExplosiveKind;
    launcherId?: LauncherId;
    body: RAPIER.RigidBody;
    remaining: number;
    stuck?: boolean;
    armRemaining?: number;
    attachment?: BombAttachment;
    holder?: string;
    previousVelocity: Vec3;
    entryFrom?: Vec3;
    portableState?: PortableDeployableState;
  }>();
  private nextExplosiveId = 0;
  private readonly hooks: RAPIER.PhysicsHooks = {
    filterContactPair: (a, b) => {
      const explosive = this.explosives.get(a) ?? this.explosives.get(b);
      if (explosive) {
        const other = this.explosives.has(a) ? b : a;
        const holder = explosive.holder ? this.players.get(explosive.holder) : undefined;
        if (holder?.collider.handle === other || this.players.get(explosive.owner)?.collider.handle === other) return null;
      }
      return RAPIER.SolverFlags.COMPUTE_IMPULSE;
    },
    filterIntersectionPair: () => true,
  };
  private speeds: number[];
  private elapsed = 0;

  private constructor(readonly sandbox: PhysicsSandbox, private readonly blockers: readonly Aabb[],
    private readonly brickBase: number, private readonly bricks: readonly Aabb[], boxes: typeof BOXES, map?: RuntimeMapWorld) {
    this.brickCount = bricks.length;
    if (map) this.regions = new StructuralColliders(sandbox, map, 0.0001);
    else bricks.forEach(({ blocksBlast }, index) => {
      if (blocksBlast === false) this.blastTransparentColliders.add(sandbox.staticColliders[brickBase + index].handle);
    });
    this.barrels = new ExplosiveBarrels(boxes);
    this.characterController = sandbox.world.createCharacterController(0.01);
    this.characterController.setApplyImpulsesToDynamicBodies(true);
    this.characterController.setCharacterMass(2);
    sandbox.bodies.forEach((body, index) => this.boxByCollider.set(body.collider(0).handle, index));
    this.lastToucher = sandbox.bodies.map(() => undefined);
    this.speeds = sandbox.bodies.map(() => 0);
  }

  static async create(blockers: readonly Aabb[] = PRISTINE_SHOT_BLOCKERS,
    arena = ARENA_COLLIDERS, bricks = BRICK_COLLIDERS, boxes = BOXES, physicsOptions: PhysicsSandboxOptions = {}, map?: RuntimeMapWorld): Promise<BoxSim> {
    return new BoxSim(await createPhysicsSandbox(map ? arena : [...arena, ...bricks], boxes, physicsOptions), blockers, arena.length, bricks, boxes, map);
  }

  moveSoldier(id: string, delta: Vec3): Vec3 | undefined {
    const player = this.players.get(id);
    if (!player?.alive) return undefined;
    this.characterController.computeColliderMovement(player.collider, delta, undefined, PLAYER_QUERY_GROUP,
      (collider) => this.sandbox.isColliderEnabled(collider.handle));
    const movement = this.characterController.computedMovement();
    const current = player.body.translation();
    const next = { x: current.x + movement.x, y: current.y + movement.y, z: current.z + movement.z };
    player.body.setTranslation(next, true);
    player.body.setNextKinematicTranslation(next);
    this.sandbox.world.propagateModifiedBodyPositionsToColliders();
    return { ...next, y: next.y - PLAYER_BODY_HEIGHT / 2 };
  }

  clearExplosives(): void {
    for (const [handle, explosive] of this.explosives) {
      this.clearStickyHolder(handle, explosive);
      this.sandbox.world.removeRigidBody(explosive.body);
    }
    this.explosives.clear();
  }

  /** Enables or removes the static collision of one structural brick. */
  setBrickIntact(index: number, intact: boolean): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.brickCount) {
      throw new RangeError(`Unknown brick: ${index}`);
    }
    if (this.regions) this.regions.changed(index);
    else this.sandbox.setStaticColliderEnabled(this.brickBase + index, intact);
  }

  flushStructuralChanges() { this.regions?.flush(); }

  isBrickIntact(index: number): boolean {
    if (this.regions) return !!this.regions.collider(index);
    const collider = this.sandbox.staticColliders[this.brickBase + index];
    if (!collider) throw new RangeError(`Unknown brick: ${index}`);
    return this.sandbox.isColliderEnabled(collider.handle);
  }

  brickIndexForCollider(handle: number, origin?: Vec3, direction?: Vec3): number | undefined {
    if (this.regions) {
      return origin && direction ? this.regions.hitBrick(handle, origin, direction) : this.regions.members(handle)?.[0];
    }
    const index = this.sandbox.staticColliders.findIndex((collider) => collider.handle === handle) - this.brickBase;
    return index >= 0 && index < this.brickCount ? index : undefined;
  }

  /** True when nothing but the brick itself lies between the blast and `point`. */
  brickBlastExposed(origin: Vec3, index: number, point: Vec3, sourceCollider?: number): boolean {
    const collider = this.regions ? this.regions.collider(index) : this.sandbox.staticColliders[this.brickBase + index];
    if (!collider) return false;
    // Excluding the entire coarse collider must not let a blast through its neighbours.
    const siblings = this.regions?.members(collider.handle);
    if (siblings && siblings.length > 1) {
      const dx = point.x - origin.x, dy = point.y - origin.y, dz = point.z - origin.z;
      const length = Math.hypot(dx, dy, dz);
      if (length > 0.001) {
        const ray = { x: dx / length, y: dy / length, z: dz / length };
        for (const id of siblings) if (id !== index &&
          (rayBoxDistance(origin, ray, this.bricks[id]) ?? Infinity) <= length - 0.001) return false;
      }
    }
    return this.blastStrength(origin, point, undefined, collider.handle, sourceCollider) > 0;
  }

  get boxCount(): number {
    return this.sandbox.bodies.length;
  }

  boxId(index: number): string {
    return this.sandbox.boxIds[index];
  }

  indexOf(id: string): number {
    return this.sandbox.boxIds.indexOf(id);
  }

  setTrainingBarrel(index: number, feet?: Vec3): void {
    const body = this.sandbox.bodies[index];
    if (!body || !this.boxId(index).startsWith("training-barrel-")) throw new RangeError("Unknown training barrel");
    this.resetBarrel(index, feet);
  }

  resetBarrel(index: number, feet?: Vec3): void {
    const body = this.sandbox.bodies[index];
    if (!body || !this.sandbox.boxBarrels[index]) throw new RangeError(`Unknown barrel: ${index}`);
    const holder = this.holderOf(index);
    if (holder) this.release(holder);
    this.lastToucher[index] = undefined;
    this.impactAt.delete(index);
    if (this.barrels.isExplosive(index)) this.barrels.register(index);
    if (feet) {
      body.setTranslation({ ...feet, y: feet.y + this.sandbox.boxSizes[index] / 2 }, true);
      body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.sandbox.setBoxEnabled(index, feet !== undefined);
  }

  addPlayer(id: string, feet: Vec3): void {
    if (this.players.has(id)) return;
    const body = this.sandbox.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        feet.x,
        feet.y + PLAYER_BODY_HEIGHT / 2,
        feet.z,
      ),
    );
    const collider = this.sandbox.world.createCollider(
      RAPIER.ColliderDesc.cylinder(PLAYER_BODY_HEIGHT / 2, PLAYER_BODY_RADIUS),
      body,
    );
    this.players.set(id, {
      body,
      collider,
      grab: new PhysicsGrab(this.sandbox.bodies),
      pose: { x: feet.x, y: feet.y, z: feet.z, yaw: 0, pitch: 0 },
      alive: true,
    });
  }

  isPlayerCollider(id: string, handle: number): boolean {
    return this.players.get(id)?.collider.handle === handle;
  }

  removePlayer(id: string): void {
    const player = this.players.get(id);
    if (!player) return;
    player.grab.drop();
    this.releaseStickyBomb(id);
    this.sandbox.world.removeRigidBody(player.body);
    this.players.delete(id);
  }

  setPose(id: string, pose: PlayerPose): void {
    const player = this.players.get(id);
    if (player) player.pose = pose;
  }

  teleportPlayer(id: string, feet: Vec3): void {
    const player = this.players.get(id);
    if (!player) return;
    player.pose = { ...player.pose, ...feet };
    const center = { x: feet.x, y: feet.y + PLAYER_BODY_HEIGHT / 2, z: feet.z };
    player.body.setTranslation(center, true);
    player.body.setNextKinematicTranslation(center);
    this.sandbox.world.propagateModifiedBodyPositionsToColliders();
  }

  /** A dead player drops what they hold and stops blocking or pushing boxes. */
  setAlive(id: string, alive: boolean, feet?: Vec3): void {
    const player = this.players.get(id);
    if (!player) return;
    player.alive = alive;
    player.collider.setEnabled(alive);
    if (!alive) {
      player.grab.drop();
      this.releaseStickyBomb(id);
    }
    if (feet) this.teleportPlayer(id, feet);
  }

  holderOf(index: number): string {
    for (const [id, player] of this.players) {
      if (player.grab.heldIndex === index) return id;
    }
    return "";
  }

  heldBy(id: string): number | undefined {
    return this.players.get(id)?.grab.heldIndex;
  }

  hasHeldObject(id: string): boolean {
    const player = this.players.get(id);
    return player?.grab.heldIndex !== undefined || player?.heldStickyBomb !== undefined;
  }

  private eye(pose: PlayerPose): Vec3 {
    return { x: pose.x, y: pose.y + EYE_HEIGHT, z: pose.z };
  }

  private aim(pose: PlayerPose): Vec3 {
    const horizontal = Math.cos(pose.pitch);
    return {
      x: Math.sin(pose.yaw) * horizontal,
      y: Math.sin(pose.pitch),
      z: -Math.cos(pose.yaw) * horizontal,
    };
  }

  /** Validates reach, line of sight and exclusivity before letting a player hold a box. */
  grab(id: string, boxId: string): boolean {
    const player = this.players.get(id);
    const index = this.indexOf(boxId);
    if (!player || !player.alive || index < 0 || player.grab.heldIndex !== undefined || player.heldStickyBomb !== undefined) return false;
    if (this.holderOf(index) || !this.sandbox.bodies[index].isEnabled()) return false;
    const center = this.sandbox.bodies[index].translation();
    const eye = this.eye(player.pose);
    const dx = center.x - eye.x;
    const dy = center.y - eye.y;
    const dz = center.z - eye.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance > GRAB_REACH) return false;
    if (distance > 1e-6) {
      const wall = nearestBlocker(eye, { x: dx / distance, y: dy / distance, z: dz / distance }, this.blockers);
      if (wall < distance - this.sandbox.boxSizes[index]) return false;
    }
    player.grab.pickup(index);
    this.lastToucher[index] = id;
    return true;
  }

  /** Validates reach and line of sight before any player can pick up a deployed sticky bomb. */
  grabStickyBomb(id: string, stickyId: string): boolean {
    const player = this.players.get(id);
    const entry = [...this.explosives.entries()].find(([, bomb]) => bomb.id === stickyId && isAdhesiveBomb(bomb.kind));
    if (!player || !player.alive || player.grab.heldIndex !== undefined || player.heldStickyBomb !== undefined || !entry) return false;
    const [handle, bomb] = entry;
    if (bomb.holder || !bomb.portableState) return false;
    const portableState = transitionPortableDeployable(bomb.portableState, { type: "pick-up", actorId: id });
    if (!portableState) return false;
    const center = bomb.body.translation();
    const eye = this.eye(player.pose);
    const dx = center.x - eye.x;
    const dy = center.y - eye.y;
    const dz = center.z - eye.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance > GRAB_REACH) return false;
    if (distance > 1e-6) {
      const wall = nearestBlocker(eye, { x: dx / distance, y: dy / distance, z: dz / distance }, this.blockers);
      if (wall < distance - 0.14) return false;
    }
    bomb.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    bomb.body.setGravityScale(0, true);
    bomb.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    bomb.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    bomb.body.collider(0).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    bomb.holder = id;
    bomb.portableState = portableState;
    bomb.stuck = false;
    bomb.attachment = undefined;
    if (bomb.kind === "proximityBomb") bomb.armRemaining = PROXIMITY_BOMB.armSeconds;
    player.heldStickyBomb = handle;
    return true;
  }

  releaseStickyBomb(id: string): boolean {
    const player = this.players.get(id);
    const handle = player?.heldStickyBomb;
    if (!player || handle === undefined) return false;
    const bomb = this.explosives.get(handle);
    if (!bomb) {
      player.heldStickyBomb = undefined;
      return false;
    }
    const portableState = bomb.portableState
      ? transitionPortableDeployable(bomb.portableState, { type: "drop", actorId: id })
      : undefined;
    if (bomb.portableState && !portableState) return false;
    player.heldStickyBomb = undefined;
    bomb.portableState = portableState;
    bomb.holder = undefined;
    bomb.stuck = false;
    bomb.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    bomb.body.setGravityScale(1, true);
    bomb.body.collider(0).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    return true;
  }

  release(id: string): boolean {
    const boxDropped = this.players.get(id)?.grab.drop() ?? false;
    return this.releaseStickyBomb(id) || boxDropped;
  }

  throwHeld(id: string, direction: Vec3): boolean {
    const player = this.players.get(id);
    if (!player) return false;
    if (player.heldStickyBomb !== undefined) {
      const bomb = this.explosives.get(player.heldStickyBomb);
      if (!bomb) { player.heldStickyBomb = undefined; return false; }
      const length = Math.hypot(direction.x, direction.y, direction.z);
      if (!Number.isFinite(length) || length < 1e-6) return false;
      this.releaseStickyBomb(id);
      const impulse = bomb.body.mass() * 10 / length;
      bomb.body.applyImpulse({ x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse }, true);
      return true;
    }
    const index = player.grab.heldIndex;
    if (index !== undefined) this.lastToucher[index] = id;
    return player.grab.throw(direction);
  }

  /** Nearest box hit by a ray within maxDistance, if any. */
  castBox(origin: Vec3, direction: Vec3, maxDistance: number): { index: number; distance: number } | undefined {
    const hit = this.sandbox.world.castRay(
      new RAPIER.Ray(origin, direction),
      maxDistance,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (collider) => this.boxByCollider.has(collider.handle) && this.sandbox.isColliderEnabled(collider.handle),
    );
    if (!hit) return undefined;
    const index = this.boxByCollider.get(hit.collider.handle);
    return index === undefined ? undefined : { index, distance: hit.timeOfImpact };
  }

  castProjectileBox(origin: Vec3, direction: Vec3, maxDistance: number, radius: number): { index: number; distance: number } | undefined {
    const hit = this.sandbox.world.castShape(
      origin,
      { x: 0, y: 0, z: 0, w: 1 },
      direction,
      new RAPIER.Ball(radius),
      0,
      maxDistance,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (collider) => this.boxByCollider.has(collider.handle) && this.sandbox.isColliderEnabled(collider.handle),
    );
    if (!hit) return undefined;
    const index = this.boxByCollider.get(hit.collider.handle);
    return index === undefined ? undefined : { index, distance: hit.time_of_impact };
  }

  castSentryShell(origin: Vec3, direction: Vec3, reach: number, sourceCollider?: number): number | undefined {
    const hit = this.sandbox.world.castShape(
      origin, { x: 0, y: 0, z: 0, w: 1 }, direction,
      new RAPIER.Ball(EXPLOSIVE_RULES.impactGrenade.radius), 0, reach, true,
      undefined, SENTRY_PROJECTILE_GROUP, undefined, undefined,
      (collider) => collider.handle !== sourceCollider && !this.explosives.has(collider.handle) &&
        this.sandbox.isColliderEnabled(collider.handle),
    );
    return hit?.time_of_impact;
  }

  /** Applies a shot impulse at the box centre and reports the impulse and speed change. */
  applyShotImpulse(index: number, direction: Vec3, impulse: number, shooter: string): { impulse: number; speedChange: number } {
    const body = this.sandbox.bodies[index];
    body.applyImpulse({ x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse }, true);
    this.lastToucher[index] = shooter;
    return { impulse, speedChange: impulse / body.mass() };
  }

  /**
   * Firearm or blast damage to a box. Only explosive barrels take damage; returns their remaining
   * health (undefined for other boxes). The attacker is credited for a resulting detonation.
   */
  damageBox(index: number, damage: number, attacker: string, fuseSeconds = 0, criticalBlast = false): number | undefined {
    const health = this.barrels.damage(index, damage, fuseSeconds, criticalBlast);
    if (health !== undefined) this.lastToucher[index] = attacker;
    return health;
  }

  launchExplosive(owner: string, kind: ExplosiveKind, origin: Vec3, direction: Vec3, launcher?: (typeof LAUNCHER_CATALOGUE)[number]): boolean {
    if (this.explosives.size >= 48) return false;
    const config = EXPLOSIVE_RULES[kind];
    const speed = launcher?.projectileSpeed ?? config.speed;
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length < 1e-6) return false;
    const velocity = { x: direction.x * speed / length, y: direction.y * speed / length, z: direction.z * speed / length };
    const body = this.sandbox.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setLinvel(velocity.x, velocity.y, velocity.z)
        .setGravityScale(launcher?.projectileGravityScale ?? 1)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    const collider = this.sandbox.world.createCollider(
      (isAdhesiveBomb(kind)
        ? RAPIER.ColliderDesc.cuboid(BOMB_BODY.half.x, BOMB_BODY.half.y, BOMB_BODY.half.z)
        : RAPIER.ColliderDesc.ball(config.radius))
        .setMass(config.mass)
        .setRestitution(kind === "grenade" ? 0.45 : 0)
        .setCollisionGroups(0x0002fffc)
        .setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    const id = String(++this.nextExplosiveId);
    this.explosives.set(collider.handle, {
      id,
      owner,
      kind,
      launcherId: launcher?.id,
      body,
      remaining: config.lifetime,
      armRemaining: kind === "proximityBomb" ? PROXIMITY_BOMB.armSeconds : undefined,
      previousVelocity: velocity,
      entryFrom: kind === "impactGrenade" ? body.translation() : undefined,
      ...(isAdhesiveBomb(kind) ? {
        portableState: {
          id,
          kind: kind === "proximityBomb" ? "proximity-bomb" as const : "sticky-bomb" as const,
          ownerId: owner,
          placementMode: "surface-attached" as const,
          lifecycle: "in-flight" as const,
        },
      } : {}),
    });
    return true;
  }

  detonateStickyBombs(owner: string, onExplosion: (explosion: Explosion) => void): number {
    const bombs = [...this.explosives.entries()].filter(([, value]) => value.owner === owner && value.kind === "stickyBomb");
    for (const [handle, bomb] of bombs) {
      const position = bomb.body.translation();
      this.clearStickyHolder(handle, bomb);
      this.explosives.delete(handle);
      this.sandbox.world.removeRigidBody(bomb.body);
      this.explode(position, owner, onExplosion);
    }
    return bombs.length;
  }

  removeStickyBombs(owner: string): number {
    const bombs = [...this.explosives.entries()].filter(([, value]) => value.owner === owner && isAdhesiveBomb(value.kind));
    for (const [handle, bomb] of bombs) {
      this.clearStickyHolder(handle, bomb);
      this.explosives.delete(handle);
      this.sandbox.world.removeRigidBody(bomb.body);
    }
    return bombs.length;
  }

  detonateProximityBombs(hostileInReach: (owner: string, position: Vec3) => boolean,
    onExplosion: (explosion: Explosion) => void): number {
    const bombs = [...this.explosives.entries()].filter(([, bomb]) =>
      proximityBombArmed(bomb) && !bomb.holder && hostileInReach(bomb.owner, bomb.body.translation()));
    for (const [handle, bomb] of bombs) {
      const position = bomb.body.translation();
      this.explosives.delete(handle);
      this.sandbox.world.removeRigidBody(bomb.body);
      this.explode(position, bomb.owner, onExplosion);
    }
    return bombs.length;
  }

  private clearStickyHolder(handle: number, bomb: { holder?: string }): void {
    if (!bomb.holder) return;
    const player = this.players.get(bomb.holder);
    if (player?.heldStickyBomb === handle) player.heldStickyBomb = undefined;
    bomb.holder = undefined;
  }

  explosiveSnapshots(): ExplosiveSnapshot[] {
    return [...this.explosives.values()].map((bomb) => {
      const { id, kind, owner, body, holder, portableState, launcherId } = bomb;
      const rotation = launcherId ? roundFlightRotation(body.linvel()) : body.rotation();
      return { id, kind, launcherId: launcherId ?? "", ...body.translation(), holder: holder ?? "", armed: proximityBombArmed(bomb),
      qx: rotation.x, qy: rotation.y, qz: rotation.z, qw: rotation.w,
      ...(portableState ? {
        ownerId: portableState.ownerId,
        lifecycle: portableState.lifecycle,
        placementMode: portableState.placementMode,
      } : { ownerId: owner, lifecycle: "in-flight" as const, placementMode: "physical" as const }),
      };
    });
  }

  blastStrength(origin: Vec3, point: Vec3, excludeBody?: RAPIER.RigidBody, excludeCollider?: number, additionalExcludeCollider?: number): number {
    const x = point.x - origin.x;
    const y = point.y - origin.y;
    const z = point.z - origin.z;
    const distance = Math.hypot(x, y, z);
    if (distance >= BLAST_RADIUS) return 0;
    if (distance > 0.001) {
      const hit = this.sandbox.world.castRay(
        new RAPIER.Ray(origin, { x: x / distance, y: y / distance, z: z / distance }),
        distance - 0.001, true, undefined, undefined, undefined, excludeBody,
        (collider) => collider.handle !== excludeCollider && collider.handle !== additionalExcludeCollider && this.sandbox.isColliderEnabled(collider.handle) && !this.targetColliders.has(collider.handle) &&
          !this.explosives.has(collider.handle) && !this.blastTransparentColliders.has(collider.handle) &&
          this.bricks[this.regions?.members(collider.handle)?.[0] ?? -1]?.blocksBlast !== false &&
          ![...this.players.values()].some((player) => player.collider.handle === collider.handle),
      );
      if (hit) return 0;
    }
    return 1 - distance / BLAST_RADIUS;
  }

  private blastImpulseMultiplier(sourceBody?: RAPIER.RigidBody): number {
    return sourceBody && this.sandbox.boxBarrels[this.sandbox.bodies.indexOf(sourceBody)] === "explosive"
      ? EXPLOSIVE_BARREL.blastImpulseMultiplier : 1;
  }

  applyBlastImpulse(position: Vec3, owner: string, sourceBody?: RAPIER.RigidBody): void {
    const affected: { index: number; body: RAPIER.RigidBody; strength: number; direction: Vec3; length: number }[] = [];
    const multiplier = this.blastImpulseMultiplier(sourceBody);
    for (const [index, body] of this.sandbox.bodies.entries()) {
      if (!body.isEnabled()) continue;
      const point = body.translation();
      const strength = this.blastStrength(position, point, body, sourceBody?.collider(0).handle);
      if (strength <= 0) continue;
      const direction = { x: point.x - position.x, y: point.y - position.y, z: point.z - position.z };
      affected.push({ index, body, strength, direction, length: Math.hypot(direction.x, direction.y, direction.z) });
    }
    // Apply all physical impulses before evaluating blast damage/ignition.
    for (const { index, body, strength, direction, length } of affected) {
      for (const player of this.players.values()) {
        if (player.grab.heldIndex === index) player.grab.drop();
      }
      const force = 6 * strength * multiplier;
      const impulse = length < 0.001
        ? { x: 0, y: force, z: 0 }
        : { x: direction.x * force / length, y: direction.y * force / length, z: direction.z * force / length };
      body.applyImpulseAtPoint(impulse, blastImpulsePoint(body.translation(), impulse, index), true);
      this.lastToucher[index] = owner;
    }
    for (const { index, strength } of affected) {
      this.damageBox(index, EXPLOSIVE_BARREL.blastDamage * strength, owner, 0, true);
    }
  }

  /** Removes a detonated barrel and explodes it with the shared explosive blast. */
  private detonateBarrel(index: number, onExplosion: (explosion: Explosion) => void): void {
    const sourceBody = this.sandbox.bodies[index];
    const position = { ...sourceBody.translation() };
    for (const player of this.players.values()) {
      if (player.grab.heldIndex === index) player.grab.drop();
    }
    this.explode(position, this.lastToucher[index] ?? "", onExplosion, sourceBody);
    this.sandbox.setBoxEnabled(index, false);
  }

  private explode(
    position: Vec3, owner: string, onExplosion: (explosion: Explosion) => void,
    sourceBody?: RAPIER.RigidBody, source: BlastSource = "standard",
  ): void {
    this.applyBlastImpulse(position, owner, sourceBody);
    const fromBarrel = sourceBody && this.sandbox.boxBarrels[this.sandbox.bodies.indexOf(sourceBody)] === "explosive";
    onExplosion({
      position,
      owner,
      ...(sourceBody ? { sourceCollider: sourceBody.collider(0).handle } : {}),
      impulseMultiplier: this.blastImpulseMultiplier(sourceBody),
      source: fromBarrel ? "barrel" : source,
    });
  }

  /** Keeps a kinematic body per AI target so boxes collide with them. */
  setTarget(id: string, x: number, z: number, alive: boolean): void {
    let body = this.targets.get(id);
    if (!body) {
      body = this.sandbox.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0, z),
      );
      const shapes = TARGET_HITBOXES.map(({ center, half }) =>
        RAPIER.ColliderDesc.cuboid(...half).setTranslation(...center));
      for (const shape of shapes) {
        const collider = this.sandbox.world.createCollider(shape.setCollisionGroups(TARGET_GROUP), body);
        this.targetColliders.set(collider.handle, id);
      }
      this.targets.set(id, body);
    }
    body.setNextKinematicTranslation({ x, y: 0, z });
    for (let i = 0; i < body.numColliders(); i += 1) body.collider(i).setEnabled(alive);
  }

  /** Targets and players are moving bodies, so sticky bombs bounce off them instead of sticking. */
  private isStickyBounceSurface(handle: number): boolean {
    if (this.targetColliders.has(handle)) return true;
    for (const player of this.players.values()) if (player.collider.handle === handle) return true;
    return false;
  }

  /** Advances the simulation; fast boxes that touch a target are reported through onImpact. */
  step(delta: number, onImpact: (impact: TargetImpact) => void, onExplosion: (explosion: Explosion) => void = () => {}): void {
    const timestep = this.sandbox.world.timestep;
    this.sandbox.step(
      delta,
      () => this.beforeStep(),
      () => this.afterStep(timestep, onImpact, onExplosion),
      this.events,
      this.hooks,
    );
  }

  snapshot(index: number): BoxSnapshot {
    const body = this.sandbox.bodies[index];
    const position = body.translation();
    const rotation = body.rotation();
    return {
      id: this.boxId(index),
      x: position.x,
      y: position.y,
      z: position.z,
      qx: rotation.x,
      qy: rotation.y,
      qz: rotation.z,
      qw: rotation.w,
      holder: this.holderOf(index),
      active: body.isEnabled(),
      burning: this.barrels.isBurning(index),
      burnFuseTenths: Math.ceil(this.barrels.remainingBurnSeconds(index) * 10),
    };
  }

  dispose(): void {
    this.sandbox.world.removeCharacterController(this.characterController);
    this.events.free();
    this.sandbox.world.free();
  }

  private beforeStep(): void {
    for (const [playerId, player] of this.players) {
      const { pose, body } = player;
      const target = { x: pose.x, y: pose.y + PLAYER_BODY_HEIGHT / 2, z: pose.z };
      const current = body.translation();
      const gap = Math.hypot(target.x - current.x, target.y - current.y, target.z - current.z);
      const follow = gap > PLAYER_TELEPORT_DISTANCE ? 1 : PLAYER_FOLLOW;
      body.setNextKinematicTranslation({
        x: current.x + (target.x - current.x) * follow,
        y: current.y + (target.y - current.y) * follow,
        z: current.z + (target.z - current.z) * follow,
      });
      if (!player.alive) continue;
      const eye = this.eye(pose);
      if (player.heldStickyBomb !== undefined) {
        const bomb = this.explosives.get(player.heldStickyBomb);
        if (!bomb || !bomb.holder) { player.heldStickyBomb = undefined; }
        else {
          const position = bomb.body.translation();
          const distance = Math.hypot(position.x - eye.x, position.y - eye.y, position.z - eye.z);
          if (distance > 4.5) this.releaseStickyBomb(playerId);
          else {
            const anchor = { x: eye.x + this.aim(pose).x * HOLD_DISTANCE, y: eye.y + this.aim(pose).y * HOLD_DISTANCE, z: eye.z + this.aim(pose).z * HOLD_DISTANCE };
            const vx = (anchor.x - position.x) * 10;
            const vy = (anchor.y - position.y) * 10;
            const vz = (anchor.z - position.z) * 10;
            const scale = Math.min(1, 8 / (Math.hypot(vx, vy, vz) || 1));
            bomb.body.setLinvel({ x: vx * scale, y: vy * scale, z: vz * scale }, true);
          }
        }
      }
      if (player.grab.heldIndex === undefined) continue;
      const aim = this.aim(pose);
      player.grab.update(
        { x: eye.x + aim.x * HOLD_DISTANCE, y: eye.y + aim.y * HOLD_DISTANCE, z: eye.z + aim.z * HOLD_DISTANCE },
        eye,
      );
    }
  }

  enteredWater?: (from: Vec3, to: Vec3, owner: string) => boolean;

  private afterStep(timestep: number, onImpact: (impact: TargetImpact) => void, onExplosion: (explosion: Explosion) => void): void {
    this.elapsed += timestep;
    const impacts = new Map<number, number>();
    const recordImpact = (handle: number, other: number) => {
      const explosive = this.explosives.get(handle);
      if (!explosive || (explosive.kind !== "impactGrenade" && !isAdhesiveBomb(explosive.kind))) return;
      const recorded = impacts.get(handle);
      // A sticky bomb touching a body and a real surface in the same step sticks to the surface.
      if (recorded === undefined || (isAdhesiveBomb(explosive.kind) && this.isStickyBounceSurface(recorded) && !this.isStickyBounceSurface(other))) {
        impacts.set(handle, other);
      }
    };
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      recordImpact(a, b);
      recordImpact(b, a);
      const index = this.boxByCollider.get(a) ?? this.boxByCollider.get(b);
      const targetId = this.targetColliders.get(a) ?? this.targetColliders.get(b);
      if (index === undefined || targetId === undefined) return;
      const last = this.impactAt.get(index);
      if (last !== undefined && this.elapsed - last < BOX_IMPACT_COOLDOWN) return;
      const body = this.sandbox.bodies[index];
      const velocity = body.linvel();
      const speed = Math.max(this.speeds[index], Math.hypot(velocity.x, velocity.y, velocity.z));
      if (speed < BOX_IMPACT_MIN_SPEED) return;
      this.impactAt.set(index, this.elapsed);
      const damage = Math.min(
        BOX_IMPACT_MAX_DAMAGE,
        Math.max(1, Math.round(body.mass() * speed * BOX_IMPACT_DAMAGE_PER_MOMENTUM)),
      );
      onImpact({ targetId, damage, boxId: this.boxId(index), credit: this.lastToucher[index] });
    });
    for (const [handle, explosive] of this.explosives) {
      if (this.enteredWater && explosive.entryFrom) {
        const to = explosive.body.translation();
        explosive.entryFrom = this.enteredWater(explosive.entryFrom, to, explosive.owner) ? undefined : to;
      }
      explosive.remaining -= timestep;
      if (explosive.attachment && !followBombAttachment(explosive.body, explosive.attachment,
        (collider) => this.sandbox.isColliderEnabled(collider))) {
        const explode = proximityBombArmed(explosive), position = explosive.body.translation();
        explosive.attachment = undefined;
        explosive.stuck = false;
        if (explosive.kind === "proximityBomb") explosive.armRemaining = PROXIMITY_BOMB.armSeconds;
        releaseBombAttachment(explosive.body);
        if (explosive.portableState) explosive.portableState = transitionPortableDeployable(explosive.portableState, { type: "detach" });
        if (explode) {
          this.explosives.delete(handle);
          this.sandbox.world.removeRigidBody(explosive.body);
          this.explode(position, explosive.owner, onExplosion);
          continue;
        }
      }
      const other = impacts.get(handle);
      const hit = other !== undefined;
      if (isAdhesiveBomb(explosive.kind) && explosive.holder && explosive.remaining > 0) {
        explosive.previousVelocity = explosive.body.linvel();
        continue;
      }
      if (isAdhesiveBomb(explosive.kind) && hit && !explosive.stuck) {
        if (this.isStickyBounceSurface(other)) {
          const otherCollider = this.sandbox.world.getCollider(other);
          if (otherCollider) {
            explosive.body.setLinvel(stickyBounceVelocity(this.sandbox.world, explosive.body.collider(0), otherCollider, explosive.previousVelocity), true);
          }
          explosive.previousVelocity = explosive.body.linvel();
          continue;
        }
        const support = this.sandbox.world.getCollider(other);
        if (!support || !this.sandbox.isColliderEnabled(other)) continue;
        const attachment = attachBomb(explosive.body, support);
        if (!attachment) continue;
        explosive.attachment = attachment;
        explosive.stuck = true;
        if (explosive.portableState) {
          explosive.portableState = transitionPortableDeployable(explosive.portableState, { type: "place" });
        }
        continue;
      }
      if (explosive.stuck && explosive.armRemaining !== undefined) {
        explosive.armRemaining = Math.max(0, explosive.armRemaining - timestep);
      }
      if (!explosive.stuck) explosive.previousVelocity = explosive.body.linvel();
      if (isAdhesiveBomb(explosive.kind) ? explosive.remaining > 0 : !hit && explosive.remaining > 0) continue;
      const position = explosive.body.translation();
      this.clearStickyHolder(handle, explosive);
      this.explosives.delete(handle);
      this.sandbox.world.removeRigidBody(explosive.body);
      if (hit && explosive.kind === "impactGrenade") {
        this.explode(position, explosive.owner, onExplosion, undefined, "launcher");
      } else if (explosive.kind === "grenade") {
        this.explode(position, explosive.owner, onExplosion, undefined, "grenade");
      }
    }
    for (const index of this.barrels.step(timestep)) this.detonateBarrel(index, onExplosion);
    this.speeds = this.sandbox.bodies.map((body) => {
      const velocity = body.linvel();
      return Math.hypot(velocity.x, velocity.y, velocity.z);
    });
  }
}
