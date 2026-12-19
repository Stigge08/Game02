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
varying vec3 vWorldNormal;
varying vec3 vViewDirection;
varying float vWaveHeight;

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
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDirection = normalize(cameraPosition - worldPosition.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const fragmentShader = `
uniform float uTime;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying vec3 vViewDirection;
varying float vWaveHeight;

void main() {
  vec3 normal = normalize(vWorldNormal + vec3(
    sin(vWorldPosition.x * 0.8 + uTime) * 0.035,
    0.0,
    cos(vWorldPosition.z * 0.7 - uTime * 0.8) * 0.035
  ));
  float fresnel = pow(1.0 - max(dot(normal, normalize(vViewDirection)), 0.0), 3.0);
  float crest = smoothstep(0.08, 0.18, vWaveHeight);
  vec3 color = mix(uShallowColor, uDeepColor, 0.58);
  color = mix(color, vec3(0.72, 0.86, 0.87), fresnel * 0.52);
  color = mix(color, vec3(0.78, 0.9, 0.9), crest * 0.12);
  float sunGlint = pow(max(dot(reflect(normalize(vec3(-0.4, -0.8, -0.3)), normal), normalize(vViewDirection)), 0.0), 28.0);
  color += vec3(0.18, 0.2, 0.19) * sunGlint;
  gl_FragColor = vec4(color, 0.88);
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

/** Creates an animated polygon-bounded water surface. Geometry and shader are owned by the caller. */
export function createWaterSurfaceMesh(body: MapWaterBody): WaterSurfaceMesh {
  const shape = new THREE.Shape();
  body.polygon.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  });
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 1);
  const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let index = 0; index < positions.count; index += 1) {
    positions.setXYZ(index, positions.getX(index), 0, positions.getY(index));
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const waves = [0, 1, 2, 3].map((index) => waveUniform(body, index));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color("#174b60") },
      uShallowColor: { value: new THREE.Color("#4e9b9b") },
      uWave0: { value: waves[0].wave }, uSpeed0: { value: waves[0].speed },
      uWave1: { value: waves[1].wave }, uSpeed1: { value: waves[1].speed },
      uWave2: { value: waves[2].wave }, uSpeed2: { value: waves[2].speed },
      uWave3: { value: waves[3].wave }, uSpeed3: { value: waves[3].speed },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "water-" + body.id;
  mesh.position.y = body.surfaceY;
  mesh.renderOrder = 2;
  mesh.userData.waterBodyId = body.id;
  const startedAt = typeof performance !== "undefined" ? performance.now() : 0;
  mesh.onBeforeRender = () => {
    material.uniforms.uTime.value = ((typeof performance !== "undefined" ? performance.now() : startedAt) - startedAt) / 1000;
  };
  return mesh;
}
