import { bulletPosition, FIREARM_BALLISTICS, type BulletLaunch } from "../../shared/firearmBallistics.js";
import { rayPoint, type Vec3 } from "./hitscan.js";

type Bullet = {
  id: string;
  shooterId: string;
  launch: BulletLaunch;
  damage: number;
  boxImpulse: number;
  elapsed: number;
  splashed?: boolean;
  groundEffect?: boolean;
};

export class FirearmProjectiles {
  private readonly active = new Map<string, Bullet>();
  private nextId = 0;

  get full(): boolean {
    return this.active.size >= FIREARM_BALLISTICS.maxInFlight;
  }

  launch(shooterId: string, origin: Vec3, direction: Vec3, rule: { damage: number; boxImpulse: number; effectiveRange: number }) {
    const id = `firearm-projectile-${++this.nextId}`;
    const speed = FIREARM_BALLISTICS.speed;
    const launch = { origin, velocity: rayPoint({ x: 0, y: 0, z: 0 }, direction, speed), duration: rule.effectiveRange / speed };
    this.active.set(id, { id, shooterId, launch, damage: rule.damage, boxImpulse: rule.boxImpulse, elapsed: 0 });
    return { id, launch };
  }

  step(delta: number, cast: (bullet: Bullet, from: Vec3, direction: Vec3, reach: number, finish: (distance: number) => void) => void,
    complete: (bullet: Bullet, end: Vec3, flightTime: number) => void): void {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid firearm projectile timestep");
    if (delta === 0) return;
    for (const bullet of this.active.values()) {
      const { launch } = bullet;
      const tickEnd = Math.min(bullet.elapsed + delta, launch.duration);
      while (bullet.elapsed < tickEnd && this.active.has(bullet.id)) {
        const elapsed = bullet.elapsed;
        const endTime = Math.min(tickEnd, elapsed + FIREARM_BALLISTICS.maxSweepSeconds);
        const from = bulletPosition(launch, elapsed);
        const to = bulletPosition(launch, endTime);
        const offset = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
        const reach = Math.hypot(offset.x, offset.y, offset.z);
        const direction = { x: offset.x / reach, y: offset.y / reach, z: offset.z / reach };
        const finish = (distance: number) => {
          if (!this.active.delete(bullet.id)) return;
          complete(bullet, rayPoint(from, direction, distance), elapsed + (endTime - elapsed) * (distance / reach));
        };
        cast(bullet, from, direction, reach, finish);
        if (endTime === launch.duration) finish(reach);
        bullet.elapsed = endTime;
      }
    }
  }

  removeOwned(id: string): void {
    for (const bullet of this.active.values()) if (bullet.shooterId === id) this.active.delete(bullet.id);
  }

  clear(): void { this.active.clear(); }
}
