import * as THREE from "three";

export function softEffectTexture(cloud: boolean): THREE.DataTexture {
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
