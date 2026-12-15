import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BASE_BRICKS, BASE_TEAM_BY_BRICK } from "../../../../shared/baseDestruction";

export const hqFacadeUrl = new URL("../../../../art/environment/base-hq-facade/base-hq-facade.glb", import.meta.url).href;
const teamTrim = { 1: 0x4c83a8, 2: 0xb66056 };

type Placement = { brick: number; transform: THREE.Matrix4; tint?: number };
type PanelSlot = { mesh: THREE.InstancedMesh; index: number; transform: THREE.Matrix4 };

export class HqFacade {
  private readonly slots = new Map<number, PanelSlot[]>();
  private readonly hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  static async load(scene: THREE.Scene, material: (color: THREE.ColorRepresentation) => THREE.Material,
    isIntact: (index: number) => boolean): Promise<HqFacade> {
    const asset = await new GLTFLoader().loadAsync(hqFacadeUrl);
    return new HqFacade(scene, asset.scene, material, isIntact);
  }

  constructor(scene: THREE.Scene, asset: THREE.Group, material: (color: THREE.ColorRepresentation) => THREE.Material,
    isIntact: (index: number) => boolean) {
    const panels: Placement[] = [];
    const trims: Placement[] = [];
    const frame = new THREE.Object3D();
    const transform = (x: number, y: number, z: number, sx: number, sy: number, team: number, horizontal = false) => {
      frame.position.set(x, y, z);
      frame.rotation.set(0, team === 1 ? Math.PI : 0, horizontal ? Math.PI / 2 : 0);
      frame.scale.set(sx, sy, 1);
      frame.updateMatrix();
      return frame.matrix.clone();
    };
    for (const brick of BASE_BRICKS) {
      const team = BASE_TEAM_BY_BRICK[brick.index];
      if (!team || !brick.componentId.includes("-hq-") || !brick.componentId.includes("-front-")) continue;
      const [x, y, z] = brick.position;
      const [width, height, depth] = brick.size;
      const face = z + (team === 1 ? 1 : -1) * depth / 2;
      panels.push({ brick: brick.index, transform: transform(x, y, face, width, height, team) });
      if (brick.componentId.endsWith("-header")) {
        trims.push({ brick: brick.index, transform: transform(x, y - height / 2 + 0.075, face, 0.15, width, team, true), tint: teamTrim[team] });
      } else if (Math.abs(x) - width / 2 < 0.76) {
        trims.push({ brick: brick.index, transform: transform(x - Math.sign(x) * (width / 2 - 0.075), y, face, 0.15, height, team),
          tint: teamTrim[team] });
      }
    }

    asset.updateMatrixWorld(true);
    const templates = [
      { node: asset.getObjectByName("PierPanel"), placements: panels },
      { node: asset.getObjectByName("OpeningTrim"), placements: trims },
    ];
    if (templates.some(({ node }) => !node)) throw new Error("Missing HQ facade templates");
    for (const { node, placements } of templates) {
      node?.traverse((part) => {
        if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
        const tintable = part.material.name === "TeamTrim";
        const mesh = new THREE.InstancedMesh(part.geometry, material(tintable ? 0xffffff : part.material.color), placements.length);
        placements.forEach(({ brick, transform, tint }, index) => {
          const matrix = transform.clone().multiply(part.matrixWorld);
          mesh.setMatrixAt(index, isIntact(brick) ? matrix : this.hidden);
          if (tintable && tint !== undefined) mesh.setColorAt(index, new THREE.Color(tint));
          const slot = { mesh, index, transform: matrix };
          const existing = this.slots.get(brick);
          if (existing) existing.push(slot);
          else this.slots.set(brick, [slot]);
        });
        mesh.frustumCulled = false;
        scene.add(mesh);
      });
    }
  }

  setBrick(index: number, intact: boolean): void {
    for (const slot of this.slots.get(index) ?? []) {
      slot.mesh.setMatrixAt(slot.index, intact ? slot.transform : this.hidden);
      slot.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
