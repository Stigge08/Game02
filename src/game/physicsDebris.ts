import RAPIER from "@dimforge/rapier3d-compat";
import { STRUCTURAL_MATERIALS, type StructuralComponent } from "../../shared/structures.js";
import type { PhysicsDebrisPort } from "../application/ports/physics.js";

export const MAX_GAMEPLAY_DEBRIS = 32;
export const DEBRIS_LIFETIME = 30;

export type DebrisSnapshot = {
  id: string;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  remaining: number;
};

type DebrisEntry = { body: RAPIER.RigidBody; remaining: number };

export class PhysicsDebris implements PhysicsDebrisPort {
  private readonly entries = new Map<string, DebrisEntry>();
  private readonly handles = new Map<number, string>();

  constructor(private readonly world: RAPIER.World) {}

  get size(): number {
    return this.entries.size;
  }

  spawn(component: StructuralComponent, kinematic = false): boolean {
    if (this.entries.has(component.id)) throw new Error(`Duplicate debris: ${component.id}`);
    if (this.entries.size >= MAX_GAMEPLAY_DEBRIS) return false;
    const material = STRUCTURAL_MATERIALS.find((item) => item.id === component.materialId);
    if (!material) throw new Error(`Unknown structural material: ${component.materialId}`);
    const [x, y, z] = component.position;
    const [sx, sy, sz] = component.size;
    const mass = Math.max(1, Math.min(80, sx * sy * sz * material.density * 0.05));
    const desc = kinematic ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.dynamic();
    const body = this.world.createRigidBody(desc.setTranslation(x, y, z).setCcdEnabled(true));
    // A small clearance prevents detached parts from wedging against their former neighbors.
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(sx * 0.49, sy * 0.49, sz * 0.49)
        .setMass(mass).setFriction(material.friction).setRestitution(material.restitution),
      body,
    );
    if (!kinematic) {
      const direction = component.id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) % 2 ? 1 : -1;
      if (component.kind !== "roof") {
        body.setLinvel(sx < sz ? { x: 1.2 * direction, y: 0, z: 0 } : { x: 0, y: 0, z: 1.2 * direction }, true);
        body.setAngvel(sx < sz ? { x: 0, y: 0, z: -direction } : { x: direction, y: 0, z: 0 }, true);
      }
    }
    this.entries.set(component.id, { body, remaining: DEBRIS_LIFETIME });
    this.handles.set(collider.handle, component.id);
    return true;
  }

  idForCollider(handle: number): string | undefined {
    return this.handles.get(handle);
  }

  body(id: string): RAPIER.RigidBody | undefined {
    return this.entries.get(id)?.body;
  }

  snapshots(): DebrisSnapshot[] {
    return [...this.entries].map(([id, { body, remaining }]) => {
      const position = body.translation();
      const rotation = body.rotation();
      return {
        id, ...position,
        qx: rotation.x, qy: rotation.y, qz: rotation.z, qw: rotation.w,
        remaining,
      };
    });
  }

  follow(snapshot: DebrisSnapshot): void {
    const entry = this.entries.get(snapshot.id);
    if (!entry) throw new Error(`Unknown debris: ${snapshot.id}`);
    entry.remaining = snapshot.remaining;
    entry.body.setNextKinematicTranslation(snapshot);
    entry.body.setNextKinematicRotation({ x: snapshot.qx, y: snapshot.qy, z: snapshot.qz, w: snapshot.qw });
  }

  snap(snapshot: DebrisSnapshot): void {
    const entry = this.entries.get(snapshot.id);
    if (!entry) throw new Error(`Unknown debris: ${snapshot.id}`);
    const rotation = { x: snapshot.qx, y: snapshot.qy, z: snapshot.qz, w: snapshot.qw };
    entry.body.setTranslation(snapshot, true);
    entry.body.setRotation(rotation, true);
    entry.remaining = snapshot.remaining;
  }

  setLocal(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) throw new Error(`Unknown debris: ${id}`);
    entry.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  }

  step(delta: number): string[] {
    const removed: string[] = [];
    for (const [id, entry] of this.entries) {
      entry.remaining -= delta;
      if (entry.remaining <= 0) {
        this.remove(id);
        removed.push(id);
      }
    }
    return removed;
  }

  remove(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.handles.delete(entry.body.collider(0).handle);
    this.world.removeRigidBody(entry.body);
    this.entries.delete(id);
  }
}
