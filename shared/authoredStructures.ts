// Blender-authored profiles are generated from Blender sources; procedural test profiles are defined below.
import type { StructuralComponent } from "./structures.js";
import { components as fieldOutpost } from "../art/environment/field-outpost/field-outpost.structure.js";
import { components as radarHq } from "../art/environment/radar-hq/radar-hq.structure.js";

export type AuthoredStructureProfile = Readonly<{
  id: string;
  components: readonly StructuralComponent[];
}>;

/** Blender-exported structural profiles keyed by the matching GLB asset ID. */
const testWall: StructuralComponent[] = [
  { id: "test-wall-panel", kind: "wall", position: [0, 1.5, 0], size: [6, 3, 0.3],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
];
const testCollapseStructure: StructuralComponent[] = [
  { id: "test-collapse-wall-a", kind: "wall", position: [0, 1.5, -1.5], size: [4, 3, 0.25],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
  { id: "test-collapse-wall-b", kind: "wall", position: [0, 1.5, 1.5], size: [4, 3, 0.25],
    materialId: "material-structure-wall", maxIntegrity: 100, anchored: false },
  { id: "test-collapse-roof", kind: "roof", position: [0, 3.1, 0], size: [4.2, 0.25, 3.4],
    materialId: "material-structure-roof", maxIntegrity: 160, anchored: false },
];
export const AUTHORED_STRUCTURE_PROFILES: Readonly<Record<string, AuthoredStructureProfile>> = Object.freeze({
  "field-outpost": { id: "field-outpost", components: fieldOutpost },
  "radar-hq": { id: "radar-hq", components: radarHq },
  "test-wall": { id: "test-wall", components: testWall },
  "test-collapse-structure": { id: "test-collapse-structure", components: testCollapseStructure },
});
