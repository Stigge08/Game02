export type SentryVector = { x: number; y: number; z: number };
export type SentryVariant = "light" | "standard" | "heavy";
export const SENTRY = {
  health: 100, lifetime: 120, placementReach: 3, activationDelay: 1, acquisitionInterval: 0.1,
  supportProbe: 0.12, minimumSupportNormal: 0.96, supportTolerance: 0.04,
  holdDistance: 1.8, holdReach: 4.5, holdSpeed: 8,
  projectileSpeed: 100, maxProjectiles: 32,
  traverse: { yawLimit: Math.PI / 2, pitchLimit: Math.PI / 4, yawSpeed: Math.PI, pitchSpeed: 2 * Math.PI / 3, settleSeconds: 0.1 },
  variants: {
    light: { projectile: "bullet", damage: 10, shotsPerSecond: 8, rounds: 160, range: 12, impulse: 0.6 },
    standard: { projectile: "bullet", damage: 15, shotsPerSecond: 4, rounds: 80, range: 12, impulse: 1 },
    heavy: { projectile: "impactGrenade", damage: 0, shotsPerSecond: 1, rounds: 30, range: 16, impulse: 0 },
  },
} as const;

export function isSentryVariant(value: unknown): value is SentryVariant {
  return value === "light" || value === "standard" || value === "heavy";
}

export function sentryVariantForTool(id: string): SentryVariant | undefined {
  return id === "sentry-gun-kit" ? "standard"
    : id === "sentry-gun-kit-light" ? "light"
    : id === "sentry-gun-kit-heavy" ? "heavy" : undefined;
}

export type SentrySnapshot = SentryVector & {
  id: string; variant: SentryVariant; ownerId: string; holder: string;
  qx: number; qy: number; qz: number; qw: number;
  // Joint angles relative to the base; positive yaw points right and positive pitch points up.
  aimYaw: number; aimPitch: number; health: number; rounds: number; age: number; state: string;
};
export type SentryTarget = SentryVector & { id: string; alive: boolean };
export type SentryShot = {
  id: string; ownerId: string; variant: SentryVariant;
  origin: SentryVector; direction: SentryVector; damage: number; range: number; impulse: number;
};
export type SentryResult = { ok: boolean; reason: string; id?: string };
export type SentryRequest = { requestId: string } & (
  | { action: "place"; variant: SentryVariant; point: SentryVector; yaw: number; id?: string }
  | { action: "grab" | "toggle"; id: string }
);
export type SentryFeedback = SentryResult & { requestId: string };
export type SentryRuntime = {
  health: number; rounds: number; age: number; enabled: boolean; arming: number;
  cooldown: number; scanCountdown: number; targetId?: string; baseYaw: number;
  aimYaw: number; aimPitch: number; alignedFor?: number;
};

export function createSentryRuntime(variant: SentryVariant, baseYaw = 0): SentryRuntime {
  return { health: SENTRY.health, rounds: SENTRY.variants[variant].rounds, age: 0, enabled: true,
    arming: SENTRY.activationDelay, cooldown: 0, scanCountdown: 0, baseYaw, aimYaw: 0, aimPitch: 0 };
}

function approach(current: number, goal: number, travel: number): number {
  const difference = goal - current;
  return Math.abs(difference) <= travel ? goal : current + Math.sign(difference) * travel;
}

/** Call once per simulation step. A stalled step can emit at most one round. */
export function advanceSentry(
  state: SentryRuntime, variant: SentryVariant, delta: number, origin: SentryVector,
  targets: readonly SentryTarget[], visible: (target: SentryTarget) => boolean,
  fire: (direction: SentryVector) => boolean,
): void {
  if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid sentry timestep");
  state.age += delta;
  state.cooldown = Math.max(-delta, state.cooldown - delta);
  state.scanCountdown -= delta;
  if (!state.enabled || state.health <= 0 || state.rounds <= 0 || state.age >= SENTRY.lifetime) return;
  state.arming = Math.max(0, state.arming - delta);
  const rule = SENTRY.variants[variant];
  const { yawLimit, pitchLimit, yawSpeed, pitchSpeed, settleSeconds } = SENTRY.traverse;
  const baseSin = Math.sin(state.baseYaw), baseCos = Math.cos(state.baseYaw);
  const eligibleAim = (target: SentryTarget) => {
    if (!target.alive) return;
    const x = target.x - origin.x, y = target.y - origin.y, z = target.z - origin.z;
    const horizontal = Math.hypot(x, z), distance = Math.hypot(horizontal, y);
    if (distance < 1e-6 || distance > rule.range) return;
    const yaw = Math.atan2(x * baseCos + z * baseSin, x * baseSin - z * baseCos);
    const pitch = Math.atan2(y, horizontal);
    if (Math.abs(yaw) > yawLimit + 1e-8 || Math.abs(pitch) > pitchLimit + 1e-8 || !visible(target)) return;
    return { yaw: Math.max(-yawLimit, Math.min(yawLimit, yaw)), pitch: Math.max(-pitchLimit, Math.min(pitchLimit, pitch)), distance };
  };
  let aim;
  if (state.scanCountdown <= 1e-8) {
    state.scanCountdown = SENTRY.acquisitionInterval;
    let bestId: string | undefined;
    for (const target of targets) {
      const candidate = eligibleAim(target);
      if (candidate && (!aim || candidate.distance < aim.distance ||
          (candidate.distance === aim.distance && bestId !== undefined && target.id.localeCompare(bestId) < 0))) {
        aim = candidate;
        bestId = target.id;
      }
    }
    if (bestId !== state.targetId) state.alignedFor = undefined;
    state.targetId = bestId;
  } else {
    const target = targets.find((candidate) => candidate.id === state.targetId);
    if (target) aim = eligibleAim(target);
  }
  state.aimYaw = approach(state.aimYaw, aim?.yaw ?? 0, yawSpeed * delta);
  state.aimPitch = approach(state.aimPitch, aim?.pitch ?? 0, pitchSpeed * delta);
  if (!aim || state.aimYaw !== aim.yaw || state.aimPitch !== aim.pitch) {
    state.alignedFor = undefined;
    return;
  }
  state.alignedFor = state.alignedFor === undefined ? 0 : Math.min(settleSeconds, state.alignedFor + delta);
  if (state.alignedFor < settleSeconds - 1e-8 || state.arming > 1e-8 || state.cooldown > 1e-8) return;
  const yaw = state.baseYaw + state.aimYaw, horizontal = Math.cos(state.aimPitch);
  const direction = { x: Math.sin(yaw) * horizontal, y: Math.sin(state.aimPitch), z: -Math.cos(yaw) * horizontal };
  const interval = 1 / rule.shotsPerSecond;
  state.cooldown = delta > interval ? interval : state.cooldown + interval;
  if (fire(direction)) state.rounds--;
}
