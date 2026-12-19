import { sampleMapTerrainHeight, type MapTerrainData } from "./mapTerrain.js";

export const MAP_WATER_LIMITS = Object.freeze({
  maxBodies: 32,
  maxVerticesPerBody: 128,
  maxCoordinateMagnitude: 10_000,
  maxSurfaceElevation: 500,
  minSurfaceElevation: -500,
  maxWaveAmplitude: 1.5,
  minWavelength: 2,
  maxWavelength: 200,
  maxWaveSpeed: 20,
  maxWaveComponents: 4,
});

export type MapWaterKind = "lake" | "pond";
export type MapWaterWave = Readonly<{
  direction: readonly [number, number];
  amplitude: number;
  wavelength: number;
  speed: number;
}>;
export type MapWaterBody = Readonly<{
  id: string;
  name?: string;
  kind: MapWaterKind;
  appearance?: "alpine" | "lagoon" | "marsh";
  /** Mean surface elevation in world-space metres. */
  surfaceY: number;
  /** Ordered X/Z polygon vertices. The first vertex is not repeated at the end. */
  polygon: readonly (readonly [number, number])[];
  waves: readonly MapWaterWave[];
}>;

function cross(a: readonly number[], b: readonly number[], c: readonly number[]): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(a: readonly number[], b: readonly number[], p: readonly number[]): boolean {
  return Math.abs(cross(a, b, p)) < 1e-8 &&
    p[0] >= Math.min(a[0], b[0]) - 1e-8 && p[0] <= Math.max(a[0], b[0]) + 1e-8 &&
    p[1] >= Math.min(a[1], b[1]) - 1e-8 && p[1] <= Math.max(a[1], b[1]) + 1e-8;
}

function segmentsIntersect(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): boolean {
  const abC = cross(a, b, c), abD = cross(a, b, d);
  const cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) &&
      ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) return true;
  return (Math.abs(abC) < 1e-8 && onSegment(a, b, c)) ||
    (Math.abs(abD) < 1e-8 && onSegment(a, b, d)) ||
    (Math.abs(cdA) < 1e-8 && onSegment(c, d, a)) ||
    (Math.abs(cdB) < 1e-8 && onSegment(c, d, b));
}

function validatePolygon(polygon: unknown, bodyIndex: number): asserts polygon is readonly (readonly [number, number])[] {
  if (!Array.isArray(polygon) || polygon.length < 3 || polygon.length > MAP_WATER_LIMITS.maxVerticesPerBody) {
    throw new Error("Water body " + bodyIndex + " needs between 3 and " + MAP_WATER_LIMITS.maxVerticesPerBody + " polygon vertices.");
  }
  for (const point of polygon) {
    if (!Array.isArray(point) || point.length !== 2 ||
        point.some((part) => typeof part !== "number" || !Number.isFinite(part) ||
          Math.abs(part) > MAP_WATER_LIMITS.maxCoordinateMagnitude)) {
      throw new Error("Water body " + bodyIndex + " contains an invalid polygon vertex.");
    }
  }
  const points = polygon as readonly (readonly [number, number])[];
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    twiceArea += a[0] * b[1] - b[0] * a[1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) {
      throw new Error("Water body " + bodyIndex + " contains duplicate or near-duplicate adjacent vertices.");
    }
  }

  for (let i = 0; i < points.length; i++) {
    const iNext = (i + 1) % points.length;
    for (let j = i + 1; j < points.length; j++) {
      const jNext = (j + 1) % points.length;
      if (i === j || iNext === j || jNext === i) continue;
      if (segmentsIntersect(points[i], points[iNext], points[j], points[jNext])) {
        throw new Error("Water body " + bodyIndex + " polygon must not self-intersect.");
      }
    }
  }
  if (Math.abs(twiceArea) < 1e-4) throw new Error("Water body " + bodyIndex + " polygon has no usable area.");
}

export function validateMapWaterBodies(value: unknown): readonly MapWaterBody[] {
  if (!Array.isArray(value) || value.length > MAP_WATER_LIMITS.maxBodies) {
    throw new Error("Map water bodies must be an array within the supported body limit.");
  }
  const ids = new Set<string>();
  const bodies = value.map((raw, index): MapWaterBody => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Water body " + index + " is invalid.");
    const body = raw as Record<string, unknown>;
    if (typeof body.id !== "string" || !body.id.trim() || body.id.length > 128 || ids.has(body.id)) {
      throw new Error("Water body IDs must be non-empty, bounded and unique.");
    }
    ids.add(body.id);
    if (body.kind !== "lake" && body.kind !== "pond") throw new Error("Water body " + index + " has an unsupported type.");
    if (typeof body.surfaceY !== "number" || !Number.isFinite(body.surfaceY) ||
        body.surfaceY < MAP_WATER_LIMITS.minSurfaceElevation || body.surfaceY > MAP_WATER_LIMITS.maxSurfaceElevation) {
      throw new Error("Water body " + index + " has an invalid surface elevation.");
    }
    if (body.name !== undefined && (typeof body.name !== "string" || !body.name.trim() || body.name.length > 96)) {
      throw new Error("Water body " + index + " has an invalid name.");
    }
    const appearance = body.appearance;
    if (appearance !== undefined && appearance !== "alpine" && appearance !== "lagoon" && appearance !== "marsh") {
      throw new Error("Invalid water appearance.");
    }
    validatePolygon(body.polygon, index);
    if (!Array.isArray(body.waves) || body.waves.length > MAP_WATER_LIMITS.maxWaveComponents) {
      throw new Error("Water body " + index + " has invalid wave settings.");
    }
    const waves = body.waves.map((rawWave, waveIndex): MapWaterWave => {
      if (!rawWave || typeof rawWave !== "object" || Array.isArray(rawWave)) throw new Error("Water body " + index + " wave " + waveIndex + " is invalid.");
      const wave = rawWave as Record<string, unknown>;
      if (!Array.isArray(wave.direction) || wave.direction.length !== 2 ||
          wave.direction.some((part) => typeof part !== "number" || !Number.isFinite(part)) ||
          Math.hypot(wave.direction[0] as number, wave.direction[1] as number) < 1e-6 ||
          typeof wave.amplitude !== "number" || !Number.isFinite(wave.amplitude) || wave.amplitude < 0 ||
          wave.amplitude > MAP_WATER_LIMITS.maxWaveAmplitude ||
          typeof wave.wavelength !== "number" || !Number.isFinite(wave.wavelength) ||
          wave.wavelength < MAP_WATER_LIMITS.minWavelength || wave.wavelength > MAP_WATER_LIMITS.maxWavelength ||
          typeof wave.speed !== "number" || !Number.isFinite(wave.speed) || Math.abs(wave.speed) > MAP_WATER_LIMITS.maxWaveSpeed) {
        throw new Error("Water body " + index + " wave " + waveIndex + " has invalid parameters.");
      }
      const length = Math.hypot(wave.direction[0] as number, wave.direction[1] as number);
      if (!Number.isFinite(length)) throw new Error("Invalid wave direction.");
      return { direction: [(wave.direction[0] as number) / length, (wave.direction[1] as number) / length],
        amplitude: wave.amplitude, wavelength: wave.wavelength, speed: wave.speed };
    });
    return { id: body.id, ...(typeof body.name === "string" ? { name: body.name } : {}),
      ...(appearance ? { appearance } : {}), kind: body.kind, surfaceY: body.surfaceY,
      polygon: (body.polygon as readonly (readonly [number, number])[]).map((point) => [point[0], point[1]] as const), waves };
  });
  return bodies;
}

export function waterBodyContainsPoint(body: MapWaterBody, x: number, z: number): boolean {
  let inside = false;
  const polygon = body.polygon;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if (Math.abs((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) < 1e-8 &&
        x >= Math.min(a[0], b[0]) - 1e-8 && x <= Math.max(a[0], b[0]) + 1e-8 &&
        z >= Math.min(a[1], b[1]) - 1e-8 && z <= Math.max(a[1], b[1]) + 1e-8) return true;
    if ((a[1] > z) !== (b[1] > z) &&
        x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** Deterministic low-frequency surface displacement shared by gameplay queries. */
export function sampleWaterSurfaceHeight(body: MapWaterBody, x: number, z: number, simulationTime: number): number {
  let displacement = 0;
  for (const wave of body.waves) {
    const phase = (x * wave.direction[0] + z * wave.direction[1]) * (2 * Math.PI / wave.wavelength) -
      simulationTime * wave.speed;
    displacement += wave.amplitude * Math.sin(phase);
  }
  return body.surfaceY + displacement;
}

export function findWaterBodyAtPoint(
  bodies: readonly MapWaterBody[], x: number, z: number,
): MapWaterBody | undefined {
  // Validation preserves author order; the first containing body is the stable tie-break.
  for (const body of bodies) if (waterBodyContainsPoint(body, x, z)) return body;
}

export function sampleWaterDepth(
  body: MapWaterBody, x: number, z: number, terrain?: MapTerrainData,
): number | undefined {
  const groundY = terrain ? sampleMapTerrainHeight(terrain, x, z) : 0;
  return groundY === undefined ? undefined : Math.max(0, body.surfaceY - groundY);
}
