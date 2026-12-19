import { MAP_TERRAIN_MATERIALS, sampleMapTerrainHeight, type MapTerrainData, type MapTerrainMaterialId } from "./mapTerrain.js";
import { materialWeightAt } from "./mapTerrainDecoration.js";
import { findWaterBodyAtPoint, sampleWaterSurfaceHeight } from "./mapWater.js";
import type { RuntimeMapDefinition } from "./runtimeMap.js";

export type ImpactMaterial = MapTerrainMaterialId | "concrete" | "glass" | "wood" | "metal";
type Point = { x:number; y:number; z:number };
type MapSurface = Pick<RuntimeMapDefinition, "terrain" | "waterBodies">;

export function solidMaterial(id: string, fallback: ImpactMaterial = "concrete"): ImpactMaterial {
  if (/glass|pane/i.test(id)) return "glass";
  if (/wood|timber|plank/i.test(id)) return "wood";
  if (/steel|metal|iron|heavy|explosive|supply|rail/i.test(id)) return "metal";
  return fallback;
}

export function terrainMaterial(terrain: MapTerrainData | undefined, x:number, z:number): ImpactMaterial {
  if (!terrain) return "concrete";
  if (!terrain.materialWeights) return terrain.materialId;
  let best = -1, material = terrain.materialId;
  for (const id of MAP_TERRAIN_MATERIALS) {
    const weight = materialWeightAt(terrain,x,z,id);
    if (weight > best) { best = weight; material = id; }
  }
  return material;
}

export function dryGround(map: MapSurface | undefined, x:number, z:number, time:number) {
  const y = map?.terrain ? sampleMapTerrainHeight(map.terrain,x,z) : 0;
  if (y === undefined) return;
  const water = map?.waterBodies && findWaterBodyAtPoint(map.waterBodies,x,z);
  if (water && sampleWaterSurfaceHeight(water,x,z,time) > y+.003) return;
  return { point:{x,y,z}, material:terrainMaterial(map?.terrain,x,z) };
}

// Sample only the travelled part of the server sweep. This is presentation only.
export function groundCrossing(map: MapSurface | undefined, a:Point, b:Point, time:number) {
  const terrain = map?.terrain;
  if (!terrain) return a.y>0 && b.y<=1e-6 ? dryGround(map,b.x,b.z,time) : undefined;
  const gap = (t:number) => {
    const bed = sampleMapTerrainHeight(terrain,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
    return bed === undefined ? Infinity : a.y+(b.y-a.y)*t-bed;
  };
  if (gap(0)<=0 || gap(1)>1e-6) return;
  let lo=0, hi=1;
  for (let i=0;i<10;i++) {
    const mid=(lo+hi)/2;
    if (gap(mid)>0) lo=mid;
    else hi=mid;
  }
  return dryGround(map,a.x+(b.x-a.x)*hi,a.z+(b.z-a.z)*hi,time);
}
