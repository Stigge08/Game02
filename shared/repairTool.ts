import type { BrickChange, BrickIntegrity } from "./fracture.js";

export const REPAIR_TOOL = {
  reach: 3,
  structuralRadius: 1,
  integrityPerUse: 20,
  cooldownSeconds: 0.75,
  intentIntervalSeconds: 0.15,
  intentTimeoutSeconds: 0.6,
  holdSeconds: 0.25,
} as const;

export type RepairTarget = { kind: "brick"; id: number } | { kind: "sentry"; id: string };
export type RepairStatus = { target: RepairTarget; integrity: number; maximum: number; bricks?: number[] };

type RepairPoint = { x: number; y: number; z: number };

export function structuralRepairStatus(
  integrity: BrickIntegrity, anchor: number, origin: RepairPoint,
): RepairStatus | undefined {
  const brick = integrity.bricks[anchor];
  if (!brick || !integrity.isIntact(anchor)) return;
  const within = (position: readonly number[], center: RepairPoint, radius: number) =>
    Math.hypot(position[0] - center.x, position[1] - center.y, position[2] - center.z) <= radius;
  const center = { x: brick.position[0], y: brick.position[1], z: brick.position[2] };
  const visited = new Set([anchor]);
  const pending = [anchor];
  const status: RepairStatus = { target: { kind: "brick", id: anchor }, integrity: 0, maximum: 0, bricks: [] };
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const index = pending[cursor];
    const candidate = integrity.bricks[index];
    if (!integrity.isIntact(index) || !within(candidate.position, center, REPAIR_TOOL.structuralRadius)) continue;
    for (const neighbor of integrity.adjacency[index]) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      pending.push(neighbor);
    }
    if (!within(candidate.position, origin, REPAIR_TOOL.reach)) continue;
    const value = integrity.value(index);
    status.integrity += value;
    status.maximum += candidate.maxIntegrity;
    if (value < candidate.maxIntegrity) status.bricks?.push(index);
  }
  return status.maximum > 0 ? status : undefined;
}

export function repairStructuralArea(integrity: BrickIntegrity, status: RepairStatus): BrickChange[] {
  const changes: BrickChange[] = [];
  for (const index of status.bricks ?? []) {
    const change = integrity.repair(index, REPAIR_TOOL.integrityPerUse);
    if (change) changes.push(change);
  }
  return changes;
}

export function isRepairTarget(value: unknown): value is RepairTarget {
  if (!value || typeof value !== "object" || !("kind" in value) || !("id" in value)) return false;
  return value.kind === "brick" ? typeof value.id === "number" && Number.isSafeInteger(value.id) && value.id >= 0
    : value.kind === "sentry" && typeof value.id === "string" && value.id.length > 0 && value.id.length <= 64;
}
