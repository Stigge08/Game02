import { PLAYER_MAX_HEALTH } from "./protocol.js";
import { PORTABLE_PACK } from "./portablePacks.js";

export const MEDICAL_KIT = {
  radius: 2,
  healingPerSecond: 10,
  charges: { standard: 1, upgraded: 3 },
  depletedTimeoutSeconds: 60,
  ...PORTABLE_PACK,
} as const;

export type MedicalKitVariant = keyof typeof MEDICAL_KIT.charges;
export type MedicalKitFeedback = {
  state: "healing" | "full" | "out-of-range" | "no-charges" | "unavailable" | "depleted" | "expired";
  remaining: number;
  capacity: number;
  distance: number;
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
  readonly served = new Map<string, boolean>();
  private readonly supplies = new Map<string, { required: number; delivered: number }>();
  private age = 0;
  private depletedAge = 0;

  constructor(readonly variant: MedicalKitVariant) {}

  get capacity(): number {
    return MEDICAL_KIT.charges[this.variant];
  }

  get remainingCharges(): number {
    return MEDICAL_KIT.charges[this.variant] - this.served.size;
  }

  get supplyFraction(): number {
    let remaining = this.remainingCharges;
    for (const { required, delivered } of this.supplies.values()) {
      remaining += Math.max(0, 1 - delivered / required);
    }
    return remaining / MEDICAL_KIT.charges[this.variant];
  }

  step(delta: number, position: { x: number; y: number; z: number }, players: Iterable<MedicalKitPlayer>): "depleted" | "expired" | undefined {
    if (!Number.isFinite(delta) || delta < 0) throw new RangeError("Invalid medical kit timestep");
    this.age += delta;
    if (this.remainingCharges === 0) this.depletedAge += delta;
    if (this.age >= MEDICAL_KIT.lifetimeSeconds) return "expired";
    if (this.remainingCharges === 0 && this.depletedAge >= MEDICAL_KIT.depletedTimeoutSeconds) return "depleted";

    for (const player of players) {
      if (this.served.has(player.id) && player.health >= PLAYER_MAX_HEALTH) {
        this.served.set(player.id, true);
      }
      if (!player.alive || player.downed || player.health >= PLAYER_MAX_HEALTH) continue;
      const dx = player.x - position.x;
      const dy = player.y - position.y;
      const dz = player.z - position.z;
      if (dx * dx + dy * dy + dz * dz > MEDICAL_KIT.radius ** 2) continue;
      if (!this.served.has(player.id) && this.remainingCharges === 0) continue;
      const healed = Math.min(PLAYER_MAX_HEALTH, player.health + MEDICAL_KIT.healingPerSecond * delta);
      if (healed <= player.health) continue;
      let supply = this.supplies.get(player.id);
      if (!supply) {
        supply = { required: PLAYER_MAX_HEALTH - player.health, delivered: 0 };
        this.supplies.set(player.id, supply);
      }
      supply.delivered += healed - player.health;
      player.health = healed;
      this.served.set(player.id, healed >= PLAYER_MAX_HEALTH);
    }

    if (this.remainingCharges === 0 && [...this.served.values()].every(Boolean)) return "depleted";
    return undefined;
  }

  feedback(player: MedicalKitPlayer, distance: number): MedicalKitFeedback {
    const state = !player.alive || player.downed ? "unavailable"
      : distance > MEDICAL_KIT.radius ? "out-of-range"
      : player.health >= PLAYER_MAX_HEALTH ? "full"
      : !this.served.has(player.id) && this.remainingCharges === 0 ? "no-charges"
      : "healing";
    return { state, remaining: this.remainingCharges, capacity: MEDICAL_KIT.charges[this.variant], distance };
  }
}
