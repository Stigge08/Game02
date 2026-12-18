import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createTerrainDecorationPrototypeParts } from "./terrainDecoration.js";

describe("terrain decoration GLB prototypes", () => {
  it("collects every child mesh from a named multi-part node", () => {
    const root = new THREE.Group();
    const namedNode = new THREE.Group();
    namedNode.name = "terrain-rock";
    namedNode.position.set(3, 0, 0);
    root.add(namedNode);

    const firstGeometry = new THREE.BoxGeometry(1, 1, 1);
    const first = new THREE.Mesh(firstGeometry, new THREE.MeshStandardMaterial({ color: 0x555555 }));
    first.position.set(2, 0, 0);
    namedNode.add(first);

    const secondGeometry = new THREE.BoxGeometry(1, 1, 1);
    const secondMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x777777 }),
      new THREE.MeshStandardMaterial({ color: 0xaaaaaa }),
    ];
    const second = new THREE.Mesh(secondGeometry, secondMaterials);
    second.position.set(-2, 0, 0);
    namedNode.add(second);

    root.updateMatrixWorld(true);
    const parts = createTerrainDecorationPrototypeParts(namedNode);

    expect(parts).toHaveLength(2);
    expect(parts[0].geometry.boundingSphere?.center.x).toBeCloseTo(5);
    expect(parts[1].geometry.boundingSphere?.center.x).toBeCloseTo(1);
    expect(Array.isArray(parts[1].material)).toBe(true);
    expect((parts[1].material as THREE.Material[])).toHaveLength(2);
  });
});
