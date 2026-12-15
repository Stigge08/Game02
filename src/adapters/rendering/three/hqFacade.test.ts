import { describe, expect, it } from "vitest";
import { Box3, Color, InstancedMesh, Matrix4, MeshToonMaterial, Scene } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import facadeUrl from "../../../../art/environment/base-hq-facade/base-hq-facade.glb?url&inline";
import { BASE_BRICKS } from "../../../../shared/baseDestruction";
import { HqFacade } from "./hqFacade";

describe("HQ facade pilot", () => {
  it("renders two team trim colors and hides only the destroyed brick's authored details", async () => {
    const asset = await new GLTFLoader().parseAsync(await (await fetch(facadeUrl)).arrayBuffer(), "");
    const scene = new Scene();
    const brick = BASE_BRICKS.find(({ componentId }) => componentId === "base-1-hq-0-front-header")!;
    const facade = new HqFacade(scene, asset.scene, (color) => new MeshToonMaterial({ color }), () => true);
    const meshes = scene.children.filter((node): node is InstancedMesh => node instanceof InstancedMesh);
    const tint = meshes.find((mesh) => mesh.instanceColor !== null)!;
    const colors = new Set<number>();
    for (let index = 0; index < tint.count; index++) {
      const color = new Color();
      tint.getColorAt(index, color);
      colors.add(color.getHex());
    }
    expect(colors).toEqual(new Set([0x4c83a8, 0xb66056]));
    const instances = meshes.flatMap((mesh) => Array.from({ length: mesh.count }, (_, index) => ({ mesh, index })));
    const matrices = () => instances.map(({ mesh, index }) => {
      const matrix = new Matrix4();
      mesh.getMatrixAt(index, matrix);
      return matrix;
    });
    const intact = matrices();
    facade.setBrick(brick.index, false);
    const damaged = matrices();
    const hidden = damaged.flatMap((matrix, index) => matrix.determinant() === 0 ? [index] : []);
    expect(hidden).toHaveLength(meshes.length);
    for (const index of hidden) {
      const { mesh } = instances[index];
      mesh.geometry.computeBoundingBox();
      const bounds = new Box3().copy(mesh.geometry.boundingBox!).applyMatrix4(intact[index]);
      expect(bounds.min.z).toBeGreaterThanOrEqual(brick.position[2] + brick.size[2] / 2 - 0.001);
      expect(bounds.min.x).toBeGreaterThanOrEqual(brick.position[0] - brick.size[0] / 2 - 0.001);
      expect(bounds.max.x).toBeLessThanOrEqual(brick.position[0] + brick.size[0] / 2 + 0.001);
    }
    expect(damaged.filter((matrix) => matrix.determinant() !== 0)).toEqual(intact.filter((_, index) => !hidden.includes(index)));
    facade.setBrick(brick.index, true);
    expect(matrices()).toEqual(intact);
  });
});
