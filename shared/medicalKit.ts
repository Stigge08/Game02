import { PLAYER_MAX_HEALTH } from "./protocol.js";
import { PORTABLE_PACK, type SupplyOrigin } from "./portablePacks.js";

export const MEDICAL_KIT = {
  radius: 2,
  healingPerSecond: 10,
  capacity: { standard: PLAYER_MAX_HEALTH, upgraded: PLAYER_MAX_HEALTH * 3 },
  ...PORTABLE_PACK,
} as const;

export type MedicalKitVariant = keyof typeof MEDICAL_KIT.capacity;
export type MedicalKitFeedback = {
  state: "healing" | "full" | "out-of-range" | "no-charges" | "unavailable" | "depleted" | "expired";
  remaining: number;
  capacity: number;
  distance: number;
  origin?: SupplyOrigin;
};
export type MedicalKitPlayer = {
  id: string;
  x: number;
  y: number;
  z: number;
  health: number;
  alive: boolean;
  downed: boolean;
};

/** Authority-independent accounting; position and health come from the owning simulation. */
export class MedicalKitHealing {
  readonly recipients = new Set<string>();
  private age = 0;
  private supplied = 0;

  constructor(readonly variant: MedicalKitVariant) {}

  get capacity(): number {
    return MEDICAL_KIT.capacity[this.variant];
  }

  get remainingCharges(): number {
    return Math.max(0, this.capacity - this.supplied);
  }

  get supplyFraction(): number {
    return this.remainingCharges / this.capacity;
  }

  step(delta: number, position: { x: number; y: number; z: number }, players: Iterable<MedicalKitPlayer>): "depleted" | "expired" | undefined {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid medical kit timestep");
    this.age += delta;
    if (this.age >= MEDICAL_KIT.lifetimeSeconds) return "expired";

    for (const player of players) {
      if (!player.alive || player.downed || player.health >= PLAYER_MAX_HEALTH) continue;
      const dx = player.x - position.x;
      const dy = player.y - position.y;
      const dz = player.z - position.z;
      if (dx * dx + dy * dy + dz * dz > MEDICAL_KIT.radius ** 2) continue;
      const healed = Math.min(PLAYER_MAX_HEALTH - player.health, MEDICAL_KIT.healingPerSecond * delta, this.remainingCharges);
      if (healed <= 0) continue;
      player.health += healed;
      this.supplied = Math.min(this.capacity, this.supplied + healed);
      this.recipients.add(player.id);
    }

    if (this.remainingCharges === 0) return "depleted";
    return undefined;
  }

  feedback(player: MedicalKitPlayer, distance: number): MedicalKitFeedback {
    const state = !player.alive || player.downed ? "unavailable"
      : distance > MEDICAL_KIT.radius ? "out-of-range"
      : player.health >= PLAYER_MAX_HEALTH ? "full"
      : this.remainingCharges === 0 ? "no-charges"
      : "healing";
    return { state, remaining: this.remainingCharges, capacity: this.capacity, distance };
  }
}
