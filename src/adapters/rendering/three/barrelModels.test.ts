import { describe, expect, it, vi } from "vitest";
import { Box3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BARREL_HEIGHT, BARREL_RADIUS } from "../../../../shared/barrels.js";
import explosiveBarrelUrl from "../../../../art/equipment/barrel-explosive/barrel-explosive.glb?url&inline";
import { attachAuthoredBarrel, createBarrelMesh, showAuthoredBarrelDamage } from "./barrelModels";

describe("procedural barrel models", () => {
  it("centres each barrel on its physics body and stays within the collider", () => {
    for (const kind of ["wooden", "explosive"] as const) {
      const barrel = createBarrelMesh(kind);
      expect(barrel).toBeInstanceOf(Mesh);
      expect(barrel.userData.barrelKind).toBe(kind);
      barrel.geometry.computeBoundingBox();
      const bounds = barrel.geometry.boundingBox as Box3;
      expect(bounds.min.y).toBeCloseTo(-BARREL_HEIGHT / 2);
      expect(bounds.max.y).toBeCloseTo(BARREL_HEIGHT / 2);
      expect(bounds.max.x).toBeLessThanOrEqual(BARREL_RADIUS + 1e-6);
    }
  });

  it("shows a full-sized, sealed steel drum when the authored explosive barrel ignites", async () => {
    const asset = await new GLTFLoader().parseAsync(await (await fetch(explosiveBarrelUrl)).arrayBuffer(), "");
    const load = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(asset);
    try {
      const body = createBarrelMesh("explosive");
      attachAuthoredBarrel(body, "explosive");
      await vi.waitFor(() => expect(body.getObjectByName("authored:barrel-explosive")).toBeDefined());
      const intact = body.getObjectByName("state_intact")!;
      const damaged = body.getObjectByName("state_damaged")!;
      const size = (node: typeof intact) => new Box3().setFromObject(node, true).getSize(new Vector3());
      const frontAtMidHeight = (panel: Object3D) => {
        panel.updateWorldMatrix(true, true);
        const point = new Vector3();
        let front = 0;
        panel.traverse((part) => {
          if (!(part instanceof Mesh)) return;
          const positions = part.geometry.getAttribute("position");
          for (let index = 0; index < positions.count; index++) {
            point.fromBufferAttribute(positions, index).applyMatrix4(part.matrixWorld);
            if (Math.abs(point.y) < BARREL_HEIGHT * 0.08) front = Math.max(front, Math.abs(point.z));
          }
        });
        expect(front).toBeGreaterThan(BARREL_RADIUS * 0.5);
        return front;
      };
      const intactFront = intact.getObjectByName("drum_panel_05");
      if (!intactFront) throw new Error("Missing intact front panel");
      const intactFrontDepth = frontAtMidHeight(intactFront);
      expect(size(intact).y).toBeGreaterThan(BARREL_HEIGHT * 0.9);
      expect(size(damaged).length()).toBeLessThan(0.005);

      showAuthoredBarrelDamage(body, true);
      expect(size(intact).length()).toBeLessThan(0.005);
      expect(size(damaged).y).toBeGreaterThan(BARREL_HEIGHT * 0.85);
      expect(size(damaged).x).toBeGreaterThan(BARREL_RADIUS * 1.75);
      for (let index = 1; index <= 16; index++) {
        const panel = damaged.getObjectByName(`dented_drum_panel_${String(index).padStart(2, "0")}`);
        if (!panel) throw new Error(`Missing damaged drum panel ${index}`);
        expect(size(panel).y).toBeGreaterThan(BARREL_HEIGHT * 0.9);
        if (index === 5) expect(intactFrontDepth - frontAtMidHeight(panel)).toBeGreaterThan(BARREL_RADIUS * 0.1);
        panel.traverse((part) => {
          if (part instanceof Mesh) {
            expect(part.material).toBeInstanceOf(MeshStandardMaterial);
            expect(part.material).toMatchObject({ transparent: false, opacity: 1 });
            expect(part.material.metalness).toBeGreaterThan(0.2);
          }
        });
      }
      const lid = damaged.getObjectByName("Sealed_scorched_lid");
      const rim = damaged.children.find((part) => part.name.startsWith("Lid_rim"));
      const bung = damaged.children.find((part) => part.name.startsWith("Raised_bung_plug"));
      if (!lid || !(rim instanceof Mesh) || !bung) throw new Error("Missing sealed lid, steel rim, or bung");
      expect(size(lid).x).toBeGreaterThan(BARREL_RADIUS * 1.65);
      expect(size(lid).z).toBeGreaterThan(BARREL_RADIUS * 1.65);
      expect(size(bung).y).toBeGreaterThan(0.01);
      expect(rim.material).toMatchObject({ transparent: false });
      expect(rim.material.metalness).toBeGreaterThan(0.5);
    } finally { load.mockRestore(); }
  });
});
