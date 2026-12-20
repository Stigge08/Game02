import { ATMOSPHERES, type Atmosphere } from "../../../../shared/atmosphere.js";
import * as THREE from "three";

export type ThreeWorld = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  gradientMap: THREE.DataTexture;
};

export function createToonMaterialFactory(gradientMap: THREE.DataTexture) {
  const materials = new Map<string, THREE.MeshToonMaterial>();
  return (color: THREE.ColorRepresentation, extra: THREE.MeshToonMaterialParameters = {}) => {
    const key = JSON.stringify([color instanceof THREE.Color ? color.toArray() : color, extra]);
    let material = materials.get(key);
    if (!material) {
      material = new THREE.MeshToonMaterial({ color, gradientMap, ...extra });
      materials.set(key, material);
    }
    return material;
  };
}

export function getRendererPixelRatio(
  devicePixelRatio: number,
  maximum = 1.75,
): number {
  return Math.min(Math.max(devicePixelRatio, 1), maximum);
}

export function resizeThreeViewport(
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
): void {
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

export function applyAtmosphere(scene: THREE.Scene, camera: THREE.PerspectiveCamera, preset: Atmosphere = "daylight") {
  const { near, far, color } = ATMOSPHERES[preset];
  scene.background = new THREE.Color(color);
  scene.fog = new THREE.Fog(color, near, far);
  camera.far = far + 10;
  camera.updateProjectionMatrix();
}

export function createThreeWorld(
  canvas: HTMLCanvasElement,
  devicePixelRatio: number,
): ThreeWorld {
  const scene = new THREE.Scene();


  const camera = new THREE.PerspectiveCamera(76, 1, 0.1, 90);
  applyAtmosphere(scene, camera);
  camera.rotation.order = "YXZ";

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(getRendererPixelRatio(devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const sun = new THREE.DirectionalLight(0xfff0cc, 2.25);
  sun.position.set(-7, 15, 8);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xe4f6ed, 0x485a50, 1.7));

  const gradientMap = new THREE.DataTexture(
    new Uint8Array([70, 77, 68, 255, 154, 164, 139, 255, 239, 230, 194, 255]),
    3,
    1,
  );
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.colorSpace = THREE.SRGBColorSpace;
  gradientMap.needsUpdate = true;

  return { scene, camera, renderer, gradientMap };
}
