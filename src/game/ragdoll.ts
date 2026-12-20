import { CHARACTER_ANIMATION_TUNING } from "./characterAnimationTuning.js";
import { SoldierBatches } from "./soldierBatches.js";
import { FieldSoldierLibrary, FieldSoldierRuntime, type SoldierMotion } from "../presentation/fieldSoldierRuntime";
import * as THREE from "three";
import type RAPIER from "@dimforge/rapier3d-compat";
import {
  RAGDOLL_PARTS,
  type RagdollKind,
  type RagdollPartName,
  type RagdollShape,
  type RagdollWeaponSlot,
} from "../../shared/ragdolls.js";
import { RagdollPhysics, hitAnimatedParts, type RagdollStart } from "./ragdollPhysics.js";
import type { RagdollAnimationState } from "./ragdollAnimation.js";
import { DEFAULT_SOLDIER_COLOR } from "../presentation/soldierPalette";
import { SoldierProtectionView } from "../presentation/soldierProtectionView";
import { SoldierTorsoMesh } from "./soldierBodyGeometry.js";
import type { SoldierClassId } from "../../shared/soldierClasses.js";
import type { MapLadder } from "../../shared/mapLadders";

type Vector = { x: number; y: number; z: number };
type Visual = {
  presentationOnly?: boolean;
  elapsed: number;
  distance: number;
  soldier?: FieldSoldierRuntime;
  root: Vector;
  motion?: SoldierMotion;
  paused?: boolean;
  visible: boolean;
  helmet: boolean;
  classId?: SoldierClassId;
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

/** Living soldiers use skeletal animation. Physics owns falls and the procedural fallback. */
export class RagdollSystem {
  quality: "low"|"medium"|"high" = "medium";
  private library?: FieldSoldierLibrary;
  private readonly frustum = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(),1.6);
  private readonly proxyGeometry = new Map<RagdollPartName,THREE.BufferGeometry>();
  private culling = false;

  async loadSoldiers(load = FieldSoldierLibrary.load()): Promise<void> {
    this.library = await load;
  }

  fire(id: string): void {
    this.visuals.get(id)?.soldier?.fire();
  }

  setVisible(id: string, visible: boolean): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    visual.visible = visible;
    if (visual.soldier) visual.soldier.root.visible = visible;
    for (const mesh of visual.meshes.values()) mesh.visible = visible && !visual.soldier;
  }

  pauseMotion(id: string, paused: boolean): void {
    const visual = this.visuals.get(id);
    if (visual) visual.paused = paused;
    this.physics.setPosePaused(id, paused);
  }
  readonly physics: RagdollPhysics;
  private readonly visuals = new Map<string, Visual>();
  private readonly batches: SoldierBatches;
  private readonly weaponQuaternion = new THREE.Quaternion();

  constructor(
    world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly createHeldWeapon: (slot: RagdollWeaponSlot, id: string) => THREE.Group = (slot) => this.buildHeldWeapon(slot),
    private readonly protectionFor?: (id: string) => { classId: SoldierClassId; helmetEquipped: boolean } | undefined,
    private readonly laddersForMap?: () => readonly MapLadder[],
  ) {
    this.physics = new RagdollPhysics(world);
    this.batches = new SoldierBatches(scene);
  }

  get size(): number {
    return this.visuals.size;
  }

  ids() { return this.visuals.keys(); }

  *standingRoots(exclude: string) {
    for (const [id, visual] of this.visuals) {
      if (id !== exclude && visual.visible && this.isPowered(id)) yield visual.root;
    }
  }

  has(id: string): boolean {
    return this.visuals.has(id);
  }

  kind(id: string): RagdollKind | undefined {
    return this.visuals.get(id) ? this.visuals.get(id)!.kind : undefined;
  }

  remaining(id: string): number | undefined {
    return this.physics.remaining(id) ?? (this.has(id) ? Infinity : undefined);
  }

  isPersistent(id: string): boolean {
    return this.physics.isPersistent(id) || this.animated(id);
  }

  private animated(id:string) { return this.has(id) && !this.physics.has(id); }

  spawn(
    id: string,
    kind: RagdollKind,
    start: RagdollStart,
    weaponSlot: RagdollWeaponSlot = 0,
    bodyColor: THREE.ColorRepresentation = kind === "target" ? 0xcf7955 : DEFAULT_SOLDIER_COLOR,
  ): boolean {
    if (this.has(id)) return true;
    const lightweight = this.library && start.powered;
    if (!lightweight) for (const evicted of this.physics.spawn(id, start)) this.removeVisual(evicted);
    const meshes = new Map<RagdollPartName, THREE.Mesh>();
    const tinted: Visual["tinted"] = new Map();
    const materials: THREE.Material[] = [];
    for (const part of RAGDOLL_PARTS) {
      const color = part.name === "head" ? (kind === "target" ? 0xe4c695 : 0xf0c9a0) : bodyColor;
      const material = new THREE.MeshToonMaterial({ color });
      const geometry = (lightweight && this.proxyGeometry.get(part.name)) || geometryFor(part.shape);
      if (lightweight) this.proxyGeometry.set(part.name,geometry);
      const mesh = !lightweight && (part.name === "chest" || part.name === "pelvis")
        ? new SoldierTorsoMesh(part.name, geometry, material)
        : new THREE.Mesh(geometry, material);
      if (!lightweight) this.scene.add(mesh);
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
    for (const part of this.physics.parts(id) ?? []) {
      const p = part.body.translation(), q = part.body.rotation();
      previous.set(part.name, { position: new THREE.Vector3(p.x, p.y, p.z), rotation: new THREE.Quaternion(q.x, q.y, q.z, q.w) });
    }
    const supportGrip = weapon.getObjectByName("weapon_support_grip")?.position;
    const protection = new SoldierProtectionView(meshes.get("head")!, meshes.get("chest")!);
    this.visuals.set(id, { kind, meshes, weapon, weaponSlot, supportGrip, materials, tinted, flash: 0, previous, protection,
      root: { ...start.position }, presentationOnly:start.presentationOnly, visible: true, helmet: true, elapsed:0, distance:0,
      motion: { yaw:start.yaw ?? 0, grounded:true, velocity:start.velocity ?? {x:0,y:0,z:0} } });
    this.refreshProtection(id);
    this.sync(id);
    if (lightweight) this.updateSoldier(id,this.visuals.get(id)!,0);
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
    const visual = this.visuals.get(id);
    if (!visual) return [];
    return [...visual.meshes.values()];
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
    const visual = this.visuals.get(id);
    if (visual) {
      visual.helmet = loadout?.helmetEquipped ?? true;
      visual.classId = loadout?.classId;
    }
    if (!this.library) visual?.protection.set(loadout?.classId, loadout?.helmetEquipped ?? false);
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
    return this.animated(id) || this.physics.isPowered(id);
  }

  setRootPose(id: string, position: Vector, yaw: number): void {
    const visual = this.visuals.get(id);
    if (visual) Object.assign(visual.root, position);
    this.physics.setRootPose(id, position, yaw);
  }

  setMovement(id: string, input: SoldierMotion, delta: number): void {
    const visual = this.visuals.get(id);
    if (visual) visual.motion = input;
    if (input.downed && this.isPowered(id) && this.physics.movementState(id) !== "downed") {
      this.transferVisiblePose(id);
    }
    if (this.animated(id)) return;
    const supportGrip = visual?.supportGrip;
    this.physics.setMovement(id, supportGrip ? { ...input, supportGrip } : input, delta);
  }

  prepareStep(delta: number, viewer?: Vector, camera?:THREE.Camera): void {
    this.culling = !!camera;
    if (camera) {
      camera.updateWorldMatrix(true,false);
      this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for (const [id, visual] of this.visuals) {
      if (viewer) {
        const p = this.animated(id) ? visual.root : visual.meshes.get("pelvis")!.position;
        visual.distance = Math.hypot(p.x-viewer.x,p.y-viewer.y,p.z-viewer.z);
      }
      const parts = this.physics.parts(id);
      if (!parts) continue;
      for (const part of parts) {
        const p = part.body.translation(), q = part.body.rotation(), previous = visual.previous.get(part.name)!;
        previous.position.set(p.x, p.y, p.z);
        previous.rotation.set(q.x, q.y, q.z, q.w);
      }
    }
    if (!this.physics.size) return;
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
    if (this.animated(id)) return this.visuals.get(id)?.soldier?.movementState();
    return this.physics.movementState(id);
  }

  pelvisPosition(id: string): THREE.Vector3 | undefined {
    const visual = this.visuals.get(id);
    return visual?.meshes.get("pelvis")?.position;
  }

  hitActorAlong(id:string, origin:Vector, direction:Vector, point:Vector, reach?:number) {
    const visual = this.visuals.get(id);
    if (!visual || !this.animated(id)) return this.physics.hitActorAlong(id,origin,direction,point,reach);
    const hit = hitAnimatedParts(visual.meshes,origin,direction,point,reach);
    if (hit) visual.soldier!.react(hit.part,direction,reach===undefined ? 1 : 1.5);
    return hit;
  }

  firearmImpact(id: string, origin: Vector, direction: Vector, point: Vector): void {
    const contact = this.hitActorAlong(id, origin, direction, point);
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
    if (this.isPowered(id)) this.transferVisiblePose(id);
    this.physics.kill(id, impulse);
  }

  private transferVisiblePose(id: string): void {
    const visual = this.visuals.get(id);
    if (visual && this.animated(id)) {
      this.physics.spawn(id,{powered:true,position:visual.root,yaw:visual.motion?.yaw,
        velocity:visual.motion?.velocity,presentationOnly:visual.presentationOnly});
      for (const part of this.physics.parts(id)!) {
        visual.previous.set(part.name,{position:new THREE.Vector3(),rotation:new THREE.Quaternion()});
      }
    }
    if (visual && this.physics.isPowered(id)) {
      visual.soldier?.capture(visual.meshes);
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
    this.setRootPose(id, position, yaw);
    this.physics.revive(id, position, yaw);
    this.sync(id);
    const visual = this.visuals.get(id);
    if (visual) visual.motion = { yaw, velocity:{x:0,y:0,z:0}, grounded:true };
    if (visual) for (const [name, previous] of visual.previous) {
      const mesh = visual.meshes.get(name)!;
      previous.position.copy(mesh.position);
      previous.rotation.copy(mesh.quaternion);
    }
  }

  applyBlast(origin: Vector, radius: number, maxSpeedChange: number): void {
    this.physics.applyBlast(origin, radius, maxSpeedChange);
    for (const [id,visual] of this.visuals) {
      if (!this.animated(id) || visual.presentationOnly) continue;
      const direction = new THREE.Vector3().copy(visual.root).sub(origin);
      direction.y+=1;
      const intensity = maxSpeedChange*(1-direction.length()/radius);
      if (intensity>0) visual.soldier?.react("chest",direction.normalize(),Math.min(2,intensity*.4),true);
    }
  }

  update(delta: number, alpha = 1): string[] {
    const removed = this.physics.step(delta);
    for (const id of removed) this.removeVisual(id);
    for (const [id, visual] of this.visuals) {
      this.sync(id, alpha);
      this.updateSoldier(id, visual, delta);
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
      if (id === localId || visual.kind !== "player" || !visual.visible) continue;
      if (!visual.soldier) for (const [name, mesh] of visual.meshes) {
        if (mesh.visible) this.batches.add(name, mesh, visual.tinted.get(name)!.material.color);
      }
      const weapon = visual.weapon;
      if (!weapon?.visible || !weapon.parent?.visible) continue;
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
      if (!mesh.parent) mesh.updateMatrixWorld();
    }
    const aim = this.physics.isPowered(id) ? this.physics.animationFrame(id)?.weaponRotation : undefined;
    if (!visual.soldier && visual.weapon && aim) {
      const hand = visual.meshes.get("hand-right")!;
      this.weaponQuaternion.set(aim.x, aim.y, aim.z, aim.w);
      visual.weapon.quaternion.copy(hand.quaternion).invert().multiply(this.weaponQuaternion);
    }
  }

  private updateSoldier(id: string, visual: Visual, delta: number): void {
    const { motion, weapon, weaponSlot } = visual;
    if (!this.library) return;
    const dynamic = !this.isPowered(id) || motion?.downed;
    const fresh = !visual.soldier;
    if (!visual.soldier) {
      visual.soldier = new FieldSoldierRuntime(this.library);
      visual.protection.dispose();
      this.scene.add(visual.soldier.root);
      this.setVisible(id,visual.visible);
    }
    const distance = visual.distance * (this.quality==="low" ? 1.65 : this.quality==="high" ? .65 : 1);
    const level = distance>52 ? 2 : distance>20 ? 1 : 0;
    visual.soldier.detail(level,visual.classId);
    visual.elapsed += delta;
    if (dynamic) {
      if (fresh && weapon && weaponSlot!==-1) {
        visual.soldier.follow(visual.meshes,weapon);
        visual.soldier.grip.position.set(0,0,0);
        visual.soldier.grip.quaternion.identity();
        visual.soldier.grip.attach(weapon);
        return;
      }
      visual.soldier.follow(visual.meshes,weapon);
      visual.elapsed = 0;
      return;
    }
    const intent = motion ?? { yaw:0,grounded:true,velocity:{x:0,y:0,z:0} };
    if (this.physics.has(id)) {
      this.physics.remove(id);
      visual.previous.clear();
    }
    const changed = weaponSlot!==-1 && weapon?.parent!==visual.soldier.grip;
    this.bounds.center.copy(visual.root);
    const teleported = visual.soldier.root.position.distanceToSquared(this.bounds.center) >
      CHARACTER_ANIMATION_TUNING.teleportDistance ** 2;
    this.bounds.center.y += .9;
    const hidden = !visual.visible || (this.culling && !this.frustum.intersectsSphere(this.bounds));
    const interval = hidden ? .2 : level===2 ? 1/15 : level===1 ? 1/30 : 0;
    if (!fresh && !changed && !visual.soldier.inTransition && !intent.discontinuity &&
        !teleported && (visual.paused || visual.elapsed+1e-8 < interval)) {
      const root = visual.soldier.root.position;
      const dx=visual.root.x-root.x, dy=visual.root.y-root.y, dz=visual.root.z-root.z;
      if (dx || dy || dz) for (const mesh of visual.meshes.values()) {
        mesh.position.x+=dx;
        mesh.position.y+=dy;
        mesh.position.z+=dz;
        mesh.updateMatrixWorld();
      }
      root.copy(visual.root);
      return;
    }
    if (weapon && weaponSlot !== -1 && weapon.parent !== visual.soldier.grip) {
      weapon.quaternion.identity();
      weapon.traverse(node => {
        if (node instanceof THREE.Mesh && node.userData.batchSource) node.material.visible = true;
      });
    }
    visual.soldier.update(visual.paused ? 0 : visual.elapsed,visual.root,intent,weaponSlot,weapon,
      visual.tinted.get("chest")!.material.color,visual.helmet,this.physics.supportQueries.probe,
      intent.climbing ? this.laddersForMap?.() : undefined,this.physics.supportQueries.resolve);
    visual.soldier.updateProxies(visual.meshes);
    visual.elapsed = 0;
  }

  private removeVisual(id: string): void {
    const visual = this.visuals.get(id);
    if (!visual) return;
    if (visual.soldier) {
      if (visual.weapon) visual.meshes.get("hand-right")!.add(visual.weapon);
      visual.soldier.dispose();
    }
    visual.protection.dispose();
    for (const [name,mesh] of visual.meshes) {
      if (mesh instanceof SoldierTorsoMesh) mesh.disposeRaycastProxy();
      mesh.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry!==this.proxyGeometry.get(name)) child.geometry.dispose();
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
