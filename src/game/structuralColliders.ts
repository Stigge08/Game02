import { rayBoxDistance } from "../../shared/rayBox.js";
import { brickQuaternion, type Brick } from "../../shared/fracture.js";
import type { RuntimeMapWorld } from "../../shared/runtimeMapWorld.js";
import type { PhysicsSandbox } from "./physicsSandbox.js";

type Vector = { x: number; y: number; z: number };
type Collider = ReturnType<PhysicsSandbox["addStaticBoxCollider"]>;
type Region = { members: number[]; shape: Brick; active: Collider[] };

/** A component is a rectangular lattice. Never join separate placements or cross a window. */
export class StructuralColliders {
  private readonly regions = new Set<Region>();
  private readonly byBrick: Region[] = [];
  private readonly handles = new Map<number, readonly number[]>();
  private readonly colliders: (Collider | undefined)[] = [];
  private readonly dirty = new Set<Region>();

  constructor(private readonly sandbox: PhysicsSandbox, private readonly world: RuntimeMapWorld,
    private readonly seam = 0) {
    for (const { members, shape } of world.regions) {
      const region: Region = { members, shape, active: [] };
      for (const id of members) this.byBrick[id] = region;
      this.regions.add(region);
      this.dirty.add(region);
    }
    this.flush();
  }

  changed(index: number) {
    if (this.world.integrity.isIntact(index) !== !!this.colliders[index]) this.dirty.add(this.byBrick[index]);
  }

  flush() {
    for (const region of this.dirty) {
      for (const c of region.active) {
        this.handles.delete(c.handle);
        this.sandbox.removeStaticBoxCollider(c);
      }
      region.active.length = 0;
      const add = (brick: Brick, ids: number[]) => {
        const [x, y, z] = brick.position, [w, h, d] = brick.size;
        const c = this.sandbox.addStaticBoxCollider({ x, y, z }, { x: w + this.seam, y: h + this.seam, z: d + this.seam });
        const q = brickQuaternion(brick);
        c.setRotation({ x: q.qx, y: q.qy, z: q.qz, w: q.qw });
        region.active.push(c);
        this.handles.set(c.handle, ids);
        for (const id of ids) this.colliders[id] = c;
      };
      if (region.members.every(id => this.world.integrity.isIntact(id))) add(region.shape, region.members);
      else for (const id of region.members) {
        this.colliders[id] = undefined;
        if (this.world.integrity.isIntact(id)) add(this.world.bricks[id], [id]);
      }
    }
    this.dirty.clear();
  }

  hitBrick(handle: number, origin: Vector, direction: Vector) {
    let best: number | undefined, nearest = Infinity;
    for (const id of this.handles.get(handle) ?? []) {
      const d = rayBoxDistance(origin, direction, this.world.brickColliders[id]);
      if (d !== undefined && d < nearest) { best = id; nearest = d; }
    }
    return best;
  }

  members(handle: number) { return this.handles.get(handle); }
  collider(index: number) { return this.colliders[index]; }
  dispose() {
    for (const region of this.regions) for (const c of region.active) this.sandbox.removeStaticBoxCollider(c);
    this.regions.clear();
    this.handles.clear();
    this.dirty.clear();
    this.byBrick.length = this.colliders.length = 0;
  }
}
