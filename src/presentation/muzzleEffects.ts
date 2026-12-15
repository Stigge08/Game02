import * as THREE from "three";
import type { LauncherId, WeaponId } from "../../shared/weapons.js";
import { softEffectTexture } from "../adapters/rendering/three/effectTextures.js";

type Preset = { size: number; color: number; smoke: number; duration: number };
const PRESETS = {
  small: { size: 0.23, color: 0xff8a30, smoke: 0.35, duration: 0.38 },
  rifle: { size: 0.34, color: 0xff7822, smoke: 0.48, duration: 0.46 },
  energy: { size: 0.29, color: 0x85dfff, smoke: 0.30, duration: 0.34 },
  launcher: { size: 0.55, color: 0xff7822, smoke: 0.75, duration: 0.67 },
} as const satisfies Record<string, Preset>;

const WEAPON_PRESETS = {
  "arc-carbine": "energy",
  "sidekick": "small",
  "submachine-gun": "small",
  "short-barrel-rifle": "rifle",
  "assault-rifle": "rifle",
  "light-machine-gun": "rifle",
  "designated-marksman-rifle": "rifle",
  "bolt-action-rifle": "rifle",
  "grenade-launcher": "launcher",
  "rocket-launcher": "launcher",
} as const satisfies Record<WeaponId | LauncherId, keyof typeof PRESETS>;

type Burst = {
  root: THREE.Group;
  flash: THREE.Sprite;
  flames: THREE.Sprite[];
  smoke: THREE.Sprite[];
  muzzle?: THREE.Object3D;
  age: number;
  phase: number;
  order: number;
  preset: Preset;
};

const MAX_BURSTS = 24;
const FLASH_SECONDS = 0.05;

/** Bounded cosmetic fire and smoke, using the same soft textures as explosions. */
export class MuzzleEffects {
  private readonly bursts: Burst[] = [];
  private readonly glow = softEffectTexture(false);
  private readonly cloud = softEffectTexture(true);
  private order = 0;

  constructor(private readonly scene: THREE.Scene) {}

  fire(muzzle: THREE.Object3D, weapon: WeaponId | LauncherId): void {
    let burst = this.bursts.find((entry) => !entry.root.visible);
    if (!burst && this.bursts.length < MAX_BURSTS) {
      burst = this.createBurst();
      this.bursts.push(burst);
    }
    burst ??= this.bursts.reduce((oldest, entry) => entry.order < oldest.order ? entry : oldest);
    burst.preset = PRESETS[WEAPON_PRESETS[weapon]];
    burst.age = 0;
    burst.order = ++this.order;
    burst.phase = burst.order * 2.4;
    burst.muzzle = muzzle;
    burst.root.visible = true;
    muzzle.getWorldPosition(burst.root.position);
    muzzle.getWorldQuaternion(burst.root.quaternion);
    for (const flame of burst.flames) flame.material.color.setHex(burst.preset.color);
    this.animate(burst);
  }

  update(delta: number): void {
    for (const burst of this.bursts) {
      if (!burst.root.visible) continue;
      burst.age += Math.max(0, delta);
      if (burst.age < FLASH_SECONDS && burst.muzzle) {
        burst.muzzle.getWorldPosition(burst.root.position);
        burst.muzzle.getWorldQuaternion(burst.root.quaternion);
      }
      this.animate(burst);
    }
  }

  dispose(): void {
    for (const { root, flash, flames, smoke } of this.bursts) {
      root.removeFromParent();
      flash.material.dispose();
      for (const particle of [...flames, ...smoke]) particle.material.dispose();
    }
    this.bursts.length = 0;
    this.glow.dispose();
    this.cloud.dispose();
  }

  private createBurst(): Burst {
    const root = new THREE.Group();
    root.name = "muzzle-effect";
    const sprite = (name: string, texture: THREE.Texture, color: number, additive = false) => {
      const particle = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texture, color, transparent: true, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      particle.name = name;
      root.add(particle);
      return particle;
    };
    const flash = sprite("muzzle-flash", this.glow, 0xffe6a3, true);
    const flames = Array.from({ length: 3 }, () => sprite("muzzle-flame", this.cloud, 0xff7822));
    const smoke = Array.from({ length: 3 }, () => sprite("muzzle-smoke", this.cloud, 0xaaa49a));
    this.scene.add(root);
    return { root, flash, flames, smoke, age: 0, phase: 0, order: 0, preset: PRESETS.rifle };
  }

  private animate(burst: Burst): void {
    const { age, preset, root, flash, flames, smoke } = burst;
    if (age >= preset.duration) {
      root.visible = false;
      burst.muzzle = undefined;
      return;
    }
    const flashLife = Math.max(0, 1 - age / FLASH_SECONDS);
    flash.visible = flashLife > 0;
    flash.material.opacity = flashLife * 0.95;
    flash.scale.setScalar(preset.size * (0.65 + flashLife * 0.35));
    flash.position.z = -preset.size * 0.25;

    for (let index = 0; index < flames.length; index++) {
      const flame = flames[index];
      const t = age / (0.058 + index * 0.012);
      flame.visible = t < 1;
      if (!flame.visible) continue;
      const angle = burst.phase + index * Math.PI * 2 / flames.length;
      const travel = 1 - (1 - t) ** 2;
      const forward = preset.size * (0.18 + index * 0.24 + travel * (0.7 + index * 0.32));
      const spread = forward * (0.04 + index * 0.11);
      flame.position.set(Math.cos(angle) * spread, Math.sin(angle) * spread, -forward);
      flame.scale.setScalar(preset.size * (0.32 + index * 0.19) * (1 + 0.45 * travel));
      flame.material.opacity = 0.9 * (1 - t);
      flame.material.rotation = angle + t;
    }
    for (let index = 0; index < smoke.length; index++) {
      const particle = smoke[index];
      const delay = index * 0.012;
      const t = (age - delay) / (preset.duration - delay);
      particle.visible = t >= 0 && t < 1;
      if (!particle.visible) continue;
      const angle = burst.phase + index * Math.PI * 2 / smoke.length;
      const spread = preset.smoke * (0.025 + t * 0.12);
      const forward = preset.size * (0.38 + (1 - (1 - t) ** 2) * (1.75 + index * 0.3));
      particle.position.set(Math.cos(angle) * spread, Math.sin(angle) * spread + preset.smoke * t * t * 0.3, -forward);
      particle.scale.setScalar(preset.smoke * (0.35 + t * 0.85));
      particle.material.opacity = 0.55 * Math.min(1, t * 8) * (1 - t);
      particle.material.rotation = angle + t * 0.5;
    }
  }
}
