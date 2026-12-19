import type RAPIER from "@dimforge/rapier3d-compat";
import { AMMO_CRATE, AmmoCrateStock, type AmmoSupplyMessage, type ResupplyStation } from "../../shared/ammoCrate.js";
import type { PackVariant } from "../../shared/portablePacks.js";
import { PortablePackPhysics, type PackVector } from "./portablePackPhysics.js";

export class AmmoCratePhysics extends PortablePackPhysics<AmmoCrateStock> {
  private proximity = new Map<string, { crate: string; elapsed: number }>();
  constructor(world: RAPIER.World) { super(world, "ammo-crate"); }

  deploy(ownerId: string, variant: PackVariant, origin: PackVector, direction: PackVector): boolean {
    return this.deployPack(ownerId, new AmmoCrateStock(variant), origin, direction);
  }

  ownerOf(id: string): string | undefined {
    return this.packs.get(id)?.portable.ownerId;
  }

  colliderHandle(id: string): number | undefined {
    return this.packs.get(id)?.body.collider(0).handle;
  }

  use(id: string, player: PackVector & { id: string; alive: boolean; downed: boolean },
    visible: (position: PackVector) => boolean, refill: (available: number) => number,
    onDepleted: (position: PackVector) => void): AmmoSupplyMessage {
    const pack = this.packs.get(id);
    if (!pack) return { result: "unavailable", remaining: 0, capacity: 0 };
    const { supply, body, portable } = pack;
    const position = body.translation();
    const distance = Math.hypot(player.x - position.x, player.y - position.y, player.z - position.z);
    const result = !player.alive || player.downed || portable.holderId ? "unavailable"
      : distance > AMMO_CRATE.radius ? "out-of-range"
      : !visible(position) ? "blocked"
      : supply.use(refill);
    const message = { result, remaining: supply.remainingCharges, capacity: supply.capacity,
      ...(result === "resupplied" ? { origin: position } : {}) };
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

  override clear(): void {
    super.clear();
    this.proximity.clear();
  }

  stopResupply(id: string): void {
    this.proximity.delete(id);
  }

  stepResupply(
      delta: number,
      players: Iterable<PackVector & { id: string; alive: boolean; downed: boolean }>,
      needsAmmo: (id: string) => boolean,
      visible: (id: string, position: PackVector, crate: string) => boolean,
      resupply: (id: string, crate: string) => void,
      feedback: (id: string, status: AmmoSupplyMessage) => void,
      stations: readonly ResupplyStation[] = [],
    ): void {
      const next = new Map<string, { crate: string; elapsed: number }>();
      const completed = new Set<string>();
      const percent = (elapsed: number) => Math.floor(10 * elapsed / AMMO_CRATE.chargeSeconds) * 10;
      for (const player of players) {
        if (!player.alive || player.downed || !needsAmmo(player.id)) continue;
        let nearest: number = AMMO_CRATE.radius;
        let selected: { id: string; stock?: AmmoCrateStock } | undefined;
        for (const [id, pack] of this.packs) {
          if (pack.portable.holderId || pack.supply.remainingCharges === 0) continue;
          const point = pack.body.translation();
          const distance = Math.hypot(player.x - point.x, player.y - point.y, player.z - point.z);
          if (distance > nearest || (distance === nearest && selected) || !visible(player.id, point, id)) continue;
          nearest = distance;
          selected = { id, stock: pack.supply };
        }
        for (const station of stations) {
          const distance = Math.hypot(player.x - station.x, player.y - station.y, player.z - station.z);
          if (distance > nearest || (distance === nearest && selected) || !visible(player.id, station, station.id)) continue;
          nearest = distance;
          selected = { id: station.id };
        }
        if (!selected) continue;
        const { id, stock } = selected;
        const previous = this.proximity.get(player.id);
        const elapsed = (previous?.crate === id ? previous.elapsed : 0) + delta;
        if (elapsed >= AMMO_CRATE.chargeSeconds) {
          completed.add(player.id);
          resupply(player.id, id);
        } else {
          next.set(player.id, { crate: id, elapsed });
          const progress = percent(elapsed);
          if (previous?.crate !== id || percent(previous.elapsed) !== progress) {
            feedback(player.id, { result: "charging", remaining: stock?.remainingCharges ?? 0,
              capacity: stock?.capacity ?? 0, progress, ...(stock ? {} : { source: "station" }) });
          }
        }
      }
    for (const id of this.proximity.keys()) {
      if (!next.has(id) && !completed.has(id)) feedback(id, { result: "interrupted", remaining: 0, capacity: 0 });
    }
    this.proximity = next;
  }
}
