import { BLAST_RADIUS } from "./explosives.js";
import type { StructuralSnapshot } from "./structuralIntegrity.js";
import type { StructuralComponent } from "./structures.js";

type Vector = { x: number; y: number; z: number };
const STRUCTURAL_BLAST_DAMAGE = 150;

export function structuralBlastHits(
  origin: Vector,
  components: readonly StructuralComponent[],
  states: readonly StructuralSnapshot[],
  exposed: (id: string, point: Vector) => boolean,
): { id: string; damage: number }[] {
  const attached = new Set(states.filter((state) => state.supported).map((state) => state.id));
  const hits: { id: string; damage: number }[] = [];
  for (const component of components) {
    if (!attached.has(component.id)) continue;
    const [x, y, z] = component.position;
    const [sx, sy, sz] = component.size;
    const point = {
      x: Math.max(x - sx / 2, Math.min(origin.x, x + sx / 2)),
      y: Math.max(y - sy / 2, Math.min(origin.y, y + sy / 2)),
      z: Math.max(z - sz / 2, Math.min(origin.z, z + sz / 2)),
    };
    const distance = Math.hypot(point.x - origin.x, point.y - origin.y, point.z - origin.z);
    if (distance >= BLAST_RADIUS || !exposed(component.id, point)) continue;
    hits.push({ id: component.id, damage: Math.max(1, Math.round(STRUCTURAL_BLAST_DAMAGE * (1 - distance / BLAST_RADIUS))) });
  }
  return hits;
}
