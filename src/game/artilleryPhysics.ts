import RAPIER from "@dimforge/rapier3d-compat";
import { ARTILLERY, type ShellCast } from "../../shared/artillery.js";
import { FIELD_TOOLS, type FieldToolView } from "../../shared/fieldTools.js";
import { SENTRY_PROJECTILE_GROUP } from "./physicsGroups.js";

/** Shares the simulation's world; never steps it independently. */
export class ArtilleryPhysics {
  private readonly bodies = new Map<string, RAPIER.RigidBody>();
  private readonly shell = new RAPIER.Ball(ARTILLERY.radius);
  constructor(private readonly world: RAPIER.World, private readonly enabled: (handle: number) => boolean) {}

  ownerFor(handle: number): string | undefined {
    for (const [owner, body] of this.bodies) if (body.collider(0).handle === handle) return owner;
    return undefined;
  }
  collider(owner: string): number | undefined { return this.bodies.get(owner)?.collider(0).handle; }
  pick(origin: { x: number; y: number; z: number }, direction: { x: number; y: number; z: number }, reach: number) {
    if (!this.bodies.size) return;
    const hit = this.world.castRay(new RAPIER.Ray(origin, direction), reach, true,
      undefined, undefined, undefined, undefined, (collider) => this.ownerFor(collider.handle) !== undefined);
    const owner = hit ? this.ownerFor(hit.collider.handle) : undefined;
    return hit && owner !== undefined ? { owner, distance: hit.timeOfImpact } : undefined;
  }

  sync(devices: ReadonlyMap<string, FieldToolView>): void {
    for (const [owner, device] of devices) {
      if (device.kind !== "artillery") continue;
      let body = this.bodies.get(owner);
      if (!body) {
        body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(
          FIELD_TOOLS.artillery.footprint / 2, ARTILLERY.muzzleHeight / 2, FIELD_TOOLS.artillery.footprint / 2), body);
        this.bodies.set(owner, body);
      }
      body.setTranslation({ x: device.x, y: device.y + ARTILLERY.muzzleHeight / 2, z: device.z }, false);
      body.setEnabled(!device.moving);
    }
    for (const [owner, body] of this.bodies) if (devices.get(owner)?.kind !== "artillery") {
      this.world.removeRigidBody(body); this.bodies.delete(owner);
    }
  }

  readonly cast: ShellCast = (origin, direction, reach) => this.world.castShape(
    origin, { x: 0, y: 0, z: 0, w: 1 }, direction, this.shell, 0, reach, true,
    undefined, SENTRY_PROJECTILE_GROUP, undefined, undefined,
    (collider) => this.enabled(collider.handle),
  )?.time_of_impact;

  supported(owner: string, point: { x: number; y: number; z: number }): boolean {
    const body = this.bodies.get(owner);
    const half = FIELD_TOOLS.artillery.footprint / 2 * 0.9;
    for (const x of [-half, half]) for (const z of [-half, half]) {
      const hit = this.world.castRayAndGetNormal(
        new RAPIER.Ray({ x: point.x + x, y: point.y + 0.1, z: point.z + z }, { x: 0, y: -1, z: 0 }),
        0.2, true, RAPIER.QueryFilterFlags.ONLY_FIXED, undefined, undefined, body,
        (collider) => this.enabled(collider.handle),
      );
      if (!hit || hit.normal.y < 0.96) return false;
    }
    return true;
  }
  clear(): void { for (const body of this.bodies.values()) this.world.removeRigidBody(body); this.bodies.clear(); }
}
