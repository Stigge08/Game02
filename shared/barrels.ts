import type { BoxDef } from "./physicsBoxes.js";
import { PHYSICS_ASSET_TUNING as ASSET } from "./physicsAssetTuning.js";

/** Barrels are sandbox physics boxes with an upright cylinder collider instead of a cuboid. */
export type BarrelKind = "wooden" | "explosive";

export const BARREL_RADIUS = ASSET.barrels.radius;
export const BARREL_HEIGHT = ASSET.barrels.height;

export const EXPLOSIVE_BARREL = {
  // A fresh barrel survives even a point-blank blast.
  maxHealth: 225,
  blastDamage: 210,
  blastImpulseMultiplier: 10,
  structuralDamageMultiplier: 4,
  blastBurnSeconds: 2,
  chainSpacingSeconds: 0.25,
  // Critical barrels burn briefly so blast-driven motion can spread the chain.
  criticalFuseMinSeconds: 0.5,
  criticalFuseMaxSeconds: 1.5,
  // A gun hit or blast that does not destroy the barrel sets it burning; it explodes when the
  // burn runs out, and every further point of damage burns this many seconds off the timer.
  burnSeconds: 8,
  burnSecondsPerDamage: 1 / 25,
} as const;

export const barrel = (
  id: string,
  barrel: BarrelKind,
  x: number,
  z: number,
): BoxDef => {
  return {
    id,
    barrel,
    position: { x, y: BARREL_HEIGHT / 2, z },
    mass: ASSET.barrels.mass,
    size: BARREL_HEIGHT,
    friction: ASSET.barrels.friction,
    restitution: ASSET.barrels.restitution,
    materialId: ASSET.barrels.materialId[barrel],
  };
};

/** Open ground near the player spawn: two standard barrels left, an explosive cluster right. */
export const BARRELS: readonly BoxDef[] = [
  barrel("barrel-wood-1", "wooden", -6.5, 14),
  barrel("barrel-wood-2", "wooden", -7.5, 14),
  barrel("barrel-explosive-1", "explosive", 7.5, 13.5),
  barrel("barrel-explosive-2", "explosive", 8.5, 13.5),
  barrel("barrel-explosive-3", "explosive", 8, 14.4),
];

/**
 * Health and fuses of explosive barrels, keyed by box index. Shared by the offline client and the
 * server so both detonate barrels by the same rules; the caller owns the physics and the blast.
 */
export class ExplosiveBarrels {
  private readonly health = new Map<number, number>();
  private readonly fuses = new Map<number, number>();
  private readonly burns = new Map<number, number>();
  private readonly critical = new Set<number>();
  private readonly blastIgnited = new Set<number>();
  private chainCooldown = 0;

  constructor(boxes: readonly Pick<BoxDef, "barrel" | "explosive">[]) {
    boxes.forEach((box, index) => {
      if (box.barrel === "explosive" || box.explosive) this.register(index);
    });
  }

  /** Adds explosive health to a dynamically spawned barrel. */
  register(index: number): void {
    this.health.set(index, EXPLOSIVE_BARREL.maxHealth);
    this.fuses.delete(index);
    this.burns.delete(index);
    this.critical.delete(index);
    this.blastIgnited.delete(index);
  }

  /** Drops runtime state for removed dynamic barrels before their indexes are reused. */
  removeFrom(firstIndex: number): void {
    for (const index of this.health.keys())
      if (index >= firstIndex) this.health.delete(index);
    for (const index of this.fuses.keys())
      if (index >= firstIndex) this.fuses.delete(index);
    for (const index of this.burns.keys())
      if (index >= firstIndex) this.burns.delete(index);
    for (const index of this.critical)
      if (index >= firstIndex) this.critical.delete(index);
    for (const index of this.blastIgnited)
      if (index >= firstIndex) this.blastIgnited.delete(index);
  }

  isExplosive(index: number): boolean {
    return this.health.has(index);
  }

  remainingBurnSeconds(index: number): number {
    const remaining = this.critical.has(index)
      ? this.fuses.get(index)
      : this.burns.get(index);
    return Math.max(
      0,
      remaining ?? 0,
      this.blastIgnited.has(index) ? this.chainCooldown : 0,
    );
  }

  isBurning(index: number): boolean {
    return this.burns.has(index) || this.critical.has(index);
  }

  /**
   * Applies damage and returns the remaining health, or undefined when the box is not an explosive
   * barrel. Reaching zero arms the barrel; it detonates once its fuse runs out in `step`. Callers
   * only pass igniting damage (firearms and blasts), so surviving damage starts or speeds a burn.
   */
  damage(
    index: number,
    amount: number,
    fuseSeconds = 0,
    criticalBlast = false,
  ): number | undefined {
    const health = this.health.get(index);
    if (health === undefined) return undefined;
    if (health <= 0 || !Number.isFinite(amount) || amount <= 0) return health;
    if (criticalBlast) this.blastIgnited.add(index);
    if (this.critical.has(index)) {
      this.fuses.set(
        index,
        (this.fuses.get(index) ?? 0) -
          amount * EXPLOSIVE_BARREL.burnSecondsPerDamage,
      );
      return 1;
    }
    const remaining = Math.max(0, Math.round(health - amount));
    const burn = this.burns.get(index);
    if (remaining === 0 && criticalBlast) {
      this.health.set(index, 1);
      this.burns.delete(index);
      this.critical.add(index);
      const fuse =
        EXPLOSIVE_BARREL.criticalFuseMinSeconds +
        Math.random() *
          (EXPLOSIVE_BARREL.criticalFuseMaxSeconds -
            EXPLOSIVE_BARREL.criticalFuseMinSeconds);
      this.fuses.set(index, fuse);
      return 1;
    }
    this.health.set(index, remaining);
    if (remaining === 0) {
      this.burns.delete(index);
      this.blastIgnited.delete(index);
      this.fuses.set(index, fuseSeconds);
    } else {
      const nextBurn =
        burn === undefined
          ? EXPLOSIVE_BARREL.burnSeconds
          : burn - amount * EXPLOSIVE_BARREL.burnSecondsPerDamage;
      this.burns.set(
        index,
        criticalBlast
          ? Math.min(nextBurn, EXPLOSIVE_BARREL.blastBurnSeconds)
          : nextBurn,
      );
    }
    return remaining;
  }

  /** Advances burns and armed fuses and returns the barrels that detonate now. */
  step(delta: number): number[] {
    const detonating: number[] = [];
    this.chainCooldown = Math.max(0, this.chainCooldown - delta);
    for (const timers of [this.burns, this.fuses]) {
      for (const [index, remaining] of timers) {
        const left = remaining - delta;
        if (
          left > 0 ||
          (this.blastIgnited.has(index) && this.chainCooldown > 0)
        ) {
          timers.set(index, Math.max(left, 0));
          continue;
        }
        timers.delete(index);
        this.critical.delete(index);
        this.blastIgnited.delete(index);
        this.health.set(index, 0);
        this.chainCooldown = EXPLOSIVE_BARREL.chainSpacingSeconds;
        detonating.push(index);
      }
    }
    return detonating;
  }
}
