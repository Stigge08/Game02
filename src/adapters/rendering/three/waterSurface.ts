import { sampleMapTerrainHeight, type MapTerrainData } from "../../../../shared/mapTerrain.js";
import * as THREE from "three";
import type { MapWaterBody } from "../../../../shared/mapWater.js";

export type WaterSurfaceMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

const vertexShader = `
uniform float uTime;
uniform vec4 uWave0;
uniform vec4 uWave1;
uniform vec4 uWave2;
uniform vec4 uWave3;
uniform float uSpeed0;
uniform float uSpeed1;
uniform float uSpeed2;
uniform float uSpeed3;
varying vec3 vWorldPosition;
varying float vDepth;

varying float vWaveHeight;

attribute float bedY;
float waveHeight(vec2 worldXZ, vec4 wave, float speed) {
  if (wave.z <= 0.0) return 0.0;
  float phase = dot(worldXZ, wave.xy) * (6.28318530718 / max(wave.w, 0.001)) - uTime * speed;
  return sin(phase) * wave.z;
}

void main() {
  vec3 displaced = position;
  vec2 worldXZ = position.xz;
  float waveA = waveHeight(worldXZ, uWave0, uSpeed0);
  float waveB = waveHeight(worldXZ, uWave1, uSpeed1);
  float waveC = waveHeight(worldXZ, uWave2, uSpeed2);
  float waveD = waveHeight(worldXZ, uWave3, uSpeed3);
  displaced.y += waveA + waveB + waveC + waveD;
  vWaveHeight = waveA + waveB + waveC + waveD;
  vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
  vWorldPosition = worldPosition.xyz;
  vDepth = worldPosition.y - bedY;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const fragmentShader = `
uniform float uTime;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
varying vec3 vWorldPosition;
varying float vDepth;

varying float vWaveHeight;

uniform vec4 uWake;
uniform vec4 uRemote[4];
uniform float uFoam;
uniform float uOpacity;

vec3 wakeAt(vec2 p, vec4 wake) {
  vec2 offset = p - wake.xy;
  float r = length(offset);
  float strength = wake.z * (1.0 - smoothstep(0.35, 3.2, r))
    * (1.0 - smoothstep(1.5, 2.2, abs(vWorldPosition.y - wake.w)));
  float ring = sin(r * 13.0 - uTime * 8.0) * strength;
  return vec3(offset / max(0.01, r) * ring, max(0.0, ring));
}

void main() {
  vec3 face = cross(dFdx(vWorldPosition), dFdy(vWorldPosition));
  if (vDepth <= 0.003) discard;
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  vec2 p = vWorldPosition.xz;
  vec3 ripple = wakeAt(p, uWake);
  for (int i = 0; i < 4; ++i) {
    if (uRemote[i].z > 0.0) ripple += wakeAt(p, uRemote[i]);
  }
  vec2 slope = 0.034 * vec2(sin(dot(p, vec2(3.2, 1.7)) - uTime * 1.9),
                             cos(dot(p, vec2(-1.4, 4.1)) + uTime * 2.4));
  slope += 0.016 * sin(p.yx * 11.0 + p * 4.0 - uTime * 3.3);
  slope += ripple.xy * 0.16;
  vec3 n = normalize(normalize(face) + vec3(slope.x, 0.0, slope.y));
  float fresnel = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 4.0);
  vec3 reflection = reflect(-viewDir, n);
  vec3 sky = mix(vec3(0.79, 0.87, 0.93), vec3(0.16, 0.41, 0.7), clamp(reflection.y, 0.0, 1.0));
  float deep = 1.0 - exp(-0.74 * vDepth);
  vec3 color = mix(uShallowColor, uDeepColor, deep);
  color = mix(color, sky, 0.08 + 0.64 * fresnel);
  float glint = pow(max(dot(reflection, normalize(vec3(0.4, 0.8, 0.3))), 0.0), 105.0);
  color += vec3(1.0, 0.92, 0.73) * glint;
  float lace = sin(p.x * 6.0 + uTime) * cos(p.y * 8.0 - uTime * 1.7);
  float shore = 1.0 - smoothstep(0.02, 0.22, vDepth + 0.07 * lace);
  float foam = clamp(shore * (0.62 + 0.3 * lace) + 0.34 * ripple.z
                     + 0.12 * smoothstep(0.28, 0.58, vWaveHeight), 0.0, 1.0) * uFoam;
  color = mix(color, vec3(0.88, 0.96, 0.97), foam);
  float alpha = min(0.96, 0.26 + deep * uOpacity + fresnel * 0.28 + foam * 0.5);
  gl_FragColor = vec4(color, alpha * smoothstep(0.003, 0.04, vDepth));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function waveUniform(body: MapWaterBody, index: number): { wave: THREE.Vector4; speed: number } {
  const wave = body.waves[index];
  return wave
    ? { wave: new THREE.Vector4(wave.direction[0], wave.direction[1], wave.amplitude, wave.wavelength), speed: wave.speed }
    : { wave: new THREE.Vector4(0, 0, 0, 1), speed: 0 };
}

// Subdivide each ear uniformly. Shared midpoints avoid cracks in displaced edges.
// Limit each body to 8192 triangles, even for pathological editor polygons.
function surfaceGeometry(body: MapWaterBody, terrain?: MapTerrainData): THREE.BufferGeometry {
  const points = body.polygon.map(([x, z]) => new THREE.Vector2(x, z));
  let triangles = THREE.ShapeUtils.triangulateShape(points, []);
  let span = 0;
  for (const [a, b, c] of triangles) {
    span = Math.max(span, points[a].distanceTo(points[b]), points[b].distanceTo(points[c]), points[c].distanceTo(points[a]));
  }
  while (span > 0.85 && triangles.length && triangles.length * 4 <= 8192) {
    const cache = new Map<number, number>();
    const mid = (a: number, b: number) => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      let index = cache.get(key);
      if (index === undefined) {
        index = points.push(points[a].clone().lerp(points[b], 0.5)) - 1;
        cache.set(key, index);
      }
      return index;
    };
    const next: number[][] = [];
    for (const [a, b, c] of triangles) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    triangles = next;
    span *= 0.5;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(triangles.flat());
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap(p => [p.x, 0, p.y]), 3));
  geometry.setAttribute("bedY", new THREE.Float32BufferAttribute(points.map(p =>
    terrain ? sampleMapTerrainHeight(terrain, p.x, p.y) ?? 0 : 0), 1));
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += body.waves.reduce((sum, w) => sum + w.amplitude, 0);
  return geometry;
}

const palettes = {
  alpine: { deep: "#123d58", shallow: "#53a5a4", foam: 1, opacity: 0.62 },
  lagoon: { deep: "#105575", shallow: "#62d1bd", foam: 0.85, opacity: 0.49 },
  marsh: { deep: "#253e36", shallow: "#8a9d67", foam: 0.52, opacity: 0.69 },
};

export function createWaterSurfaceMesh(body: MapWaterBody, terrain?: MapTerrainData, synchronized = false): WaterSurfaceMesh {
  const geometry = surfaceGeometry(body, terrain);
  const palette = palettes[body.appearance ?? "alpine"];
  const waves = [0, 1, 2, 3].map((index) => waveUniform(body, index));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uRemote: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uWake: { value: new THREE.Vector4(0, 0, 0, 0) },
      uFoam: { value: palette.foam },
      uOpacity: { value: palette.opacity },
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(palette.deep) },
      uShallowColor: { value: new THREE.Color(palette.shallow) },
      uWave0: { value: waves[0].wave }, uSpeed0: { value: waves[0].speed },
      uWave1: { value: waves[1].wave }, uSpeed1: { value: waves[1].speed },
      uWave2: { value: waves[2].wave }, uSpeed2: { value: waves[2].speed },
      uWave3: { value: waves[3].wave }, uSpeed3: { value: waves[3].speed },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "water-" + body.id;
  mesh.position.y = body.surfaceY;
  mesh.renderOrder = 2;
  mesh.userData.waterBodyId = body.id;
  const startedAt = typeof performance !== "undefined" ? performance.now() : 0;
  if (!synchronized) mesh.onBeforeRender = () => {
    material.uniforms.uTime.value = ((typeof performance !== "undefined" ? performance.now() : startedAt) - startedAt) / 1000;
  };
  return mesh;
}
