import * as THREE from "three";

const MAX_EMBERS = 12;

function alphaTexture(alphaAt: (x: number, y: number) => number): THREE.DataTexture {
  const size = 64;
  const rgba = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      rgba[(y * size + x) * 4 + 3] = 255 * alphaAt((x + 0.5) * 2 / size - 1, (y + 0.5) / size);
    }
  }
  const texture = new THREE.DataTexture(rgba, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const flameTexture = alphaTexture((x, y) => {
  const center = 0.24 * y * Math.sin(y * 6);
  const width = (0.66 + 0.28 * Math.sin(y * Math.PI)) * (1 - y) ** 0.64;
  return Math.max(0, 1 - Math.abs(x - center) / width) ** 0.75 * Math.sin(y * Math.PI) ** 0.42;
});
const heatTexture = alphaTexture((x, y) => {
  const wave = x - 0.26 * Math.sin(y * 11);
  return Math.max(0, 1 - Math.abs(wave) * 2.8) * Math.sin(y * Math.PI) ** 2;
});
const emberTexture = alphaTexture((x, y) => Math.max(0, 1 - Math.hypot(x, y * 2 - 1)) ** 0.7);

function sprite(name: string, map: THREE.Texture, color: number): THREE.Sprite {
  const visual = new THREE.Sprite(new THREE.SpriteMaterial({
    map, color, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  visual.name = name;
  return visual;
}

/** Place the root at the base of the fire. Strength ranges from zero (off) to one. */
export class FireEffect {
  readonly root = new THREE.Group();
  private readonly flame = sprite("flame", flameTexture, 0xff6a20);
  private readonly core = sprite("flame-core", flameTexture, 0xffca69);
  private readonly heat = sprite("heat-shimmer", heatTexture, 0xffedd5);
  private readonly positions = new THREE.BufferAttribute(new Float32Array(MAX_EMBERS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(MAX_EMBERS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly embers = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
    map: emberTexture,
    transparent: true,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  private age = 0;

  constructor() {
    this.root.visible = false;
    this.embers.name = "embers";
    this.embers.geometry.setAttribute("position", this.positions);
    this.embers.geometry.setAttribute("color", this.colors);
    this.embers.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    this.root.add(this.flame, this.core, this.heat, this.embers);
  }

  update(delta: number, strength: number): void {
    this.root.visible = strength > 0;
    if (!this.root.visible) {
      this.age = 0;
      this.embers.geometry.setDrawRange(0, 0);
      return;
    }

    const power = Math.min(1, strength);
    this.age += delta;
    const width = THREE.MathUtils.lerp(0.5, 1.55, power);
    const height = THREE.MathUtils.lerp(0.35, 2.2, power);
    this.root.scale.set(width, height, width);
    const flicker = 1 + 0.11 * Math.sin(this.age * 19) + 0.06 * Math.sin(this.age * 31);
    const sway = Math.sin(this.age * 8);
    this.flame.position.set(sway * 0.036, 0.31 * flicker, 0);
    this.flame.scale.set(0.54, 0.7 * flicker, 1);
    this.flame.material.opacity = 0.94;
    this.core.position.set(-sway * 0.021, 0.16 * flicker, 0);
    this.core.scale.set(0.29, 0.41 * flicker, 1);
    this.core.material.opacity = 0.86;
    this.heat.position.set(sway * 0.08, 0.77 + 0.07 * flicker, 0);
    this.heat.scale.set(0.49, 0.74, 1);
    this.heat.material.rotation = Math.sin(this.age * 5) * 0.18;
    this.heat.material.opacity = (0.07 + 0.14 * power) * flicker;

    const count = Math.ceil(3 + (MAX_EMBERS - 3) * power);
    for (let i = 0; i < count; i++) {
      const t = (this.age * (0.9 + (i % 3) * 0.15) + i * 0.618) % 1;
      const direction = i * 2.4 + t;
      const spread = 0.055 + t * 0.27;
      this.positions.setXYZ(i, Math.cos(direction) * spread, 0.24 + 1.25 * t, Math.sin(direction) * spread);
      const glow = Math.min(1, t * 10) * (1 - t);
      this.colors.setXYZ(i, glow, glow * (0.41 + 0.45 * (1 - t)), glow * 0.14);
    }
    this.embers.material.size = 0.034 + power * 0.023;
    this.embers.geometry.setDrawRange(0, count);
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.embers.geometry.dispose();
    this.embers.material.dispose();
    this.flame.material.dispose();
    this.core.material.dispose();
    this.heat.material.dispose();
  }
}
