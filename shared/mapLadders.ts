import type { LadderAnchors } from "./fieldBuildings.js";
import { components, ladderAnchors } from "../art/environment/field-ladder/field-ladder.structure.js";
import type { Brick } from "./fracture.js";
import { clampPlayablePosition, type PlayableBounds } from "./mapMovementBounds.js";
import { PLAYER_BODY_RADIUS } from "./protocol.js";
import type { RuntimeMapTransform } from "./runtimeMap.js";
import { transformUprightPoint } from "./structureTransforms.js";

export const FIELD_LADDER_ASSET_ID = "field-ladder";
export const FIELD_LADDER_COMPONENTS = components;
export const MAX_FIELD_LADDERS = 64;

type Point = Readonly<{ x: number; y: number; z: number }>;
type Horizontal = Pick<Point, "x" | "z">;
export type MapLadder = Readonly<{
  id: string;
  mount: Point;
  exit: Point;
  outward: Horizontal;
  edgeDistance: number;
  /** Field Ladders can still be climbed without these exit supports. Legacy ladders require all their supports. */
  landingSupports?: readonly number[];
  supports: readonly number[];
}>;

export function ladderDepth(ladder: MapLadder, point: Horizontal): number {
  return (point.x - ladder.mount.x) * ladder.outward.x + (point.z - ladder.mount.z) * ladder.outward.z;
}

export function nearMapLadder(ladder: MapLadder, point: Horizontal): boolean {
  const depth = ladderDepth(ladder, point);
  return depth >= ladderDepth(ladder, ladder.exit) - 0.12 && depth <= 0.5 &&
    Math.abs((point.x - ladder.mount.x) * ladder.outward.z - (point.z - ladder.mount.z) * ladder.outward.x) < 0.30;
}

const railOuterFace = Math.max(...components.map((rail) => rail.position[2] + rail.size[2] / 2));
const bodyClearance = PLAYER_BODY_RADIUS + 0.04;
export function fieldLadderAnchors(transform: RuntimeMapTransform, anchors: LadderAnchors = ladderAnchors) {
  const [anchorX, bottomY, mountZ] = anchors.mount;
  const [, topY, deckEdgeZ] = anchors["deck-edge"];
  const [, , exitZ] = anchors.exit;
  const [sx, sy, sz] = transform.scale;
  if (sy <= 0 || !sx || !sz || (anchors === ladderAnchors && (sx < 0 || sz < 0))) return undefined;
  const scaleZ = Math.abs(sz);
  const railFace = deckEdgeZ - ladderAnchors["deck-edge"][2] + railOuterFace;
  const point = (y: number, z: number): Point => {
    const [x, worldY, worldZ] = transformUprightPoint([anchorX, y, z], transform);
    return { x, y: worldY, z: worldZ };
  };
  const mountLocalZ = Math.max(mountZ, railFace + bodyClearance / scaleZ);
  const mount = point(bottomY, mountLocalZ);
  const exit = point(topY, Math.min(exitZ, deckEdgeZ - bodyClearance / scaleZ));
  const yaw = transform.rotation[1];
  const outward = { x: Math.sin(yaw) * Math.sign(sz), z: Math.cos(yaw) * Math.sign(sz) };
  return { mount, exit, outward, edgeDistance: (deckEdgeZ - mountLocalZ) * scaleZ };
}

export function insideLadderBounds(point: Point, bounds?: PlayableBounds): boolean {
  const clamped = clampPlayablePosition(point, bounds);
  return clamped.x === point.x && clamped.z === point.z;
}

type Surface = Pick<Brick, "kind" | "position" | "size" | "yaw" | "roll">;
const MAX_LANDING_SLOPE = Math.PI / 6;
const MAX_LANDING_HEIGHT_GAP = 0.25;

export function findFieldLadderLanding<T extends Surface>(exit: Point, surfaces: Iterable<T>) {
  const candidates: { surface: T; supportsCenter: boolean; height: number }[] = [];
  let centerHeight: number | undefined;
  for (const surface of surfaces) {
    const roll = surface.roll ?? 0;
    if (surface.kind === "pane" || Math.abs(roll) > MAX_LANDING_SLOPE) continue;
    const dx = exit.x - surface.position[0], dz = exit.z - surface.position[2];
    const yaw = surface.yaw ?? 0, cos = Math.cos(yaw), sin = Math.sin(yaw);
    const x = dx * cos - dz * sin + Math.sin(roll) * surface.size[1] / 2;
    const z = dx * sin + dz * cos;
    const halfX = Math.cos(roll) * surface.size[0] / 2, halfZ = surface.size[2] / 2;
    const distanceZ = Math.max(0, Math.abs(z) - halfZ);
    if (Math.hypot(Math.max(0, Math.abs(x) - halfX), distanceZ) > PLAYER_BODY_RADIUS) continue;
    const heightAt = (atX: number) => surface.position[1] + Math.cos(roll) * surface.size[1] / 2 + atX * Math.tan(roll);
    const height = heightAt(Math.max(-halfX, Math.min(halfX, x)));
    if (height < exit.y - MAX_LANDING_HEIGHT_GAP || height > exit.y + MAX_LANDING_HEIGHT_GAP) continue;
    const supportsCenter = distanceZ <= 1e-5 && Math.abs(x) <= halfX + 1e-5;
    if (supportsCenter) centerHeight = Math.max(centerHeight ?? -Infinity, height);
    // The swept player must also clear the uphill edge of its footprint.
    const reachX = Math.sqrt(Math.max(0, PLAYER_BODY_RADIUS ** 2 - distanceZ ** 2));
    const highX = Math.max(-halfX, Math.min(halfX, x + Math.sign(roll) * reachX));
    candidates.push({ surface, supportsCenter, height: heightAt(highX) });
  }
  if (centerHeight === undefined) return;
  const nearby = candidates.filter(({ supportsCenter, height }) =>
    supportsCenter || Math.abs(height - centerHeight) <= MAX_LANDING_HEIGHT_GAP);
  return {
    height: nearby.reduce((highest, { height }) => Math.max(highest, height), exit.y),
    surfaces: nearby.map(({ surface }) => surface),
  };
}

export function resolveFieldLadder(
  id: string, transform: RuntimeMapTransform, rails: readonly number[], landingBricks: readonly Brick[], bounds?: PlayableBounds,
  authored?: LadderAnchors,
): MapLadder | undefined {
  const anchors = fieldLadderAnchors(transform, authored);
  if (!anchors || !rails.length) return;
  if (!insideLadderBounds(anchors.mount, bounds)) return;
  const landing = insideLadderBounds(anchors.exit, bounds) ? findFieldLadderLanding(anchors.exit, landingBricks) : undefined;
  return {
    id, ...anchors,
    exit: { ...anchors.exit, y: landing?.height ?? anchors.exit.y },
    supports: rails,
    landingSupports: landing?.surfaces.map(({ index }) => index) ?? [],
  };
}
