import RAPIER from "@dimforge/rapier3d-compat";
import { PORTABLE_PACK, type PackPickupResult, type PackStock } from "../../shared/portablePacks.js";
import { PHYSICS_ASSET_TUNING } from "../../shared/physicsAssetTuning.js";
import { transitionPortableDeployable, type PortableDeployableState } from "../../shared/portableDeployables.js";
import { GRAB_REACH } from "../../shared/protocol.js";
import { STICKY_BOMB_GROUP } from "./physicsGroups.js";

export type PackVector = { x: number; y: number; z: number };
export type PortablePackSnapshot = {
  id: string; ownerId: string; holder: string; x: number; y: number; z: number;
  qx: number; qy: number; qz: number; qw: number; remaining: number; capacity: number;
  supplyFraction: number;
};

/** Shared physical handling only; subclasses own healing or explicit resupply. */
export class PortablePackPhysics<T extends PackStock> {
  protected readonly packs = new Map<string, { body: RAPIER.RigidBody; portable: PortableDeployableState; supply: T }>();
  private nextId = 0;

  constructor(private readonly world: RAPIER.World, private readonly kind: "medical-pack" | "ammo-crate") {}

  protected deployPack(ownerId: string, supply: T, origin: PackVector, direction: PackVector): boolean {
    if ([...this.packs.values()].some((pack) => pack.portable.ownerId === ownerId)) return false;
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!Number.isFinite(length) || length < 1e-6 || ![origin.x, origin.y, origin.z].every(Number.isFinite)) return false;
    const id = `${this.kind}-${++this.nextId}`;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(origin.x, origin.y, origin.z)
      .setLinvel(direction.x * PORTABLE_PACK.throwSpeed / length, direction.y * PORTABLE_PACK.throwSpeed / length, direction.z * PORTABLE_PACK.throwSpeed / length)
      .setCcdEnabled(true));
    const tuning = PHYSICS_ASSET_TUNING.portablePack;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(...tuning.halfExtents)
      .setMass(tuning.mass).setFriction(tuning.friction).setRestitution(tuning.restitution)
      .setCollisionGroups(STICKY_BOMB_GROUP), body);
    const initial: PortableDeployableState = { id, kind: this.kind, ownerId, placementMode: "physical", lifecycle: "in-flight" };
    const portable = transitionPortableDeployable(initial, { type: "place" });
    if (!portable) throw new Error("Cannot initialize portable pack lifecycle");
    this.packs.set(id, { body, portable, supply });
    return true;
  }

  grab(id: string, actorId: string, eye: PackVector, visible: (eye: PackVector, center: PackVector) => boolean): boolean {
    return this.tryGrab(id, actorId, eye, visible) === "picked-up";
  }

  tryGrab(id: string, actorId: string, eye: PackVector, visible: (eye: PackVector, center: PackVector) => boolean): PackPickupResult {
    const pack = this.packs.get(id);
    if (!pack || pack.supply.remainingCharges === 0 || pack.portable.holderId) return "unavailable";
    if (this.heldBy(actorId)) return "hands-occupied";
    const position = pack.body.translation();
    if (Math.hypot(position.x - eye.x, position.y - eye.y, position.z - eye.z) > GRAB_REACH) return "out-of-range";
    if (!visible(eye, position)) return "blocked";
    const portable = transitionPortableDeployable(pack.portable, { type: "pick-up", actorId });
    if (!portable) return "unavailable";
    pack.portable = portable;
    pack.body.setGravityScale(0, true);
    pack.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    pack.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return "picked-up";
  }

  heldBy(actorId: string): string | undefined {
    return [...this.packs].find(([, pack]) => pack.portable.holderId === actorId)?.[0];
  }

  release(actorId: string, direction?: PackVector): boolean {
    const id = this.heldBy(actorId);
    const pack = id ? this.packs.get(id) : undefined;
    if (!pack) return false;
    const length = direction ? Math.hypot(direction.x, direction.y, direction.z) : 0;
    if (direction && (!Number.isFinite(length) || length < 1e-6)) return false;
    const dropped = transitionPortableDeployable(pack.portable, { type: "drop", actorId });
    const placed = dropped && transitionPortableDeployable(dropped, { type: "place" });
    if (!placed) throw new Error("Cannot release held portable pack");
    pack.portable = placed;
    pack.body.setGravityScale(1, true);
    if (direction) pack.body.setLinvel({ x: direction.x * PORTABLE_PACK.throwSpeed / length, y: direction.y * PORTABLE_PACK.throwSpeed / length, z: direction.z * PORTABLE_PACK.throwSpeed / length }, true);
    return true;
  }

  moveHeld(actorId: string, eye: PackVector, direction: PackVector): void {
    const id = this.heldBy(actorId);
    const pack = id ? this.packs.get(id) : undefined;
    if (!pack) return;
    const pos = pack.body.translation();
    if (Math.hypot(pos.x - eye.x, pos.y - eye.y, pos.z - eye.z) > PORTABLE_PACK.holdReach) {
      this.release(actorId);
      return;
    }
    const vx = (eye.x + direction.x * PORTABLE_PACK.holdDistance - pos.x) * 10;
    const vy = (eye.y + direction.y * PORTABLE_PACK.holdDistance - pos.y) * 10;
    const vz = (eye.z + direction.z * PORTABLE_PACK.holdDistance - pos.z) * 10;
    const scale = Math.min(1, 8 / (Math.hypot(vx, vy, vz) || 1));
    pack.body.setLinvel({ x: vx * scale, y: vy * scale, z: vz * scale }, true);
  }

  removeOwned(ownerId: string): void {
    for (const [id, pack] of this.packs) if (pack.portable.ownerId === ownerId) this.remove(id);
  }

  clear(): void {
    for (const id of this.packs.keys()) this.remove(id);
  }

  remove(id: string): void {
    const pack = this.packs.get(id);
    if (!pack) return;
    this.packs.delete(id);
    this.world.removeRigidBody(pack.body);
  }

  snapshots(): PortablePackSnapshot[] {
    return [...this.packs.values()].map(({ body, portable, supply }) => {
      const { x, y, z } = body.translation();
      const rotation = body.rotation();
      return { id: portable.id, ownerId: portable.ownerId, holder: portable.holderId ?? "", x, y, z,
        qx: rotation.x, qy: rotation.y, qz: rotation.z, qw: rotation.w,
        remaining: supply.remainingCharges, capacity: supply.capacity, supplyFraction: supply.supplyFraction };
    });
  }
}
