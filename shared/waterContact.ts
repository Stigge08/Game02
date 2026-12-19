import { sampleWaterSurfaceHeight, waterBodyContainsPoint } from "./mapWater.js";
import { sampleMapTerrainHeight } from "./mapTerrain.js";
import type { RuntimeMapDefinition } from "./runtimeMap.js";
type Point = { x:number; y:number; z:number };
type Surface = Pick<RuntimeMapDefinition, "waterBodies" | "terrain">;
export function waterContact(map: Surface | undefined, a: Point, b: Point, time: number, radius = 0) {
  if (!map?.waterBodies?.length) return;
  const dx = b.x-a.x, dy = b.y-a.y, dz = b.z-a.z;
  for (const body of map.waterBodies) {
    const gap = (t:number) => a.y+dy*t-sampleWaterSurfaceHeight(body,a.x+dx*t,a.z+dz*t,time);
    let lo = 0, hi = 1;
    if (radius) {
      if (Math.abs(gap(0)) >= radius) continue;
    } else {
      if (gap(0) <= 0 || gap(1) > 0) continue;
      for (let i=0; i<10; i++) {
        const mid = (lo+hi)/2;
        if (gap(mid)>0) lo=mid;
        else hi=mid;
      }
    }
    const x=a.x+dx*hi, z=a.z+dz*hi;
    if (!waterBodyContainsPoint(body,x,z)) continue;
    const y=sampleWaterSurfaceHeight(body,x,z,time);
    const bed=map.terrain ? sampleMapTerrainHeight(map.terrain,x,z) : 0;
    if (bed !== undefined && y > bed+.003) return { x,y,z };
  }
}
