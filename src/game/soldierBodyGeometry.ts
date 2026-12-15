import * as THREE from "three";

type TorsoPart = "chest" | "pelvis";
// Height, half-width, front depth (-Z), back depth (+Z), in part-local metres.
const profiles: Record<TorsoPart, readonly (readonly [number, number, number, number])[]> = {
  chest: [
    [-0.231, 0.104, 0.066, 0.065],
    [-0.199, 0.122, 0.080, 0.076],
    [-0.117, 0.141, 0.093, 0.086],
    [-0.039, 0.164, 0.107, 0.098],
    [0.062, 0.194, 0.115, 0.108],
    [0.125, 0.207, 0.101, 0.100],
    [0.156, 0.185, 0.081, 0.084],
    [0.180, 0.124, 0.066, 0.070],
    [0.195, 0.066, 0.045, 0.054],
    [0.238, 0.053, 0.040, 0.050],
    [0.249, 0.042, 0.033, 0.038],
  ],
  pelvis: [
    [-0.108, 0.110, 0.061, 0.062],
    [-0.073, 0.146, 0.079, 0.096],
    [-0.017, 0.159, 0.091, 0.101],
    [0.052, 0.144, 0.086, 0.088],
    [0.100, 0.124, 0.077, 0.075],
    [0.128, 0.107, 0.065, 0.064],
  ],
};

function torsoGeometry(part: TorsoPart): THREE.BufferGeometry {
  const profile = profiles[part];
  const sides = 16;
  const positions: number[] = [];
  const indices: number[] = [];
  const round = (n: number) => Math.sign(n) * Math.abs(n) ** 0.72;
  for (const [y, width, front, back] of profile) {
    for (let i = 0; i < sides; i++) {
      const angle = 2 * Math.PI * i / sides;
      const z = round(Math.sin(angle));
      positions.push(width * round(Math.cos(angle)), y, z * (z < 0 ? front : back));
    }
  }
  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let i = 0; i < sides; i++) {
      const a = ring * sides + i;
      const b = ring * sides + (i + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const top = (profile.length - 1) * sides;
  const bottomCenter = profile.length * sides;
  const topCenter = bottomCenter + 1;
  positions.push(0, profile[0][0], 0, 0, profile[profile.length - 1][0], 0);
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    indices.push(bottomCenter, i, next, topCenter, top + next, top + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export class SoldierTorsoMesh extends THREE.Mesh {
  private readonly raycastProxy: THREE.Mesh;

  constructor(part: TorsoPart, originalGeometry: THREE.BufferGeometry, material: THREE.MeshToonMaterial) {
    super(torsoGeometry(part), material);
    this.raycastProxy = new THREE.Mesh(originalGeometry, material);
  }

  override raycast(raycaster: THREE.Raycaster, intersections: THREE.Intersection[]): void {
    // Keep aiming and inspection on the original volumes, not on the clothing silhouette.
    this.raycastProxy.matrixWorld.copy(this.matrixWorld);
    const hits: THREE.Intersection[] = [];
    this.raycastProxy.raycast(raycaster, hits);
    for (const hit of hits) {
      hit.object = this;
      intersections.push(hit);
    }
  }

  disposeRaycastProxy(): void {
    this.raycastProxy.geometry.dispose();
  }
}
