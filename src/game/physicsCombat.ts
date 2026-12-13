import RAPIER from "@dimforge/rapier3d-compat";
import { BLAST_RADIUS, EXPLOSIVE_RULES } from "../../shared/explosives.js";
import { BOXES } from "../../shared/physicsBoxes.js";
import { EXPLOSIVE_BARREL } from "../../shared/barrels.js";
import { TARGET_HITBOXES } from "../../shared/targets.js";
import { ENEMY_PROJECTILE_GROUP, PLAYER_GROUP, PROJECTILE_GROUP, STICKY_BOMB_GROUP, TARGET_GROUP, isCosmeticGroup, isRagdollGroup } from "./physicsGroups";
import { stickyBounceVelocity } from "./stickyBounce";
import { blastImpulsePoint } from "./blastImpulse";

type Vector = { x: number; y: number; z: number };
export type BlastTuning = { blastRadius: number; blastImpulse: number; blastDamage: number };
export type PlayerExplosiveKind = "grenade" | "impactGrenade";
export type ProjectileKind = "bullet" | "impactGrenade" | "grenade" | "stickyBomb" | "enemyBullet" | "enemyImpactGrenade";
export type PhysicsProjectile = {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  kind: ProjectileKind;
  damage: number;
  remaining: number;
  shooterIndex?: number;
  previousVelocity: Vector;
  stuck?: boolean;
};
/** `damage` is the firearm damage carried by the bullet; 0 for launcher rounds, whose blast deals damage. */
export type BoxHit = { index: number; impulse: number; speedChange: number; damage: number };

const PROJECTILES = {
  bullet: { radius: 0.045, mass: 0.015, speed: 100, lifetime: 1.5 },
  impactGrenade: EXPLOSIVE_RULES.impactGrenade,
  grenade: EXPLOSIVE_RULES.grenade,
  stickyBomb: EXPLOSIVE_RULES.stickyBomb,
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
  private readonly explosiveBarrelBoxes = new Set<number>(BOXES.flatMap((box, index) => box.barrel === "explosive" ? [index] : []));
  private readonly blastTunings: Record<PlayerExplosiveKind, BlastTuning> = {
    grenade: { blastRadius: BLAST_RADIUS, blastImpulse: 1, blastDamage: 1 },
    impactGrenade: { blastRadius: BLAST_RADIUS, blastImpulse: 1, blastDamage: 1 },
  };
  readonly hooks: RAPIER.PhysicsHooks = {
    filterContactPair: (a, b) => {
      const projectile = this.projectiles.get(a) ?? this.projectiles.get(b);
      const other = projectile?.collider.handle === a ? b : a;
      if (projectile?.kind === "stickyBomb" && projectile === this.heldStickyBombProjectile) return null;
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
    private readonly onTargetHit: (index: number, damage: number, direction: Vector, point: Vector) => void,
    private readonly onExplosion: (position: Vector, kind: ProjectileKind) => void,
    private readonly onRemove: (projectile: PhysicsProjectile, position: Vector) => void,
    private readonly onBoxBlast: (index: number, strength: number, phase: "impulse" | "damage") => void,
    private readonly onEnemyImpact: (colliderHandle: number, damage: number) => void,
    private readonly onBoxHit?: (hit: BoxHit) => void,
    private readonly onBulletImpact?: (colliderHandle: number, damage: number, projectile: PhysicsProjectile) => void,
    private readonly isColliderEnabled?: (handle: number) => boolean,
  ) {
    boxes.forEach((box, index) => this.boxHandles.set(box.collider(0).handle, index));
  }

  setBlastTuning(kind: PlayerExplosiveKind, tuning: BlastTuning): void {
    if (!Number.isFinite(tuning.blastRadius) || tuning.blastRadius < 0.5 || tuning.blastRadius > 12 ||
        !Number.isFinite(tuning.blastImpulse) || tuning.blastImpulse < 0 || tuning.blastImpulse > 5 ||
        !Number.isFinite(tuning.blastDamage) || tuning.blastDamage < 0 || tuning.blastDamage > 5) {
      throw new RangeError("Invalid explosive blast tuning");
    }
    this.blastTunings[kind] = { ...tuning };
  }

  getBlastTuning(kind: ProjectileKind): BlastTuning {
    return kind === "grenade" || kind === "impactGrenade"
      ? { ...this.blastTunings[kind] }
      : { blastRadius: BLAST_RADIUS, blastImpulse: 1, blastDamage: 1 };
  }

  get canLaunch(): boolean {
    return this.projectiles.size < MAX_PROJECTILES;
  }

  registerBox(index: number, explosiveBarrel = false): void {
    this.boxHandles.set(this.boxes[index].collider(0).handle, index);
    if (explosiveBarrel) this.explosiveBarrelBoxes.add(index);
  }

  forgetBoxesFrom(index: number): void {
    for (const boxIndex of this.explosiveBarrelBoxes) if (boxIndex >= index) this.explosiveBarrelBoxes.delete(boxIndex);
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

  launch(kind: ProjectileKind, origin: Vector, direction: Vector, damage = 0, shooterIndex?: number): PhysicsProjectile | undefined {
    if (!this.canLaunch) return undefined;
    if ((kind === "enemyBullet" || kind === "enemyImpactGrenade") && (shooterIndex === undefined || !Number.isInteger(shooterIndex) || shooterIndex < 0 || shooterIndex >= this.targets.length)) {
      throw new RangeError("Invalid projectile shooter");
    }
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length === 0) throw new RangeError("Invalid projectile direction");
    const config = PROJECTILES[kind];
    const speed = config.speed / length;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setLinvel(direction.x * speed, direction.y * speed, direction.z * speed)
        .setGravityScale(kind === "enemyBullet" || kind === "enemyImpactGrenade" ? 0 : 1)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    const collider = this.world.createCollider(
      (kind === "stickyBomb"
        ? RAPIER.ColliderDesc.cuboid(0.12, 0.07, 0.045)
        : RAPIER.ColliderDesc.ball(config.radius))
        .setMass(config.mass)
        .setRestitution(kind === "grenade" ? 0.45 : 0)
        .setCollisionGroups(kind === "enemyBullet" || kind === "enemyImpactGrenade" ? ENEMY_PROJECTILE_GROUP : kind === "stickyBomb" ? STICKY_BOMB_GROUP : PROJECTILE_GROUP)
        .setActiveHooks(kind === "enemyBullet" || kind === "enemyImpactGrenade" || kind === "stickyBomb" ? RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS : RAPIER.ActiveHooks.NONE)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    const previousVelocity = { x: direction.x * speed, y: direction.y * speed, z: direction.z * speed };
    const projectile = { body, collider, kind, damage, remaining: config.lifetime, shooterIndex, previousVelocity };
    this.projectiles.set(collider.handle, projectile);
    return projectile;
  }

  afterStep(delta: number): void {
    if (this.paused) {
      this.events.clear();
      return;
    }
    this.elapsed += delta;
    const impacts = new Map<PhysicsProjectile, number>();
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      this.handleBoxTargetImpact(a, b);
      const projectile = this.projectiles.get(a) ?? this.projectiles.get(b);
      if (!projectile || projectile.kind === "grenade" || projectile.stuck) return;
      const other = a === projectile.collider.handle ? b : a;
      const recorded = impacts.get(projectile);
      // A sticky bomb touching a body and a real surface in the same step sticks to the surface.
      if (recorded === undefined || (projectile.kind === "stickyBomb" && this.isStickyBounceSurface(recorded) && !this.isStickyBounceSurface(other))) {
        impacts.set(projectile, other);
      }
    });
    for (const [projectile, other] of impacts) {
      if (!this.projectiles.has(projectile.collider.handle)) continue;
      const position = projectile.body.translation();
      if (projectile.kind === "stickyBomb") {
        if (this.isStickyBounceSurface(other)) {
          const otherCollider = this.world.getCollider(other);
          if (otherCollider) {
            projectile.body.setLinvel(stickyBounceVelocity(this.world, projectile.collider, otherCollider, projectile.previousVelocity), true);
          }
          continue;
        }
        projectile.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        projectile.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        projectile.body.setGravityScale(0, true);
        projectile.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
        projectile.collider.setActiveEvents(RAPIER.ActiveEvents.NONE);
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
        });
      }
      this.remove(projectile);
      if (projectile.kind === "impactGrenade" || projectile.kind === "enemyImpactGrenade") this.explode(position, projectile.kind);
      else if (projectile.kind === "enemyBullet") this.onEnemyImpact(other, projectile.damage);
      else if (target !== undefined) this.onTargetHit(
        target,
        projectile.damage,
        hitDirection,
        position,
      );
      else this.onBulletImpact?.(other, projectile.damage, projectile);
    }
    this.boxSpeeds = this.boxes.map((box) => {
      const velocity = box.linvel();
      return Math.hypot(velocity.x, velocity.y, velocity.z);
    });
    for (const projectile of this.projectiles.values()) {
      if (projectile.stuck) continue;
      projectile.previousVelocity = projectile.body.linvel();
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
    if (!bomb || bomb.kind !== "stickyBomb" || this.heldStickyBombProjectile || this.paused) return false;
    bomb.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    bomb.body.setGravityScale(0, true);
    bomb.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    bomb.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    bomb.collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    bomb.stuck = false;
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

  clearStickyBombs(): number {
    const bombs = [...this.projectiles.values()].filter((projectile) => projectile.kind === "stickyBomb");
    for (const bomb of bombs) this.remove(bomb);
    return bombs.length;
  }

  clearEnemyProjectiles(): void {
    for (const projectile of this.projectiles.values()) {
      if (projectile.kind === "enemyBullet" || projectile.kind === "enemyImpactGrenade") this.remove(projectile);
    }
  }

  blastStrength(origin: Vector, point: Vector, excludeBody?: RAPIER.RigidBody, excludeCollider?: number, radius = BLAST_RADIUS): number {
    const x = point.x - origin.x;
    const y = point.y - origin.y;
    const z = point.z - origin.z;
    const distance = Math.hypot(x, y, z);
    if (distance >= radius) return 0;
    if (distance > 0.001) {
      const ray = new RAPIER.Ray(origin, { x: x / distance, y: y / distance, z: z / distance });
      const hit = this.world.castRay(
        ray, distance - 0.001, true, undefined, undefined, undefined, excludeBody,
        (collider) => collider.handle !== excludeCollider && (this.isColliderEnabled?.(collider.handle) ?? true) && !this.targetHandles.has(collider.handle) &&
          !this.projectiles.has(collider.handle) &&
          collider.collisionGroups() !== PLAYER_GROUP &&
          !isCosmeticGroup(collider.collisionGroups()),
      );
      if (hit) return 0;
    }
    return 1 - distance / radius;
  }

  /** Detonates a non-projectile explosive (an explosive barrel) with the sticky bomb's blast. */
  explodeAt(position: Vector, sourceBody?: RAPIER.RigidBody): void {
    this.explode(position, "stickyBomb", sourceBody);
  }

  private explode(position: Vector, kind: ProjectileKind, sourceBody?: RAPIER.RigidBody): void {
    const tuning = this.getBlastTuning(kind);
    const affected: { index: number; body: RAPIER.RigidBody; strength: number; direction: Vector; length: number }[] = [];
    for (const [index, body] of this.boxes.entries()) {
      if (!body.isEnabled()) continue;
      const point = body.translation();
      const strength = this.blastStrength(position, point, body, sourceBody?.collider(0).handle, tuning.blastRadius);
      if (strength <= 0) continue;
      const direction = { x: point.x - position.x, y: point.y - position.y, z: point.z - position.z };
      affected.push({ index, body, strength, direction, length: Math.hypot(direction.x, direction.y, direction.z) });
    }
    // Motion is applied first; damage/ignition is evaluated only after all objects receive the blast.
    for (const { index, body, strength, direction, length } of affected) {
      this.onBoxBlast(index, strength, "impulse");
      const multiplier = this.explosiveBarrelBoxes.has(index) ? EXPLOSIVE_BARREL.blastImpulseMultiplier : 1;
      const force = 6 * strength * multiplier * tuning.blastImpulse;
      const impulse = length < 0.001
        ? { x: 0, y: force, z: 0 }
        : { x: direction.x * force / length, y: direction.y * force / length, z: direction.z * force / length };
      body.applyImpulseAtPoint(impulse, blastImpulsePoint(body.translation(), impulse, index), true);
    }
    for (const { index, strength } of affected) this.onBoxBlast(index, strength * tuning.blastDamage, "damage");
    this.onExplosion(position, kind);
  }

  private remove(projectile: PhysicsProjectile): void {
    const position = projectile.body.translation();
    if (this.heldStickyBombProjectile === projectile) this.heldStickyBombProjectile = undefined;
    this.projectiles.delete(projectile.collider.handle);
    this.world.removeRigidBody(projectile.body);
    this.onRemove(projectile, position);
  }
}
