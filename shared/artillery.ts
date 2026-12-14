import { EXPLOSIVE_RULES } from "./explosives.js";
import { SENTRY, type SentryVector } from "./sentry.js";

export const ARTILLERY = {
  health: SENTRY.health, speed: 16, gravity: 9.81, flightSeconds: 6,
  radius: EXPLOSIVE_RULES.impactGrenade.radius, stepSeconds: 1 / 60,
  maxShells: SENTRY.maxProjectiles, aimInterval: 0.1,
  minimumPitch: 0.18, maximumPitch: 1.3, initialPitch: 0.65,
  muzzleHeight: 0.72, barrelLength: 0.8, interactionReach: 3,
  camera: { distance: 3.2, lift: 1.7, padding: 0.2, fov: 65 },
  ring: { radius: 0.85, width: 0.1 },
  recoil: { distance: 0.12, recovery: 12 },
  carry: { distance: SENTRY.holdDistance, lift: 0.3, followRate: 18 },
} as const;

export type ArtilleryAim = { yaw: number; pitch: number };
export type ArtilleryLaunch = { owner: string; origin: SentryVector; velocity: SentryVector };
export type ShellCast = (origin: SentryVector, direction: SentryVector, reach: number) => number | undefined;
export type ArtilleryRequest = { requestId: string; owner: string } & (
  | { action: "exit" | "move" | "place" }
  | ({ action: "aim" | "target" } & ArtilleryAim)
);
export type ArtilleryFeedback = { requestId: string; owner: string; action: ArtilleryRequest["action"]; ok: boolean; reason: string };

export function validArtilleryAim(aim: ArtilleryAim): boolean {
  return Number.isFinite(aim.yaw) && Number.isFinite(aim.pitch) &&
    Math.abs(aim.yaw) <= Math.PI * 2 && aim.pitch >= ARTILLERY.minimumPitch && aim.pitch <= ARTILLERY.maximumPitch;
}

export function artilleryLaunch(owner: string, base: SentryVector, aim: ArtilleryAim): ArtilleryLaunch {
  const horizontal = Math.cos(aim.pitch);
  const direction = { x: Math.sin(aim.yaw) * horizontal, y: Math.sin(aim.pitch), z: -Math.cos(aim.yaw) * horizontal };
  return { owner,
    origin: { x: base.x + direction.x * ARTILLERY.barrelLength,
      y: base.y + ARTILLERY.muzzleHeight + direction.y * ARTILLERY.barrelLength,
      z: base.z + direction.z * ARTILLERY.barrelLength },
    velocity: { x: direction.x * ARTILLERY.speed, y: direction.y * ARTILLERY.speed, z: direction.z * ARTILLERY.speed } };
}

function advance(position: SentryVector, velocity: SentryVector, delta: number, cast: ShellCast) {
  const offset = { x: velocity.x * delta, y: velocity.y * delta - ARTILLERY.gravity * delta * delta / 2, z: velocity.z * delta };
  const reach = Math.hypot(offset.x, offset.y, offset.z);
  const direction = { x: offset.x / reach, y: offset.y / reach, z: offset.z / reach };
  const hit = cast(position, direction, reach);
  const distance = hit ?? reach;
  return { position: { x: position.x + direction.x * distance, y: position.y + direction.y * distance,
    z: position.z + direction.z * distance },
    velocity: { ...velocity, y: velocity.y - ARTILLERY.gravity * delta }, hit: hit !== undefined };
}

export function predictArtillery(launch: ArtilleryLaunch, cast: ShellCast): SentryVector | undefined {
  let position = launch.origin, velocity = launch.velocity;
  for (let time = 0; time < ARTILLERY.flightSeconds - 1e-8; time += ARTILLERY.stepSeconds) {
    const next = advance(position, velocity, ARTILLERY.stepSeconds, cast);
    if (next.hit) return next.position;
    position = next.position; velocity = next.velocity;
  }
  return undefined;
}

/** Prediction and live flight use identical fixed, swept ballistic segments. */
export class ArtilleryShells {
  private readonly shells = new Map<string, ArtilleryLaunch & { age: number }>();
  private nextId = 0;
  private accumulator = 0;

  emit(launch: ArtilleryLaunch): boolean {
    if (this.shells.size >= ARTILLERY.maxShells) return false;
    this.shells.set(`artillery-shell-${++this.nextId}`, { ...launch, origin: { ...launch.origin }, velocity: { ...launch.velocity }, age: 0 });
    return true;
  }

  step(delta: number, cast: ShellCast, impact: (point: SentryVector, owner: string) => void): void {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid artillery timestep");
    this.accumulator += Math.min(delta, 0.1);
    while (this.accumulator >= ARTILLERY.stepSeconds - 1e-8) {
      this.accumulator -= ARTILLERY.stepSeconds;
      for (const [id, shell] of this.shells) {
        const next = advance(shell.origin, shell.velocity, ARTILLERY.stepSeconds, cast);
        shell.origin = next.position; shell.velocity = next.velocity; shell.age += ARTILLERY.stepSeconds;
        if (next.hit || shell.age >= ARTILLERY.flightSeconds - 1e-8) this.shells.delete(id);
        if (next.hit) impact(next.position, shell.owner);
      }
    }
  }

  snapshots(): { id: string; kind: "impactGrenade"; x: number; y: number; z: number }[] {
    return [...this.shells].map(([id, shell]) => ({ id, kind: "impactGrenade", ...shell.origin }));
  }
  removeOwned(owner: string): void {
    for (const [id, shell] of this.shells) if (shell.owner === owner) this.shells.delete(id);
  }
  clear(): void { this.shells.clear(); this.accumulator = 0; }
}
