import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import reconUrl from "../../art/equipment/armor-recon-light/armor-recon-light.glb?url&inline";
import supportUrl from "../../art/equipment/armor-support-heavy/armor-support-heavy.glb?url&inline";
import { ragdollPart } from "../../shared/ragdolls.js";
import { SoldierTorsoMesh } from "./soldierBodyGeometry.js";

function torso(part: "chest" | "pelvis"): SoldierTorsoMesh {
  const { shape } = ragdollPart(part);
  if (shape.kind !== "box") throw new Error(`Expected a box collider for ${part}`);
  const [x, y, z] = shape.half;
  return new SoldierTorsoMesh(part, new THREE.BoxGeometry(x * 2, y * 2, z * 2), new THREE.MeshToonMaterial());
}

describe("soldier torso presentation", () => {
  it("rounds the waist and shoulder without moving the original raycast surface", () => {
    const chest = torso("chest");
    const visible = new THREE.Mesh(chest.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const side = (y: number) => new THREE.Raycaster(new THREE.Vector3(0.5, y, 0), new THREE.Vector3(-1, 0, 0));
    const shoulder = side(0.125).intersectObject(visible)[0];
    const waist = side(-0.199).intersectObject(visible)[0];
    expect(shoulder.point.x - waist.point.x).toBeGreaterThan(0.06);
    expect(side(0.22).intersectObject(visible)[0].point.x).toBeLessThan(0.07);
    const hit = side(-0.199).intersectObject(chest)[0];
    expect(hit.object).toBe(chest);
    expect(hit.point.x).toBeCloseTo(0.19, 5);
  });

  it.each([
    ["Recon light", reconUrl],
    ["Support heavy", supportUrl],
  ])("seats the shipped %s carrier against the body with outer material still exposed", async (_, url) => {
    const asset = await new GLTFLoader().parseAsync(await (await fetch(url)).arrayBuffer(), "");
    const chest = torso("chest");
    const visible = new THREE.Mesh(chest.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    asset.scene.updateMatrixWorld(true);
    const mount = asset.scene.getObjectByName("socket_chest")!;
    expect(mount.getWorldPosition(new THREE.Vector3()).length()).toBeLessThan(1e-6);

    const checkFit = (name: string, origin: THREE.Vector3, direction: THREE.Vector3) => {
      const piece = asset.scene.getObjectByName(name);
      if (!(piece instanceof THREE.Mesh) || !(piece.material instanceof THREE.Material)) {
        throw new Error(`Missing armor mesh: ${name}`);
      }
      piece.material.side = THREE.DoubleSide;
      const ray = new THREE.Raycaster(origin, direction);
      const surface = ray.intersectObject(visible)[0].distance;
      const hits = ray.intersectObject(piece);
      expect(hits[0].distance).toBeLessThan(surface);
      expect(hits.at(-1)!.distance).toBeGreaterThan(surface + 0.002);
    };
    checkFit("Front_shaped_plate_carrier", new THREE.Vector3(0.01, 0.064, 0), new THREE.Vector3(0, 0, -1));
    checkFit("Rear_shaped_plate_carrier", new THREE.Vector3(0.01, 0.064, 0), new THREE.Vector3(0, 0, 1));
    checkFit("Side_cummerbund", new THREE.Vector3(0, -0.079, 0.012), new THREE.Vector3(-1, 0, 0));
    const strap = asset.scene.getObjectByName("Padded_shoulder_strap")!;
    const strapCenter = new THREE.Box3().setFromObject(strap).getCenter(new THREE.Vector3());
    checkFit(strap.name, new THREE.Vector3(strapCenter.x, 0.1, 0), new THREE.Vector3(0, 1, 0));
  });
});
