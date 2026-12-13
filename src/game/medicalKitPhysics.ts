import RAPIER from "@dimforge/rapier3d-compat";
import { MEDICAL_KIT, MedicalKitHealing, type MedicalKitFeedback, type MedicalKitPlayer, type MedicalKitVariant } from "../../shared/medicalKit.js";
import { PHYSICS_ASSET_TUNING } from "../../shared/physicsAssetTuning.js";
import { transitionPortableDeployable, type PortableDeployableState } from "../../shared/portableDeployables.js";
import { GRAB_REACH, PLAYER_MAX_HEALTH } from "../../shared/protocol.js";
import { STICKY_BOMB_GROUP } from "./physicsGroups.js";

type Vector = { x: number; y: number; z: number };
type Kit = {
  body: RAPIER.RigidBody;
  portable: PortableDeployableState;
  healing: MedicalKitHealing;
};
export type MedicalKitSnapshot = {
  id: string; ownerId: string; holder: string; x: number; y: number; z: number;
  qx: number; qy: number; qz: number; qw: number; remaining: number; capacity: number;
  supplyFraction: number;
};

/** Physical portable kits. The caller owns player/placement validation and world stepping. */
export class MedicalKitPhysics {
  private readonly kits = new Map<string, Kit>();
  private nextId = 0;

  constructor(private readonly world: RAPIER.World) {}

  deploy(ownerId: string, variant: MedicalKitVariant, origin: Vector, direction: Vector): boolean {
    if ([...this.kits.values()].some((kit) => kit.portable.ownerId === ownerId)) return false;
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length < 1e-6) return false;
    const id = `medical-${++this.nextId}`;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(origin.x, origin.y, origin.z)
      .setLinvel(direction.x * MEDICAL_KIT.throwSpeed / length, direction.y * MEDICAL_KIT.throwSpeed / length, direction.z * MEDICAL_KIT.throwSpeed / length)
      .setCcdEnabled(true));
    const tuning = PHYSICS_ASSET_TUNING.medicalKit;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(...tuning.halfExtents)
      .setMass(tuning.mass).setFriction(tuning.friction).setRestitution(tuning.restitution)
      .setCollisionGroups(STICKY_BOMB_GROUP), body);
    const initial: PortableDeployableState = { id, kind: "medical-pack", ownerId, placementMode: "physical", lifecycle: "in-flight" };
    const portable = transitionPortableDeployable(initial, { type: "place" });
    if (!portable) throw new Error("Cannot initialize medical kit lifecycle");
    this.kits.set(id, { body, portable, healing: new MedicalKitHealing(variant) });
    return true;
  }

  grab(id: string, actorId: string, eye: Vector, visible: (eye: Vector, center: Vector) => boolean): boolean {
    const kit = this.kits.get(id);
    if (!kit || kit.healing.remainingCharges === 0 || this.heldBy(actorId)) return false;
    const position = kit.body.translation();
    if (Math.hypot(position.x - eye.x, position.y - eye.y, position.z - eye.z) > GRAB_REACH || !visible(eye, position)) return false;
    const portable = transitionPortableDeployable(kit.portable, { type: "pick-up", actorId });
    if (!portable) return false;
    kit.portable = portable;
    kit.body.setGravityScale(0, true);
    kit.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    kit.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return true;
  }

  heldBy(actorId: string): string | undefined {
    return [...this.kits].find(([, kit]) => kit.portable.holderId === actorId)?.[0];
  }

  release(actorId: string, direction?: Vector): boolean {
    const id = this.heldBy(actorId);
    const kit = id ? this.kits.get(id) : undefined;
    if (!kit) return false;
    const length = direction ? Math.hypot(direction.x, direction.y, direction.z) : 0;
    if (direction && (!Number.isFinite(length) || length < 1e-6)) return false;
    const dropped = transitionPortableDeployable(kit.portable, { type: "drop", actorId });
    const placed = dropped && transitionPortableDeployable(dropped, { type: "place" });
    if (!placed) throw new Error("Cannot release held medical kit");
    kit.portable = placed;
    kit.body.setGravityScale(1, true);
    if (direction) kit.body.setLinvel({ x: direction.x * MEDICAL_KIT.throwSpeed / length, y: direction.y * MEDICAL_KIT.throwSpeed / length, z: direction.z * MEDICAL_KIT.throwSpeed / length }, true);
    return true;
  }

  moveHeld(actorId: string, eye: Vector, direction: Vector): void {
    const id = this.heldBy(actorId);
    const kit = id ? this.kits.get(id) : undefined;
    if (!kit) return;
    const pos = kit.body.translation();
    if (Math.hypot(pos.x - eye.x, pos.y - eye.y, pos.z - eye.z) > MEDICAL_KIT.holdReach) {
      this.release(actorId);
      return;
    }
    const vx = (eye.x + direction.x * MEDICAL_KIT.holdDistance - pos.x) * 10;
    const vy = (eye.y + direction.y * MEDICAL_KIT.holdDistance - pos.y) * 10;
    const vz = (eye.z + direction.z * MEDICAL_KIT.holdDistance - pos.z) * 10;
    const scale = Math.min(1, 8 / (Math.hypot(vx, vy, vz) || 1));
    kit.body.setLinvel({ x: vx * scale, y: vy * scale, z: vz * scale }, true);
  }

  step(delta: number, players: Iterable<MedicalKitPlayer>, onDepleted: (position: Vector) => void,
    onFeedback?: (playerId: string, feedback: MedicalKitFeedback | undefined) => void): void {
    const candidates = [...players];
    const feedback = new Map<string, MedicalKitFeedback>();
    for (const [id, kit] of this.kits) {
      const position = kit.body.translation();
      const previousHealth = new Map(candidates.map((player) => [player.id, player.health]));
      const result = kit.healing.step(delta, position, candidates);
      for (const player of candidates) {
        const distance = Math.hypot(player.x - position.x, player.y - position.y, player.z - position.z);
        if (distance > MEDICAL_KIT.radius && kit.portable.ownerId !== player.id && !kit.healing.served.has(player.id)) continue;
        const status = kit.healing.feedback(player, distance);
        const before = previousHealth.get(player.id);
        if (before !== undefined && player.health > before) status.state = player.health >= PLAYER_MAX_HEALTH ? "full" : "healing";
        else if (result) status.state = result;
        const previous = feedback.get(player.id);
        if (!previous || (status.state === "healing" && previous.state !== "healing") ||
            (previous.state !== "healing" && distance < previous.distance)) feedback.set(player.id, status);
      }
      if (result) {
        const point = { x: position.x, y: position.y, z: position.z };
        this.remove(id);
        if (result === "depleted") onDepleted(point);
      }
    }
    if (onFeedback) for (const player of candidates) onFeedback(player.id, feedback.get(player.id));
  }

  removeOwned(ownerId: string): void {
    for (const [id, kit] of this.kits) if (kit.portable.ownerId === ownerId) this.remove(id);
  }

  clear(): void {
    for (const id of this.kits.keys()) this.remove(id);
  }

  private remove(id: string): void {
    const kit = this.kits.get(id);
    if (!kit) return;
    this.kits.delete(id);
    this.world.removeRigidBody(kit.body);
  }

  snapshots(): MedicalKitSnapshot[] {
    return [...this.kits.values()].map(({ body, portable, healing }) => {
      const { x, y, z } = body.translation();
      const rotation = body.rotation();
      return { id: portable.id, ownerId: portable.ownerId, holder: portable.holderId ?? "", x, y, z,
        qx: rotation.x, qy: rotation.y, qz: rotation.z, qw: rotation.w,
        remaining: healing.remainingCharges, capacity: MEDICAL_KIT.charges[healing.variant], supplyFraction: healing.supplyFraction };
    });
  }
}
