import RAPIER from "@dimforge/rapier3d-compat";
import { PLAYER_GROUP, PROJECTILE_GROUP, TARGET_GROUP } from "./physicsGroups";

type Vector = { x: number; y: number; z: number };
export type ProjectileKind = "bullet" | "impactGrenade" | "grenade";
export type PhysicsProjectile = {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  kind: ProjectileKind;
  damage: number;
  remaining: number;
};

const PROJECTILES = {
  bullet: { radius: 0.045, mass: 0.015, speed: 100, lifetime: 1.5 },
  impactGrenade: { radius: 0.16, mass: 0.08, speed: 25, lifetime: 5 },
  grenade: { radius: 0.18, mass: 0.3, speed: 12, lifetime: 2.5 },
} as const;
export const BLAST_RADIUS = 4;
const MAX_PROJECTILES = 48;

export class PhysicsCombat {
  readonly events = new RAPIER.EventQueue(true);
  readonly projectiles = new Map<number, PhysicsProjectile>();
  private readonly targets: { body: RAPIER.RigidBody; colliders: RAPIER.Collider[] }[] = [];
  private readonly targetHandles = new Map<number, number>();
  private paused = false;

  constructor(
    private readonly world: RAPIER.World,
    private readonly boxes: readonly RAPIER.RigidBody[],
    private readonly onTargetHit: (index: number, damage: number) => void,
    private readonly onExplosion: (position: Vector) => void,
    private readonly onRemove: (projectile: PhysicsProjectile, position: Vector) => void,
    private readonly onBoxBlast: (index: number) => void,
  ) {}

  get canLaunch(): boolean {
    return this.projectiles.size < MAX_PROJECTILES;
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
    const shapes = [
      RAPIER.ColliderDesc.cuboid(0.36, 0.39, 0.2).setTranslation(0, 1.2, 0),
      RAPIER.ColliderDesc.cuboid(0.28, 0.31, 0.2).setTranslation(0, 1.85, 0),
      RAPIER.ColliderDesc.cuboid(0.425, 0.06, 0.06).setTranslation(0, 1.17, 0),
    ];
    const colliders = shapes.map((shape) => {
      const collider = this.world.createCollider(shape.setCollisionGroups(TARGET_GROUP), body);
      this.targetHandles.set(collider.handle, this.targets.length);
      return collider;
    });
    this.targets.push({ body, colliders });
  }

  updateTarget(index: number, position: Vector, visible: boolean): void {
    const target = this.targets[index];
    target.body.setNextKinematicTranslation(position);
    for (const collider of target.colliders) collider.setEnabled(visible);
  }

  launch(kind: ProjectileKind, origin: Vector, direction: Vector, damage = 0): PhysicsProjectile | undefined {
    if (!this.canLaunch) return undefined;
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length === 0) throw new RangeError("Invalid projectile direction");
    const config = PROJECTILES[kind];
    const speed = config.speed / length;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setLinvel(direction.x * speed, direction.y * speed, direction.z * speed)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.ball(config.radius)
        .setMass(config.mass)
        .setRestitution(kind === "grenade" ? 0.45 : 0)
        .setCollisionGroups(PROJECTILE_GROUP)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    const projectile = { body, collider, kind, damage, remaining: config.lifetime };
    this.projectiles.set(collider.handle, projectile);
    return projectile;
  }

  afterStep(delta: number): void {
    if (this.paused) {
      this.events.clear();
      return;
    }
    const impacts = new Map<PhysicsProjectile, number>();
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      const projectile = this.projectiles.get(a) ?? this.projectiles.get(b);
      if (projectile && projectile.kind !== "grenade" && !impacts.has(projectile)) {
        impacts.set(projectile, a === projectile.collider.handle ? b : a);
      }
    });
    for (const [projectile, other] of impacts) {
      const position = projectile.body.translation();
      const target = this.targetHandles.get(other);
      this.remove(projectile);
      if (projectile.kind === "impactGrenade") this.explode(position);
      else if (target !== undefined) this.onTargetHit(target, projectile.damage);
    }
    for (const projectile of this.projectiles.values()) {
      projectile.remaining -= delta;
      if (projectile.remaining <= 0) {
        const position = projectile.body.translation();
        this.remove(projectile);
        if (projectile.kind === "grenade") this.explode(position);
      }
    }
  }

  blastStrength(origin: Vector, point: Vector, excludeBody?: RAPIER.RigidBody): number {
    const x = point.x - origin.x;
    const y = point.y - origin.y;
    const z = point.z - origin.z;
    const distance = Math.hypot(x, y, z);
    if (distance >= BLAST_RADIUS) return 0;
    if (distance > 0.001) {
      const ray = new RAPIER.Ray(origin, { x: x / distance, y: y / distance, z: z / distance });
      const hit = this.world.castRay(
        ray, distance - 0.001, true, undefined, undefined, undefined, excludeBody,
        (collider) => !this.targetHandles.has(collider.handle) &&
          !this.projectiles.has(collider.handle) &&
          collider.collisionGroups() !== PLAYER_GROUP,
      );
      if (hit) return 0;
    }
    return 1 - distance / BLAST_RADIUS;
  }

  private explode(position: Vector): void {
    for (const [index, body] of this.boxes.entries()) {
      const point = body.translation();
      const strength = this.blastStrength(position, point, body);
      if (strength <= 0) continue;
      this.onBoxBlast(index);
      const x = point.x - position.x;
      const y = point.y - position.y;
      const z = point.z - position.z;
      const length = Math.hypot(x, y, z);
      if (length < 0.001) {
        body.applyImpulse({ x: 0, y: 6 * strength, z: 0 }, true);
        continue;
      }
      const force = 6 * strength / length;
      body.applyImpulse({ x: x * force, y: y * force, z: z * force }, true);
    }
    this.onExplosion(position);
  }

  private remove(projectile: PhysicsProjectile): void {
    const position = projectile.body.translation();
    this.projectiles.delete(projectile.collider.handle);
    this.world.removeRigidBody(projectile.body);
    this.onRemove(projectile, position);
  }
}
