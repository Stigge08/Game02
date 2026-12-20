import { SoldierBatches } from "./soldierBatches.js";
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
import { DEFAULT_SOLDIER_COLOR } from "../presentation/soldierPalette";
import { SoldierProtectionView } from "../presentation/soldierProtectionView";
import { SoldierTorsoMesh } from "./soldierBodyGeometry.js";
import type { SoldierClassId } from "../../shared/soldierClasses.js";

type Vector = { x: number; y: number; z: number };
type Visual = {
  kind: RagdollKind;
  meshes: Map<RagdollPartName, THREE.Mesh>;
  weapon?: THREE.Group;
  weaponSlot: RagdollWeaponSlot;
  supportGrip?: Vector;
  materials: THREE.Material[];
  tinted: Map<RagdollPartName, { material: THREE.MeshToonMaterial; base: THREE.Color }>;
  flash: number;
  struckPart?: RagdollPartName;
  previous: Map<RagdollPartName, { position: THREE.Vector3; rotation: THREE.Quaternion }>;
  protection: SoldierProtectionView;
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
  private readonly batches: SoldierBatches;
  private readonly weaponQuaternion = new THREE.Quaternion();

  constructor(
    world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly createHeldWeapon: (slot: RagdollWeaponSlot, id: string) => THREE.Group = (slot) => this.buildHeldWeapon(slot),
    private readonly protectionFor?: (id: string) => { classId: SoldierClassId; helmetEquipped: boolean } | undefined,
  ) {
    this.physics = new RagdollPhysics(world);
    this.batches = new SoldierBatches(scene);
  }

  get size(): number {
    return this.physics.size;
  }

  has(id: string): boolean {
    return this.physics.has(id);
  }

  kind(id: string): RagdollKind | undefined {
    return this.visuals.get(id) ? this.visuals.get(id)!.kind : undefined;
  }

  remaining(id: string): number | undefined {
    return this.physics.remaining(id);
  }

  isPersistent(id: string): boolean {
    return this.physics.isPersistent(id);
  }

  spawn(
    id: string,
    kind: RagdollKind,
    start: RagdollStart,
    weaponSlot: RagdollWeaponSlot = 0,
    bodyColor: THREE.ColorRepresentation = kind === "target" ? 0xcf7955 : DEFAULT_SOLDIER_COLOR,
  ): boolean {
    if (this.physics.has(id)) return true;
    for (const evicted of this.physics.spawn(id, start)) this.removeVisual(evicted);
    const meshes = new Map<RagdollPartName, THREE.Mesh>();
    const tinted: Visual["tinted"] = new Map();
    const materials: THREE.Material[] = [];
    for (const part of RAGDOLL_PARTS) {
      const color = part.name === "head" ? (kind === "target" ? 0xe4c695 : 0xf0c9a0) : bodyColor;
      const material = new THREE.MeshToonMaterial({ color });
      const geometry = geometryFor(part.shape);
      const mesh = part.name === "chest" || part.name === "pelvis"
        ? new SoldierTorsoMesh(part.name, geometry, material)
        : new THREE.Mesh(geometry, material);
      this.scene.add(mesh);
      meshes.set(part.name, mesh);
      materials.push(material);
      tinted.set(part.name, { material, base: material.color.clone() });
    }
    const weapon = this.createHeldWeapon(weaponSlot, id);
    if (weaponSlot !== -1) meshes.get("hand-right")!.add(weapon);
    weapon.traverse((child) => {
      if (child instanceof THREE.Mesh) materials.push(child.material as THREE.Material);
    });
    const previous = new Map<RagdollPartName, { position: THREE.Vector3; rotation: THREE.Quaternion }>();
    for (const part of this.physics.parts(id)!) {
      const p = part.body.translation(), q = part.body.rotation();
      previous.set(part.name, { position: new THREE.Vector3(p.x, p.y, p.z), rotation: new THREE.Quaternion(q.x, q.y, q.z, q.w) });
    }
    const supportGrip = weapon.getObjectByName("weapon_support_grip")?.position;
    const protection = new SoldierProtectionView(meshes.get("head")!, meshes.get("chest")!);
    this.visuals.set(id, { kind, meshes, weapon, weaponSlot, supportGrip, materials, tinted, flash: 0, previous, protection });
    this.refreshProtection(id);
    this.sync(id);
    return true;
  }

  setBodyColor(id: string, color: THREE.ColorRepresentation): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    for (const [part, { material, base }] of visual.tinted) {
      if (part === "head") continue;
      base.set(color);
      if (visual.flash <= 0) material.color.copy(base);
    }
  }

  meshes(id: string): readonly THREE.Mesh[] {
    return [...(this.visuals.get(id)?.meshes.values() ?? [])];
  }

  weaponMuzzle(id: string, slot: RagdollWeaponSlot): THREE.Vector3 | undefined {
    return this.weaponMuzzleSocket(id, slot)?.getWorldPosition(new THREE.Vector3());
  }

  weaponMuzzleSocket(id: string, slot: RagdollWeaponSlot): THREE.Object3D | undefined {
    const visual = this.visuals.get(id);
    if (visual?.weaponSlot !== slot) return undefined;
    return visual.weapon?.getObjectByName("socket_muzzle");
  }

  refreshProtection(id: string): void {
    const loadout = this.protectionFor?.(id);
    this.visuals.get(id)?.protection.set(loadout?.classId, loadout?.helmetEquipped ?? false);
  }

  setHeldWeapon(id: string, slot: RagdollWeaponSlot): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    if (visual.weapon) {
      const disposed = new Set<THREE.Material>();
      visual.weapon.removeFromParent();
      visual.weapon.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          for (const material of materials) {
            disposed.add(material);
            material.dispose();
          }
        }
      });
      visual.materials = visual.materials.filter(material => !disposed.has(material));
    }
    visual.weapon = this.createHeldWeapon(slot, id);
    visual.weaponSlot = slot;
    visual.supportGrip = visual.weapon.getObjectByName("weapon_support_grip")?.position;
    visual.weapon.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        visual.materials.push(...materials);
      }
    });
    if (slot !== -1) visual.meshes.get("hand-right")!.add(visual.weapon);
  }

  refreshHeldWeapons(slot: RagdollWeaponSlot, actorId?: string): void {
    for (const [id, visual] of this.visuals) {
      if (visual.weaponSlot !== slot || (actorId !== undefined && actorId !== id)) continue;
      const rotation = visual.weapon?.quaternion;
      this.setHeldWeapon(id, slot);
      if (rotation) visual.weapon?.quaternion.copy(rotation);
    }
  }

  isPowered(id: string): boolean {
    return this.physics.isPowered(id);
  }

  setRootPose(id: string, position: Vector, yaw: number): void {
    this.physics.setRootPose(id, position, yaw);
  }

  setMovement(id: string, input: RagdollMovementInput, delta: number): void {
    if (input.downed && this.physics.isPowered(id) && this.physics.movementState(id) !== "downed") {
      this.transferVisiblePose(id);
    }
    const supportGrip = this.visuals.get(id)?.supportGrip;
    this.physics.setMovement(id, supportGrip ? { ...input, supportGrip } : input, delta);
  }

  prepareStep(delta: number, viewer?: Vector): void {
    for (const [id, visual] of this.visuals) {
      for (const part of this.physics.parts(id) ?? []) {
        const p = part.body.translation(), q = part.body.rotation(), previous = visual.previous.get(part.name)!;
        previous.position.set(p.x, p.y, p.z);
        previous.rotation.set(q.x, q.y, q.z, q.w);
      }
    }
    this.physics.prepareStep(delta, viewer);
    for (const [id, visual] of this.visuals) {
      if (!this.physics.animationFrame(id)?.discontinuity) continue;
      for (const part of this.physics.parts(id) ?? []) {
        const p = part.body.translation(), q = part.body.rotation(), previous = visual.previous.get(part.name)!;
        previous.position.set(p.x, p.y, p.z);
        previous.rotation.set(q.x, q.y, q.z, q.w);
      }
    }
  }

  movementState(id: string): RagdollAnimationState | undefined {
    return this.physics.movementState(id);
  }

  pelvisPosition(id: string): THREE.Vector3 | undefined {
    return this.visuals.get(id)?.meshes.get("pelvis")?.position;
  }

  firearmImpact(id: string, origin: Vector, direction: Vector, point: Vector): void {
    const contact = this.physics.hitActorAlong(id, origin, direction, point);
    this.flash(id, 0.12, contact?.part, 0.25);
  }

  downedImpactAlong(origin: Vector, end: Vector, exclude: string, kind: "punch" | "firearm"): Vector | undefined {
    const contact = this.physics.hitDownedAlong(origin, end, exclude, kind);
    if (!contact) return;
    this.flash(contact.id, 0.12, contact.part, 0.25);
    return contact.point;
  }

  flash(id: string, seconds = 0.12, struckPart?: RagdollPartName, bodyStrength = 1): void {
    const visual = this.visuals.get(id);
    if (!visual || (!struckPart && visual.struckPart)) return;
    visual.flash = seconds;
    visual.struckPart = struckPart;
    for (const [part, { material, base }] of visual.tinted) {
      material.color.copy(base).lerp(FLASH_COLOR, part === struckPart ? 1 : bodyStrength);
    }
  }

  kill(id: string, impulse?: Vector): void {
    if (this.physics.isPowered(id)) this.transferVisiblePose(id);
    this.physics.kill(id, impulse);
  }

  private transferVisiblePose(id: string): void {
    const visual = this.visuals.get(id);
    if (visual && this.physics.isPowered(id)) {
      for (const part of this.physics.parts(id) ?? []) {
        const mesh = visual.meshes.get(part.name)!;
        part.body.setTranslation(mesh.position, true);
        part.body.setRotation(mesh.quaternion, true);
        visual.previous.get(part.name)!.position.copy(mesh.position);
        visual.previous.get(part.name)!.rotation.copy(mesh.quaternion);
      }
    }
  }

  revive(id: string, position: Vector, yaw: number): void {
    this.physics.revive(id, position, yaw);
    this.sync(id);
    const visual = this.visuals.get(id);
    if (visual) for (const [name, mesh] of visual.meshes) {
      visual.previous.get(name)!.position.copy(mesh.position);
      visual.previous.get(name)!.rotation.copy(mesh.quaternion);
    }
  }

  applyBlast(origin: Vector, radius: number, maxSpeedChange: number): void {
    this.physics.applyBlast(origin, radius, maxSpeedChange);
  }

  update(delta: number, alpha = 1): string[] {
    const removed = this.physics.step(delta);
    for (const id of removed) this.removeVisual(id);
    for (const [id, visual] of this.visuals) {
      this.sync(id, alpha);
      if (visual.flash <= 0) continue;
      visual.flash -= delta;
      if (visual.flash <= 0) {
        visual.struckPart = undefined;
        for (const { material, base } of visual.tinted.values()) material.color.copy(base);
      }
    }
    return removed;
  }

  remove(id: string): void {
    this.physics.remove(id);
    this.removeVisual(id);
  }

  batchSoldiers(localId: string): void {
    this.batches.begin();
    for (const [id, visual] of this.visuals) {
      if (id === localId || visual.kind !== "player") continue;
      for (const [name, mesh] of visual.meshes) {
        if (mesh.visible) this.batches.add(name, mesh, visual.tinted.get(name)!.material.color);
      }
      const weapon = visual.weapon;
      if (!weapon?.parent?.visible) continue;
      weapon.updateWorldMatrix(true, true);
      weapon.traverseVisible(child => {
        if (child instanceof THREE.Mesh && child.userData.batchSource) this.batches.add(child.userData.batchSource, child);
      });
    }
    this.batches.finish();
  }

  private sync(id: string, alpha = 1): void {
    const parts = this.physics.parts(id);
    const visual = this.visuals.get(id);
    if (!parts || !visual) return;
    for (const part of parts) {
      const mesh = visual.meshes.get(part.name)!;
      const position = part.body.translation();
      const rotation = part.body.rotation();
      mesh.position.set(position.x, position.y, position.z);
      mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      if (alpha < 1) {
        const previous = visual.previous.get(part.name)!;
        mesh.position.lerp(previous.position, 1 - alpha);
        mesh.quaternion.slerp(previous.rotation, 1 - alpha);
      }
    }
    const aim = this.physics.isPowered(id) ? this.physics.animationFrame(id)?.weaponRotation : undefined;
    if (visual.weapon && aim) {
      const hand = visual.meshes.get("hand-right")!;
      this.weaponQuaternion.set(aim.x, aim.y, aim.z, aim.w);
      visual.weapon.quaternion.copy(hand.quaternion).invert().multiply(this.weaponQuaternion);
    }
  }

  private removeVisual(id: string): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    visual.protection.dispose();
    for (const mesh of visual.meshes.values()) {
      if (mesh instanceof SoldierTorsoMesh) mesh.disposeRaycastProxy();
      mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) child.geometry.dispose();
      });
      this.scene.remove(mesh);
    }
    for (const material of visual.materials) material.dispose();
    this.visuals.delete(id);
    if (!this.visuals.size) { this.batches.begin(); this.batches.finish(); }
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
    const muzzle = new THREE.Object3D();
    muzzle.name = "socket_muzzle";
    muzzle.position.z = slot === 2 ? -0.63 : -0.18 - bodySize[2] / 2;
    weapon.add(muzzle);
    return weapon;
  }
}
