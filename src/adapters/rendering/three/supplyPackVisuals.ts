import { Quaternion, Vector3, type Camera, type Object3D, type Scene } from "three";
import { POSE_SEND_RATE } from "../../../../shared/protocol.js";
import type { PortablePackSnapshot } from "../../../game/portablePackPhysics.js";
import { findPickupTarget } from "../../../game/pickupTarget.js";
import { createSupplyPackModel } from "./supplyPackModel.js";

export class SupplyPackVisuals {
  private readonly visuals = new Map<string, {
    model: ReturnType<typeof createSupplyPackModel>;
    snapshot: PortablePackSnapshot;
    fromPosition: Vector3;
    fromRotation: Quaternion;
    progress: number;
  }>();
  private readonly goalPosition = new Vector3();
  private readonly goalRotation = new Quaternion();

  constructor(private readonly scene: Scene, private readonly blockers: Object3D[],
    private readonly kind: "medical" | "ammo", private readonly actorId: () => string | undefined,
    private readonly onHeldChanged: () => void) {}

  update(snapshot: PortablePackSnapshot, smoothMotion = false): void {
    let visual = this.visuals.get(snapshot.id);
    const wasHeld = visual?.snapshot.holder === this.actorId();
    const blend = smoothMotion && visual !== undefined;
    if (!visual) {
      const model = createSupplyPackModel(snapshot.capacity, this.kind, "world");
      this.scene.add(model.root);
      this.blockers.push(model.body);
      visual = { model, snapshot, fromPosition: new Vector3(), fromRotation: new Quaternion(), progress: 1 };
      this.visuals.set(snapshot.id, visual);
    }
    const previous = visual.snapshot;
    const { root } = visual.model;
    visual.snapshot = snapshot;
    if (!blend) {
      root.position.set(snapshot.x, snapshot.y, snapshot.z);
      root.quaternion.set(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw);
      visual.progress = 1;
    } else if (snapshot.x !== previous.x || snapshot.y !== previous.y || snapshot.z !== previous.z ||
        snapshot.qx !== previous.qx || snapshot.qy !== previous.qy || snapshot.qz !== previous.qz || snapshot.qw !== previous.qw) {
      visual.fromPosition.copy(root.position);
      visual.fromRotation.copy(root.quaternion);
      visual.progress = 0;
    }
    visual.model.setRemaining(snapshot.remaining, snapshot.supplyFraction);
    if (wasHeld !== (snapshot.holder === this.actorId())) this.onHeldChanged();
  }

  interpolate(delta: number): void {
    for (const visual of this.visuals.values()) {
      if (visual.progress === 1) continue;
      const { model: { root }, snapshot, fromPosition, fromRotation } = visual;
      visual.progress = Math.min(1, visual.progress + delta * POSE_SEND_RATE);
      root.position.lerpVectors(fromPosition, this.goalPosition.set(snapshot.x, snapshot.y, snapshot.z), visual.progress);
      root.quaternion.slerpQuaternions(fromRotation, this.goalRotation.set(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw), visual.progress);
    }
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

  hasOwnedPack(ownerId: string): boolean {
    return [...this.visuals.values()].some(({ snapshot }) => snapshot.ownerId === ownerId);
  }

  pick(camera: Camera, range = 2.8): PortablePackSnapshot | undefined {
    const candidates = [...this.visuals.values()].filter(({ snapshot }) => !snapshot.holder && snapshot.remaining > 0);
    if (candidates.length === 0) return undefined;
    const index = findPickupTarget(camera, this.blockers, candidates.map(({ model }) => model.body), range);
    return index === undefined ? undefined : candidates[index].snapshot;
  }
}
