import type RAPIER from "@dimforge/rapier3d-compat";
import { AMMO_CRATE, AmmoCrateStock, type AmmoSupplyMessage } from "../../shared/ammoCrate.js";
import type { PackVariant } from "../../shared/portablePacks.js";
import { PortablePackPhysics, type PackVector } from "./portablePackPhysics.js";

export class AmmoCratePhysics extends PortablePackPhysics<AmmoCrateStock> {
  constructor(world: RAPIER.World) { super(world, "ammo-crate"); }

  deploy(ownerId: string, variant: PackVariant, origin: PackVector, direction: PackVector): boolean {
    return this.deployPack(ownerId, new AmmoCrateStock(variant), origin, direction);
  }

  use(id: string, player: PackVector & { id: string; alive: boolean; downed: boolean },
    visible: (position: PackVector) => boolean, refill: () => boolean,
    onDepleted: (position: PackVector) => void): AmmoSupplyMessage {
    const pack = this.packs.get(id);
    if (!pack) return { result: "unavailable", remaining: 0, capacity: 0 };
    const { supply, body, portable } = pack;
    const position = body.translation();
    const distance = Math.hypot(player.x - position.x, player.y - position.y, player.z - position.z);
    const result = !player.alive || player.downed || portable.holderId ? "unavailable"
      : distance > AMMO_CRATE.radius ? "out-of-range"
      : !visible(position) ? "blocked"
      : supply.use(player.id, refill);
    const message = { result, remaining: supply.remainingCharges, capacity: supply.capacity };
    if (result === "resupplied" && supply.remainingCharges === 0) {
      this.remove(id);
      onDepleted(position);
    }
    return message;
  }

  step(delta: number, onExpired?: (ownerId: string) => void): void {
    for (const [id, pack] of this.packs) {
      if (!pack.supply.step(delta)) continue;
      this.remove(id);
      onExpired?.(pack.portable.ownerId);
    }
  }
}
