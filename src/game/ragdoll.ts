import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import {
  RAGDOLL_PARTS,
  type RagdollKind,
  type RagdollPartName,
  type RagdollShape,
  type RagdollWeaponSlot,
} from "../../shared/ragdolls.js";
import { RagdollPhysics, type RagdollStart } from "./ragdollPhysics.js";
import type { RagdollMovementInput, RagdollAnimationState } from "./ragdollAnimation.js";

type Vector = { x: number; y: number; z: number };
type Visual = {
  meshes: Map<RagdollPartName, THREE.Mesh>;
  weapon?: THREE.Group;
  materials: THREE.Material[];
  tinted: { material: THREE.MeshToonMaterial; base: THREE.Color }[];
  flash: number;
};
const FLASH_COLOR = new THREE.Color(0xf3e596);

function geometryFor(shape: RagdollShape): THREE.BufferGeometry {
  if (shape.kind === "box") return new THREE.BoxGeometry(shape.half[0] * 2, shape.half[1] * 2, shape.half[2] * 2);
  if (shape.kind === "capsule") return new THREE.CapsuleGeometry(shape.radius, shape.halfHeight * 2, 4, 8);
  return new THREE.SphereGeometry(shape.radius, 12, 8);
}

/** Presentation for client-simulated ragdolls: meshes follow the Rapier rig built by RagdollPhysics. */
export class RagdollSystem {
  readonly physics: RagdollPhysics;
  private readonly visuals = new Map<string, Visual>();

  constructor(
    world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly createHeldWeapon = (slot: RagdollWeaponSlot) => this.buildHeldWeapon(slot),
  ) {
    this.physics = new RagdollPhysics(world);
  }

  get size(): number {
    return this.physics.size;
  }

  has(id: string): boolean {
    return this.physics.has(id);
  }

  spawn(
    id: string,
    kind: RagdollKind,
    start: RagdollStart,
    weaponSlot: RagdollWeaponSlot = 0,
    bodyColor: THREE.ColorRepresentation = kind === "target" ? 0xcf7955 : 0x4aa3df,
  ): boolean {
    if (this.physics.has(id)) return true;
    for (const evicted of this.physics.spawn(id, start)) this.removeVisual(evicted);
    const skin = new THREE.MeshToonMaterial({ color: bodyColor });
    const head = new THREE.MeshToonMaterial({ color: kind === "target" ? 0xe4c695 : 0xf0c9a0 });
    const meshes = new Map<RagdollPartName, THREE.Mesh>();
    for (const part of RAGDOLL_PARTS) {
      const mesh = new THREE.Mesh(geometryFor(part.shape), part.name === "head" ? head : skin);
      this.scene.add(mesh);
      meshes.set(part.name, mesh);
    }
    const weapon = this.createHeldWeapon(weaponSlot);
    if (weaponSlot !== -1) meshes.get("hand-right")!.add(weapon);
    const materials: THREE.Material[] = [skin, head];
    weapon.traverse((child) => {
      if (child instanceof THREE.Mesh) materials.push(child.material as THREE.Material);
    });
    const tinted = [skin, head].map((material) => ({ material, base: material.color.clone() }));
    this.visuals.set(id, { meshes, weapon, materials, tinted, flash: 0 });
    this.sync(id);
    return true;
  }

  meshes(id: string): readonly THREE.Mesh[] {
    return [...(this.visuals.get(id)?.meshes.values() ?? [])];
  }

  setHeldWeapon(id: string, slot: RagdollWeaponSlot): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    if (visual.weapon) {
      visual.weapon.removeFromParent();
      visual.weapon.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          for (const material of materials) material.dispose();
        }
      });
    }
    visual.weapon = this.createHeldWeapon(slot);
    visual.weapon.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        visual.materials.push(...materials);
      }
    });
    if (slot !== -1) visual.meshes.get("hand-right")!.add(visual.weapon);
  }

  isPowered(id: string): boolean {
    return this.physics.isPowered(id);
  }

  setRootPose(id: string, position: Vector, yaw: number): void {
    this.physics.setRootPose(id, position, yaw);
  }

  setMovement(id: string, input: RagdollMovementInput, delta: number): void {
    this.physics.setMovement(id, input, delta);
  }

  movementState(id: string): RagdollAnimationState | undefined {
    return this.physics.movementState(id);
  }

  /** Physical hit reaction plus a short colour flash. */
  hitAt(id: string, point: Vector, impulse: Vector): void {
    if (!this.physics.hitAt(id, point, impulse)) return;
    this.flash(id);
  }

  flash(id: string, seconds = 0.12): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    visual.flash = seconds;
    for (const { material } of visual.tinted) material.color.copy(FLASH_COLOR);
  }

  kill(id: string, impulse?: Vector): void {
    this.physics.kill(id, impulse);
  }

  revive(id: string, position: Vector, yaw: number): void {
    this.physics.revive(id, position, yaw);
    this.sync(id);
  }

  applyBlast(origin: Vector, radius: number, maxSpeedChange: number): void {
    this.physics.applyBlast(origin, radius, maxSpeedChange);
  }

  update(delta: number): string[] {
    const removed = this.physics.step(delta);
    for (const id of removed) this.removeVisual(id);
    for (const [id, visual] of this.visuals) {
      this.sync(id);
      if (visual.flash <= 0) continue;
      visual.flash -= delta;
      if (visual.flash <= 0) for (const { material, base } of visual.tinted) material.color.copy(base);
    }
    return removed;
  }

  remove(id: string): void {
    this.physics.remove(id);
    this.removeVisual(id);
  }

  private sync(id: string): void {
    const parts = this.physics.parts(id);
    const visual = this.visuals.get(id);
    if (!parts || !visual) return;
    for (const part of parts) {
      const mesh = visual.meshes.get(part.name)!;
      const position = part.body.translation();
      const rotation = part.body.rotation();
      mesh.position.set(position.x, position.y, position.z);
      mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    }
  }

  private removeVisual(id: string): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    for (const mesh of visual.meshes.values()) {
      mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) child.geometry.dispose();
      });
      this.scene.remove(mesh);
    }
    for (const material of visual.materials) material.dispose();
    this.visuals.delete(id);
  }

  private buildHeldWeapon(slot: RagdollWeaponSlot): THREE.Group {
    if (slot === -1) return new THREE.Group();
    const weapon = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x28332f });
    const accent = new THREE.MeshStandardMaterial({
      color: slot === 2 ? 0xe7a16d : slot === 1 ? 0x927057 : 0x75876d,
    });
    const bodySize: [number, number, number] =
      slot === 0 ? [0.12, 0.1, 0.5] :
      slot === 1 ? [0.11, 0.09, 0.34] :
      [0.14, 0.12, 0.48];
    const body = new THREE.Mesh(new THREE.BoxGeometry(...bodySize), dark);
    body.position.z = slot === 2 ? -0.12 : -0.18;
    weapon.add(body);
    if (slot === 2) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 10), accent);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = -0.42;
      weapon.add(barrel);
    } else {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.1), accent);
      grip.position.set(0, -0.1, -bodySize[2] * 0.35);
      weapon.add(grip);
    }
    weapon.scale.setScalar(0.9);
    weapon.position.set(0, -0.05, -0.04);
    return weapon;
  }
}
