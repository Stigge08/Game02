import type { Aabb } from "./arena.js";
import type { ResupplyStation } from "./ammoCrate.js";
import type { RuntimeMapEntity } from "./runtimeMap.js";
import type { RuntimeMapWorld } from "./runtimeMapWorld.js";

type Supply = Extract<RuntimeMapEntity, { kind: "supply" }>;

export function runtimeMapCollapsedTeams(world: RuntimeMapWorld): ReadonlySet<1 | 2> {
  const collapsed = new Set<1 | 2>();
  if (world.map.mode !== "base-destruction") return collapsed;
  for (const team of [1, 2] as const) {
    const indexes = world.teamBrickIds[team];
    if (indexes.length && !indexes.some((index) => world.integrity.isIntact(index))) collapsed.add(team);
  }
  return collapsed;
}

export function runtimeMapSupplyStanding(world: RuntimeMapWorld, supply: Supply, collapsed: ReadonlySet<1 | 2>): boolean {
  if (supply.team && collapsed.has(supply.team)) return false;
  if (!supply.attachmentParentId) return true;
  const components = world.componentBrickIds.get(supply.attachmentParentId);
  return !!components && [...components.values()].some((indexes) =>
    indexes.some((index) => world.bricks[index].kind !== "pane" && world.integrity.isIntact(index)));
}

export function runtimeMapSupplyBounds(supply: Supply): Aabb {
  const { position: [x, y, z], rotation: [rx, ry, rz], scale: [sx, sy, sz] } = supply.transform;
  const locker = supply.visualAsset === "supply-locker";
  const halfX = (locker ? 0.47 : supply.variant === "upgraded" ? 0.27 : 0.25) * Math.abs(sx);
  const halfY = (locker ? 0.71 : 0.162) * Math.abs(sy);
  const halfZ = (locker ? 0.40 : 0.202) * Math.abs(sz);
  const cx = Math.cos(rx), cy = Math.cos(ry), cz = Math.cos(rz);
  const ax = Math.sin(rx), ay = Math.sin(ry), az = Math.sin(rz);
  // Match the visual's XYZ Euler transform when projecting the model box onto world axes.
  const r01 = -cy * az, r11 = cx * cz - ax * ay * az, r21 = ax * cz + cx * ay * az;
  const extentX = Math.abs(cy * cz) * halfX + Math.abs(r01) * halfY + Math.abs(ay) * halfZ;
  const extentY = Math.abs(cx * az + ax * ay * cz) * halfX + Math.abs(r11) * halfY + Math.abs(ax * cy) * halfZ;
  const extentZ = Math.abs(ax * az - cx * ay * cz) * halfX + Math.abs(r21) * halfY + Math.abs(cx * cy) * halfZ;
  const centerY = locker ? 0.71 * sy : 0;
  return {
    minX: x + r01 * centerY - extentX, maxX: x + r01 * centerY + extentX,
    minY: y + r11 * centerY - extentY, maxY: y + r11 * centerY + extentY,
    minZ: z + r21 * centerY - extentZ, maxZ: z + r21 * centerY + extentZ,
  };
}

export function runtimeMapSupplyStation(supply: Supply, bounds = runtimeMapSupplyBounds(supply)): ResupplyStation {
  const [x, y, z] = supply.transform.position;
  return { id: supply.id, x, y, z,
    supplyPoint: { x: (bounds.minX + bounds.maxX) / 2, y: bounds.maxY + 0.02, z: (bounds.minZ + bounds.maxZ) / 2 } };
}
