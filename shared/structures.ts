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

// Density is kg/m³; material physics values are provisional.
export const STRUCTURAL_MATERIALS: readonly StructuralMaterial[] = [
  { id: "material-structure-support", density: 800, friction: 0.7, restitution: 0.05 },
  { id: "material-structure-wall", density: 600, friction: 0.7, restitution: 0.05 },
  { id: "material-structure-roof", density: 500, friction: 0.7, restitution: 0.05 },
  { id: "material-building-left", density: 600, friction: 0.7, restitution: 0.05 },
  { id: "material-building-right", density: 600, friction: 0.7, restitution: 0.05 },
  { id: "material-building-roof", density: 500, friction: 0.7, restitution: 0.05 },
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

export function createSandboxBuilding(
  id: string, x: number, z: number, width: number, depth: number, height: number,
  roofWidth: number, roofDepth: number, roofY: number, roofHeight: number,
): { components: StructuralComponent[]; connections: StructuralConnection[] } {
  const post = 0.3;
  const wall = 0.2;
  const door = 1.8;
  const panelWidth = (width - 2 * post - door) / 2;
  const left = x - (width - post) / 2;
  const right = x + (width - post) / 2;
  const north = z - (depth - post) / 2;
  const south = z + (depth - post) / 2;
  const materialId = `material-${id}`;
  const support = (corner: string, px: number, pz: number): StructuralComponent => ({
    id: `${id}-support-${corner}`, kind: "support", position: [px, height / 2, pz],
    size: [post, height, post], materialId, maxIntegrity: 150, anchored: true,
  });
  const section = (name: string, position: [number, number, number], size: [number, number, number]): StructuralComponent => ({
    id: `${id}-wall-${name}`, kind: "wall", position, size, materialId, maxIntegrity: 100, anchored: false,
  });
  const components: StructuralComponent[] = [
    support("nw", left, north), support("ne", right, north),
    support("sw", left, south), support("se", right, south),
    section("north", [x, height / 2, north], [width - 2 * post, height, wall]),
    section("west", [left, height / 2, z], [wall, height, depth - 2 * post]),
    section("east", [right, height / 2, z], [wall, height, depth - 2 * post]),
    section("south-west", [x - (door + panelWidth) / 2, height / 2, south], [panelWidth, height, wall]),
    section("south-east", [x + (door + panelWidth) / 2, height / 2, south], [panelWidth, height, wall]),
    { id: `${id}-roof`, kind: "roof", position: [x, roofY, z], size: [roofWidth, roofHeight, roofDepth],
      materialId: "material-building-roof", maxIntegrity: 200, anchored: false },
  ];
  const connections: StructuralConnection[] = [];
  const connect = (part: string, ...supports: string[]) => {
    for (const corner of supports) connections.push({ a: `${id}-${part}`, b: `${id}-support-${corner}` });
  };
  connect("wall-north", "nw", "ne");
  connect("wall-west", "nw", "sw");
  connect("wall-east", "ne", "se");
  connect("wall-south-west", "sw");
  connect("wall-south-east", "se");
  connect("roof", "nw", "ne", "sw", "se");
  return { components, connections };
}

export const SANDBOX_BUILDINGS = [
  createSandboxBuilding("building-left", -12, -9, 6.5, 8, 2.6, 7, 8.5, 2.7, 0.22),
  createSandboxBuilding("building-right", 12, -11.2, 6, 7.2, 2.9, 6.5, 7.7, 3, 0.2),
] as const;

export const ARENA_STRUCTURE = {
  components: [...TEST_STRUCTURE.components, ...SANDBOX_BUILDINGS.flatMap((building) => building.components)],
  connections: [...TEST_STRUCTURE.connections, ...SANDBOX_BUILDINGS.flatMap((building) => building.connections)],
};
