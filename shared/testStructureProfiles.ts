import type { StructuralComponent } from "./structures.js";

const wall: readonly StructuralComponent[] = [
  { id: "test-wall-panel", kind: "wall", position: [0, 1.5, 0], size: [6, 3, 0.3],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
];
const collapse: readonly StructuralComponent[] = [
  { id: "test-collapse-wall-a", kind: "wall", position: [0, 1.5, -1.5], size: [4, 3, 0.25],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
  { id: "test-collapse-wall-b", kind: "wall", position: [0, 1.5, 1.5], size: [4, 3, 0.25],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
  { id: "test-collapse-roof", kind: "roof", position: [0, 3.1, 0], size: [4.2, 0.25, 3.4],
    materialId: "material-structure-roof", maxIntegrity: 160, anchored: false },
];

export const TEST_STRUCTURE_PROFILES = {
  "test-wall": { id: "test-wall", components: wall },
  "test-collapse-structure": { id: "test-collapse-structure", components: collapse },
};
