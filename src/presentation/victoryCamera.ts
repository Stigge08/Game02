import * as THREE from "three";
import type { PlayableBounds } from "../../shared/mapMovementBounds.js";
import { ARENA_LIMITS } from "../../shared/protocol.js";

type Shot = { focus: THREE.Vector3; halfDiagonal: number; angle: number };
const ORBIT_RATE = THREE.MathUtils.degToRad(16);
const ORBIT_ELEVATION = THREE.MathUtils.degToRad(25);
const FRAME_PADDING = 1.1;

export class VictoryCamera {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.05, 120);
  private shot?: Shot;

  get active(): boolean { return this.shot !== undefined; }

  begin(bounds: PlayableBounds = ARENA_LIMITS): void {
    if (this.shot) return;
    const { minX, maxX, minZ, maxZ } = bounds;
    this.shot = {
      focus: new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2),
      halfDiagonal: Math.hypot(maxX - minX, maxZ - minZ) / 2,
      angle: 0,
    };
  }

  end(): void { this.shot = undefined; }

  render(scene: THREE.Scene, renderer: Pick<THREE.WebGLRenderer, "render">): void {
    const fog = scene.fog;
    scene.fog = null;
    try {
      renderer.render(scene, this.camera);
    } finally {
      scene.fog = fog;
    }
  }

  update(delta: number, aspect: number): void {
    const shot = this.shot;
    if (!shot) return;
    shot.angle += ORBIT_RATE * delta;
    const { camera } = this;
    const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * aspect);
    const distance = shot.halfDiagonal * FRAME_PADDING / Math.sin(Math.min(verticalHalfFov, horizontalHalfFov));
    const radius = distance * Math.cos(ORBIT_ELEVATION);
    camera.position.copy(shot.focus);
    camera.position.x += Math.sin(shot.angle) * radius;
    camera.position.y += Math.sin(ORBIT_ELEVATION) * distance;
    camera.position.z += Math.cos(shot.angle) * radius;
    const far = distance + shot.halfDiagonal * FRAME_PADDING;
    if (camera.aspect !== aspect || camera.far !== far) {
      camera.aspect = aspect;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(shot.focus);
  }
}
