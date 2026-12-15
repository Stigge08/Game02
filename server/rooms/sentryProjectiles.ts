import { SENTRY, type SentryShot, type SentryVector } from "../../shared/sentry.js";
import { EXPLOSIVE_RULES } from "../../shared/explosives.js";
import { launcherRoundSnapshot } from "./projectilePresentation.js";

type Projectile = { id: string; shot: SentryShot; position: SentryVector; remaining: number };

/** Bounded travelling rays; the room supplies its existing first-impact damage resolver. */
export class SentryProjectiles {
  private readonly projectiles = new Map<string, Projectile>();
  private nextId = 0;

  emit(shot: SentryShot): boolean {
    if (this.projectiles.size >= SENTRY.maxProjectiles) return false;
    const id = `sentry-projectile-${++this.nextId}`;
    this.projectiles.set(id, { id, shot, position: { ...shot.origin }, remaining: shot.range });
    return true;
  }

  step(delta: number, resolve: (shot: SentryShot, origin: SentryVector, reach: number) => { hit: boolean; distance: number }): void {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid sentry projectile timestep");
    for (const [id, projectile] of this.projectiles) {
      const { shot, position } = projectile;
      const speed = SENTRY.variants[shot.variant].projectile === "impactGrenade"
        ? EXPLOSIVE_RULES.impactGrenade.speed : SENTRY.projectileSpeed;
      const reach = Math.min(projectile.remaining, speed * delta);
      if (reach <= 0) continue;
      const result = resolve(shot, position, reach);
      projectile.position = {
        x: position.x + shot.direction.x * result.distance,
        y: position.y + shot.direction.y * result.distance,
        z: position.z + shot.direction.z * result.distance,
      };
      projectile.remaining -= reach;
      if (result.hit || projectile.remaining <= 1e-8) this.projectiles.delete(id);
    }
  }

  snapshots() {
    return [...this.projectiles.values()].map(({ id, shot, position }) => {
      const snapshot = launcherRoundSnapshot(shot.id, position, shot.direction);
      if (SENTRY.variants[shot.variant].projectile !== "impactGrenade") return { id, ...snapshot, kind: "bullet" as const };
      return { id, ...snapshot };
    });
  }
  removeOwned(ownerId: string): void {
    for (const [id, projectile] of this.projectiles) if (projectile.shot.ownerId === ownerId) this.projectiles.delete(id);
  }
  clear(): void { this.projectiles.clear(); }
}
