export type StructuralMaterial = {
  id: string;
  density: number;
  friction: number;
  restitution: number;
};

export type StructuralComponent = {
  id: string;
  kind: "support" | "wall" | "roof";
  position: [number, number, number];
  size: [number, number, number];
  materialId: string;
  maxIntegrity: number;
  anchored: boolean;
};

export type StructuralConnection = { a: string; b: string };

// Density is kg/m³; values are provisional and have no gameplay effect yet.
export const STRUCTURAL_MATERIALS: readonly StructuralMaterial[] = [
  { id: "material-structure-support", density: 800, friction: 0.7, restitution: 0.05 },
  { id: "material-structure-wall", density: 600, friction: 0.7, restitution: 0.05 },
  { id: "material-structure-roof", density: 500, friction: 0.7, restitution: 0.05 },
];

export const TEST_STRUCTURE: {
  id: string;
  components: readonly StructuralComponent[];
  connections: readonly StructuralConnection[];
} = {
  id: "test-structure",
  components: [
    { id: "test-support-nw", kind: "support", position: [7.1, 1.2, 1.1], size: [0.2, 2.4, 0.2], materialId: "material-structure-support", maxIntegrity: 150, anchored: true },
    { id: "test-support-ne", kind: "support", position: [9.9, 1.2, 1.1], size: [0.2, 2.4, 0.2], materialId: "material-structure-support", maxIntegrity: 150, anchored: true },
    { id: "test-support-sw", kind: "support", position: [7.1, 1.2, 3.9], size: [0.2, 2.4, 0.2], materialId: "material-structure-support", maxIntegrity: 150, anchored: true },
    { id: "test-support-se", kind: "support", position: [9.9, 1.2, 3.9], size: [0.2, 2.4, 0.2], materialId: "material-structure-support", maxIntegrity: 150, anchored: true },
    { id: "test-wall-north", kind: "wall", position: [8.5, 1.2, 1.1], size: [2.6, 2.4, 0.2], materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
    { id: "test-wall-west", kind: "wall", position: [7.1, 1.2, 2.5], size: [0.2, 2.4, 2.6], materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
    { id: "test-wall-east", kind: "wall", position: [9.9, 1.2, 2.5], size: [0.2, 2.4, 2.6], materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
    { id: "test-roof", kind: "roof", position: [8.5, 2.55, 2.5], size: [3, 0.3, 3], materialId: "material-structure-roof", maxIntegrity: 200, anchored: false },
  ],
  connections: [
    { a: "test-wall-north", b: "test-support-nw" },
    { a: "test-wall-north", b: "test-support-ne" },
    { a: "test-wall-west", b: "test-support-nw" },
    { a: "test-wall-west", b: "test-support-sw" },
    { a: "test-wall-east", b: "test-support-ne" },
    { a: "test-wall-east", b: "test-support-se" },
    { a: "test-roof", b: "test-support-nw" },
    { a: "test-roof", b: "test-support-ne" },
    { a: "test-roof", b: "test-support-sw" },
    { a: "test-roof", b: "test-support-se" },
  ],
};
