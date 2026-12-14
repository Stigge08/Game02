import { PRISTINE_SHOT_BLOCKERS, type Aabb } from "../../shared/arena.js";
import { damageBearing } from "../../shared/damageBearing.js";
import {
  TARGET_DEFS,
  TARGET_RULES,
  targetWeaponRule,
  targetPosition,
  randomTargetWeapon,
  type TargetDef,
} from "../../shared/targets.js";
import { playerBounds, rayBoxDistance, type Vec3 } from "./hitscan.js";

export type SimPlayer = Vec3 & { id: string; alive: boolean; downed?: boolean };
export type SimTarget = {
  def: TargetDef;
  x: number;
  z: number;
  health: number;
  alive: boolean;
  respawnTimer: number;
  fireCooldown: number;
  weaponSlot: 0 | 1 | 2;
  yaw: number;
  pitch: number;
  aiming: boolean;
};
export type SimProjectile = {
  id: string;
  shooter: string;
  kind: "bullet" | "impactGrenade";
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  damage: number;
  speed: number;
  radius: number;
  boxImpulse: number;
  remaining: number;
};

const grow = (box: Aabb, amount: number): Aabb => ({
  minX: box.minX - amount,
  maxX: box.maxX + amount,
  minY: box.minY - amount,
  maxY: box.maxY + amount,
  minZ: box.minZ - amount,
  maxZ: box.maxZ + amount,
});

/** Server-owned targets that fire the weapon assigned to each target. */
export class TargetSim {
  readonly targets: SimTarget[];
  readonly projectiles: SimProjectile[] = [];
  /** When false, targets still move and respawn but do not shoot (used by tests). */
  firing = true;
  private time = 0;
  private nextProjectile = 1;

  constructor(private readonly random: () => number = Math.random) {
    this.targets = TARGET_DEFS.map((def) => ({
      def,
      ...targetPosition(def, 0),
      health: TARGET_RULES.health,
      alive: true,
      respawnTimer: 0,
      weaponSlot: def.fires ? randomTargetWeapon(this.random) : 2,
      fireCooldown: TARGET_RULES.firstShotDelay,
      yaw: Math.PI,
      pitch: 0,
      aiming: false,
    }));
  }

  /** Resolves a hit from any damage source, including contact without damage on an invincible target. */
  damage(id: string, amount: number): { health: number; killed: boolean; invincible?: true } | undefined {
    const target = this.targets.find((candidate) => candidate.def.id === id);
    if (!target || !target.alive) return undefined;
    if (target.def.invincible) return { health: target.health, killed: false, invincible: true };
    target.health = Math.max(0, target.health - amount);
    const killed = target.health === 0;
    if (killed) {
      target.alive = false;
      target.respawnTimer = TARGET_RULES.respawnSeconds;
    }
    return { health: target.health, killed };
  }

  update<T extends number | string = number>(
    delta: number,
    players: readonly SimPlayer[],
    onPlayerHit: (playerId: string, damage: number, targetId: string, bearing?: number) => void,
    boxes?: {
      cast: (origin: Vec3, direction: Vec3, distance: number, radius: number) => { index: T; distance: number } | undefined;
      impact: (index: T, direction: Vec3, impulse: number) => void;
    },
    blockers: readonly Aabb[] = PRISTINE_SHOT_BLOCKERS,
    onExplosion: (position: Vec3, owner: string) => void = () => {},
  ): void {
    this.time += delta;
    const living = players.filter((player) => player.alive && !player.downed);
    for (const target of this.targets) {
      target.aiming = false;
      Object.assign(target, targetPosition(target.def, this.time));
      if (!target.alive) {
        target.respawnTimer -= delta;
        if (target.respawnTimer <= 0) {
          target.alive = true;
          target.health = TARGET_RULES.health;
          target.weaponSlot = target.def.fires ? randomTargetWeapon(this.random) : 2;
          target.fireCooldown = TARGET_RULES.firstShotDelay;
        }
        continue;
      }
      if (!this.firing || !target.def.fires || living.length === 0) continue;
      const nearest = this.nearestPlayer(target, living);
      if (nearest.distance <= TARGET_RULES.projectileRange) {
        target.yaw = Math.atan2(nearest.player.x - target.x, target.z - nearest.player.z);
        target.pitch = Math.atan2(nearest.player.y + 0.86 - TARGET_RULES.muzzleHeight, nearest.distance);
        target.aiming = true;
      }
      target.fireCooldown -= delta;
      if (target.fireCooldown <= 0) {
        this.fire(target, living);
        target.fireCooldown = targetWeaponRule(target.weaponSlot)?.fireInterval ?? 1;
      }
    }
    this.moveProjectiles(delta, living, onPlayerHit, boxes, blockers, onExplosion);
  }

  private fire(target: SimTarget, players: readonly SimPlayer[]): void {
    const rule = targetWeaponRule(target.weaponSlot);
    if (!rule) return;
    const origin = { x: target.x, y: TARGET_RULES.muzzleHeight, z: target.z };
    const { player: nearest, distance: best } = this.nearestPlayer(target, players);
    if (best > TARGET_RULES.projectileRange) return;
    const aim = { x: nearest.x, y: nearest.y + 0.86, z: nearest.z };
    // Aim is pushed sideways so shots can miss; the offset is perpendicular to the line of fire.
    const sideX = aim.z - origin.z;
    const sideZ = origin.x - aim.x;
    const sideLength = Math.hypot(sideX, sideZ) || 1;
    const offset = (this.random() - 0.5) * TARGET_RULES.aimSpread;
    aim.x += (sideX / sideLength) * offset;
    aim.z += (sideZ / sideLength) * offset;
    const dx = aim.x - origin.x;
    const dy = aim.y - origin.y;
    const dz = aim.z - origin.z;
    const length = Math.hypot(dx, dy, dz) || 1;
    this.projectiles.push({
      id: String(this.nextProjectile++),
      shooter: target.def.id,
      kind: rule.kind,
      ...origin,
      dx: dx / length,
      dy: dy / length,
      dz: dz / length,
      damage: rule.damage,
      speed: rule.projectileSpeed,
      radius: rule.projectileRadius,
      boxImpulse: rule.boxImpulse,
      remaining: TARGET_RULES.projectileRange,
    });
  }

  private nearestPlayer(target: SimTarget, players: readonly SimPlayer[]): { player: SimPlayer; distance: number } {
    let nearest = players[0];
    let best = Infinity;
    for (const player of players) {
      const distance = Math.hypot(player.x - target.x, player.z - target.z);
      if (distance < best) {
        best = distance;
        nearest = player;
      }
    }
    return { player: nearest, distance: best };
  }

  private moveProjectiles<T extends number | string>(
    delta: number,
    players: readonly SimPlayer[],
    onPlayerHit: (playerId: string, damage: number, targetId: string, bearing?: number) => void,
    boxes?: {
      cast: (origin: Vec3, direction: Vec3, distance: number, radius: number) => { index: T; distance: number } | undefined;
      impact: (index: T, direction: Vec3, impulse: number) => void;
    },
    blockers: readonly Aabb[] = PRISTINE_SHOT_BLOCKERS,
    onExplosion: (position: Vec3, owner: string) => void = () => {},
  ): void {
    for (let index = this.projectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.projectiles[index];
      const distance = Math.min(projectile.speed * delta, projectile.remaining);
      const origin = { x: projectile.x, y: projectile.y, z: projectile.z };
      const direction = { x: projectile.dx, y: projectile.dy, z: projectile.dz };

      let blocked = Infinity;
      for (const blocker of blockers) {
        const hit = rayBoxDistance(origin, direction, blocker);
        if (hit !== undefined && hit < blocked) blocked = hit;
      }
      let victim: SimPlayer | undefined;
      let victimDistance = Infinity;
      for (const player of players) {
        const hit = rayBoxDistance(origin, direction, grow(playerBounds(player), projectile.radius));
        if (hit !== undefined && hit < victimDistance) {
          victimDistance = hit;
          victim = player;
        }
      }

      const box = boxes?.cast(origin, direction, distance, projectile.radius);
      if (box && box.distance <= distance && box.distance < blocked && box.distance < victimDistance) {
        if (projectile.kind === "bullet") {
          boxes?.impact(box.index, direction, projectile.boxImpulse);
        } else {
          onExplosion({
            x: origin.x + direction.x * box.distance,
            y: origin.y + direction.y * box.distance,
            z: origin.z + direction.z * box.distance,
          }, projectile.shooter);
        }
        this.projectiles.splice(index, 1);
        continue;
      }

      if (victim && victimDistance <= distance && victimDistance < blocked) {
        if (projectile.kind === "bullet") {
          onPlayerHit(victim.id, projectile.damage, projectile.shooter, damageBearing(-direction.x, -direction.z));
        } else {
          onExplosion({
            x: origin.x + direction.x * victimDistance,
            y: origin.y + direction.y * victimDistance,
            z: origin.z + direction.z * victimDistance,
          }, projectile.shooter);
        }
        this.projectiles.splice(index, 1);
        continue;
      }
      projectile.remaining -= distance;
      if (blocked <= distance || projectile.remaining <= 0) {
        if (projectile.kind === "impactGrenade") {
          const travel = blocked <= distance ? blocked : distance;
          onExplosion({
            x: origin.x + direction.x * travel,
            y: origin.y + direction.y * travel,
            z: origin.z + direction.z * travel,
          }, projectile.shooter);
        }
        this.projectiles.splice(index, 1);
        continue;
      }
      projectile.x += direction.x * distance;
      projectile.y += direction.y * distance;
      projectile.z += direction.z * distance;
    }
  }
}
