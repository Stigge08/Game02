import * as THREE from "three";
import { SENTRY, type SentrySnapshot, type SentryVariant, type SentryVector } from "../../shared/sentry.js";
import { PHYSICS_ASSET_TUNING } from "../../shared/physicsAssetTuning.js";
import { isVisibleObject } from "../game/pickupTarget.js";
import { MountedFieldAsset } from "./mountedFieldAsset";

type Model = {
  root: THREE.Group; traverse: THREE.Group; elevation: THREE.Group; recoil: THREE.Group;
  lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; flash: THREE.Mesh; timer: number;
  muzzle: THREE.Object3D;
  authored: MountedFieldAsset;
};

const FINISH = {
  light: { armor: 0x397180, trim: 0x82deee, kick: 0.035, recovery: 0.09 },
  standard: { armor: 0x646f48, trim: 0xecc66d, kick: 0.055, recovery: 0.14 },
  heavy: { armor: 0x755245, trim: 0xffac73, kick: 0.11, recovery: 0.24 },
} as const;

function makeModel(variant: SentryVariant, preview = false): Model {
  const root = new THREE.Group();
  const traverse = new THREE.Group(), elevation = new THREE.Group(), recoil = new THREE.Group();
  traverse.name = "sentry-traverse";
  elevation.name = "sentry-elevation";
  recoil.name = "sentry-recoil";
  const finish = FINISH[variant];
  const paint = (color: number, metalness: number) => new THREE.MeshStandardMaterial({
    color, metalness, roughness: 0.55, transparent: preview, opacity: preview ? 0.4 : 1, depthWrite: !preview,
  });
  const armor = paint(finish.armor, 0.22), trim = paint(finish.trim, 0.12);
  const dark = paint(0x222a30, 0.24), steel = paint(0x7a8590, 0.4);
  const box = <T extends THREE.Material>(parent: THREE.Object3D, size: [number, number, number],
    pos: [number, number, number], material: T) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...pos);
    parent.add(mesh);
    return mesh;
  };
  const tube = (parent: THREE.Object3D, radius: number, length: number, pos: [number, number, number],
    material: THREE.Material, axis: "x" | "y" | "z" = "y", sides = 12, bore = 0) => {
    const geometry = bore ? new THREE.LatheGeometry([
      new THREE.Vector2(bore, -length / 2), new THREE.Vector2(radius, -length / 2),
      new THREE.Vector2(radius, length / 2), new THREE.Vector2(bore, length / 2),
      new THREE.Vector2(bore, -length / 2),
    ], sides) : new THREE.CylinderGeometry(radius, radius, length, sides);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...pos);
    if (axis === "x") mesh.rotation.z = Math.PI / 2;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    parent.add(mesh);
    return mesh;
  };
  const { muzzleHeight, halfExtents } = PHYSICS_ASSET_TUNING.sentry;
  root.add(traverse);
  traverse.position.y = muzzleHeight - halfExtents[1];
  traverse.add(elevation);
  elevation.add(recoil);
  let muzzle: number;
  if (variant === "light") {
    // Low tripod with a compact fast-fire pod and side-mounted feed cassette.
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Group();
      leg.rotation.y = i * Math.PI * 2 / 3;
      root.add(leg);
      box(leg, [0.095, 0.08, 0.14], [0, -0.455, -0.33], dark);
      box(leg, [0.07, 0.34, 0.07], [0, -0.295, -0.205], steel).rotation.x = 0.8;
    }
    tube(root, 0.105, 0.52, [0, -0.07, 0], dark, "y", 8);
    tube(root, 0.158, 0.09, [0, 0.29, 0], steel);
    box(recoil, [0.25, 0.17, 0.36], [0, 0, 0.045], armor);
    box(recoil, [0.082, 0.13, 0.23], [0.145, -0.02, 0.045], dark);
    box(recoil, [0.025, 0.075, 0.19], [0.191, 0, 0.045], trim);
    tube(recoil, 0.041, 0.25, [0, 0, -0.24], steel, "z");
    tube(recoil, 0.058, 0.065, [0, 0, -0.39], dark, "z", 8, 0.029);
    muzzle = -0.425;
  } else if (variant === "standard") {
    // Split skid chassis with a square receiver and a prominent feed canister.
    for (const x of [-0.27, 0.27]) {
      box(root, [0.18, 0.12, 0.73], [x, -0.435, 0], dark);
      box(root, [0.14, 0.32, 0.28], [x * 0.64, -0.24, 0], armor).rotation.z = -Math.sign(x) * 0.25;
      box(root, [0.13, 0.034, 0.13], [x, -0.355, -0.24], trim);
    }
    tube(root, 0.2, 0.42, [0, 0.075, 0], dark, "y", 8);
    tube(root, 0.229, 0.07, [0, 0.302, 0], steel);
    box(recoil, [0.36, 0.19, 0.47], [0, 0, 0.055], armor);
    box(recoil, [0.3, 0.05, 0.41], [0, 0.114, 0.05], dark);
    box(recoil, [0.13, 0.24, 0.29], [-0.203, -0.018, 0.079], dark);
    box(recoil, [0.027, 0.128, 0.23], [-0.273, 0.005, 0.079], trim);
    tube(recoil, 0.064, 0.34, [0, 0, -0.34], steel, "z");
    tube(recoil, 0.081, 0.12, [0, 0, -0.55], dark, "z", 10, 0.04);
    muzzle = -0.615;
  } else {
    // Armored circular pedestal, wide trunnions and one large braked cannon.
    tube(root, 0.405, 0.13, [0, -0.43, 0], dark, "y", 8);
    tube(root, 0.29, 0.47, [0, -0.13, 0], armor, "y", 8);
    tube(root, 0.257, 0.1, [0, 0.22, 0], steel);
    box(root, [0.28, 0.085, 0.03], [0, -0.382, -0.367], trim);
    for (const x of [-0.28, 0.28]) {
      box(traverse, [0.095, 0.24, 0.29], [x, -0.09, 0.018], dark);
      tube(traverse, 0.105, 0.08, [x, 0, 0], steel, "x");
    }
    box(recoil, [0.44, 0.25, 0.48], [0, 0, 0.063], armor);
    box(recoil, [0.34, 0.037, 0.28], [0, 0.143, 0.082], trim);
    tube(recoil, 0.116, 0.29, [0, 0, -0.27], dark, "z", 10);
    tube(recoil, 0.082, 0.39, [0, 0, -0.52], steel, "z");
    tube(recoil, 0.132, 0.135, [0, 0, -0.756], dark, "z", 6, 0.064);
    muzzle = -0.83;
  }
  box(recoil, [0.095, 0.055, 0.09], [0.096, 0.124, -0.115], dark);
  box(recoil, [0.063, 0.034, 0.012], [0.096, 0.124, -0.165], trim);
  const lamp = box(traverse, [0.085, 0.037, 0.022], [0, -0.081, 0.297],
    new THREE.MeshBasicMaterial({ color: 0x70ed9f, transparent: preview, opacity: preview ? 0.4 : 1, depthWrite: !preview }));
  if (preview) {
    for (const sign of [-1, 1]) {
      box(root, [0.035, 0.012, 0.19], [sign * 0.057, -halfExtents[1] + 0.013, -0.59], trim).rotation.y = sign * 0.68;
    }
  }
  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(variant === "heavy" ? 0.16 : 0.095, 0),
    new THREE.MeshBasicMaterial({ color: 0xffd078 }));
  flash.position.z = muzzle - 0.045;
  flash.scale.set(0.7, 0.7, 1.45);
  flash.visible = false;
  flash.raycast = () => {};
  recoil.add(flash);
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.z = muzzle;
  recoil.add(muzzlePoint);
  const authored = new MountedFieldAsset(`sentry-${variant}`, { root, traverse, elevation, recoil }, "sentry", preview, () => {
    root.traverse((node) => {
      if (node instanceof THREE.Mesh && node !== flash && !Array.isArray(node.material)) node.material.visible = false;
    });
  });
  authored.load();
  return { root, traverse, elevation, recoil, lamp, flash, muzzle: muzzlePoint, timer: 0, authored };
}

function dispose(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
  });
  materials.forEach((material) => material.dispose());
}

export class SentryVisuals {
  private readonly models = new Map<string, { model: Model; snapshot: SentrySnapshot }>();
  private readonly roundMuzzles = new Map<string, { position: THREE.Vector3; remaining: number }>();
  private preview?: { model: Model; variant: SentryVariant };
  constructor(private readonly scene: THREE.Scene, private readonly blockers: THREE.Object3D[] = []) {}
  pick(camera: THREE.Camera, reach: number): string | undefined {
    if (this.models.size === 0) return undefined;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(), camera);
    ray.far = reach;
    const hit = ray.intersectObjects([...this.models.values()].filter(({ model }) => model.root.visible)
      .map(({ model }) => model.root), true)[0];
    if (!hit) return undefined;
    ray.far = Math.max(0, hit.distance - 1e-6);
    if (ray.intersectObjects(this.blockers, true).some(({ object }) => isVisibleObject(object))) return undefined;
    for (const [id, { model }] of this.models) {
      let object: THREE.Object3D | null = hit.object;
      while (object) {
        if (object === model.root) return id;
        object = object.parent;
      }
    }
    return undefined;
  }
  sync(snapshots: readonly SentrySnapshot[], localHolder?: string): void {
    const live = new Set(snapshots.map((snapshot) => snapshot.id));
    for (const snapshot of snapshots) {
      let entry = this.models.get(snapshot.id);
      if (entry && entry.snapshot.variant !== snapshot.variant) { this.remove(snapshot.id); entry = undefined; }
      if (!entry) {
        const model = makeModel(snapshot.variant);
        this.scene.add(model.root);
        this.blockers.push(model.root);
        model.traverse.rotation.y = -snapshot.aimYaw;
        model.elevation.rotation.x = snapshot.aimPitch;
        entry = { model, snapshot };
        this.models.set(snapshot.id, entry);
      }
      if (entry.snapshot.state === "held" && snapshot.state !== "held") {
        entry.model.traverse.rotation.y = -snapshot.aimYaw;
        entry.model.elevation.rotation.x = snapshot.aimPitch;
      }
      entry.snapshot = snapshot;
      const { model } = entry;
      model.root.visible = !localHolder || snapshot.holder !== localHolder;
      model.root.position.set(snapshot.x, snapshot.y, snapshot.z);
      model.root.quaternion.set(snapshot.qx, snapshot.qy, snapshot.qz, snapshot.qw);
      const color = snapshot.rounds <= 0 || snapshot.state === "arming" ? 0xeea43b : snapshot.state === "active" ? 0x70ed9f : 0xe75d4a;
      model.lamp.material.color.setHex(color);
      model.authored.sync({ moving: snapshot.state === "held", deploying: snapshot.state === "arming", health: snapshot.health / SENTRY.health,
        rounds: snapshot.rounds, supply: SENTRY.variants[snapshot.variant].rounds, color });
    }
    for (const id of this.models.keys()) if (!live.has(id)) this.remove(id);
  }
  fire(id: string, direction?: SentryVector): void {
    const entry = this.models.get(id);
    if (!entry) return;
    const { model, snapshot } = entry;
    if (direction) {
      const local = new THREE.Vector3(direction.x, direction.y, direction.z)
        .applyQuaternion(model.root.quaternion.clone().invert());
      model.traverse.rotation.y = -THREE.MathUtils.clamp(Math.atan2(local.x, -local.z), -SENTRY.traverse.yawLimit, SENTRY.traverse.yawLimit);
      model.elevation.rotation.x = THREE.MathUtils.clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), -SENTRY.traverse.pitchLimit, SENTRY.traverse.pitchLimit);
    }
    model.timer = FINISH[snapshot.variant].recovery;
    model.flash.visible = true;
    model.recoil.position.z = FINISH[snapshot.variant].kick;
    model.authored.step(0);
    if (snapshot.variant === "heavy") {
      // The sentry may despawn after firing its last round, before that round's snapshot arrives.
      this.roundMuzzles.set(id, { position: this.muzzlePosition(model), remaining: 0.5 });
    }
  }
  private muzzlePosition(model: Model): THREE.Vector3 {
    const muzzle = model.authored.model?.getObjectByName("muzzle_socket") ?? model.muzzle;
    return muzzle.getWorldPosition(new THREE.Vector3());
  }
  takeRoundMuzzle(id: string): THREE.Vector3 | undefined {
    const cached = this.roundMuzzles.get(id);
    if (cached) {
      this.roundMuzzles.delete(id);
      return cached.position;
    }
    const entry = this.models.get(id);
    return entry?.snapshot.variant === "heavy" ? this.muzzlePosition(entry.model) : undefined;
  }
  step(delta: number): void {
    for (const [id, shot] of this.roundMuzzles) {
      shot.remaining -= delta;
      if (shot.remaining <= 0) this.roundMuzzles.delete(id);
    }
    const blend = 1 - Math.exp(-delta / 0.035);
    for (const { model, snapshot } of this.models.values()) {
      const finish = FINISH[snapshot.variant];
      model.traverse.rotation.y = THREE.MathUtils.lerp(model.traverse.rotation.y, -snapshot.aimYaw, blend);
      model.elevation.rotation.x = THREE.MathUtils.lerp(model.elevation.rotation.x, snapshot.aimPitch, blend);
      model.timer = Math.max(0, model.timer - delta);
      model.flash.visible = model.timer > finish.recovery - 0.045;
      model.recoil.position.z = finish.kick * (model.timer / finish.recovery) ** 2;
      model.authored.step(delta);
    }
  }
  showPreview(variant: SentryVariant, point: SentryVector, yaw: number, valid: boolean): void {
    if (this.preview?.variant !== variant) {
      this.hidePreview();
      this.preview = { model: makeModel(variant, true), variant };
      this.scene.add(this.preview.model.root);
    }
    const root = this.preview.model.root;
    root.position.set(point.x, point.y + PHYSICS_ASSET_TUNING.sentry.halfExtents[1], point.z);
    root.rotation.y = -yaw;
    const color = valid ? 0x73e2b2 : 0xe86a61;
    const { model } = this.preview;
    model.lamp.material.color.setHex(color);
    model.authored.sync({ moving: false, health: 1, rounds: 1, supply: 1, color });
    for (const child of root.children) if (child !== model.authored.model) child.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) object.material.color.setHex(color);
    });
  }
  hidePreview(): void {
    if (!this.preview) return;
    this.scene.remove(this.preview.model.root);
    this.preview.model.authored.dispose();
    dispose(this.preview.model.root);
    this.preview = undefined;
  }
  remove(id: string): void {
    const entry = this.models.get(id);
    if (!entry) return;
    this.scene.remove(entry.model.root);
    const index = this.blockers.indexOf(entry.model.root);
    if (index >= 0) this.blockers.splice(index, 1);
    entry.model.authored.dispose();
    dispose(entry.model.root);
    this.models.delete(id);
  }
  clear(): void {
    for (const id of this.models.keys()) this.remove(id);
    this.roundMuzzles.clear();
    this.hidePreview();
  }
}
