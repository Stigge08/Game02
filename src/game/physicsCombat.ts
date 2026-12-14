import RAPIER from "@dimforge/rapier3d-compat";
import { BLAST_RADIUS, BOMB_BODY, EXPLOSIVE_RULES, isAdhesiveBomb, proximityBombArmed, PROXIMITY_BOMB } from "../../shared/explosives.js";
import { attachBomb, followBombAttachment, releaseBombAttachment, type BombAttachment } from "./bombAttachment.js";
import { EXPLOSIVE_BARREL } from "../../shared/barrels.js";
import { TARGET_HITBOXES } from "../../shared/targets.js";
import { ENEMY_PROJECTILE_GROUP, PLAYER_GROUP, PROJECTILE_GROUP, SENTRY_PROJECTILE_GROUP, STICKY_BOMB_GROUP, TARGET_GROUP, isCosmeticGroup, isRagdollGroup } from "./physicsGroups";
import { stickyBounceVelocity } from "./stickyBounce";
import { blastImpulsePoint } from "./blastImpulse";
import { SENTRY } from "../../shared/sentry.js";

type Vector = { x: number; y: number; z: number };
export type ProjectileKind = "bullet" | "impactGrenade" | "grenade" | "stickyBomb" | "proximityBomb" | "enemyBullet" | "enemyImpactGrenade";
export type PhysicsProjectile = {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  kind: ProjectileKind;
  damage: number;
  remaining: number;
  shooterIndex?: number;
  previousVelocity: Vector;
  stuck?: boolean;
  armRemaining?: number;
  attachment?: BombAttachment;
  sentryId?: string;
  ownerId?: string;
  sourceCollider?: number;
};
/** `damage` is the firearm damage carried by the bullet; 0 for launcher rounds, whose blast deals damage. */
export type BoxHit = { index: number; impulse: number; speedChange: number; damage: number; projectile?: PhysicsProjectile };

const PROJECTILES = {
  bullet: { radius: 0.045, mass: 0.015, speed: 100, lifetime: 1.5 },
  impactGrenade: EXPLOSIVE_RULES.impactGrenade,
  grenade: EXPLOSIVE_RULES.grenade,
  stickyBomb: EXPLOSIVE_RULES.stickyBomb,
  proximityBomb: EXPLOSIVE_RULES.proximityBomb,
  enemyBullet: { radius: 0.045, mass: 0.015, speed: 100, lifetime: 1.5 },
  enemyImpactGrenade: EXPLOSIVE_RULES.impactGrenade,
} as const;
export { BLAST_RADIUS } from "../../shared/explosives.js";
export const BOX_IMPACT_MIN_SPEED = 3;
export const BOX_IMPACT_DAMAGE_PER_MOMENTUM = 4;
export const BOX_IMPACT_MAX_DAMAGE = 100;
const BOX_IMPACT_COOLDOWN = 0.5;
const MAX_PROJECTILES = 48;

export class PhysicsCombat {
  readonly events = new RAPIER.EventQueue(true);
  readonly projectiles = new Map<number, PhysicsProjectile>();
  private readonly targets: { body: RAPIER.RigidBody; colliders: RAPIER.Collider[] }[] = [];
  private readonly targetHandles = new Map<number, number>();
  private readonly boxHandles = new Map<number, number>();
  private paused = false;
  private heldStickyBombProjectile?: PhysicsProjectile;
  private elapsed = 0;
  private boxSpeeds: number[] = [];
  private readonly boxImpactAt = new Map<number, number>();
  readonly hooks: RAPIER.PhysicsHooks = {
    filterContactPair: (a, b) => {
      const projectile = this.projectiles.get(a) ?? this.projectiles.get(b);
      const other = projectile?.collider.handle === a ? b : a;
      if (projectile?.sourceCollider === other) return null;
      if (projectile && projectile === this.heldStickyBombProjectile) return null;
      if (
        (projectile?.kind === "enemyBullet" || projectile?.kind === "enemyImpactGrenade") &&
        this.targetHandles.get(other) === projectile.shooterIndex
      ) {
        return null;
      }
      return RAPIER.SolverFlags.COMPUTE_IMPULSE;
    },
    filterIntersectionPair: () => true,
  };

  constructor(
    private readonly world: RAPIER.World,
    private readonly boxes: readonly RAPIER.RigidBody[],
    private readonly onTargetHit: (index: number, damage: number, direction: Vector, point: Vector, projectile?: PhysicsProjectile) => void,
    private readonly onExplosion: (position: Vector, kind: ProjectileKind, sourceCollider?: number, impulseMultiplier?: number) => void,
    private readonly onRemove: (projectile: PhysicsProjectile, position: Vector) => void,
    private readonly onBoxBlast: (index: number, strength: number, phase: "impulse" | "damage") => void,
    private readonly onEnemyImpact: (colliderHandle: number, damage: number, incoming: Vector) => void,
    private readonly onBoxHit?: (hit: BoxHit) => void,
    private readonly onBulletImpact?: (colliderHandle: number, damage: number, projectile: PhysicsProjectile) => void,
    private readonly isColliderEnabled?: (handle: number) => boolean,
  ) {
    boxes.forEach((box, index) => this.boxHandles.set(box.collider(0).handle, index));
  }

  get canLaunch(): boolean {
    return this.projectiles.size < MAX_PROJECTILES;
  }

  prepareSentryStep(delta: number): void {
    if (delta <= 0) return;
    for (const projectile of this.projectiles.values()) {
      if (!projectile.sentryId || projectile.remaining >= delta) continue;
      const velocity = projectile.body.linvel();
      const fraction = Math.max(0, projectile.remaining) / delta;
      projectile.body.setLinvel({ x: velocity.x * fraction, y: velocity.y * fraction, z: velocity.z * fraction }, true);
    }
  }

  registerBox(index: number): void {
    this.boxHandles.set(this.boxes[index].collider(0).handle, index);
  }

  forgetBoxesFrom(index: number): void {
    for (const [handle, boxIndex] of this.boxHandles) {
      if (boxIndex >= index) {
        this.boxHandles.delete(handle);
        this.boxImpactAt.delete(boxIndex);
      }
    }
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    for (const projectile of this.projectiles.values()) projectile.body.setEnabled(!paused);
  }

  addTarget(position: Vector): void {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x, position.y, position.z),
    );
    const shapes = TARGET_HITBOXES.map(({ center, half }) =>
      RAPIER.ColliderDesc.cuboid(...half).setTranslation(...center));
    const colliders = shapes.map((shape) => {
      const collider = this.world.createCollider(shape.setCollisionGroups(TARGET_GROUP), body);
      this.targetHandles.set(collider.handle, this.targets.length);
      return collider;
    });
    this.targets.push({ body, colliders });
  }

  /** Removes a local developer target while preserving the indices of all later target hitboxes. */
  removeTarget(index: number): void {
    const target = this.targets[index];
    if (!target) return;
    for (const collider of target.colliders) this.targetHandles.delete(collider.handle);
    this.world.removeRigidBody(target.body);
    this.targets.splice(index, 1);
    for (const [handle, targetIndex] of this.targetHandles) {
      if (targetIndex > index) this.targetHandles.set(handle, targetIndex - 1);
    }
    for (const projectile of this.projectiles.values()) {
      if (projectile.shooterIndex !== undefined && projectile.shooterIndex > index) {
        projectile.shooterIndex -= 1;
      }
    }
  }

  updateTarget(index: number, position: Vector, visible: boolean): void {
    const target = this.targets[index];
    target.body.setNextKinematicTranslation(position);
    for (const collider of target.colliders) collider.setEnabled(visible);
  }

  launch(kind: ProjectileKind, origin: Vector, direction: Vector, damage = 0, shooterIndex?: number,
    sentry?: { id: string; ownerId: string; sourceCollider?: number; range: number }): PhysicsProjectile | undefined {
    if (!this.canLaunch) return undefined;
    if ((kind === "enemyBullet" || kind === "enemyImpactGrenade") && (shooterIndex === undefined || !Number.isInteger(shooterIndex) || shooterIndex < 0 || shooterIndex >= this.targets.length)) {
      throw new RangeError("Invalid projectile shooter");
    }
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length === 0) throw new RangeError("Invalid projectile direction");
    const config = PROJECTILES[kind];
    const projectileSpeed = sentry && kind === "bullet" ? SENTRY.projectileSpeed : config.speed;
    const speed = projectileSpeed / length;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setLinvel(direction.x * speed, direction.y * speed, direction.z * speed)
        .setGravityScale(sentry || kind === "enemyBullet" || kind === "enemyImpactGrenade" ? 0 : 1)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    const collider = this.world.createCollider(
      (isAdhesiveBomb(kind)
        ? RAPIER.ColliderDesc.cuboid(BOMB_BODY.half.x, BOMB_BODY.half.y, BOMB_BODY.half.z)
        : RAPIER.ColliderDesc.ball(config.radius))
        .setMass(config.mass)
        .setRestitution(kind === "grenade" ? 0.45 : 0)
        .setCollisionGroups(sentry ? SENTRY_PROJECTILE_GROUP : kind === "enemyBullet" || kind === "enemyImpactGrenade" ? ENEMY_PROJECTILE_GROUP : isAdhesiveBomb(kind) ? STICKY_BOMB_GROUP : PROJECTILE_GROUP)
        .setActiveHooks(sentry || kind === "enemyBullet" || kind === "enemyImpactGrenade" || isAdhesiveBomb(kind) ? RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS : RAPIER.ActiveHooks.NONE)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    const previousVelocity = { x: direction.x * speed, y: direction.y * speed, z: direction.z * speed };
    const projectile: PhysicsProjectile = { body, collider, kind, damage,
      remaining: sentry ? Math.min(config.lifetime, sentry.range / projectileSpeed) : config.lifetime,
      shooterIndex, previousVelocity, armRemaining: kind === "proximityBomb" ? PROXIMITY_BOMB.armSeconds : undefined,
      ...(sentry ? { sentryId: sentry.id, ownerId: sentry.ownerId, sourceCollider: sentry.sourceCollider } : {}) };
    this.projectiles.set(collider.handle, projectile);
    return projectile;
  }

  afterStep(delta: number): void {
    if (this.paused) {
      this.events.clear();
      return;
    }
    this.elapsed += delta;
    for (const projectile of this.projectiles.values()) {
      if (!projectile.attachment || followBombAttachment(projectile.body, projectile.attachment,
        (handle) => this.isColliderEnabled?.(handle) ?? true)) continue;
      const explode = proximityBombArmed(projectile), position = projectile.body.translation();
      projectile.attachment = undefined;
      projectile.stuck = false;
      if (projectile.kind === "proximityBomb") projectile.armRemaining = PROXIMITY_BOMB.armSeconds;
      releaseBombAttachment(projectile.body);
      if (explode) {
        this.remove(projectile);
        this.explode(position, projectile.kind);
      }
    }
    const impacts = new Map<PhysicsProjectile, number>();
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      this.handleBoxTargetImpact(a, b);
      const projectile = this.projectiles.get(a) ?? this.projectiles.get(b);
      if (!projectile || projectile.kind === "grenade" || projectile.stuck || projectile === this.heldStickyBombProjectile) return;
      const other = a === projectile.collider.handle ? b : a;
      const recorded = impacts.get(projectile);
      // A sticky bomb touching a body and a real surface in the same step sticks to the surface.
      if (recorded === undefined || (isAdhesiveBomb(projectile.kind) && this.isStickyBounceSurface(recorded) && !this.isStickyBounceSurface(other))) {
        impacts.set(projectile, other);
      }
    });
    for (const [projectile, other] of impacts) {
      if (!this.projectiles.has(projectile.collider.handle)) continue;
      const position = projectile.body.translation();
      if (isAdhesiveBomb(projectile.kind)) {
        if (this.isStickyBounceSurface(other)) {
          const otherCollider = this.world.getCollider(other);
          if (otherCollider) {
            projectile.body.setLinvel(stickyBounceVelocity(this.world, projectile.collider, otherCollider, projectile.previousVelocity), true);
          }
          continue;
        }
        const support = this.world.getCollider(other);
        if (!support || this.isColliderEnabled?.(other) === false) continue;
        const attachment = attachBomb(projectile.body, support);
        if (!attachment) continue;
        projectile.attachment = attachment;
        projectile.stuck = true;
        continue;
      }
      const hitDirection = projectile.body.linvel();
      const target = this.targetHandles.get(other);
      const boxIndex = this.boxHandles.get(other);
      if (boxIndex !== undefined && (projectile.kind === "bullet" || projectile.kind === "impactGrenade")) {
        const velocity = projectile.body.linvel();
        const previous = projectile.previousVelocity;
        const mass = PROJECTILES[projectile.kind].mass;
        const impulse = mass * Math.hypot(previous.x - velocity.x, previous.y - velocity.y, previous.z - velocity.z);
        this.onBoxHit?.({
          index: boxIndex,
          impulse,
          speedChange: impulse / this.boxes[boxIndex].mass(),
          damage: projectile.kind === "bullet" ? projectile.damage : 0,
          projectile,
        });
      }
      this.remove(projectile);
      if (projectile.kind === "impactGrenade" || projectile.kind === "enemyImpactGrenade") this.explode(position, projectile.kind);
      else if (projectile.kind === "enemyBullet") this.onEnemyImpact(other, projectile.damage, projectile.previousVelocity);
      else if (target !== undefined) this.onTargetHit(
        target,
        projectile.damage,
        hitDirection,
        position,
        projectile,
      );
      else this.onBulletImpact?.(other, projectile.damage, projectile);
    }
    this.boxSpeeds = this.boxes.map((box) => {
      const velocity = box.linvel();
      return Math.hypot(velocity.x, velocity.y, velocity.z);
    });
    for (const projectile of this.projectiles.values()) {
      if (projectile.stuck && projectile.kind !== "proximityBomb") continue;
      if (projectile.stuck && projectile.armRemaining !== undefined) projectile.armRemaining = Math.max(0, projectile.armRemaining - delta);
      else projectile.previousVelocity = projectile.body.linvel();
      projectile.remaining -= delta;
      if (projectile.remaining <= 0) {
        const position = projectile.body.translation();
        this.remove(projectile);
        if (projectile.kind === "grenade") this.explode(position, projectile.kind);
      }
    }
  }

  private handleBoxTargetImpact(a: number, b: number): void {
    const boxIndex = this.boxHandles.get(a) ?? this.boxHandles.get(b);
    const target = this.targetHandles.get(a) ?? this.targetHandles.get(b);
    if (boxIndex === undefined || target === undefined) return;
    const last = this.boxImpactAt.get(boxIndex);
    if (last !== undefined && this.elapsed - last < BOX_IMPACT_COOLDOWN) return;
    const box = this.boxes[boxIndex];
    const velocity = box.linvel();
    const speed = Math.max(
      this.boxSpeeds[boxIndex] ?? 0,
      Math.hypot(velocity.x, velocity.y, velocity.z),
    );
    if (speed < BOX_IMPACT_MIN_SPEED) return;
    this.boxImpactAt.set(boxIndex, this.elapsed);
    this.onTargetHit(
      target,
      Math.min(BOX_IMPACT_MAX_DAMAGE, Math.max(1, Math.round(box.mass() * speed * BOX_IMPACT_DAMAGE_PER_MOMENTUM))),
      velocity,
      box.translation(),
    );
  }

  /** Ragdolls and target bodies move, so sticky bombs bounce off them instead of sticking. */
  private isStickyBounceSurface(handle: number): boolean {
    if (this.targetHandles.has(handle)) return true;
    const collider = this.world.getCollider(handle);
    return collider !== null && collider !== undefined && isRagdollGroup(collider.collisionGroups());
  }

  get heldStickyBomb(): PhysicsProjectile | undefined {
    return this.heldStickyBombProjectile;
  }

  /** Turns a deployed, stuck bomb back into a movable dynamic body. */
  grabStickyBomb(colliderHandle: number): boolean {
    const bomb = this.projectiles.get(colliderHandle);
    if (!bomb || !isAdhesiveBomb(bomb.kind) || this.heldStickyBombProjectile || this.paused) return false;
    bomb.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    bomb.body.setGravityScale(0, true);
    bomb.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    bomb.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    bomb.collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    bomb.stuck = false;
    bomb.attachment = undefined;
    if (bomb.kind === "proximityBomb") bomb.armRemaining = PROXIMITY_BOMB.armSeconds;
    this.heldStickyBombProjectile = bomb;
    return true;
  }

  /** Follows the player's hand using bounded velocity, retaining normal collision response. */
  updateStickyBomb(anchor: Vector, holder: Vector): boolean {
    const bomb = this.heldStickyBombProjectile;
    if (!bomb) return false;
    const position = bomb.body.translation();
    if (Math.hypot(position.x - holder.x, position.y - holder.y, position.z - holder.z) > 4.5) {
      this.dropStickyBomb();
      return false;
    }
    const vx = (anchor.x - position.x) * 10;
    const vy = (anchor.y - position.y) * 10;
    const vz = (anchor.z - position.z) * 10;
    const scale = Math.min(1, 8 / (Math.hypot(vx, vy, vz) || 1));
    bomb.body.setLinvel({ x: vx * scale, y: vy * scale, z: vz * scale }, true);
    return true;
  }

  dropStickyBomb(): boolean {
    const bomb = this.heldStickyBombProjectile;
    if (!bomb) return false;
    this.heldStickyBombProjectile = undefined;
    bomb.body.setGravityScale(1, true);
    bomb.collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    bomb.stuck = false;
    return true;
  }

  throwStickyBomb(direction: Vector): boolean {
    const bomb = this.heldStickyBombProjectile;
    if (!bomb) return false;
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length < 1e-6) return false;
    this.dropStickyBomb();
    const impulse = bomb.body.mass() * 10 / length;
    bomb.body.applyImpulse({ x: direction.x * impulse, y: direction.y * impulse, z: direction.z * impulse }, true);
    return true;
  }

  detonateStickyBombs(): number {
    const bombs = [...this.projectiles.values()].filter((projectile) => projectile.kind === "stickyBomb");
    for (const bomb of bombs) {
      const position = bomb.body.translation();
      this.remove(bomb);
      this.explode(position, "stickyBomb");
    }
    return bombs.length;
  }

  detonateProximityBombs(hostileInReach: (position: Vector) => boolean): number {
    if (this.paused) return 0;
    const bombs = [...this.projectiles.values()].filter((bomb) =>
      bomb !== this.heldStickyBombProjectile && proximityBombArmed(bomb) && hostileInReach(bomb.body.translation()));
    for (const bomb of bombs) {
      const position = bomb.body.translation();
      this.remove(bomb);
      this.explode(position, bomb.kind);
    }
    return bombs.length;
  }

  clearStickyBombs(): number {
    const bombs = [...this.projectiles.values()].filter((projectile) => isAdhesiveBomb(projectile.kind));
    for (const bomb of bombs) this.remove(bomb);
    return bombs.length;
  }

  clearEnemyProjectiles(): void {
    for (const projectile of this.projectiles.values()) {
      if (projectile.kind === "enemyBullet" || projectile.kind === "enemyImpactGrenade") this.remove(projectile);
    }
  }

  blastStrength(origin: Vector, point: Vector, excludeBody?: RAPIER.RigidBody, excludeCollider?: number, additionalExcludeCollider?: number): number {
    const x = point.x - origin.x;
    const y = point.y - origin.y;
    const z = point.z - origin.z;
    const distance = Math.hypot(x, y, z);
    if (distance >= BLAST_RADIUS) return 0;
    if (distance > 0.001) {
      const ray = new RAPIER.Ray(origin, { x: x / distance, y: y / distance, z: z / distance });
      const hit = this.world.castRay(
        ray, distance - 0.001, true, undefined, undefined, undefined, excludeBody,
        (collider) => collider.handle !== excludeCollider && collider.handle !== additionalExcludeCollider && (this.isColliderEnabled?.(collider.handle) ?? true) && !this.targetHandles.has(collider.handle) &&
          !this.projectiles.has(collider.handle) &&
          collider.collisionGroups() !== PLAYER_GROUP &&
          !isCosmeticGroup(collider.collisionGroups()),
      );
      if (hit) return 0;
    }
    return 1 - distance / BLAST_RADIUS;
  }

  /** Detonates a non-projectile explosive (an explosive barrel) with the sticky bomb's blast. */
  explodeAt(position: Vector, sourceBody?: RAPIER.RigidBody): void {
    this.explode(position, "stickyBomb", sourceBody);
  }

  private explode(position: Vector, kind: ProjectileKind, sourceBody?: RAPIER.RigidBody): void {
    const affected: { index: number; body: RAPIER.RigidBody; strength: number; direction: Vector; length: number }[] = [];
    for (const [index, body] of this.boxes.entries()) {
      if (!body.isEnabled()) continue;
      const point = body.translation();
      const strength = this.blastStrength(position, point, body, sourceBody?.collider(0).handle);
      if (strength <= 0) continue;
      const direction = { x: point.x - position.x, y: point.y - position.y, z: point.z - position.z };
      affected.push({ index, body, strength, direction, length: Math.hypot(direction.x, direction.y, direction.z) });
    }
    // Motion is applied first; damage/ignition is evaluated only after all objects receive the blast.
    for (const { index, body, strength, direction, length } of affected) {
      this.onBoxBlast(index, strength, "impulse");
      // The multiplier belongs to the exploding barrel, not the object receiving the impulse.
      const multiplier = sourceBody ? EXPLOSIVE_BARREL.blastImpulseMultiplier : 1;
      const force = 6 * strength * multiplier;
      const impulse = length < 0.001
        ? { x: 0, y: force, z: 0 }
        : { x: direction.x * force / length, y: direction.y * force / length, z: direction.z * force / length };
      body.applyImpulseAtPoint(impulse, blastImpulsePoint(body.translation(), impulse, index), true);
    }
    for (const { index, strength } of affected) this.onBoxBlast(index, strength, "damage");
    this.onExplosion(position, kind, sourceBody?.collider(0).handle, sourceBody ? EXPLOSIVE_BARREL.blastImpulseMultiplier : 1);
  }

  private remove(projectile: PhysicsProjectile): void {
    const position = projectile.body.translation();
    if (this.heldStickyBombProjectile === projectile) this.heldStickyBombProjectile = undefined;
    this.projectiles.delete(projectile.collider.handle);
    this.world.removeRigidBody(projectile.body);
    this.onRemove(projectile, position);
  }
}
