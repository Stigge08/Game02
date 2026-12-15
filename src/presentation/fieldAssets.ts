import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

const urls = {
  "sentry-light": new URL("../../art/equipment/sentry-light/sentry-light.glb", import.meta.url).href,
  "sentry-standard": new URL("../../art/equipment/sentry-standard/sentry-standard.glb", import.meta.url).href,
  "sentry-heavy": new URL("../../art/equipment/sentry-heavy/sentry-heavy.glb", import.meta.url).href,
  "compact-artillery": new URL("../../art/equipment/compact-artillery/compact-artillery.glb", import.meta.url).href,
  "breach-charge": new URL("../../art/equipment/breach-charge/breach-charge.glb", import.meta.url).href,
  "breach-detonator": new URL("../../art/equipment/breach-detonator/breach-detonator.glb", import.meta.url).href,
  "proximity-charge": new URL("../../art/equipment/proximity-charge/proximity-charge.glb", import.meta.url).href,
  "hand-grenade": new URL("../../art/equipment/hand-grenade/hand-grenade.glb", import.meta.url).href,
  "medical-pack-standard": new URL("../../art/equipment/medical-pack-standard/medical-pack-standard.glb", import.meta.url).href,
  "medical-pack-upgraded": new URL("../../art/equipment/medical-pack-upgraded/medical-pack-upgraded.glb", import.meta.url).href,
  "ammo-crate-standard": new URL("../../art/equipment/ammo-crate-standard/ammo-crate-standard.glb", import.meta.url).href,
  "ammo-crate-upgraded": new URL("../../art/equipment/ammo-crate-upgraded/ammo-crate-upgraded.glb", import.meta.url).href,
  binoculars: new URL("../../art/equipment/binoculars/binoculars.glb", import.meta.url).href,
  "powered-repair-tool": new URL("../../art/equipment/powered-repair-tool/powered-repair-tool.glb", import.meta.url).href,
  "supply-locker": new URL("../../art/equipment/supply-locker/supply-locker.glb", import.meta.url).href,
  "barrel-wooden": new URL("../../art/equipment/barrel-wooden/barrel-wooden.glb", import.meta.url).href,
  "barrel-explosive": new URL("../../art/equipment/barrel-explosive/barrel-explosive.glb", import.meta.url).href,
  "helmet-assault": new URL("../../art/equipment/helmet-assault/helmet-assault.glb", import.meta.url).href,
  "helmet-medic": new URL("../../art/equipment/helmet-medic/helmet-medic.glb", import.meta.url).href,
  "helmet-support": new URL("../../art/equipment/helmet-support/helmet-support.glb", import.meta.url).href,
  "helmet-engineer": new URL("../../art/equipment/helmet-engineer/helmet-engineer.glb", import.meta.url).href,
  "helmet-recon": new URL("../../art/equipment/helmet-recon/helmet-recon.glb", import.meta.url).href,
  "armor-assault-medium": new URL("../../art/equipment/armor-assault-medium/armor-assault-medium.glb", import.meta.url).href,
  "armor-medic-light": new URL("../../art/equipment/armor-medic-light/armor-medic-light.glb", import.meta.url).href,
  "armor-support-heavy": new URL("../../art/equipment/armor-support-heavy/armor-support-heavy.glb", import.meta.url).href,
  "armor-engineer-medium": new URL("../../art/equipment/armor-engineer-medium/armor-engineer-medium.glb", import.meta.url).href,
  "armor-recon-light": new URL("../../art/equipment/armor-recon-light/armor-recon-light.glb", import.meta.url).href,
} as const;

export type FieldAssetId = keyof typeof urls;
const templates = new Map<FieldAssetId, Promise<GLTF | undefined>>();
let loader: Promise<import("three/addons/loaders/GLTFLoader.js").GLTFLoader> | undefined;
const noRaycast = () => {};
const invisibleSurface = new THREE.MeshBasicMaterial({ visible: false });

function template(id: FieldAssetId): Promise<GLTF | undefined> {
  let pending = templates.get(id);
  if (!pending) {
    loader ??= import("three/addons/loaders/GLTFLoader.js").then(({ GLTFLoader }) => new GLTFLoader());
    pending = loader.then((instance) => instance.loadAsync(urls[id])).catch((error: unknown) => {
      console.error(`Could not load authored equipment: ${id}`, error);
      return undefined;
    });
    templates.set(id, pending);
  }
  return pending;
}

export function hideFieldSurface(mesh: THREE.Mesh): void {
  // Keep the original pickup/shot raycast surface without rendering it.
  mesh.material = invisibleSurface;
}

export class FieldAsset {
  private readonly ownedMaterials = new Map<THREE.Material, THREE.Material>();
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private loading = false;
  private disposed = false;
  private mixer?: THREE.AnimationMixer;
  private clips: THREE.AnimationClip[] = [];
  model?: THREE.Group;

  constructor(private readonly id: FieldAssetId, private readonly parent: THREE.Object3D,
    private readonly configure: (model: THREE.Group, asset: FieldAsset) => boolean | void) {}

  load(): void {
    if (this.loading || this.disposed) return;
    this.loading = true;
    void template(this.id).then((source) => {
      if (!source || this.disposed) return;
      const model = source.scene.clone(true);
      model.name = `authored:${this.id}`;
      model.traverse((node) => { if (node instanceof THREE.Mesh) node.raycast = noRaycast; });
      this.clips = source.animations;
      this.model = model;
      if (this.configure(model, this) === false) { this.dispose(); return; }
      this.parent.add(model);
    });
  }

  material(mesh: THREE.Mesh): THREE.Material | undefined {
    if (Array.isArray(mesh.material)) return undefined;
    if ([...this.ownedMaterials.values()].includes(mesh.material)) return mesh.material;
    let material = this.ownedMaterials.get(mesh.material);
    if (!material) {
      material = mesh.material.clone();
      this.ownedMaterials.set(mesh.material, material);
    }
    return mesh.material = material;
  }

  private action(name: string, filter?: (track: THREE.KeyframeTrack) => boolean): THREE.AnimationAction | undefined {
    const existing = this.actions.get(name);
    if (existing) return existing;
    const clip = this.clips.find((candidate) => candidate.name === name);
    if (!clip || !this.model) return undefined;
    this.mixer ??= new THREE.AnimationMixer(this.model);
    const action = this.mixer.clipAction(filter ? new THREE.AnimationClip(name, clip.duration, clip.tracks.filter(filter)) : clip);
    this.actions.set(name, action);
    return action;
  }

  play(name: string, loop = false): void {
    const action = this.action(name);
    if (!action) return;
    action.reset().setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    action.play();
    this.mixer?.update(0);
  }

  stop(name: string): void { this.actions.get(name)?.stop(); }
  step(delta: number): void { this.mixer?.update(delta); }

  pose(name: string, fraction: number, filter?: (track: THREE.KeyframeTrack) => boolean): void {
    const action = this.action(name, filter);
    if (!action) return;
    action.enabled = true;
    action.paused = true;
    action.time = action.getClip().duration * THREE.MathUtils.clamp(fraction, 0, 1);
    action.play();
    this.mixer?.update(0);
  }

  dispose(): void {
    this.disposed = true;
    this.mixer?.stopAllAction();
    if (this.model) this.mixer?.uncacheRoot(this.model);
    this.model?.removeFromParent();
    this.model = undefined;
    for (const material of this.ownedMaterials.values()) material.dispose();
    this.ownedMaterials.clear();
    this.actions.clear();
  }
}

export function fieldColor(material: THREE.Material | undefined, color: number): void {
  if (material instanceof THREE.MeshStandardMaterial) {
    material.color.setHex(color);
    material.emissive.setHex(color);
  }
}

export class HeldFieldAsset {
  readonly asset: FieldAsset;
  private selected = false;
  private impulse?: string;

  constructor(id: FieldAssetId, parent: THREE.Object3D, configure: (model: THREE.Group, asset: FieldAsset) => boolean | void) {
    this.asset = new FieldAsset(id, parent, (model, asset) => {
      if (configure(model, asset) === false) return false;
      if (this.selected) asset.play("draw");
    });
  }

  update(selected: boolean, delta: number): void {
    if (!selected) {
      if (this.selected) {
        this.asset.stop("draw");
        if (this.impulse) this.asset.stop(this.impulse);
        this.impulse = undefined;
      }
    } else {
      this.asset.load();
      if (!this.selected) this.asset.play("draw");
      this.asset.step(delta);
    }
    this.selected = selected;
  }

  play(name: string, loop = false): void {
    if (!this.selected || !this.asset.model) return;
    this.asset.stop("draw");
    if (this.impulse) this.asset.stop(this.impulse);
    this.impulse = name;
    this.asset.play(name, loop);
  }

  stop(name: string): void {
    this.asset.stop(name);
    if (this.impulse === name) this.impulse = undefined;
  }
}
