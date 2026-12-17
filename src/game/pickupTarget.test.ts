import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { composeMapShotBlockers, findPickupTarget } from "./pickupTarget";

describe("pickup targeting", () => {
  it("preserves physics-box blockers when rebuilding official and custom map blockers", () => {
    const officialMapMesh = new Mesh();
    const officialNonMapMesh = new Mesh();
    const physicsBoxMesh = new Mesh();
    const customMapMesh = new Mesh();
    const hiddenOfficialMeshes = new Set([officialMapMesh]);

    expect(composeMapShotBlockers(
      [officialMapMesh, officialNonMapMesh], hiddenOfficialMeshes, [physicsBoxMesh], [customMapMesh],
    )).toEqual([officialNonMapMesh, physicsBoxMesh, customMapMesh]);
    expect(composeMapShotBlockers(
      [officialMapMesh, officialNonMapMesh], new Set(), [physicsBoxMesh],
    )).toEqual([officialMapMesh, officialNonMapMesh, physicsBoxMesh]);
  });

  it("selects only the nearest visible box within reach", () => {
    const camera = new PerspectiveCamera();
    const geometry = new BoxGeometry(1, 1, 1);
    const material = new MeshBasicMaterial();
    const near = new Mesh(geometry, material);
    const far = new Mesh(geometry, material);
    near.position.z = -2;
    far.position.z = -4;
    expect(findPickupTarget(camera, [far, near], [near, far], 2.8)).toBe(0);
    near.visible = false;
    expect(findPickupTarget(camera, [far, near], [near, far], 2.8)).toBeUndefined();
    expect(findPickupTarget(camera, [far, near], [near, far], 5)).toBe(1);
    geometry.dispose();
    material.dispose();
  });

  it("does not pick up a box through visible cover or a target", () => {
    const camera = new PerspectiveCamera();
    const geometry = new BoxGeometry(1, 1, 1);
    const material = new MeshBasicMaterial();
    const box = new Mesh(geometry, material);
    const cover = new Mesh(geometry, material);
    const target = new Group();
    box.position.z = -2.5;
    cover.position.z = -1;
    target.add(cover);
    expect(findPickupTarget(camera, [box, cover], [box], 3)).toBeUndefined();
    target.visible = false;
    expect(findPickupTarget(camera, [box, cover], [box], 3)).toBe(0);
    geometry.dispose();
    material.dispose();
  });
});
