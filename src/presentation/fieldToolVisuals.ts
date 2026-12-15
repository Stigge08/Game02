import * as THREE from "three";
import { FIELD_TOOLS, type FieldToolView } from "../../shared/fieldTools";
import { ARTILLERY } from "../../shared/artillery";
import { createArtilleryModel, disposeArtilleryModel } from "./artilleryModel";

export class FieldToolVisuals {
  private readonly mine = new THREE.CylinderGeometry(FIELD_TOOLS.mine.footprint / 2, FIELD_TOOLS.mine.footprint / 2, FIELD_TOOLS.mine.height, 12);
  private readonly ringGeometry = new THREE.RingGeometry(ARTILLERY.ring.radius, ARTILLERY.ring.radius + ARTILLERY.ring.width, 48);
  private readonly inactive = new THREE.MeshBasicMaterial({ color: 0x625950 });
  private readonly ready = new THREE.MeshBasicMaterial({ color: 0xe49b45 });
  private readonly warningMaterial = new THREE.MeshBasicMaterial({ color: 0xff6239, side: THREE.DoubleSide });
  private readonly valid = new THREE.MeshBasicMaterial({ color: 0x67e7a3, opacity: 0.45, transparent: true, depthWrite: false });
  private readonly invalid = new THREE.MeshBasicMaterial({ color: 0xf26259, opacity: 0.45, transparent: true, depthWrite: false });
  private readonly preview = new THREE.Mesh(this.mine, this.valid);
  private readonly artilleryPreview = createArtilleryModel(true);
  private readonly aimRing = new THREE.Mesh(this.ringGeometry, new THREE.MeshBasicMaterial({ color: 0x67e7a3, side: THREE.DoubleSide, depthTest: true }));
  private readonly shellGeometry = new THREE.IcosahedronGeometry(ARTILLERY.radius, 1);
  private readonly shellMaterial = new THREE.MeshStandardMaterial({ color: 0xb2cb54, metalness: 0.2, roughness: 0.55 });
  private readonly shells = new Map<string, THREE.Mesh>();
  private readonly objects = new Map<string, { kind: string; body: THREE.Object3D; gun?: ReturnType<typeof createArtilleryModel>;
    warning: THREE.Mesh; rounds: number; kick: number; baseYaw: number; moving: boolean; position: THREE.Vector3 }>();

  constructor(private readonly scene: THREE.Scene) {
    this.preview.visible = this.artilleryPreview.root.visible = this.aimRing.visible = false;
    this.aimRing.rotation.x = -Math.PI / 2;
    scene.add(this.preview, this.artilleryPreview.root, this.aimRing);
  }

  showAim(point?: { x: number; y: number; z: number }): void {
    this.aimRing.visible = !!point;
    if (point) this.aimRing.position.set(point.x, point.y + 0.025, point.z);
  }
  syncShells(snapshots: readonly { id: string; x: number; y: number; z: number }[]): void {
    const live = new Set(snapshots.map(({ id }) => id));
    for (const snapshot of snapshots) {
      let mesh = this.shells.get(snapshot.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.shellGeometry, this.shellMaterial);
        this.shells.set(snapshot.id, mesh); this.scene.add(mesh);
      }
      mesh.position.set(snapshot.x, snapshot.y, snapshot.z);
    }
    for (const [id, mesh] of this.shells) if (!live.has(id)) { this.scene.remove(mesh); this.shells.delete(id); }
  }

  aim(owner: string, yaw: number, pitch: number): void {
    const object = this.objects.get(owner);
    if (object?.gun) {
      object.gun.traverse.rotation.y = object.baseYaw - yaw;
      object.gun.elevation.rotation.x = pitch;
      object.gun.authored.step(0);
    }
  }

  showPreview(value?: { kind: FieldToolView["kind"]; point: FieldToolView["warning"]; valid: boolean; yaw?: number; heldOwner?: string }): void {
    this.preview.visible = !!value?.point && value.kind === "mine";
    this.artilleryPreview.root.visible = !!value?.point && value.kind === "artillery";
    for (const [owner, object] of this.objects) object.body.visible = !(object.moving && value?.point && value.heldOwner === owner);
    if (!value?.point) return;
    if (value.kind === "mine") {
      this.preview.material = value.valid ? this.valid : this.invalid;
      this.preview.position.set(value.point.x, value.point.y + FIELD_TOOLS.mine.height / 2, value.point.z);
    } else {
      this.artilleryPreview.root.position.set(value.point.x, value.point.y, value.point.z);
      this.artilleryPreview.root.rotation.y = -(value.yaw ?? 0);
      this.artilleryPreview.elevation.rotation.x = ARTILLERY.initialPitch;
      const color = value.valid ? 0x67e7a3 : 0xf26259;
      this.artilleryPreview.authored.load();
      this.artilleryPreview.authored.sync({ moving: false, health: 1, rounds: 1, supply: 1, color });
      for (const child of this.artilleryPreview.root.children) if (child !== this.artilleryPreview.authored.model) child.traverse((object) => {
        if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) object.material.color.setHex(color);
      });
    }
  }

  sync(devices: ReadonlyMap<string, FieldToolView>): void {
    for (const [owner, device] of devices) {
      let object = this.objects.get(owner);
      if (object && object.kind !== device.kind) { this.remove(owner); object = undefined; }
      if (!object) {
        const gun = device.kind === "artillery" ? createArtilleryModel() : undefined;
        const body = gun?.root ?? new THREE.Mesh(this.mine, this.inactive);
        const warning = new THREE.Mesh(this.ringGeometry, this.warningMaterial);
        warning.rotation.x = -Math.PI / 2;
        this.scene.add(body, warning);
        object = { body, gun, warning, kind: device.kind, rounds: device.rounds, kick: 0, baseYaw: device.baseYaw,
          moving: false, position: new THREE.Vector3() };
        this.objects.set(owner, object);
      }
      object.position.set(device.x, device.y + (object.gun ? 0 : FIELD_TOOLS.mine.height / 2), device.z);
      if (!object.moving || !device.moving) object.body.position.copy(object.position);
      object.moving = device.moving;
      if (object.body instanceof THREE.Mesh) object.body.material = device.armed ? this.ready : this.inactive;
      if (object.gun) {
        object.baseYaw = device.baseYaw;
        object.body.rotation.y = -device.baseYaw;
        this.aim(owner, device.aimYaw, device.aimPitch);
        object.gun.lights.forEach((light, index) => { light.visible = index < device.rounds; });
        if (device.rounds < object.rounds) object.kick = ARTILLERY.recoil.distance;
        object.gun.authored.sync({ moving: device.moving, deploying: true, health: device.health / ARTILLERY.health,
          rounds: device.rounds, supply: FIELD_TOOLS.artillery.rounds, color: device.armed ? 0x70ed9f : 0xeea43b });
      }
      object.rounds = device.rounds;
      object.warning.visible = device.warning !== undefined;
      if (device.warning) object.warning.position.set(device.warning.x, device.warning.y + 0.025, device.warning.z);
    }
    for (const owner of this.objects.keys()) if (!devices.has(owner)) this.remove(owner);
  }
  update(delta: number): void {
    for (const object of this.objects.values()) if (object.gun) {
      if (object.moving) object.body.position.lerp(object.position, 1 - Math.exp(-delta * ARTILLERY.carry.followRate));
      object.kick *= Math.exp(-delta * ARTILLERY.recoil.recovery); object.gun.recoil.position.z = object.kick;
      object.gun.authored.step(delta);
    }
  }
  private remove(owner: string): void {
    const object = this.objects.get(owner);
    if (!object) return;
    this.scene.remove(object.body, object.warning);
    if (object.gun) {
      object.gun.authored.dispose();
      disposeArtilleryModel(object.body);
    }
    this.objects.delete(owner);
  }
}
