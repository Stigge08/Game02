import type { StructuralComponent } from "./structures.js";
import type { SpawnPoint } from "./spawnPoints.js";

export type RuntimeMapMode = "training-range" | "checkpoint" | "base-destruction";
export type RuntimeMapTransform = Readonly<{
  position: readonly [number, number, number];
  rotation: readonly [number, number, number];
  scale: readonly [number, number, number];
}>;

export type RuntimeMapEntity =
  | Readonly<{ id: string; kind: "group"; parentId?: string; team?: 1 | 2 | null }>
  | Readonly<{ id: string; kind: "asset"; assetId: string; transform: RuntimeMapTransform; parentId?: string; team?: 1 | 2 | null; rotationConstraint: "free" | "yaw" }>
  | Readonly<{ id: string; kind: "structure"; profileId: string; transform: RuntimeMapTransform; parentId?: string; team: 1 | 2; components: readonly StructuralComponent[] }>
  | Readonly<{ id: string; kind: "spawn-point"; spawn: SpawnPoint; parentId?: string }>
  | Readonly<{ id: string; kind: "supply"; supplyType: "ammo" | "medical"; variant: "standard" | "upgraded"; transform: RuntimeMapTransform; parentId?: string; attachmentParentId?: string }>
  | Readonly<{ id: string; kind: "objective"; position: readonly [number, number, number]; radius: number; occupancyHeight: number; parentId?: string }>;

export type RuntimeMapDefinition = Readonly<{
  formatVersion: 1;
  id: string;
  name: string;
  mode: RuntimeMapMode;
  bounds: Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  entities: readonly RuntimeMapEntity[];
}>;

function finiteVector(value: readonly number[]): boolean {
  return value.length === 3 && value.every(Number.isFinite);
}

/** Validates the shared map contract before either runtime constructs world state. */
export function validateRuntimeMap(map: RuntimeMapDefinition): void {
  if (map.formatVersion !== 1 || !map.id.trim() || !map.name.trim() ||
      !["training-range", "checkpoint", "base-destruction"].includes(map.mode)) {
    throw new Error("Runtime map metadata or format version is invalid.");
  }
  const { minX, maxX, minZ, maxZ } = map.bounds;
  if (![minX, maxX, minZ, maxZ].every(Number.isFinite) || minX >= maxX || minZ >= maxZ) {
    throw new Error("Runtime map bounds are invalid.");
  }
  const byId = new Map<string, RuntimeMapEntity>();
  for (const entity of map.entities) {
    if (!entity.id.trim() || byId.has(entity.id)) throw new Error("Runtime map entity IDs must be non-empty and unique.");
    byId.set(entity.id, entity);
    if ("team" in entity && entity.team !== undefined && entity.team !== null && entity.team !== 1 && entity.team !== 2) {
      throw new Error("Runtime map entity has invalid team ownership.");
    }
    if ("transform" in entity) {
      const { position, rotation, scale } = entity.transform;
      if (!finiteVector(position) || !finiteVector(rotation) || !finiteVector(scale) || scale.some((part) => part === 0)) {
        throw new Error("Runtime map entity transform is invalid.");
      }
      if (entity.kind === "structure" && (Math.abs(rotation[0]) > 1e-6 || Math.abs(rotation[2]) > 1e-6)) {
        throw new Error("Runtime structures must remain upright and rotate around Y only.");
      }
      if (entity.kind === "asset" && entity.rotationConstraint === "yaw" &&
          (Math.abs(rotation[0]) > 1e-6 || Math.abs(rotation[2]) > 1e-6)) {
        throw new Error("Upright building assets must rotate around Y only.");
      }
    }
    if ("position" in entity && !finiteVector(entity.position)) {
      throw new Error("Runtime map entity position is invalid.");
    }
    if (entity.kind === "spawn-point" && (!finiteVector([entity.spawn.position.x, entity.spawn.position.y, entity.spawn.position.z]) ||
        !["inherit", "team-1", "team-2", "bot-only"].includes(entity.spawn.assignment))) {
      throw new Error("Runtime spawn point data is invalid.");
    }
    if (entity.kind === "asset" && !entity.assetId.trim()) throw new Error("Runtime asset ID is invalid.");
    if (entity.kind === "supply" && !["standard", "upgraded"].includes(entity.variant)) throw new Error("Runtime supply variant is invalid.");
    if (entity.kind === "structure") {
      if (!entity.profileId.trim() || entity.components.length === 0) throw new Error("Runtime structures need a profile and structural components.");
      const componentIds = new Set<string>();
      for (const component of entity.components) {
        if (!component.id.trim() || componentIds.has(component.id) || !finiteVector(component.position) ||
            !finiteVector(component.size) || component.size.some((part) => part <= 0) ||
            !component.materialId.trim() || (component.roll !== undefined && !Number.isFinite(component.roll)) ||
            (component.yaw !== undefined && !Number.isFinite(component.yaw)) ||
            !Number.isFinite(component.maxIntegrity) || component.maxIntegrity <= 0) {
          throw new Error("Runtime structure contains invalid structural components.");
        }
        componentIds.add(component.id);
      }
    }
    if (entity.kind === "objective" && (!Number.isFinite(entity.radius) || entity.radius <= 0 ||
        !Number.isFinite(entity.occupancyHeight) || entity.occupancyHeight <= 0)) {
      throw new Error("Runtime objective dimensions are invalid.");
    }
  }
  for (const entity of map.entities) {
    if (entity.parentId && !byId.has(entity.parentId)) throw new Error("Runtime map entity references a missing parent.");
    if (entity.kind === "supply" && entity.attachmentParentId) {
      const parent = byId.get(entity.attachmentParentId);
      if (!parent || parent.kind !== "structure") throw new Error("Attached supplies must reference a structural parent.");
    }
    const visited = new Set<string>([entity.id]);
    let parentId = entity.parentId;
    while (parentId) {
      if (visited.has(parentId)) throw new Error("Runtime map hierarchy contains a cycle.");
      visited.add(parentId);
      parentId = byId.get(parentId)?.parentId;
    }
  }
}
