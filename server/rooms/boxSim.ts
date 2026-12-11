import RAPIER from "@dimforge/rapier3d-compat";
import { PhysicsGrab } from "../../src/game/physicsGrab.js";
import { PhysicsDebris } from "../../src/game/physicsDebris.js";
import { createPhysicsSandbox, type PhysicsSandbox } from "../../src/game/physicsSandbox.js";
import { ARENA_BOXES, ARENA_COLLIDERS, SHOT_BLOCKERS, type Aabb } from "../../shared/arena.js";
import { ARENA_STRUCTURE } from "../../shared/structures.js";
import { BLAST_RADIUS, EXPLOSIVE_RULES, type ExplosiveKind } from "../../shared/explosives.js";
import { EYE_HEIGHT, GRAB_REACH } from "../../shared/protocol.js";
import { nearestBlocker, type Vec3 } from "./hitscan.js";
import { RagdollSim } from "./ragdollSim.js";
import type { RagdollKind, RagdollSnapshot } from "../../shared/ragdolls.js";

export const PLAYER_BODY_RADIUS = 0.34;
export const PLAYER_BODY_HEIGHT = 1.72;
export const BOX_IMPACT_MIN_SPEED = 3;
export const BOX_IMPACT_DAMAGE_PER_MOMENTUM = 4;
export const BOX_IMPACT_MAX_DAMAGE = 100;
const BOX_IMPACT_COOLDOWN = 0.5;
const HOLD_DISTANCE = 2;
// Player bodies follow the latest pose by this share of the gap per physics step,
// so a 20 Hz pose stream does not turn into velocity spikes that kick boxes.
const PLAYER_FOLLOW = 0.35;
const PLAYER_TELEPORT_DISTANCE = 1.5;
const STRUCTURE_COLLIDER_INDEXES = new Map<string, number[]>();
for (const [index, box] of ARENA_BOXES.filter((item) => item.collidable !== false).entries()) {
  const indexes = STRUCTURE_COLLIDER_INDEXES.get(box.id) ?? [];
  indexes.push(index);
  STRUCTURE_COLLIDER_INDEXES.set(box.id, indexes);
  if (box.id.startsWith("test-wall-north-panel-")) {
    const parentIndexes = STRUCTURE_COLLIDER_INDEXES.get("test-wall-north") ?? [];
    parentIndexes.push(index);
    STRUCTURE_COLLIDER_INDEXES.set("test-wall-north", parentIndexes);
  }
}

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
};
export type TargetImpact = { targetId: string; damage: number; boxId: string; credit?: string };
export type Explosion = { position: Vec3; owner: string };
export type ExplosiveSnapshot = { id: string; kind: ExplosiveKind; x: number; y: number; z: number };

type PlayerEntry = {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  grab: PhysicsGrab;
  pose: PlayerPose;
  alive: boolean;
};

/** Server-owned rigid boxes: players push them through kinematic bodies, shots and grabs act on them. */
export class BoxSim {
  readonly debris: PhysicsDebris;
  readonly ragdolls: RagdollSim;
  private readonly players = new Map<string, PlayerEntry>();
  private readonly boxByCollider = new Map<number, number>();
  private readonly targetColliders = new Map<number, string>();
  private readonly targets = new Map<string, RAPIER.RigidBody>();
  private readonly lastToucher: (string | undefined)[];
  private readonly impactAt = new Map<number, number>();
  private readonly events = new RAPIER.EventQueue(true);
  private readonly explosives = new Map<number, {
    id: string;
    owner: string;
    kind: ExplosiveKind;
    body: RAPIER.RigidBody;
    remaining: number;
  }>();
  private nextExplosiveId = 0;
  private readonly hooks: RAPIER.PhysicsHooks = {
    filterContactPair: (a, b) => {
      const explosive = this.explosives.get(a) ?? this.explosives.get(b);
      if (explosive) {
        const other = this.explosives.has(a) ? b : a;
        if (this.players.get(explosive.owner)?.collider.handle === other) return null;
      }
      return RAPIER.SolverFlags.COMPUTE_IMPULSE;
    },
    filterIntersectionPair: () => true,
  };
  private speeds: number[];
  private elapsed = 0;

  private constructor(readonly sandbox: PhysicsSandbox, private readonly blockers: readonly Aabb[]) {
    this.debris = new PhysicsDebris(sandbox.world);
    this.ragdolls = new RagdollSim(sandbox.world);
    sandbox.bodies.forEach((body, index) => this.boxByCollider.set(body.collider(0).handle, index));
    this.lastToucher = sandbox.bodies.map(() => undefined);
    this.speeds = sandbox.bodies.map(() => 0);
  }

  static async create(blockers: readonly Aabb[] = SHOT_BLOCKERS): Promise<BoxSim> {
    return new BoxSim(await createPhysicsSandbox(ARENA_COLLIDERS), blockers);
  }

  setStructureAttached(id: string, attached: boolean): boolean {
    const component = ARENA_STRUCTURE.components.find((item) => item.id === id);
    if (!component) {
      throw new Error(`Unknown structure component: ${id}`);
    }
    const indexes = STRUCTURE_COLLIDER_INDEXES.get(id);
    if (indexes === undefined || indexes.length === 0) {
      throw new Error(`Missing structure collider index: ${id}`);
    }
    for (const index of indexes) {
      const collider = this.sandbox.staticColliders[index];
      if (!collider) throw new Error(`Missing structure collider: ${id}`);
      this.sandbox.setStaticColliderEnabled(index, attached);
    }
    return attached || this.debris.spawn(component);
  }

  setWallPanelAttached(id: string, attached: boolean): boolean {
    const indexes = STRUCTURE_COLLIDER_INDEXES.get(id);
    if (indexes === undefined || indexes.length === 0) {
      return true;
    }
    for (const index of indexes) this.sandbox.setStaticColliderEnabled(index, attached);
    return true;
  }

  structureBlastExposed(origin: Vec3, id: string, point: Vec3): boolean {
    const indexes = STRUCTURE_COLLIDER_INDEXES.get(id);
    const index = indexes?.[0];
    const collider = index === undefined ? undefined : this.sandbox.staticColliders[index];
    if (!collider) throw new Error(`Missing structure collider: ${id}`);
    return this.blastStrength(origin, point, undefined, collider.handle) > 0;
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

  removePlayer(id: string): void {
    const player = this.players.get(id);
    if (!player) return;
    player.grab.drop();
    this.sandbox.world.removeRigidBody(player.body);
    this.players.delete(id);
  }

  setPose(id: string, pose: PlayerPose): void {
    const player = this.players.get(id);
    if (player) player.pose = pose;
  }

  spawnRagdoll(
    id: string,
    kind: RagdollKind,
    position: Vec3,
    velocity: Vec3 = { x: 0, y: 0, z: 0 },
    weaponSlot: 0 | 1 | 2 = 0,
  ): boolean {
    return this.ragdolls.spawn(id, kind, position, velocity, weaponSlot);
  }

  removeRagdoll(id: string): void {
    this.ragdolls.remove(id);
  }

  ragdollSnapshots(): readonly RagdollSnapshot[] {
    return this.ragdolls.snapshots();
  }

  /** A dead player drops what they hold and stops blocking or pushing boxes. */
  setAlive(id: string, alive: boolean, feet?: Vec3): void {
    const player = this.players.get(id);
    if (!player) return;
    player.alive = alive;
    player.collider.setEnabled(alive);
    if (!alive) player.grab.drop();
    if (feet) {
      player.pose = { ...feet, yaw: player.pose.yaw, pitch: player.pose.pitch };
      const center = { x: feet.x, y: feet.y + PLAYER_BODY_HEIGHT / 2, z: feet.z };
      player.body.setTranslation(center, true);
      player.body.setNextKinematicTranslation(center);
    }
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
    if (!player || !player.alive || index < 0 || player.grab.heldIndex !== undefined) return false;
    if (this.holderOf(index)) return false;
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
      const debris = this.castDebris(eye, { x: dx / distance, y: dy / distance, z: dz / distance }, distance);
      if (debris && debris.distance < distance - this.sandbox.boxSizes[index]) return false;
    }
    player.grab.pickup(index);
    this.lastToucher[index] = id;
    return true;
  }

  release(id: string): boolean {
    return this.players.get(id)?.grab.drop() ?? false;
  }

  throwHeld(id: string, direction: Vec3): boolean {
    const player = this.players.get(id);
    if (!player) return false;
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
      (collider) => this.boxByCollider.has(collider.handle),
    );
    if (!hit) return undefined;
    const index = this.boxByCollider.get(hit.collider.handle);
    return index === undefined ? undefined : { index, distance: hit.timeOfImpact };
  }

  castDebris(origin: Vec3, direction: Vec3, maxDistance: number, radius = 0): { id: string; distance: number } | undefined {
    const predicate = (collider: RAPIER.Collider) => this.debris.idForCollider(collider.handle) !== undefined;
    if (radius > 0) {
      const hit = this.sandbox.world.castShape(
        origin, { x: 0, y: 0, z: 0, w: 1 }, direction, new RAPIER.Ball(radius),
        0, maxDistance, true, undefined, undefined, undefined, undefined, predicate,
      );
      if (!hit) return undefined;
      const id = this.debris.idForCollider(hit.collider.handle);
      return id === undefined ? undefined : { id, distance: hit.time_of_impact };
    }
    const hit = this.sandbox.world.castRay(
      new RAPIER.Ray(origin, direction), maxDistance, true,
      undefined, undefined, undefined, undefined, predicate,
    );
    if (!hit) return undefined;
    const id = this.debris.idForCollider(hit.collider.handle);
    return id === undefined ? undefined : { id, distance: hit.timeOfImpact };
  }

  hitDebris(id: string, direction: Vec3, impulse: number): void {
    const body = this.debris.body(id);
    if (!body) throw new Error(`Unknown debris: ${id}`);
    body.applyImpulse({ x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse }, true);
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
      (collider) => this.boxByCollider.has(collider.handle),
    );
    if (!hit) return undefined;
    const index = this.boxByCollider.get(hit.collider.handle);
    return index === undefined ? undefined : { index, distance: hit.time_of_impact };
  }

  /** Applies a shot impulse at the box centre and reports the impulse and speed change. */
  applyShotImpulse(index: number, direction: Vec3, impulse: number, shooter: string): { impulse: number; speedChange: number } {
    const body = this.sandbox.bodies[index];
    body.applyImpulse({ x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse }, true);
    this.lastToucher[index] = shooter;
    return { impulse, speedChange: impulse / body.mass() };
  }

  launchExplosive(owner: string, kind: ExplosiveKind, origin: Vec3, direction: Vec3): boolean {
    if (this.explosives.size >= 48) return false;
    const config = EXPLOSIVE_RULES[kind];
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length < 1e-6) return false;
    const body = this.sandbox.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setLinvel(direction.x * config.speed / length, direction.y * config.speed / length, direction.z * config.speed / length)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    const collider = this.sandbox.world.createCollider(
      RAPIER.ColliderDesc.ball(config.radius)
        .setMass(config.mass)
        .setRestitution(kind === "grenade" ? 0.45 : 0)
        .setCollisionGroups(0x0002fffc)
        .setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    this.explosives.set(collider.handle, {
      id: String(++this.nextExplosiveId),
      owner,
      kind,
      body,
      remaining: config.lifetime,
    });
    return true;
  }

  explosiveSnapshots(): ExplosiveSnapshot[] {
    return [...this.explosives.values()].map(({ id, kind, body }) => ({
      id, kind, ...body.translation(),
    }));
  }

  blastStrength(origin: Vec3, point: Vec3, excludeBody?: RAPIER.RigidBody, excludeCollider?: number): number {
    const x = point.x - origin.x;
    const y = point.y - origin.y;
    const z = point.z - origin.z;
    const distance = Math.hypot(x, y, z);
    if (distance >= BLAST_RADIUS) return 0;
    if (distance > 0.001) {
      const hit = this.sandbox.world.castRay(
        new RAPIER.Ray(origin, { x: x / distance, y: y / distance, z: z / distance }),
        distance - 0.001, true, undefined, undefined, undefined, excludeBody,
        (collider) => collider.handle !== excludeCollider && this.sandbox.isColliderEnabled(collider.handle) && !this.targetColliders.has(collider.handle) &&
          !this.explosives.has(collider.handle) &&
          ![...this.players.values()].some((player) => player.collider.handle === collider.handle),
      );
      if (hit) return 0;
    }
    return 1 - distance / BLAST_RADIUS;
  }

  private explode(position: Vec3, owner: string, onExplosion: (explosion: Explosion) => void): void {
    for (const [index, body] of this.sandbox.bodies.entries()) {
      const point = body.translation();
      const strength = this.blastStrength(position, point, body);
      if (strength <= 0) continue;
      for (const player of this.players.values()) {
        if (player.grab.heldIndex === index) player.grab.drop();
      }
      const x = point.x - position.x;
      const y = point.y - position.y;
      const z = point.z - position.z;
      const length = Math.hypot(x, y, z);
      const force = 6 * strength;
      body.applyImpulse(length < 0.001
        ? { x: 0, y: force, z: 0 }
        : { x: x * force / length, y: y * force / length, z: z * force / length }, true);
      this.lastToucher[index] = owner;
    }
    for (const snapshot of this.debris.snapshots()) {
      const body = this.debris.body(snapshot.id);
      if (!body) throw new Error(`Missing debris body: ${snapshot.id}`);
      const point = body.translation();
      const strength = this.blastStrength(position, point, body);
      if (strength <= 0) continue;
      const x = point.x - position.x;
      const y = point.y - position.y;
      const z = point.z - position.z;
      const length = Math.hypot(x, y, z);
      const force = 6 * strength;
      body.applyImpulse(length < 0.001 ? { x: 0, y: force, z: 0 } :
        { x: x * force / length, y: y * force / length, z: z * force / length }, true);
    }
    onExplosion({ position, owner });
  }

  /** Keeps a kinematic body per AI target so boxes collide with them. */
  setTarget(id: string, x: number, z: number, alive: boolean): void {
    let body = this.targets.get(id);
    if (!body) {
      body = this.sandbox.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0, z),
      );
      const shapes = [
        RAPIER.ColliderDesc.cuboid(0.36, 0.39, 0.2).setTranslation(0, 1.2, 0),
        RAPIER.ColliderDesc.cuboid(0.28, 0.31, 0.2).setTranslation(0, 1.85, 0),
        RAPIER.ColliderDesc.cuboid(0.425, 0.06, 0.06).setTranslation(0, 1.17, 0),
      ];
      for (const shape of shapes) {
        const collider = this.sandbox.world.createCollider(shape, body);
        this.targetColliders.set(collider.handle, id);
      }
      this.targets.set(id, body);
    }
    body.setNextKinematicTranslation({ x, y: 0, z });
    for (let i = 0; i < body.numColliders(); i += 1) body.collider(i).setEnabled(alive);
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
    this.ragdolls.step(delta);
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
    };
  }

  dispose(): void {
    this.events.free();
    this.sandbox.world.free();
  }

  private beforeStep(): void {
    for (const player of this.players.values()) {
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
      if (player.grab.heldIndex === undefined || !player.alive) continue;
      const eye = this.eye(pose);
      const aim = this.aim(pose);
      player.grab.update(
        { x: eye.x + aim.x * HOLD_DISTANCE, y: eye.y + aim.y * HOLD_DISTANCE, z: eye.z + aim.z * HOLD_DISTANCE },
        eye,
      );
    }
  }

  private afterStep(timestep: number, onImpact: (impact: TargetImpact) => void, onExplosion: (explosion: Explosion) => void): void {
    this.elapsed += timestep;
    this.debris.step(timestep);
    const impacts = new Set<number>();
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      if (this.explosives.get(a)?.kind === "impactGrenade") impacts.add(a);
      if (this.explosives.get(b)?.kind === "impactGrenade") impacts.add(b);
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
      explosive.remaining -= timestep;
      const hit = impacts.has(handle);
      if (!hit && explosive.remaining > 0) continue;
      const position = explosive.body.translation();
      this.explosives.delete(handle);
      this.sandbox.world.removeRigidBody(explosive.body);
      if (hit || explosive.kind === "grenade") this.explode(position, explosive.owner, onExplosion);
    }
    this.speeds = this.sandbox.bodies.map((body) => {
      const velocity = body.linvel();
      return Math.hypot(velocity.x, velocity.y, velocity.z);
    });
  }
}
