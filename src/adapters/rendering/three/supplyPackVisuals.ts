import { type Camera, type Object3D, type Scene } from "three";
import type { PortablePackSnapshot } from "../../../game/portablePackPhysics.js";
import { findPickupTarget } from "../../../game/pickupTarget.js";
import { createSupplyPackModel } from "./supplyPackModel.js";

export class SupplyPackVisuals {
  private readonly visuals = new Map<string, { model: ReturnType<typeof createSupplyPackModel>; snapshot: PortablePackSnapshot }>();

  constructor(private readonly scene: Scene, private readonly blockers: Object3D[],
    private readonly kind: "medical" | "ammo", private readonly actorId: () => string | undefined,
    private readonly onHeldChanged: () => void) {}

  update(snapshot: PortablePackSnapshot): void {
    let visual = this.visuals.get(snapshot.id);
    const wasHeld = visual?.snapshot.holder === this.actorId();
    if (!visual) {
      const model = createSupplyPackModel(snapshot.capacity, this.kind);
      this.scene.add(model.root);
      this.blockers.push(model.body);
      visual = { model, snapshot };
      this.visuals.set(snapshot.id, visual);
    }
    visual.snapshot = snapshot;
    visual.model.root.position.set(snapshot.x, snapshot.y, snapshot.z);
    visual.model.root.quaternion.set(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw);
    visual.model.setRemaining(snapshot.remaining, snapshot.supplyFraction);
    if (wasHeld !== (snapshot.holder === this.actorId())) this.onHeldChanged();
  }

  remove(id: string): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    this.scene.remove(visual.model.root);
    const index = this.blockers.indexOf(visual.model.body);
    if (index >= 0) this.blockers.splice(index, 1);
    visual.model.dispose();
    this.visuals.delete(id);
    this.onHeldChanged();
  }

  clear(): void { for (const id of this.visuals.keys()) this.remove(id); }

  sync(snapshots: PortablePackSnapshot[]): void {
    const live = new Set(snapshots.map((snapshot) => snapshot.id));
    for (const snapshot of snapshots) this.update(snapshot);
    for (const id of this.visuals.keys()) if (!live.has(id)) this.remove(id);
  }

  held(): string | undefined {
    const actor = this.actorId();
    return actor ? [...this.visuals].find(([, visual]) => visual.snapshot.holder === actor)?.[0] : undefined;
  }

  pick(camera: Camera, range = 2.8): PortablePackSnapshot | undefined {
    const candidates = [...this.visuals.values()].filter(({ snapshot }) => !snapshot.holder && snapshot.remaining > 0);
    if (candidates.length === 0) return undefined;
    const index = findPickupTarget(camera, this.blockers, candidates.map(({ model }) => model.body), range);
    return index === undefined ? undefined : candidates[index].snapshot;
  }
}
