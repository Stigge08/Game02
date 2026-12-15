import * as THREE from "three";
import type { ExplosionMessage } from "../../../../shared/protocol.js";

const MAX_BURSTS = 8;
const BARREL_FOLLOW_UP_DELAY = 0.18;
const LAYERS = [
  { kind: "flash", count: 1, color: 0xffe6a3, seconds: 0.13, opacity: 0.95, start: 0.45, end: 1.75, spread: 0, rise: 0, fall: 0 },
  { kind: "fire", count: 4, color: 0xff7822, seconds: 0.34, opacity: 0.88, start: 0.28, end: 0.94, spread: 0.65, rise: 0.44, fall: 0 },
  { kind: "spark", count: 5, color: 0xffb452, seconds: 0.54, opacity: 0.95, start: 0.13, end: 0.04, spread: 1.6, rise: 1.5, fall: 1.55 },
  { kind: "white-smoke", count: 5, color: 0xf4f0e9, seconds: 0.76, opacity: 0.92, start: 0.53, end: 1.32, spread: 0.58, rise: 0.42, fall: 0 },
  { kind: "smoke", count: 5, color: 0x726963, seconds: 0, opacity: 0.55, start: 0.36, end: 1.05, spread: 0.52, rise: 1.13, fall: 0 },
] as const;

type Layer = typeof LAYERS[number];
type Preset = {
  size: number;
  smokeSize: number;
  smokeSeconds: number;
  smokeDelay: number;
  smokeColor: number;
  counts: Partial<Record<Layer["kind"], number>>;
};

const STANDARD: Preset = { size: 1, smokeSize: 1, smokeSeconds: 1.2, smokeDelay: 0.1, smokeColor: 0x726963, counts: {} };
const LAYERED_BURST: Preset = {
  size: 2.15, smokeSize: 1.12, smokeSeconds: 2.6, smokeDelay: 0.22, smokeColor: 0x302b29,
  counts: { fire: 6, spark: 9, "white-smoke": 9, smoke: 9 },
};
const BARREL_FOLLOW_UP: Preset = {
  ...LAYERED_BURST,
  size: LAYERED_BURST.size * 3,
  counts: { ...LAYERED_BURST.counts, flash: 0, spark: 0 },
};

function softTexture(cloud: boolean): THREE.DataTexture {
  const size = 64;
  const rgba = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) * 2 / size - 1;
      const v = (y + 0.5) * 2 / size - 1;
      const angle = Math.atan2(v, u);
      const edge = cloud ? 0.84 + 0.1 * Math.cos(5 * angle) + 0.06 * Math.sin(3 * angle) : 1;
      const radial = Math.max(0, 1 - Math.hypot(u, v) / edge);
      const density = cloud ? 0.88 + 0.12 * Math.cos(u * 11 + v * 8) * Math.sin(v * 13 - u * 5) : 1;
      rgba[(y * size + x) * 4 + 3] = 255 * radial ** (cloud ? 0.85 : 2) * density;
    }
  }
  const texture = new THREE.DataTexture(rgba, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function createParticles(root: THREE.Group, glow: THREE.Texture, cloud: THREE.Texture, preset: Preset) {
  return LAYERS.flatMap((layer) => Array.from({ length: preset.counts[layer.kind] ?? layer.count }, (_, index) => {
    const additive = layer.kind === "flash" || layer.kind === "spark";
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: additive ? glow : cloud,
      color: layer.kind === "smoke" ? preset.smokeColor : layer.color,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    }));
    sprite.name = layer.kind;
    root.add(sprite);
    return { sprite, layer, index };
  }));
}

function createBurst(glow: THREE.Texture, cloud: THREE.Texture) {
  const root = new THREE.Group();
  root.visible = false;
  const particles = createParticles(root, glow, cloud, LAYERED_BURST);
  const followUp = new THREE.Group();
  followUp.name = "barrel-follow-up";
  followUp.visible = false;
  root.add(followUp);
  const followUpParticles = createParticles(followUp, glow, cloud, BARREL_FOLLOW_UP);
  return { root, particles, followUp, followUpParticles, hasFollowUp: false, order: 0, age: 0, phase: 0, preset: STANDARD };
}

function updateParticle(
  sprite: THREE.Sprite, layer: Layer, index: number, age: number, phase: number, preset: Preset,
): boolean {
  const count = preset.counts[layer.kind] ?? layer.count;
  if (index >= count) {
    sprite.visible = false;
    return false;
  }
  const smoke = layer.kind === "smoke";
  const delay = smoke ? preset.smokeDelay + index * 0.035 : 0;
  const lifetime = (smoke ? preset.smokeSeconds : layer.seconds) * (1 - 0.045 * index);
  const t = (age - delay) / lifetime;
  sprite.visible = t >= 0 && t < 1;
  if (!sprite.visible) return t < 1;

  const angle = phase + 2 * Math.PI * index / count;
  const expand = 1 - (1 - t) ** 2;
  const layerSize = preset.size * (smoke ? preset.smokeSize : 1);
  const travel = layer.spread > 0 ? (0.12 + expand * layer.spread) * layerSize : 0;
  sprite.position.set(
    Math.cos(angle) * travel,
    (layer.rise * t - layer.fall * t * t) * (0.8 + (index % 3) * 0.2) * preset.size,
    Math.sin(angle) * travel,
  );
  const size = THREE.MathUtils.lerp(layer.start, layer.end, expand) * layerSize;
  sprite.scale.set(size, layer.kind === "spark" ? size * 2.6 : size, 1);
  sprite.material.rotation = angle + (smoke ? t * 0.45 : 0);
  sprite.material.opacity = layer.opacity * (1 - t) * (smoke ? Math.min(1, t * 6) : 1);
  return true;
}

function updateStage(particles: ReturnType<typeof createParticles>, age: number, phase: number, preset: Preset): boolean {
  let active = false;
  for (const { sprite, layer, index } of particles) {
    if (updateParticle(sprite, layer, index, age, phase, preset)) active = true;
  }
  return active;
}

export class ExplosionEffects {
  private readonly bursts: ReturnType<typeof createBurst>[];
  private order = 0;

  constructor(scene: THREE.Scene) {
    const glow = softTexture(false);
    const cloud = softTexture(true);
    this.bursts = Array.from({ length: MAX_BURSTS }, () => createBurst(glow, cloud));
    for (const { root } of this.bursts) scene.add(root);
  }

  play(event: ExplosionMessage): void {
    const burst = this.bursts.find(({ root }) => !root.visible)
      ?? this.bursts.reduce((oldest, candidate) => candidate.order < oldest.order ? candidate : oldest);
    burst.order = ++this.order;
    burst.age = 0;
    burst.phase = Math.random() * Math.PI * 2;
    burst.hasFollowUp = event.visualPreset === "barrel";
    burst.preset = burst.hasFollowUp || event.visualPreset === "launcher" ? LAYERED_BURST : STANDARD;
    burst.followUp.visible = false;
    burst.root.position.set(event.x, event.y + 0.10, event.z);
    burst.root.visible = true;
    for (const { sprite, layer } of burst.particles) {
      if (layer.kind === "smoke") sprite.material.color.setHex(burst.preset.smokeColor);
    }
    updateStage(burst.particles, 0, burst.phase, burst.preset);
  }

  update(delta: number): void {
    for (const burst of this.bursts) {
      if (!burst.root.visible) continue;
      burst.age += delta;
      const active = updateStage(burst.particles, burst.age, burst.phase, burst.preset);
      if (burst.hasFollowUp && burst.age >= BARREL_FOLLOW_UP_DELAY) {
        burst.followUp.visible = updateStage(
          burst.followUpParticles, burst.age - BARREL_FOLLOW_UP_DELAY, burst.phase + 0.6, BARREL_FOLLOW_UP,
        );
      }
      burst.root.visible = active || burst.followUp.visible || (burst.hasFollowUp && burst.age < BARREL_FOLLOW_UP_DELAY);
    }
  }

  clear(): void {
    for (const { root } of this.bursts) root.visible = false;
  }
}
