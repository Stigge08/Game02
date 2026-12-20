import type { PerspectiveCamera } from "three";
import { EYE_HEIGHT } from "../shared/protocol.js";
import { sampleMapTerrainHeight } from "../shared/mapTerrain.js";
import type { RuntimeMapDefinition } from "../shared/runtimeMap.js";

export function benchmarkRoute(input = "ground") {
  if (input !== "orbit" && input !== "ground") throw new Error("BENCHMARK_CAMERA must be orbit or ground");
  return input;
}

/** Spectator only. The generated benchmark fixture reserves the central street.
 * An arbitrary official map has no reserved lane, so pan from its player spawn. */
export function positionBenchmarkCamera(camera: PerspectiveCamera, map: RuntimeMapDefinition,
  seconds: number, route: ReturnType<typeof benchmarkRoute>, fixture: boolean) {
  const b = map.bounds;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  if (route === "orbit") {
    const radius = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.32;
    const angle = seconds * 0.35;
    camera.position.set(cx + Math.sin(angle) * radius, Math.max(12, radius * 0.45), cz + Math.cos(angle) * radius);
    camera.lookAt(cx, 2, cz);
    return;
  }
  const spawn = fixture ? undefined : map.entities.find(e => e.kind === "spawn-point" && e.spawn.assignment !== "bot-only");
  const point = spawn?.kind === "spawn-point" ? spawn.spawn.position : undefined;
  const phase = seconds * Math.PI / 15;
  const x = fixture ? cx + 3 * Math.sin(phase * 2) : point?.x ?? cx;
  const z = fixture ? cz + Math.min(42, (b.maxZ - b.minZ) * 0.35) * Math.cos(phase) : point?.z ?? cz;
  const floor = map.terrain && sampleMapTerrainHeight(map.terrain, x, z);
  const y = Math.max(floor ?? -Infinity, point?.y ?? floor ?? 0) + EYE_HEIGHT;
  const yaw = fixture ? phase + 0.5 * Math.sin(phase * 3) : seconds * Math.PI * 0.4;
  camera.position.set(x, y, z);
  camera.lookAt(x + Math.sin(yaw) * 10, y, z - Math.cos(yaw) * 10);
}
