import * as THREE from "three";
import { FRACTURE_FADE_SECONDS, type FractureRegion, type Brick } from "../../../../shared/fracture.js";
import type { FracturePiece, PieceShape } from "../../../game/fractureDebris.js";

const DAMAGE_COLOR = new THREE.Color(0x282421);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

function jitter(index: number): number {
  const value = Math.sin(index * 12.9898) * 43758.5453;
  return 0.93 + (value - Math.floor(value)) * 0.1;
}

/** Opaque bricks and transparent panes have separate instance batches driven by the same brick state. */
export class BrickRenderer {
  readonly mesh: THREE.InstancedMesh;
  readonly paneMesh?: THREE.InstancedMesh;
  private readonly regionByBrick = new Map<number, FractureRegion>();
  private readonly damaged = new Set<number>();
  private readonly dense: number[] = [];
  private readonly slots: { mesh: THREE.InstancedMesh; instance: number }[];
  private readonly baseColors: THREE.Color[];
  private readonly matrices: THREE.Matrix4[];
  private readonly color = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    private readonly bricks: readonly Brick[],
    colorFor: (materialId: string) => THREE.ColorRepresentation,
    material: THREE.Material,
    glassMaterial: THREE.Material,
    regions?: readonly FractureRegion[],
  ) {
    const paneCount = bricks.filter(({ kind }) => kind === "pane").length;
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.InstancedMesh(geometry, material, bricks.length - paneCount);
    this.mesh.name = "structure-bricks";
    if (paneCount) {
      this.paneMesh = new THREE.InstancedMesh(geometry, glassMaterial, paneCount);
      this.paneMesh.name = "window-panes";
      this.paneMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(this.paneMesh);
    }
    let opaque = 0, pane = 0;
    this.slots = bricks.map(({ kind }) => kind === "pane" && this.paneMesh
      ? { mesh: this.paneMesh, instance: pane++ }
      : { mesh: this.mesh, instance: opaque++ });
    this.baseColors = bricks.map((brick) => new THREE.Color(colorFor(brick.materialId)).multiplyScalar(jitter(brick.index)));
    this.matrices = bricks.map((brick) => {
      const halfRoll = (brick.roll ?? 0) / 2, halfYaw = (brick.yaw ?? 0) / 2;
      const rotation = new THREE.Quaternion(
        Math.sin(halfYaw) * Math.sin(halfRoll),
        Math.sin(halfYaw) * Math.cos(halfRoll),
        Math.cos(halfYaw) * Math.sin(halfRoll),
        Math.cos(halfYaw) * Math.cos(halfRoll),
      );
      return new THREE.Matrix4().compose(
        new THREE.Vector3(...brick.position), rotation, new THREE.Vector3(...brick.size),
      );
    });
    bricks.forEach((_, index) => {
      const { mesh, instance } = this.slots[index];
      mesh.setMatrixAt(instance, this.matrices[index]);
      mesh.setColorAt(instance, this.baseColors[index]);
    });
    if (regions) {
      // Compact opaque slots in place. Glass retains its own transparent batch.
      this.mesh.count = 0;
      for (const region of regions) {
        if (region.shape.kind === "pane") continue;
        for (const id of region.members) this.regionByBrick.set(id, region);
        this.drawRegion(region);
      }
    }
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }

  private append(id: number) {
    const slot = this.mesh.count++;
    this.dense[slot] = id;
    this.slots[id].instance = slot;
    this.mesh.setMatrixAt(slot, this.matrices[id]);
    this.mesh.setColorAt(slot, this.baseColors[id]);
  }

  private drawRegion({ members, shape }: FractureRegion) {
    const id = members[0];
    this.append(id);
    const matrix = this.matrices[id].clone().setPosition(...shape.position);
    matrix.scale(new THREE.Vector3(...shape.size).divide(new THREE.Vector3(...this.bricks[id].size)));
    this.mesh.setMatrixAt(this.slots[id].instance, matrix);
  }

  private release(id: number) {
    const slot = this.slots[id].instance;
    const tail = this.dense.pop()!;
    this.mesh.count--;
    if (tail === id) return;
    this.dense[slot] = tail;
    this.slots[tail].instance = slot;
    const matrix = new THREE.Matrix4();
    this.mesh.getMatrixAt(this.mesh.count, matrix);
    this.mesh.setMatrixAt(slot, matrix);
    this.mesh.getColorAt(this.mesh.count, this.color);
    this.mesh.setColorAt(slot, this.color);
  }

  /** Applies one encoded brick value (integrity > 0 is visible, darkened by damage). */
  setBrick(index: number, value: number): void {
    const brick = this.bricks[index];
    if (!brick) throw new RangeError(`Unknown brick: ${index}`);
    const region = this.regionByBrick.get(index);
    if (region) {
      const detailed = region.members.some(id => this.damaged.has(id));
      if (value === brick.maxIntegrity) this.damaged.delete(index);
      else this.damaged.add(index);
      const split = region.members.some(id => this.damaged.has(id));
      if (!split && !detailed) return;
      if (split !== detailed) {
        if (split) {
          this.release(region.members[0]);
          for (const id of region.members) this.append(id);
        } else {
          for (const id of region.members) this.release(id);
          this.drawRegion(region);
        }
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        // All detailed cells remain inside the original tile envelope.
        if (!split) return;
      }
    }
    const { mesh, instance } = this.slots[index];
    mesh.setMatrixAt(instance, value > 0 ? this.matrices[index] : HIDDEN);
    const damage = value > 0 ? 1 - value / brick.maxIntegrity : 0;
    this.color.copy(this.baseColors[index]).lerp(DAMAGE_COLOR, damage * 0.7);
    mesh.setColorAt(instance, this.color);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  setBrickPosition(index: number, position: readonly [number, number, number], visible = true): void {
    const brick = this.bricks[index];
    if (!brick) throw new RangeError(`Unknown brick: ${index}`);
    const matrix = this.matrices[index];
    matrix.setPosition(...position);
    const { mesh, instance } = this.slots[index];
    mesh.setMatrixAt(instance, visible ? matrix : HIDDEN);
    mesh.instanceMatrix.needsUpdate = true;
  }

  isVisible(index: number): boolean {
    if (this.regionByBrick.has(index) && !this.damaged.has(index)) return true;
    const { mesh, instance } = this.slots[index];
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(instance, matrix);
    return matrix.determinant() !== 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.paneMesh?.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.paneMesh?.dispose();
  }
}

/** Draws fracture pieces with one instanced mesh per shape. */
export class FracturePieceRenderer {
  private readonly meshes: Record<PieceShape["kind"], THREE.InstancedMesh>;
  private readonly colors = new Map<string, THREE.Color>();
  private readonly body = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly partRotation = new THREE.Quaternion();

  constructor(
    scene: THREE.Scene,
    private readonly colorFor: (materialId: string) => THREE.ColorRepresentation,
    material: THREE.Material,
    glassMaterial: THREE.Material,
    cuboidCapacity: number,
    primitiveCapacity: number,
  ) {
    const create = (geometry: THREE.BufferGeometry, capacity: number, name: string, finish = material) => {
      const mesh = new THREE.InstancedMesh(geometry, finish, capacity);
      mesh.name = name;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color());
      scene.add(mesh);
      return mesh;
    };
    this.meshes = {
      cuboid: create(new THREE.BoxGeometry(1, 1, 1), cuboidCapacity, "fracture-cuboids"),
      shard: create(new THREE.CylinderGeometry(0.5, 0.5, 1, 3).rotateX(Math.PI / 2), primitiveCapacity, "fracture-glass", glassMaterial),
      ball: create(new THREE.SphereGeometry(1, 8, 6), primitiveCapacity, "fracture-balls"),
      cylinder: create(new THREE.CylinderGeometry(1, 1, 2, 8), primitiveCapacity, "fracture-cylinders"),
      cone: create(new THREE.ConeGeometry(1, 2, 8), primitiveCapacity, "fracture-cones"),
    };
  }

  update(pieces: Iterable<FracturePiece>): void {
    const counts: Record<PieceShape["kind"], number> = { cuboid: 0, shard: 0, ball: 0, cylinder: 0, cone: 0 };
    for (const piece of pieces) {
      const translation = piece.body.translation();
      const rotation = piece.body.rotation();
      const fade = Math.min(1, Math.max(0, piece.remaining / FRACTURE_FADE_SECONDS));
      this.body.compose(
        this.position.set(translation.x, translation.y, translation.z),
        this.rotation.set(rotation.x, rotation.y, rotation.z, rotation.w),
        this.scale.setScalar(fade),
      );
      for (const part of piece.parts) {
        const mesh = this.meshes[part.shape.kind];
        const index = counts[part.shape.kind];
        if (index >= mesh.instanceMatrix.count) continue;
        counts[part.shape.kind] += 1;
        const shape = part.shape;
        if ("half" in shape) this.scale.set(shape.half[0] * 2, shape.half[1] * 2, shape.half[2] * 2);
        else if (shape.kind === "ball") this.scale.setScalar(shape.radius);
        else this.scale.set(shape.radius, shape.halfHeight, shape.radius);
        const halfRoll = (part.roll ?? 0) / 2, halfYaw = (part.yaw ?? 0) / 2;
        this.partRotation.set(
          Math.sin(halfYaw) * Math.sin(halfRoll),
          Math.sin(halfYaw) * Math.cos(halfRoll),
          Math.cos(halfYaw) * Math.sin(halfRoll),
          Math.cos(halfYaw) * Math.cos(halfRoll),
        );
        this.local.compose(this.position.set(...part.offset), this.partRotation, this.scale);
        mesh.setMatrixAt(index, this.local.premultiply(this.body));
        mesh.setColorAt(index, this.colorOf(part.materialId));
      }
    }
    for (const kind of Object.keys(this.meshes) as PieceShape["kind"][]) {
      const mesh = this.meshes[kind];
      mesh.count = counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  get drawnCount(): number {
    return Object.values(this.meshes).reduce((sum, mesh) => sum + mesh.count, 0);
  }

  get sceneObjects(): readonly THREE.InstancedMesh[] {
    return Object.values(this.meshes);
  }

  dispose(): void {
    for (const mesh of Object.values(this.meshes)) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }

  private colorOf(materialId: string): THREE.Color {
    let color = this.colors.get(materialId);
    if (!color) {
      color = new THREE.Color(this.colorFor(materialId)).multiplyScalar(0.92);
      this.colors.set(materialId, color);
    }
    return color;
  }
}

/** One culling volume per occupied cell, keeping every fracture region indivisible.
 * The network and inspection systems continue to address global brick IDs. */
export class SpatialBrickRenderer {
  private readonly cells: BrickRenderer[] = [];
  private readonly routing: { cell: BrickRenderer; local: number }[] = [];

  constructor(scene: THREE.Scene, bricks: readonly Brick[], colorFor: (id: string) => THREE.ColorRepresentation,
    material: THREE.Material, glass: THREE.Material, regions: readonly FractureRegion[]) {
    const groups = new Map<string, FractureRegion[]>();
    const cellSize = 40;
    for (const region of regions) {
      const [x, , z] = region.shape.position;
      const key = Math.round(x / cellSize) + "," + Math.round(z / cellSize);
      const group = groups.get(key) ?? [];
      group.push(region);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      const local: Brick[] = [];
      const tiles = group.map(({ members, shape }) => ({
        shape,
        members: members.map(id => {
          const index = local.length;
          local.push(bricks[id]);
          return index;
        }),
      }));
      const cell = new BrickRenderer(scene, local, colorFor, material, glass, tiles);
      this.cells.push(cell);
      let index = 0;
      for (const region of group) for (const id of region.members) this.routing[id] = { cell, local: index++ };
      // Use the entire pristine envelope, including for a mid-match join.
      cell.mesh.computeBoundingSphere();
      cell.paneMesh?.computeBoundingSphere();
    }
  }

  setBrick(index: number, value: number) {
    const { cell, local } = this.routing[index];
    cell.setBrick(local, value);
  }

  dispose() {
    for (const cell of this.cells) cell.dispose();
    this.routing.length = this.cells.length = 0;
  }
}
