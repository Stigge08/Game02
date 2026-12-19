import type RAPIER from "@dimforge/rapier3d-compat";
import { MEDICAL_KIT, MedicalKitHealing, type MedicalKitFeedback, type MedicalKitPlayer, type MedicalKitVariant } from "../../shared/medicalKit.js";
import { PLAYER_MAX_HEALTH } from "../../shared/protocol.js";
import { PortablePackPhysics, type PackVector, type PortablePackSnapshot } from "./portablePackPhysics.js";

export type MedicalKitSnapshot = PortablePackSnapshot;

export class MedicalKitPhysics extends PortablePackPhysics<MedicalKitHealing> {
  constructor(world: RAPIER.World) { super(world, "medical-pack"); }

  deploy(ownerId: string, variant: MedicalKitVariant, origin: PackVector, direction: PackVector): boolean {
    return this.deployPack(ownerId, new MedicalKitHealing(variant), origin, direction);
  }

  step(delta: number, players: Iterable<MedicalKitPlayer>, onDepleted: (position: PackVector) => void,
    onFeedback?: (playerId: string, feedback: MedicalKitFeedback | undefined) => void,
    onHealed?: (ownerId: string, playerId: string, amount: number) => void): void {
    const candidates = [...players];
    const feedback = new Map<string, MedicalKitFeedback>();
    for (const [id, { body, portable, supply: healing }] of this.packs) {
      const position = body.translation();
      const previousHealth = new Map(candidates.map((player) => [player.id, player.health]));
      const result = healing.step(delta, position, candidates);
      for (const player of candidates) {
        const distance = Math.hypot(player.x - position.x, player.y - position.y, player.z - position.z);
        if (distance > MEDICAL_KIT.radius && portable.ownerId !== player.id && !healing.recipients.has(player.id)) continue;
        const status = healing.feedback(player, distance);
        const before = previousHealth.get(player.id);
        if (before !== undefined && player.health > before) {
          status.state = player.health >= PLAYER_MAX_HEALTH ? "full" : "healing";
          status.origin = position;
          onHealed?.(portable.ownerId, player.id, player.health - before);
        } else if (result) status.state = result;
        const previous = feedback.get(player.id);
        if (!previous || (status.origin && !previous.origin) ||
            (!!status.origin === !!previous.origin &&
              ((status.state === "healing" && previous.state !== "healing") ||
                (previous.state !== "healing" && distance < previous.distance)))) feedback.set(player.id, status);
      }
      if (result) {
        const point = { x: position.x, y: position.y, z: position.z };
        this.remove(id);
        if (result === "depleted") onDepleted(point);
      }
    }
    if (onFeedback) for (const player of candidates) onFeedback(player.id, feedback.get(player.id));
  }
}
