import RAPIER from "@dimforge/rapier3d-compat";
import { PhysicsGrab } from "../../src/game/physicsGrab.js";
import { createPhysicsSandbox, type PhysicsSandbox } from "../../src/game/physicsSandbox.js";
import { ARENA_COLLIDERS, SHOT_BLOCKERS } from "../../shared/arena.js";
import { EYE_HEIGHT, GRAB_REACH } from "../../shared/protocol.js";
import { nearestBlocker, type Vec3 } from "./hitscan.js";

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

type PlayerEntry = {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  grab: PhysicsGrab;
  pose: PlayerPose;
  alive: boolean;
};

/** Server-owned rigid boxes: players push them through kinematic bodies, shots and grabs act on them. */
export class BoxSim {
  private readonly players = new Map<string, PlayerEntry>();
  private readonly boxByCollider = new Map<number, number>();
  private readonly targetColliders = new Map<number, string>();
  private readonly targets = new Map<string, RAPIER.RigidBody>();
  private readonly lastToucher: (string | undefined)[];
  private readonly impactAt = new Map<number, number>();
  private readonly events = new RAPIER.EventQueue(true);
  private speeds: number[];
  private elapsed = 0;

  private constructor(readonly sandbox: PhysicsSandbox) {
    sandbox.bodies.forEach((body, index) => this.boxByCollider.set(body.collider(0).handle, index));
    this.lastToucher = sandbox.bodies.map(() => undefined);
    this.speeds = sandbox.bodies.map(() => 0);
  }

  static async create(): Promise<BoxSim> {
    return new BoxSim(await createPhysicsSandbox(ARENA_COLLIDERS));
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
      pose: { ...feet, yaw: 0, pitch: 0 },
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
      const wall = nearestBlocker(eye, { x: dx / distance, y: dy / distance, z: dz / distance }, SHOT_BLOCKERS);
      if (wall < distance - this.sandbox.boxSizes[index]) return false;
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

  /** Applies a shot impulse at the box centre and reports the impulse and speed change. */
  applyShotImpulse(index: number, direction: Vec3, impulse: number, shooter: string): { impulse: number; speedChange: number } {
    const body = this.sandbox.bodies[index];
    body.applyImpulse({ x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse }, true);
    this.lastToucher[index] = shooter;
    return { impulse, speedChange: impulse / body.mass() };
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
  step(delta: number, onImpact: (impact: TargetImpact) => void): void {
    const timestep = this.sandbox.world.timestep;
    this.sandbox.step(
      delta,
      () => this.beforeStep(),
      () => this.afterStep(timestep, onImpact),
      this.events,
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
    };
  }

  dispose(): void {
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

  private afterStep(timestep: number, onImpact: (impact: TargetImpact) => void): void {
    this.elapsed += timestep;
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started) return;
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
    this.speeds = this.sandbox.bodies.map((body) => {
      const velocity = body.linvel();
      return Math.hypot(velocity.x, velocity.y, velocity.z);
    });
  }
}
